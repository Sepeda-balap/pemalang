# Implementation Status — V2

Tanggal pembaruan: 2026-12-27

## Status ringkas
**Fondasi database lokal tersedia; aplikasi operasional belum dibangun/terintegrasi.**

| Area | Status | Catatan |
|---|---|---|
| Supabase lokal | Selesai | Docker stack berjalan |
| Migration awal V2 | Selesai lokal | 25 tabel; 18 public + 7 private |
| RLS dasar | Selesai lokal | Aktif pada seluruh 25 tabel |
| Grants/policies aplikasi | Belum | Tidak ada grant tabel anon/authenticated |
| RPC transaksi bisnis | Belum | Belum ada RPC selain trigger updated_at |
| Database TypeScript | Selesai lokal | Generated dari database lokal |
| Supabase Auth integration | Belum | Belum ada UI/session terhubung |
| Aplikasi Admin/Gudang | Belum | Implementasi V2 belum terintegrasi |
| Master data dan transaksi | Belum | Menunggu RPC dan UI |
| Dashboard/laporan | Belum | Menunggu sumber data aman |
| Trial end-to-end | Belum | Belum dapat dilakukan |
| Deployment produksi | Belum | Remote DB belum disentuh |

## Lingkungan
- Repository: `Sepeda-balap/pemalang`
- Branch kerja: `redesign/warehouse-omzet-v2`
- Supabase project: `pemalang-v2` (ref `apxewtuwkpclsbqkyies`)
- PostgreSQL 17; Supabase CLI 3.8.0; Docker Engine 29.10.2.
- Migration lokal: `20261227124248_initial_warehouse_omzet_v2.sql`.
- RLS audit: 25/25 tabel aktif; 0 grant tabel ke anon/authenticated.
- Remote migration: belum dilakukan.

## Catatan sinkronisasi
Pada pemeriksaan GitHub tanggal 2026-12-27, branch kerja masih menunjukkan baseline lama dan belum mencerminkan seluruh perubahan lokal V2 yang dilaporkan pengguna. Jangan menganggap kode lokal sudah tersimpan di GitHub sebelum status Git dan commit/push diverifikasi.

## Langkah aktif berikutnya
1. Sinkronisasi perubahan lokal V2 ke branch GitHub tanpa menimpa pekerjaan lokal.
2. Verifikasi migration dan generated types berada di branch.
3. Bangun fondasi autentikasi, provisioning profil, role guard, dan layout responsif.
