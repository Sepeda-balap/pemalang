BEGIN;
DO $migration$
DECLARE
  v_definition text;
BEGIN
  select pg_get_functiondef('public.rpc_admin_submit_stocktake(text,date,date,uuid,jsonb)'::regprocedure) into v_definition;
  v_definition := replace(
    v_definition,
    'raise exception ''Terdapat barang yang tidak aktif atau tidak ditemukan'';',
    'raise exception ''Barang nonaktif hanya dapat dihitung jika masih memiliki saldo di lokasi ini'';'
  );
  if position('Barang nonaktif hanya dapat dihitung jika masih memiliki saldo di lokasi ini' in v_definition) = 0 then
    raise exception 'Pesan validasi produk nonaktif tidak ditemukan';
  end if;
  execute v_definition;
END
$migration$;
COMMIT;