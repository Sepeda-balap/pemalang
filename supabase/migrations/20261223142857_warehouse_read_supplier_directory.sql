drop policy if exists suppliers_authenticated_read on public.suppliers;
create policy suppliers_authenticated_read on public.suppliers
for select to authenticated
using (
  is_active = true
  and (select private.current_app_role()) in ('admin','warehouse')
);
