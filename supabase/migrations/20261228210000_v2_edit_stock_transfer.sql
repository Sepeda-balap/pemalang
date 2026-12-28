BEGIN;

CREATE OR REPLACE FUNCTION public.rpc_update_stock_transfer(
  p_transfer_id uuid,
  p_transfer_no text,
  p_transfer_type text,
  p_source uuid,
  p_destination uuid,
  p_transfer_date date,
  p_items jsonb,
  p_notes text DEFAULT NULL
) RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_actor uuid;
  v_role text;
  v_header public.stock_transfers%ROWTYPE;
  v_item jsonb;
  v_product_id uuid;
  v_unit_id uuid;
  v_factor numeric(20,6);
  v_quantity numeric(20,6);
  v_base_quantity numeric(20,6);
  v_source_type text;
  v_destination_type text;
  v_balance numeric(20,6);
  v_move record;
  v_line_id uuid;
  v_before jsonb;
  v_after jsonb;
  v_seen uuid[] := ARRAY[]::uuid[];
BEGIN
  IF p_transfer_id IS NULL THEN RAISE EXCEPTION 'Transfer id wajib diisi'; END IF;
  SELECT * INTO v_header
  FROM public.stock_transfers
  WHERE id = p_transfer_id
  FOR UPDATE;
  IF NOT FOUND OR v_header.status <> 'received' THEN
    RAISE EXCEPTION 'Hanya transfer selesai yang dapat diedit';
  END IF;

  v_actor := private.require_app_actor(false, v_header.transfer_date);
  SELECT role INTO v_role FROM public.profiles WHERE id = v_actor;
  IF v_role = 'warehouse'
     AND p_transfer_date IS DISTINCT FROM (now() AT TIME ZONE 'Asia/Jakarta')::date THEN
    RAISE EXCEPTION 'Akun Gudang hanya dapat mengedit transaksi bertanggal hari ini WIB';
  END IF;

  IF coalesce(length(trim(p_transfer_no)), 0) = 0 THEN RAISE EXCEPTION 'Nomor transfer wajib diisi'; END IF;
  IF p_transfer_date IS NULL OR p_transfer_date > (now() AT TIME ZONE 'Asia/Jakarta')::date THEN
    RAISE EXCEPTION 'Tanggal transfer tidak valid';
  END IF;
  IF p_source IS NULL OR p_destination IS NULL OR p_source = p_destination THEN
    RAISE EXCEPTION 'Lokasi sumber dan tujuan harus berbeda';
  END IF;
  IF p_items IS NULL OR jsonb_typeof(p_items) IS DISTINCT FROM 'array'
     OR jsonb_array_length(p_items) < 1 OR jsonb_array_length(p_items) > 100 THEN
    RAISE EXCEPTION 'Transfer harus berisi 1 sampai 100 baris barang';
  END IF;

  SELECT location_type INTO v_source_type
  FROM public.stock_locations WHERE id = p_source AND is_active FOR SHARE;
  SELECT location_type INTO v_destination_type
  FROM public.stock_locations WHERE id = p_destination AND is_active FOR SHARE;
  IF v_source_type IS NULL OR v_destination_type IS NULL THEN
    RAISE EXCEPTION 'Lokasi sumber atau tujuan tidak aktif';
  END IF;
  IF (p_transfer_type = 'warehouse_to_vehicle' AND (v_source_type <> 'central_warehouse' OR v_destination_type <> 'vehicle'))
     OR (p_transfer_type = 'warehouse_to_salesperson' AND (v_source_type <> 'central_warehouse' OR v_destination_type <> 'salesperson'))
     OR (p_transfer_type = 'vehicle_to_vehicle' AND (v_source_type <> 'vehicle' OR v_destination_type <> 'vehicle')) THEN
    RAISE EXCEPTION 'Jenis transfer tidak sesuai dengan lokasi sumber dan tujuan';
  END IF;

  SELECT jsonb_build_object(
    'transfer_no', v_header.transfer_no,
    'transfer_type', v_header.transfer_type,
    'source_location_id', v_header.source_location_id,
    'destination_location_id', v_header.destination_location_id,
    'transfer_date', v_header.transfer_date,
    'notes', v_header.notes,
    'items', coalesce((
      SELECT jsonb_agg(jsonb_build_object(
        'product_id', i.product_id, 'unit_id', i.unit_id,
        'quantity', i.quantity, 'base_quantity', i.base_quantity
      ) ORDER BY i.created_at, i.id)
      FROM public.stock_transfer_items i WHERE i.transfer_id = p_transfer_id
    ), '[]'::jsonb)
  ) INTO v_before;

  -- Reverse only active ledger movements from the current transfer version.
  -- Any consumed destination stock makes the edit fail instead of creating negative stock.
  FOR v_move IN
    SELECT im.product_id, im.stock_location_id, im.stock_condition,
           sum(im.quantity_delta_base) AS delta
    FROM public.inventory_movements im
    WHERE im.reference_type = 'stock_transfer'
      AND im.reference_id = p_transfer_id
      AND im.reversal_of_id IS NULL
      AND NOT EXISTS (
        SELECT 1 FROM public.inventory_movements rev
        WHERE rev.reversal_of_id = im.id
      )
    GROUP BY im.product_id, im.stock_location_id, im.stock_condition
  LOOP
    SELECT coalesce(sum(im.quantity_delta_base), 0)
    INTO v_balance
    FROM public.inventory_movements im
    WHERE im.product_id = v_move.product_id
      AND im.stock_location_id = v_move.stock_location_id
      AND im.stock_condition = v_move.stock_condition;

    IF v_balance - v_move.delta < 0 THEN
      RAISE EXCEPTION 'Transfer tidak dapat diedit karena stok pada lokasi terkait sudah digunakan (barang %)', v_move.product_id;
    END IF;
  END LOOP;

  INSERT INTO public.inventory_movements(
    product_id, stock_location_id, quantity_delta_base, stock_condition,
    movement_type, reference_type, reference_id, reference_line_id,
    occurred_at, recorded_by, reversal_of_id, notes
  )
  SELECT im.product_id, im.stock_location_id, -im.quantity_delta_base, im.stock_condition,
         'reversal', 'stock_transfer_edit', p_transfer_id, im.reference_line_id,
         now(), v_actor, im.id, 'Pembalikan otomatis sebelum edit transfer'
  FROM public.inventory_movements im
  WHERE im.reference_type = 'stock_transfer'
    AND im.reference_id = p_transfer_id
    AND im.reversal_of_id IS NULL
    AND NOT EXISTS (
      SELECT 1 FROM public.inventory_movements rev
      WHERE rev.reversal_of_id = im.id
    );

  DELETE FROM public.stock_transfer_items WHERE transfer_id = p_transfer_id;

  UPDATE public.stock_transfers
  SET transfer_no = trim(p_transfer_no),
      transfer_type = p_transfer_type,
      source_location_id = p_source,
      destination_location_id = p_destination,
      transfer_date = p_transfer_date,
      notes = p_notes,
      status = 'received',
      dispatched_by = v_actor,
      received_by = v_actor,
      dispatched_at = now(),
      received_at = now(),
      updated_at = now()
  WHERE id = p_transfer_id;

  FOR v_item IN SELECT value FROM jsonb_array_elements(p_items) LOOP
    v_product_id := nullif(v_item->>'product_id', '')::uuid;
    v_unit_id := nullif(v_item->>'unit_id', '')::uuid;
    v_quantity := nullif(v_item->>'quantity', '')::numeric;
    IF v_product_id IS NULL OR v_unit_id IS NULL OR v_quantity IS NULL OR v_quantity <= 0 THEN
      RAISE EXCEPTION 'Barang, satuan, dan jumlah positif wajib diisi';
    END IF;
    IF v_product_id = ANY(v_seen) THEN
      RAISE EXCEPTION 'Barang yang sama tidak boleh berulang dalam satu transfer';
    END IF;
    v_seen := array_append(v_seen, v_product_id);

    SELECT CASE WHEN p.base_unit_id = v_unit_id THEN 1::numeric(20,6) ELSE c.factor_to_base END
    INTO v_factor
    FROM public.products p
    LEFT JOIN public.product_unit_conversions c
      ON c.product_id = p.id AND c.unit_id = v_unit_id AND c.is_active
    WHERE p.id = v_product_id AND p.is_active
      AND (p.base_unit_id = v_unit_id OR c.id IS NOT NULL);
    IF v_factor IS NULL THEN RAISE EXCEPTION 'Barang atau konversi satuan tidak aktif/tidak ditemukan'; END IF;
    IF NOT EXISTS (SELECT 1 FROM public.units u WHERE u.id = v_unit_id AND u.is_active) THEN
      RAISE EXCEPTION 'Satuan tidak aktif atau tidak ditemukan';
    END IF;

    v_base_quantity := round(v_quantity * v_factor, 6);
    PERFORM pg_advisory_xact_lock(hashtextextended(v_product_id::text || ':' || p_source::text || ':good', 0));
    SELECT coalesce(sum(quantity_delta_base), 0)
    INTO v_balance
    FROM public.inventory_movements
    WHERE product_id = v_product_id
      AND stock_location_id = p_source
      AND stock_condition = 'good';
    IF v_balance < v_base_quantity THEN
      RAISE EXCEPTION 'Stok sumber tidak mencukupi untuk barang % (tersedia %, diminta %)',
        v_product_id, v_balance, v_base_quantity;
    END IF;

    INSERT INTO public.stock_transfer_items(
      transfer_id, product_id, unit_id, quantity, conversion_factor_snapshot, base_quantity
    ) VALUES (
      p_transfer_id, v_product_id, v_unit_id, v_quantity, v_factor, v_base_quantity
    ) RETURNING id INTO v_line_id;

    INSERT INTO public.inventory_movements(
      product_id, stock_location_id, quantity_delta_base, stock_condition,
      movement_type, reference_type, reference_id, reference_line_id,
      occurred_at, recorded_by, notes
    ) VALUES
      (v_product_id, p_source, -v_base_quantity, 'good', 'transfer_out',
       'stock_transfer', p_transfer_id, v_line_id,
       (p_transfer_date::timestamp AT TIME ZONE 'Asia/Jakarta'), v_actor, p_notes),
      (v_product_id, p_destination, v_base_quantity, 'good', 'transfer_in',
       'stock_transfer', p_transfer_id, v_line_id,
       (p_transfer_date::timestamp AT TIME ZONE 'Asia/Jakarta'), v_actor, p_notes);
  END LOOP;

  SELECT jsonb_build_object(
    'transfer_no', p_transfer_no,
    'transfer_type', p_transfer_type,
    'source_location_id', p_source,
    'destination_location_id', p_destination,
    'transfer_date', p_transfer_date,
    'notes', p_notes,
    'items', coalesce((
      SELECT jsonb_agg(jsonb_build_object(
        'product_id', i.product_id, 'unit_id', i.unit_id,
        'quantity', i.quantity, 'base_quantity', i.base_quantity
      ) ORDER BY i.created_at, i.id)
      FROM public.stock_transfer_items i WHERE i.transfer_id = p_transfer_id
    ), '[]'::jsonb)
  ) INTO v_after;

  INSERT INTO private.audit_logs(actor_profile_id, action, entity_type, entity_id, before_data, after_data, reason)
  VALUES(v_actor, 'transfer.updated', 'stock_transfer', p_transfer_id, v_before, v_after, 'Edit transaksi transfer');

END
$$;

REVOKE ALL ON FUNCTION public.rpc_update_stock_transfer(uuid,text,text,uuid,uuid,date,jsonb,text)
  FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.rpc_update_stock_transfer(uuid,text,text,uuid,uuid,date,jsonb,text)
  TO authenticated;

COMMENT ON FUNCTION public.rpc_update_stock_transfer(uuid,text,text,uuid,uuid,date,jsonb,text)
  IS 'Edits a completed transfer with compensating ledger movements, WIB date authorization, stock sufficiency checks, and before/after audit snapshots.';

COMMIT;
