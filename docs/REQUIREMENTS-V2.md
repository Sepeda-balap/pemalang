# Kebutuhan Aplikasi Gudang dan Omzet — V2

Status: rancangan acuan untuk penyesuaian aplikasi  
Repository: `Sepeda-balap/pemalang`  
Tanggal revisi: 2026-12-27

## 1. Tujuan dan ruang lingkup

Aplikasi digunakan untuk mengelola persediaan satu gudang pusat, stok yang dibawa kendaraan atau dipegang sales, pencatatan penjualan harian, omzet, HPP, dan laporan operasional.

Aplikasi **tidak** mengelola:
- Penggajian, tunjangan, kasbon, dan insentif karyawan.
- Fee/komisi sales berdasarkan omzet.
- Perhitungan atau alokasi biaya angkut pembelian.
- Toko konsinyasi, piutang toko, setoran toko, atau pembukuan keuangan umum.

Biaya angkut dan fee sales dikelola terpisah bersama proses penggajian/administrasi di luar aplikasi untuk sementara.

## 2. Platform dan prinsip teknis

- Frontend: Next.js + TypeScript.
- Database dan autentikasi: Supabase PostgreSQL + Supabase Auth.
- Hosting target: Cloudflare Pages, setelah kompatibilitas Next.js dan kebutuhan runtime diverifikasi.
- Arsitektur: modular monolith; satu aplikasi dengan domain yang terpisah.
- Otorisasi wajib ditegakkan di database/server melalui RLS dan fungsi transaksi, bukan hanya menyembunyikan menu.
- Target operasional awal: sekitar 500 transaksi per minggu.
- Tidak ada batas maksimum stok buatan per barang. Sistem tetap menolak pengeluaran melebihi saldo tersedia.
- Semua tanggal operasional mengikuti zona waktu Asia/Jakarta (WIB).

## 3. Peran pengguna

### Admin
- Mengelola akun dan master data.
- Melihat semua stok dan seluruh lokasi tanggung jawab.
- Mencatat penjualan setiap hari atas nama sales.
- Menetapkan harga beli dan harga jual.
- Melihat omzet, diskon, HPP, nilai persediaan, dan laba kotor.
- Mengekspor data dan laporan ke Excel.
- Mengoreksi transaksi historis dengan alasan dan audit trail.

### User Gudang / Operator Gudang
- Mencatat barang masuk, barang keluar, retur, dan transfer sesuai hak akses.
- Memilih barang, kendaraan, driver, dan sales dari master data.
- Melihat kuantitas dan lokasi stok.
- Tidak boleh melihat harga beli, harga jual, diskon, HPP, omzet, margin, laba, fee, atau gaji.
- Tidak dapat menghapus permanen transaksi yang sudah diposting.
- Hanya dapat mengubah transaksi pada tanggal kalender yang sama (WIB). Setelah berganti hari, perubahan hanya dapat dilakukan Admin dengan audit trail.

Sales dan driver tidak mempunyai akun login.

## 4. Master data

Admin mengelola:
- Produk/barang.
- Satuan dasar produk (contoh: pcs).
- Satuan kemasan dan konversinya (contoh: 1 kardus = 24 pcs).
- Harga jual default per satuan/kemasan.
- Kendaraan, termasuk nama kendaraan dan nomor polisi.
- Driver.
- Sales.

User Gudang memilih data dari daftar master. Penambahan atau perubahan master dilakukan Admin.

## 5. Model lokasi dan tanggung jawab stok

Stok memiliki lokasi/tanggung jawab yang berbeda:
1. Gudang pusat.
2. Kendaraan tertentu.
3. Sales tertentu (pengambilan langsung dari gudang).

Stok yang dibawa kendaraan melekat pada kendaraan, bukan pada driver. Pergantian driver tidak memindahkan stok. Jika barang secara fisik dipindahkan ke kendaraan lain, wajib dibuat transaksi transfer kendaraan.

Stok yang diambil langsung oleh sales menjadi stok dalam tanggung jawab sales sampai dijual atau dikembalikan.

Pengeluaran gudang ke kendaraan atau sales **bukan penjualan** dan tidak menambah omzet. Transaksi tersebut hanya memindahkan lokasi/tanggung jawab stok.

## 6. Alur persediaan

### Barang masuk
1. User Gudang mencatat produk dan kuantitas yang diterima.
2. Admin menetapkan harga beli dan harga jual pada item penerimaan.
3. Setelah diposting, stok gudang bertambah.
4. Harga pembelian dan riwayat biaya disimpan untuk perhitungan HPP.

Biaya angkut tidak dimasukkan ke perhitungan HPP aplikasi pada versi ini karena dihitung terpisah.

### Barang keluar
Tujuan barang keluar harus dipilih:
- Kendaraan: pilih kendaraan, driver yang sedang bertugas, produk, dan jumlah.
- Pengambilan langsung sales: pilih sales, produk, dan jumlah.

### Transfer kendaraan
- Transfer dari kendaraan asal ke kendaraan tujuan harus eksplisit.
- Saldo kendaraan asal berkurang dan kendaraan tujuan bertambah.
- Total stok usaha tidak berubah.
- Transfer dan konfirmasi penerimaan dicatat untuk mencegah selisih tanggung jawab.

### Pergantian driver
- Stok tetap berada pada kendaraan.
- Riwayat perubahan driver mencatat kendaraan, driver sebelumnya, driver baru, pelaku perubahan, waktu, dan alasan jika diberikan.

