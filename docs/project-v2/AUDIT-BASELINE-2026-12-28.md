# Audit Baseline — Warehouse & Omzet V2
Tanggal audit: 2026-12-28
Branch: `redesign/warehouse-omzet-v2`
Commit yang diperiksa: `20a2a4592e229d9e2eb77cfb3072bcace8b82835`
Environment: Vercel Preview + Supabase project `pemalang-v2` (`apxewtuwkpclsbqkyies`)

## Batasan audit
- Hanya branch V2 dan environment Preview yang diperiksa.
- Production tidak disentuh.
- Semua query database pada audit baseline bersifat read-only.
- Data trial dipertahankan; tidak ada penghapusan/reset.
- Payroll tetap di luar ruang lingkup aplikasi dan dikelola manual di Excel.

## Kondisi fondasi
- Supabase project berstatus `ACTIVE_HEALTHY`, PostgreSQL 17.12.
- Sembilan migration V2 tercatat pada `supabase_migrations.schema_migrations`.
- Terdapat 28 tabel pada schema `public` dan `private`; seluruhnya mengaktifkan RLS.
- Delapan tabel finansial/biaya di schema `private` tidak memiliki policy RLS. Ini sesuai model akses tertutup yang saat ini dipakai: schema private tidak memiliki USAGE untuk anon, authenticated tidak memiliki grant SELECT pada tabel private, dan tidak ada grant langsung tabel private kepada anon/authenticated. Pertahankan model ini dan tetap evaluasi defense-in-depth.
- Pemeriksaan grant: tidak ada fungsi RPC publik yang dapat dieksekusi anon; fungsi internal `__impl` tidak dapat dieksekusi authenticated. Fungsi SECURITY DEFINER yang dapat dipanggil authenticated memerlukan pemeriksaan role/aktor di fungsi atau fungsi implementasi yang dipanggil.
- Supabase Security Advisor: 20 temuan generik fungsi SECURITY DEFINER yang callable authenticated; perlu pemeriksaan role guard per fungsi, bukan menghapus grant secara massal karena beberapa RPC memang merupakan API transaksi Gudang/Admin. Satu peringatan Auth: leaked password protection belum aktif.
- Supabase Performance Advisor: 32 foreign key belum memiliki covering index dan 22 indeks belum terpakai. Jangan menghapus indeks yang belum terpakai tanpa analisis; evaluasi FK index berdasarkan pola query dan beban.
- Vercel Preview deployment untuk commit di atas berstatus READY; GitHub combined status menunjukkan Vercel success. Runtime logs tidak dapat diambil untuk rentang 60 menit karena retensi Hobby; ini bukan bukti bahwa tidak ada error runtime.

## Fitur yang sudah ada dan telah terbukti
- Login Admin dan pemuatan Dashboard Admin.
- Master data awal: kategori, satuan, produk, pemasok, kendaraan, driver, sales, dan penugasan driver.
- Stok awal multi-item melalui RPC Admin.
- Penerimaan barang dari Gudang tanpa input harga; penetapan harga beli/jual oleh Admin.
- Transfer gudang ke lokasi sales/kendaraan melalui transit dan konfirmasi penerimaan.
- Penjualan melalui RPC; HPP moving weighted average; stok sumber berkurang.
- Retur stok dari lokasi sales/kendaraan ke gudang dengan kondisi barang.
- Dashboard omzet bersih, HPP, laba kotor.
- Laporan stok dan ekspor CSV/Excel-compatible.
- Laporan penjualan dan ekspor CSV/Excel-compatible.
- Uji data yang sudah diverifikasi: stok awal baik 100 + rusak 5, penerimaan baik 20, transfer 10 ke Sales Uji Teh melalui transit, penjualan 10. Saldo hasil: gudang baik 110, rusak 5; Sales Uji Teh 0; tidak ada saldo negatif. Laporan penjualan: kotor Rp160.000, diskon Rp0, bersih Rp160.000, HPP Rp103.333,33, laba kotor Rp56.666,67. Kedua ekspor laporan sudah diperiksa dari isi yang diberikan pengguna.

## Kekurangan implementasi yang ditemukan
1. **Manajemen akun Gudang** — halaman Admin belum menyediakan provisioning akun, perubahan status aktif/nonaktif, atau pengelolaan akun Gudang. Database saat audit hanya memiliki satu profile Admin.
2. **Master data** — UI saat ini menyediakan pembuatan data, tetapi belum menyediakan edit/nonaktifkan data secara aman. RPC konversi satuan produk tersedia di database, tetapi belum ada UI untuk mengelolanya.
3. **Diskon penjualan** — UI penjualan tidak menerima diskon; implementasi RPC penjualan menetapkan `discount_amount = 0` dan `net_amount = gross_amount`. Akibatnya laporan dapat menampilkan kolom diskon, tetapi aplikasi belum dapat mencatat diskon aktual.
4. **Transfer antar kendaraan** — fungsi database mendukung `vehicle_to_vehicle`, tetapi UI Gudang saat ini hanya membuat transfer dari gudang pusat ke kendaraan/lokasi sales.
5. **Koreksi/reversal** — belum ada alur UI/RPC untuk membalik transaksi posted dengan alasan dan audit trail. Laporan tidak boleh diedit langsung; koreksi harus lewat transaksi reversal yang aman.
6. **Audit log** — tabel `private.audit_logs` sudah berisi jejak aktivitas, tetapi belum ada halaman Admin untuk menelusurinya.
7. **Status dashboard Admin** — kartu modul masih menyatakan “Tahap implementasi berikutnya” walaupun beberapa modul sudah tersedia, sehingga status UI menyesatkan.
8. **Uji perangkat** — kode memiliki layout responsif, tetapi pengujian visual nyata pada ponsel dan uji hak akses dengan dua sesi berbeda belum dituntaskan.
9. **Backup/restore** — prosedur pemulihan database belum diuji pada proyek terpisah.

## Prioritas penyelesaian terpadu
1. Perbaiki status/navigasi modul Dashboard agar mencerminkan fitur aktif.
2. Lengkapi diskon pada form penjualan, validasi RPC, perhitungan omzet bersih, laporan, dan ekspor.
3. Lengkapi transfer antar kendaraan dan tampilan saldo per lokasi.
4. Tambahkan alur koreksi/reversal append-only untuk transaksi yang sudah diposting, termasuk audit dan pengaruh balik ke ledger stok/HPP.
5. Tambahkan halaman audit log Admin.
6. Tambahkan manajemen akun Gudang yang aman dan master data edit/nonaktifkan; tambahkan UI konversi satuan.
7. Jalankan acceptance test terpadu: stok awal → penerimaan → pricing → transfer → penjualan berdiskon → retur baik/rusak → koreksi → laporan → ekspor.
8. Uji role isolation Admin/Gudang, tanggal WIB, saldo negatif, duplikasi/concurrency, dan tampilan mobile/desktop.
9. Jalankan lint, typecheck, build, CI, verifikasi Preview, dan uji backup/restore.
10. Trial hanya dinyatakan selesai setelah seluruh rekonsiliasi dan pengujian lulus. Cleanup data trial memerlukan persetujuan eksplisit terpisah dan daftar data yang harus dipertahankan.

## Catatan penerimaan
- Tidak ada fitur payroll yang ditambahkan ke V2.
- Tidak boleh mengedit laporan hasil posting secara langsung.
- Tidak boleh menghapus transaksi posted; gunakan reversal/koreksi yang tercatat.
- Jangan mengubah Production.
- Jangan menghapus data trial sebelum pengguna menyatakan trial selesai dan menyetujui cakupan reset.
