revoke update on public.goods_receipts,public.stock_transfers,public.store_returns from authenticated;
drop policy if exists receipt_lines_warehouse_insert on public.goods_receipt_lines;
drop policy if exists receipt_lines_admin_manage on public.goods_receipt_lines;
create policy receipt_lines_insert_pending on public.goods_receipt_lines for insert to authenticated with check (
 (select private.current_app_role()) in ('admin','warehouse')
 and exists(select 1 from public.goods_receipts r where r.id=receipt_id and r.status='pending_pricing')
);
create policy receipt_lines_select_authenticated on public.goods_receipt_lines for select to authenticated using(true);
drop policy if exists transfer_lines_staff_insert on public.stock_transfer_lines;
drop policy if exists transfer_lines_admin_manage on public.stock_transfer_lines;
create policy transfer_lines_insert_draft on public.stock_transfer_lines for insert to authenticated with check (
 (select private.current_app_role()) in ('admin','warehouse')
 and exists(select 1 from public.stock_transfers t where t.id=transfer_id and t.status='draft')
);
create policy transfer_lines_select_authenticated on public.stock_transfer_lines for select to authenticated using(true);
drop policy if exists store_return_lines_staff_insert on public.store_return_lines;
drop policy if exists store_return_lines_admin_manage on public.store_return_lines;
create policy store_return_lines_insert_draft on public.store_return_lines for insert to authenticated with check (
 (select private.current_app_role()) in ('admin','warehouse')
 and exists(select 1 from public.store_returns r where r.id=return_id and r.status='draft')
);
create policy store_return_lines_select_authenticated on public.store_return_lines for select to authenticated using(true);
alter table public.stock_transfer_lines add constraint stock_transfer_lines_unique_item_condition unique(transfer_id,product_id,condition);
alter table public.store_return_lines add constraint store_return_lines_unique_item_condition unique(return_id,product_id,condition);
create or replace function public.post_store_return(p_return_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_return public.store_returns%rowtype; v_line public.store_return_lines%rowtype; v_available numeric(18,3); v_source_type text; v_destination_type text;
begin
 if (select private.current_app_role()) not in ('admin','warehouse') then raise exception 'Warehouse or admin access required'; end if;
 select * into v_return from public.store_returns where id=p_return_id for update;
 if not found or v_return.status<>'draft' then raise exception 'Return must be in draft status'; end if;
 select location_type into v_source_type from public.locations where id=v_return.source_store_id;
 select location_type into v_destination_type from public.locations where id=v_return.receiving_location_id;
 if v_source_type<>'consignment_store' or v_destination_type<>'central_warehouse' then raise exception 'Store returns must move from a consignment store to the central warehouse'; end if;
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
