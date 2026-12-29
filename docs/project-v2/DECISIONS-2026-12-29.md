# Keputusan Pengembangan Warehouse & Omzet V2 — 29 Desember 2026

Dokumen ini menjadi catatan keputusan proyek yang otoritatif bersama kode dan migrasi pada repository ini. Repository GitHub adalah **Single Source of Truth** untuk kebutuhan, keputusan, implementasi, eksperimen, dan status pengujian. Jangan mengandalkan riwayat chat sebagai satu-satunya dokumentasi.

## Aturan kerja
- Semua perubahan aplikasi dikerjakan pada branch `redesign/warehouse-omzet-v2`.
- Jangan mengubah atau melakukan deployment ke Production selama pekerjaan V2/Preview.
- Periksa kondisi branch terbaru sebelum setiap rangkaian perubahan; commit kode, migrasi, dan dokumentasi kembali ke branch ini.
- Supabase migration harus disimpan di repository sebelum diterapkan ke database. Jangan menjalankan perubahan skema remote yang belum tercatat dan ditinjau di GitHub.
- Data uji tidak boleh dibersihkan sampai pengguna menyatakan trial selesai dan menyetujui cakupan reset secara eksplisit.
- Catat kegagalan, penyebab, perbaikan, dan hasil verifikasi dalam dokumentasi proyek.

## Keputusan satuan dan konversi
1. Setiap produk memiliki satu satuan dasar sebagai satuan terkecil penyimpanan saldo stok.
2. Satu produk boleh memiliki beberapa satuan kemasan, misalnya 1 bal = 20 picis dan 1 pak = 5 picis.
3. Pengaturan satuan dasar dan seluruh konversi kemasan digabung dalam formulir tambah/edit produk pada Master Barang; tidak perlu alur pengaturan konversi normal yang terpisah.
4. Setiap versi konversi memiliki tanggal mulai berlaku, waktu pencatatan, dan identitas Admin yang mengubah.
5. Transaksi menyimpan jumlah input, unit, faktor konversi snapshot, dan hasil konversi dalam satuan dasar. Perubahan konversi tidak boleh menghitung ulang atau mengubah transaksi dan saldo historis.
6. Saat transaksi dicatat untuk tanggal tertentu, faktor yang dipakai harus merupakan versi yang berlaku pada tanggal transaksi. Perubahan versi harus memiliki audit trail.
7. Riwayat versi konversi lama dipertahankan dan tidak ditimpa/hapus ketika faktor berubah.
8. Perubahan satuan dasar produk yang telah memiliki pergerakan stok harus dilindungi; jangan mengubah interpretasi saldo historis secara otomatis.
9. Satuan transaksi yang ditampilkan kepada Gudang harus sesuai dengan satuan yang dikonfigurasi untuk produk tersebut. Informasi harga/keuangan tetap tersembunyi dari akun Gudang.

## Fitur tambahan yang disetujui
- Kartu stok per barang.
- Riwayat saldo stok per kendaraan.
- Audit trail perubahan data (aktor, waktu, nilai sebelum/sesudah, dan alasan jika relevan).
- Rekonsiliasi stok serta peringatan selisih saat tutup harian/mingguan/bulanan sesuai aturan stocktake V2 yang sudah ada.
- Peringatan stok minimum yang dapat ditentukan Admin.
- Nomor referensi transaksi yang mudah dicari.
- Ekspor/backup Excel untuk data dan laporan operasional.
- Dashboard operasional yang ringkas.
- Pembatalan transaksi melalui reversal/pembalikan yang diaudit; transaksi posted tidak dihapus begitu saja.
- Perlindungan idempotensi agar pengiriman ulang akibat klik berulang/koneksi lambat tidak menggandakan transaksi.
- Status penyimpanan yang jelas saat koneksi terputus atau hasil request belum diketahui.

## Fitur yang secara eksplisit tidak ditambahkan
- Fitur Stock Traceability untuk menelusuri perjalanan barang lintas lokasi.
- Pemeriksaan stok khusus sebelum transaksi disimpan sebagai fitur tambahan. Aturan integritas stok dan penolakan saldo negatif yang sudah ada tetap dipertahankan; keputusan ini bukan izin untuk membuat stok minus.

## Prinsip UI
- Sederhana, ringkas, mobile-friendly, dan berorientasi pada tindakan.
- Hapus keterangan dekoratif/berulang/tidak berguna, termasuk kalimat seperti "halaman ini hanya menampilkan..." dan "akses gudang terbatas...".
- Hak akses ditegakkan oleh backend/RLS/RPC, bukan dijelaskan berulang-ulang pada layar.
- Pertahankan label, instruksi operasional yang benar-benar diperlukan, status, konfirmasi, dan peringatan yang membantu pengguna bertindak.
- Admin tidak boleh dibanjiri menu dan teks penjelas; kelompokkan fitur terkait dalam navigasi/submenu yang jelas.
- Akun Gudang hanya melihat informasi stok dan tidak boleh melihat harga atau data keuangan.
- Tabel maksimal 10 baris per halaman; pertahankan responsivitas desktop dan ponsel.

