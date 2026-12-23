create or replace function public.dispatch_stock_transfer(p_transfer_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_transfer public.stock_transfers%rowtype;
  v_line public.stock_transfer_lines%rowtype;
  v_available numeric(18,3);
  v_source_type text;
  v_destination_type text;
begin
  if (select private.current_app_role()) not in ('admin','warehouse') then
    raise exception 'Warehouse or admin access required';
  end if;
  select * into v_transfer from public.stock_transfers where id = p_transfer_id for update;
  if not found or v_transfer.status <> 'draft' then
    raise exception 'Transfer must be in draft status';
  end if;
  select location_type into v_source_type from public.locations where id = v_transfer.source_location_id;
  select location_type into v_destination_type from public.locations where id = v_transfer.destination_location_id;
  if v_source_type <> 'central_warehouse' or v_destination_type <> 'consignment_store' then
    raise exception 'Stock dispatch must move from the central warehouse to a consignment store';
  end if;
  if not exists (select 1 from public.stock_transfer_lines where transfer_id = p_transfer_id) then
    raise exception 'Transfer has no lines';
  end if;
  for v_line in select * from public.stock_transfer_lines where transfer_id = p_transfer_id loop
    select coalesce(sum(quantity_delta), 0) into v_available
    from public.inventory_movements
    where product_id = v_line.product_id and location_id = v_transfer.source_location_id and condition = v_line.condition;
    if v_available < v_line.quantity then
      raise exception 'Insufficient stock for product %', v_line.product_id;
    end if;
    insert into public.inventory_movements(product_id, location_id, quantity_delta, condition, movement_type, reference_table, reference_id, recorded_by)
    values (v_line.product_id, v_transfer.source_location_id, -v_line.quantity, v_line.condition, 'transfer_out', 'stock_transfers', p_transfer_id, (select auth.uid()));
  end loop;
  update public.stock_transfers
  set status = 'in_transit', transferred_at = now(), recorded_by = (select auth.uid())
  where id = p_transfer_id;
end;
$$;

create or replace function public.receive_stock_transfer(p_transfer_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_transfer public.stock_transfers%rowtype;
  v_line public.stock_transfer_lines%rowtype;
  v_source_type text;
  v_destination_type text;
begin
  if (select private.current_app_role()) not in ('admin','warehouse') then
    raise exception 'Warehouse or admin access required';
  end if;
  select * into v_transfer from public.stock_transfers where id = p_transfer_id for update;
  if not found or v_transfer.status <> 'in_transit' then
    raise exception 'Transfer must be in transit';
  end if;
  select location_type into v_source_type from public.locations where id = v_transfer.source_location_id;
  select location_type into v_destination_type from public.locations where id = v_transfer.destination_location_id;
  if v_source_type <> 'central_warehouse' or v_destination_type <> 'consignment_store' then
    raise exception 'Transfer destination must be a consignment store';
  end if;
  if not exists (select 1 from public.stock_transfer_lines where transfer_id = p_transfer_id) then
    raise exception 'Transfer has no lines';
  end if;
  for v_line in select * from public.stock_transfer_lines where transfer_id = p_transfer_id loop
    insert into public.inventory_movements(product_id, location_id, quantity_delta, condition, movement_type, reference_table, reference_id, recorded_by)
    values (v_line.product_id, v_transfer.destination_location_id, v_line.quantity, v_line.condition, 'transfer_in', 'stock_transfers', p_transfer_id, (select auth.uid()));
  end loop;
  update public.stock_transfers
  set status = 'received', received_at = now(), received_by = (select auth.uid())
  where id = p_transfer_id;
end;
$$;

revoke all on function public.dispatch_stock_transfer(uuid) from public, anon;
revoke all on function public.receive_stock_transfer(uuid) from public, anon;
grant execute on function public.dispatch_stock_transfer(uuid) to authenticated;
grant execute on function public.receive_stock_transfer(uuid) to authenticated;
