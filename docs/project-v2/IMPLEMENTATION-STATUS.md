# Implementation Status — V2

Tanggal pembaruan: 2026-12-27

## Status ringkas
**Fondasi proyek dan migration awal V2 sudah tersinkron ke GitHub. Aplikasi operasional belum dibangun/diintegrasikan.**

| Area | Status | Catatan |
|---|---|---|
| Repository dan branch kerja | Selesai | Perubahan lokal berhasil direbase dan dipush; branch `redesign/warehouse-omzet-v2` berada pada commit `64bd966` saat pembaruan ini |
| Supabase lokal | Selesai lokal | Docker stack berjalan menurut verifikasi terminal pengguna |
| Supabase project config | Selesai | `supabase/config.toml` mengarah ke project V2 `apxewtuwkpclsbqkyies` |
| Migration awal V2 | Tersinkron ke GitHub | `20261227124248_initial_warehouse_omzet_v2.sql` |
| RLS dasar | Selesai lokal | 25 tabel; RLS aktif pada seluruh tabel menurut audit lokal pengguna |
| Grants/policies aplikasi | Belum | Migration awal mencabut grants; perlu kebijakan dan grants selektif |
| RPC transaksi bisnis | Belum | Belum ada RPC bisnis; validasi dan mutasi ledger harus dibuat atomik |
| Database TypeScript | Tersinkron ke GitHub | `types/database.ts` |
| Konfigurasi aplikasi | Selesai dasar | Next.js 15.5.31, React 19, TypeScript, Supabase SSR/JS |
| Supabase Auth integration | Belum | Belum ada UI/session terhubung |
| Aplikasi Admin/Gudang | Belum | Belum ada halaman V2 `app/page.tsx` atau `src/app/page.tsx` |
| Master data dan transaksi | Belum | Menunggu RPC aman dan UI |
| Dashboard/laporan | Belum | Menunggu sumber data aman |
| Uji build dan trial end-to-end | Belum | Belum dapat dilakukan |
| Deployment produksi | Belum | Remote database belum disentuh |

## Lingkungan
- Repository: `Sepeda-balap/pemalang`
- Branch kerja: `redesign/warehouse-omzet-v2`
- Commit tersinkron yang diverifikasi dari push pengguna: `64bd966`
- Supabase project: `pemalang-v2` (ref `apxewtuwkpclsbqkyies`)
- PostgreSQL 17; Supabase CLI 3.8.0; Docker Engine 29.10.2.
- Migration awal: `supabase/migrations/20261227124248_initial_warehouse_omzet_v2.sql`.
- Generated types: `types/database.ts`.
- Remote migration: belum dilakukan.

## Keputusan keamanan yang wajib dipertahankan
- Role berasal dari `public.profiles`, bukan `user_metadata`.
- Harga beli, harga jual, HPP, omzet, dan laba hanya dapat diakses admin.
- User Gudang hanya mengelola data kuantitas dan tidak boleh menerima data finansial melalui API.
- Mutasi transaksi dan ledger dilakukan melalui RPC terotorisasi; jangan memberi akses tulis langsung ke tabel finansial.
- Semua waktu operasional dan batas edit harian menggunakan zona waktu Asia/Jakarta.
- Transaksi yang sudah diposting dikoreksi melalui reversal/audit, bukan dihapus.
- Jangan menjalankan migration ke Supabase remote sebelum seluruh uji lokal lulus dan pengguna menyetujui.

## Langkah implementasi berikutnya
1. Rancang dan implementasikan migration grants, RLS policies, serta RPC provisioning/auth.
2. Implementasikan Supabase browser/server client, middleware/session, role guard, dan layout responsif Admin/Gudang.
3. Implementasikan alur master data, penerimaan, transfer kendaraan, retur, dan penjualan dengan ledger atomik.
4. Implementasikan dashboard, laporan, audit, dan ekspor Excel.
5. Jalankan lint, typecheck, build, migration reset/test, serta uji alur end-to-end pada Supabase lokal.
6. Minta persetujuan eksplisit sebelum menyentuh Supabase remote atau deployment produksi.
