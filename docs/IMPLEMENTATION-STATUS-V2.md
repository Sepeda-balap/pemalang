# Status Implementasi Gudang dan Omzet V2

Tanggal pemeriksaan: 2026-12-27  
Repository: `Sepeda-balap/pemalang`  
Branch: `redesign/warehouse-omzet-v2`  
Supabase project: `pemalang-v2` (`apxewtuwkpclsbqkyies`)  
Database: PostgreSQL 17, region Singapore

## Ringkasan

Project Supabase V2 telah dibuat dan berstatus aktif. Pemeriksaan database menunjukkan belum ada tabel dan belum ada migration yang tercatat. Implementasi schema belum dijalankan.

## Lima tahap implementasi

| Tahap | Status | Catatan |
|---|---|---|
| 1. Siapkan konfigurasi Supabase di repository | Sebagian selesai | `supabase/config.toml` ditambahkan dengan project ref V2 dan PostgreSQL 17. CLI belum tersedia di lingkungan kerja untuk memvalidasi konfigurasi. |
| 2. Buat migration awal dari ERD V2 | Belum dimulai | Wajib dibuat dengan `supabase migration new <nama>` agar timestamp dan format dikelola CLI. Jangan membuat nama migration secara manual. |
| 3. Uji migration pada database lokal | Terblokir | Supabase CLI, Docker/Podman, dan koneksi jaringan untuk instalasi tidak tersedia di lingkungan eksekusi saat ini. |
| 4. Uji ledger, transfer, retur, penjualan, HPP, dan keamanan | Belum dimulai | Dilakukan setelah migration dapat dijalankan pada local Supabase. |
| 5. Terapkan migration ke Supabase V2 | Belum dimulai | Hanya setelah reset lokal, test, review RLS/RPC, dan advisors lulus. |

## Batas keamanan yang berlaku

- Jangan menjalankan DDL langsung pada project V2 sebelum migration lokal teruji.
- Jangan menghubungkan atau mengubah project Supabase lama; project tersebut telah dihapus oleh pemilik.
- Jangan menaruh harga beli, harga jual, diskon, omzet, HPP, atau nilai persediaan pada tabel yang dapat dibaca role Gudang.
- Semua tabel di schema yang diekspos wajib memakai RLS dan grant yang eksplisit.
- Fungsi privileged harus memvalidasi identitas dan role dari sumber tepercaya, menggunakan search path yang aman, serta membatasi EXECUTE.
- Stok harus bersumber dari ledger immutable; transaksi posted dikoreksi melalui reversal/audit, bukan dihapus.
- Zona waktu penguncian User Gudang adalah Asia/Jakarta.
- HPP memakai moving weighted average; biaya angkut tidak termasuk HPP V2.

## Langkah untuk membuka blocker lokal

Jalankan dari checkout repository pada branch ini:

1. Pastikan Docker Engine aktif.
2. Pasang Supabase CLI sesuai panduan resmi dan catat versinya.
3. Jalankan `supabase --help`, `supabase db --help`, dan `supabase migration --help` untuk memastikan sintaks CLI.
4. Jalankan `supabase migration new initial_warehouse_omzet_v2` untuk membuat file migration awal.
5. Implementasikan schema dari `docs/ERD-DATABASE-V2.md`, lalu uji dengan local Supabase sebelum target remote dipilih.
6. Simpan secrets di environment lokal yang diabaikan Git; jangan commit password database, access token, service-role key, atau secret key.

## Referensi

- `docs/REQUIREMENTS-V2.md`
- `docs/ERD-DATABASE-V2.md`
- `docs/MIGRATION-PLAN-V2.md`
- `docs/LEGACY-DATABASE-AUDIT-V2.md`
