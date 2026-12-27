-- Settlement, expense and payroll posting workflows.
alter table private.journal_lines add column if not exists supplier_id uuid references public.suppliers(id), add column if not exists employee_id uuid references public.employees(id);
alter table private.cash_settlements add column if not exists payment_method text not null default 'cash' check(payment_method in('cash','bank'));
alter table private.financial_expenses add column if not exists payment_method text not null default 'cash' check(payment_method in('cash','bank'));
alter table private.payroll_records add column if not exists status text not null default 'draft' check(status in('draft','posted','paid')), add column if not exists payment_method text check(payment_method in('cash','bank')), add column if not exists paid_at timestamptz;
create unique index if not exists payroll_employee_month_unique on private.payroll_records(employee_id,payroll_month);
insert into private.financial_accounts(code,name,account_type) values('1300','Piutang Karyawan / Uang Muka','asset'),('2200','Utang Potongan Karyawan','liability') on conflict(code) do update set name=excluded.name,account_type=excluded.account_type;

create table if not exists private.supplier_payments (
 id uuid primary key default gen_random_uuid(), supplier_id uuid not null references public.suppliers(id),
 payment_date date not null, amount numeric(18,2) not null check(amount>0),
 payment_method text not null check(payment_method in('cash','bank')), notes text,
 recorded_by uuid not null references auth.users(id), created_at timestamptz not null default now()
);
alter table private.supplier_payments enable row level security;
drop policy if exists supplier_payments_admin_all on private.supplier_payments;
create policy supplier_payments_admin_all on private.supplier_payments for all to authenticated
 using((select private.is_admin())) with check((select private.is_admin()));
grant select on private.supplier_payments to authenticated;

create or replace function public.admin_record_expense(p_expense_date date,p_category text,p_description text,p_amount numeric,p_payment_method text,p_related_employee_id uuid default null)
returns uuid language plpgsql security definer set search_path='' as $$
declare v_expense_id uuid; v_entry_id uuid; v_expense_account uuid; v_cash_account uuid;
begin
 if not private.is_admin() then raise exception 'Admin access required'; end if;
 if p_amount<=0 or p_category is null or length(trim(p_category))=0 then raise exception 'Expense category and positive amount are required'; end if;
 if p_payment_method not in('cash','bank') then raise exception 'Payment method must be cash or bank'; end if;
 if p_related_employee_id is not null and not exists(select 1 from public.employees where id=p_related_employee_id) then raise exception 'Employee not found'; end if;
 insert into private.financial_expenses(expense_date,category,description,amount,related_employee_id,created_by,payment_method)
 values(p_expense_date,trim(p_category),nullif(trim(p_description),''),p_amount,p_related_employee_id,(select auth.uid()),p_payment_method) returning id into v_expense_id;
 select id into v_expense_account from private.financial_accounts where code='6000';
 select id into v_cash_account from private.financial_accounts where code=case when p_payment_method='cash' then '1000' else '1010' end;
 insert into private.journal_entries(entry_no,entry_date,source_type,source_id,memo,created_by)
 values('JRN-'||to_char(p_expense_date,'YYYYMMDD')||'-'||substr(replace(gen_random_uuid()::text,'-',''),1,8),p_expense_date,'expense',v_expense_id,trim(p_category)||' - '||coalesce(p_description,''),(select auth.uid())) returning id into v_entry_id;
 insert into private.journal_lines(journal_entry_id,account_id,debit,employee_id,description) values(v_entry_id,v_expense_account,p_amount,p_related_employee_id,trim(p_category));
 insert into private.journal_lines(journal_entry_id,account_id,credit,description) values(v_entry_id,v_cash_account,p_amount,'Pembayaran beban melalui '||p_payment_method);
 return v_expense_id;
end; $$;

