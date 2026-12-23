# Sistem Manajemen Distribusi Teh Sepeda Balap — Kebutuhan v1

## Identitas usaha
- Nama operasional: Teh Sepeda Balap.
- Usaha distribusi bekerja sama dengan PT Beverly International Pekalongan sebagai mitra produsen/pemasok.
- Usaha distribusi dan aplikasi ini bukan milik PT Beverly International.
- Website publik menggunakan narasi usaha distribusi dan menyebut hubungan dengan mitra secara tepat, bukan mengesankan sebagai website resmi mitra.

## Keputusan bisnis
1. Usaha distributor dengan satu gudang pusat dan beberapa toko.
2. Toko menggunakan model konsinyasi: stok yang dikirim ke toko tetap milik usaha sampai terjual.
3. Tiga akun aplikasi awal: satu owner/admin dan dua petugas gudang. Sales dan sopir tidak mempunyai akun.
4. Admin dapat membuat akun gudang, mengganti email/username login, mereset kata sandi, serta mengaktifkan atau menonaktifkan akun.
5. Username login menggunakan email Supabase Auth.
6. Akun gudang baru otomatis memiliki role \`warehouse\`; tidak ada fungsi bagi petugas untuk menaikkan role sendiri.
7. Petugas gudang hanya memakai UI gudang dan mencatat jenis barang, jumlah, lokasi serta kondisi, bukan harga.
8. Hanya admin dapat melihat/mengisi harga beli, harga jual, HPP, nilai persediaan, margin, payroll, dan laba rugi.
9. Barang tidak membutuhkan tanggal kedaluwarsa atau nomor batch.
10. Barang masuk dicatat petugas berdasarkan produk dan jumlah. Admin mengisi harga beli dan harga jual per penerimaan. Stok baru diposting setelah penetapan harga admin.
11. Barang reject dan rusak tetap dilacak terpisah dari stok layak jual.
12. Barang hadiah memakai master barang reguler yang sama. Pengeluaran hadiah mengurangi stok, tidak menghasilkan omzet, dan biaya modalnya dibebankan sebagai biaya promosi/hadiah.
13. Transfer ke toko bukan penjualan. Penjualan diakui ketika toko melaporkan barang benar-benar terjual.
14. Retur toko dicatat petugas berdasarkan jumlah dan kondisi; admin mengelola dampak harga, piutang/setoran, dan keuangan.
15. Penggajian bulanan; komponen payroll awal dapat diinput manual admin.

## Peran dan batas data
### Admin/Owner
- Akses seluruh modul dan laporan.
- Mengelola master barang, supplier, toko, karyawan, pengguna, serta akun gudang.
- Menetapkan harga beli/jual per penerimaan.
- Mengelola laporan penjualan toko, setoran, biaya, kas, gaji, dan insentif.
- Melihat nilai persediaan, HPP, margin, dan laporan laba rugi.

### Petugas gudang
- Melihat identitas produk dan kuantitas.
- Mencatat penerimaan, transfer, retur, reject/rusak, dan stok opname sesuai kewenangan.
- Tidak boleh membaca atau mengubah harga/biaya/margin/laporan laba rugi.
- Tidak boleh membuat pengguna, mengubah role, atau mengelola kredensial pengguna lain.

## Alur akun
1. Admin pertama dibuat melalui Supabase Auth Dashboard menggunakan email sementara \`bagren2024@gmail.com\`.
2. Owner menjalankan SQL bootstrap yang disimpan di \`supabase/setup/first-admin.sql\` untuk mengubah role profil menjadi admin.
3. Admin masuk ke \`/admin/pengguna\`.
4. Admin membuat dua akun gudang dengan email dan kata sandi awal.
5. Admin dapat mengganti email login, mereset kata sandi, mengubah nama, serta menonaktifkan/mengaktifkan akun.
6. Endpoint akun wajib memvalidasi sesi dan role admin di server; secret key hanya berada di environment server.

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
- Retur penjualan pelanggan harus dibedakan dari pengembalian stok konsinyasi yang belum terjual.

### Hadiah
- Pengeluaran hadiah memakai produk yang sama dengan barang reguler, tetapi tipe transaksi = hadiah.
- Stok berkurang, omzet tidak bertambah.
- Nilai modalnya dicatat sebagai biaya promosi/hadiah.

## Aturan stok dan akuntansi
- Stok dihitung dari ledger pergerakan barang, bukan diedit langsung.
- Stok dipisahkan per lokasi dan kondisi: baik, reject, rusak.
- Transfer antar lokasi bukan penjualan dan tidak mengubah total persediaan usaha.
- Penjualan konsinyasi diakui saat barang benar-benar terjual.
- Pembelian yang belum terjual tetap menjadi persediaan.
- HPP direncanakan menggunakan weighted average; aturan cakupan rata-rata harus divalidasi sebelum transaksi pertama.
- Laba rugi memuat penjualan bersih, HPP, laba kotor, biaya hadiah/promosi, kerugian barang rusak, gaji, biaya operasional, dan laba bersih.
- Laporan laba rugi dipisahkan dari arus kas.

## Status modul
1. Dashboard owner dan gudang: scaffold.
2. Login Supabase: implemented.
3. Manajemen akun gudang: implemented server route/UI; requires server secret configuration and test.
4. Master barang, lokasi, supplier, penerimaan, transfer, penjualan toko, retur, payroll, keuangan dan laporan: planned/in progress.
