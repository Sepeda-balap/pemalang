# Rencana Penyesuaian Database dan Aplikasi — V2

Branch kerja: `redesign/warehouse-omzet-v2`  
Acuan kebutuhan: `docs/REQUIREMENTS-V2.md`

## 1. Kondisi awal terverifikasi

Repository saat audit:
- Next.js 15.5.31, React 19, TypeScript.
- Modul inventory masih menganggap tujuan distribusi sebagai toko konsinyasi.
- Halaman admin masih menampilkan Finance dan Payroll.
- Halaman gudang masih memakai label kirim ke toko dan retur toko.
- Komponen inventory saat ini menggabungkan beberapa operasi dalam satu `OperationsModule.tsx`.

Supabase project `pemalang`:
- Project aktif, PostgreSQL 17.
- Migration history berisi 16 versi, mulai `20261223134512`.
- File migration baseline `20261223134512_initial_distributor_schema.sql` tidak ada pada repository, walaupun tercatat sudah diterapkan di database.
- Satu profil admin, satu lokasi gudang pusat, lima satuan, dan 14 akun keuangan awal.
- Belum ada produk, pemasok, karyawan, kendaraan, sales, maupun transaksi operasional.
- `locations.location_type` saat ini hanya mengizinkan `central_warehouse` dan `consignment_store`.
- Belum ada tabel kendaraan, driver, atau sales khusus.
- Ledger `inventory_movements` dan snapshot biaya pergerakan sudah tersedia dan dapat menjadi fondasi.

## 2. Prinsip perubahan

1. Semua perubahan database dibuat sebagai migration baru yang berurutan; migration lama tidak diedit.
2. Jangan menghapus tabel lama selama belum dipastikan tidak dipakai oleh fungsi, view, policy, foreign key, atau data.
3. Fitur lama yang di luar ruang lingkup disembunyikan dari navigasi dan tidak lagi dikembangkan; tabel legacy dipertahankan sementara.
4. Transaksi stok tetap memakai ledger sebagai sumber kebenaran. Saldo tidak boleh diubah langsung dari UI.
5. Semua operasi multi-baris dan pemeriksaan saldo dilakukan atomik di PostgreSQL.
6. Harga/HPP/omzet tetap berada di jalur akses admin. User Gudang hanya memperoleh kuantitas dan lokasi.
7. Perubahan schema diuji pada lingkungan pengembangan sebelum diterapkan ke project operasional.

## 3. Rancangan model data target

### Master operasional
- `vehicles`: kode, nama kendaraan, nomor polisi, status aktif.
- `drivers`: nama, kontak opsional, status aktif.
- `salespeople`: nama, kontak opsional, status aktif.
- `vehicle_driver_assignments`: riwayat driver per kendaraan, waktu mulai/akhir, pelaku perubahan, alasan.

### Lokasi stok
Perluas konsep `locations` menjadi:
- `central_warehouse`
- `vehicle`
- `salesperson`

Setiap lokasi kendaraan terhubung ke satu kendaraan; setiap lokasi sales terhubung ke satu sales. Saldo tetap dihitung dari `inventory_movements`.

### Operasional stok
- Penerimaan barang dapat menggunakan struktur `goods_receipts` dan `goods_receipt_lines` yang sudah ada.
- Transfer memakai header dan baris transfer yang sama, tetapi validasi tujuan diubah untuk gudang ke kendaraan, gudang ke sales, dan kendaraan ke kendaraan.
- Retur dibuat generik dari lokasi kendaraan/sales ke gudang, dengan kondisi good/reject/damaged.
- Semua perubahan stok menghasilkan ledger movement; tidak ada pengurangan stok tersembunyi.

### Penjualan
- `sales`: nomor transaksi, tanggal, salesperson, status, pencatat, waktu posting.
- `sale_items`: produk, sumber lokasi stok, jumlah, unit, faktor konversi snapshot, kuantitas satuan dasar, harga jual snapshot, nilai kotor, diskon nominal, nilai bersih.
- Sumber lokasi dicatat per baris agar satu transaksi dapat mengambil stok dari lokasi tanggung jawab yang benar.
- Penjualan mengurangi lokasi sumber tepat satu kali.
- Omzet diatribusikan ke salesperson; tidak ada tabel fee/komisi.

### Biaya persediaan
- Harga beli barang disimpan sebagai biaya perolehan barang.
- Biaya angkut tidak dialokasikan atau dimasukkan ke HPP di aplikasi V2.
- Metode rata-rata tertimbang dipakai; pemilihan moving-average atau periodic-average ditetapkan sebelum fungsi posting penjualan final dibuat.

### Audit dan penguncian
- Tambahkan audit log untuk perubahan assignment, transaksi, koreksi, dan pembatalan.
- Aturan tanggal WIB harus ditegakkan di fungsi database/RLS.
- User Gudang tidak dapat mengedit transaksi setelah tanggal transaksi berganti; Admin melakukan koreksi historis dengan alasan.

## 4. Modul UI target

Admin:
- Dashboard
- Master Barang
- Master Kendaraan
- Master Driver
- Master Sales
- Stok Gudang
- Stok Kendaraan
- Stok Sales
- Barang Masuk
- Barang Keluar / Muat Kendaraan / Ambil Sales
- Transfer Kendaraan
- Retur
- Penjualan
- Laporan Omzet
- HPP dan Nilai Persediaan
- Ekspor Excel
- Pengguna
- Audit Log

User Gudang:
- Dashboard Stok
- Barang Masuk
- Barang Keluar
- Transfer Kendaraan
- Retur
- Stok per Lokasi
- Riwayat Transaksi

