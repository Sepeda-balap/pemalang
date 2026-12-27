BEGIN;

CREATE OR REPLACE FUNCTION private.require_app_actor(p_admin boolean DEFAULT false,p_action_date date DEFAULT NULL)
RETURNS uuid LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=''
AS $$
DECLARE v_id uuid:=auth.uid(); v_role text; v_active boolean;
BEGIN
 IF v_id IS NULL THEN RAISE EXCEPTION 'Authentication required' USING ERRCODE='42501'; END IF;
 SELECT role,is_active INTO v_role,v_active FROM public.profiles WHERE id=v_id;
 IF NOT FOUND OR v_active IS NOT TRUE THEN RAISE EXCEPTION 'Active profile required' USING ERRCODE='42501'; END IF;
 IF p_admin AND v_role<>'admin' THEN RAISE EXCEPTION 'Administrator role required' USING ERRCODE='42501'; END IF;
 IF v_role='warehouse' AND p_action_date IS NOT NULL AND p_action_date<>(now() AT TIME ZONE 'Asia/Jakarta')::date
 THEN RAISE EXCEPTION 'Warehouse users may only modify current WIB date' USING ERRCODE='42501'; END IF;
 RETURN v_id;
END $$;

CREATE OR REPLACE FUNCTION private.write_audit(p_actor uuid,p_action text,p_type text,p_id uuid,p_after jsonb DEFAULT NULL)
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path=''
AS $$ INSERT INTO private.audit_logs(actor_profile_id,action,entity_type,entity_id,after_data)
VALUES(p_actor,p_action,p_type,p_id,p_after); $$;

REVOKE ALL ON FUNCTION private.require_app_actor(boolean,date) FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION private.write_audit(uuid,text,text,uuid,jsonb) FROM PUBLIC,anon,authenticated,service_role;

-- Warehouse records quantities only. No price argument exists here.
CREATE OR REPLACE FUNCTION public.rpc_create_goods_receipt(
 p_receipt_no text,p_supplier_id uuid,p_receipt_date date,p_items jsonb,p_notes text DEFAULT NULL
) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $$
DECLARE a uuid; rid uuid; x jsonb; pid uuid; uid uuid; q numeric(20,6); f numeric(20,6); cond text;
BEGIN
 a:=private.require_app_actor(false,p_receipt_date);
 IF coalesce(length(trim(p_receipt_no)),0)=0 THEN RAISE EXCEPTION 'Receipt number required'; END IF;
 IF p_receipt_date IS NULL OR p_receipt_date>(now() AT TIME ZONE 'Asia/Jakarta')::date THEN RAISE EXCEPTION 'Invalid receipt date'; END IF;
 IF jsonb_typeof(p_items)<>'array' OR jsonb_array_length(p_items)=0 THEN RAISE EXCEPTION 'Receipt items required'; END IF;
 IF p_supplier_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.suppliers WHERE id=p_supplier_id AND is_active)
 THEN RAISE EXCEPTION 'Supplier inactive or missing'; END IF;
 INSERT INTO public.goods_receipts(receipt_no,supplier_id,destination_location_id,receipt_date,status,notes,recorded_by)
 SELECT trim(p_receipt_no),p_supplier_id,id,p_receipt_date,'pending_pricing',p_notes,a
 FROM public.stock_locations WHERE location_type='central_warehouse' AND is_active
 RETURNING id INTO rid;
 IF rid IS NULL THEN RAISE EXCEPTION 'Active central warehouse location missing'; END IF;
 FOR x IN SELECT value FROM jsonb_array_elements(p_items) LOOP
  pid:=(x->>'product_id')::uuid; uid:=(x->>'unit_id')::uuid; q:=(x->>'quantity')::numeric;
  cond:=coalesce(x->>'condition','good');
  IF q IS NULL OR q<=0 THEN RAISE EXCEPTION 'Quantity must be positive'; END IF;
  IF cond NOT IN('good','damaged','reject','expired') THEN RAISE EXCEPTION 'Invalid stock condition'; END IF;
  SELECT CASE WHEN p.base_unit_id=uid THEN 1::numeric(20,6) ELSE c.factor_to_base END INTO f
  FROM public.products p LEFT JOIN public.product_unit_conversions c
  ON c.product_id=p.id AND c.unit_id=uid AND c.is_active
  WHERE p.id=pid AND p.is_active AND (p.base_unit_id=uid OR c.id IS NOT NULL);
  IF f IS NULL THEN RAISE EXCEPTION 'Product or unit conversion missing'; END IF;
  IF EXISTS(SELECT 1 FROM public.goods_receipt_items WHERE receipt_id=rid AND product_id=pid AND unit_id=uid)
  THEN RAISE EXCEPTION 'Duplicate product/unit; combine quantities'; END IF;
  INSERT INTO public.goods_receipt_items(receipt_id,product_id,unit_id,quantity,conversion_factor_snapshot,base_quantity,condition,notes)
  VALUES(rid,pid,uid,q,f,q*f,cond,x->>'notes');
 END LOOP;
 PERFORM private.write_audit(a,'receipt.created','goods_receipt',rid,jsonb_build_object('status','pending_pricing'));
 RETURN rid;
