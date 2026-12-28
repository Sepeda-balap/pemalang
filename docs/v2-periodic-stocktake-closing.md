# Tutup Buku dan Stock Opname Berkala V2

## Keputusan operasional

- Koreksi/Penyesuaian Stok tetap menjadi transaksi tersendiri dan tidak digabung dengan Retur.
- Retur hanya mencatat barang yang benar-benar dikembalikan.
- Tutup buku harian, mingguan, dan bulanan dilakukan per lokasi stok.
- Tutup buku hanya berhasil jika semua hitungan fisik sama dengan saldo ledger sistem.
- Jika ada selisih, status periode menjadi `needs_adjustment`; Admin harus membuat transaksi Koreksi Stok, menghitung ulang, lalu mengirim hitungan fisik kembali.
- Periode yang sudah ditutup tidak dapat dibuka ulang dan ledger menolak pergerakan stok bertanggal di dalam periode tertutup.
- Waktu operasional menggunakan zona Asia/Jakarta (WIB).

## Jadwal periode

- Harian: satu tanggal, ditutup pada tanggal yang sama.
- Mingguan: Senin sampai Minggu, ditutup pada hari Minggu.
- Bulanan: tanggal 1 sampai hari terakhir bulan, ditutup pada hari terakhir bulan.

Penutupan dilakukan per lokasi agar stok Gudang Pusat, kendaraan, dan lokasi sales tidak saling menutupi selisih.

## Alur penggunaan

1. Admin membuka Tutup Buku & Pemeriksaan Stok.
2. Pilih periode dan lokasi.
3. Sistem menampilkan seluruh produk (kondisi Baik) serta saldo non-Baik yang masih ada, termasuk produk nonaktif yang masih memiliki saldo.
4. Isi hitungan fisik manual pada setiap baris. Isi angka 0 bila barang tidak ditemukan. Tambahkan baris jika ditemukan barang fisik yang tidak ada di saldo sistem.
5. Kirim pemeriksaan.
6. Jika ada selisih, buka Input Transaksi → Koreksi Stok. Pilih arah tambah/kurangi, kondisi, lokasi, jumlah, dan alasan. Untuk penambahan stok, biaya/unit wajib bila produk belum memiliki biaya rata-rata.
7. Kembali ke pemeriksaan, isi ulang hitungan fisik jika ada perubahan kondisi/jumlah, dan kirim ulang.
8. Sistem menutup dan mengunci periode setelah seluruh selisih nol.

## Implementasi

- Tabel: `public.stocktake_periods`, `public.stocktake_period_items`.
- RPC Admin: `public.rpc_admin_submit_stocktake`.
- Trigger ledger: `private.prevent_movement_in_closed_stocktake` pada `public.inventory_movements`.
- Audit: `stocktake.variance_detected` dan `stocktake.period_closed`.
- UI: `components/admin-stocktake.tsx`, dipasang pada halaman Admin.
- Koreksi stok menggunakan RPC yang sudah ada: `public.rpc_admin_adjust_stock`.

## Pengujian yang sudah dilakukan

Pengujian database dalam transaksi yang di-rollback:
- Hitungan fisik berbeda dari sistem menghasilkan status `needs_adjustment` dan satu baris selisih.
- Hitungan fisik yang sama dengan saldo sistem menghasilkan status `closed`.
- Insert pergerakan stok bertanggal dalam periode tertutup ditolak trigger.
- Seluruh data uji pada pengujian ini di-rollback.

## Penguatan validasi stocktake

Validasi kelengkapan dilakukan kembali di PostgreSQL RPC, bukan hanya di antarmuka:

- Setiap produk aktif wajib memiliki satu baris hitungan kondisi Baik, termasuk bila stok sistemnya nol.
- Setiap saldo sistem yang tidak nol wajib memiliki baris hitungan untuk kombinasi barang dan kondisi yang tepat di lokasi tersebut.
- Produk nonaktif boleh dihitung hanya jika masih memiliki saldo di lokasi yang sedang diperiksa; produk nonaktif tanpa saldo di lokasi tersebut ditolak.
- Baris tambahan untuk stok fisik yang tidak tercatat di ledger tetap diperbolehkan untuk produk aktif dan akan menghasilkan selisih yang harus diselesaikan melalui Koreksi Stok.
- Kondisi kosong/null ditolak secara eksplisit.
- UI menampilkan seluruh produk aktif serta produk nonaktif yang masih memiliki saldo di lokasi terpilih; produk nonaktif tanpa saldo tidak menjadi baris wajib.

Pengujian regresi database dijalankan dalam satu transaksi yang di-rollback:

- Produk aktif yang tidak disertakan ditolak.
- Saldo kondisi non-Baik yang tidak disertakan ditolak.
- Produk fisik tambahan tanpa saldo sistem diterima sebagai selisih (`needs_adjustment`).
- Hitungan lengkap dan seimbang berhasil menutup periode.
- Produk nonaktif dengan saldo di lokasi tetap dapat dihitung dan ditutup.
- Produk nonaktif tanpa saldo di lokasi ditolak.

Seluruh perubahan data pada pengujian regresi di-rollback; data operasional dan data uji yang sudah ada tidak dibersihkan.
## Batasan yang perlu diuji pada Preview

- Uji alur Admin dari input hitungan, koreksi stok, hitung ulang, sampai tutup buku.
- Uji harian pada tanggal aktif, mingguan pada hari Minggu, dan bulanan pada hari terakhir bulan.
- Uji role Gudang tidak dapat menjalankan RPC tutup buku.
- Uji layout mobile untuk daftar hitung fisik dan tabel selisih.
- Periode yang belum selesai tidak boleh dianggap tutup buku.


## Perbaikan validasi tampilan dan notifikasi hasil

- Kuantitas sistem, fisik, dan selisih ditampilkan sampai 6 angka desimal agar selisih pada presisi satuan dasar tidak tersamarkan oleh pembulatan tampilan.
- Pesan hasil pemeriksaan ditampilkan sebagai dialog yang tidak hilang otomatis. Dialog hanya ditutup setelah Admin menekan tombol **Tutup**.
- Refresh data setelah RPC berhasil tidak lagi menghapus hasil pemeriksaan atau pesan yang sedang ditampilkan.
