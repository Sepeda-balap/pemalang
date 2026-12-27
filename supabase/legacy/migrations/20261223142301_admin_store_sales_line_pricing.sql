create or replace function public.admin_set_store_sale_line_financials(
 p_sales_line_id uuid,p_sale_unit_price numeric,p_discount_amount numeric default 0
)
returns void language plpgsql security definer set search_path='' as $$
declare v_quantity numeric(18,3); v_report_status text;
begin
 if not private.is_admin() then raise exception 'Admin access required'; end if;
 if p_sale_unit_price<=0 or p_discount_amount<0 then raise exception 'Sale price must be greater than zero and discount cannot be negative'; end if;
 select l.quantity_sold,r.status into v_quantity,v_report_status
 from public.store_sales_report_lines l join public.store_sales_reports r on r.id=l.report_id
 where l.id=p_sales_line_id;
 if not found or v_report_status<>'draft' then raise exception 'Sales line not found or report is not draft'; end if;
 if p_discount_amount>v_quantity*p_sale_unit_price then raise exception 'Discount cannot exceed the line gross amount'; end if;
 insert into private.store_sale_line_financials(sales_line_id,sale_unit_price,discount_amount,entered_by)
 values(p_sales_line_id,p_sale_unit_price,p_discount_amount,(select auth.uid()))
 on conflict(sales_line_id) do update set sale_unit_price=excluded.sale_unit_price,
 discount_amount=excluded.discount_amount,entered_by=excluded.entered_by,entered_at=now();
end; $$;
revoke all on function public.admin_set_store_sale_line_financials(uuid,numeric,numeric) from public,anon;
grant execute on function public.admin_set_store_sale_line_financials(uuid,numeric,numeric) to authenticated;
