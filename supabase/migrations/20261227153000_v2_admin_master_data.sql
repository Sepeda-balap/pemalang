BEGIN;

-- Admin-only master-data creation. Vehicle and salesperson records create
-- their corresponding stock locations in the same transaction.

CREATE OR REPLACE FUNCTION public.rpc_admin_create_category(
  p_name text, p_description text DEFAULT NULL
) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_actor uuid; v_id uuid;
BEGIN
  v_actor := private.require_app_actor(true, NULL);
  IF coalesce(length(trim(p_name)), 0) = 0 THEN RAISE EXCEPTION 'Nama kategori wajib diisi'; END IF;
  INSERT INTO public.product_categories(name, description)
  VALUES(trim(p_name), nullif(trim(p_description), '')) RETURNING id INTO v_id;
  PERFORM private.write_audit(v_actor, 'master.category.created', 'product_category', v_id, jsonb_build_object('name', trim(p_name)));
  RETURN v_id;
END $$;

CREATE OR REPLACE FUNCTION public.rpc_admin_create_unit(
  p_code text, p_name text
) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_actor uuid; v_id uuid;
BEGIN
  v_actor := private.require_app_actor(true, NULL);
  IF coalesce(length(trim(p_code)), 0) = 0 OR coalesce(length(trim(p_name)), 0) = 0 THEN
    RAISE EXCEPTION 'Kode dan nama satuan wajib diisi';
  END IF;
  INSERT INTO public.units(code, name) VALUES(upper(trim(p_code)), trim(p_name)) RETURNING id INTO v_id;
  PERFORM private.write_audit(v_actor, 'master.unit.created', 'unit', v_id, jsonb_build_object('code', upper(trim(p_code)), 'name', trim(p_name)));
  RETURN v_id;
END $$;

CREATE OR REPLACE FUNCTION public.rpc_admin_create_product(
  p_sku text, p_name text, p_category_id uuid, p_base_unit_id uuid, p_description text DEFAULT NULL
) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_actor uuid; v_id uuid;
BEGIN
  v_actor := private.require_app_actor(true, NULL);
  IF coalesce(length(trim(p_sku)), 0) = 0 OR coalesce(length(trim(p_name)), 0) = 0 THEN
    RAISE EXCEPTION 'SKU dan nama barang wajib diisi';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.units WHERE id = p_base_unit_id AND is_active) THEN
    RAISE EXCEPTION 'Satuan dasar tidak aktif atau tidak ditemukan';
  END IF;
  IF p_category_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.product_categories WHERE id = p_category_id AND is_active) THEN
    RAISE EXCEPTION 'Kategori tidak aktif atau tidak ditemukan';
  END IF;
  INSERT INTO public.products(sku, name, category_id, base_unit_id, description)
  VALUES(upper(trim(p_sku)), trim(p_name), p_category_id, p_base_unit_id, nullif(trim(p_description), ''))
  RETURNING id INTO v_id;
  PERFORM private.write_audit(v_actor, 'master.product.created', 'product', v_id, jsonb_build_object('sku', upper(trim(p_sku)), 'name', trim(p_name), 'base_unit_id', p_base_unit_id));
  RETURN v_id;
END $$;

CREATE OR REPLACE FUNCTION public.rpc_admin_set_product_unit_conversion(
  p_product_id uuid, p_unit_id uuid, p_factor_to_base numeric
) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_actor uuid; v_id uuid;
BEGIN
  v_actor := private.require_app_actor(true, NULL);
  IF p_factor_to_base IS NULL OR p_factor_to_base <= 0 THEN RAISE EXCEPTION 'Faktor konversi harus lebih dari nol'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.products WHERE id = p_product_id AND is_active AND base_unit_id <> p_unit_id) THEN
    RAISE EXCEPTION 'Barang tidak aktif atau satuan adalah satuan dasar';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.units WHERE id = p_unit_id AND is_active) THEN
    RAISE EXCEPTION 'Satuan tidak aktif atau tidak ditemukan';
  END IF;
  INSERT INTO public.product_unit_conversions(product_id, unit_id, factor_to_base, is_active)
  VALUES(p_product_id, p_unit_id, p_factor_to_base, true)
  ON CONFLICT(product_id, unit_id) DO UPDATE
    SET factor_to_base = EXCLUDED.factor_to_base, is_active = true, updated_at = now()
  RETURNING id INTO v_id;
  PERFORM private.write_audit(v_actor, 'master.product_unit_conversion.saved', 'product', p_product_id, jsonb_build_object('unit_id', p_unit_id, 'factor_to_base', p_factor_to_base));
  RETURN v_id;