create or replace function public.record_consignment_settlement(p_store_location_id uuid,p_settlement_date date,p_amount numeric,p_payment_method text,p_notes text default null)
returns uuid language plpgsql security definer set search_path='' as $$
declare v_settlement_id uuid; v_entry_id uuid; v_ar uuid; v_cash uuid; v_outstanding numeric(18,2);
begin
 if not private.is_admin() then raise exception 'Admin access required'; end if;
 if p_amount<=0 or p_payment_method not in('cash','bank') then raise exception 'Positive amount and cash/bank method are required'; end if;
 if (select location_type from public.locations where id=p_store_location_id)<>'consignment_store' then raise exception 'Settlement location must be a consignment store'; end if;
 select id into v_ar from private.financial_accounts where code='1100';
 select coalesce(sum(debit-credit),0) into v_outstanding from private.journal_lines where account_id=v_ar and location_id=p_store_location_id;
 if p_amount>v_outstanding then raise exception 'Settlement exceeds outstanding store receivable'; end if;
 insert into private.cash_settlements(store_location_id,settlement_date,amount,notes,recorded_by,payment_method)
 values(p_store_location_id,p_settlement_date,p_amount,p_notes,(select auth.uid()),p_payment_method) returning id into v_settlement_id;
 select id into v_cash from private.financial_accounts where code=case when p_payment_method='cash' then '1000' else '1010' end;
 insert into private.journal_entries(entry_no,entry_date,source_type,source_id,memo,created_by)
 values('JRN-'||to_char(p_settlement_date,'YYYYMMDD')||'-'||substr(replace(gen_random_uuid()::text,'-',''),1,8),p_settlement_date,'consignment_settlement',v_settlement_id,'Penerimaan setoran toko konsinyasi',(select auth.uid())) returning id into v_entry_id;
 insert into private.journal_lines(journal_entry_id,account_id,debit,location_id,description) values(v_entry_id,v_cash,p_amount,p_store_location_id,'Penerimaan setoran toko');
 insert into private.journal_lines(journal_entry_id,account_id,credit,location_id,description) values(v_entry_id,v_ar,p_amount,p_store_location_id,'Pengurangan piutang toko');
 return v_settlement_id;
end; $$;

create or replace function public.admin_record_supplier_payment(p_supplier_id uuid,p_payment_date date,p_amount numeric,p_payment_method text,p_notes text default null)
returns uuid language plpgsql security definer set search_path='' as $$
declare v_payment_id uuid; v_entry_id uuid; v_ap uuid; v_cash uuid; v_outstanding numeric(18,2);
begin
 if not private.is_admin() then raise exception 'Admin access required'; end if;
 if p_amount<=0 or p_payment_method not in('cash','bank') then raise exception 'Positive amount and cash/bank method are required'; end if;
 if not exists(select 1 from public.suppliers where id=p_supplier_id and is_active) then raise exception 'Active supplier not found'; end if;
 select id into v_ap from private.financial_accounts where code='2000';
 select coalesce(sum(credit-debit),0) into v_outstanding from private.journal_lines where account_id=v_ap and supplier_id=p_supplier_id;
 if p_amount>v_outstanding then raise exception 'Payment exceeds outstanding supplier payable'; end if;
 insert into private.supplier_payments(supplier_id,payment_date,amount,payment_method,notes,recorded_by)
 values(p_supplier_id,p_payment_date,p_amount,p_payment_method,p_notes,(select auth.uid())) returning id into v_payment_id;
 select id into v_cash from private.financial_accounts where code=case when p_payment_method='cash' then '1000' else '1010' end;
 insert into private.journal_entries(entry_no,entry_date,source_type,source_id,memo,created_by)
 values('JRN-'||to_char(p_payment_date,'YYYYMMDD')||'-'||substr(replace(gen_random_uuid()::text,'-',''),1,8),p_payment_date,'supplier_payment',v_payment_id,'Pembayaran utang pemasok',(select auth.uid())) returning id into v_entry_id;
 insert into private.journal_lines(journal_entry_id,account_id,debit,supplier_id,description) values(v_entry_id,v_ap,p_amount,p_supplier_id,'Pelunasan utang pemasok');
 insert into private.journal_lines(journal_entry_id,account_id,credit,description) values(v_entry_id,v_cash,p_amount,'Pembayaran melalui '||p_payment_method);
 return v_payment_id;
end; $$;

