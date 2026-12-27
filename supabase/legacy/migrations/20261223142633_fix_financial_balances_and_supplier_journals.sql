create or replace function public.admin_price_and_post_receipt(p_receipt_id uuid,p_prices jsonb)
returns void language plpgsql security definer set search_path='' as $$
declare
 v_receipt public.goods_receipts%rowtype; v_line public.goods_receipt_lines%rowtype; v_item jsonb;
 v_seen integer:=0; v_movement_id uuid; v_purchase_total numeric(18,2):=0;
 v_inventory_account uuid; v_payables_account uuid; v_entry_id uuid;
begin
 if not private.is_admin() then raise exception 'Admin access required'; end if;
 select * into v_receipt from public.goods_receipts where id=p_receipt_id for update;
 if not found or v_receipt.status<>'pending_pricing' then raise exception 'Receipt not found or not awaiting pricing'; end if;
 if (select location_type from public.locations where id=v_receipt.location_id)<>'central_warehouse' then raise exception 'Goods receipts must enter the central warehouse'; end if;
 if jsonb_typeof(p_prices)<>'array' then raise exception 'Prices must be a JSON array'; end if;
 select id into v_inventory_account from private.financial_accounts where code='1200';
 select id into v_payables_account from private.financial_accounts where code='2000';
 for v_item in select value from jsonb_array_elements(p_prices) loop
  if not(v_item?'receipt_line_id' and v_item?'purchase_unit_price' and v_item?'selling_unit_price') then raise exception 'Each price entry requires receipt_line_id, purchase_unit_price and selling_unit_price'; end if;
  select * into v_line from public.goods_receipt_lines where id=(v_item->>'receipt_line_id')::uuid and receipt_id=p_receipt_id for update;
  if not found then raise exception 'Receipt line does not belong to this receipt'; end if;
  if (v_item->>'purchase_unit_price')::numeric<0 or (v_item->>'selling_unit_price')::numeric<0 then raise exception 'Prices cannot be negative'; end if;
  insert into private.receipt_line_prices(receipt_line_id,purchase_unit_price,selling_unit_price,set_by)
  values(v_line.id,(v_item->>'purchase_unit_price')::numeric,(v_item->>'selling_unit_price')::numeric,(select auth.uid()));
  insert into public.inventory_movements(product_id,location_id,quantity_delta,condition,movement_type,reference_table,reference_id,recorded_by)
  values(v_line.product_id,v_receipt.location_id,v_line.quantity,v_line.condition,'receipt','goods_receipts',p_receipt_id,(select auth.uid())) returning id into v_movement_id;
  insert into private.inventory_movement_costs(movement_id,unit_cost) values(v_movement_id,(v_item->>'purchase_unit_price')::numeric);
  v_purchase_total:=v_purchase_total+(v_line.quantity*(v_item->>'purchase_unit_price')::numeric); v_seen:=v_seen+1;
 end loop;
 if v_seen=0 or v_seen<>(select count(*) from public.goods_receipt_lines where receipt_id=p_receipt_id) then raise exception 'Price entries must cover every receipt line exactly once'; end if;
 if v_purchase_total>0 then
  insert into private.journal_entries(entry_no,entry_date,source_type,source_id,memo,created_by)
  values('JRN-'||to_char(v_receipt.received_at::date,'YYYYMMDD')||'-'||substr(replace(gen_random_uuid()::text,'-',''),1,8),v_receipt.received_at::date,'goods_receipt',p_receipt_id,'Pencatatan penerimaan barang',(select auth.uid())) returning id into v_entry_id;
  insert into private.journal_lines(journal_entry_id,account_id,debit,location_id,description) values(v_entry_id,v_inventory_account,v_purchase_total,v_receipt.location_id,'Penambahan nilai persediaan');
  insert into private.journal_lines(journal_entry_id,account_id,credit,location_id,supplier_id,description) values(v_entry_id,v_payables_account,v_purchase_total,v_receipt.location_id,v_receipt.supplier_id,'Utang pembelian barang');
 end if;
 update public.goods_receipts set status='posted',posted_by=(select auth.uid()),posted_at=now() where id=p_receipt_id;
end; $$;
create or replace view public.admin_receivable_balances with(security_invoker=true) as
select l.id as store_location_id,l.name as store_name,coalesce(sum(case when a.code='1100' then jl.debit-jl.credit else 0 end),0)::numeric(18,2) as outstanding
from public.locations l left join private.journal_lines jl on jl.location_id=l.id left join private.financial_accounts a on a.id=jl.account_id
where l.location_type='consignment_store' group by l.id,l.name;
create or replace view public.admin_payable_balances with(security_invoker=true) as
select s.id as supplier_id,s.name as supplier_name,coalesce(sum(case when a.code='2000' then jl.credit-jl.debit else 0 end),0)::numeric(18,2) as outstanding
from public.suppliers s left join private.journal_lines jl on jl.supplier_id=s.id left join private.financial_accounts a on a.id=jl.account_id group by s.id,s.name;
revoke all on function public.admin_price_and_post_receipt(uuid,jsonb) from public,anon;
grant execute on function public.admin_price_and_post_receipt(uuid,jsonb) to authenticated;
