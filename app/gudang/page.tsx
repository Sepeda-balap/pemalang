import { ArrowDownToLine, ArrowLeftRight, ClipboardCheck, Package, ShieldCheck } from "lucide-react";
import { requireRole } from "@/lib/auth";
import { AppHeader } from "@/components/app-header";

export const dynamic = "force-dynamic";

const tasks = [
  { title: "Penerimaan barang", description: "Catat jenis barang dan jumlah yang diterima.", icon: ArrowDownToLine },
  { title: "Transfer kendaraan", description: "Catat barang yang keluar gudang menuju mobil.", icon: ArrowLeftRight },
  { title: "Retur barang", description: "Pisahkan barang kembali yang baik dan yang rusak.", icon: ClipboardCheck },
  { title: "Lihat persediaan", description: "Pantau jumlah stok tanpa informasi harga.", icon: Package },
];

export default async function WarehousePage() {
  const profile = await requireRole("warehouse");
  return (
    <>
      <AppHeader name={profile.display_name} roleLabel="Operasional Gudang"/>
      <main className="page-wrap app-main">
        <div className="page-heading">
          <div>
            <p className="eyebrow">Area kerja gudang</p>
            <h1 className="brand page-title">Halo, {profile.display_name}</h1>
            <p className="page-description">Catat pergerakan barang dengan cepat melalui ponsel atau komputer.</p>
          </div>
        </div>
        <section className="surface info-panel" style={{gridTemplateColumns:"1fr",marginBottom:26}}>
          <div style={{display:"flex",alignItems:"flex-start",gap:16}}>
            <div className="module-icon"><ShieldCheck size={21}/></div>
            <div>
              <h2 className="info-title">Akses Gudang terbatas</h2>
              <p className="info-copy">Halaman ini dirancang hanya untuk data barang, jumlah, kondisi, dan lokasi. Harga beli, harga jual, HPP, omzet, serta laba tidak ditampilkan kepada akun Gudang.</p>
            </div>
          </div>
        </section>
        <h2 className="brand section-title" style={{marginBottom:14}}>Aktivitas gudang</h2>
        <section className="dashboard-grid">
          {tasks.map(({title, description, icon: Icon}) => (
            <article key={title} className="surface module-card">
              <div className="module-icon"><Icon size={20}/></div>
              <h3 className="module-title">{title}</h3>
              <p className="module-description">{description}</p>
              <p className="module-state">Form transaksi sedang disiapkan</p>
            </article>
          ))}
        </section>
        <p className="page-footnote">Input transaksi menggunakan tanggal WIB; transaksi hari sebelumnya tidak dapat diedit oleh akun Gudang.</p>
      </main>
    </>
  );
}
