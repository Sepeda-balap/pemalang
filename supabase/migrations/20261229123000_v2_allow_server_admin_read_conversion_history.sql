BEGIN;
-- Only the server-side Admin client reads conversion history; browser roles stay denied.
GRANT SELECT ON public.product_unit_conversion_versions TO service_role;
COMMIT;