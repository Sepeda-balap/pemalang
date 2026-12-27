-- Financial ledger and inventory cost foundation.
create table if not exists private.financial_accounts (
 id uuid primary key default gen_random_uuid(), code text not null unique, name text not null,
 account_type text not null check(account_type in ('asset','liability','equity','revenue','expense')),
 is_active boolean not null default true, created_at timestamptz not null default now()
);
create table if not exists private.journal_entries (
 id uuid primary key default gen_random_uuid(), entry_no text not null unique, entry_date date not null,
 source_type text not null, source_id uuid, memo text, created_by uuid not null references auth.users(id),
 posted_at timestamptz not null default now(), created_at timestamptz not null default now()
);
create unique index if not exists journal_entries_source_unique on private.journal_entries(source_type,source_id) where source_id is not null;
create table if not exists private.journal_lines (
 id uuid primary key default gen_random_uuid(), journal_entry_id uuid not null references private.journal_entries(id) on delete restrict,
 account_id uuid not null references private.financial_accounts(id), debit numeric(18,2) not null default 0 check(debit>=0),
 credit numeric(18,2) not null default 0 check(credit>=0), location_id uuid references public.locations(id),
 description text, created_at timestamptz not null default now(),
 constraint journal_lines_one_side check((debit>0 and credit=0) or (credit>0 and debit=0))
);
create table if not exists private.inventory_movement_costs (
 movement_id uuid primary key references public.inventory_movements(id) on delete restrict,
 unit_cost numeric(18,2) not null check(unit_cost>=0), created_at timestamptz not null default now()
);
alter table private.financial_accounts enable row level security;
alter table private.journal_entries enable row level security;
alter table private.journal_lines enable row level security;
alter table private.inventory_movement_costs enable row level security;
drop policy if exists financial_accounts_admin_read on private.financial_accounts;
create policy financial_accounts_admin_read on private.financial_accounts for select to authenticated using((select private.is_admin()));
drop policy if exists journal_entries_admin_all on private.journal_entries;
create policy journal_entries_admin_all on private.journal_entries for all to authenticated using((select private.is_admin())) with check((select private.is_admin()));
drop policy if exists journal_lines_admin_all on private.journal_lines;
create policy journal_lines_admin_all on private.journal_lines for all to authenticated using((select private.is_admin())) with check((select private.is_admin()));
drop policy if exists movement_costs_admin_all on private.inventory_movement_costs;
create policy movement_costs_admin_all on private.inventory_movement_costs for all to authenticated using((select private.is_admin())) with check((select private.is_admin()));
grant usage on schema private to authenticated;
grant select on private.financial_accounts,private.journal_entries,private.journal_lines,private.inventory_movement_costs to authenticated;

insert into private.financial_accounts(code,name,account_type) values
('1000','Kas','asset'),('1010','Bank','asset'),('1100','Piutang Toko Konsinyasi','asset'),('1200','Persediaan Barang','asset'),
('2000','Utang Pemasok','liability'),('2100','Utang Gaji','liability'),('3000','Modal Pemilik','equity'),
('4000','Penjualan','revenue'),('5000','Harga Pokok Penjualan','expense'),('5100','Beban Promosi dan Hadiah','expense'),
('6000','Beban Operasional','expense'),('6100','Beban Gaji','expense')
on conflict(code) do update set name=excluded.name,account_type=excluded.account_type;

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
  values(v_line.product_id,v_receipt.location_id,v_line.quantity,v_line.condition,'receipt','goods_receipts',p_receipt_id,(select auth.uid()))
  returning id into v_movement_id;
  insert into private.inventory_movement_costs(movement_id,unit_cost) values(v_movement_id,(v_item->>'purchase_unit_price')::numeric);
  v_purchase_total:=v_purchase_total+(v_line.quantity*(v_item->>'purchase_unit_price')::numeric);
  v_seen:=v_seen+1;
 end loop;
 if v_seen=0 or v_seen<>(select count(*) from public.goods_receipt_lines where receipt_id=p_receipt_id) then raise exception 'Price entries must cover every receipt line exactly once'; end if;
 if v_purchase_total>0 then
  insert into private.journal_entries(entry_no,entry_date,source_type,source_id,memo,created_by)
  values('JRN-'||to_char(v_receipt.received_at::date,'YYYYMMDD')||'-'||substr(replace(gen_random_uuid()::text,'-',''),1,8),
   v_receipt.received_at::date,'goods_receipt',p_receipt_id,'Pencatatan penerimaan barang',(select auth.uid())) returning id into v_entry_id;
  insert into private.journal_lines(journal_entry_id,account_id,debit,location_id,description)
  values(v_entry_id,v_inventory_account,v_purchase_total,v_receipt.location_id,'Penambahan nilai persediaan');
  insert into private.journal_lines(journal_entry_id,account_id,credit,location_id,description)
  values(v_entry_id,v_payables_account,v_purchase_total,v_receipt.location_id,'Utang pembelian barang');
 end if;
 update public.goods_receipts set status='posted',posted_by=(select auth.uid()),posted_at=now() where id=p_receipt_id;
