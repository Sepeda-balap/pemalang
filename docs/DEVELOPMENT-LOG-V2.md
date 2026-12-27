# Development Log - Warehouse Omzet V2

Dokumen ini adalah catatan kronologis pembangunan aplikasi.
Repository menjadi sumber kebenaran utama, bukan riwayat percakapan.

## Aturan pencatatan

Setiap pekerjaan harus mencatat:
- Tanggal dan tujuan pekerjaan.
- Framework, library, CLI, dan versi yang digunakan.
- File yang dibuat atau diubah.
- Perintah yang dijalankan.
- Hasil pengujian: PASS atau FAIL.
- Error, penyebab, solusi, dan hasil pengujian ulang.
- Keputusan teknis dan konsekuensinya.
- Status pekerjaan dan langkah berikutnya.

Jangan mengulang instalasi atau pengujian yang sudah berhasil
tanpa alasan teknis yang jelas.

## 2026-12-27 - Persiapan fondasi V2

### Lingkungan dan framework

- OS: Arch Linux.
- Framework: Next.js 15.5.31.
- UI: React 19.
- Bahasa: TypeScript.
- Database: Supabase PostgreSQL 17.
- Target deployment: Cloudflare Pages, menunggu validasi kompatibilitas.
- Supabase CLI: 3.8.0, dipasang sebagai devDependency.
- Docker Engine: 29.10.2.
- Repository: /home/ivo/Projects/pemalang.
- Branch: redesign/warehouse-omzet-v2.
- Supabase project: pemalang-v2.
- Supabase project ref: apxewtuwkpclsbqkyies.

### Hasil pekerjaan dan pengujian

| Pekerjaan/Pengujian | Hasil | Catatan |
|---|---|---|
| Supabase CLI version | PASS | Versi 3.8.0 |
| Docker service | PASS | Berjalan setelah reboot |
| Docker hello-world | PASS | Container berhasil dijalankan |
| Migration V2 dibuat | PASS | File awal berhasil dibuat |
| Supabase status | BLOCKED | Project belum linked; akses Docker socket ditolak untuk user saat ini |

### Migration aktif

- `supabase/migrations/20261227124248_initial_warehouse_omzet_v2.sql`

Migration lama telah dipindahkan ke `supabase/legacy/` dan tidak digunakan
sebagai migration aktif V2.

### Struktur aplikasi yang ditemukan

- `app/admin`
- `app/api`
- `app/gudang`
- `app/login`
- `lib/supabase`
- `modules/finance`
- `modules/inventory`
- `modules/payroll`
- `types`

Keberadaan direktori lama tidak otomatis berarti fitur tersebut termasuk
ruang lingkup V2. Scope tetap mengikuti REQUIREMENTS-V2.md.

### Keputusan

- Menggunakan modular monolith.
- Fokus pada operasional gudang, perpindahan stok, retur, penjualan,
  omzet, dashboard, laporan, dan keamanan akses.
- Payroll dan pembukuan umum tidak termasuk ruang lingkup aplikasi V2.
- Migration lama hanya diarsipkan, bukan dijalankan ulang.
- Tidak menerapkan perubahan database ke Supabase remote sebelum
  pengujian lokal lulus dan ada persetujuan.

### Status

- Fondasi perangkat pengembangan: sebagian besar siap.
- Migration awal: sudah dibuat, belum diisi SQL.
- Database lokal: belum dijalankan.
- Database remote: belum diubah.
- Implementasi aplikasi end-to-end: belum selesai.