## Urutan implementasi
1. Rancang dan implementasikan versi konversi bertanggal serta snapshot transaksi secara konsisten pada seluruh jalur transaksi yang memakai satuan kemasan.
2. Gabungkan pengaturan satuan/konversi ke formulir Master Barang.
3. Implementasikan/sempurnakan fitur tambahan yang disetujui, tanpa memperluas ruang lingkup dengan dua fitur yang ditolak.
4. Sederhanakan UI Admin dan Gudang.
5. Jalankan lint, typecheck, build, pemeriksaan migrasi, dan uji end-to-end melalui Vercel Preview. Jangan menyatakan siap operasional sebelum hasil pengujian tervalidasi.

## Status implementasi (29 Desember 2026)
- Migrasi `v2_effective_dated_product_unit_conversions` sudah dicatat di GitHub dan diterapkan ke Supabase Preview. Tabel `product_unit_conversion_versions` menyimpan versi faktor per produk/satuan/tanggal efektif; tabel lama `product_unit_conversions` dipertahankan sebagai kompatibilitas untuk pembacaan faktor terkini.
- RPC Admin baru `rpc_admin_set_product_unit_conversion_effective` menambah versi baru tanpa menimpa riwayat. Perubahan satuan dasar ditolak jika produk sudah memiliki transaksi/pergerakan stok.
- Trigger snapshot tanggal efektif dipasang pada item stok awal, penerimaan, transfer, dan retur. Trigger menyimpan ulang `conversion_factor_snapshot` dan `base_quantity` berdasarkan tanggal header transaksi; snapshot transaksi lama tidak disentuh.
- Migrasi `v2_create_product_with_inline_conversions` sudah dicatat di GitHub dan diterapkan ke Supabase Preview. Form tambah produk kini mendukung beberapa satuan kemasan sekaligus dan tanggal mulai berlaku. Form konversi di Master Data untuk produk yang sudah ada menerima tanggal efektif dan menampilkan riwayat faktor, waktu pencatatan, serta identitas Admin.
- Migrasi `v2_keep_current_conversion_compatibility` menjaga tabel kompatibilitas hanya menampilkan faktor yang sudah efektif pada tanggal WIB saat ini. RPC lama diarahkan ke RPC berversi agar tidak ada jalur Admin yang dapat mengubah faktor tanpa membuat riwayat.
- Migrasi `v2_index_conversion_history_foreign_keys` menambahkan indeks FK untuk pencarian unit dan Admin pembuat versi. Migrasi `v2_allow_server_admin_read_conversion_history` memberi akses baca hanya kepada `service_role` untuk halaman Admin; `anon` dan `authenticated` tetap tidak dapat membaca tabel riwayat secara langsung.
- Uji SQL sementara pada jalur penerimaan membuktikan faktor 20 berlaku untuk tanggal 20 Desember 2026 dan faktor 24 berlaku untuk tanggal 29 Desember 2026; jumlah 5 menghasilkan snapshot 100 dan 120. Uji dijalankan dalam transaksi yang di-ROLLBACK; tidak ada data uji tersisa.
- Uji SQL kompatibilitas juga membuktikan faktor versi masa depan tidak menggantikan faktor aktif hari ini, dan versi efektif hari ini memperbarui faktor kompatibilitas. Uji dijalankan dalam transaksi yang di-ROLLBACK.
- Data Preview saat pemeriksaan: 2 produk, 1 satuan, 0 konversi lama, 0 versi awal; artinya belum ada histori konversi existing yang perlu diimpor.
- Hak akses riwayat diverifikasi: `anon=false`, `authenticated=false`, `service_role=true`; RPC perubahan konversi dapat dipanggil role authenticated tetapi tetap memeriksa peran Admin di backend.\n- CI GitHub dan deployment Preview untuk commit UI terakhir masih menunggu antrean/build saat catatan ini diperbarui. Belum boleh dinyatakan lulus sebelum status akhir diperiksa.

## Status saat keputusan dibuat
- Branch kerja: `redesign/warehouse-omzet-v2`.
- Head yang diperiksa: `590f4e9572c06dbca5c238644d08233d655310eb`.
- Fondasi saat ini sudah menyimpan `conversion_factor_snapshot` dan `base_quantity` pada baris stok awal, penerimaan, transfer, dan retur.
- Tabel konversi saat ini masih menyimpan satu faktor aktif per pasangan produk/satuan; riwayat versi bertanggal belum tersedia.
- Formulir Master Barang saat ini masih memisahkan pembuatan produk dan pengaturan konversi. Ini harus disatukan.
- Belum ada perubahan skema database remote yang dilakukan sebagai bagian dari keputusan ini.
