BEGIN;

-- Immutable, effective-dated conversion history. Existing transaction snapshots
-- remain untouched; current rows are retained for compatibility with read paths.
CREATE TABLE IF NOT EXISTS public.product_unit_conversion_versions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE RESTRICT,
  unit_id uuid NOT NULL REFERENCES public.units(id) ON DELETE RESTRICT,
  factor_to_base numeric(20,6) NOT NULL CHECK (factor_to_base > 0),
  effective_from date NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES public.profiles(id) ON DELETE RESTRICT,
  UNIQUE (product_id, unit_id, effective_from)
);

CREATE INDEX IF NOT EXISTS product_unit_conversion_versions_lookup_idx
  ON public.product_unit_conversion_versions(product_id, unit_id, effective_from DESC);

ALTER TABLE public.product_unit_conversion_versions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.product_unit_conversion_versions FROM PUBLIC, anon, authenticated, service_role;

-- The pre-history factor is the baseline for transactions created after this
-- migration. Existing rows are never recalculated and retain their snapshots.
INSERT INTO public.product_unit_conversion_versions
  (product_id, unit_id, factor_to_base, effective_from, created_at, created_by)
SELECT c.product_id, c.unit_id, c.factor_to_base, DATE '1900-01-01',
       coalesce(c.updated_at, c.created_at, now()), NULL
FROM public.product_unit_conversions c
WHERE c.is_active
ON CONFLICT (product_id, unit_id, effective_from) DO NOTHING;

CREATE OR REPLACE FUNCTION private.resolve_product_unit_factor(
  p_product_id uuid,
  p_unit_id uuid,
  p_transaction_date date
) RETURNS numeric(20,6)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_base_unit_id uuid;
  v_factor numeric(20,6);
BEGIN
  IF p_transaction_date IS NULL THEN
    RAISE EXCEPTION 'Tanggal transaksi wajib diisi';
  END IF;

  SELECT base_unit_id INTO v_base_unit_id
  FROM public.products
  WHERE id = p_product_id AND is_active IS TRUE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Barang tidak aktif atau tidak ditemukan';
  END IF;

  IF p_unit_id = v_base_unit_id THEN
    RETURN 1::numeric(20,6);
  END IF;

  SELECT v.factor_to_base INTO v_factor
  FROM public.product_unit_conversion_versions v
  JOIN public.units u ON u.id = v.unit_id AND u.is_active IS TRUE
  WHERE v.product_id = p_product_id
    AND v.unit_id = p_unit_id
    AND v.effective_from <= p_transaction_date
  ORDER BY v.effective_from DESC, v.created_at DESC, v.id DESC
  LIMIT 1;

  IF v_factor IS NULL THEN
    RAISE EXCEPTION 'Konversi satuan belum berlaku pada tanggal transaksi';
  END IF;
  RETURN v_factor;
END;
$$;

REVOKE ALL ON FUNCTION private.resolve_product_unit_factor(uuid,uuid,date)
  FROM PUBLIC, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION private.apply_effective_product_unit_snapshot()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_transaction_date date;
  v_factor numeric(20,6);
BEGIN
  CASE TG_TABLE_NAME
    WHEN 'goods_receipt_items' THEN
      SELECT receipt_date INTO v_transaction_date
      FROM public.goods_receipts WHERE id = NEW.receipt_id;
    WHEN 'stock_transfer_items' THEN
      SELECT transfer_date INTO v_transaction_date
      FROM public.stock_transfers WHERE id = NEW.transfer_id;
    WHEN 'stock_return_items' THEN
      SELECT return_date INTO v_transaction_date
      FROM public.stock_returns WHERE id = NEW.return_id;
    WHEN 'stock_opening_items' THEN
      SELECT opening_date INTO v_transaction_date
      FROM public.stock_opening_batches WHERE id = NEW.opening_id;
    ELSE
      RAISE EXCEPTION 'Tabel transaksi tidak didukung untuk snapshot konversi';
  END CASE;

  v_factor := private.resolve_product_unit_factor(
    NEW.product_id, NEW.unit_id, v_transaction_date
  );
  NEW.conversion_factor_snapshot := v_factor;
  NEW.base_quantity := round(NEW.quantity * v_factor, 6);
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION private.apply_effective_product_unit_snapshot()
  FROM PUBLIC, anon, authenticated, service_role;

DROP TRIGGER IF EXISTS goods_receipt_items_effective_conversion ON public.goods_receipt_items;
CREATE TRIGGER goods_receipt_items_effective_conversion
BEFORE INSERT OR UPDATE OF product_id, unit_id, quantity, receipt_id
ON public.goods_receipt_items
FOR EACH ROW EXECUTE FUNCTION private.apply_effective_product_unit_snapshot();

