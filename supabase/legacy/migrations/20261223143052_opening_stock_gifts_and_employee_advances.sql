create table if not exists private.employee_advances (
 id uuid primary key default gen_random_uuid(), employee_id uuid not null references public.employees(id),
 advance_date date not null, amount numeric(18,2) not null check(amount>0),
 payment_method text not null check(payment_method in('cash','bank')), notes text,
 recorded_by uuid not null references auth.users(id), created_at timestamptz not null default now()
);
alter table private.employee_advances enable row level security;
drop policy if exists employee_advances_admin_all on private.employee_advances;
create policy employee_advances_admin_all on private.employee_advances for all to authenticated
 using((select private.is_admin())) with check((select private.is_admin()));
grant select on private.employee_advances to authenticated;

create unique index if not exists one_opening_balance_per_product_location_condition
 on public.inventory_movements(product_id,location_id,condition) where movement_type='opening_balance';

create or replace function public.admin_record_opening_stock(p_product_id uuid,p_location_id uuid,p_quantity numeric,p_condition text,p_unit_cost numeric)
returns uuid language plpgsql security definer set search_path='' as $$
declare v_movement_id uuid; v_entry_id uuid; v_inventory uuid; v_equity uuid; v_total numeric(18,2);
begin
 if not private.is_admin() then raise exception 'Admin access required'; end if;
 if p_quantity<=0 or p_unit_cost<0 then raise exception 'Quantity must be positive and unit cost cannot be negative'; end if;
 if p_condition not in('good','reject','damaged') then raise exception 'Invalid stock condition'; end if;
 if not exists(select 1 from public.products where id=p_product_id and is_active) then raise exception 'Active product not found'; end if;
 if not exists(select 1 from public.locations where id=p_location_id and is_active) then raise exception 'Active location not found'; end if;
 insert into public.inventory_movements(product_id,location_id,quantity_delta,condition,movement_type,reference_table,recorded_by)
 values(p_product_id,p_location_id,p_quantity,p_condition,'opening_balance','opening_stock',(select auth.uid()))
 returning id into v_movement_id;
 insert into private.inventory_movement_costs(movement_id,unit_cost) values(v_movement_id,p_unit_cost);
 v_total:=round(p_quantity*p_unit_cost,2);
 if v_total>0 then
  select id into v_inventory from private.financial_accounts where code='1200';
  select id into v_equity from private.financial_accounts where code='3000';
  insert into private.journal_entries(entry_no,entry_date,source_type,source_id,memo,created_by)
  values('JRN-'||to_char(current_date,'YYYYMMDD')||'-'||substr(replace(gen_random_uuid()::text,'-',''),1,8),current_date,'opening_stock',v_movement_id,'Saldo awal persediaan',(select auth.uid())) returning id into v_entry_id;
  insert into private.journal_lines(journal_entry_id,account_id,debit,location_id,description) values(v_entry_id,v_inventory,v_total,p_location_id,'Saldo awal persediaan');
  insert into private.journal_lines(journal_entry_id,account_id,credit,location_id,description) values(v_entry_id,v_equity,v_total,p_location_id,'Modal awal persediaan');
 end if;
 return v_movement_id;
end; $$;

create or replace function public.admin_post_gift_issue(p_gift_issue_id uuid)
returns void language plpgsql security definer set search_path='' as $$
declare
 v_issue public.gift_issues%rowtype; v_line public.gift_issue_lines%rowtype;
 v_available numeric(18,3); v_value numeric(24,4); v_missing integer; v_unit_cost numeric(18,2);
 v_total_cost numeric(18,2):=0; v_movement_id uuid; v_entry_id uuid; v_expense uuid; v_inventory uuid;