END $$;

-- Only Admin can supply purchase and sale prices and post the receipt.
CREATE OR REPLACE FUNCTION public.rpc_price_and_post_goods_receipt(p_receipt_id uuid,p_pricing jsonb)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $$
DECLARE a uuid; h public.goods_receipts%ROWTYPE; i record;
        oq numeric(20,6); ov numeric(20,2); nq numeric(20,6); nv numeric(20,2);
        ab numeric(20,6); aa numeric(20,6); pc numeric(20,2); sp numeric(20,2); pool text;
BEGIN
 a:=private.require_app_actor(true,NULL);
 SELECT * INTO h FROM public.goods_receipts WHERE id=p_receipt_id FOR UPDATE;
 IF NOT FOUND OR h.status<>'pending_pricing' THEN RAISE EXCEPTION 'Receipt not awaiting pricing'; END IF;
 IF jsonb_typeof(p_pricing)<>'array' OR jsonb_array_length(p_pricing)<>(SELECT count(*) FROM public.goods_receipt_items WHERE receipt_id=p_receipt_id)
 THEN RAISE EXCEPTION 'Provide exactly one price entry per receipt item'; END IF;
 FOR i IN
  SELECT g.*, (j.value->>'purchase_unit_price')::numeric(20,2) purchase_price,
         (j.value->>'sale_unit_price')::numeric(20,2) sale_price
  FROM public.goods_receipt_items g
  JOIN LATERAL(SELECT value FROM jsonb_array_elements(p_pricing) WHERE value->>'receipt_item_id'=g.id::text) j ON true
  WHERE g.receipt_id=p_receipt_id ORDER BY g.product_id
 LOOP
  pc:=i.purchase_price; sp:=i.sale_price;
  IF pc IS NULL OR pc<0 OR sp IS NULL OR sp<0 THEN RAISE EXCEPTION 'Purchase and sale prices must be non-negative'; END IF;
  INSERT INTO private.inventory_cost_balances(product_id) VALUES(i.product_id) ON CONFLICT DO NOTHING;
  SELECT sellable_quantity_base,sellable_inventory_value,average_unit_cost INTO oq,ov,ab
  FROM private.inventory_cost_balances WHERE product_id=i.product_id FOR UPDATE;
  IF i.condition='good' THEN
   pool:='sellable'; nq:=oq+i.base_quantity; nv:=ov+round(i.quantity*pc,2);
   aa:=CASE WHEN nq=0 THEN 0 ELSE round(nv/nq,6) END;
   UPDATE private.inventory_cost_balances SET sellable_quantity_base=nq,sellable_inventory_value=nv,
    average_unit_cost=aa,version=version+1,updated_at=now() WHERE product_id=i.product_id;
  ELSE
   pool:='non_sellable';
   SELECT non_sellable_quantity_base+i.base_quantity,non_sellable_inventory_value+round(i.quantity*pc,2)
   INTO nq,nv FROM private.inventory_cost_balances WHERE product_id=i.product_id;
   UPDATE private.inventory_cost_balances SET non_sellable_quantity_base=nq,non_sellable_inventory_value=nv,
    version=version+1,updated_at=now() WHERE product_id=i.product_id;
   aa:=ab;
  END IF;
  INSERT INTO private.goods_receipt_item_costs(receipt_item_id,purchase_unit_price,purchase_base_unit_cost,line_purchase_cost,default_sale_price,priced_by)
  VALUES(i.id,pc,round(pc/i.conversion_factor_snapshot,6),round(i.quantity*pc,2),sp,a);
  UPDATE private.product_sale_prices SET valid_until=now()
  WHERE product_id=i.product_id AND unit_id=i.unit_id AND valid_until IS NULL;
  INSERT INTO private.product_sale_prices(product_id,unit_id,price,valid_from,set_by)
  VALUES(i.product_id,i.unit_id,sp,now(),a);
  INSERT INTO public.inventory_movements(product_id,stock_location_id,quantity_delta_base,stock_condition,movement_type,reference_type,reference_id,reference_line_id,recorded_by,notes)
  VALUES(i.product_id,h.destination_location_id,i.base_quantity,i.condition,'receipt','goods_receipt',p_receipt_id,i.id,a,i.notes);
  INSERT INTO private.inventory_cost_movements(product_id,cost_pool,movement_type,reference_type,reference_id,reference_line_id,quantity_delta_base,value_delta,average_cost_before,average_cost_after,quantity_after,value_after,created_by)
  VALUES(i.product_id,pool,'receipt','goods_receipt',p_receipt_id,i.id,i.base_quantity,round(i.quantity*pc,2),ab,aa,nq,nv,a);
 END LOOP;
 UPDATE public.goods_receipts SET status='posted',posted_by=a,posted_at=now() WHERE id=p_receipt_id;
 PERFORM private.write_audit(a,'receipt.posted','goods_receipt',p_receipt_id,jsonb_build_object('status','posted'));