end; $$;

create or replace function public.dispatch_stock_transfer(p_transfer_id uuid)
returns void language plpgsql security definer set search_path='' as $$
declare
 v_transfer public.stock_transfers%rowtype; v_line public.stock_transfer_lines%rowtype;
 v_available numeric(18,3); v_value numeric(24,4); v_missing_costs integer; v_unit_cost numeric(18,2);
 v_source_type text; v_destination_type text; v_movement_id uuid;
begin
 if (select private.current_app_role()) not in('admin','warehouse') then raise exception 'Warehouse or admin access required'; end if;
 select * into v_transfer from public.stock_transfers where id=p_transfer_id for update;
 if not found or v_transfer.status<>'draft' then raise exception 'Transfer must be in draft status'; end if;
 select location_type into v_source_type from public.locations where id=v_transfer.source_location_id;
 select location_type into v_destination_type from public.locations where id=v_transfer.destination_location_id;
 if v_source_type<>'central_warehouse' or v_destination_type<>'consignment_store' then raise exception 'Stock dispatch must move from the central warehouse to a consignment store'; end if;
 if not exists(select 1 from public.stock_transfer_lines where transfer_id=p_transfer_id) then raise exception 'Transfer has no lines'; end if;
 for v_line in select * from public.stock_transfer_lines where transfer_id=p_transfer_id loop
  select coalesce(sum(m.quantity_delta),0),coalesce(sum(m.quantity_delta*c.unit_cost),0),count(*) filter(where c.movement_id is null)
  into v_available,v_value,v_missing_costs
  from public.inventory_movements m left join private.inventory_movement_costs c on c.movement_id=m.id
  where m.product_id=v_line.product_id and m.location_id=v_transfer.source_location_id and m.condition=v_line.condition;
  if v_available<v_line.quantity then raise exception 'Insufficient stock for product %',v_line.product_id; end if;
  if v_missing_costs>0 or v_available<=0 then raise exception 'Inventory cost history is incomplete for product %',v_line.product_id; end if;
  v_unit_cost:=round(v_value/v_available,2);
  insert into public.inventory_movements(product_id,location_id,quantity_delta,condition,movement_type,reference_table,reference_id,recorded_by)
  values(v_line.product_id,v_transfer.source_location_id,-v_line.quantity,v_line.condition,'transfer_out','stock_transfers',p_transfer_id,(select auth.uid()))
  returning id into v_movement_id;
  insert into private.inventory_movement_costs(movement_id,unit_cost) values(v_movement_id,v_unit_cost);
 end loop;
 update public.stock_transfers set status='in_transit',transferred_at=now(),recorded_by=(select auth.uid()) where id=p_transfer_id;
end; $$;

