import { BarChart3, Boxes, ClipboardList, FileSpreadsheet, PackagePlus, ShieldCheck, Truck } from "lucide-react";
import { requireRole } from "@/lib/auth";
import { AppHeader } from "@/components/app-header";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { AdminReceiptPricing } from "@/components/admin-receipt-pricing";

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
  const db = createAdminSupabaseClient() as any;
  const { data: receipts } = await db
    .from("goods_receipts")
    .select("id,receipt_no,receipt_date")
    .eq("status", "pending_pricing")
    .order("created_at", { ascending: true });

  const receiptIds = (receipts ?? []).map((receipt: any) => receipt.id);
  const [itemsResult, productsResult, unitsResult] = receiptIds.length ? await Promise.all([
    db.from("goods_receipt_items").select("id,receipt_id,product_id,unit_id,quantity,condition").in("receipt_id", receiptIds),
    db.from("products").select("id,sku,name"),
    db.from("units").select("id,code,name"),
  ]) : [{ data: [] }, { data: [] }, { data: [] }];

  const pendingReceipts = (receipts ?? []).map((receipt: any) => ({
    ...receipt,
    items: (itemsResult.data ?? [])
      .filter((item: any) => item.receipt_id === receipt.id)
      .map((item: any) => ({
        id: item.id,
        quantity: item.quantity,
        condition: item.condition,
        product_name: (productsResult.data ?? []).find((product: any) => product.id === item.product_id)?.name ?? "Barang",
        sku: (productsResult.data ?? []).find((product: any) => product.id === item.product_id)?.sku ?? "-",
        unit: (unitsResult.data ?? []).find((unit: any) => unit.id === item.unit_id)?.code ?? "-",
      })),
  }));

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
            <h2 className="info-title">Alur penerimaan barang</h2>
            <p className="info-copy">Gudang mencatat jenis barang, jumlah, dan kondisi. Admin menetapkan harga beli serta harga jual sebelum penerimaan diposting dan stok bertambah. Harga tidak pernah ditampilkan pada akun Gudang.</p>
          </div>
          <div className="info-status"><small>Menunggu harga</small>{pendingReceipts.length} penerimaan</div>
        </section>
        <AdminReceiptPricing receipts={pendingReceipts}/>
        <div className="section-heading admin-module-heading">
          <h2 className="brand section-title">Modul aplikasi</h2>
          <span className="section-meta">Fitur aktif bertahap</span>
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