### Retur
- User Gudang mencatat sumber retur (kendaraan atau sales), produk, kuantitas, dan kondisi.
- Barang baik kembali ke stok gudang tersedia.
- Barang rusak/kedaluwarsa masuk saldo stok rusak/reject terpisah dan tidak dapat dijual.
- Retur tidak menghasilkan omzet.
- Setiap perubahan kondisi atau koreksi harus tercatat.

## 7. Penjualan dan omzet

- Penjualan dicatat oleh Admin setiap hari.
- Setiap penjualan wajib diatribusikan kepada sales.
- Sumber stok penjualan dipilih: kendaraan atau stok yang dipegang sales.
- Penjualan mengurangi saldo pada sumber tanggung jawab yang dipilih; jangan mengurangi stok gudang dua kali.
- Satu produk dapat dijual dalam satuan pcs atau kardus pada hari yang sama.
- Konversi satuan disimpan sebagai snapshot pada detail transaksi.
- Harga jual default dapat disesuaikan Admin pada transaksi.
- Diskon menggunakan nominal rupiah manual per baris transaksi, bukan persentase.
- Omzet kotor = kuantitas × harga satuan.
- Omzet bersih = omzet kotor − diskon nominal.
- Laporan omzet tersedia per hari, minggu, bulan, tahun, dan per sales.
- Aplikasi hanya mencatat omzet per sales. Fee/komisi sales tidak dihitung di aplikasi.

## 8. HPP dan nilai persediaan

- Metode biaya: rata-rata tertimbang.
- Dasar biaya pembelian untuk versi ini adalah harga beli barang; biaya angkut dikelola di luar aplikasi.
- Transfer antar lokasi tidak mengubah total nilai persediaan usaha.
- Saat penjualan diposting, sistem mengurangi stok sumber dan mencatat HPP sesuai metode rata-rata tertimbang.
- Barang rusak/reject dicatat terpisah dan tidak dianggap stok layak jual.
- Metode yang dipakai adalah **moving weighted average / rata-rata tertimbang bergerak**. Setiap penerimaan stok layak jual memperbarui rata-rata biaya; penjualan menggunakan rata-rata yang berlaku saat diposting. Transfer antar lokasi tidak mengubah rata-rata.

## 9. Audit, koreksi, dan penguncian

- Semua transaksi stok dan penjualan memiliki waktu, pelaku, dan status.
- Perubahan master kendaraan/driver dan assignment dicatat.
- User Gudang hanya dapat mengubah transaksi pada tanggal transaksi yang sama menurut WIB.
- Setelah pergantian tanggal, transaksi terkunci bagi User Gudang.
- Admin dapat mengoreksi transaksi lama dengan alasan wajib.
- Transaksi posted tidak dihapus permanen; gunakan pembatalan/reversal atau koreksi yang dapat diaudit.
- Audit log menyimpan nilai sebelum/sesudah, aktor, waktu, tindakan, dan alasan jika ada.

## 10. Dashboard dan laporan

### Dashboard Admin
- Omzet hari ini dan bulan berjalan.
- Omzet kotor, diskon, dan omzet bersih.
- Stok gudang, stok per kendaraan, dan stok per sales.
- Nilai persediaan dan HPP.
- Barang rusak/reject.
- Omzet per sales.
- Grafik harian, mingguan, bulanan, dan tahunan.
- Peringatan selisih atau transaksi yang belum direkonsiliasi.

### Dashboard User Gudang
- Ringkasan stok kuantitas per lokasi.
- Barang masuk/keluar hari ini.
- Muatan per kendaraan.
- Stok yang dipegang sales.
- Retur dan barang rusak.
- Riwayat transaksi operasional.

Dashboard User Gudang tidak boleh memuat informasi harga atau keuangan, termasuk melalui endpoint/API.

## 11. Ekspor dan backup

Admin dapat mengekspor:
- Backup lengkap master data dan transaksi.
- Stok gudang, stok kendaraan, dan stok sales.
- Barang masuk, keluar, transfer, dan retur.
- Penjualan dan omzet per sales/periode.

File menggunakan format .xlsx, memuat waktu pembuatan, dan tidak menghapus data sumber. Prosedur backup database dan uji pemulihan tetap diperlukan; ekspor Excel bukan satu-satunya backup.

## 12. Modul aplikasi V2

Modul yang aktif:
1. Identity & Access.
2. Master Data.
3. Inventory & Stock Locations.
4. Goods Receipt.
5. Goods Issue & Assignment.
6. Vehicle Transfer.
7. Returns & Damaged Stock.
8. Sales & Revenue.
9. Weighted Average Cost.
10. Reports & Excel Export.
11. Audit & Reconciliation.

Modul Payroll, Finance/Accounting umum, Consignment Stores, Store Receivables/Settlements, Sales Commission, dan Freight Allocation berada di luar ruang lingkup V2. Kode lama tidak dihapus secara membabi buta; modul dinonaktifkan/dipisahkan setelah dependensi dan data diperiksa.

## 13. Kriteria penerimaan utama

- Transfer ke kendaraan/sales tidak menambah omzet.
- Pergantian driver tidak memindahkan saldo kendaraan.
- Transfer antar kendaraan mengubah saldo masing-masing kendaraan dengan total stok tetap.
- Penjualan mengurangi sumber stok yang benar tepat satu kali.
- Penjualan pcs dan kardus menggunakan konversi yang benar.
- Diskon nominal mengurangi omzet bersih secara benar.
- User Gudang tidak dapat membaca data harga/keuangan melalui UI maupun API.
- User Gudang tidak dapat mengubah transaksi setelah tanggal WIB berganti.
- Admin dapat melakukan koreksi historis dengan audit trail.
- Ekspor Excel sesuai filter dan tidak mengubah data sumber.
- Pengujian transaksi bersamaan mencegah saldo stok negatif.
