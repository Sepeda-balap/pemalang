# Implementation Status — V2

Tanggal pembaruan: 2026-12-27

## Status ringkas
Fondasi database dan pembatasan akses sudah diterapkan serta diuji pada Supabase lokal. RPC penerimaan barang, penetapan harga Admin, dan transfer stok sudah tersedia. Aplikasi web masih berupa kerangka autentikasi/dashboard; transaksi penjualan, retur, master data, laporan, dan integrasi UI belum selesai. Aplikasi belum siap dipakai operasional.

| Area | Status | Catatan |
|---|---|---|
| Repository / branch | Tersinkron | redesign/warehouse-omzet-v2 |
| Supabase lokal | Berjalan | PostgreSQL 17 |
| Migration 001–004 | Diterapkan lokal | Fondasi schema, RLS/grants, transaksi penerimaan/transfer, validasi payload |
| RLS dan grants | Lulus pemeriksaan metadata lokal | 25 tabel RLS aktif; authenticated hanya SELECT tabel operasional; tabel private finansial tertutup |
| RPC input validation | Lulus uji negatif lokal | NULL dan array kosong ditolak; authenticated dapat execute, anon tidak |
| Penerimaan barang | RPC tersedia; uji alur sukses belum dicatat | Gudang hanya mengirim produk/unit/jumlah/kondisi; tidak menerima harga |
| Penetapan harga dan HPP | RPC tersedia; uji alur sukses belum dicatat | Admin menetapkan harga beli/jual; saldo biaya rata-rata tertimbang diperbarui |
| Transfer stok | RPC tersedia; uji alur sukses belum dicatat | Draft, dispatch ke transit, dan receive di tujuan |
| RPC penjualan | Belum | Atribusi salesperson, snapshot harga, pengurangan stok, COGS |
| RPC retur | Belum | Barang baik masuk stok jual; rusak/reject/expired non-sellable |
| Opening stock / adjustment / reversal | Belum | Wajib audit; transaksi posted tidak dihapus |
| Master data | Belum terhubung ke UI | Produk, kategori, satuan, pemasok, kendaraan, driver, salesperson |
| UI Admin / Gudang | Kerangka awal | Belum terhubung ke RPC; harus mobile-first |
| Dashboard, laporan, ekspor | Belum | Tidak boleh memakai angka contoh |
| GitHub Actions | Diperluas ke branch V2 | lint, typecheck, audit, dan production build |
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

## Uji lokal yang sudah dilaporkan
- Migration 001–004 tercatat applied pada database lokal.
- Semua uji negatif payload NULL/array kosong untuk receipt dan transfer serta NULL untuk pricing lulus.
- Fungsi RPC receipt, transfer, pricing terdeteksi SECURITY DEFINER.
- authenticated dapat menjalankan tiga RPC publik; anon tidak dapat menjalankan.
- Belum ada bukti uji transaksi sukses end-to-end atau uji stok/HPP sesudah posting.