END $$;

CREATE OR REPLACE FUNCTION public.rpc_admin_create_supplier(
  p_supplier_code text, p_name text, p_phone text DEFAULT NULL, p_address text DEFAULT NULL
) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_actor uuid; v_id uuid;
BEGIN
  v_actor := private.require_app_actor(true, NULL);
  IF coalesce(length(trim(p_name)), 0) = 0 THEN RAISE EXCEPTION 'Nama pemasok wajib diisi'; END IF;
  INSERT INTO public.suppliers(supplier_code, name, phone, address)
  VALUES(nullif(upper(trim(p_supplier_code)), ''), trim(p_name), nullif(trim(p_phone), ''), nullif(trim(p_address), ''))
  RETURNING id INTO v_id;
  PERFORM private.write_audit(v_actor, 'master.supplier.created', 'supplier', v_id, jsonb_build_object('name', trim(p_name)));
  RETURN v_id;
END $$;

CREATE OR REPLACE FUNCTION public.rpc_admin_create_vehicle(
  p_vehicle_code text, p_name text, p_license_plate text, p_notes text DEFAULT NULL
) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_actor uuid; v_id uuid;
BEGIN
  v_actor := private.require_app_actor(true, NULL);
  IF coalesce(length(trim(p_vehicle_code)), 0) = 0 OR coalesce(length(trim(p_name)), 0) = 0 OR coalesce(length(trim(p_license_plate)), 0) = 0 THEN
    RAISE EXCEPTION 'Kode, nama kendaraan, dan nomor polisi wajib diisi';
  END IF;
  INSERT INTO public.vehicles(vehicle_code, name, license_plate, notes)
  VALUES(upper(trim(p_vehicle_code)), trim(p_name), upper(trim(p_license_plate)), nullif(trim(p_notes), ''))
  RETURNING id INTO v_id;
  INSERT INTO public.stock_locations(location_type, name, vehicle_id)
  VALUES('vehicle', trim(p_name) || ' (' || upper(trim(p_license_plate)) || ')', v_id);
  PERFORM private.write_audit(v_actor, 'master.vehicle.created', 'vehicle', v_id, jsonb_build_object('vehicle_code', upper(trim(p_vehicle_code)), 'license_plate', upper(trim(p_license_plate))));
  RETURN v_id;
END $$;

CREATE OR REPLACE FUNCTION public.rpc_admin_create_driver(
  p_driver_code text, p_full_name text, p_phone text DEFAULT NULL
) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_actor uuid; v_id uuid;
BEGIN
  v_actor := private.require_app_actor(true, NULL);
  IF coalesce(length(trim(p_full_name)), 0) = 0 THEN RAISE EXCEPTION 'Nama driver wajib diisi'; END IF;
  INSERT INTO public.drivers(driver_code, full_name, phone)
  VALUES(nullif(upper(trim(p_driver_code)), ''), trim(p_full_name), nullif(trim(p_phone), ''))
  RETURNING id INTO v_id;
  PERFORM private.write_audit(v_actor, 'master.driver.created', 'driver', v_id, jsonb_build_object('full_name', trim(p_full_name)));
  RETURN v_id;
END $$;

CREATE OR REPLACE FUNCTION public.rpc_admin_create_salesperson(
  p_salesperson_code text, p_full_name text, p_phone text DEFAULT NULL
) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_actor uuid; v_id uuid;
BEGIN
  v_actor := private.require_app_actor(true, NULL);
  IF coalesce(length(trim(p_full_name)), 0) = 0 THEN RAISE EXCEPTION 'Nama sales wajib diisi'; END IF;
  INSERT INTO public.salespeople(salesperson_code, full_name, phone)
  VALUES(nullif(upper(trim(p_salesperson_code)), ''), trim(p_full_name), nullif(trim(p_phone), ''))
  RETURNING id INTO v_id;
  INSERT INTO public.stock_locations(location_type, name, salesperson_id)
  VALUES('salesperson', trim(p_full_name), v_id);
  PERFORM private.write_audit(v_actor, 'master.salesperson.created', 'salesperson', v_id, jsonb_build_object('full_name', trim(p_full_name)));
  RETURN v_id;