create or replace function public.receive_stock_transfer(p_transfer_id uuid)
returns void language plpgsql security definer set search_path='' as $$
declare
 v_transfer public.stock_transfers%rowtype; v_line public.stock_transfer_lines%rowtype;
 v_source_type text; v_destination_type text; v_unit_cost numeric(18,2); v_movement_id uuid;
begin
 if (select private.current_app_role()) not in('admin','warehouse') then raise exception 'Warehouse or admin access required'; end if;
 select * into v_transfer from public.stock_transfers where id=p_transfer_id for update;
 if not found or v_transfer.status<>'in_transit' then raise exception 'Transfer must be in transit'; end if;
 select location_type into v_source_type from public.locations where id=v_transfer.source_location_id;
 select location_type into v_destination_type from public.locations where id=v_transfer.destination_location_id;
 if v_source_type<>'central_warehouse' or v_destination_type<>'consignment_store' then raise exception 'Transfer destination must be a consignment store'; end if;
 if not exists(select 1 from public.stock_transfer_lines where transfer_id=p_transfer_id) then raise exception 'Transfer has no lines'; end if;
 for v_line in select * from public.stock_transfer_lines where transfer_id=p_transfer_id loop
  select c.unit_cost into v_unit_cost from public.inventory_movements m join private.inventory_movement_costs c on c.movement_id=m.id
  where m.reference_table='stock_transfers' and m.reference_id=p_transfer_id and m.movement_type='transfer_out'
   and m.product_id=v_line.product_id and m.condition=v_line.condition order by m.occurred_at desc limit 1;
  if v_unit_cost is null then raise exception 'Transfer cost record missing for product %',v_line.product_id; end if;
  insert into public.inventory_movements(product_id,location_id,quantity_delta,condition,movement_type,reference_table,reference_id,recorded_by)
  values(v_line.product_id,v_transfer.destination_location_id,v_line.quantity,v_line.condition,'transfer_in','stock_transfers',p_transfer_id,(select auth.uid()))
  returning id into v_movement_id;
  insert into private.inventory_movement_costs(movement_id,unit_cost) values(v_movement_id,v_unit_cost);
 end loop;
 update public.stock_transfers set status='received',received_at=now(),received_by=(select auth.uid()) where id=p_transfer_id;
end; $$;

create or replace function public.post_store_return(p_return_id uuid)
returns void language plpgsql security definer set search_path='' as $$
declare
 v_return public.store_returns%rowtype; v_line public.store_return_lines%rowtype;
 v_available numeric(18,3); v_value numeric(24,4); v_missing_costs integer; v_unit_cost numeric(18,2);
 v_source_type text; v_destination_type text; v_movement_id uuid;
begin
 if (select private.current_app_role()) not in('admin','warehouse') then raise exception 'Warehouse or admin access required'; end if;
 select * into v_return from public.store_returns where id=p_return_id for update;
 if not found or v_return.status<>'draft' then raise exception 'Return must be in draft status'; end if;
 select location_type into v_source_type from public.locations where id=v_return.source_store_id;
 select location_type into v_destination_type from public.locations where id=v_return.receiving_location_id;
 if v_source_type<>'consignment_store' or v_destination_type<>'central_warehouse' then raise exception 'Store returns must move from a consignment store to the central warehouse'; end if;
 if not exists(select 1 from public.store_return_lines where return_id=p_return_id) then raise exception 'Return has no lines'; end if;
 for v_line in select * from public.store_return_lines where return_id=p_return_id loop
  select coalesce(sum(m.quantity_delta),0),coalesce(sum(m.quantity_delta*c.unit_cost),0),count(*) filter(where c.movement_id is null)
  into v_available,v_value,v_missing_costs from public.inventory_movements m
  left join private.inventory_movement_costs c on c.movement_id=m.id
  where m.product_id=v_line.product_id and m.location_id=v_return.source_store_id and m.condition=v_line.condition;
  if v_available<v_line.quantity then raise exception 'Insufficient store stock for product %',v_line.product_id; end if;
  if v_missing_costs>0 or v_available<=0 then raise exception 'Store inventory cost history is incomplete for product %',v_line.product_id; end if;
  v_unit_cost:=round(v_value/v_available,2);
  insert into public.inventory_movements(product_id,location_id,quantity_delta,condition,movement_type,reference_table,reference_id,recorded_by)
  values(v_line.product_id,v_return.source_store_id,-v_line.quantity,v_line.condition,'transfer_out','store_returns',p_return_id,(select auth.uid()))
  returning id into v_movement_id;
  insert into private.inventory_movement_costs(movement_id,unit_cost) values(v_movement_id,v_unit_cost);
  insert into public.inventory_movements(product_id,location_id,quantity_delta,condition,movement_type,reference_table,reference_id,recorded_by)
  values(v_line.product_id,v_return.receiving_location_id,v_line.quantity,v_line.condition,'store_return','store_returns',p_return_id,(select auth.uid()))
  returning id into v_movement_id;
  insert into private.inventory_movement_costs(movement_id,unit_cost) values(v_movement_id,v_unit_cost);
 end loop;
 update public.store_returns set status='posted',recorded_by=(select auth.uid()) where id=p_return_id;
