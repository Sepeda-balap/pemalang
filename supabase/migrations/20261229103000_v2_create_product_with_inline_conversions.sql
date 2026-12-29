BEGIN;

CREATE OR REPLACE FUNCTION public.rpc_admin_create_product_with_conversions(
  p_sku text,
  p_name text,
  p_category_id uuid,
  p_base_unit_id uuid,
  p_new_unit_code text DEFAULT NULL,
  p_new_unit_name text DEFAULT NULL,
  p_description text DEFAULT NULL,
  p_conversions jsonb DEFAULT '[]'::jsonb,
  p_effective_from date DEFAULT NULL
) RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_actor uuid;
  v_base_unit_id uuid;
  v_product_id uuid;
  v_item jsonb;
  v_unit_id uuid;
  v_factor numeric(20,6);
  v_seen uuid[] := ARRAY[]::uuid[];
  v_version_id uuid;
BEGIN
  v_actor := private.require_app_actor(true, NULL);

  IF nullif(trim(p_sku), '') IS NULL OR nullif(trim(p_name), '') IS NULL THEN
    RAISE EXCEPTION 'SKU dan nama barang wajib diisi';
  END IF;
  IF p_category_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.product_categories WHERE id=p_category_id AND is_active IS TRUE
  ) THEN
    RAISE EXCEPTION 'Kategori tidak aktif atau tidak ditemukan';
  END IF;

  IF nullif(trim(p_new_unit_code), '') IS NOT NULL OR nullif(trim(p_new_unit_name), '') IS NOT NULL THEN
    IF nullif(trim(p_new_unit_code), '') IS NULL OR nullif(trim(p_new_unit_name), '') IS NULL THEN
      RAISE EXCEPTION 'Kode dan nama satuan baru wajib diisi bersama';
    END IF;
    INSERT INTO public.units(code,name)
    VALUES (upper(trim(p_new_unit_code)),trim(p_new_unit_name))
    RETURNING id INTO v_base_unit_id;
    PERFORM private.write_audit(v_actor,'master.unit.created','unit',v_base_unit_id,
      jsonb_build_object('code',upper(trim(p_new_unit_code)),'name',trim(p_new_unit_name)));
  ELSE
    v_base_unit_id := p_base_unit_id;
    IF v_base_unit_id IS NULL OR NOT EXISTS (
      SELECT 1 FROM public.units WHERE id=v_base_unit_id AND is_active IS TRUE
    ) THEN
      RAISE EXCEPTION 'Pilih satuan dasar yang aktif atau isi satuan baru';
    END IF;
  END IF;

  IF p_conversions IS NULL OR jsonb_typeof(p_conversions) IS DISTINCT FROM 'array' THEN
    RAISE EXCEPTION 'Daftar konversi harus berupa array';
  END IF;
  IF jsonb_array_length(p_conversions)>20 THEN
    RAISE EXCEPTION 'Maksimal 20 satuan kemasan per barang';
  END IF;
  IF jsonb_array_length(p_conversions)>0 AND p_effective_from IS NULL THEN
    RAISE EXCEPTION 'Tanggal berlaku konversi wajib diisi';
  END IF;

  INSERT INTO public.products(sku,name,category_id,base_unit_id,description)
  VALUES(trim(p_sku),trim(p_name),p_category_id,v_base_unit_id,nullif(trim(p_description),''))
  RETURNING id INTO v_product_id;

  FOR v_item IN SELECT value FROM jsonb_array_elements(p_conversions) LOOP
    IF jsonb_typeof(v_item) IS DISTINCT FROM 'object'
       OR nullif(v_item->>'unit_id','') IS NULL
       OR nullif(v_item->>'factor_to_base','') IS NULL THEN
      RAISE EXCEPTION 'Setiap konversi memerlukan satuan dan faktor';
    END IF;
    v_unit_id := (v_item->>'unit_id')::uuid;
    v_factor := (v_item->>'factor_to_base')::numeric(20,6);
    IF v_unit_id=v_base_unit_id OR v_factor IS NULL OR v_factor<=0 THEN
      RAISE EXCEPTION 'Satuan kemasan harus berbeda dari satuan dasar dan faktor harus positif';
    END IF;
    IF v_unit_id=ANY(v_seen) THEN RAISE EXCEPTION 'Satuan kemasan tidak boleh duplikat'; END IF;
    v_seen := array_append(v_seen,v_unit_id);
    IF NOT EXISTS (SELECT 1 FROM public.units WHERE id=v_unit_id AND is_active IS TRUE) THEN
      RAISE EXCEPTION 'Satuan kemasan tidak aktif atau tidak ditemukan';
    END IF;

    INSERT INTO public.product_unit_conversion_versions(product_id,unit_id,factor_to_base,effective_from,created_by)
    VALUES(v_product_id,v_unit_id,v_factor,p_effective_from,v_actor)
    RETURNING id INTO v_version_id;

    INSERT INTO public.product_unit_conversions(product_id,unit_id,factor_to_base,is_active)
    VALUES(v_product_id,v_unit_id,v_factor,TRUE)
    ON CONFLICT(product_id,unit_id) DO UPDATE
      SET factor_to_base=EXCLUDED.factor_to_base,is_active=TRUE,updated_at=now();
  END LOOP;

  PERFORM private.write_audit(v_actor,'master.product.created','product',v_product_id,
    jsonb_build_object('sku',trim(p_sku),'name',trim(p_name),'base_unit_id',v_base_unit_id,
      'conversion_count',jsonb_array_length(p_conversions),'conversion_effective_from',p_effective_from));
  RETURN v_product_id;
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_admin_create_product_with_conversions(text,text,uuid,uuid,text,text,text,jsonb,date)
  FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.rpc_admin_create_product_with_conversions(text,text,uuid,uuid,text,text,text,jsonb,date)
  TO authenticated;

COMMIT;