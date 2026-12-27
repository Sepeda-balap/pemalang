# Implementation Status — V2

Tanggal pembaruan: 2026-12-27

## Status ringkas
**Fondasi database V2 dan kerangka autentikasi/halaman role sudah ada di GitHub. Aplikasi belum siap operasional karena kebijakan database, RPC transaksi, dan pengujian lokal belum selesai.**

| Area | Status | Catatan |
|---|---|---|
| Repository / branch | Tersinkron | Branch kerja berisi commit `4304fc5` saat verifikasi build |
| Supabase lokal | Selesai lokal | Docker stack berjalan menurut verifikasi terminal pengguna |
| Supabase project config | Selesai | `supabase/config.toml` mengarah ke project V2 `apxewtuwkpclsbqkyies` |
| Migration awal V2 | Tersinkron | `20261227124248_initial_warehouse_omzet_v2.sql` |
| RLS dasar | Selesai lokal | 25 tabel; RLS aktif menurut audit lokal pengguna |
| Grants / RLS policies aplikasi | Belum | Migration awal mencabut grants; kebijakan selektif belum dibuat |
| RPC transaksi bisnis | Belum | Belum ada RPC bisnis; mutasi stok/biaya wajib atomik |
| Database TypeScript | Tersinkron | `types/database.ts` |
| Supabase browser/server client | Ada | Cookie SSR client menggunakan `@supabase/ssr` |
| Login dan session middleware | Implementasi awal | Cookie session dan validasi identitas; lint, typecheck, dan production build lolos pada checkout lokal pengguna |
| Profile / role guard | Implementasi awal | Role dibaca dari `public.profiles` melalui server-only secret client; bukan dari user_metadata |
| Halaman Admin / Gudang | Kerangka awal | Responsif; modul masih placeholder, belum terhubung ke transaksi |
| Master data dan transaksi | Belum | Menunggu policies, RPC, dan UI |
| Dashboard/laporan/ekspor | Belum | Belum ada angka bisnis; tidak menampilkan data contoh palsu |
| Lint / typecheck / production build | Lolos lokal | Dikonfirmasi pengguna setelah sinkronisasi commit `4304fc5` pada 2026-12-27 |
| Trial autentikasi dan transaksi end-to-end | Belum | Belum diuji dengan akun dan data lokal |
| Deployment produksi | Belum | Supabase remote tidak disentuh |

## Lingkungan
- Repository: `Sepeda-balap/pemalang`
- Branch kerja: `redesign/warehouse-omzet-v2`
- Supabase project: `pemalang-v2` (ref `apxewtuwkpclsbqkyies`)
- PostgreSQL 17; Supabase CLI 3.8.0; Docker Engine 29.10.2.
- Migration awal: `supabase/migrations/20261227124248_initial_warehouse_omzet_v2.sql`.
- Generated types: `types/database.ts`.
- Remote migration: belum dilakukan.

## Keamanan yang wajib dipertahankan
- Role berasal dari `public.profiles`, bukan `user_metadata`.
- Supabase secret key hanya di server runtime; tidak boleh memakai prefix `NEXT_PUBLIC_`.
- Harga beli, harga jual, HPP, omzet, dan laba hanya dapat diakses admin.
- User Gudang hanya mengelola data kuantitas, kondisi, dan lokasi.
- Mutasi transaksi dan ledger dilakukan melalui RPC terotorisasi; jangan memberi akses tulis langsung ke tabel finansial.
- Semua batas edit harian menggunakan tanggal kalender Asia/Jakarta.
- Transaksi posted dikoreksi melalui reversal/audit, bukan dihapus.
- Jangan menjalankan migration ke Supabase remote sebelum seluruh uji lokal lulus dan pengguna menyetujui.

## Langkah aktif berikutnya
1. Buat migration berikutnya menggunakan `npx supabase migration new v2_security_and_access`.
2. Implementasikan grants selektif, RLS policies, provisioning profil, dan RPC dengan uji akses role Admin/Gudang.
3. Implementasikan alur penerimaan, transfer kendaraan, retur, dan penjualan melalui ledger atomik.
4. Implementasikan dashboard, laporan, audit, dan ekspor Excel.
5. Jalankan reset migration dan trial end-to-end di Supabase lokal.
6. Minta persetujuan eksplisit sebelum menyentuh Supabase remote atau deployment produksi.