end; $$;

create or replace function public.post_store_sales_report(p_report_id uuid)
returns void language plpgsql security definer set search_path='' as $$
declare
 v_report public.store_sales_reports%rowtype; v_line public.store_sales_report_lines%rowtype;
 v_financial private.store_sale_line_financials%rowtype;
 v_available numeric(18,3); v_value numeric(24,4); v_missing_costs integer; v_unit_cost numeric(18,2);
 v_line_revenue numeric(18,2); v_total_revenue numeric(18,2):=0; v_total_cogs numeric(18,2):=0;
 v_movement_id uuid; v_entry_id uuid; v_ar uuid; v_revenue uuid; v_cogs uuid; v_inventory uuid;
begin
 if not private.is_admin() then raise exception 'Admin access required'; end if;
 select * into v_report from public.store_sales_reports where id=p_report_id for update;
 if not found or v_report.status<>'draft' then raise exception 'Sales report must be in draft status'; end if;
 if (select location_type from public.locations where id=v_report.store_location_id)<>'consignment_store' then raise exception 'Sales report location must be a consignment store'; end if;
 if not exists(select 1 from public.store_sales_report_lines where report_id=p_report_id) then raise exception 'Sales report has no lines'; end if;
 select id into v_ar from private.financial_accounts where code='1100';
 select id into v_revenue from private.financial_accounts where code='4000';
 select id into v_cogs from private.financial_accounts where code='5000';
 select id into v_inventory from private.financial_accounts where code='1200';
 for v_line in select * from public.store_sales_report_lines where report_id=p_report_id loop
  select * into v_financial from private.store_sale_line_financials where sales_line_id=v_line.id;
  if not found then raise exception 'Sales price is missing for line %',v_line.id; end if;
  if v_financial.sale_unit_price<=0 then raise exception 'Sales unit price must be greater than zero'; end if;
  if v_financial.discount_amount>(v_line.quantity_sold*v_financial.sale_unit_price) then raise exception 'Discount cannot exceed the line gross amount'; end if;
  select coalesce(sum(m.quantity_delta),0),coalesce(sum(m.quantity_delta*c.unit_cost),0),count(*) filter(where c.movement_id is null)
  into v_available,v_value,v_missing_costs from public.inventory_movements m
  left join private.inventory_movement_costs c on c.movement_id=m.id
  where m.product_id=v_line.product_id and m.location_id=v_report.store_location_id and m.condition='good';
  if v_available<v_line.quantity_sold then raise exception 'Insufficient store stock for product %',v_line.product_id; end if;
  if v_missing_costs>0 or v_available<=0 then raise exception 'Store inventory cost history is incomplete for product %',v_line.product_id; end if;
  v_unit_cost:=round(v_value/v_available,2);
  insert into public.inventory_movements(product_id,location_id,quantity_delta,condition,movement_type,reference_table,reference_id,recorded_by)
  values(v_line.product_id,v_report.store_location_id,-v_line.quantity_sold,'good','store_sale','store_sales_reports',p_report_id,(select auth.uid()))
  returning id into v_movement_id;
  insert into private.inventory_movement_costs(movement_id,unit_cost) values(v_movement_id,v_unit_cost);
  v_line_revenue:=round((v_line.quantity_sold*v_financial.sale_unit_price)-v_financial.discount_amount,2);
  v_total_revenue:=v_total_revenue+v_line_revenue;
  v_total_cogs:=v_total_cogs+round(v_line.quantity_sold*v_unit_cost,2);
 end loop;
 if v_total_revenue<=0 then raise exception 'Sales report total must be greater than zero'; end if;
 insert into private.journal_entries(entry_no,entry_date,source_type,source_id,memo,created_by)
 values('JRN-'||to_char(v_report.sales_date,'YYYYMMDD')||'-'||substr(replace(gen_random_uuid()::text,'-',''),1,8),
  v_report.sales_date,'store_sales_report',p_report_id,'Penjualan aktual toko konsinyasi',(select auth.uid())) returning id into v_entry_id;
 insert into private.journal_lines(journal_entry_id,account_id,debit,location_id,description)
 values(v_entry_id,v_ar,v_total_revenue,v_report.store_location_id,'Piutang penjualan toko konsinyasi');
 insert into private.journal_lines(journal_entry_id,account_id,credit,location_id,description)
 values(v_entry_id,v_revenue,v_total_revenue,v_report.store_location_id,'Pendapatan penjualan aktual');
 if v_total_cogs>0 then
  insert into private.journal_lines(journal_entry_id,account_id,debit,location_id,description)
  values(v_entry_id,v_cogs,v_total_cogs,v_report.store_location_id,'Harga pokok penjualan');
  insert into private.journal_lines(journal_entry_id,account_id,credit,location_id,description)
  values(v_entry_id,v_inventory,v_total_cogs,v_report.store_location_id,'Pengurangan nilai persediaan');
 end if;
 update public.store_sales_reports set status='posted' where id=p_report_id;
