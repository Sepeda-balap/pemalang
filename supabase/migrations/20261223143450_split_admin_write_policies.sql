drop policy if exists locations_admin_write on public.locations;
create policy locations_admin_insert on public.locations for insert to authenticated with check((select private.is_admin()));
create policy locations_admin_update on public.locations for update to authenticated using((select private.is_admin())) with check((select private.is_admin()));
create policy locations_admin_delete on public.locations for delete to authenticated using((select private.is_admin()));

drop policy if exists categories_admin_write on public.product_categories;
create policy categories_admin_insert on public.product_categories for insert to authenticated with check((select private.is_admin()));
create policy categories_admin_update on public.product_categories for update to authenticated using((select private.is_admin())) with check((select private.is_admin()));
create policy categories_admin_delete on public.product_categories for delete to authenticated using((select private.is_admin()));

drop policy if exists conversions_admin_write on public.product_unit_conversions;
create policy conversions_admin_insert on public.product_unit_conversions for insert to authenticated with check((select private.is_admin()));
create policy conversions_admin_update on public.product_unit_conversions for update to authenticated using((select private.is_admin())) with check((select private.is_admin()));
create policy conversions_admin_delete on public.product_unit_conversions for delete to authenticated using((select private.is_admin()));

drop policy if exists products_admin_write on public.products;
create policy products_admin_insert on public.products for insert to authenticated with check((select private.is_admin()));
create policy products_admin_update on public.products for update to authenticated using((select private.is_admin())) with check((select private.is_admin()));
create policy products_admin_delete on public.products for delete to authenticated using((select private.is_admin()));

drop policy if exists suppliers_admin_only on public.suppliers;
drop policy if exists suppliers_authenticated_read on public.suppliers;
create policy suppliers_authenticated_read on public.suppliers for select to authenticated
using(is_active=true and (select private.current_app_role()) in('admin','warehouse'));
create policy suppliers_admin_insert on public.suppliers for insert to authenticated with check((select private.is_admin()));
create policy suppliers_admin_update on public.suppliers for update to authenticated using((select private.is_admin())) with check((select private.is_admin()));
create policy suppliers_admin_delete on public.suppliers for delete to authenticated using((select private.is_admin()));

drop policy if exists units_admin_write on public.units;
create policy units_admin_insert on public.units for insert to authenticated with check((select private.is_admin()));
create policy units_admin_update on public.units for update to authenticated using((select private.is_admin())) with check((select private.is_admin()));
create policy units_admin_delete on public.units for delete to authenticated using((select private.is_admin()));