END $$;

CREATE OR REPLACE FUNCTION public.rpc_create_stock_transfer(
 p_transfer_no text,p_transfer_type text,p_source uuid,p_destination uuid,p_transfer_date date,p_items jsonb,p_notes text DEFAULT NULL
) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $$
DECLARE a uuid; tid uuid; transit uuid; x jsonb; pid uuid; uid uuid; q numeric(20,6); f numeric(20,6);
 st text; dt text;
BEGIN
 a:=private.require_app_actor(false,p_transfer_date);
 IF coalesce(length(trim(p_transfer_no)),0)=0 THEN RAISE EXCEPTION 'Transfer number required'; END IF;
 IF p_transfer_type NOT IN('warehouse_to_vehicle','warehouse_to_salesperson','vehicle_to_vehicle') THEN RAISE EXCEPTION 'Invalid transfer type'; END IF;
 IF p_source=p_destination THEN RAISE EXCEPTION 'Locations must differ'; END IF;
 IF p_transfer_date IS NULL OR p_transfer_date>(now() AT TIME ZONE 'Asia/Jakarta')::date THEN RAISE EXCEPTION 'Invalid transfer date'; END IF;
 IF jsonb_typeof(p_items)<>'array' OR jsonb_array_length(p_items)=0 THEN RAISE EXCEPTION 'Transfer items required'; END IF;
 SELECT location_type INTO st FROM public.stock_locations WHERE id=p_source AND is_active;
 SELECT location_type INTO dt FROM public.stock_locations WHERE id=p_destination AND is_active;
 IF st IS NULL OR dt IS NULL THEN RAISE EXCEPTION 'Active locations required'; END IF;
 IF (p_transfer_type='warehouse_to_vehicle' AND (st<>'central_warehouse' OR dt<>'vehicle'))
 OR (p_transfer_type='warehouse_to_salesperson' AND (st<>'central_warehouse' OR dt<>'salesperson'))
 OR (p_transfer_type='vehicle_to_vehicle' AND (st<>'vehicle' OR dt<>'vehicle'))
 THEN RAISE EXCEPTION 'Transfer type does not match source/destination locations'; END IF;
 INSERT INTO public.stock_transfers(transfer_no,transfer_type,source_location_id,destination_location_id,transfer_date,status,notes,recorded_by)
 VALUES(trim(p_transfer_no),p_transfer_type,p_source,p_destination,p_transfer_date,'draft',p_notes,a) RETURNING id INTO tid;
 INSERT INTO public.stock_locations(location_type,name,transfer_id) VALUES('in_transit','Transit '||trim(p_transfer_no),tid) RETURNING id INTO transit;
 UPDATE public.stock_transfers SET transit_location_id=transit WHERE id=tid;
 FOR x IN SELECT value FROM jsonb_array_elements(p_items) LOOP
  pid:=(x->>'product_id')::uuid; uid:=(x->>'unit_id')::uuid; q:=(x->>'quantity')::numeric;
  IF q IS NULL OR q<=0 THEN RAISE EXCEPTION 'Transfer quantity must be positive'; END IF;
  SELECT CASE WHEN p.base_unit_id=uid THEN 1::numeric(20,6) ELSE c.factor_to_base END INTO f
  FROM public.products p LEFT JOIN public.product_unit_conversions c ON c.product_id=p.id AND c.unit_id=uid AND c.is_active
  WHERE p.id=pid AND p.is_active AND (p.base_unit_id=uid OR c.id IS NOT NULL);
  IF f IS NULL THEN RAISE EXCEPTION 'Product or unit conversion missing'; END IF;
  IF EXISTS(SELECT 1 FROM public.stock_transfer_items WHERE transfer_id=tid AND product_id=pid)
  THEN RAISE EXCEPTION 'Duplicate product in transfer; combine quantities'; END IF;
  INSERT INTO public.stock_transfer_items(transfer_id,product_id,unit_id,quantity,conversion_factor_snapshot,base_quantity)
  VALUES(tid,pid,uid,q,f,q*f);
 END LOOP;
 PERFORM private.write_audit(a,'transfer.created','stock_transfer',tid,jsonb_build_object('status','draft'));
 RETURN tid;
END $$;