end; $$;

create or replace view public.admin_profit_loss with(security_invoker=true) as
select date_trunc('month',je.entry_date)::date as period,a.account_type,a.code as account_code,a.name as account_name,
 sum(case when a.account_type='revenue' then jl.credit-jl.debit else jl.debit-jl.credit end)::numeric(18,2) as amount
from private.journal_entries je join private.journal_lines jl on jl.journal_entry_id=je.id
join private.financial_accounts a on a.id=jl.account_id
where a.account_type in('revenue','expense')
group by date_trunc('month',je.entry_date)::date,a.account_type,a.code,a.name;

create or replace view public.admin_cash_flow with(security_invoker=true) as
select je.entry_date,sum(jl.debit-jl.credit)::numeric(18,2) as net_cash_flow
from private.journal_entries je join private.journal_lines jl on jl.journal_entry_id=je.id
join private.financial_accounts a on a.id=jl.account_id where a.code in('1000','1010') group by je.entry_date;

grant select on public.admin_profit_loss,public.admin_cash_flow to authenticated;
revoke all on function public.admin_price_and_post_receipt(uuid,jsonb) from public,anon;
revoke all on function public.dispatch_stock_transfer(uuid) from public,anon;
revoke all on function public.receive_stock_transfer(uuid) from public,anon;
revoke all on function public.post_store_return(uuid) from public,anon;
revoke all on function public.post_store_sales_report(uuid) from public,anon;
grant execute on function public.admin_price_and_post_receipt(uuid,jsonb) to authenticated;
grant execute on function public.dispatch_stock_transfer(uuid) to authenticated;
grant execute on function public.receive_stock_transfer(uuid) to authenticated;
grant execute on function public.post_store_return(uuid) to authenticated;
grant execute on function public.post_store_sales_report(uuid) to authenticated;
