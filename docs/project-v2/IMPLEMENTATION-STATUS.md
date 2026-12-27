# Implementation Status — V2

Tanggal pembaruan: 2026-12-27

## Status ringkas
Fondasi database dan pembatasan akses sudah diterapkan serta diuji pada Supabase lokal. RPC penerimaan barang, penetapan harga Admin, dan transfer stok sudah tersedia. UI penerimaan barang, penetapan harga Admin, dan transfer gudang-ke-lokasi sudah terhubung ke RPC. RPC penjualan dan retur telah ditambahkan; UI penjualan/retur terhubung ke Gudang. Dashboard Admin menampilkan omzet bersih, HPP, dan laba kotor bulan berjalan. Master data dan UI stok awal sudah tersedia; laporan stok periodik dan uji alur transaksi sukses masih belum selesai. Laporan penjualan Admin dengan filter rentang tanggal dan ekspor CSV Excel-compatible telah ditambahkan; menunggu migration lokal dan uji data nyata. Aplikasi belum siap dipakai operasional.

| Area | Status | Catatan |
|---|---|---|
| Repository / branch | Tersinkron | redesign/warehouse-omzet-v2 |
| Supabase lokal | Berjalan | PostgreSQL 17 |
| Migration 001–004 | Diterapkan lokal | Fondasi schema, RLS/grants, transaksi penerimaan/transfer, validasi payload |
| RLS dan grants | Lulus pemeriksaan metadata lokal | 25 tabel RLS aktif; authenticated hanya SELECT tabel operasional; tabel private finansial tertutup |
| RPC input validation | Lulus uji negatif lokal | NULL dan array kosong ditolak; authenticated dapat execute, anon tidak |
| Penerimaan barang | UI Gudang + RPC tersedia; uji alur sukses belum dicatat | Gudang hanya mengirim produk/unit/jumlah/kondisi; tidak menerima harga |
| Penetapan harga dan HPP | UI Admin + RPC tersedia; uji alur sukses belum dicatat | Admin menetapkan harga beli/jual; saldo biaya rata-rata tertimbang diperbarui |
| Transfer stok | UI Gudang + RPC tersedia; uji alur sukses belum dicatat | Draft, dispatch ke transit, dan receive di tujuan; tujuan kendaraan/lokasi sales |
| RPC penjualan | Implementasi migration 005; UI Gudang terhubung; CI aplikasi lulus; belum diuji DB lokal | Atribusi salesperson dan driver snapshot, snapshot harga privat, pengurangan stok, COGS HPP rata-rata tertimbang |
| RPC retur stok | Implementasi migration 005; UI Gudang terhubung; CI aplikasi lulus; belum diuji DB lokal | Sisa stok dari kendaraan/lokasi sales kembali ke gudang; kondisi non-baik direklasifikasi ke non-sellable |
| Opening stock | RPC migration 007 + UI Admin | Posting stok awal multi-item, harga beli/jual, kondisi stok, tanggal ledger mengikuti tanggal stok awal WIB, ledger stok dan HPP; belum diuji transaksi pada DB lokal |
| Adjustment / reversal | Belum | Wajib audit; transaksi posted tidak dihapus |
| Master data | UI Admin awal + RPC migration 006 | Tambah kategori, satuan, produk, pemasok, kendaraan, driver, sales; lokasi stok kendaraan/sales dibuat otomatis; penugasan driver per kendaraan |
| UI Admin / Gudang | Tahap awal terhubung | Form penerimaan, penetapan harga, transfer, penjualan per sales, retur stok, master data, dan stok awal; mobile-first; laporan periodik belum ada |
| Dashboard Admin omzet/HPP/laba | UI ringkasan bulan berjalan tersedia melalui RPC Admin; menunggu migration lokal dan transaksi nyata | Angka dihitung dari private.sales dan private.sale_items; tidak memakai data contoh |
| Laporan penjualan Admin | UI + RPC migration 008 | Filter minggu/bulan/tahun atau tanggal khusus; ringkasan omzet kotor, diskon, omzet bersih, HPP, laba kotor; rincian per barang dan ekspor CSV UTF-8 untuk Excel. Belum diuji pada DB lokal |
| Laporan stok & pergerakan | UI + RPC migration 009 | Saldo per produk/lokasi/kondisi dari ledger; ringkasan menghitung baris saldo agar satuan berbeda tidak dijumlahkan; mutasi berdasarkan tanggal WIB; harga/HPP tidak ditampilkan; riwayat dibatasi 500 baris per permintaan |
| GitHub Actions | Diperluas ke branch V2 | lint, typecheck, audit, dan production build; commit UI diuji ulang: audit, lint, typecheck, dan build lulus pada commit 94f0196 |
| Deployment produksi | Belum | Memerlukan persetujuan eksplisit |

## Keamanan dan aturan operasional
- Role berasal dari public.profiles, bukan user_metadata.
- Harga beli/jual, HPP, omzet, dan laba hanya untuk Admin.
- User Gudang hanya mengirim/melihat kuantitas, kondisi, dan lokasi.
- Browser tidak mendapat direct table write; perubahan melalui RPC SECURITY DEFINER.
- Tanggal edit Gudang menggunakan kalender Asia/Jakarta.
- Koreksi posted dilakukan melalui reversal/audit, bukan penghapusan.
- Transfer ke kendaraan bukan penjualan dan tidak menghasilkan omzet.
- Payroll tetap dikelola manual di Excel, di luar aplikasi.
- Supabase remote tidak boleh dimigrasikan sebelum seluruh uji lokal lulus dan pengguna menyetujui.