create or replace function public.admin_create_payroll(p_employee_id uuid,p_payroll_month date,p_base_salary numeric,p_allowances numeric,p_incentives numeric,p_deductions numeric,p_advances numeric,p_notes text default null)
returns uuid language plpgsql security definer set search_path='' as $$
declare v_payroll_id uuid; v_net numeric(18,2);
begin
 if not private.is_admin() then raise exception 'Admin access required'; end if;
 if not exists(select 1 from public.employees where id=p_employee_id and is_active) then raise exception 'Active employee not found'; end if;
 if least(p_base_salary,p_allowances,p_incentives,p_deductions,p_advances)<0 then raise exception 'Payroll components cannot be negative'; end if;
 v_net:=p_base_salary+p_allowances+p_incentives-p_deductions-p_advances;
 if v_net<0 then raise exception 'Net payroll cannot be negative'; end if;
 insert into private.payroll_records(employee_id,payroll_month,base_salary,allowances,incentives,deductions,advances,net_pay,notes,entered_by,status)
 values(p_employee_id,date_trunc('month',p_payroll_month)::date,p_base_salary,p_allowances,p_incentives,p_deductions,p_advances,v_net,p_notes,(select auth.uid()),'draft') returning id into v_payroll_id;
 return v_payroll_id;
end; $$;

create or replace function public.admin_post_payroll(p_payroll_id uuid)
returns void language plpgsql security definer set search_path='' as $$
declare v_payroll private.payroll_records%rowtype; v_entry_id uuid; v_expense uuid; v_payable uuid; v_deductions uuid; v_advances uuid; v_gross numeric(18,2);
begin
 if not private.is_admin() then raise exception 'Admin access required'; end if;
 select * into v_payroll from private.payroll_records where id=p_payroll_id for update;
 if not found or v_payroll.status<>'draft' then raise exception 'Payroll must be draft'; end if;
 v_gross:=v_payroll.base_salary+v_payroll.allowances+v_payroll.incentives;
 if v_gross>0 then
  select id into v_expense from private.financial_accounts where code='6100';
  select id into v_payable from private.financial_accounts where code='2100';
  select id into v_deductions from private.financial_accounts where code='2200';
  select id into v_advances from private.financial_accounts where code='1300';
  insert into private.journal_entries(entry_no,entry_date,source_type,source_id,memo,created_by)
  values('JRN-'||to_char(v_payroll.payroll_month,'YYYYMMDD')||'-'||substr(replace(gen_random_uuid()::text,'-',''),1,8),v_payroll.payroll_month,'payroll',p_payroll_id,'Akrual gaji bulanan',(select auth.uid())) returning id into v_entry_id;
  insert into private.journal_lines(journal_entry_id,account_id,debit,employee_id,description) values(v_entry_id,v_expense,v_gross,v_payroll.employee_id,'Beban gaji dan insentif');
  if v_payroll.net_pay>0 then insert into private.journal_lines(journal_entry_id,account_id,credit,employee_id,description) values(v_entry_id,v_payable,v_payroll.net_pay,v_payroll.employee_id,'Utang gaji bersih'); end if;
  if v_payroll.deductions>0 then insert into private.journal_lines(journal_entry_id,account_id,credit,employee_id,description) values(v_entry_id,v_deductions,v_payroll.deductions,v_payroll.employee_id,'Utang potongan karyawan'); end if;
  if v_payroll.advances>0 then insert into private.journal_lines(journal_entry_id,account_id,credit,employee_id,description) values(v_entry_id,v_advances,v_payroll.advances,v_payroll.employee_id,'Penggunaan uang muka karyawan'); end if;
 end if;
 update private.payroll_records set status='posted' where id=p_payroll_id;
end; $$;

