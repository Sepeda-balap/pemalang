# Warehouse & Omzet V2 — Implementation Status
Tanggal audit: 2026-12-28
Branch: `redesign/warehouse-omzet-v2`
Supabase project: `pemalang-v2` (`apxewtuwkpclsbqkyies`)
Vercel target: Preview only

## Ringkasan

Penyelesaian modul diarahkan ke satu alur bisnis terpadu, bukan pengujian modul terpisah. Perubahan berikut sudah masuk ke branch Preview dan migrasi database V2 sudah diterapkan. Production tidak diubah.

## Perubahan implementasi

- Penjualan dipindahkan ke halaman Admin. Form penjualan tidak lagi tersedia pada akun Gudang.
- RPC penjualan mewajibkan role Admin, mendukung diskon nominal per baris, dan memvalidasi bahwa lokasi stok sales cocok dengan sales yang dipilih.
- Reversal penjualan Admin tersedia dengan alasan wajib. Reversal mengembalikan stok ke lokasi sumber, memulihkan nilai HPP ke moving-average cost pool, mengubah status transaksi menjadi `cancelled`, dan mempertahankan jejak audit.
- Retur stok mengizinkan SKU yang sama pada beberapa baris dengan kondisi berbeda (baik/rusak/reject/kedaluwarsa).
- Transfer mendukung Gudang Pusat ke kendaraan/sales, serta antar-kendaraan.
- Penyesuaian stok fisik Admin tersedia. Penambahan/pengurangan memvalidasi saldo lokasi dan merekonsiliasi nilai sellable/non-sellable inventory cost. Alasan wajib dan dicatat pada audit log.
- Master data dapat dibuat dan diperbarui: kategori, satuan, produk, pemasok, kendaraan, driver, sales. Penghapusan fisik tidak disediakan.
- Konversi satuan produk dapat dikelola dari Admin.
- Pengelolaan akun Gudang tersedia: buat akun, ubah email/nama/kata sandi, aktifkan/nonaktifkan.
- Admin dapat melihat jejak aktivitas.
- Halaman Gudang menampilkan saldo per lokasi aktif.
- Ekspor stok mempertahankan nilai negatif sebagai angka, memakai waktu WIB, dan menerjemahkan `opening_balance` menjadi “Stok awal”.

## Migrasi Supabase tambahan yang diterapkan

1. `20261228120000_v2_admin_sales_discounts.sql`
2. `20261228130000_v2_admin_audit_log.sql`
3. `20261228140000_v2_multi_condition_returns.sql`
4. `20261228150000_v2_admin_sale_reversal.sql`
5. `20261228151000_v2_audit_reason_display.sql`
6. `20261228152000_v2_fix_sale_reversal_cost_type.sql`
7. `20261228160000_v2_admin_stock_adjustment.sql`
8. `20261228161000_v2_validate_adjustment_cost.sql`
9. `20261228162000_v2_match_salesperson_location.sql`
10. `20261228170000_v2_fk_supporting_indexes.sql`
11. `20261228180000_v2_admin_event_audit.sql`
12. `20261228181000_v2_validate_admin_audit_event.sql`

Jumlah migrasi yang tercatat pada database: 21.

## Hasil pengujian yang sudah dilakukan

### Pengujian aplikasi Preview yang dilakukan sebelumnya
- Stok awal baik dan rusak, penerimaan barang, transfer, penjualan, laporan stok, laporan penjualan, dan ekspor Excel telah dicoba melalui aplikasi.
- Hasil laporan penjualan yang dikirim pengguna: penjualan kotor Rp160.000, diskon Rp0, omzet bersih Rp160.000, HPP Rp103.333,33, laba kotor Rp56.666,67.
- Ekspor stok memuat saldo baik 110 PCS-UJI dan rusak 5 PCS-UJI serta 8 baris mutasi.
- Ekspor penjualan memuat 10 PCS-UJI dan angka finansial yang konsisten.

### Uji integrasi database (seluruh transaksi uji dibungkus transaksi dan di-ROLLBACK)
- Diskon: transaksi uji dengan diskon Rp1.000 menghasilkan omzet bersih setelah diskon dan laba kotor sesuai rumus; transaksi uji tidak disimpan.
- Retur kondisi campuran: SKU yang sama dikembalikan sebagai 1 baik dan 1 rusak dalam satu retur; saldo kondisi terpisah dan tidak negatif.
- Reversal penjualan: laporan mengecualikan transaksi yang dibalik, stok kembali ke lokasi sumber, dan nilai HPP dipulihkan.
- Penyesuaian stok: tambah/kurangi stok baik dan rusak mengembalikan saldo serta nilai biaya ke posisi awal.
- Penyesuaian keluar yang melebihi saldo lokasi ditolak.
- Transfer Gudang Pusat → Kendaraan 1 → Kendaraan 2 berhasil, tanpa saldo negatif.
- Fungsi audit Admin dapat membaca feed; reversal memunculkan alasan koreksi di audit log.
- Simulasi role Gudang dalam transaksi rollback ditolak saat mencoba posting penjualan, reversal, penyesuaian stok, membaca/menulis audit Admin; hak SELECT langsung ke harga jual, saldo HPP, dan tabel sales privat tidak tersedia.
- Simulasi role Gudang juga ditolak saat mencoba mencatat transfer bertanggal 2026-12-27; fungsi mengembalikan pesan bahwa pengguna Gudang hanya boleh mengubah tanggal WIB saat ini.

