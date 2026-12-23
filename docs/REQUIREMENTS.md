# Sistem Manajemen Distributor — Kebutuhan v1

## Status
- Tahap: analisis kebutuhan dan rancangan database.
- Repository ini menjadi sumber utama kode, skema, keputusan teknis, dan catatan pengujian.
- Database produksi Supabase belum dibuat/dijalankan dari ChatGPT; migration SQL harus ditinjau dan dieksekusi pada proyek Supabase yang benar.

## Keputusan bisnis yang telah disepakati
1. Usaha distributor.
2. Satu gudang pusat dan beberapa toko.
3. Toko menggunakan model konsinyasi: stok yang dikirim ke toko tetap milik usaha sampai terjual.
4. Tiga akun aplikasi: satu owner/admin dan dua petugas gudang. Sales dan sopir tidak mempunyai akun.
5. Petugas gudang hanya memakai UI gudang. Mereka mencatat jenis barang dan jumlah, bukan harga.
6. Hanya admin dapat melihat dan mengisi harga beli, harga jual, HPP, nilai persediaan, margin, dan laba rugi.
7. Barang tidak membutuhkan tanggal kedaluwarsa atau nomor batch.
8. Barang masuk dicatat petugas berdasarkan produk dan jumlah. Transaksi menunggu admin mengisi harga beli dan harga jual per penerimaan. Stok baru diposting setelah penetapan harga admin.
9. Master barang menyimpan identitas barang, kategori, dan satuan; harga transaksi disimpan per penerimaan karena harga beli dapat berubah.
10. Barang reject dan rusak tetap dilacak terpisah dari stok layak jual.
11. Barang hadiah memakai master barang reguler yang sama. Pengeluaran hadiah mengurangi stok, tidak menghasilkan omzet, dan biaya modalnya dibebankan sebagai biaya promosi/hadiah.
12. Barang dari gudang pusat dapat dipindahkan ke toko konsinyasi. Pengiriman bukan penjualan.
13. Toko melaporkan jumlah barang yang benar-benar terjual. Penjualan diakui pada saat penjualan toko dilaporkan.
14. Retur toko dicatat petugas berdasarkan jumlah dan kondisi; admin mengelola dampak harga, piutang/setoran, dan keuangan.
15. Penjualan sales dan aktivitas sopir/gudang dapat menjadi dasar insentif, tetapi detail gaji untuk sementara dapat diinput manual oleh admin.
16. Penggajian bulanan.
17. Fitur persetujuan transaksi dan foto bukti tidak termasuk kebutuhan awal.

## Peran dan batas data
### Admin/Owner
- Mengelola master barang, supplier, toko, karyawan, dan pengguna.
- Menetapkan harga beli dan harga jual setiap penerimaan.
- Mengelola laporan penjualan toko, setoran, biaya, kas, gaji, dan insentif.
- Melihat seluruh nilai persediaan, HPP, margin, dan laporan laba rugi.

### Petugas gudang
- Melihat data identitas barang dan kuantitas.
- Mencatat penerimaan barang (jenis dan jumlah).
- Mencatat transfer gudang ke toko, retur toko, reject, rusak, dan stok opname sesuai kewenangan lokasi.
- Tidak boleh membaca atau mengubah harga/biaya/margin/laporan laba rugi. Pembatasan wajib diterapkan di database/API, bukan hanya menyembunyikan kolom UI.

## Alur operasional
### Penerimaan barang
1. Petugas memilih supplier (bila diketahui), barang, satuan, dan jumlah.
2. Penerimaan berstatus menunggu penetapan harga.
3. Admin mengisi harga beli dan harga jual pada setiap item penerimaan.
4. Setelah admin mem-posting penerimaan, stok lokasi gudang bertambah.
5. Harga historis tetap tersimpan untuk audit dan perhitungan HPP.

