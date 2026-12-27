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
      <main className="page-wrap py-8 md:py-10">
        <div className="mb-8">
          <p className="mb-2 text-xs font-bold uppercase tracking-[.2em] text-[#176b4b]">Area kerja gudang</p>
          <h1 className="brand text-3xl font-extrabold tracking-tight md:text-4xl">Halo, {profile.display_name}</h1>
          <p className="mt-2 text-sm muted">Catat pergerakan barang dengan cepat melalui ponsel atau komputer.</p>
        </div>

        <section className="surface mb-7 flex items-start gap-4 p-5 md:p-6">
          <div className="module-icon shrink-0"><ShieldCheck size={21}/></div>
          <div>
            <h2 className="font-bold">Akses Gudang terbatas</h2>
            <p className="mt-1 text-sm leading-6 muted">Halaman ini dirancang hanya untuk data barang, jumlah, kondisi, dan lokasi. Harga beli, harga jual, HPP, omzet, serta laba tidak ditampilkan kepada akun Gudang.</p>
          </div>
        </section>

        <h2 className="brand mb-4 text-lg font-extrabold">Aktivitas gudang</h2>
        <section className="dashboard-grid">
          {tasks.map(({title, description, icon: Icon}) => (
            <article key={title} className="surface module-card">
              <div className="module-icon"><Icon size={20}/></div>
              <h3 className="mt-4 text-base font-bold">{title}</h3>
              <p className="mt-1 text-sm leading-5 muted">{description}</p>
              <p className="mt-4 text-[11px] font-semibold uppercase tracking-wide text-[#9a6b2d]">Form transaksi sedang disiapkan</p>
            </article>
          ))}
        </section>
        <p className="mt-8 text-center text-xs muted">Input transaksi menggunakan tanggal WIB; transaksi hari sebelumnya tidak dapat diedit oleh akun Gudang.</p>
      </main>
    </>
  );
}