END $$;

CREATE OR REPLACE FUNCTION public.rpc_admin_assign_vehicle_driver(
  p_vehicle_id uuid, p_driver_id uuid, p_assigned_from timestamptz DEFAULT now(), p_reason text DEFAULT NULL
) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_actor uuid; v_assignment_id uuid; v_previous_from timestamptz;
BEGIN
  v_actor := private.require_app_actor(true, NULL);
  PERFORM 1 FROM public.vehicles WHERE id = p_vehicle_id AND is_active FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Kendaraan tidak aktif atau tidak ditemukan'; END IF;
  PERFORM 1 FROM public.drivers WHERE id = p_driver_id AND is_active FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Driver tidak aktif atau tidak ditemukan'; END IF;
  IF p_assigned_from IS NULL OR p_assigned_from > now() + interval '1 day' THEN
    RAISE EXCEPTION 'Waktu penugasan tidak valid';
  END IF;
  IF EXISTS (
    SELECT 1 FROM public.vehicle_driver_assignments
    WHERE driver_id = p_driver_id AND assigned_until IS NULL AND vehicle_id <> p_vehicle_id
  ) THEN
    RAISE EXCEPTION 'Driver sudah ditugaskan ke kendaraan lain';
  END IF;
  SELECT assigned_from INTO v_previous_from
  FROM public.vehicle_driver_assignments
  WHERE vehicle_id = p_vehicle_id AND assigned_until IS NULL
  FOR UPDATE;
  IF FOUND THEN
    IF p_assigned_from <= v_previous_from THEN RAISE EXCEPTION 'Waktu penugasan baru harus setelah penugasan sebelumnya'; END IF;
    UPDATE public.vehicle_driver_assignments
    SET assigned_until = p_assigned_from
    WHERE vehicle_id = p_vehicle_id AND assigned_until IS NULL;
  END IF;
  INSERT INTO public.vehicle_driver_assignments(vehicle_id, driver_id, assigned_from, assigned_by, reason)
  VALUES(p_vehicle_id, p_driver_id, p_assigned_from, v_actor, nullif(trim(p_reason), ''))
  RETURNING id INTO v_assignment_id;
  PERFORM private.write_audit(v_actor, 'master.vehicle_driver.assigned', 'vehicle', p_vehicle_id, jsonb_build_object('driver_id', p_driver_id, 'assignment_id', v_assignment_id));
  RETURN v_assignment_id;
END $$;

REVOKE ALL ON FUNCTION public.rpc_admin_create_category(text,text) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.rpc_admin_create_unit(text,text) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.rpc_admin_create_product(text,text,uuid,uuid,text) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.rpc_admin_set_product_unit_conversion(uuid,uuid,numeric) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.rpc_admin_create_supplier(text,text,text,text) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.rpc_admin_create_vehicle(text,text,text,text) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.rpc_admin_create_driver(text,text,text) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.rpc_admin_create_salesperson(text,text,text) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.rpc_admin_assign_vehicle_driver(uuid,uuid,timestamptz,text) FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION public.rpc_admin_create_category(text,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.rpc_admin_create_unit(text,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.rpc_admin_create_product(text,text,uuid,uuid,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.rpc_admin_set_product_unit_conversion(uuid,uuid,numeric) TO authenticated;
GRANT EXECUTE ON FUNCTION public.rpc_admin_create_supplier(text,text,text,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.rpc_admin_create_vehicle(text,text,text,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.rpc_admin_create_driver(text,text,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.rpc_admin_create_salesperson(text,text,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.rpc_admin_assign_vehicle_driver(uuid,uuid,timestamptz,text) TO authenticated;

COMMIT;