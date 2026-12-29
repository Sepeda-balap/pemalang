BEGIN;
CREATE INDEX IF NOT EXISTS product_unit_conversion_versions_unit_id_idx
  ON public.product_unit_conversion_versions(unit_id);
CREATE INDEX IF NOT EXISTS product_unit_conversion_versions_created_by_idx
  ON public.product_unit_conversion_versions(created_by);
COMMIT;