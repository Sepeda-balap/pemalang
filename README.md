# Teh Sepeda Balap — Sistem Manajemen Distribusi

Aplikasi operasional untuk usaha distribusi **Teh Sepeda Balap**. Usaha ini bekerja sama dengan PT Beverly International Pekalongan sebagai mitra produsen/pemasok; usaha distribusi dan aplikasi ini bukan milik PT Beverly International.

## Stack

- Next.js 15.5.31 + React 19 + TypeScript
- Supabase PostgreSQL 17 + Auth + Row Level Security
- Supabase JS / SSR
- Modular monolith: satu aplikasi, fitur dipisahkan per domain

## Setup lokal

1. Gunakan Node.js 20.9+.
2. Salin `.env.example` menjadi `.env.local`.
3. Isi `NEXT_PUBLIC_SUPABASE_URL` dan `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`.
4. Isi `SUPABASE_SECRET_KEY` pada environment server saja. Jangan pernah memakai awalan `NEXT_PUBLIC_`, mengirimkannya ke browser, atau commit nilainya.
5. Jalankan `npm ci`, lalu `npm run dev`. Lockfile sudah dikomit agar instalasi konsisten.
6. Buka http://localhost:3000.

## Rute aplikasi

- `/`: halaman depan.
- `/login`: login email dan kata sandi.
- `/admin`: dashboard owner/admin.
- `/admin/penjualan`: penjualan aktual toko konsinyasi.
- `/admin/stok-awal`: inisialisasi jumlah dan HPP stok.
- `/admin/hadiah`: barang gratis/hadiah dan beban promosi.
- `/admin/keuangan`: piutang, utang pemasok, setoran, biaya, laba-rugi dan arus kas.
- `/admin/karyawan`: data karyawan, kasbon dan payroll bulanan.
- `/admin/pengguna`: pengelolaan akun petugas gudang.
- `/gudang`: dashboard gudang tanpa harga dan data keuangan.

## Modul dan batas akses

- **Inventory:** penerimaan barang, validasi harga, stok, transfer ke toko, retur, saldo awal, hadiah.
- **Consignment sales:** transfer ke toko bukan penjualan; pendapatan dan HPP diakui saat penjualan aktual toko diposting.
- **Finance:** jurnal, piutang toko, utang pemasok, pembayaran, biaya, P&L dan cash flow.
- **Payroll:** gaji pokok, tunjangan, insentif manual, potongan, kasbon, posting dan pembayaran.
- **Identity:** admin dapat membuat akun gudang, mengubah email login, reset kata sandi, mengaktifkan/menonaktifkan akun, dan mengaitkan akun ke data karyawan.
- Warehouse melihat jenis produk, jumlah, lokasi dan kondisi stok. Harga beli, harga jual, HPP, margin, payroll dan laporan keuangan dibatasi di database untuk admin.

## Manajemen akun

- Username login menggunakan alamat email Supabase Auth.
- Akun gudang baru harus ditautkan ke data karyawan aktif agar aktivitas stok bisa dilaporkan per karyawan.
- Akun baru otomatis mendapat role `warehouse`; UI tidak menyediakan perubahan role.
- API manajemen akun berjalan di server dan memverifikasi sesi serta role admin sebelum menggunakan Supabase Auth Admin API.
- Supabase secret key wajib tersedia sebagai environment server `SUPABASE_SECRET_KEY`.
- Akun admin pertama disiapkan langsung di Supabase Auth. Jangan commit alamat email admin atau kata sandi ke repository. Ganti kata sandi sementara sebelum go-live.

## Keamanan

- RLS PostgreSQL adalah batas keamanan utama; UI bukan pengganti otorisasi database.
- Data finansial dan harga disimpan di schema private dan hanya dapat dibaca admin.
- RPC transaksi multi-baris memvalidasi role dan menjalankan operasi secara atomik.
- Jangan pernah menaruh Supabase secret/service-role key di browser atau repository.
- Jangan pernah menyimpan kata sandi petugas dalam database aplikasi atau log.

## Status

- [x] Proyek Supabase aktif dan akun admin dikonfigurasi.
- [x] Dashboard admin dan gudang.
- [x] Master produk, lokasi, pemasok dan karyawan.
- [x] Penerimaan, validasi harga, transfer, retur, penjualan konsinyasi.
- [x] Cost ledger, saldo awal, hadiah/promosi.
- [x] Finance: setoran, pembayaran pemasok, biaya, P&L dan cash flow.
- [x] Payroll: kasbon, insentif manual, posting dan pembayaran.
- [x] Manajemen akun gudang dan tautan akun-karyawan.
- [ ] Hosting produksi, domain dan environment secrets.
- [ ] Uji role isolation dan seluruh alur keuangan/payroll dengan akun nyata.
- [ ] Recover baseline migration agar dapat replay dari database kosong.
- [ ] Backup/restore drill dan final reconciliation sebelum transaksi live.

Lihat `docs/TECHNICAL-STATUS.md`, `docs/MODULAR-ARCHITECTURE.md`, `docs/SECURITY-REVIEW.md`, `docs/ACCEPTANCE-TEST-PLAN.md`, `docs/GO-LIVE-CHECKLIST.md`, dan `docs/DEPLOYMENT.md`.


## Production

Website: https://pemalang-distributor.vercel.app

Status penerbitan dan persyaratan sebelum operasional penuh: `docs/PRODUCTION-DEPLOYMENT-2026-12-23.md`.
