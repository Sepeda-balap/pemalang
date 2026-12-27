# Project Context — Warehouse & Omzet V2

## Tujuan
Membangun aplikasi operasional distribusi untuk mencatat persediaan gudang, perpindahan stok ke kendaraan, penjualan aktual, retur, omzet, HPP, dan laporan.

Aplikasi ini merupakan milik usaha distribusi Teh Sepeda Balap yang bekerja sama dengan PT Beverly International Pekalongan; aplikasi bukan milik PT tersebut.

## Ruang lingkup V2
- Satu gudang pusat.
- Stok terpantau pada gudang, kendaraan, lokasi sales, dan lokasi transit.
- Master produk, kategori, satuan, kendaraan, driver, sales, dan supplier.
- Stok awal, penerimaan, transfer, retur, penjualan, mutasi, dan penyesuaian terkontrol.
- Dashboard Admin dan Gudang, laporan periode, ekspor Excel, audit.
- Payroll/gaji tetap dikelola manual di Excel, di luar aplikasi.

## Aturan bisnis wajib
- Barang keluar gudang menuju kendaraan adalah transfer, bukan penjualan dan bukan omzet.
- Stok melekat pada kendaraan/lokasi, bukan pada driver. Pergantian driver tidak memindahkan stok.
- Transfer antar kendaraan harus tercatat eksplisit.
- Penjualan dicatat per sales dan sumber lokasi kendaraan; stok dikurangi tepat satu kali.
- Retur barang baik kembali ke stok layak jual; barang rusak/reject/kedaluwarsa masuk stok tidak layak jual.
- HPP menggunakan moving weighted average per produk. Biaya angkut tidak dimasukkan ke HPP.
- Laba kotor = penjualan bersih setelah diskon dikurangi HPP; belum dikurangi biaya angkut/biaya penjualan. Jangan menyebutnya laba bersih.
- Transaksi yang sudah diposting tidak dihapus; koreksi melalui reversal/koreksi dengan alasan dan audit.
- User Gudang hanya boleh mengubah transaksi pada tanggal kalender WIB yang sama. Koreksi historis hanya Admin.
- Tidak ada batas maksimum stok arbitrer; transaksi keluar tidak boleh melebihi saldo tersedia.

## Hak akses
### Admin
Mengelola master data, harga beli/jual, penerimaan, transaksi penjualan, dashboard omzet/HPP/laba kotor, laporan, akun pengguna, koreksi, dan audit.

### Gudang
Mencatat penerimaan kuantitas, pengeluaran, transfer, dan retur. Hanya melihat jenis barang, jumlah, kondisi, dan lokasi.

Gudang tidak boleh memperoleh harga beli/jual, diskon, HPP, omzet, margin, laba, atau data payroll melalui UI, API, view, maupun RPC.

Sales dan driver adalah master data, bukan akun login.

## Arsitektur dan teknologi
- Next.js 15.5.31, React 19, TypeScript.
- Supabase PostgreSQL 17 dan Supabase Auth.
- Modular monolith; domain dipisah menjadi Identity, Catalog, Inventory, Fleet, Returns, Sales, Reporting, Audit.
- PostgreSQL menjadi penegak integritas dan operasi transaksi atomik melalui RPC terotorisasi.
- Zona waktu operasional: Asia/Jakarta; timestamp disimpan UTC.
- Target deployment Cloudflare hanya setelah kompatibilitas diuji.
- Antarmuka mobile-first; halaman Gudang harus nyaman digunakan melalui ponsel.

## Lingkungan yang telah dikonfirmasi (27 Desember 2026)
- Repository: `Sepeda-balap/pemalang`.
- Branch kerja: `redesign/warehouse-omzet-v2`.
- Supabase project V2: `pemalang-v2`, ref `apxewtuwkpclsbqkyies`, region Singapore, PostgreSQL 17.
- Supabase lokal berhasil berjalan melalui Docker.
- Migration awal V2 `20261227124248_initial_warehouse_omzet_v2.sql` berhasil diterapkan lokal.
- Database lokal: 18 tabel public, 7 tabel private; RLS aktif pada 25 tabel.
- Belum ada grant tabel untuk anon/authenticated dan belum ada RPC bisnis; aplikasi belum terintegrasi/siap digunakan.
- Database remote belum dimigrasikan.
