BEGIN;

CREATE OR REPLACE FUNCTION public.rpc_admin_set_product_unit_conversion_effective(
  p_product_id uuid,p_unit_id uuid,p_factor_to_base numeric,p_effective_from date
) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_actor uuid;
  v_version_id uuid;
  v_current_factor numeric(20,6);
  v_today date := (now() AT TIME ZONE 'Asia/Jakarta')::date;
BEGIN
  v_actor:=private.require_app_actor(true,NULL);
  IF p_product_id IS NULL OR p_unit_id IS NULL OR p_effective_from IS NULL OR p_factor_to_base IS NULL OR p_factor_to_base<=0 THEN
    RAISE EXCEPTION 'Barang, satuan, faktor positif, dan tanggal berlaku wajib diisi';
  END IF;
  IF NOT EXISTS(SELECT 1 FROM public.products WHERE id=p_product_id AND is_active IS TRUE AND base_unit_id<>p_unit_id) THEN
    RAISE EXCEPTION 'Barang tidak aktif atau satuan merupakan satuan dasar';
  END IF;
  IF NOT EXISTS(SELECT 1 FROM public.units WHERE id=p_unit_id AND is_active IS TRUE) THEN
    RAISE EXCEPTION 'Satuan tidak aktif atau tidak ditemukan';
  END IF;
  INSERT INTO public.product_unit_conversion_versions(product_id,unit_id,factor_to_base,effective_from,created_by)
  VALUES(p_product_id,p_unit_id,p_factor_to_base,p_effective_from,v_actor)
  RETURNING id INTO v_version_id;

  SELECT factor_to_base INTO v_current_factor
  FROM public.product_unit_conversion_versions
  WHERE product_id=p_product_id AND unit_id=p_unit_id AND effective_from<=v_today
  ORDER BY effective_from DESC,created_at DESC,id DESC LIMIT 1;

  IF v_current_factor IS NOT NULL THEN
    INSERT INTO public.product_unit_conversions(product_id,unit_id,factor_to_base,is_active)
    VALUES(p_product_id,p_unit_id,v_current_factor,TRUE)
    ON CONFLICT(product_id,unit_id) DO UPDATE
      SET factor_to_base=EXCLUDED.factor_to_base,is_active=TRUE,updated_at=now();
  ELSE
    UPDATE public.product_unit_conversions SET is_active=FALSE,updated_at=now()
    WHERE product_id=p_product_id AND unit_id=p_unit_id;
  END IF;

  PERFORM private.write_audit(v_actor,'master.product_unit_conversion.versioned','product',p_product_id,
    jsonb_build_object('unit_id',p_unit_id,'factor_to_base',p_factor_to_base,'effective_from',p_effective_from,'version_id',v_version_id));
  RETURN v_version_id;
END;
$$;

-- Keep legacy RPC callers safe: every change now creates an immutable dated version.
CREATE OR REPLACE FUNCTION public.rpc_admin_set_product_unit_conversion(
  p_product_id uuid,p_unit_id uuid,p_factor_to_base numeric
) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  RETURN public.rpc_admin_set_product_unit_conversion_effective(
    p_product_id,p_unit_id,p_factor_to_base,(now() AT TIME ZONE 'Asia/Jakarta')::date
  );
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_admin_set_product_unit_conversion(uuid,uuid,numeric)
  FROM PUBLIC,anon,service_role;
GRANT EXECUTE ON FUNCTION public.rpc_admin_set_product_unit_conversion(uuid,uuid,numeric)
  TO authenticated;


CREATE OR REPLACE FUNCTION private.sync_current_product_unit_conversion()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $
DECLARE
  v_factor numeric(20,6);
  v_today date := (now() AT TIME ZONE 'Asia/Jakarta')::date;
BEGIN
  SELECT factor_to_base INTO v_factor
  FROM public.product_unit_conversion_versions
  WHERE product_id=NEW.product_id AND unit_id=NEW.unit_id AND effective_from<=v_today
  ORDER BY effective_from DESC,created_at DESC,id DESC LIMIT 1;
  IF v_factor IS NULL THEN
    NEW.is_active:=FALSE;
  ELSE
    NEW.factor_to_base:=v_factor;
    NEW.is_active:=TRUE;
  END IF;
  NEW.updated_at:=now();
  RETURN NEW;
END;
$;
REVOKE ALL ON FUNCTION private.sync_current_product_unit_conversion()
  FROM PUBLIC,anon,authenticated,service_role;
DROP TRIGGER IF EXISTS product_unit_conversions_sync_effective ON public.product_unit_conversions;
CREATE TRIGGER product_unit_conversions_sync_effective
BEFORE INSERT OR UPDATE OF factor_to_base,is_active,product_id,unit_id
ON public.product_unit_conversions
FOR EACH ROW EXECUTE FUNCTION private.sync_current_product_unit_conversion();

COMMIT;