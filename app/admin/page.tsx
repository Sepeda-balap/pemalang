import { Boxes, ChartNoAxesCombined, ClipboardList, FileSpreadsheet, PackagePlus, ShieldCheck, Truck } from "lucide-react";
import { requireRole } from "@/lib/auth";
import { AppHeader } from "@/components/app-header";

export const dynamic = "force-dynamic";

const modules = [
  { title: "Master Barang", description: "Produk, kategori, satuan, dan harga.", icon: Boxes, state: "Tahap implementasi berikutnya" },
  { title: "Barang Masuk", description: "Penerimaan, pemeriksaan, dan penetapan harga beli.", icon: PackagePlus, state: "Tahap implementasi berikutnya" },
  { title: "Armada & Transfer", description: "Perpindahan stok gudang ke kendaraan dan antar kendaraan.", icon: Truck, state: "Tahap implementasi berikutnya" },
  { title: "Penjualan & Retur", description: "Penjualan per sales serta retur barang baik dan rusak.", icon: ClipboardList, state: "Tahap implementasi berikutnya" },
  { title: "Dashboard Omzet", description: "Omzet bersih, HPP, dan laba kotor.", icon: ChartNoAxesCombined, state: "Tahap implementasi berikutnya" },
  { title: "Laporan & Ekspor", description: "Rekap stok dan transaksi untuk Excel.", icon: FileSpreadsheet, state: "Tahap implementasi berikutnya" },
];

export default async function AdminPage() {
  const profile = await requireRole("admin");
  return (
    <>
      <AppHeader name={profile.display_name} roleLabel="Administrator"/>
      <main className="page-wrap py-8 md:py-10">
        <div className="mb-8 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <p className="mb-2 text-xs font-bold uppercase tracking-[.2em] text-[#176b4b]">Ringkasan operasional</p>
            <h1 className="brand text-3xl font-extrabold tracking-tight md:text-4xl">Dashboard Admin</h1>
            <p className="mt-2 text-sm muted">Kontrol persediaan dan kinerja penjualan dari satu tempat.</p>
          </div>
          <div className="inline-flex items-center gap-2 self-start rounded-full bg-[#e6f2ec] px-3 py-2 text-xs font-bold text-[#176b4b]">
            <ShieldCheck size={15}/> Akses administrator
          </div>
        </div>

        <section className="surface mb-8 overflow-hidden">
          <div className="grid gap-5 p-5 md:grid-cols-[1fr_auto] md:items-center md:p-7">
            <div>
              <p className="text-sm font-bold">Fondasi aplikasi V2</p>
              <p className="mt-1 max-w-2xl text-sm leading-6 muted">Autentikasi dan pemisahan akses sedang disiapkan. Angka stok dan omzet belum ditampilkan sebelum ledger transaksi serta kebijakan database selesai diuji, agar dashboard tidak menyajikan angka yang keliru.</p>
            </div>
            <div className="rounded-xl bg-[#f5f7f6] px-4 py-3 text-sm">
              <div className="text-xs muted">Status</div>
              <div className="mt-1 font-bold text-[#176b4b]">Dalam pembangunan</div>
            </div>
          </div>
        </section>

        <div className="mb-4 flex items-center justify-between">
          <h2 className="brand text-lg font-extrabold">Modul aplikasi</h2>
          <span className="text-xs muted">6 modul inti</span>
        </div>
        <section className="dashboard-grid">
          {modules.map(({title, description, icon: Icon, state}) => (
            <article key={title} className="surface module-card">
              <div className="module-icon"><Icon size={20}/></div>
              <h3 className="mt-4 text-base font-bold">{title}</h3>
              <p className="mt-1 text-sm leading-5 muted">{description}</p>
              <p className="mt-4 text-[11px] font-semibold uppercase tracking-wide text-[#9a6b2d]">{state}</p>
            </article>
          ))}
        </section>
        <p className="mt-8 text-center text-xs muted">Gudang & Omzet V2 · Zona waktu operasional Asia/Jakarta</p>
      </main>
    </>
  );
}
