DO $$
DECLARE d text;
BEGIN
 d:=pg_get_functiondef('public.rpc_admin_update_sale(uuid,text,date,uuid,jsonb,text,text)'::regprocedure);
 d:=replace(d,
  'SELECT price INTO price FROM private.product_sale_prices WHERE product_id=pid AND unit_id=uid AND valid_until IS NULL',
  'SELECT psp.price INTO price FROM private.product_sale_prices psp WHERE psp.product_id=pid AND psp.unit_id=uid AND psp.valid_until IS NULL');
 IF d=pg_get_functiondef('public.rpc_admin_update_sale(uuid,text,date,uuid,jsonb,text,text)'::regprocedure) THEN
  RAISE EXCEPTION 'Target price lookup text not found; function was not changed';
 END IF;
 EXECUTE d;
END $$;
