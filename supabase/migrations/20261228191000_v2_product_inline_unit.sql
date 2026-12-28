BEGIN;

CREATE OR REPLACE FUNCTION public.rpc_admin_create_product_with_unit(
  p_sku text,
  p_name text,
  p_category_id uuid,
  p_base_unit_id uuid,
  p_new_unit_code text DEFAULT NULL,
  p_new_unit_name text DEFAULT NULL,
  p_description text DEFAULT NULL
) RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_actor uuid;
  v_unit_id uuid;
  v_product_id uuid;
BEGIN
  v_actor := private.require_app_actor(true, NULL);

  IF nullif(trim(p_new_unit_code), '') IS NOT NULL
     OR nullif(trim(p_new_unit_name), '') IS NOT NULL THEN
    IF nullif(trim(p_new_unit_code), '') IS NULL
       OR nullif(trim(p_new_unit_name), '') IS NULL THEN
      RAISE EXCEPTION 'Kode dan nama satuan baru wajib diisi bersama';
    END IF;
    INSERT INTO public.units(code, name)
    VALUES (upper(trim(p_new_unit_code)), trim(p_new_unit_name))
    RETURNING id INTO v_unit_id;
    PERFORM private.write_audit(
      v_actor, 'master.unit.created', 'unit', v_unit_id,
      jsonb_build_object('code', upper(trim(p_new_unit_code)), 'name', trim(p_new_unit_name))
    );
  ELSE
    v_unit_id := p_base_unit_id;
    IF v_unit_id IS NULL OR NOT EXISTS (
      SELECT 1 FROM public.units WHERE id = v_unit_id AND is_active IS TRUE
    ) THEN
      RAISE EXCEPTION 'Pilih satuan dasar yang aktif atau isi satuan baru';
    END IF;
  END IF;

  IF nullif(trim(p_sku), '') IS NULL OR nullif(trim(p_name), '') IS NULL THEN
    RAISE EXCEPTION 'SKU dan nama barang wajib diisi';
  END IF;
  IF p_category_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.product_categories WHERE id = p_category_id AND is_active IS TRUE
  ) THEN
    RAISE EXCEPTION 'Kategori tidak aktif atau tidak ditemukan';
  END IF;

  INSERT INTO public.products(sku, name, category_id, base_unit_id, description)
  VALUES (trim(p_sku), trim(p_name), p_category_id, v_unit_id, nullif(trim(p_description), ''))
  RETURNING id INTO v_product_id;

  PERFORM private.write_audit(
    v_actor, 'master.product.created', 'product', v_product_id,
    jsonb_build_object('sku', trim(p_sku), 'name', trim(p_name), 'base_unit_id', v_unit_id)
  );
  RETURN v_product_id;
END
$$;

REVOKE ALL ON FUNCTION public.rpc_admin_create_product_with_unit(text,text,uuid,uuid,text,text,text)
  FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.rpc_admin_create_product_with_unit(text,text,uuid,uuid,text,text,text)
  TO authenticated;

COMMIT;
