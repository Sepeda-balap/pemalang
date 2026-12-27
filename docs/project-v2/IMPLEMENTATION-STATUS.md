# Implementation Status — V2

Tanggal pembaruan: 2026-12-27

## Status ringkas
**Fondasi database V2, autentikasi, dan kebijakan baca dasar sudah ada di GitHub. Aplikasi belum siap operasional: RPC transaksi, UI transaksi, dan uji end-to-end masih harus diselesaikan.**

| Area | Status | Catatan |
|---|---|---|
| Repository / branch | Tersinkron | Branch kerja redesign/warehouse-omzet-v2; migration keamanan dibuat pada commit 48db577 |
| Supabase lokal | Selesai lokal | Docker stack berjalan menurut verifikasi terminal pengguna |
| Supabase project config | Selesai | supabase/config.toml mengarah ke project V2 apxewtuwkpclsbqkyies |
| Migration awal V2 | Tersinkron | 20261227124248_initial_warehouse_omzet_v2.sql |
| Migration keamanan V2 | Ditulis di GitHub | 20261227134733_v2_security_and_access.sql; belum diuji pada database lokal |
| RLS | Disiapkan | Policy baca hanya untuk profil aktif; seluruh tabel tetap memakai RLS |
| Grants | Disiapkan | Client authenticated hanya SELECT pada tabel operasional; tidak ada direct write |
| Privasi finansial | Dipertahankan | Harga, HPP, penjualan, saldo biaya, dan audit privat tidak diberi akses tabel ke client |
| RPC transaksi bisnis | Belum | Seluruh mutasi bisnis harus dibuat sebagai RPC terotorisasi dan atomik |
| Database TypeScript | Tersinkron | types/database.ts |
| Supabase browser/server client | Ada | Cookie SSR client menggunakan @supabase/ssr |
| Login dan session middleware | Implementasi awal | Cookie session dan validasi identitas; lint, typecheck, dan production build lolos pada checkout lokal pengguna |
| Profile / role guard | Implementasi awal | Role dibaca dari public.profiles melalui server-only secret client; bukan dari user_metadata |
| Halaman Admin / Gudang | Kerangka awal | Responsif; modul masih placeholder, belum terhubung ke transaksi |
| Master data dan transaksi | Belum | Menunggu RPC dan UI |
| Dashboard/laporan/ekspor | Belum | Belum ada angka bisnis; tidak menampilkan data contoh palsu |
| Lint / typecheck / production build | Lolos lokal | Dikonfirmasi pengguna setelah sinkronisasi commit 4304fc5 pada 2026-12-27 |
| Uji migration dan RLS lokal | Menunggu | Harus dijalankan dengan Supabase lokal; remote tidak disentuh |
| Trial autentikasi dan transaksi end-to-end | Belum | Belum diuji dengan akun dan data lokal |
| Deployment produksi | Belum | Supabase remote tidak disentuh |

## Lingkungan
- Repository: Sepeda-balap/pemalang
- Branch kerja: redesign/warehouse-omzet-v2
- Supabase project: pemalang-v2 (ref apxewtuwkpclsbqkyies)
- PostgreSQL 17; Supabase CLI 3.8.0; Docker Engine 29.10.2.
- Migration awal: supabase/migrations/20261227124248_initial_warehouse_omzet_v2.sql.
- Migration keamanan: supabase/migrations/20261227134733_v2_security_and_access.sql.
- Generated types: types/database.ts.
- Remote migration: belum dilakukan.

## Keamanan yang wajib dipertahankan
- Role berasal dari public.profiles, bukan user_metadata.
- Secret key hanya di server runtime; tidak boleh memakai prefix NEXT_PUBLIC_.
- Harga beli, harga jual, HPP, omzet, dan laba hanya dapat diakses admin.
- User Gudang hanya melihat data kuantitas, kondisi, dan lokasi.
- Client tidak mendapat direct write ke tabel transaksi, ledger, atau finansial. Mutasi harus melalui RPC terotorisasi dan atomik.
- Helper RLS berada di schema private, memakai SECURITY DEFINER dengan search_path kosong, hanya mengembalikan boolean, dan hanya dapat dieksekusi role authenticated.
- Semua batas edit harian menggunakan tanggal kalender Asia/Jakarta.
- Transaksi posted dikoreksi melalui reversal/audit, bukan dihapus.
- Jangan menjalankan migration ke Supabase remote sebelum seluruh uji lokal lulus dan pengguna menyetujui.

## Langkah aktif berikutnya
1. Tarik migration keamanan terbaru ke checkout lokal.
2. Terapkan dan uji migration pada Supabase lokal; periksa grants, RLS, dan isolasi finansial untuk role anon/authenticated.
3. Implementasikan RPC transaksi bisnis: penerimaan dan penetapan harga, transfer kendaraan, retur, penjualan, HPP moving weighted average, reversal, dan audit.
4. Implementasikan UI Gudang dan Admin yang responsif.
5. Jalankan trial end-to-end di Supabase lokal.
6. Minta persetujuan eksplisit sebelum menyentuh Supabase remote atau deployment produksi.
