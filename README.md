# Teh Sepeda Balap — Sistem Manajemen Distributor

Aplikasi operasional **Teh Sepeda Balap — PT Beverly International, Pekalongan**.

## Stack
- Next.js 15 + React 19 + TypeScript
- Supabase PostgreSQL 17 + Auth + Row Level Security
- Supabase JS / SSR browser client

## Setup lokal
1. Gunakan Node.js 20.9+.
2. Salin `.env.example` menjadi `.env.local`.
3. Isi `NEXT_PUBLIC_SUPABASE_URL` dan `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` dari Supabase Project Settings → API Keys.
4. Jalankan `npm install`.
5. Jalankan `npm run dev` lalu buka http://localhost:3000.

## Rute awal
- `/login`: login dan pengalihan berdasarkan role.
- `/admin`: dashboard owner/admin.
- `/gudang`: dashboard petugas gudang tanpa harga dan data keuangan.

## Keputusan bisnis
- Toko menggunakan model konsinyasi. Transfer bukan penjualan; pendapatan dicatat ketika toko melaporkan barang terjual.
- Petugas gudang mengelola jenis barang, jumlah, lokasi dan kondisi.
- Hanya admin yang boleh mengetahui harga beli, harga jual, HPP, nilai stok, margin, payroll, dan laba rugi.
- Barang hadiah memakai master produk yang sama; stok berkurang dan biaya dicatat sebagai promosi, bukan omzet.
- Stok dilacak per lokasi dan kondisi: baik, reject, rusak.

## Keamanan
- RLS PostgreSQL adalah batas keamanan utama; UI bukan pengganti otorisasi database.
- Jangan pernah menaruh Supabase service-role key di browser atau repository.
- Akun Auth baru memperoleh role `warehouse`. Admin pertama harus ditetapkan secara manual oleh pemilik di SQL Editor setelah UUID akun diverifikasi.
- Data finansial berada di schema `private` dan tidak diberikan akses tabel langsung kepada role browser.

## Status
- [x] Proyek Supabase `pemalang` aktif di Singapore.
- [x] Skema database awal dan RLS diterapkan.
- [x] RPC role-checked untuk penerimaan berharga admin, transfer dan retur toko.
- [x] UI login, dashboard admin, dashboard gudang.
- [ ] Form transaksi lengkap, penjualan konsinyasi, kas/setoran, akuntansi, HPP weighted average, payroll dan laporan.
- [ ] Uji build, uji RLS dengan akun admin dan dua akun gudang, serta pengujian transaksi.
- [ ] Simpan salinan lengkap SQL migration yang dapat direplay ke repository.

Lihat `docs/REQUIREMENTS.md` dan `docs/TECHNICAL-STATUS.md`.
