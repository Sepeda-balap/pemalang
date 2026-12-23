# Teh Sepeda Balap — Sistem Manajemen Distribusi

Aplikasi operasional untuk usaha distribusi **Teh Sepeda Balap**. Usaha ini bekerja sama dengan PT Beverly International Pekalongan sebagai mitra produsen/pemasok; aplikasi dan usaha distribusinya bukan milik PT Beverly International.

## Stack
- Next.js 15 + React 19 + TypeScript
- Supabase PostgreSQL 17 + Auth + Row Level Security
- Supabase JS / SSR

## Setup lokal
1. Gunakan Node.js 20.9+.
2. Salin \`.env.example\` menjadi \`.env.local\`.
3. Isi \`NEXT_PUBLIC_SUPABASE_URL\` dan \`NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY\`.
4. Isi \`SUPABASE_SECRET_KEY\` pada environment server saja. Jangan pernah memakai awalan \`NEXT_PUBLIC_\`, mengirimkannya ke browser, atau commit nilainya.
5. Jalankan \`npm install\`, lalu \`npm run dev\`.
6. Buka http://localhost:3000.

## Rute
- \`/\`: halaman depan/narasi usaha distribusi.
- \`/login\`: login email dan kata sandi.
- \`/admin\`: dashboard owner/admin.
- \`/admin/pengguna\`: manajemen akun petugas gudang.
- \`/gudang\`: dashboard petugas gudang tanpa harga dan data keuangan.

## Manajemen akun
- Username login menggunakan alamat email Supabase Auth.
- Admin dapat membuat akun gudang, mengubah nama/email login, mereset kata sandi, serta menonaktifkan/mengaktifkan akun.
- Akun baru otomatis mendapat role \`warehouse\`; UI tidak menyediakan perubahan role.
- API manajemen akun berjalan di server dan memverifikasi sesi serta role admin sebelum menggunakan Supabase Auth Admin API.
- Supabase secret key wajib tersedia sebagai environment server \`SUPABASE_SECRET_KEY\`. Jika belum diset, endpoint pengelolaan akun mengembalikan status konfigurasi belum siap.
- Email sementara admin pertama: \`bagren2024@gmail.com\`. Buat akun Auth melalui Supabase Dashboard, lalu jalankan \`supabase/setup/first-admin.sql\` di SQL Editor untuk menetapkan role admin. Tidak ada akun Auth yang dibuat otomatis saat migration.

## Keputusan bisnis
- Toko menggunakan model konsinyasi. Transfer bukan penjualan; pendapatan dicatat ketika toko melaporkan barang terjual.
- Petugas gudang mengelola jenis barang, jumlah, lokasi dan kondisi.
- Hanya admin yang boleh mengetahui harga beli, harga jual, HPP, nilai stok, margin, payroll, dan laba rugi.
- Barang hadiah memakai master produk yang sama; stok berkurang dan biaya dicatat sebagai promosi, bukan omzet.
- Stok dilacak per lokasi dan kondisi: baik, reject, rusak.

## Keamanan
- RLS PostgreSQL adalah batas keamanan utama; UI bukan pengganti otorisasi database.
- Jangan pernah menaruh Supabase secret/service-role key di browser atau repository.
- Pengelolaan akun menggunakan server route dengan pengecekan sesi dan role admin.
- Jangan pernah menyimpan atau mencatat kata sandi petugas dalam database aplikasi atau log.

## Status
- [x] Proyek Supabase aktif.
- [x] Skema database awal dan RLS diterapkan.
- [x] Halaman depan, login, dashboard admin dan gudang.
- [x] API + UI manajemen akun gudang.
- [ ] Atur \`SUPABASE_SECRET_KEY\` pada environment hosting.
- [ ] Buat akun admin pertama dan jalankan bootstrap SQL.
- [ ] Uji alur create/update password/deactivate/activate dengan dua akun gudang.
- [ ] Form transaksi lengkap, penjualan konsinyasi, kas/setoran, akuntansi, HPP weighted average, payroll dan laporan.
- [ ] Simpan salinan lengkap SQL migration awal yang dapat direplay dari repository.

Lihat \`docs/REQUIREMENTS.md\` dan \`docs/TECHNICAL-STATUS.md\`.