## Migration dan RPC yang sudah tersedia
- 001: schema inti dan ledger stok/biaya.
- 002: grants, RLS, dan helper akses.
- 003: penerimaan barang, penetapan harga Admin, dan transfer.
- 004: validasi payload JSON untuk penerimaan, penetapan harga, dan transfer.
- 005: RPC penjualan dan retur stok; belum diterapkan ke database lokal.
- 006: RPC master data Admin.
- 007: posting stok awal dan ledger HPP.
- 008: laporan penjualan detail dan agregat khusus Admin; belum diterapkan ke database lokal.
- 009: saldo stok per lokasi dan riwayat mutasi khusus Admin; belum diterapkan ke database lokal.

## Uji lokal yang sudah dilaporkan
- Migration 001–004 tercatat applied pada database lokal.
- Semua uji negatif payload NULL/array kosong untuk receipt dan transfer serta NULL untuk pricing lulus.
- Fungsi RPC receipt, transfer, pricing terdeteksi SECURITY DEFINER.
- authenticated dapat menjalankan tiga RPC publik; anon tidak dapat menjalankan.
- Belum ada bukti uji transaksi sukses end-to-end atau uji stok/HPP sesudah posting.
- Migration penjualan/retur baru ditambahkan ke branch; belum diterapkan ke Supabase lokal.


## Implementasi UI terbaru
- Gudang: ringkasan stok gudang pusat per produk, dipisahkan stok baik dan non-sellable; hanya kuantitas yang terlihat. Perhitungan diambil dari ledger inventory_movements.
- Gudang: form penerimaan barang multi-item (produk, jumlah, kondisi) tanpa input harga.
- Gudang: form transfer stok gudang pusat ke kendaraan atau lokasi sales; transfer dikirim melalui status transit dan dapat dikonfirmasi diterima.
- Admin: daftar penerimaan pending pricing, input harga beli dan harga jual per item, lalu posting melalui RPC.
- Query halaman Gudang hanya memilih master produk/satuan/lokasi dan data transfer operasional; tidak memilih tabel biaya atau harga.
- Layout form dibuat responsif untuk layar kecil.
- CI awal menemukan aturan lint `no-explicit-any`; tipe eksplisit telah diperbaiki. GitHub Actions pada commit `295f505` lulus untuk audit, lint, typecheck, dan production build. GitHub Actions pada commit `3f41996` dan commit terbaru `811fe1b` lulus untuk audit, lint, typecheck, dan production build.

- Gudang: form penjualan multi-item per sales dan sumber lokasi stok. Browser tidak mengirim/membaca harga; RPC mengambil harga aktif dari schema private dan menghitung HPP.
- Gudang: form retur sisa stok kendaraan/lokasi sales ke gudang pusat; kondisi baik dan non-baik dipisahkan, dengan reklasifikasi HPP untuk kondisi non-baik.

- Dashboard Admin memanggil RPC publik yang memeriksa role Admin dan mengembalikan agregat finansial; tabel private tidak diekspos melalui Data API.

- RPC ringkasan finansial Admin hanya dapat dieksekusi authenticated dan memvalidasi role dari public.profiles; hasilnya agregat omzet/HPP/laba dan lima penjualan terbaru.

- Penjualan dari kendaraan mengambil snapshot driver dari penugasan kendaraan yang aktif saat transaksi; penjualan dari lokasi sales tidak memiliki driver kendaraan. Satu nomor penjualan dibatasi pada satu lokasi sumber agar atribusi driver konsisten.

- Migration 005 mencatat driver aktif kendaraan ke snapshot penjualan; penjualan dari lokasi sales tidak memerlukan driver kendaraan.

- Admin Master Data menyediakan form tambah kategori, satuan, produk, pemasok, kendaraan, driver, sales, dan penugasan driver kendaraan.

- Admin: form stok awal multi-item dengan harga beli/jual dan klasifikasi barang baik/non-sellable; memanggil RPC atomik `rpc_admin_post_opening_stock`. Form hanya memakai satuan dasar produk agar faktor konversi tidak ambigu.

- Admin: laporan penjualan berdasarkan rentang tanggal, pilihan cepat minggu/bulan/tahun, rincian per item, omzet kotor, diskon, omzet bersih, HPP, laba kotor, dan ekspor CSV UTF-8 dengan BOM untuk Microsoft Excel. RPC memeriksa role Admin dan tidak membuka tabel finansial private.
- Admin: laporan saldo stok terkini per lokasi dan kondisi serta riwayat mutasi berdasarkan rentang tanggal WIB. Saldo dihitung dari seluruh ledger per produk/lokasi/kondisi. Ringkasan menggunakan jumlah baris saldo, bukan menjumlahkan satuan produk yang berbeda. Lokasi transit ditampilkan terpisah. Tidak ada harga atau HPP di laporan stok; riwayat dibatasi 500 baris terbaru per permintaan.