DROP TRIGGER IF EXISTS stock_transfer_items_effective_conversion ON public.stock_transfer_items;
CREATE TRIGGER stock_transfer_items_effective_conversion
BEFORE INSERT OR UPDATE OF product_id, unit_id, quantity, transfer_id
ON public.stock_transfer_items
FOR EACH ROW EXECUTE FUNCTION private.apply_effective_product_unit_snapshot();

DROP TRIGGER IF EXISTS stock_return_items_effective_conversion ON public.stock_return_items;
CREATE TRIGGER stock_return_items_effective_conversion
BEFORE INSERT OR UPDATE OF product_id, unit_id, quantity, return_id
ON public.stock_return_items
FOR EACH ROW EXECUTE FUNCTION private.apply_effective_product_unit_snapshot();

DROP TRIGGER IF EXISTS stock_opening_items_effective_conversion ON public.stock_opening_items;
CREATE TRIGGER stock_opening_items_effective_conversion
BEFORE INSERT OR UPDATE OF product_id, unit_id, quantity, opening_id
ON public.stock_opening_items
FOR EACH ROW EXECUTE FUNCTION private.apply_effective_product_unit_snapshot();

CREATE OR REPLACE FUNCTION public.rpc_admin_set_product_unit_conversion_effective(
  p_product_id uuid,
  p_unit_id uuid,
  p_factor_to_base numeric,
  p_effective_from date
) RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_actor uuid;
  v_version_id uuid;
BEGIN
  v_actor := private.require_app_actor(true, NULL);
  IF p_product_id IS NULL OR p_unit_id IS NULL OR p_effective_from IS NULL
     OR p_factor_to_base IS NULL OR p_factor_to_base <= 0 THEN
    RAISE EXCEPTION 'Barang, satuan, faktor positif, dan tanggal berlaku wajib diisi';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.products
    WHERE id = p_product_id AND is_active IS TRUE AND base_unit_id <> p_unit_id
  ) THEN
    RAISE EXCEPTION 'Barang tidak aktif atau satuan merupakan satuan dasar';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.units WHERE id = p_unit_id AND is_active IS TRUE) THEN
    RAISE EXCEPTION 'Satuan tidak aktif atau tidak ditemukan';
  END IF;

  INSERT INTO public.product_unit_conversion_versions
    (product_id, unit_id, factor_to_base, effective_from, created_by)
  VALUES (p_product_id, p_unit_id, p_factor_to_base, p_effective_from, v_actor)
  RETURNING id INTO v_version_id;

  INSERT INTO public.product_unit_conversions
    (product_id, unit_id, factor_to_base, is_active)
  VALUES (p_product_id, p_unit_id, p_factor_to_base, TRUE)
  ON CONFLICT (product_id, unit_id) DO UPDATE
    SET factor_to_base = EXCLUDED.factor_to_base,
        is_active = TRUE,
        updated_at = now();

  PERFORM private.write_audit(
    v_actor,
    'master.product_unit_conversion.versioned',
    'product',
    p_product_id,
    jsonb_build_object(
      'unit_id', p_unit_id,
      'factor_to_base', p_factor_to_base,
      'effective_from', p_effective_from,
      'version_id', v_version_id
    )
  );
  RETURN v_version_id;
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_admin_set_product_unit_conversion_effective(uuid,uuid,numeric,date)
  FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.rpc_admin_set_product_unit_conversion_effective(uuid,uuid,numeric,date)
  TO authenticated;

CREATE OR REPLACE FUNCTION private.guard_product_base_unit_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NEW.base_unit_id IS DISTINCT FROM OLD.base_unit_id AND (
    EXISTS (SELECT 1 FROM public.inventory_movements WHERE product_id = OLD.id)
    OR EXISTS (SELECT 1 FROM public.stock_opening_items WHERE product_id = OLD.id)
    OR EXISTS (SELECT 1 FROM public.goods_receipt_items WHERE product_id = OLD.id)
    OR EXISTS (SELECT 1 FROM public.stock_transfer_items WHERE product_id = OLD.id)
    OR EXISTS (SELECT 1 FROM public.stock_return_items WHERE product_id = OLD.id)
  ) THEN
    RAISE EXCEPTION 'Satuan dasar tidak dapat diubah setelah barang memiliki transaksi atau pergerakan stok';
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION private.guard_product_base_unit_change()
  FROM PUBLIC, anon, authenticated, service_role;

DROP TRIGGER IF EXISTS products_guard_base_unit_change ON public.products;
CREATE TRIGGER products_guard_base_unit_change
BEFORE UPDATE OF base_unit_id ON public.products
FOR EACH ROW EXECUTE FUNCTION private.guard_product_base_unit_change();

COMMIT;