### Integritas data setelah seluruh uji rollback
- Gudang Pusat: 110 PCS-UJI baik, 5 PCS-UJI rusak.
- Lokasi Sales Uji Teh: 0.
- Nilai persediaan sellable: Rp1.136.666,67; kuantitas 110; biaya rata-rata Rp10.333,333333.
- Persediaan non-sellable: kuantitas 5; nilai Rp50.000.
- Riwayat mutasi tetap 8 baris.
- Tidak ada transaksi/akun/kendaraan sementara dari uji rollback yang tertinggal.
- Data uji asli pengguna tidak dihapus.

## Build dan deployment

- Vercel Preview deployment `dpl_73FSJ6zN7ZpzLS4sVVnhA9YbMCZr` untuk commit `05b1ae395669913a2411027e993d514584001b81`: READY.
- Next.js production build, lint/type validation, dan static page generation berhasil.
- Tidak ditemukan runtime error/fatal pada log Preview dalam jendela pemeriksaan 30 menit.
- Branch alias Preview: https://pemalang-distributor-git-redesign-wareho-b31bce-bagren2024-9913.vercel.app

## Belum dinyatakan selesai — perlu validasi berikut

1. Login Admin pada Preview dan uji tampilan/form baru: penjualan, diskon, reversal, penyesuaian stok, pemeliharaan master data, akun Gudang, dan audit log.
2. Buat/aktifkan akun Gudang melalui UI, lalu uji pembatasan role dengan akun Gudang sungguhan (terutama tidak dapat melihat harga/HPP, posting penjualan, reversal, atau penyesuaian stok).
3. Uji layout aktual pada ponsel untuk halaman Admin dan Gudang.
4. Uji batas tanggal WIB untuk akun Gudang, serta skenario concurrency dan penolakan stok negatif melalui UI.
5. Reversal saat ini tersedia untuk penjualan; reversal penerimaan, transfer, dan stok awal belum menjadi modul tersendiri.
6. Nonaktifkan master data belum disediakan pada UI pemeliharaan; perubahan identitas tersedia tanpa penghapusan fisik.
7. Supabase Auth leaked-password protection masih disabled dan perlu diaktifkan di pengaturan Auth.
8. Supabase Advisor kini tidak lagi melaporkan foreign key tanpa index setelah 33 index pendukung ditambahkan. Ada 53 advisory unused-index pada database Preview yang masih bertrafik rendah; index tidak dihapus selama trial.
9. Audit log juga menerima event perubahan master data dan pengelolaan akun melalui fungsi Admin-only dengan daftar action yang dibatasi. RPC audit diuji dengan transaksi rollback.

## Aturan data dan lingkungan

- Tetap bekerja pada branch `redesign/warehouse-omzet-v2` dan Supabase V2.
- Production tidak disentuh.
- Data contoh yang dipakai untuk trial tetap dipertahankan.
- Jangan menghapus/reset data sampai pengguna menyatakan trial selesai dan menyetujui ruang lingkup reset secara eksplisit.
- Payroll tidak termasuk V2; tetap dikelola manual di Excel.

## Perubahan UI transaksi-first (28 Desember 2026)

Perubahan berikut sudah dikomit langsung ke branch GitHub V2:

- Halaman Admin dan Gudang kini menempatkan daftar transaksi terbaru di bagian awal halaman.
- Daftar Admin merangkum penerimaan, transfer, retur, stok awal, dan penjualan; daftar Gudang hanya menampilkan penerimaan, transfer, dan retur tanpa data penjualan maupun nilai finansial.
- Tombol “+ Tambah Transaksi” tetap di bagian bawah layar membuka pilihan alur barang masuk dan barang keluar.
- Header Admin memiliki dropdown Master Data dengan tautan ke tambah master data, pemeliharaan master data, dan akun Gudang.
- Form Gudang menampilkan kategori barang dari master data. Satuan dasar dan satuan kemasan yang sudah dikonfigurasi untuk produk dapat dipilih; pilihan produk mengisi satuan dasar secara otomatis. Payload transaksi mengirim unit yang dipilih agar konversi yang sudah tersimpan di master data digunakan oleh RPC.
- Perubahan ini tidak memerlukan migrasi database dan tidak mengubah data trial.

### Status validasi UI transaksi-first

- [x] Perubahan sumber dikomit pada branch Preview.
- [x] CI/build untuk commit UI `3a0543d4239e2958cdc83d01121cce0d53a747bc` selesai dan lulus: dependency audit, lint, typecheck, Next.js production build, dan Vercel Preview READY.
- [ ] Periksa tampilan Admin dan Gudang pada Preview.
- [ ] Uji pemilihan kategori/satuan dasar dan kemasan pada akun Gudang.
- [ ] Uji bilah aksi pada viewport ponsel.

Perubahan belum dinyatakan siap operasional sebelum seluruh validasi UI di atas selesai. Production tetap tidak disentuh dan data trial tidak dibersihkan.
