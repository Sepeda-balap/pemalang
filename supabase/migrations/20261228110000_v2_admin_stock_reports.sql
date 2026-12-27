-- ============================================================
-- WAREHOUSE OMZET V2
-- Migration 009: Admin stock balances and movement report
-- ============================================================

BEGIN;

CREATE OR REPLACE FUNCTION public.rpc_admin_stock_report(
  p_start date,
  p_end date
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_summary jsonb;
  v_locations jsonb;
  v_balances jsonb;
  v_movements jsonb;
  v_movement_count bigint;
BEGIN
  PERFORM private.require_app_actor(true, NULL);

  IF p_start IS NULL OR p_end IS NULL THEN
    RAISE EXCEPTION 'Rentang tanggal wajib diisi';
  END IF;
  IF p_start > p_end THEN
    RAISE EXCEPTION 'Tanggal awal tidak boleh melewati tanggal akhir';
  END IF;
  IF p_end > (now() AT TIME ZONE 'Asia/Jakarta')::date THEN
    RAISE EXCEPTION 'Tanggal akhir tidak boleh di masa depan';
  END IF;

  WITH balances AS (
    SELECT
      im.stock_location_id,
      im.product_id,
      im.stock_condition,
      sum(im.quantity_delta_base)::numeric(20,6) AS quantity
    FROM public.inventory_movements im
    GROUP BY im.stock_location_id, im.product_id, im.stock_condition
    HAVING sum(im.quantity_delta_base) <> 0
  )
  SELECT jsonb_build_object(
    'total_quantity', coalesce(sum(quantity), 0),
    'sellable_quantity', coalesce(sum(quantity) FILTER (WHERE stock_condition = 'good'), 0),
    'non_sellable_quantity', coalesce(sum(quantity) FILTER (WHERE stock_condition <> 'good'), 0),
    'negative_balance_count', count(*) FILTER (WHERE quantity < 0)
  )
  INTO v_summary
  FROM balances;

  WITH balances AS (
    SELECT
      im.stock_location_id,
      im.product_id,
      im.stock_condition,
      sum(im.quantity_delta_base)::numeric(20,6) AS quantity
    FROM public.inventory_movements im
    GROUP BY im.stock_location_id, im.product_id, im.stock_condition
    HAVING sum(im.quantity_delta_base) <> 0
  ),
  location_totals AS (
    SELECT
      sl.id,
      sl.name,
      sl.location_type,
      coalesce(sum(b.quantity), 0)::numeric(20,6) AS total_quantity,
      coalesce(sum(b.quantity) FILTER (WHERE b.stock_condition = 'good'), 0)::numeric(20,6) AS sellable_quantity,
      coalesce(sum(b.quantity) FILTER (WHERE b.stock_condition <> 'good'), 0)::numeric(20,6) AS non_sellable_quantity
    FROM public.stock_locations sl
    LEFT JOIN balances b ON b.stock_location_id = sl.id
    GROUP BY sl.id, sl.name, sl.location_type
    HAVING coalesce(sum(b.quantity), 0) <> 0
    ORDER BY sl.location_type, sl.name
  )
  SELECT coalesce(jsonb_agg(jsonb_build_object(
    'location_id', id,
    'location_name', name,
    'location_type', location_type,
    'total_quantity', total_quantity,
    'sellable_quantity', sellable_quantity,
    'non_sellable_quantity', non_sellable_quantity
  ) ORDER BY location_type, name), '[]'::jsonb)
  INTO v_locations
  FROM location_totals;

  WITH balances AS (
    SELECT
      im.stock_location_id,
      im.product_id,
      im.stock_condition,
      sum(im.quantity_delta_base)::numeric(20,6) AS quantity
    FROM public.inventory_movements im
    GROUP BY im.stock_location_id, im.product_id, im.stock_condition
    HAVING sum(im.quantity_delta_base) <> 0
  )
  SELECT coalesce(jsonb_agg(jsonb_build_object(
    'location_id', b.stock_location_id,
    'location_name', sl.name,
    'location_type', sl.location_type,
    'product_id', p.id,
    'sku', p.sku,
    'product_name', p.name,
    'unit_code', u.code,
    'stock_condition', b.stock_condition,
    'quantity', b.quantity
  ) ORDER BY sl.location_type, sl.name, p.name, b.stock_condition), '[]'::jsonb)
  INTO v_balances
  FROM balances b
  JOIN public.stock_locations sl ON sl.id = b.stock_location_id
  JOIN public.products p ON p.id = b.product_id
  JOIN public.units u ON u.id = p.base_unit_id;

  SELECT count(*)
  INTO v_movement_count
  FROM public.inventory_movements im
  WHERE (im.occurred_at AT TIME ZONE 'Asia/Jakarta')::date BETWEEN p_start AND p_end;

  SELECT coalesce(jsonb_agg(jsonb_build_object(
    'movement_id', movement_id,
    'occurred_at', occurred_at,
    'movement_type', movement_type,
    'stock_condition', stock_condition,
    'quantity_delta', quantity_delta,
    'sku', sku,
    'product_name', product_name,
    'unit_code', unit_code,
    'location_name', location_name,
    'reference_type', reference_type,
    'reference_id', reference_id,
    'actor_name', actor_name,
    'notes', notes
  ) ORDER BY occurred_at DESC, movement_id), '[]'::jsonb)
  INTO v_movements
  FROM (
    SELECT
      im.id AS movement_id,
      im.occurred_at,
      im.movement_type,
      im.stock_condition,
      im.quantity_delta_base AS quantity_delta,
      p.sku,
      p.name AS product_name,
      u.code AS unit_code,
      sl.name AS location_name,
      im.reference_type,
      im.reference_id,
      pr.display_name AS actor_name,
      im.notes
    FROM public.inventory_movements im
    JOIN public.products p ON p.id = im.product_id
    JOIN public.units u ON u.id = p.base_unit_id
    JOIN public.stock_locations sl ON sl.id = im.stock_location_id
    LEFT JOIN public.profiles pr ON pr.id = im.recorded_by
    WHERE (im.occurred_at AT TIME ZONE 'Asia/Jakarta')::date BETWEEN p_start AND p_end
    ORDER BY im.occurred_at DESC, im.id
    LIMIT 500
  ) movement_rows;

  RETURN jsonb_build_object(
    'start_date', p_start,
    'end_date', p_end,
    'summary', v_summary,
    'locations', v_locations,
    'balances', v_balances,
    'movements', v_movements,
    'movement_count', v_movement_count,
    'movements_truncated', v_movement_count > 500
  );
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_admin_stock_report(date,date)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.rpc_admin_stock_report(date,date)
  TO authenticated;
COMMENT ON FUNCTION public.rpc_admin_stock_report(date,date)
  IS 'Returns current stock balances by location and dated stock movements for authenticated Admin only. No cost or price fields are exposed.';

COMMIT;
