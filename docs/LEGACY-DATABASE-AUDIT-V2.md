# Audit Database Legacy untuk Persiapan V2

Tanggal audit: 27 Desember 2026  
Project Supabase: `pemalang`  
Repository: `Sepeda-balap/pemalang`  
Branch: `redesign/warehouse-omzet-v2`  
Status: inspeksi read-only; tidak ada perubahan database produksi.

## 1. Ringkasan temuan

Database Supabase aktif masih mencerminkan desain aplikasi lama yang mencakup konsinyasi, payroll, dan akuntansi/keuangan. Karena aplikasi lama tidak lagi menjadi target, V2 akan dibangun sebagai model baru dan tidak akan bergantung pada tabel legacy.

Temuan penting:
- Migration history Supabase berisi **16 versi**, dari `20261223134512` sampai `20261223144039`.
- File baseline repository `supabase/migrations/20261223134512_initial_distributor_schema.sql` tidak ditemukan pada branch yang diaudit (GitHub Contents API mengembalikan 404).
- File `supabase/config.toml` juga tidak ditemukan pada path yang diperiksa. Setup Supabase lokal/reproducible belum dapat diverifikasi.
- Database memiliki schema `public` dan `private` dengan objek legacy.
- Tidak ada tabel master kendaraan atau salespeople pada struktur lama; lokasi masih dibatasi ke `central_warehouse` dan `consignment_store`.
- Terdapat satu trigger pada `auth.users` yang memanggil `public.handle_new_user()` untuk membuat profil.
- Semua tabel yang diperiksa di schema public/private telah mengaktifkan RLS, tetapi belum menggunakan FORCE ROW LEVEL SECURITY.
- View yang diperiksa menggunakan `security_invoker=true`.
- Fungsi posting legacy banyak menggunakan `SECURITY DEFINER`; fungsi-fungsi tersebut harus diaudit dan tidak boleh dipakai ulang begitu saja untuk V2.

## 2. Migration history Supabase

| Version | Migration |
|---|---|
| 20261223134512 | initial_distributor_schema |
| 20261223135332 | secure_inventory_workflows |
| 20261223135714 | fix_grants_returns_and_indexes |
| 20261223140009 | lock_transaction_headers_and_lines |
| 20261223140014 | deduplicate_transaction_line_policies |
| 20261223141705 | secure_stock_balances_view |
| 20261223142016 | enforce_consignment_transfer_locations |
| 20261223142247 | financial_ledger_and_consignment_sales_posting |
| 20261223142301 | admin_store_sales_line_pricing |
| 20261223142622 | finance_settlements_expenses_and_payroll |
| 20261223142633 | fix_financial_balances_and_supplier_journals |
| 20261223142705 | grant_admin_financial_views_select |
| 20261223142857 | warehouse_read_supplier_directory |
| 20261223143052 | opening_stock_gifts_and_employee_advances |
| 20261223143450 | split_admin_write_policies |
| 20261223144039 | link_warehouse_profiles_to_employees |

**Konsekuensi:** jangan menjalankan `supabase db reset` terhadap project lama dengan repository saat ini. Baseline migration tidak ada di repo, sehingga riwayat tidak dapat direproduksi dengan aman.

## 3. Objek legacy yang ditemukan

### Tabel / domain
- Master: `employees`, `locations`, `products`, `product_categories`, `product_unit_conversions`, `units`, `suppliers`, `profiles`.
- Operasional: `goods_receipts`, `goods_receipt_lines`, `stock_transfers`, `stock_transfer_lines`, `inventory_movements`, `store_returns`, `store_return_lines`, `store_sales_reports`, `store_sales_report_lines`, `gift_issues`, `gift_issue_lines`.
- Private/finansial: `cash_settlements`, `employee_advances`, `financial_accounts`, `financial_expenses`, `inventory_movement_costs`, `journal_entries`, `journal_lines`, `payroll_records`, `receipt_line_prices`, `store_sale_line_financials`, `supplier_payments`.

### Fungsi yang ditemukan
- Helper role: `private.current_app_role()`, `private.is_admin()`.
- Penerimaan: `public.admin_price_and_post_receipt(...)`.
- Transfer: `public.dispatch_stock_transfer(...)`, `public.receive_stock_transfer(...)`.
- Konsinyasi: `public.post_store_return(...)`, `public.post_store_sales_report(...)`, `public.record_consignment_settlement(...)`.
- Payroll/keuangan: fungsi admin untuk membuat/membayar payroll, mencatat kasbon, biaya, pembayaran supplier, dan jurnal.
- Onboarding Auth: `public.handle_new_user()`.

Fungsi `dispatch_stock_transfer` secara eksplisit mensyaratkan sumber gudang pusat dan tujuan toko konsinyasi. Ini tidak cocok untuk alur gudang→kendaraan, gudang→sales, atau kendaraan→kendaraan V2.

