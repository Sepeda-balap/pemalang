alter table public.profiles
 add column if not exists employee_id uuid references public.employees(id) on delete set null;
create unique index if not exists profiles_employee_id_unique
 on public.profiles(employee_id) where employee_id is not null;

create or replace view public.admin_employee_activity with(security_invoker=true) as
select
 e.id as employee_id,
 e.employee_code,
 e.full_name as employee_name,
 p.user_id as auth_user_id,
 p.full_name as account_name,
 p.is_active as account_active,
 count(im.id)::bigint as movement_count,
 max(im.occurred_at) as last_activity
from public.employees e
left join public.profiles p on p.employee_id=e.id and p.role='warehouse'
left join public.inventory_movements im on im.recorded_by=p.user_id
group by e.id,e.employee_code,e.full_name,p.user_id,p.full_name,p.is_active;

grant select on public.admin_employee_activity to authenticated;