### Konsinyasi toko
1. Admin membuat/menentukan toko dan petugas gudang mencatat jumlah barang yang dikirim.
2. Transfer mengurangi stok gudang dan menambah stok toko; kepemilikan persediaan tetap pada usaha.
3. Admin mencatat laporan penjualan toko berdasarkan produk, jumlah terjual, harga jual, diskon/retur bila ada, serta setoran.
4. Penjualan mengurangi stok toko dan menghasilkan pendapatan serta HPP.
5. Sisa barang tetap menjadi persediaan konsinyasi milik usaha.

### Retur toko
- Retur mengurangi stok toko.
- Barang baik masuk stok tersedia lokasi penerima.
- Barang reject masuk stok reject.
- Barang rusak masuk stok rusak.
- Retur penjualan pelanggan harus dibedakan dari pengembalian stok konsinyasi yang belum terjual. Keduanya memiliki perlakuan akuntansi berbeda.

### Hadiah
- Pengeluaran hadiah memakai produk yang sama dengan barang reguler, tetapi tipe transaksi = hadiah.
- Stok berkurang, omzet tidak bertambah.
- Nilai modalnya dicatat sebagai biaya promosi/hadiah.
- Catat toko/pelanggan/penerima, sales terkait, jumlah, tanggal, dan alasan bila tersedia.

## Aturan stok dan akuntansi
- Stok dihitung dari ledger pergerakan barang, bukan diedit langsung.
- Stok dipisahkan per lokasi dan kondisi: baik, reject, rusak.
- Transfer antar lokasi bukan penjualan dan tidak mengubah total persediaan usaha.
- Penjualan konsinyasi diakui saat barang benar-benar terjual, bukan saat dikirim ke toko.
- Pembelian barang yang belum terjual tetap menjadi persediaan, bukan langsung seluruhnya menjadi beban.
- HPP memakai metode rata-rata tertimbang (weighted average); detail implementasi dan cakupan rata-rata per lokasi perlu divalidasi sebelum posting transaksi pertama.
- Laporan laba rugi memuat penjualan bersih, HPP, laba kotor, biaya hadiah/promosi, kerugian barang rusak, gaji, biaya operasional, dan laba bersih.
- Laporan laba rugi dipisahkan dari arus kas. Piutang/setoran dan pembayaran supplier dicatat terpisah.

## Modul aplikasi
1. Dashboard owner.
2. Master barang, kategori, satuan.
3. Master lokasi: gudang pusat dan toko.
4. Supplier dan penerimaan barang dengan penetapan harga admin.
5. Transfer stok konsinyasi.
6. Laporan penjualan toko dan setoran.
7. Retur toko dan retur pelanggan.
8. Stok tersedia/reject/rusak dan stok opname.
9. Pengeluaran hadiah/promosi.
10. Data karyawan, aktivitas sales/sopir/petugas gudang.
11. Penggajian bulanan dengan komponen manual dan insentif.
12. Kas, bank, biaya, piutang, utang.
13. Laporan stok, penjualan, kinerja karyawan, dan laba rugi.

## Hal yang masih perlu dikonfirmasi sebelum skema produksi final
- Daftar toko dan apakah setiap toko punya petugas pencatat tersendiri atau laporan selalu disampaikan ke admin.
- Satuan dan konversi produk (misalnya dus ke pcs, karton ke botol).
- Apakah toko menyerahkan setoran harian/mingguan dan apakah boleh ada piutang.
- Alur pembayaran supplier: tunai, tempo, atau keduanya.
- Cara pencatatan stok awal saat go-live.
- Dasar retur pelanggan dan apakah barang baik dapat langsung dijual kembali.
- Aturan final perhitungan weighted average dan biaya barang rusak.
- Detail formula dari workbook penggajian lama akan dipetakan sebelum modul payroll final.

## Stack yang direncanakan
- Frontend: Next.js + TypeScript.
- Database/API/Auth: Supabase PostgreSQL + Supabase Auth + Row Level Security.
- Hosting frontend: layanan free tier yang sesuai batas penggunaan.
- Repository: GitHub sebagai sumber utama.
