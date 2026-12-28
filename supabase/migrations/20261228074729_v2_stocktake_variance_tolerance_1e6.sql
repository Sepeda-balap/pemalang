-- Stocktake variance tolerance: differences up to 0.000001 base unit are normalized to zero.
CREATE OR REPLACE FUNCTION public.rpc_admin_submit_stocktake(p_period_type text, p_period_start date, p_period_end date, p_location_id uuid, p_counts jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_actor uuid;
  v_today date := (now() at time zone 'Asia/Jakarta')::date;
  v_period_id uuid;
  v_status text;
  v_variance_count integer := 0;
  v_rows jsonb;
  v_count integer;
  -- Ignore only floating/decimal noise up to one millionth of the base unit.
  v_variance_tolerance numeric := 0.000001;
begin
  v_actor := private.require_app_actor(true, null);

  if p_period_type not in ('daily','weekly','monthly') then
    raise exception 'Jenis tutup buku tidak valid';
  end if;
  if p_period_start is null or p_period_end is null or p_period_end <> v_today then
    raise exception 'Tutup buku hanya dapat dilakukan pada tanggal akhir periode yang sedang berjalan';
  end if;
  if p_period_type = 'daily' and p_period_start <> p_period_end then
    raise exception 'Periode harian harus satu hari';
  elsif p_period_type = 'weekly' and (p_period_start <> p_period_end - 6 or extract(isodow from p_period_end) <> 7) then
    raise exception 'Tutup buku mingguan dilakukan pada hari Minggu untuk periode Senin sampai Minggu';
  elsif p_period_type = 'monthly' and (
    p_period_start <> date_trunc('month', p_period_end)::date
    or p_period_end <> (date_trunc('month', p_period_end) + interval '1 month - 1 day')::date
  ) then
    raise exception 'Tutup buku bulanan dilakukan pada hari terakhir bulan berjalan';
  end if;
  if jsonb_typeof(p_counts) is distinct from 'array' or jsonb_array_length(p_counts) > 2000 then
    raise exception 'Daftar hitung fisik tidak valid atau melebihi 2.000 baris';
  end if;
  if not exists (
    select 1 from public.stock_locations
    where id = p_location_id and is_active = true
  ) then
    raise exception 'Lokasi stok tidak aktif atau tidak ditemukan';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(
    p_period_type || ':' || p_period_start::text || ':' || p_period_end::text || ':' || p_location_id::text, 0
  ));

  select id, status into v_period_id, v_status
  from public.stocktake_periods
  where period_type = p_period_type
    and period_start = p_period_start
    and period_end = p_period_end
    and stock_location_id = p_location_id
  for update;

  if v_status = 'closed' then
    raise exception 'Periode ini sudah ditutup dan dikunci';
  end if;

  if exists (
    select 1
    from jsonb_to_recordset(p_counts) as c(product_id uuid, stock_condition text, counted_quantity_base numeric)
    where c.product_id is null
       or c.stock_condition is null or c.stock_condition not in ('good','damaged','reject','expired')
       or c.counted_quantity_base is null
       or c.counted_quantity_base < 0
  ) then
    raise exception 'Setiap hitungan harus memiliki barang, kondisi, dan jumlah fisik tidak negatif';
  end if;

  if exists (
    select 1
    from (
      select product_id, stock_condition, count(*) as n
      from jsonb_to_recordset(p_counts) as c(product_id uuid, stock_condition text, counted_quantity_base numeric)
      group by product_id, stock_condition
      having count(*) > 1
    ) d
  ) then
    raise exception 'Barang dan kondisi yang sama tidak boleh dihitung lebih dari satu baris';
  end if;

  if exists (
    select 1
    from jsonb_to_recordset(p_counts) as c(product_id uuid, stock_condition text, counted_quantity_base numeric)
    left join public.products p on p.id = c.product_id
    where p.id is null
       or (p.is_active is not true and not exists (
         select 1 from public.inventory_movements im
         where im.product_id = c.product_id and im.stock_location_id = p_location_id
         group by im.product_id having sum(im.quantity_delta_base) <> 0
       ))
  ) then
    raise exception 'Barang nonaktif hanya dapat dihitung jika masih memiliki saldo di lokasi ini';
  end if;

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

  if v_period_id is null then
    insert into public.stocktake_periods(
      period_type, period_start, period_end, stock_location_id, status, counted_by
    ) values (
      p_period_type, p_period_start, p_period_end, p_location_id, 'needs_adjustment', v_actor
    ) returning id into v_period_id;
  else
    update public.stocktake_periods
    set status = 'needs_adjustment',
        variance_line_count = 0,
        counted_by = v_actor,
        counted_at = now(),
        closed_by = null,
        closed_at = null,
        updated_at = now()
    where id = v_period_id;
    delete from public.stocktake_period_items where stocktake_period_id = v_period_id;
  end if;

  insert into public.stocktake_period_items(
    stocktake_period_id, product_id, stock_condition, counted_quantity_base
  )
  select v_period_id, c.product_id, c.stock_condition, c.counted_quantity_base
  from jsonb_to_recordset(p_counts) as c(
    product_id uuid, stock_condition text, counted_quantity_base numeric
  );

  with system_balances as (
    select im.product_id, im.stock_condition, sum(im.quantity_delta_base)::numeric(20,6) as system_quantity
    from public.inventory_movements im
    where im.stock_location_id = p_location_id
    group by im.product_id, im.stock_condition
    having sum(im.quantity_delta_base) <> 0
  ),
  counted as (
    select i.product_id, i.stock_condition, i.counted_quantity_base as counted_quantity
    from public.stocktake_period_items i
    where i.stocktake_period_id = v_period_id
  ),
  compared as (
    select
      coalesce(s.product_id,c.product_id) as product_id,
      coalesce(s.stock_condition,c.stock_condition) as stock_condition,
      coalesce(s.system_quantity,0)::numeric(20,6) as system_quantity,
      coalesce(c.counted_quantity,0)::numeric(20,6) as counted_quantity,
      case
        when abs(coalesce(c.counted_quantity,0)-coalesce(s.system_quantity,0)) <= v_variance_tolerance
          then 0::numeric(20,6)
        else (coalesce(c.counted_quantity,0)-coalesce(s.system_quantity,0))::numeric(20,6)
      end as variance
    from system_balances s
    full join counted c on c.product_id=s.product_id and c.stock_condition=s.stock_condition
  )
  select count(*) filter (where variance <> 0),
    coalesce(jsonb_agg(jsonb_build_object(
      'product_id', c.product_id,
      'sku', p.sku,
      'product_name', p.name,
      'unit_code', u.code,
      'condition', c.stock_condition,
      'system_quantity', c.system_quantity,
      'counted_quantity', c.counted_quantity,
      'variance', c.variance
    ) order by p.name, c.stock_condition), '[]'::jsonb)
  into v_variance_count, v_rows
  from compared c
  join public.products p on p.id=c.product_id
  join public.units u on u.id=p.base_unit_id;

  if v_variance_count = 0 then
    update public.stocktake_periods
    set status='closed', variance_line_count=0, closed_by=v_actor, closed_at=now(), updated_at=now()
    where id=v_period_id;
    v_status := 'closed';
  else
    update public.stocktake_periods
    set status='needs_adjustment', variance_line_count=v_variance_count, closed_by=null, closed_at=null, updated_at=now()
    where id=v_period_id;
    v_status := 'needs_adjustment';
  end if;

  perform private.write_audit(
    v_actor,
    case when v_status='closed' then 'stocktake.period_closed' else 'stocktake.variance_detected' end,
    'stocktake_period',
    v_period_id,
    jsonb_build_object(
      'period_type',p_period_type,
      'period_start',p_period_start,
      'period_end',p_period_end,
      'location_id',p_location_id,
      'status',v_status,
      'variance_line_count',v_variance_count,
      'counted_line_count',jsonb_array_length(p_counts),
      'variance_tolerance',v_variance_tolerance
    )
  );

  return jsonb_build_object(
    'period_id',v_period_id,
    'status',v_status,
    'variance_line_count',v_variance_count,
    'variance_tolerance',v_variance_tolerance,
    'rows',coalesce(v_rows,'[]'::jsonb)
  );
end;
$function$
;
