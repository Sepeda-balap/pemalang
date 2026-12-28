BEGIN;
ALTER TABLE public.inventory_movements DROP CONSTRAINT inventory_movements_movement_type_check;
ALTER TABLE public.inventory_movements ADD CONSTRAINT inventory_movements_movement_type_check
CHECK (movement_type = ANY (ARRAY['receipt','opening_balance','transfer_out','transfer_in','sale','return_out','return_in','adjustment_in','adjustment_out','writeoff','reversal','return_edit_reversal']::text[]));
ALTER TABLE private.inventory_cost_movements DROP CONSTRAINT inventory_cost_movements_movement_type_check;
ALTER TABLE private.inventory_cost_movements ADD CONSTRAINT inventory_cost_movements_movement_type_check
CHECK (movement_type = ANY (ARRAY['receipt','sale_cogs','condition_reclassification','writeoff','opening_balance','reversal','adjustment','return_edit_reversal']::text[]));
CREATE OR REPLACE FUNCTION public.rpc_update_stock_return(p_return_id uuid, p_return_no text, p_source_location_id uuid, p_destination_location_id uuid, p_return_date date, p_items jsonb, p_notes text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_actor uuid;
  h public.stock_returns%ROWTYPE;
  x jsonb;
  old_item record;
  cost_row record;
  v_product_id uuid;
  v_unit_id uuid;
  v_quantity numeric(20,6);
  v_factor numeric(20,6);
  v_base_quantity numeric(20,6);
  v_condition text;
  v_source_type text;
  v_destination_type text;
  v_available numeric(20,6);
  v_sellable_q numeric(20,6);
  v_sellable_v numeric(20,2);
  v_avg numeric(20,6);
  v_non_q numeric(20,6);
  v_non_v numeric(20,2);
  v_delta_value numeric(20,2);
  v_after_q numeric(20,6);
  v_after_v numeric(20,2);
  v_after_non_q numeric(20,6);
  v_after_non_v numeric(20,2);
  v_line_id uuid;
  v_before jsonb;
  v_after jsonb;
  v_first_cost_at timestamptz;
BEGIN
  SELECT * INTO h FROM public.stock_returns
  WHERE id = p_return_id FOR UPDATE;

  IF NOT FOUND OR h.status <> 'posted' THEN
    RAISE EXCEPTION 'Hanya retur yang sudah diposting dapat diedit';
  END IF;

  v_actor := private.require_app_actor(false, h.return_date);
  PERFORM private.require_app_actor(false, p_return_date);

  IF EXISTS (
    SELECT 1 FROM private.audit_logs
    WHERE entity_id = p_return_id AND action = 'stock_return.edited'
  ) THEN
    RAISE EXCEPTION 'Retur ini sudah pernah diedit. Koreksi lanjutan memerlukan pemeriksaan ledger Admin.';
  END IF;

  IF coalesce(length(trim(p_return_no)), 0) = 0 THEN
    RAISE EXCEPTION 'Nomor retur wajib diisi';
  END IF;
  IF p_return_date IS NULL OR p_return_date > (now() AT TIME ZONE 'Asia/Jakarta')::date THEN
    RAISE EXCEPTION 'Tanggal retur tidak valid';
  END IF;
  IF EXISTS (SELECT 1 FROM public.stock_returns WHERE return_no = trim(p_return_no) AND id <> p_return_id) THEN
    RAISE EXCEPTION 'Nomor retur sudah digunakan';
  END IF;

  SELECT location_type INTO v_source_type
  FROM public.stock_locations WHERE id = p_source_location_id AND is_active IS TRUE;
  SELECT location_type INTO v_destination_type
  FROM public.stock_locations WHERE id = p_destination_location_id AND is_active IS TRUE;
  IF v_source_type IS NULL OR v_source_type NOT IN ('vehicle','salesperson')
     OR v_destination_type IS DISTINCT FROM 'central_warehouse'
     OR p_source_location_id = p_destination_location_id THEN
    RAISE EXCEPTION 'Lokasi retur tidak valid';
  END IF;

  IF jsonb_typeof(p_items) IS DISTINCT FROM 'array' OR jsonb_array_length(p_items) = 0 THEN
    RAISE EXCEPTION 'Minimal satu barang harus dicatat';
  END IF;

  SELECT jsonb_build_object(
    'return_no',h.return_no,'source_location_id',h.source_location_id,
    'destination_location_id',h.destination_location_id,'return_date',h.return_date,
    'notes',h.notes,
    'items',coalesce((SELECT jsonb_agg(jsonb_build_object(
      'id',i.id,'product_id',i.product_id,'unit_id',i.unit_id,
      'quantity',i.quantity,'condition',i.condition,'notes',i.notes
    ) ORDER BY i.created_at,i.id) FROM public.stock_return_items i WHERE i.return_id=h.id),'[]'::jsonb)
  ) INTO v_before;

  -- Validate all replacement lines before touching the old ledger.
  FOR x IN SELECT value FROM jsonb_array_elements(p_items) LOOP
    v_product_id := (x->>'product_id')::uuid;
    v_unit_id := (x->>'unit_id')::uuid;
    v_quantity := (x->>'quantity')::numeric;
    v_condition := x->>'condition';
    IF v_quantity IS NULL OR v_quantity <= 0 THEN RAISE EXCEPTION 'Jumlah retur harus lebih dari nol'; END IF;
    IF v_condition NOT IN ('good','damaged','reject','expired') THEN RAISE EXCEPTION 'Kondisi barang retur tidak valid'; END IF;
    SELECT CASE WHEN p.base_unit_id=v_unit_id THEN 1::numeric(20,6) ELSE c.factor_to_base END
    INTO v_factor
    FROM public.products p
    LEFT JOIN public.product_unit_conversions c ON c.product_id=p.id AND c.unit_id=v_unit_id AND c.is_active IS TRUE
    WHERE p.id=v_product_id AND p.is_active IS TRUE
      AND (p.base_unit_id=v_unit_id OR c.id IS NOT NULL);
    IF v_factor IS NULL THEN RAISE EXCEPTION 'Barang atau satuan tidak aktif'; END IF;
  END LOOP;

  IF EXISTS (
    SELECT 1 FROM (
      SELECT value->>'product_id' product_id,value->>'unit_id' unit_id,value->>'condition' condition
      FROM jsonb_array_elements(p_items)
    ) d GROUP BY product_id,unit_id,condition HAVING count(*)>1
  ) THEN RAISE EXCEPTION 'Barang, satuan, dan kondisi yang sama harus digabung';
  END IF;

  -- The old return must still be fully present at its destination to reverse.
  FOR old_item IN
    SELECT i.product_id,i.condition,i.base_quantity,
           h.destination_location_id destination_location_id
    FROM public.stock_return_items i
    WHERE i.return_id=p_return_id
  LOOP
    SELECT coalesce(sum(quantity_delta_base),0) INTO v_available
    FROM public.inventory_movements
    WHERE product_id=old_item.product_id
      AND stock_location_id=old_item.destination_location_id
      AND stock_condition=old_item.condition;
    IF v_available < old_item.base_quantity THEN
      RAISE EXCEPTION 'Stok tujuan untuk barang % sudah digunakan; pembalikan retur akan membuat stok negatif',old_item.product_id;
    END IF;
  END LOOP;

  -- Reclassification reversals are safe only if no later cost-ledger event
  -- exists for the affected SKU. This avoids silently rewriting downstream COGS.
  FOR cost_row IN
    SELECT DISTINCT product_id, min(created_at) first_at
    FROM private.inventory_cost_movements
    WHERE reference_type='stock_return' AND reference_id=p_return_id
    GROUP BY product_id
  LOOP
    IF EXISTS (
      SELECT 1 FROM private.inventory_cost_movements cm
      WHERE cm.product_id=cost_row.product_id
        AND cm.created_at>cost_row.first_at
        AND NOT (cm.reference_type='stock_return' AND cm.reference_id=p_return_id)
    ) THEN
      RAISE EXCEPTION 'HPP barang % sudah dipakai transaksi berikutnya; edit retur ditolak agar HPP/laba tidak berubah diam-diam',cost_row.product_id;
    END IF;
  END LOOP;


  -- Editing a return after later cost-ledger activity for any involved SKU
  -- could change moving-average HPP or historical COGS. Block that case.
  IF EXISTS (
    SELECT 1
    FROM private.inventory_cost_movements cm
    WHERE cm.product_id IN (
      SELECT i.product_id FROM public.stock_return_items i WHERE i.return_id=p_return_id
      UNION
      SELECT (e.value->>'product_id')::uuid FROM jsonb_array_elements(p_items) e(value)
    )
      AND cm.created_at > h.posted_at
      AND NOT (cm.reference_type='stock_return' AND cm.reference_id=p_return_id)
  ) THEN
    RAISE EXCEPTION 'HPP barang sudah berubah setelah retur diposting; edit ditolak agar saldo HPP dan laba historis tetap konsisten';
  END IF;

  -- Reverse the original stock movements with compensating movements.
  FOR old_item IN
    SELECT * FROM public.inventory_movements
    WHERE reference_type='stock_return' AND reference_id=p_return_id
      AND reversal_of_id IS NULL
  LOOP
    INSERT INTO public.inventory_movements(
      product_id,stock_location_id,quantity_delta_base,stock_condition,
      movement_type,reference_type,reference_id,reference_line_id,
      recorded_by,reversal_of_id,notes
    ) VALUES (
      old_item.product_id,old_item.stock_location_id,-old_item.quantity_delta_base,
      old_item.stock_condition,'return_edit_reversal','stock_return_edit',
      p_return_id,old_item.reference_line_id,v_actor,old_item.id,
      'Pembalikan pergerakan retur sebelum edit'
    );
  END LOOP;

  -- Reverse any original cost-pool reclassification with compensating ledger rows.
  FOR cost_row IN
    SELECT * FROM private.inventory_cost_movements
    WHERE reference_type='stock_return' AND reference_id=p_return_id
    ORDER BY created_at,id
  LOOP
    SELECT sellable_quantity_base,sellable_inventory_value,average_unit_cost,
           non_sellable_quantity_base,non_sellable_inventory_value
    INTO v_sellable_q,v_sellable_v,v_avg,v_non_q,v_non_v
    FROM private.inventory_cost_balances
    WHERE product_id=cost_row.product_id FOR UPDATE;

    IF cost_row.cost_pool='sellable' THEN
      v_after_q := v_sellable_q-cost_row.quantity_delta_base;
      v_after_v := v_sellable_v-cost_row.value_delta;
      IF v_after_q<0 OR v_after_v<0 THEN RAISE EXCEPTION 'Saldo HPP sellable tidak cukup untuk membalik retur'; END IF;
      UPDATE private.inventory_cost_balances
      SET sellable_quantity_base=v_after_q,sellable_inventory_value=v_after_v,
          average_unit_cost=CASE WHEN v_after_q=0 THEN 0 ELSE v_after_v/v_after_q END,
          version=version+1,updated_at=now()
      WHERE product_id=cost_row.product_id;
      INSERT INTO private.inventory_cost_movements(
        product_id,cost_pool,movement_type,reference_type,reference_id,reference_line_id,
        quantity_delta_base,value_delta,average_cost_before,average_cost_after,
        quantity_after,value_after,created_by
      ) VALUES(cost_row.product_id,'sellable','return_edit_reversal','stock_return_edit',
        p_return_id,cost_row.reference_line_id,-cost_row.quantity_delta_base,-cost_row.value_delta,
        v_avg,CASE WHEN v_after_q=0 THEN 0 ELSE v_after_v/v_after_q END,
        v_after_q,v_after_v,v_actor);
    ELSE
      v_after_non_q := v_non_q-cost_row.quantity_delta_base;
      v_after_non_v := v_non_v-cost_row.value_delta;
      IF v_after_non_q<0 OR v_after_non_v<0 THEN RAISE EXCEPTION 'Saldo HPP non-sellable tidak cukup untuk membalik retur'; END IF;
      UPDATE private.inventory_cost_balances
      SET non_sellable_quantity_base=v_after_non_q,non_sellable_inventory_value=v_after_non_v,
          version=version+1,updated_at=now()
      WHERE product_id=cost_row.product_id;
      INSERT INTO private.inventory_cost_movements(
        product_id,cost_pool,movement_type,reference_type,reference_id,reference_line_id,
        quantity_delta_base,value_delta,average_cost_before,average_cost_after,
        quantity_after,value_after,created_by
      ) VALUES(cost_row.product_id,'non_sellable','return_edit_reversal','stock_return_edit',
        p_return_id,cost_row.reference_line_id,-cost_row.quantity_delta_base,-cost_row.value_delta,
        v_avg,v_avg,v_after_non_q,v_after_non_v,v_actor);
    END IF;
  END LOOP;

  DELETE FROM public.stock_return_items WHERE return_id=p_return_id;
  UPDATE public.stock_returns
  SET return_no=trim(p_return_no),source_location_id=p_source_location_id,
      destination_location_id=p_destination_location_id,return_date=p_return_date,
      notes=p_notes,updated_at=now()
  WHERE id=p_return_id;

  -- Post the edited return under the same transaction identity.
  FOR x IN SELECT value FROM jsonb_array_elements(p_items) LOOP
    v_product_id := (x->>'product_id')::uuid;
    v_unit_id := (x->>'unit_id')::uuid;
    v_quantity := (x->>'quantity')::numeric;
    v_condition := x->>'condition';
    SELECT CASE WHEN p.base_unit_id=v_unit_id THEN 1::numeric(20,6) ELSE c.factor_to_base END
    INTO v_factor
    FROM public.products p
    LEFT JOIN public.product_unit_conversions c ON c.product_id=p.id AND c.unit_id=v_unit_id AND c.is_active IS TRUE
    WHERE p.id=v_product_id AND p.is_active IS TRUE
      AND (p.base_unit_id=v_unit_id OR c.id IS NOT NULL);
    v_base_quantity := v_quantity*v_factor;

    PERFORM pg_advisory_xact_lock(hashtextextended(v_product_id::text||':'||p_source_location_id::text||':good',0));
    SELECT coalesce(sum(quantity_delta_base),0) INTO v_available
    FROM public.inventory_movements
    WHERE product_id=v_product_id AND stock_location_id=p_source_location_id AND stock_condition='good';
    IF v_available<v_base_quantity THEN
      RAISE EXCEPTION 'Stok baik di lokasi asal tidak cukup untuk barang %',v_product_id;
    END IF;

    INSERT INTO public.stock_return_items(return_id,product_id,unit_id,quantity,conversion_factor_snapshot,base_quantity,condition,notes)
    VALUES(p_return_id,v_product_id,v_unit_id,v_quantity,v_factor,v_base_quantity,v_condition,x->>'notes')
    RETURNING id INTO v_line_id;

    INSERT INTO public.inventory_movements(
      product_id,stock_location_id,quantity_delta_base,stock_condition,movement_type,
      reference_type,reference_id,reference_line_id,recorded_by
    ) VALUES
      (v_product_id,p_source_location_id,-v_base_quantity,'good','return_out','stock_return',p_return_id,v_line_id,v_actor),
      (v_product_id,p_destination_location_id,v_base_quantity,v_condition,'return_in','stock_return',p_return_id,v_line_id,v_actor);

    IF v_condition<>'good' THEN
      SELECT sellable_quantity_base,sellable_inventory_value,average_unit_cost,
             non_sellable_quantity_base,non_sellable_inventory_value
      INTO v_sellable_q,v_sellable_v,v_avg,v_non_q,v_non_v
      FROM private.inventory_cost_balances WHERE product_id=v_product_id FOR UPDATE;
      IF NOT FOUND OR v_sellable_q<v_base_quantity THEN
        RAISE EXCEPTION 'Saldo HPP barang % tidak cukup untuk klasifikasi kondisi',v_product_id;
      END IF;
      v_delta_value:=round(v_base_quantity*v_avg,2);
      v_after_q:=v_sellable_q-v_base_quantity;
      v_after_v:=greatest(0,v_sellable_v-v_delta_value);
      v_after_non_q:=v_non_q+v_base_quantity;
      v_after_non_v:=v_non_v+v_delta_value;
      UPDATE private.inventory_cost_balances
      SET sellable_quantity_base=v_after_q,sellable_inventory_value=v_after_v,
          average_unit_cost=CASE WHEN v_after_q=0 THEN 0 ELSE v_avg END,
          non_sellable_quantity_base=v_after_non_q,non_sellable_inventory_value=v_after_non_v,
          version=version+1,updated_at=now()
      WHERE product_id=v_product_id;
      INSERT INTO private.inventory_cost_movements(
        product_id,cost_pool,movement_type,reference_type,reference_id,reference_line_id,
        quantity_delta_base,value_delta,average_cost_before,average_cost_after,
        quantity_after,value_after,created_by
      ) VALUES
        (v_product_id,'sellable','condition_reclassification','stock_return',p_return_id,v_line_id,
         -v_base_quantity,-v_delta_value,v_avg,CASE WHEN v_after_q=0 THEN 0 ELSE v_avg END,
         v_after_q,v_after_v,v_actor),
        (v_product_id,'non_sellable','condition_reclassification','stock_return',p_return_id,v_line_id,
         v_base_quantity,v_delta_value,v_avg,v_avg,v_after_non_q,v_after_non_v,v_actor);
    END IF;
  END LOOP;

  SELECT jsonb_build_object(
    'return_no',r.return_no,'source_location_id',r.source_location_id,
    'destination_location_id',r.destination_location_id,'return_date',r.return_date,
    'notes',r.notes,
    'items',coalesce((SELECT jsonb_agg(jsonb_build_object(
      'id',i.id,'product_id',i.product_id,'unit_id',i.unit_id,
      'quantity',i.quantity,'condition',i.condition,'notes',i.notes
    ) ORDER BY i.created_at,i.id) FROM public.stock_return_items i WHERE i.return_id=r.id),'[]'::jsonb)
  ) INTO v_after FROM public.stock_returns r WHERE r.id=p_return_id;

  PERFORM private.write_audit(v_actor,'stock_return.edited','stock_return',p_return_id,
    jsonb_build_object('before',v_before,'after',v_after));
END;
$function$

REVOKE ALL ON FUNCTION public.rpc_update_stock_return(uuid,text,uuid,uuid,date,jsonb,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.rpc_update_stock_return(uuid,text,uuid,uuid,date,jsonb,text) TO authenticated;
COMMIT;