import { notFound } from "next/navigation";
import OperationsModule from "@/modules/inventory/OperationsModule";
import FinanceWorkspace from "@/modules/finance/FinanceWorkspace";
import PayrollWorkspace from "@/modules/payroll/PayrollWorkspace";
import OpeningStockWorkspace from "@/modules/inventory/OpeningStockWorkspace";
import GiftIssueWorkspace from "@/modules/inventory/GiftIssueWorkspace";

const modules = {
  produk: "products",
  stok: "stock",
  lokasi: "locations",
  penerimaan: "receipts",
  "penerimaan-harga": "pricing",
  penjualan: "sales",
  distribusi: "transfers",
  retur: "returns",
} as const;

export default async function AdminModulePage({ params }: { params: Promise<{ module: string }> }) {
  const { module } = await params;
  const moduleKey = modules[module as keyof typeof modules];
  const isFinance = module === "keuangan";
  const isPayroll = module === "karyawan";
  const isOpeningStock = module === "stok-awal";
  const isGifts = module === "hadiah";
  if (!moduleKey && !isFinance && !isPayroll && !isOpeningStock && !isGifts) notFound();
  return <div className="shell"><aside className="sidebar">
    <a className="brand" href="/admin"><div className="brand-mark">SB</div><div className="brand-copy"><div className="brand-name">TEH SEPEDA BALAP</div><div className="brand-sub">ADMIN CONTROL CENTER</div></div></a>
    <div><div className="nav-label">MANAJEMEN UTAMA</div><nav className="nav">
      <a href="/admin">⌂　Ringkasan</a><a href="/admin/produk">▦　Master Produk</a><a href="/admin/stok">▤　Persediaan</a><a href="/admin/lokasi">⌖　Lokasi & Toko</a><a href="/admin/penerimaan">⇩　Penerimaan Barang</a><a href="/admin/penerimaan-harga">＄　Validasi Harga</a><a href="/admin/distribusi">⇄　Distribusi Toko</a><a href="/admin/penjualan">▣　Penjualan Konsinyasi</a><a href="/admin/retur">↩　Retur Barang</a><a href="/admin/stok-awal">▣　Saldo Awal</a><a href="/admin/hadiah">♧　Hadiah & Promosi</a><a href="/admin/karyawan">♙　Karyawan & Payroll</a><a href="/admin/keuangan">＄　Keuangan</a><a href="/admin/pengguna">♙　Pengguna Gudang</a>
    </nav></div><div className="sidebar-foot">Admin · akses penuh terhadap operasional dan informasi keuangan.</div><a className="logout-btn" href="/admin">← Kembali ke dashboard</a>
  </aside>{isFinance ? <FinanceWorkspace/> : isPayroll ? <PayrollWorkspace/> : isOpeningStock ? <OpeningStockWorkspace/> : isGifts ? <GiftIssueWorkspace/> : <OperationsModule role="admin" moduleKey={moduleKey!}/>}</div>;
}
