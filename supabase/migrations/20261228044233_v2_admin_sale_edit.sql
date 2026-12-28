BEGIN;
CREATE OR REPLACE FUNCTION public.rpc_admin_update_sale(p_sale_id uuid, p_sale_no text, p_sale_date date, p_salesperson_id uuid, p_items jsonb, p_notes text, p_reason text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
 a uuid; h private.sales%ROWTYPE; x jsonb; old record;
 pid uuid; lid uuid; uid uuid; qty numeric(20,6); factor numeric(20,6); base_qty numeric(20,6);
 available numeric(20,6); price numeric(20,2); discount numeric(20,2); gross numeric(20,2);
 avg_cost numeric(20,6); cogs numeric(20,2); cost_q numeric(20,6); cost_v numeric(20,2);
 after_q numeric(20,6); after_v numeric(20,2); line_id uuid; original_id uuid;
 first_location uuid; loc_type text; loc_sales_id uuid; driver uuid; before_data jsonb; after_data jsonb;
BEGIN
 a:=private.require_app_actor(true,p_sale_date);
 SELECT * INTO h FROM private.sales WHERE id=p_sale_id FOR UPDATE;
 IF NOT FOUND OR h.status<>'posted' THEN RAISE EXCEPTION 'Hanya penjualan posted yang dapat diedit'; END IF;
 IF EXISTS(SELECT 1 FROM private.audit_logs WHERE entity_id=p_sale_id AND action='sale.edited') THEN
  RAISE EXCEPTION 'Penjualan ini sudah pernah diedit; koreksi lanjutan memerlukan pemeriksaan ledger Admin';
 END IF;
 IF coalesce(length(trim(p_sale_no)),0)=0 OR p_sale_date IS NULL OR p_sale_date>(now() AT TIME ZONE 'Asia/Jakarta')::date THEN
  RAISE EXCEPTION 'Nomor atau tanggal penjualan tidak valid';
 END IF;
 IF coalesce(length(trim(p_reason)),0)<5 THEN RAISE EXCEPTION 'Alasan perubahan wajib diisi minimal 5 karakter'; END IF;
 IF EXISTS(SELECT 1 FROM private.sales WHERE sale_no=trim(p_sale_no) AND id<>p_sale_id) THEN RAISE EXCEPTION 'Nomor penjualan sudah digunakan'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.salespeople WHERE id=p_salesperson_id AND is_active) THEN RAISE EXCEPTION 'Sales tidak aktif atau tidak ditemukan'; END IF;
 IF p_items IS NULL OR jsonb_typeof(p_items)<>'array' OR jsonb_array_length(p_items)=0 THEN RAISE EXCEPTION 'Minimal satu barang harus dicatat'; END IF;
 IF EXISTS(SELECT 1 FROM jsonb_array_elements(p_items) e(value) WHERE jsonb_typeof(e.value)<>'object'
  OR nullif(e.value->>'product_id','') IS NULL OR nullif(e.value->>'source_location_id','') IS NULL
  OR nullif(e.value->>'unit_id','') IS NULL OR nullif(e.value->>'quantity','') IS NULL) THEN
  RAISE EXCEPTION 'Setiap detail wajib memiliki barang, lokasi, satuan, dan jumlah';
 END IF;
 first_location:=(p_items->0->>'source_location_id')::uuid;
 IF EXISTS(SELECT 1 FROM jsonb_array_elements(p_items) e(value) WHERE e.value->>'source_location_id' IS DISTINCT FROM first_location::text) THEN
  RAISE EXCEPTION 'Satu penjualan hanya boleh mengambil stok dari satu lokasi';
 END IF;
 SELECT sl.location_type,sl.salesperson_id,assn.driver_id INTO loc_type,loc_sales_id,driver
 FROM public.stock_locations sl LEFT JOIN LATERAL(
  SELECT vda.driver_id FROM public.vehicle_driver_assignments vda WHERE vda.vehicle_id=sl.vehicle_id
   AND vda.assigned_from<=now() AND (vda.assigned_until IS NULL OR vda.assigned_until>now())
  ORDER BY vda.assigned_from DESC LIMIT 1
 ) assn ON true WHERE sl.id=first_location AND sl.is_active;
 IF loc_type IS NULL OR loc_type NOT IN('vehicle','salesperson') THEN RAISE EXCEPTION 'Lokasi sumber penjualan tidak valid'; END IF;
 IF loc_type='salesperson' AND loc_sales_id IS DISTINCT FROM p_salesperson_id THEN RAISE EXCEPTION 'Lokasi stok sales harus sesuai dengan sales yang dipilih'; END IF;
 IF loc_type='vehicle' AND driver IS NULL THEN RAISE EXCEPTION 'Kendaraan belum memiliki penugasan driver aktif'; END IF;

 FOR x IN SELECT value FROM jsonb_array_elements(p_items) LOOP
  pid:=(x->>'product_id')::uuid; lid:=(x->>'source_location_id')::uuid; uid:=(x->>'unit_id')::uuid;
  qty:=(x->>'quantity')::numeric; discount:=coalesce(nullif(x->>'discount_amount','')::numeric,0);
  IF qty IS NULL OR qty<=0 OR discount IS NULL OR discount<0 THEN RAISE EXCEPTION 'Jumlah atau diskon tidak valid'; END IF;
  SELECT CASE WHEN p.base_unit_id=uid THEN 1::numeric(20,6) ELSE c.factor_to_base END INTO factor
  FROM public.products p LEFT JOIN public.product_unit_conversions c ON c.product_id=p.id AND c.unit_id=uid AND c.is_active
  WHERE p.id=pid AND p.is_active AND (p.base_unit_id=uid OR c.id IS NOT NULL);
  IF factor IS NULL THEN RAISE EXCEPTION 'Barang tidak aktif atau konversi satuan tidak ditemukan'; END IF;
 END LOOP;
 IF EXISTS(SELECT 1 FROM(SELECT value->>'product_id' p,value->>'source_location_id' l,value->>'unit_id' u
  FROM jsonb_array_elements(p_items)) d GROUP BY p,l,u HAVING count(*)>1) THEN
  RAISE EXCEPTION 'Barang, satuan, dan lokasi yang sama harus digabung';
 END IF;
 IF EXISTS(SELECT 1 FROM private.inventory_cost_movements cm WHERE cm.product_id IN(
   SELECT si.product_id FROM private.sale_items si WHERE si.sale_id=p_sale_id
   UNION SELECT (e.value->>'product_id')::uuid FROM jsonb_array_elements(p_items) e(value))
   AND cm.created_at>h.posted_at AND NOT(cm.reference_type='sale' AND cm.reference_id=p_sale_id)) THEN
  RAISE EXCEPTION 'HPP barang sudah berubah setelah penjualan diposting; edit ditolak agar HPP dan laba historis tetap konsisten';
 END IF;

 before_data:=jsonb_build_object('sale_no',h.sale_no,'sale_date',h.sale_date,'salesperson_id',h.salesperson_id,
  'driver_id_snapshot',h.driver_id_snapshot,'notes',h.notes,'items',
  coalesce((SELECT jsonb_agg(to_jsonb(si) ORDER BY si.created_at,si.id) FROM private.sale_items si WHERE si.sale_id=p_sale_id),'[]'::jsonb));

 FOR old IN SELECT * FROM private.sale_items WHERE sale_id=p_sale_id ORDER BY product_id,source_location_id,id LOOP
  PERFORM pg_advisory_xact_lock(hashtextextended(old.product_id::text||':'||old.source_location_id::text||':good',0));
  SELECT id INTO original_id FROM public.inventory_movements WHERE reference_type='sale' AND reference_id=p_sale_id
   AND reference_line_id=old.id AND movement_type='sale' AND quantity_delta_base<0 ORDER BY created_at LIMIT 1;
  IF original_id IS NULL OR EXISTS(SELECT 1 FROM public.inventory_movements WHERE reversal_of_id=original_id) THEN
   RAISE EXCEPTION 'Mutasi stok asli penjualan tidak tersedia atau sudah dibalik';
  END IF;
  SELECT sellable_quantity_base,sellable_inventory_value,average_unit_cost INTO cost_q,cost_v,avg_cost
   FROM private.inventory_cost_balances WHERE product_id=old.product_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Saldo HPP barang % tidak ditemukan',old.product_id; END IF;
  after_q:=cost_q+old.base_quantity; after_v:=cost_v+old.cogs_amount;
  UPDATE private.inventory_cost_balances SET sellable_quantity_base=after_q,sellable_inventory_value=after_v,
   average_unit_cost=CASE WHEN after_q=0 THEN 0 ELSE round(after_v/after_q,6) END,version=version+1,updated_at=now()
   WHERE product_id=old.product_id;
  INSERT INTO public.inventory_movements(product_id,stock_location_id,quantity_delta_base,stock_condition,movement_type,
   reference_type,reference_id,reference_line_id,occurred_at,recorded_by,reversal_of_id,notes)
  VALUES(old.product_id,old.source_location_id,old.base_quantity,'good','reversal','sale_edit_reversal',
   p_sale_id,old.id,now(),a,original_id,'Pembalikan stok sebelum edit penjualan '||h.sale_no);
  INSERT INTO private.inventory_cost_movements(product_id,cost_pool,movement_type,reference_type,reference_id,
   reference_line_id,quantity_delta_base,value_delta,average_cost_before,average_cost_after,quantity_after,value_after,created_by)
  VALUES(old.product_id,'sellable','reversal','sale_edit_reversal',p_sale_id,old.id,old.base_quantity,old.cogs_amount,
   avg_cost,CASE WHEN after_q=0 THEN 0 ELSE round(after_v/after_q,6) END,after_q,after_v,a);
 END LOOP;

 DELETE FROM private.sale_items WHERE sale_id=p_sale_id;
 UPDATE private.sales SET sale_no=trim(p_sale_no),sale_date=p_sale_date,salesperson_id=p_salesperson_id,
  driver_id_snapshot=driver,notes=p_notes,posted_by=a,posted_at=now(),updated_at=now() WHERE id=p_sale_id;

 FOR x IN SELECT value FROM jsonb_array_elements(p_items)
  ORDER BY value->>'product_id',value->>'source_location_id',value->>'unit_id' LOOP
  pid:=(x->>'product_id')::uuid; lid:=(x->>'source_location_id')::uuid; uid:=(x->>'unit_id')::uuid;
  qty:=(x->>'quantity')::numeric; discount:=coalesce(nullif(x->>'discount_amount','')::numeric,0);
  SELECT CASE WHEN p.base_unit_id=uid THEN 1::numeric(20,6) ELSE c.factor_to_base END INTO factor
  FROM public.products p LEFT JOIN public.product_unit_conversions c ON c.product_id=p.id AND c.unit_id=uid AND c.is_active
  WHERE p.id=pid AND p.is_active AND (p.base_unit_id=uid OR c.id IS NOT NULL);
  base_qty:=qty*factor;
  PERFORM pg_advisory_xact_lock(hashtextextended(pid::text||':'||lid::text||':good',0));
  SELECT coalesce(sum(quantity_delta_base),0) INTO available FROM public.inventory_movements
   WHERE product_id=pid AND stock_location_id=lid AND stock_condition='good';
  IF available<base_qty THEN RAISE EXCEPTION 'Stok tidak cukup untuk barang % (tersedia %, diminta %)',pid,available,base_qty; END IF;
  SELECT psp.price INTO price FROM private.product_sale_prices psp WHERE psp.product_id=pid AND psp.unit_id=uid AND psp.valid_until IS NULL
   ORDER BY valid_from DESC LIMIT 1 FOR SHARE;
  IF price IS NULL THEN RAISE EXCEPTION 'Harga jual aktif belum ditetapkan untuk barang % dan satuan %',pid,uid; END IF;
  gross:=round(qty*price,2); IF discount>gross THEN RAISE EXCEPTION 'Diskon tidak boleh melebihi penjualan kotor'; END IF;
  SELECT sellable_quantity_base,sellable_inventory_value,average_unit_cost INTO cost_q,cost_v,avg_cost
   FROM private.inventory_cost_balances WHERE product_id=pid FOR UPDATE;
  IF NOT FOUND OR cost_q<base_qty THEN RAISE EXCEPTION 'Saldo HPP barang % tidak mencukupi untuk penjualan',pid; END IF;
  cogs:=round(base_qty*avg_cost,2); after_q:=cost_q-base_qty; after_v:=greatest(0,cost_v-cogs);
  INSERT INTO private.sale_items(sale_id,product_id,source_location_id,unit_id,quantity,conversion_factor_snapshot,
   base_quantity,sale_unit_price_snapshot,gross_amount,discount_amount,net_amount,average_cost_snapshot,cogs_amount)
  VALUES(p_sale_id,pid,lid,uid,qty,factor,base_qty,price,gross,discount,gross-discount,avg_cost,cogs) RETURNING id INTO line_id;
  INSERT INTO public.inventory_movements(product_id,stock_location_id,quantity_delta_base,stock_condition,movement_type,
   reference_type,reference_id,reference_line_id,recorded_by)
  VALUES(pid,lid,-base_qty,'good','sale','sale',p_sale_id,line_id,a);
  UPDATE private.inventory_cost_balances SET sellable_quantity_base=after_q,sellable_inventory_value=after_v,
   average_unit_cost=CASE WHEN after_q=0 THEN 0 ELSE avg_cost END,version=version+1,updated_at=now() WHERE product_id=pid;
  INSERT INTO private.inventory_cost_movements(product_id,cost_pool,movement_type,reference_type,reference_id,
   reference_line_id,quantity_delta_base,value_delta,average_cost_before,average_cost_after,quantity_after,value_after,created_by)
  VALUES(pid,'sellable','sale_cogs','sale',p_sale_id,line_id,-base_qty,-cogs,avg_cost,
   CASE WHEN after_q=0 THEN 0 ELSE avg_cost END,after_q,after_v,a);
 END LOOP;

 after_data:=jsonb_build_object('sale_no',trim(p_sale_no),'sale_date',p_sale_date,'salesperson_id',p_salesperson_id,
  'driver_id_snapshot',driver,'notes',p_notes,'items',
  coalesce((SELECT jsonb_agg(to_jsonb(si) ORDER BY si.created_at,si.id) FROM private.sale_items si WHERE si.sale_id=p_sale_id),'[]'::jsonb));
 PERFORM private.write_audit(a,'sale.edited','sale',p_sale_id,
  jsonb_build_object('reason',trim(p_reason),'before',before_data,'after',after_data));
