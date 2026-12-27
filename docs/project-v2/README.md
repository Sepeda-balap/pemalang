# Warehouse & Omzet V2

Dokumentasi ini adalah pusat acuan aktif (Single Source of Truth) untuk pembangunan ulang aplikasi Gudang & Omzet V2.

## Dokumen utama
- [Konteks dan keputusan proyek](PROJECT-CONTEXT.md)
- [Roadmap implementasi](IMPLEMENTATION-ROADMAP.md)
- [Status implementasi](IMPLEMENTATION-STATUS.md)

## Aturan kerja
1. Periksa branch dan kondisi repository sebelum mengubah kode.
2. Perubahan kebutuhan/arsitektur harus dicatat di direktori ini.
3. Setiap perubahan kode dan migration harus disertai catatan hasil pemeriksaan.
4. Jangan menjalankan migration ke Supabase produksi tanpa persetujuan eksplisit.
5. Rahasia hanya di environment lokal/hosting; jangan pernah commit secret.
6. Dokumen V2 ini mengungguli dokumen V1 yang masih tersisa di root `docs/`.