begin
 if not private.is_admin() then raise exception 'Admin access required'; end if;
 select * into v_issue from public.gift_issues where id=p_gift_issue_id for update;
 if not found or v_issue.status<>'draft' then raise exception 'Gift issue must be in draft status'; end if;
 if (select location_type from public.locations where id=v_issue.source_location_id)<>'central_warehouse' then raise exception 'Gift issue must be issued from the central warehouse'; end if;
 if not exists(select 1 from public.gift_issue_lines where gift_issue_id=p_gift_issue_id) then raise exception 'Gift issue has no lines'; end if;
 for v_line in select * from public.gift_issue_lines where gift_issue_id=p_gift_issue_id loop
  select coalesce(sum(m.quantity_delta),0),coalesce(sum(m.quantity_delta*c.unit_cost),0),count(*) filter(where c.movement_id is null)
  into v_available,v_value,v_missing from public.inventory_movements m left join private.inventory_movement_costs c on c.movement_id=m.id
  where m.product_id=v_line.product_id and m.location_id=v_issue.source_location_id and m.condition='good';
  if v_available<v_line.quantity then raise exception 'Insufficient good stock for gift product %',v_line.product_id; end if;
  if v_missing>0 or v_available<=0 then raise exception 'Inventory cost history is incomplete for gift product %',v_line.product_id; end if;
  v_unit_cost:=round(v_value/v_available,2);
  insert into public.inventory_movements(product_id,location_id,quantity_delta,condition,movement_type,reference_table,reference_id,recorded_by)
  values(v_line.product_id,v_issue.source_location_id,-v_line.quantity,'good','gift','gift_issues',p_gift_issue_id,(select auth.uid())) returning id into v_movement_id;
  insert into private.inventory_movement_costs(movement_id,unit_cost) values(v_movement_id,v_unit_cost);
  v_total_cost:=v_total_cost+round(v_line.quantity*v_unit_cost,2);
 end loop;
 if v_total_cost>0 then
  select id into v_expense from private.financial_accounts where code='5100';
  select id into v_inventory from private.financial_accounts where code='1200';
  insert into private.journal_entries(entry_no,entry_date,source_type,source_id,memo,created_by)
  values('JRN-'||to_char(v_issue.issued_at::date,'YYYYMMDD')||'-'||substr(replace(gen_random_uuid()::text,'-',''),1,8),v_issue.issued_at::date,'gift_issue',p_gift_issue_id,'Beban promosi dan hadiah',(select auth.uid())) returning id into v_entry_id;
  insert into private.journal_lines(journal_entry_id,account_id,debit,location_id,description) values(v_entry_id,v_expense,v_total_cost,v_issue.source_location_id,'Beban hadiah/promosi');
  insert into private.journal_lines(journal_entry_id,account_id,credit,location_id,description) values(v_entry_id,v_inventory,v_total_cost,v_issue.source_location_id,'Pengurangan persediaan hadiah');
 end if;
 update public.gift_issues set status='posted',recorded_by=(select auth.uid()) where id=p_gift_issue_id;
end; $$;

create or replace function public.admin_record_employee_advance(p_employee_id uuid,p_advance_date date,p_amount numeric,p_payment_method text,p_notes text default null)
returns uuid language plpgsql security definer set search_path='' as $$
declare v_id uuid; v_entry uuid; v_advance_account uuid; v_cash uuid;
begin
 if not private.is_admin() then raise exception 'Admin access required'; end if;
 if p_amount<=0 or p_payment_method not in('cash','bank') then raise exception 'Positive amount and cash/bank method are required'; end if;
 if not exists(select 1 from public.employees where id=p_employee_id and is_active) then raise exception 'Active employee not found'; end if;
 insert into private.employee_advances(employee_id,advance_date,amount,payment_method,notes,recorded_by)
 values(p_employee_id,p_advance_date,p_amount,p_payment_method,p_notes,(select auth.uid())) returning id into v_id;
 select id into v_advance_account from private.financial_accounts where code='1300';
 select id into v_cash from private.financial_accounts where code=case when p_payment_method='cash' then '1000' else '1010' end;
 insert into private.journal_entries(entry_no,entry_date,source_type,source_id,memo,created_by)
 values('JRN-'||to_char(p_advance_date,'YYYYMMDD')||'-'||substr(replace(gen_random_uuid()::text,'-',''),1,8),p_advance_date,'employee_advance',v_id,'Uang muka karyawan',(select auth.uid())) returning id into v_entry;
 insert into private.journal_lines(journal_entry_id,account_id,debit,employee_id,description) values(v_entry,v_advance_account,p_amount,p_employee_id,'Piutang uang muka karyawan');
 insert into private.journal_lines(journal_entry_id,account_id,credit,employee_id,description) values(v_entry,v_cash,p_amount,p_employee_id,'Pencairan uang muka karyawan');
 return v_id;
end; $$;

create or replace view public.admin_supplier_payments with(security_invoker=true) as
select p.id,p.supplier_id,s.name as supplier_name,p.payment_date,p.amount,p.payment_method,p.notes,p.created_at
from private.supplier_payments p join public.suppliers s on s.id=p.supplier_id;
create or replace view public.admin_employee_advances with(security_invoker=true) as
select a.id,a.employee_id,e.full_name as employee_name,a.advance_date,a.amount,a.payment_method,a.notes,a.created_at
from private.employee_advances a join public.employees e on e.id=a.employee_id;
create or replace view public.admin_opening_stock_entries with(security_invoker=true) as
select m.id,m.product_id,p.name as product_name,m.location_id,l.name as location_name,m.quantity_delta,m.condition,c.unit_cost,m.occurred_at
from public.inventory_movements m join private.inventory_movement_costs c on c.movement_id=m.id
join public.products p on p.id=m.product_id join public.locations l on l.id=m.location_id
where m.movement_type='opening_balance';
grant select on public.admin_supplier_payments,public.admin_employee_advances,public.admin_opening_stock_entries to authenticated;

revoke all on function public.admin_record_opening_stock(uuid,uuid,numeric,text,numeric) from public,anon;
revoke all on function public.admin_post_gift_issue(uuid) from public,anon;
revoke all on function public.admin_record_employee_advance(uuid,date,numeric,text,text) from public,anon;
grant execute on function public.admin_record_opening_stock(uuid,uuid,numeric,text,numeric) to authenticated;
grant execute on function public.admin_post_gift_issue(uuid) to authenticated;
grant execute on function public.admin_record_employee_advance(uuid,date,numeric,text,text) to authenticated;
