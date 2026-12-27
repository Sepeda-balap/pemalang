create or replace function public.admin_price_and_post_receipt(
  p_receipt_id uuid, p_prices jsonb
) returns void language plpgsql security definer set search_path = '' as $$
declare
  v_receipt public.goods_receipts%rowtype;
  v_line public.goods_receipt_lines%rowtype;
  v_item jsonb;
  v_seen integer := 0;
begin
  if not private.is_admin() then raise exception 'Admin access required'; end if;
  select * into v_receipt from public.goods_receipts where id=p_receipt_id for update;
  if not found or v_receipt.status <> 'pending_pricing' then raise exception 'Receipt not found or not awaiting pricing'; end if;
  if jsonb_typeof(p_prices) <> 'array' then raise exception 'Prices must be a JSON array'; end if;
  for v_item in select value from jsonb_array_elements(p_prices) loop
    if not (v_item ? 'receipt_line_id' and v_item ? 'purchase_unit_price' and v_item ? 'selling_unit_price') then
      raise exception 'Each price entry requires receipt_line_id, purchase_unit_price and selling_unit_price';
    end if;
    select * into v_line from public.goods_receipt_lines
      where id=(v_item->>'receipt_line_id')::uuid and receipt_id=p_receipt_id for update;
    if not found then raise exception 'Receipt line does not belong to this receipt'; end if;
    insert into private.receipt_line_prices(receipt_line_id,purchase_unit_price,selling_unit_price,set_by)
    values(v_line.id,(v_item->>'purchase_unit_price')::numeric,(v_item->>'selling_unit_price')::numeric,(select auth.uid()));
    insert into public.inventory_movements(product_id,location_id,quantity_delta,condition,movement_type,reference_table,reference_id,recorded_by)
    values(v_line.product_id,v_receipt.location_id,v_line.quantity,v_line.condition,'receipt','goods_receipts',p_receipt_id,(select auth.uid()));
    v_seen:=v_seen+1;
  end loop;
  if v_seen=0 or v_seen<>(select count(*) from public.goods_receipt_lines where receipt_id=p_receipt_id) then
    raise exception 'Price entries must cover every receipt line exactly once';
  end if;
  update public.goods_receipts set status='posted',posted_by=(select auth.uid()),posted_at=now() where id=p_receipt_id;
end $$;

create or replace function public.dispatch_stock_transfer(p_transfer_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_transfer public.stock_transfers%rowtype;
  v_line public.stock_transfer_lines%rowtype;
  v_available numeric(18,3);
begin
  if (select private.current_app_role()) not in ('admin','warehouse') then raise exception 'Warehouse or admin access required'; end if;
  select * into v_transfer from public.stock_transfers where id=p_transfer_id for update;
  if not found or v_transfer.status<>'draft' then raise exception 'Transfer must be in draft status'; end if;
  for v_line in select * from public.stock_transfer_lines where transfer_id=p_transfer_id loop
    select coalesce(sum(quantity_delta),0) into v_available from public.inventory_movements
      where product_id=v_line.product_id and location_id=v_transfer.source_location_id and condition=v_line.condition;
    if v_available<v_line.quantity then raise exception 'Insufficient stock for product %',v_line.product_id; end if;
    insert into public.inventory_movements(product_id,location_id,quantity_delta,condition,movement_type,reference_table,reference_id,recorded_by)
    values(v_line.product_id,v_transfer.source_location_id,-v_line.quantity,v_line.condition,'transfer_out','stock_transfers',p_transfer_id,(select auth.uid()));
  end loop;
  if not exists(select 1 from public.stock_transfer_lines where transfer_id=p_transfer_id) then raise exception 'Transfer has no lines'; end if;
  update public.stock_transfers set status='in_transit',transferred_at=now(),recorded_by=(select auth.uid()) where id=p_transfer_id;
end $$;

create or replace function public.receive_stock_transfer(p_transfer_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_transfer public.stock_transfers%rowtype;
  v_line public.stock_transfer_lines%rowtype;
begin
  if (select private.current_app_role()) not in ('admin','warehouse') then raise exception 'Warehouse or admin access required'; end if;
  select * into v_transfer from public.stock_transfers where id=p_transfer_id for update;
  if not found or v_transfer.status<>'in_transit' then raise exception 'Transfer must be in transit'; end if;
  for v_line in select * from public.stock_transfer_lines where transfer_id=p_transfer_id loop
    insert into public.inventory_movements(product_id,location_id,quantity_delta,condition,movement_type,reference_table,reference_id,recorded_by)
    values(v_line.product_id,v_transfer.destination_location_id,v_line.quantity,v_line.condition,'transfer_in','stock_transfers',p_transfer_id,(select auth.uid()));
  end loop;
  update public.stock_transfers set status='received',received_at=now(),received_by=(select auth.uid()) where id=p_transfer_id;
end $$;

create or replace function public.post_store_return(p_return_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_return public.store_returns%rowtype;
  v_line public.store_return_lines%rowtype;
  v_available numeric(18,3);
begin
  if (select private.current_app_role()) not in ('admin','warehouse') then raise exception 'Warehouse or admin access required'; end if;
  select * into v_return from public.store_returns where id=p_return_id for update;
  if not found or v_return.status<>'draft' then raise exception 'Return must be in draft status'; end if;
  for v_line in select * from public.store_return_lines where return_id=p_return_id loop
    select coalesce(sum(quantity_delta),0) into v_available from public.inventory_movements
      where product_id=v_line.product_id and location_id=v_return.source_store_id and condition=v_line.condition;
    if v_available<v_line.quantity then raise exception 'Insufficient store stock for product %',v_line.product_id; end if;
    insert into public.inventory_movements(product_id,location_id,quantity_delta,condition,movement_type,reference_table,reference_id,recorded_by)
    values(v_line.product_id,v_return.source_store_id,-v_line.quantity,v_line.condition,'transfer_out','store_returns',p_return_id,(select auth.uid()));
    insert into public.inventory_movements(product_id,location_id,quantity_delta,condition,movement_type,reference_table,reference_id,recorded_by)
    values(v_line.product_id,v_return.receiving_location_id,v_line.quantity,v_line.condition,'store_return','store_returns',p_return_id,(select auth.uid()));
  end loop;
  if not exists(select 1 from public.store_return_lines where return_id=p_return_id) then raise exception 'Return has no lines'; end if;
  update public.store_returns set status='posted',recorded_by=(select auth.uid()) where id=p_return_id;
end $$;

revoke all on function public.admin_price_and_post_receipt(uuid,jsonb) from public,anon;
revoke all on function public.dispatch_stock_transfer(uuid) from public,anon;
revoke all on function public.receive_stock_transfer(uuid) from public,anon;
revoke all on function public.post_store_return(uuid) from public,anon;
grant execute on function public.admin_price_and_post_receipt(uuid,jsonb) to authenticated;
grant execute on function public.dispatch_stock_transfer(uuid) to authenticated;
grant execute on function public.receive_stock_transfer(uuid) to authenticated;
grant execute on function public.post_store_return(uuid) to authenticated;

insert into public.locations(code,name,location_type)
values('GDG-PUSAT','Gudang Pusat','central_warehouse') on conflict(code) do nothing;
insert into public.units(code,name)
values('PCS','Pcs'),('BOX','Box'),('DUS','Dus'),('KARTON','Karton'),('PACK','Pack')
on conflict(code) do nothing;
