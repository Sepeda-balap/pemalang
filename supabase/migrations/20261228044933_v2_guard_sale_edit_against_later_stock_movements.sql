DO $$
DECLARE d text; old_block text; new_block text;
BEGIN
 d:=pg_get_functiondef('public.rpc_admin_update_sale(uuid,text,date,uuid,jsonb,text,text)'::regprocedure);
 old_block:=$old$ IF EXISTS(SELECT 1 FROM private.inventory_cost_movements cm WHERE cm.product_id IN(
   SELECT si.product_id FROM private.sale_items si WHERE si.sale_id=p_sale_id
   UNION SELECT (e.value->>'product_id')::uuid FROM jsonb_array_elements(p_items) e(value))
   AND cm.created_at>h.posted_at AND NOT(cm.reference_type='sale' AND cm.reference_id=p_sale_id)) THEN
  RAISE EXCEPTION 'HPP barang sudah berubah setelah penjualan diposting; edit ditolak agar HPP dan laba historis tetap konsisten';
 END IF;$old$;
 new_block:=$new$ IF EXISTS(SELECT 1 FROM private.inventory_cost_movements cm WHERE cm.product_id IN(
   SELECT si.product_id FROM private.sale_items si WHERE si.sale_id=p_sale_id
   UNION SELECT (e.value->>'product_id')::uuid FROM jsonb_array_elements(p_items) e(value))
   AND cm.created_at>h.posted_at AND NOT(cm.reference_type='sale' AND cm.reference_id=p_sale_id)) THEN
  RAISE EXCEPTION 'HPP barang sudah berubah setelah penjualan diposting; edit ditolak agar HPP dan laba historis tetap konsisten';
 END IF;
 IF EXISTS(SELECT 1 FROM public.inventory_movements im WHERE im.product_id IN(
   SELECT si.product_id FROM private.sale_items si WHERE si.sale_id=p_sale_id
   UNION SELECT (e.value->>'product_id')::uuid FROM jsonb_array_elements(p_items) e(value))
   AND im.created_at>h.posted_at AND NOT(im.reference_type='sale' AND im.reference_id=p_sale_id)) THEN
  RAISE EXCEPTION 'Mutasi stok barang sudah terjadi setelah penjualan diposting; edit ditolak agar riwayat lokasi dan stok tetap konsisten';
 END IF;$new$;
 IF position(old_block in d)=0 THEN RAISE EXCEPTION 'HPP guard block not found'; END IF;
 EXECUTE replace(d,old_block,new_block);
END $$;
