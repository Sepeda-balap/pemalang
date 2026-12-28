# V2 — Penyuntingan transaksi

## Status per 28 Desember 2026

### Sudah tersedia
- **Transfer stok:** editor untuk transfer yang sudah diterima. Perubahan menggunakan pergerakan kompensasi dan audit, bukan menghapus histori.
- **Penerimaan barang menunggu harga:** editor untuk nomor, pemasok, tanggal, barang, satuan, jumlah, kondisi, catatan per barang, dan catatan penerimaan.
  - Hanya status `pending_pricing` yang dapat diedit.
  - Tujuan penerimaan tetap gudang pusat sesuai model data saat ini.
  - Perubahan belum mengubah saldo stok atau HPP karena penerimaan belum diposting.
  - Admin dapat mengubah tanggal ke tanggal lampau (tidak boleh masa depan).
  - Gudang mendapat tombol Edit di riwayat transaksi hanya untuk penerimaan bertanggal hari ini; tanggal dikunci pada form.
  - Form tidak menampilkan harga beli, harga jual, atau nilai keuangan.
  - Gudang hanya dapat mengedit jika tanggal lama dan tanggal baru sama dengan tanggal berjalan WIB.
  - Perubahan menyimpan snapshot sebelum/sesudah pada audit log.

### Belum tersedia
- Penerimaan yang sudah diposting: memerlukan koreksi HPP dan ledger yang aman.
- **Retur barang:** editor untuk retur yang sudah diposting; dapat mengubah nomor, lokasi asal, tanggal, barang, satuan, jumlah, kondisi, dan catatan.
  - Perubahan membalik pergerakan stok lama dengan baris kompensasi, lalu memposting pergerakan pengganti pada identitas retur yang sama.
  - Untuk kondisi rusak/reject/kedaluwarsa, pembalikan dan penerapan ulang cost pool HPP dibuat sebagai ledger kompensasi.
  - Hanya retur yang sudah diposting yang dapat diedit melalui editor ini.
  - Admin dapat mengedit tanggal lampau (tidak boleh masa depan); Gudang hanya transaksi hari ini WIB.
  - Jika stok di Gudang Pusat sudah digunakan sehingga pembalikan akan membuat stok negatif, edit ditolak.
  - Jika ada aktivitas ledger HPP lanjutan untuk SKU terkait setelah retur diposting, edit ditolak agar HPP/laba historis tidak berubah diam-diam.
  - Satu retur hanya dapat diedit sekali melalui alur ini; koreksi berikutnya perlu pemeriksaan ledger Admin.
- Penjualan: perlu koreksi omzet, diskon, HPP, stok, dan histori audit.
- Stok awal dan penyesuaian: perlu mekanisme kompensasi serta rekonsiliasi cost pool.

## Pengujian editor retur

- Retur baik diubah menjadi rusak dalam transaksi `BEGIN ... ROLLBACK`: saldo kondisi, HPP, dan audit diperiksa.
- Retur rusak diubah menjadi baik dalam transaksi rollback: saldo sellable dan non-sellable kembali ke baseline.
- Gudang ditolak ketika mencoba mengedit retur bertanggal lampau.
- Admin dapat mengubah tanggal retur ke tanggal lampau.
- Jika stok tujuan tidak cukup untuk membalik retur, edit ditolak.
- Aktivitas HPP lanjutan untuk SKU terkait memblokir edit retur.
- Hak EXECUTE RPC: authenticated = true; anon = false; PUBLIC = false.
- Seluruh transaksi uji dibatalkan dengan rollback; tidak ada data uji yang dipertahankan.

## Pengujian editor penerimaan

- RPC menggunakan pemeriksaan aktor dan batas tanggal WIB di database.
- Hak EXECUTE: authenticated = true; anon = false; PUBLIC = false.
- Skenario Admin mengubah header, item, kondisi, dan audit diuji dalam transaksi `BEGIN ... ROLLBACK`.
- Skenario Gudang untuk tanggal hari ini dan penolakan tanggal lampau diuji dalam transaksi `BEGIN ... ROLLBACK`.
- Setelah rollback: tidak ada penerimaan atau audit uji yang tertinggal.
- Tidak ada data operasional yang dibersihkan.

## Catatan keamanan

RPC berada di schema `public` karena dipanggil melalui Supabase RPC, menggunakan `SECURITY DEFINER`, `search_path = ''`, dan memanggil `private.require_app_actor` sebelum melakukan perubahan. Advisor Supabase menampilkan peringatan generik untuk fungsi SECURITY DEFINER yang dapat dipanggil authenticated; ini harus ditinjau bersama seluruh RPC V2, bukan dengan menghapus akses yang diperlukan aplikasi.

## Editor penjualan Admin

RPC `rpc_admin_update_sale` mempertahankan ID penjualan dan mengganti detail transaksi melalui ledger kompensasi:

