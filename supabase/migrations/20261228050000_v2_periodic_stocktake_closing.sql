-- Periodic stocktake and book closing for Warehouse & Omzet V2.
create table if not exists public.stocktake_periods (
  id uuid primary key default gen_random_uuid(),
  period_type text not null check (period_type in ('daily','weekly','monthly')),
  period_start date not null,
  period_end date not null,
  stock_location_id uuid not null references public.stock_locations(id),
  status text not null default 'needs_adjustment' check (status in ('needs_adjustment','closed')),
  variance_line_count integer not null default 0 check (variance_line_count >= 0),
  counted_by uuid not null references public.profiles(id),
  closed_by uuid references public.profiles(id),
  counted_at timestamptz not null default now(),
  closed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint stocktake_period_dates_valid check (period_start <= period_end),
  constraint stocktake_period_unique unique (period_type, period_start, period_end, stock_location_id)
);
create table if not exists public.stocktake_period_items (
  id uuid primary key default gen_random_uuid(),
  stocktake_period_id uuid not null references public.stocktake_periods(id) on delete cascade,
  product_id uuid not null references public.products(id),
  stock_condition text not null check (stock_condition in ('good','damaged','reject','expired')),
  counted_quantity_base numeric(20,6) not null check (counted_quantity_base >= 0),
  created_at timestamptz not null default now(),
  unique (stocktake_period_id, product_id, stock_condition)
);
create index if not exists stocktake_periods_location_dates_idx on public.stocktake_periods(stock_location_id, period_start, period_end, status);
create index if not exists stocktake_period_items_period_idx on public.stocktake_period_items(stocktake_period_id, product_id);
alter table public.stocktake_periods enable row level security;
alter table public.stocktake_period_items enable row level security;
revoke all on public.stocktake_periods, public.stocktake_period_items from anon, authenticated;
grant all on public.stocktake_periods, public.stocktake_period_items to service_role;

create or replace function public.rpc_admin_submit_stocktake(
  p_period_type text, p_period_start date, p_period_end date, p_location_id uuid, p_counts jsonb
) returns jsonb language plpgsql security definer set search_path = ''
as $function$
declare
  v_actor uuid;
  v_today date := (now() at time zone 'Asia/Jakarta')::date;
  v_period_id uuid;
  v_status text;
  v_variance_count integer := 0;
  v_rows jsonb;
