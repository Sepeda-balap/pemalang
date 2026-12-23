import { notFound } from "next/navigation";
import OperationsModule from "@/modules/inventory/OperationsModule";

const modules = {
  "barang-masuk": "receipts",
  "barang-keluar": "transfers",
  retur: "returns",
  stok: "stock",
  riwayat: "history",
} as const;

export default async function WarehouseModulePage({ params }: { params: Promise<{ module: string }> }) {
  const { module } = await params;
  const moduleKey = modules[module as keyof typeof modules];
  if (!moduleKey) notFound();
  return <div className="shell"><aside className="sidebar">
    <a className="brand" href="/gudang"><div className="brand-mark">SB</div><div className="brand-copy"><div className="brand-name">TEH SEPEDA BALAP</div><div className="brand-sub">WAREHOUSE PORTAL</div></div></a>
    <div><div className="nav-label">PERGUDANGAN</div><nav className="nav">
      <a href="/gudang">⌂　Ringkasan</a><a href="/gudang/barang-masuk">＋　Barang Masuk</a><a href="/gudang/barang-keluar">⇧　Kirim ke Toko</a><a href="/gudang/retur">↩　Retur Toko</a><a href="/gudang/stok">▤　Stok Gudang</a><a href="/gudang/riwayat">▧　Riwayat Aktivitas</a>
    </nav></div><div className="sidebar-foot">Petugas gudang hanya melihat produk, jumlah, lokasi, dan kondisi barang.</div><a className="logout-btn" href="/gudang">← Kembali ke dashboard</a>
  </aside><OperationsModule role="warehouse" moduleKey={moduleKey}/></div>;
}
