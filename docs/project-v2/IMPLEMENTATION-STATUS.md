# Implementation Status — V2

Tanggal pembaruan: 2026-12-27

## Status ringkas
Fondasi database, autentikasi, read policies, dan RPC penerimaan/transfer tahap pertama sudah ditulis. Aplikasi belum siap operasional; penjualan, retur, UI transaksi, dan trial end-to-end masih harus diselesaikan.

| Area | Status | Catatan |
|---|---|---|
| Repository / branch | Tersinkron | redesign/warehouse-omzet-v2 |
| Supabase lokal | Berjalan | PostgreSQL 17; migration 001–002 diterapkan lokal |
| Migration 001–002 | Diterapkan lokal | Fondasi schema, grants, dan RLS |
| Migration 003 | Ditulis, belum diuji lokal | RPC penerimaan barang, penetapan harga Admin, transfer, dispatch, dan receive |
| Penerimaan barang | Menunggu uji lokal | Gudang hanya mengirim produk/unit/jumlah/kondisi; tidak menerima harga |
| Penetapan harga dan HPP | Menunggu uji lokal | Admin menetapkan harga beli/jual; saldo biaya rata-rata tertimbang diperbarui |
| Transfer stok | Menunggu uji lokal | Draft, dispatch ke lokasi transit, dan penerimaan di tujuan |
| RPC penjualan | Belum | Atribusi salesperson, snapshot harga, pengurangan stok, COGS |
| RPC retur | Belum | Pemisahan barang baik/rusak dan perlakuan HPP |
| Opening stock / adjustment / reversal | Belum | Wajib audit; transaksi posted tidak dihapus |
| UI Admin / Gudang | Kerangka awal | Belum terhubung ke RPC; harus mobile-first |
| Dashboard, laporan, ekspor | Belum | Tidak boleh memakai angka contoh |
| Lint / typecheck / build | Lolos pada checkout lokal sebelumnya | Ulangi setelah sinkronisasi |
| Uji migration dan RPC lokal | Menunggu | Jangan jalankan ke Supabase remote |
| Deployment produksi | Belum | Memerlukan persetujuan eksplisit |

## Keamanan
- Role berasal dari public.profiles, bukan user_metadata.
- Harga beli/jual, HPP, omzet, dan laba hanya untuk Admin.
- User Gudang hanya mengirim/melihat kuantitas, kondisi, dan lokasi.
- Browser tidak mendapat direct table write; perubahan melalui RPC SECURITY DEFINER.
- Tanggal edit Gudang menggunakan kalender Asia/Jakarta.
- Koreksi posted dilakukan melalui reversal/audit, bukan penghapusan.
- Supabase remote tidak boleh dimigrasikan sebelum seluruh uji lokal lulus dan pengguna menyetujui.

## RPC Migration 003
- rpc_create_goods_receipt: membuat penerimaan pending_pricing tanpa menerima harga.
- rpc_price_and_post_goods_receipt: Admin menetapkan harga beli/jual dan mem-post penerimaan.
- rpc_create_stock_transfer: membuat draft dan lokasi transit.
- rpc_dispatch_stock_transfer: memindahkan stok sumber ke transit.
- rpc_receive_stock_transfer: memindahkan stok transit ke lokasi tujuan.