END $function$
;
CREATE OR REPLACE FUNCTION public.rpc_admin_editable_sales(p_limit integer DEFAULT 50)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE rows_data jsonb;
BEGIN
 PERFORM private.require_app_actor(true,NULL);
 IF p_limit IS NULL OR p_limit<1 OR p_limit>200 THEN RAISE EXCEPTION 'Batas penjualan tidak valid'; END IF;
 SELECT coalesce(jsonb_agg(to_jsonb(r) ORDER BY r.sale_date DESC,r.sale_no DESC),'[]'::jsonb) INTO rows_data
 FROM(
  SELECT s.id,s.sale_no,s.sale_date,s.salesperson_id,s.driver_id_snapshot,s.notes,sp.full_name salesperson_name,
   coalesce((SELECT jsonb_agg(jsonb_build_object('id',si.id,'product_id',si.product_id,
    'source_location_id',si.source_location_id,'unit_id',si.unit_id,'quantity',si.quantity,
    'discount_amount',si.discount_amount) ORDER BY si.created_at,si.id)
    FROM private.sale_items si WHERE si.sale_id=s.id),'[]'::jsonb) items
  FROM private.sales s JOIN public.salespeople sp ON sp.id=s.salesperson_id
  WHERE s.status='posted' ORDER BY s.sale_date DESC,s.sale_no DESC LIMIT p_limit
 ) r;
 RETURN jsonb_build_object('rows',rows_data);
END $function$
;
REVOKE ALL ON FUNCTION public.rpc_admin_update_sale(uuid,text,date,uuid,jsonb,text,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.rpc_admin_update_sale(uuid,text,date,uuid,jsonb,text,text) TO authenticated;
REVOKE ALL ON FUNCTION public.rpc_admin_editable_sales(integer) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.rpc_admin_editable_sales(integer) TO authenticated;
COMMIT;
