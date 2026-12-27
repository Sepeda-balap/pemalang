BEGIN;

-- Detailed financial report data stays inside private tables. Only an Admin
-- can receive the aggregated/detail JSON through this SECURITY DEFINER RPC.
CREATE OR REPLACE FUNCTION public.rpc_admin_sales_report(
  p_start date,
  p_end date
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_summary jsonb;
  v_rows jsonb;
BEGIN
  PERFORM private.require_app_actor(true, NULL);

  IF p_start IS NULL OR p_end IS NULL OR p_start > p_end
     OR p_end > (now() AT TIME ZONE 'Asia/Jakarta')::date THEN
    RAISE EXCEPTION 'Rentang tanggal laporan tidak valid';
  END IF;

  WITH report_lines AS (
    SELECT
      s.id AS sale_id,
      s.sale_no,
      s.sale_date,
      sp.full_name AS salesperson_name,
      d.full_name AS driver_name,
      sl.name AS source_location,
      p.sku,
      p.name AS product_name,
      u.code AS unit_code,
      si.quantity,
      si.gross_amount,
      si.discount_amount,
      si.net_amount,
      si.cogs_amount,
      si.net_amount - si.cogs_amount AS gross_profit
    FROM private.sales s
    JOIN private.sale_items si ON si.sale_id = s.id
    JOIN public.salespeople sp ON sp.id = s.salesperson_id
    LEFT JOIN public.drivers d ON d.id = s.driver_id_snapshot
    JOIN public.stock_locations sl ON sl.id = si.source_location_id
    JOIN public.products p ON p.id = si.product_id
    JOIN public.units u ON u.id = si.unit_id
    WHERE s.status = 'posted'
      AND s.sale_date BETWEEN p_start AND p_end
  )
  SELECT jsonb_build_object(
    'transaction_count', count(DISTINCT sale_id),
    'line_count', count(*),
    'gross_sales', coalesce(sum(gross_amount), 0),
    'discount', coalesce(sum(discount_amount), 0),
    'net_sales', coalesce(sum(net_amount), 0),
    'cogs', coalesce(sum(cogs_amount), 0),
    'gross_profit', coalesce(sum(gross_profit), 0)
  )
  INTO v_summary
  FROM report_lines;

  WITH report_lines AS (
    SELECT
      s.id AS sale_id,
      s.sale_no,
      s.sale_date,
      sp.full_name AS salesperson_name,
      d.full_name AS driver_name,
      sl.name AS source_location,
      p.sku,
      p.name AS product_name,
      u.code AS unit_code,
      si.quantity,
      si.gross_amount,
      si.discount_amount,
      si.net_amount,
      si.cogs_amount,
      si.net_amount - si.cogs_amount AS gross_profit
    FROM private.sales s
    JOIN private.sale_items si ON si.sale_id = s.id
    JOIN public.salespeople sp ON sp.id = s.salesperson_id
    LEFT JOIN public.drivers d ON d.id = s.driver_id_snapshot
    JOIN public.stock_locations sl ON sl.id = si.source_location_id
    JOIN public.products p ON p.id = si.product_id
    JOIN public.units u ON u.id = si.unit_id
    WHERE s.status = 'posted'
      AND s.sale_date BETWEEN p_start AND p_end
  )
  SELECT coalesce(
    jsonb_agg(
      jsonb_build_object(
        'sale_id', sale_id,
        'sale_no', sale_no,
        'sale_date', sale_date,
        'salesperson_name', salesperson_name,
        'driver_name', driver_name,
        'source_location', source_location,
        'sku', sku,
        'product_name', product_name,
        'unit_code', unit_code,
        'quantity', quantity,
        'gross_amount', gross_amount,
        'discount_amount', discount_amount,
        'net_amount', net_amount,
        'cogs_amount', cogs_amount,
        'gross_profit', gross_profit
      )
      ORDER BY sale_date DESC, sale_no, sku
    ),
    '[]'::jsonb
  )
  INTO v_rows
  FROM report_lines;

  RETURN jsonb_build_object(
    'start_date', p_start,
    'end_date', p_end,
    'summary', v_summary,
    'rows', v_rows
  );
END
$$;

REVOKE ALL ON FUNCTION public.rpc_admin_sales_report(date,date)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.rpc_admin_sales_report(date,date)
  TO authenticated;
COMMENT ON FUNCTION public.rpc_admin_sales_report(date,date)
  IS 'Returns detailed posted sales and financial aggregates for an authenticated Admin only; private prices and cost tables remain unexposed.';

COMMIT;
