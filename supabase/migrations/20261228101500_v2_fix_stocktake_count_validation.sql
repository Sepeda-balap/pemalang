BEGIN;
DO $migration$
DECLARE
  v_definition text;
  v_old_join text := $old$left join public.products p on p.id = c.product_id and p.is_active = true
    where p.id is null$old$;
  v_new_join text := $new$left join public.products p on p.id = c.product_id
    where p.id is null
       or (p.is_active is not true and not exists (
         select 1 from public.inventory_movements im
         where im.product_id = c.product_id and im.stock_location_id = p_location_id
         group by im.product_id having sum(im.quantity_delta_base) <> 0
       ))$new$;
  v_marker text := '  if v_period_id is null then';
  v_coverage text := $coverage$
  if exists (
    select 1 from public.products p
    where p.is_active is true
      and not exists (
        select 1 from jsonb_to_recordset(p_counts) as c(product_id uuid, stock_condition text, counted_quantity_base numeric)
        where c.product_id = p.id and c.stock_condition = 'good'
      )
  ) then
    raise exception 'Hitungan fisik kondisi baik wajib mencakup seluruh produk aktif';
  end if;

  if exists (
    select 1 from (
      select im.product_id, im.stock_condition
      from public.inventory_movements im
      where im.stock_location_id = p_location_id
      group by im.product_id, im.stock_condition
      having sum(im.quantity_delta_base) <> 0
    ) b
    where not exists (
      select 1 from jsonb_to_recordset(p_counts) as c(product_id uuid, stock_condition text, counted_quantity_base numeric)
      where c.product_id = b.product_id and c.stock_condition = b.stock_condition
    )
  ) then
    raise exception 'Hitungan fisik wajib mencakup seluruh saldo stok sistem yang masih ada di lokasi';
  end if;

  if v_period_id is null then$coverage$;
BEGIN
  select pg_get_functiondef('public.rpc_admin_submit_stocktake(text,date,date,uuid,jsonb)'::regprocedure) into v_definition;
  if position(v_old_join in v_definition) = 0 then
    raise exception 'Blok validasi produk stocktake tidak ditemukan; migrasi dibatalkan';
  end if;
  if position(v_marker in v_definition) = 0 then
    raise exception 'Titik pemasangan validasi kelengkapan stocktake tidak ditemukan';
  end if;
  v_definition := replace(v_definition, v_old_join, v_new_join);
  v_definition := replace(v_definition,
    'or c.stock_condition not in (''good'',''damaged'',''reject'',''expired'')',
    'or c.stock_condition is null or c.stock_condition not in (''good'',''damaged'',''reject'',''expired'')');
  if position('c.stock_condition is null or c.stock_condition not in' in v_definition) = 0 then
    raise exception 'Validasi kondisi stok tidak berhasil diperketat';
  end if;
  execute v_definition;
END
$migration$;
COMMIT;