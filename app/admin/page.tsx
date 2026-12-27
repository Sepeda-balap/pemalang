import { Boxes, BarChart3, ClipboardList, FileSpreadsheet, PackagePlus, ShieldCheck, Truck } from "lucide-react";
import { requireRole } from "@/lib/auth";
import { AppHeader } from "@/components/app-header";

export const dynamic = "force-dynamic";

const modules = [
  { title: "Master Barang", description: "Produk, kategori, satuan, dan harga.", icon: Boxes },
  { title: "Barang Masuk", description: "Penerimaan, pemeriksaan, dan penetapan harga beli.", icon: PackagePlus },
  { title: "Armada & Transfer", description: "Perpindahan stok gudang ke kendaraan dan antar kendaraan.", icon: Truck },
  { title: "Penjualan & Retur", description: "Penjualan per sales serta retur barang baik dan rusak.", icon: ClipboardList },
  { title: "Dashboard Omzet", description: "Omzet bersih, HPP, dan laba kotor.", icon: BarChart3 },
  { title: "Laporan & Ekspor", description: "Rekap stok dan transaksi untuk Excel.", icon: FileSpreadsheet },
];

export default async function AdminPage() {
  const profile = await requireRole("admin");
  return (
    <>
      <AppHeader name={profile.display_name} roleLabel="Administrator"/>
      <main className="page-wrap app-main">
        <div className="page-heading">
          <div>
            <p className="eyebrow">Ringkasan operasional</p>
            <h1 className="brand page-title">Dashboard Admin</h1>
            <p className="page-description">Kontrol persediaan dan kinerja penjualan dari satu tempat.</p>
          </div>
          <div className="access-pill"><ShieldCheck size={15}/> Akses administrator</div>
        </div>
        <section className="surface info-panel">
          <div>
            <h2 className="info-title">Fondasi aplikasi V2</h2>
            <p className="info-copy">Autentikasi dan pemisahan akses sedang disiapkan. Angka stok dan omzet belum ditampilkan sebelum ledger transaksi serta kebijakan database selesai diuji, agar dashboard tidak menyajikan angka yang keliru.</p>
          </div>
          <div className="info-status"><small>Status</small>Dalam pembangunan</div>
        </section>
        <div className="section-heading">
          <h2 className="brand section-title">Modul aplikasi</h2>
          <span className="section-meta">6 modul inti</span>
        </div>
        <section className="dashboard-grid">
          {modules.map(({title, description, icon: Icon}) => (
            <article key={title} className="surface module-card">
              <div className="module-icon"><Icon size={20}/></div>
              <h3 className="module-title">{title}</h3>
              <p className="module-description">{description}</p>
              <p className="module-state">Tahap implementasi berikutnya</p>
            </article>
          ))}
        </section>
        <p className="page-footnote">Gudang & Omzet V2 · Zona waktu operasional Asia/Jakarta</p>
      </main>
    </>
  );
}
