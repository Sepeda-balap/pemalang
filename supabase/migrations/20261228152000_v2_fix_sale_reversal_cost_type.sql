-- V2: Align sale-reversal cost movement type with the inventory cost ledger constraint.
BEGIN;

CREATE OR REPLACE FUNCTION public.rpc_admin_reverse_sale(
  p_sale_id uuid,
  p_reason text
) RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_actor uuid;
  v_sale_no text;
  v_sale_status text;
  v_line record;
  v_original_movement_id uuid;
  v_cost_quantity numeric(20,6);
  v_cost_value numeric(20,2);
  v_average_before numeric(20,6);
  v_after_quantity numeric(20,6);
  v_after_value numeric(20,2);
  v_average_after numeric(20,6);
BEGIN
  v_actor := private.require_app_actor(true, NULL);

  IF p_sale_id IS NULL THEN
    RAISE EXCEPTION 'Penjualan yang akan dikoreksi wajib dipilih';
  END IF;
  IF coalesce(length(trim(p_reason)), 0) < 5 THEN
    RAISE EXCEPTION 'Alasan koreksi wajib diisi minimal 5 karakter';
  END IF;

  SELECT sale_no, status
  INTO v_sale_no, v_sale_status
  FROM private.sales
  WHERE id = p_sale_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Penjualan tidak ditemukan';
  END IF;
  IF v_sale_status <> 'posted' THEN
    RAISE EXCEPTION 'Hanya penjualan berstatus posted yang dapat dikoreksi';
  END IF;

  FOR v_line IN
    SELECT id, product_id, source_location_id, base_quantity, cogs_amount
    FROM private.sale_items
    WHERE sale_id = p_sale_id
    ORDER BY product_id, source_location_id, id
  LOOP
    PERFORM pg_advisory_xact_lock(
      hashtextextended(v_line.product_id::text || ':' || v_line.source_location_id::text || ':good', 0)
    );

    SELECT id
    INTO v_original_movement_id
    FROM public.inventory_movements
    WHERE reference_type = 'sale'
      AND reference_id = p_sale_id
      AND reference_line_id = v_line.id
      AND movement_type = 'sale'
      AND quantity_delta_base < 0
    ORDER BY created_at
    LIMIT 1;

    IF v_original_movement_id IS NULL THEN
      RAISE EXCEPTION 'Mutasi stok asli untuk detail penjualan % tidak ditemukan', v_line.id;
    END IF;
    IF EXISTS (
      SELECT 1 FROM public.inventory_movements
      WHERE reversal_of_id = v_original_movement_id
    ) THEN
      RAISE EXCEPTION 'Mutasi stok penjualan % sudah pernah dibalik', v_line.id;
    END IF;

    SELECT sellable_quantity_base, sellable_inventory_value, average_unit_cost
    INTO v_cost_quantity, v_cost_value, v_average_before
    FROM private.inventory_cost_balances
    WHERE product_id = v_line.product_id
    FOR UPDATE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Saldo HPP untuk produk % tidak ditemukan', v_line.product_id;
    END IF;

    v_after_quantity := v_cost_quantity + v_line.base_quantity;
    v_after_value := v_cost_value + v_line.cogs_amount;
    v_average_after := CASE
      WHEN v_after_quantity = 0 THEN 0
      ELSE round(v_after_value / v_after_quantity, 6)
    END;

    INSERT INTO public.inventory_movements(
      product_id, stock_location_id, quantity_delta_base, stock_condition,
      movement_type, reference_type, reference_id, reference_line_id,
      occurred_at, recorded_by, reversal_of_id, notes
    )
    VALUES(
      v_line.product_id, v_line.source_location_id, v_line.base_quantity, 'good',
      'reversal', 'sale_reversal', p_sale_id, v_line.id,
      now(), v_actor, v_original_movement_id, 'Koreksi penjualan ' || v_sale_no || ': ' || trim(p_reason)
    );

    UPDATE private.inventory_cost_balances
    SET sellable_quantity_base = v_after_quantity,
        sellable_inventory_value = v_after_value,
        average_unit_cost = v_average_after,
        version = version + 1,
        updated_at = now()
    WHERE product_id = v_line.product_id;

    INSERT INTO private.inventory_cost_movements(
      product_id, cost_pool, movement_type, reference_type, reference_id,
      reference_line_id, quantity_delta_base, value_delta,
      average_cost_before, average_cost_after, quantity_after, value_after, created_by
    )
    VALUES(
      v_line.product_id, 'sellable', 'reversal', 'sale_reversal', p_sale_id,
      v_line.id, v_line.base_quantity, v_line.cogs_amount,
      v_average_before, v_average_after, v_after_quantity, v_after_value, v_actor
    );
  END LOOP;

  UPDATE private.sales
  SET status = 'cancelled',
      cancelled_by = v_actor,
      cancelled_at = now(),
      cancellation_reason = trim(p_reason),
      updated_at = now()
  WHERE id = p_sale_id;

  PERFORM private.write_audit(
    v_actor,
    'sale.reversed',
    'sale',
    p_sale_id,
    jsonb_build_object('sale_no', v_sale_no, 'reason', trim(p_reason))
  );
END;
$$;

COMMIT;
