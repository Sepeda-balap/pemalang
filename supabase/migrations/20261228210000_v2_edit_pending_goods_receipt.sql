BEGIN;

CREATE OR REPLACE FUNCTION public.rpc_update_pending_goods_receipt(
  p_receipt_id uuid,
  p_receipt_no text,
  p_supplier_id uuid,
  p_receipt_date date,
  p_items jsonb,
  p_notes text DEFAULT NULL
) RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  a uuid;
  h public.goods_receipts%ROWTYPE;
  x jsonb;
  pid uuid;
  uid uuid;
  q numeric(20,6);
  f numeric(20,6);
  cond text;
  before_data jsonb;
  after_data jsonb;
BEGIN
  SELECT * INTO h
  FROM public.goods_receipts
  WHERE id = p_receipt_id
  FOR UPDATE;

  IF NOT FOUND OR h.status <> 'pending_pricing' THEN
    RAISE EXCEPTION 'Hanya penerimaan yang masih menunggu harga dapat diedit';
  END IF;

  a := private.require_app_actor(false, h.receipt_date);
  PERFORM private.require_app_actor(false, p_receipt_date);

  IF coalesce(length(trim(p_receipt_no)), 0) = 0 THEN
    RAISE EXCEPTION 'Nomor penerimaan wajib diisi';
  END IF;
  IF p_receipt_date IS NULL OR p_receipt_date > (now() AT TIME ZONE 'Asia/Jakarta')::date THEN
    RAISE EXCEPTION 'Tanggal penerimaan tidak valid';
  END IF;
  IF p_supplier_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.suppliers WHERE id = p_supplier_id AND is_active IS TRUE
  ) THEN
    RAISE EXCEPTION 'Pemasok tidak aktif atau tidak ditemukan';
  END IF;
  IF jsonb_typeof(p_items) IS DISTINCT FROM 'array' OR jsonb_array_length(p_items) = 0 THEN
    RAISE EXCEPTION 'Minimal satu barang harus dicatat';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.goods_receipts
    WHERE receipt_no = trim(p_receipt_no) AND id <> p_receipt_id
  ) THEN
    RAISE EXCEPTION 'Nomor penerimaan sudah digunakan';
  END IF;

  SELECT jsonb_build_object(
    'receipt_no', h.receipt_no,
    'supplier_id', h.supplier_id,
    'receipt_date', h.receipt_date,
    'destination_location_id', h.destination_location_id,
    'notes', h.notes,
    'items', coalesce((
      SELECT jsonb_agg(jsonb_build_object(
        'id', i.id, 'product_id', i.product_id, 'unit_id', i.unit_id,
        'quantity', i.quantity, 'condition', i.condition, 'notes', i.notes
      ) ORDER BY i.created_at, i.id)
      FROM public.goods_receipt_items i WHERE i.receipt_id = h.id
    ), '[]'::jsonb)
  ) INTO before_data;

  FOR x IN SELECT value FROM jsonb_array_elements(p_items) LOOP
    pid := (x->>'product_id')::uuid;
    uid := (x->>'unit_id')::uuid;
    q := (x->>'quantity')::numeric;
    cond := coalesce(x->>'condition', 'good');

    IF q IS NULL OR q <= 0 THEN
      RAISE EXCEPTION 'Jumlah barang harus lebih dari nol';
    END IF;
    IF cond NOT IN ('good', 'damaged', 'reject', 'expired') THEN
      RAISE EXCEPTION 'Kondisi barang tidak valid';
    END IF;

    SELECT CASE WHEN p.base_unit_id = uid THEN 1::numeric(20,6) ELSE c.factor_to_base END
    INTO f
    FROM public.products p
    LEFT JOIN public.product_unit_conversions c
      ON c.product_id = p.id AND c.unit_id = uid AND c.is_active IS TRUE
    WHERE p.id = pid AND p.is_active IS TRUE
      AND (p.base_unit_id = uid OR c.id IS NOT NULL);

    IF f IS NULL THEN
      RAISE EXCEPTION 'Barang atau konversi satuan tidak tersedia';
    END IF;
  END LOOP;

  IF EXISTS (
    SELECT 1
    FROM (
      SELECT value->>'product_id' product_id, value->>'unit_id' unit_id
      FROM jsonb_array_elements(p_items)
    ) d
    GROUP BY product_id, unit_id
    HAVING count(*) > 1
  ) THEN
    RAISE EXCEPTION 'Barang dan satuan yang sama harus digabung dalam satu baris';
  END IF;

  UPDATE public.goods_receipts
  SET receipt_no = trim(p_receipt_no),
      supplier_id = p_supplier_id,
      receipt_date = p_receipt_date,
      notes = p_notes,
      updated_at = now()
  WHERE id = p_receipt_id;

  DELETE FROM public.goods_receipt_items WHERE receipt_id = p_receipt_id;

  FOR x IN SELECT value FROM jsonb_array_elements(p_items) LOOP
    pid := (x->>'product_id')::uuid;
    uid := (x->>'unit_id')::uuid;
    q := (x->>'quantity')::numeric;
    cond := coalesce(x->>'condition', 'good');

    SELECT CASE WHEN p.base_unit_id = uid THEN 1::numeric(20,6) ELSE c.factor_to_base END
    INTO f
    FROM public.products p
    LEFT JOIN public.product_unit_conversions c
      ON c.product_id = p.id AND c.unit_id = uid AND c.is_active IS TRUE
    WHERE p.id = pid AND p.is_active IS TRUE
      AND (p.base_unit_id = uid OR c.id IS NOT NULL);

    INSERT INTO public.goods_receipt_items(
      receipt_id, product_id, unit_id, quantity,
      conversion_factor_snapshot, base_quantity, condition, notes
    ) VALUES (
      p_receipt_id, pid, uid, q, f, q * f, cond, x->>'notes'
    );
  END LOOP;

  SELECT jsonb_build_object(
    'receipt_no', r.receipt_no,
    'supplier_id', r.supplier_id,
    'receipt_date', r.receipt_date,
    'destination_location_id', r.destination_location_id,
    'notes', r.notes,
    'items', coalesce((
      SELECT jsonb_agg(jsonb_build_object(
        'id', i.id, 'product_id', i.product_id, 'unit_id', i.unit_id,
        'quantity', i.quantity, 'condition', i.condition, 'notes', i.notes
      ) ORDER BY i.created_at, i.id)
      FROM public.goods_receipt_items i WHERE i.receipt_id = r.id
    ), '[]'::jsonb)
  ) INTO after_data
  FROM public.goods_receipts r WHERE r.id = p_receipt_id;

  PERFORM private.write_audit(
    a, 'receipt.edited', 'goods_receipt', p_receipt_id,
    jsonb_build_object('before', before_data, 'after', after_data)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_update_pending_goods_receipt(uuid,text,uuid,date,jsonb,text)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.rpc_update_pending_goods_receipt(uuid,text,uuid,date,jsonb,text)
  TO authenticated;

COMMIT;
