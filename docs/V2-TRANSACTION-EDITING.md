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
- Retur: perlu pembalikan dan penerapan ulang per kondisi serta lokasi.
- Penjualan: perlu koreksi omzet, diskon, HPP, stok, dan histori audit.
- Stok awal dan penyesuaian: perlu mekanisme kompensasi serta rekonsiliasi cost pool.

## Pengujian editor penerimaan

- RPC menggunakan pemeriksaan aktor dan batas tanggal WIB di database.
- Hak EXECUTE: authenticated = true; anon = false; PUBLIC = false.
- Skenario Admin mengubah header, item, kondisi, dan audit diuji dalam transaksi `BEGIN ... ROLLBACK`.
- Skenario Gudang untuk tanggal hari ini dan penolakan tanggal lampau diuji dalam transaksi `BEGIN ... ROLLBACK`.
- Setelah rollback: tidak ada penerimaan atau audit uji yang tertinggal.
- Tidak ada data operasional yang dibersihkan.

## Catatan keamanan

RPC berada di schema `public` karena dipanggil melalui Supabase RPC, menggunakan `SECURITY DEFINER`, `search_path = ''`, dan memanggil `private.require_app_actor` sebelum melakukan perubahan. Advisor Supabase menampilkan peringatan generik untuk fungsi SECURITY DEFINER yang dapat dipanggil authenticated; ini harus ditinjau bersama seluruh RPC V2, bukan dengan menghapus akses yang diperlukan aplikasi.