Tidak ada menu Payroll, Keuangan Umum, Toko Konsinyasi, Piutang/Setoran Toko, Fee Sales, atau Alokasi Biaya Angkut pada V2.

## 5. Tahap implementasi

1. Dokumentasi kebutuhan V2 dan rencana migrasi.
2. Audit baseline migration, schema, RPC, view, trigger, policy, dan dependensi legacy.
3. Desain migration V2 untuk kendaraan, driver, sales, lokasi tanggung jawab, assignment, penjualan, audit, dan pembatasan edit WIB.
4. Uji migration serta RPC pada database pengembangan.
5. Pisahkan UI menjadi modul inventory, fleet, sales, reporting, identity.
6. Ganti navigasi Admin/Gudang dan implementasikan alur transaksi baru.
7. Tambahkan ekspor XLSX dan laporan.
8. Jalankan test perhitungan stok, omzet, HPP, RLS, penguncian tanggal, concurrency, dan backup/restore.
9. Setelah lolos, baru rencanakan rilis ke hosting produksi.

## 6. Risiko dan hal yang tidak boleh dilakukan

- Jangan drop schema finance/payroll atau tabel konsinyasi pada tahap awal.
- Jangan mengubah migration yang sudah diterapkan.
- Jangan menganggap status website Vercel sebagai bukti seluruh fitur telah siap operasional.
- Jangan mengubah production database sebelum migration V2 diuji dan baseline migration dapat direkonstruksi.
- Jangan mengaktifkan Cloudflare Pages sebelum kompatibilitas Next.js runtime, server routes, dan Supabase SSR diverifikasi.


## 7. Keputusan desain ERD yang telah dikonfirmasi

Dokumen ERD lengkap berada di `docs/ERD-DATABASE-V2.md` dan menjadi acuan struktur database V2.

Keputusan yang sudah ditetapkan:
- Database V2 dirancang sebagai model domain baru, bukan memaksakan tabel operasional lama.
- HPP menggunakan **moving weighted average** pada tingkat produk.
- Harga beli, harga jual, omzet, diskon, HPP, dan nilai persediaan dipisahkan ke schema `private`; data kuantitas operasional Gudang berada di `public`.
- Ledger kuantitas `inventory_movements` menjadi sumber kebenaran stok.
- Lokasi stok meliputi gudang pusat, kendaraan, sales, dan transit.
- Transfer melewati lokasi transit agar barang dalam perjalanan tetap tercatat sebagai persediaan milik usaha.
- Penjualan dan detail harga/HPP hanya dapat diakses Admin.
- Ongkos angkut, gaji/payroll, fee sales, konsinyasi, dan keuangan umum tidak dimodelkan.

## 8. Penyesuaian strategi terhadap database lama

Karena aplikasi lama tidak lagi menjadi target operasional, desain V2 tidak perlu mempertahankan bentuk tabel lama untuk kompatibilitas. Namun, pemisahan desain dari legacy **bukan izin untuk langsung menghapus tabel produksi**.

Langkah aman:
1. Simpan backup database lama dan verifikasi pemulihannya.
2. Audit data, fungsi, trigger, view, policy, FK, dan dependency legacy.
3. Bangun serta uji schema V2 dari database development kosong berdasarkan ERD.
4. Tentukan cutover: migrasi project Supabase yang ada secara terkontrol atau gunakan project/database baru.
5. Setelah data yang perlu dipertahankan dipastikan dan user menyetujui cutover, arsipkan/nonaktifkan modul lama dan lakukan penghapusan legacy secara terencana.

Tidak ada perubahan database produksi pada tahap dokumentasi ini.


## 9. Audit legacy dan keputusan environment

Audit read-only tanggal 27 Desember 2026 dicatat di `docs/LEGACY-DATABASE-AUDIT-V2.md`.

Temuan utama:
- Supabase mencatat 16 migration, tetapi baseline migration pertama tidak ditemukan di branch repository.
- Database lama masih memiliki fungsi yang mengunci transfer pada konsinyasi serta fungsi payroll/keuangan.
- Satu trigger Auth membuat profil baru; helper role dan RPC lama menggunakan SECURITY DEFINER.
- Tabel lama belum memiliki master kendaraan/salespeople dan lokasi masih dibatasi pada gudang/konsinyasi.
- Karena baseline repo tidak lengkap, jangan jalankan `supabase db reset` atau `db push` pada project lama.

Keputusan implementasi:
- V2 dibangun pada project Supabase development terpisah dan database lokal kosong.
- Project lama dipertahankan sementara sebagai sumber referensi dan backup; bukan target deployment V2.
- Lengkapi Supabase CLI project config dan migration chain V2 di branch redesign.
- Migration initial dibuat melalui `supabase migration new` setelah setup CLI tervalidasi; jangan membuat timestamp migration secara manual.
- Jalankan reset hanya terhadap database lokal disposable, lalu deploy hanya ke project development setelah review dan persetujuan.
- Cutover produksi dilakukan setelah seluruh pengujian dan backup/restore berhasil.

## 10. Aturan keamanan migration V2

- Public tables: RLS wajib dan grant Data API eksplisit sesuai role; jangan mengandalkan default exposure.
- Private schema: tidak diekspos ke Data API dan tidak diberi akses langsung kepada Gudang.
- Privileged RPC: `SECURITY DEFINER` hanya bila benar-benar diperlukan, `SET search_path = ''`, objek fully qualified, validasi `auth.uid()` dan role aktif, revoke EXECUTE dari PUBLIC/anon, grant hanya ke role yang diperlukan.
- View yang diakses client: `security_invoker=true`.
- Jangan gunakan user-editable `user_metadata` sebagai sumber otorisasi.