CREATE OR REPLACE FUNCTION public.rpc_dispatch_stock_transfer(p_transfer_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $$
DECLARE a uuid; h public.stock_transfers%ROWTYPE; i record; available numeric(20,6);
BEGIN
 a:=private.require_app_actor(false,(now() AT TIME ZONE 'Asia/Jakarta')::date);
 SELECT * INTO h FROM public.stock_transfers WHERE id=p_transfer_id FOR UPDATE;
 IF NOT FOUND OR h.status<>'draft' THEN RAISE EXCEPTION 'Transfer is not a draft'; END IF;
 FOR i IN SELECT * FROM public.stock_transfer_items WHERE transfer_id=p_transfer_id ORDER BY product_id LOOP
  PERFORM pg_advisory_xact_lock(hashtextextended(i.product_id::text||':'||h.source_location_id::text||':good',0));
  SELECT coalesce(sum(quantity_delta_base),0) INTO available FROM public.inventory_movements
  WHERE product_id=i.product_id AND stock_location_id=h.source_location_id AND stock_condition='good';
  IF available<i.base_quantity THEN RAISE EXCEPTION 'Insufficient stock for product % (available %, requested %)',i.product_id,available,i.base_quantity; END IF;
  INSERT INTO public.inventory_movements(product_id,stock_location_id,quantity_delta_base,stock_condition,movement_type,reference_type,reference_id,reference_line_id,recorded_by)
  VALUES
  (i.product_id,h.source_location_id,-i.base_quantity,'good','transfer_out','stock_transfer',p_transfer_id,i.id,a),
  (i.product_id,h.transit_location_id,i.base_quantity,'good','transfer_in','stock_transfer',p_transfer_id,i.id,a);
 END LOOP;
 UPDATE public.stock_transfers SET status='dispatched',dispatched_by=a,dispatched_at=now() WHERE id=p_transfer_id;
 PERFORM private.write_audit(a,'transfer.dispatched','stock_transfer',p_transfer_id,jsonb_build_object('status','dispatched'));
END $$;

CREATE OR REPLACE FUNCTION public.rpc_receive_stock_transfer(p_transfer_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $$
DECLARE a uuid; h public.stock_transfers%ROWTYPE; i record; available numeric(20,6);
BEGIN
 a:=private.require_app_actor(false,(now() AT TIME ZONE 'Asia/Jakarta')::date);
 SELECT * INTO h FROM public.stock_transfers WHERE id=p_transfer_id FOR UPDATE;
 IF NOT FOUND OR h.status<>'dispatched' THEN RAISE EXCEPTION 'Transfer is not awaiting receipt'; END IF;
 FOR i IN SELECT * FROM public.stock_transfer_items WHERE transfer_id=p_transfer_id ORDER BY product_id LOOP
  PERFORM pg_advisory_xact_lock(hashtextextended(i.product_id::text||':'||h.transit_location_id::text||':good',0));
  SELECT coalesce(sum(quantity_delta_base),0) INTO available FROM public.inventory_movements
  WHERE product_id=i.product_id AND stock_location_id=h.transit_location_id AND stock_condition='good';
  IF available<i.base_quantity THEN RAISE EXCEPTION 'Transit stock insufficient for product %',i.product_id; END IF;
  INSERT INTO public.inventory_movements(product_id,stock_location_id,quantity_delta_base,stock_condition,movement_type,reference_type,reference_id,reference_line_id,recorded_by)
  VALUES
  (i.product_id,h.transit_location_id,-i.base_quantity,'good','transfer_out','stock_transfer',p_transfer_id,i.id,a),
  (i.product_id,h.destination_location_id,i.base_quantity,'good','transfer_in','stock_transfer',p_transfer_id,i.id,a);
 END LOOP;
 UPDATE public.stock_transfers SET status='received',received_by=a,received_at=now() WHERE id=p_transfer_id;
 PERFORM private.write_audit(a,'transfer.received','stock_transfer',p_transfer_id,jsonb_build_object('status','received'));
END $$;

REVOKE ALL ON FUNCTION public.rpc_create_goods_receipt(text,uuid,date,jsonb,text) FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION public.rpc_price_and_post_goods_receipt(uuid,jsonb) FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION public.rpc_create_stock_transfer(text,text,uuid,uuid,date,jsonb,text) FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION public.rpc_dispatch_stock_transfer(uuid) FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION public.rpc_receive_stock_transfer(uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.rpc_create_goods_receipt(text,uuid,date,jsonb,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.rpc_price_and_post_goods_receipt(uuid,jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.rpc_create_stock_transfer(text,text,uuid,uuid,date,jsonb,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.rpc_dispatch_stock_transfer(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.rpc_receive_stock_transfer(uuid) TO authenticated;

COMMIT;
