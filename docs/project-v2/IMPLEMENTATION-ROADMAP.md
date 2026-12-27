# Implementation Roadmap — V2

Urutan implementasi ditujukan untuk menghasilkan satu aplikasi utuh yang dapat menjalani trial operasional, bukan prototipe terpisah.

## Tahap 0 — Sinkronisasi sumber
- [ ] Sinkronkan perubahan lokal V2 ke branch GitHub kerja.
- [ ] Pastikan migration awal dan generated database types tercatat.
- [ ] Tandai dokumen V1 yang tidak berlaku untuk V2.

## Tahap 1 — Fondasi aplikasi dan akses
- [ ] Supabase browser/server clients dan middleware session.
- [ ] Login/logout, pemulihan session, proteksi route.
- [ ] Provisioning akun Admin pertama secara aman dan akun Gudang oleh Admin.
- [ ] Role aktif dibaca dari public.profiles, bukan user_metadata.
- [ ] Layout responsif Admin dan Gudang.

## Tahap 2 — Master data
- [ ] Produk, kategori, satuan, konversi.
- [ ] Kendaraan, driver, penugasan driver, sales.
- [ ] Lokasi gudang/kendaraan/sales/transit dan supplier.

## Tahap 3 — Operasional persediaan
- [ ] Stok awal dan saldo per lokasi/kondisi.
- [ ] Penerimaan kuantitas; Admin memasukkan harga beli dan harga jual.
- [ ] Transfer gudang-kendaraan melalui transit dan penerimaan.
- [ ] Transfer antar kendaraan.
- [ ] Retur barang baik dan rusak.
- [ ] Ledger mutasi append-only dan rekonsiliasi saldo.

## Tahap 4 — Penjualan dan HPP
- [ ] Penjualan per sales dan sumber kendaraan/lokasi.
- [ ] Diskon dan snapshot harga saat posting.
- [ ] Pengurangan stok atomik satu kali.
- [ ] Moving weighted average dan COGS.
- [ ] Reversal/koreksi dengan alasan dan audit.

## Tahap 5 — Dashboard, laporan, ekspor
- [ ] Dashboard Admin: stok, omzet, penjualan, HPP, laba kotor.
- [ ] Dashboard Gudang: stok per lokasi, aktivitas, transaksi harian.
- [ ] Laporan mutasi, stok, penjualan, omzet, HPP.
- [ ] Ekspor Excel dan prosedur backup/restore.

## Tahap 6 — Trial terpadu dan rilis
- [ ] Uji skenario ujung-ke-ujung dengan akun Admin dan Gudang.
- [ ] Uji akses langsung/API agar Gudang tidak dapat membaca data finansial.
- [ ] Uji batas tanggal WIB, saldo negatif, concurrency, reversal.
- [ ] Uji tampilan ponsel dan desktop.
- [ ] Build, lint, typecheck, dan CI lulus.
- [ ] Terapkan perubahan database yang diperlukan ke environment aplikasi setelah persetujuan eksplisit.
- [ ] Trial terpadu dilakukan langsung melalui aplikasi dengan data dan akun uji yang ditandai jelas; tidak ada trial lokal terpisah.
- [ ] Setelah seluruh skenario lulus, minta persetujuan eksplisit dan sepakati cakupan pembersihan data uji.
- [ ] Bersihkan hanya data trial secara terkontrol; jangan menghapus schema atau akun Admin tanpa keputusan eksplisit.
- [ ] Verifikasi database bersih dari transaksi uji, akses tetap berfungsi, lalu siapkan data operasional awal.
- [ ] Persetujuan eksplisit sebelum deployment/aktivasi operasional.

## Prinsip
Fitur inti harus terintegrasi sebelum trial aplikasi. Pengujian dilakukan langsung melalui aplikasi sesuai keputusan pengguna; tidak perlu memaksakan trial lokal terpisah. Pembersihan data dilakukan setelah trial selesai, dengan cakupan yang disetujui dan tanpa menghapus struktur database.