### Trigger, view, RLS
- Trigger non-internal yang ditemukan: `auth.users.on_auth_user_created_profile` → `public.handle_new_user()`.
- View lama meliputi dashboard kas, payroll, piutang/utang, profit-loss, settlement, supplier payments, dan `stock_balances`.
- RLS aktif pada tabel public/private yang diaudit.
- View yang diperiksa sudah `security_invoker=true`; ini praktik yang perlu dipertahankan untuk view V2 yang memang diperlukan.
- Helper dan RPC legacy berstatus `SECURITY DEFINER`. V2 harus membuat fungsi secara eksplisit, membatasi `EXECUTE`, mengunci `search_path`, memeriksa `auth.uid()` dan role aktif, serta tidak mempercayai metadata user yang dapat diedit sendiri.

## 4. Data yang diketahui

Inspeksi sebelumnya menunjukkan database masih sangat minim:
- 1 profil pengguna.
- 1 lokasi gudang pusat.
- 5 satuan.
- 14 akun keuangan seed.
- 0 produk, supplier, karyawan, dan transaksi operasional.

Data tersebut tetap perlu backup dan verifikasi. Jangan menganggap profil pengguna, akun Auth, atau data master dapat dihapus tanpa konfirmasi.

## 5. Perbedaan utama terhadap ERD V2

| Legacy | V2 |
|---|---|
| `locations` dengan central warehouse / consignment store | `stock_locations`: warehouse / vehicle / salesperson / in_transit |
| `employees` mencampur driver, sales, dan peran lain | Master `drivers` dan `salespeople` terpisah |
| Transfer hanya gudang ke toko konsinyasi | Transfer gudang→kendaraan, gudang→sales, kendaraan→kendaraan |
| Store sales report | Penjualan harian per sales, diposting Admin |
| `inventory_movement_costs` biaya per movement | Moving weighted average per produk + cost ledger |
| Private finance/payroll/journal | Tidak ada pada V2 |
| Store returns | Retur dari vehicle/salesperson ke gudang |

## 6. Keputusan keamanan Supabase untuk V2

1. Schema `private` tidak diekspos ke Data API dan tidak diberi grant tabel langsung kepada role client Gudang.
2. Tabel public baru harus memiliki RLS dan grant eksplisit. Supabase telah mengubah default Data API: tabel public baru tidak otomatis terekspos pada project yang mengikuti kebijakan baru. Grant adalah lapisan terpisah dari RLS.
3. RPC yang mengembalikan data finansial harus memeriksa role Admin di database, mencabut EXECUTE dari `PUBLIC` dan `anon`, lalu memberi EXECUTE hanya kepada `authenticated` sesuai kebutuhan.
4. Fungsi privileged wajib menggunakan `SET search_path = ''`, nama objek fully qualified, validasi `auth.uid()`, role aktif, dan argumen.
5. View yang digunakan melalui role client wajib memakai `security_invoker=true`; view finansial tetap berada di schema private atau hanya disajikan lewat RPC Admin.
6. Semua tabel exposed wajib RLS; kebijakan Gudang hanya untuk data operasional yang memang diperlukan.
7. Jangan gunakan `user_metadata` sebagai sumber otorisasi. Role berasal dari tabel profil/otorisasi yang hanya dapat dikelola Admin atau fungsi tepercaya.

Referensi:
- https://supabase.com/changelog/45329-breaking-change-tables-not-exposed-to-data-and-graphql-api-automatically
- https://supabase.com/docs/guides/database/views

## 7. Risiko dan langkah mitigasi

| Risiko | Mitigasi |
|---|---|
| Baseline migration hilang dari repo | Jangan reset/push; pulihkan atau arsipkan baseline dari dump/catalog dan cocokkan dengan migration history |
| Database produksi tercampur legacy | Backup terverifikasi; bangun V2 pada project development terpisah |
| Fungsi SECURITY DEFINER lama terlalu luas | Audit EXECUTE grants dan definisi; jangan reuse; buat RPC V2 minimal |
| View finansial di public | V2 pisahkan data finansial dan sediakan RPC Admin |
| Akun/profil existing | Ekspor metadata non-rahasia; mapping/konfirmasi sebelum cutover |
| Migration lokal tidak reproducible | Lengkapi Supabase CLI config dan migration chain di branch V2; uji reset pada database lokal kosong |

## 8. Rekomendasi jalur implementasi

**Pilihan yang direkomendasikan:** gunakan Supabase project development terpisah untuk membangun dan menguji V2. Project lama tetap sebagai sumber referensi/backup sampai V2 siap. Setelah tes lengkap, lakukan cutover ke project yang diputuskan bersama.

Jangan membuat schema V2 di project produksi yang sama hanya untuk menghindari masalah baseline; itu akan mencampur dua model data dan membuat cutover/rollback lebih rumit.

Tahap berikutnya:
1. Pastikan akses/kuota untuk membuat project Supabase development baru.
2. Siapkan struktur repository Supabase CLI yang reproducible pada branch redesign.
3. Buat migration initial V2 menggunakan perintah Supabase CLI, bukan nama timestamp buatan.
4. Uji `db reset` pada database lokal kosong.
5. Deploy ke project development baru saja setelah review SQL dan security advisor.

**Tidak ada DDL atau perubahan data yang dijalankan selama audit ini.**