begin
  v_actor := private.require_app_actor(true, null);
  if p_period_type not in ('daily','weekly','monthly') then raise exception 'Jenis tutup buku tidak valid'; end if;
  if p_period_start is null or p_period_end is null or p_period_end <> v_today then
    raise exception 'Tutup buku hanya dapat dilakukan pada tanggal akhir periode yang sedang berjalan';
  end if;
  if p_period_type = 'daily' and p_period_start <> p_period_end then
    raise exception 'Periode harian harus satu hari';
  elsif p_period_type = 'weekly' and (p_period_start <> p_period_end - 6 or extract(isodow from p_period_end) <> 7) then
    raise exception 'Tutup buku mingguan dilakukan hari Minggu untuk periode Senin sampai Minggu';
  elsif p_period_type = 'monthly' and (
    p_period_start <> date_trunc('month',p_period_end)::date
    or p_period_end <> (date_trunc('month',p_period_end) + interval '1 month - 1 day')::date
  ) then raise exception 'Tutup buku bulanan dilakukan pada hari terakhir bulan berjalan';
  end if;
  if jsonb_typeof(p_counts) is distinct from 'array' or jsonb_array_length(p_counts) > 2000 then
    raise exception 'Daftar hitung fisik tidak valid atau melebihi 2.000 baris';
  end if;
  if not exists (select 1 from public.stock_locations where id=p_location_id and is_active) then
    raise exception 'Lokasi stok tidak aktif atau tidak ditemukan';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(p_period_type||':'||p_period_start::text||':'||p_period_end::text||':'||p_location_id::text,0));
  select id,status into v_period_id,v_status from public.stocktake_periods
   where period_type=p_period_type and period_start=p_period_start and period_end=p_period_end and stock_location_id=p_location_id for update;
  if v_status='closed' then raise exception 'Periode ini sudah ditutup dan dikunci'; end if;
  if exists (
    select 1 from jsonb_to_recordset(p_counts) as c(product_id uuid,stock_condition text,counted_quantity_base numeric)
    where c.product_id is null or c.stock_condition not in ('good','damaged','reject','expired')
      or c.counted_quantity_base is null or c.counted_quantity_base < 0
  ) then raise exception 'Hitungan harus memiliki barang, kondisi, dan jumlah fisik tidak negatif'; end if;
  if exists (
    select 1 from jsonb_to_recordset(p_counts) as c(product_id uuid,stock_condition text,counted_quantity_base numeric)
    group by product_id,stock_condition having count(*)>1
  ) then raise exception 'Barang dan kondisi yang sama tidak boleh dihitung lebih dari satu baris'; end if;
  if exists (
    select 1 from jsonb_to_recordset(p_counts) as c(product_id uuid,stock_condition text,counted_quantity_base numeric)
    left join public.products p on p.id=c.product_id and p.is_active where p.id is null
  ) then raise exception 'Terdapat barang yang tidak aktif atau tidak ditemukan'; end if;

  if v_period_id is null then
    insert into public.stocktake_periods(period_type,period_start,period_end,stock_location_id,status,counted_by)
    values(p_period_type,p_period_start,p_period_end,p_location_id,'needs_adjustment',v_actor) returning id into v_period_id;
  else
    update public.stocktake_periods set status='needs_adjustment',variance_line_count=0,counted_by=v_actor,
      counted_at=now(),closed_by=null,closed_at=null,updated_at=now() where id=v_period_id;
    delete from public.stocktake_period_items where stocktake_period_id=v_period_id;
  end if;
  insert into public.stocktake_period_items(stocktake_period_id,product_id,stock_condition,counted_quantity_base)
  select v_period_id,c.product_id,c.stock_condition,c.counted_quantity_base
  from jsonb_to_recordset(p_counts) as c(product_id uuid,stock_condition text,counted_quantity_base numeric);

  with sys as (
    select product_id,stock_condition,sum(quantity_delta_base)::numeric(20,6) system_quantity
    from public.inventory_movements where stock_location_id=p_location_id
    group by product_id,stock_condition having sum(quantity_delta_base)<>0
  ), counted as (
    select product_id,stock_condition,counted_quantity_base counted_quantity
    from public.stocktake_period_items where stocktake_period_id=v_period_id
  ), compared as (
    select coalesce(s.product_id,c.product_id) product_id,coalesce(s.stock_condition,c.stock_condition) stock_condition,
      coalesce(s.system_quantity,0)::numeric(20,6) system_quantity,
      coalesce(c.counted_quantity,0)::numeric(20,6) counted_quantity,
      (coalesce(c.counted_quantity,0)-coalesce(s.system_quantity,0))::numeric(20,6) variance
    from sys s full join counted c using(product_id,stock_condition)
  )
  select count(*) filter(where variance<>0),
    coalesce(jsonb_agg(jsonb_build_object('product_id',x.product_id,'sku',p.sku,'product_name',p.name,
      'unit_code',u.code,'condition',x.stock_condition,'system_quantity',x.system_quantity,
      'counted_quantity',x.counted_quantity,'variance',x.variance) order by p.name,x.stock_condition),'[]'::jsonb)
  into v_variance_count,v_rows
  from compared x join public.products p on p.id=x.product_id join public.units u on u.id=p.base_unit_id;

  if v_variance_count=0 then
    update public.stocktake_periods set status='closed',variance_line_count=0,closed_by=v_actor,closed_at=now(),updated_at=now() where id=v_period_id;
    v_status:='closed';
  else
    update public.stocktake_periods set status='needs_adjustment',variance_line_count=v_variance_count,closed_by=null,closed_at=null,updated_at=now() where id=v_period_id;
    v_status:='needs_adjustment';
  end if;
  perform private.write_audit(v_actor,case when v_status='closed' then 'stocktake.period_closed' else 'stocktake.variance_detected' end,
    'stocktake_period',v_period_id,jsonb_build_object('period_type',p_period_type,'period_start',p_period_start,
    'period_end',p_period_end,'location_id',p_location_id,'status',v_status,'variance_line_count',v_variance_count,
    'counted_line_count',jsonb_array_length(p_counts)));
  return jsonb_build_object('period_id',v_period_id,'status',v_status,'variance_line_count',v_variance_count,'rows',coalesce(v_rows,'[]'::jsonb));
end;
$function$;
revoke all on function public.rpc_admin_submit_stocktake(text,date,date,uuid,jsonb) from public,anon;
grant execute on function public.rpc_admin_submit_stocktake(text,date,date,uuid,jsonb) to authenticated;

create or replace function private.prevent_movement_in_closed_stocktake()
returns trigger language plpgsql security definer set search_path=''
as $function$
declare v_date date := (new.occurred_at at time zone 'Asia/Jakarta')::date;
begin
  if exists(select 1 from public.stocktake_periods s where s.status='closed'
    and s.stock_location_id=new.stock_location_id and v_date between s.period_start and s.period_end) then
    raise exception 'Periode stok sudah ditutup; transaksi pada tanggal tersebut tidak dapat diubah';
  end if;
  return new;
end;
$function$;
drop trigger if exists trg_prevent_movement_in_closed_stocktake on public.inventory_movements;
create trigger trg_prevent_movement_in_closed_stocktake before insert on public.inventory_movements
for each row execute function private.prevent_movement_in_closed_stocktake();