create or replace function public.admin_pay_payroll(p_payroll_id uuid,p_payment_method text)
returns void language plpgsql security definer set search_path='' as $$
declare v_payroll private.payroll_records%rowtype; v_entry_id uuid; v_payable uuid; v_cash uuid;
begin
 if not private.is_admin() then raise exception 'Admin access required'; end if;
 if p_payment_method not in('cash','bank') then raise exception 'Payment method must be cash or bank'; end if;
 select * into v_payroll from private.payroll_records where id=p_payroll_id for update;
 if not found or v_payroll.status<>'posted' then raise exception 'Payroll must be posted before payment'; end if;
 if v_payroll.net_pay>0 then
  select id into v_payable from private.financial_accounts where code='2100';
  select id into v_cash from private.financial_accounts where code=case when p_payment_method='cash' then '1000' else '1010' end;
  insert into private.journal_entries(entry_no,entry_date,source_type,source_id,memo,created_by)
  values('JRN-'||to_char(current_date,'YYYYMMDD')||'-'||substr(replace(gen_random_uuid()::text,'-',''),1,8),current_date,'payroll_payment',p_payroll_id,'Pembayaran gaji',(select auth.uid())) returning id into v_entry_id;
  insert into private.journal_lines(journal_entry_id,account_id,debit,employee_id,description) values(v_entry_id,v_payable,v_payroll.net_pay,v_payroll.employee_id,'Pelunasan utang gaji');
  insert into private.journal_lines(journal_entry_id,account_id,credit,employee_id,description) values(v_entry_id,v_cash,v_payroll.net_pay,v_payroll.employee_id,'Pembayaran gaji melalui '||p_payment_method);
 end if;
 update private.payroll_records set status='paid',payment_method=p_payment_method,paid_at=now() where id=p_payroll_id;
end; $$;

create or replace view public.admin_receivable_balances with(security_invoker=true) as
select l.id as store_location_id,l.name as store_name,coalesce(sum(case when a.code='1100' then jl.debit-jl.credit else 0 end),0)::numeric(18,2) as outstanding
from public.locations l left join private.journal_lines jl on jl.location_id=l.id left join private.financial_accounts a on a.id=jl.account_id
where l.location_type='consignment_store' group by l.id,l.name;
create or replace view public.admin_payable_balances with(security_invoker=true) as
select s.id as supplier_id,s.name as supplier_name,coalesce(sum(case when a.code='2000' then jl.credit-jl.debit else 0 end),0)::numeric(18,2) as outstanding
from public.suppliers s left join private.journal_lines jl on jl.supplier_id=s.id left join private.financial_accounts a on a.id=jl.account_id
group by s.id,s.name;
create or replace view public.admin_payroll_records with(security_invoker=true) as
select id,employee_id,payroll_month,base_salary,allowances,incentives,deductions,advances,net_pay,notes,status,payment_method,paid_at,created_at from private.payroll_records;
create or replace view public.admin_expense_records with(security_invoker=true) as
select id,expense_date,category,description,amount,related_employee_id,payment_method,created_at from private.financial_expenses;
create or replace view public.admin_cash_settlements with(security_invoker=true) as
select id,store_location_id,settlement_date,amount,payment_method,notes,created_at from private.cash_settlements;
grant select on public.admin_receivable_balances,public.admin_payable_balances,public.admin_payroll_records,public.admin_expense_records,public.admin_cash_settlements to authenticated;

revoke all on function public.admin_record_expense(date,text,text,numeric,text,uuid) from public,anon;
revoke all on function public.record_consignment_settlement(uuid,date,numeric,text,text) from public,anon;
revoke all on function public.admin_record_supplier_payment(uuid,date,numeric,text,text) from public,anon;
revoke all on function public.admin_create_payroll(uuid,date,numeric,numeric,numeric,numeric,numeric,text) from public,anon;
revoke all on function public.admin_post_payroll(uuid) from public,anon;
revoke all on function public.admin_pay_payroll(uuid,text) from public,anon;
grant execute on function public.admin_record_expense(date,text,text,numeric,text,uuid) to authenticated;
grant execute on function public.record_consignment_settlement(uuid,date,numeric,text,text) to authenticated;
grant execute on function public.admin_record_supplier_payment(uuid,date,numeric,text,text) to authenticated;
grant execute on function public.admin_create_payroll(uuid,date,numeric,numeric,numeric,numeric,numeric,text) to authenticated;
grant execute on function public.admin_post_payroll(uuid) to authenticated;
grant execute on function public.admin_pay_payroll(uuid,text) to authenticated;