- Header yang dapat diubah: nomor, tanggal, sales, sumber stok, dan catatan.
- Detail yang dapat diubah: barang, satuan, jumlah, diskon nominal, termasuk tambah/hapus baris.
- Harga jual aktif dan HPP rata-rata dibaca ulang di database; nilai omzet kotor, diskon, omzet bersih, HPP, dan laba kotor dihitung ulang dari snapshot hasil posting baru.
- Mutasi stok penjualan lama tidak dihapus. Sistem mencatat mutasi pembalik yang menunjuk mutasi asal, memulihkan saldo HPP, lalu memposting mutasi stok/HPP pengganti.
- Sebelum perubahan, database memvalidasi stok lokasi sumber, saldo HPP, konversi satuan, sales aktif, kecocokan lokasi sales, serta penugasan driver untuk lokasi kendaraan.
- Setiap perubahan mewajibkan alasan dan menyimpan snapshot sebelum/sesudah pada audit `sale.edited`.
- Penjualan hanya dapat diedit sekali melalui alur ini. Jika ada aktivitas ledger HPP setelah penjualan diposting pada salah satu SKU lama maupun SKU pengganti, edit ditolak agar HPP dan laba historis transaksi berikutnya tidak berubah.
- Akses kedua RPC editor dibatasi ke `authenticated`; fungsi memanggil pemeriksaan peran Admin di database. Akun Gudang tidak dapat mengedit penjualan.

### Verifikasi implementasi

- Migration remote diterapkan: `20261228044233_v2_admin_sale_edit`.
- Perbaikan lookup harga untuk menghindari benturan nama variabel/kolom diterapkan: `20261228044331_v2_fix_sale_edit_price_lookup`.
- ACL diverifikasi: `authenticated=true`, `anon=false`, `PUBLIC=false` untuk kedua RPC.
- Uji kandidat penjualan Preview yang tersedia menunjukkan aktivitas HPP lanjutan pada SKU terkait. Karena guard aktif, transaksi tersebut memang tidak aman untuk diedit dan akan ditolak. Data contoh yang sudah ada tidak diubah.
- Uji integrasi positif dijalankan dalam transaksi SQL yang diakhiri `ROLLBACK`: penjualan uji 1 unit diedit menjadi 2 unit dengan diskon Rp1.000. Hasil terverifikasi: penjualan kotor Rp90.000, omzet bersih Rp89.000, diskon Rp1.000, HPP Rp80.000, laba kotor Rp9.000; net mutasi stok -2 unit; net ledger HPP -2 unit/-Rp80.000; audit memiliki before/after/reason; edit kedua ditolak. Seluruh data uji ter-rollback.
\n- Uji negatif dalam transaksi rollback: perubahan jumlah berlebih ditolak karena stok/HPP tidak cukup dan tidak meninggalkan perubahan detail maupun audit; penjualan dengan aktivitas HPP lanjutan ditolak; akun Gudang ditolak saat memanggil RPC daftar maupun edit penjualan.\n- Verifikasi pasca-uji: tidak ada nomor penjualan uji tersisa dan tidak ada audit uji tersisa.\n
- Uji integrasi lanjutan (seluruhnya `BEGIN ... ROLLBACK`): item awal diganti menjadi dua baris lintas SKU, jumlah dan diskon diubah, tanggal transaksi Admin digeser ke hari sebelumnya, dan catatan diperbarui. Nilai transaksi yang diverifikasi: penjualan kotor Rp115.000, diskon Rp1.500, omzet bersih Rp113.500, HPP Rp73.374,74, laba kotor Rp40.125,26. Laporan penjualan dan ringkasan dashboard pada rentang tanggal tersebut menghasilkan angka yang sama.
- Ledger per SKU diverifikasi terpisah: SKU lama mendapat mutasi pembalik dan posting pengganti bersih -1 unit/-Rp40.000; SKU tambahan bersih -2 unit/-Rp33.374,74. Audit menyimpan dua item hasil pengganti.
- Daftar editor kini mengecualikan penjualan yang sudah pernah diedit, sehingga tombol Edit tidak ditawarkan lagi setelah perubahan pertama.
- Uji perubahan sumber stok dan sales: dalam transaksi rollback dibuat sales/lokasi sementara dan saldo stok contoh. Penjualan dipindahkan dari lokasi Sales A ke lokasi Sales B, sales header dan lokasi item berubah sesuai, stok lama kembali, dan stok baru berkurang sesuai jumlah penjualan. Seluruh data sales/lokasi/mutasi sementara ter-rollback.
- Uji validasi tambahan: tanggal masa depan, baris barang duplikat, dan diskon melebihi penjualan kotor semuanya ditolak. Setiap kegagalan mempertahankan detail penjualan asli, saldo stok, dan tanpa menulis audit edit.
- Migration tambahan: `20261228044537_v2_fix_sale_edit_audit_snapshots` memastikan before/after/reason masuk ke kolom audit terpisah; `20261228044751_v2_hide_edited_sales_from_editor` menghilangkan transaksi yang sudah diedit dari daftar editor.
- Guard tambahan `20261228044933_v2_guard_sale_edit_against_later_stock_movements`: edit juga ditolak bila SKU lama atau pengganti memiliki mutasi stok apa pun setelah penjualan diposting, bukan hanya bila ledger HPP berubah. Uji rollback membuktikan transfer/mutasi stok lanjutan memblokir edit secara atomik.
- Daftar editor juga menyaring penjualan yang memiliki aktivitas stok/HPP lanjutan pada SKU terkait, bukan hanya transaksi yang pernah diedit. Penjualan Preview yang tersedia saat ini terdeteksi memiliki aktivitas lanjutan dan tidak ditampilkan sebagai kandidat edit; data contoh tersebut tetap utuh.
- Migration `20261228045026_v2_hide_unsafe_sales_from_editor` menyamakan kelayakan daftar UI dengan guard pada RPC edit agar tombol Edit tidak muncul untuk transaksi yang pasti ditolak.
