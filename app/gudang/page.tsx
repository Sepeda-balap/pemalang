import { ShieldCheck } from "lucide-react";
import { requireRole } from "@/lib/auth";
import { AppHeader } from "@/components/app-header";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { WarehouseOperations } from "@/components/warehouse-operations";
import { WarehouseSalesReturns } from "@/components/warehouse-sales-returns";
import { TransactionList } from "@/components/transaction-list";

export const dynamic = "force-dynamic";

function jakartaDate() {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Jakarta", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date());
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}

function quantity(value: number) {
  return new Intl.NumberFormat("id-ID", { maximumFractionDigits: 3 }).format(value);
}

export default async function WarehousePage() {
  const profile = await requireRole("warehouse");
  const db = createAdminSupabaseClient();
  const [productsResult, unitsResult, categoriesResult, conversionsResult, locationsResult, centralResult, transfersResult, receiptsHistoryResult, returnsHistoryResult] = await Promise.all([
    db.from("products").select("id,sku,name,category_id,base_unit_id").eq("is_active", true).order("name"),
    db.from("units").select("id,code,name").eq("is_active", true).order("name"),
    db.from("product_categories").select("id,name").eq("is_active", true).order("name"),
    db.from("product_unit_conversions").select("id,product_id,unit_id,factor_to_base").eq("is_active", true),
    db.from("stock_locations").select("id,name,location_type").eq("is_active", true).in("location_type", ["vehicle", "salesperson"]).order("name"),
    db.from("stock_locations").select("id").eq("is_active", true).eq("location_type", "central_warehouse").maybeSingle(),
    db.from("stock_transfers").select("id,transfer_no,transfer_date,status,destination_location_id").order("created_at", { ascending: false }).limit(30),
    db.from("goods_receipts").select("id,receipt_no,receipt_date,status").order("receipt_date", { ascending: false }).limit(30),
    db.from("stock_returns").select("id,return_no,return_date,status").order("return_date", { ascending: false }).limit(30),
  ]);
  const unitById = new Map((unitsResult.data ?? []).map((unit) => [unit.id, unit]));
  const categoryById = new Map((categoriesResult.data ?? []).map((category) => [category.id, category.name]));
  const products = (productsResult.data ?? []).map((product) => {
    const baseUnit = unitById.get(product.base_unit_id);
    const unitOptions = [
      ...(baseUnit ? [{ id: baseUnit.id, code: baseUnit.code, name: baseUnit.name, factor: 1 }] : []),
      ...(conversionsResult.data ?? [])
        .filter((conversion) => conversion.product_id === product.id)
        .map((conversion) => {
          const unit = unitById.get(conversion.unit_id);
          return unit ? { id: unit.id, code: unit.code, name: unit.name, factor: Number(conversion.factor_to_base) } : null;
        })
        .filter((unit): unit is { id: string; code: string; name: string; factor: number } => unit !== null),
    ];
    return { ...product, unit: baseUnit?.code ?? "unit", category_name: (product.category_id ? categoryById.get(product.category_id) : undefined) ?? "Tanpa kategori", unit_options: unitOptions };
  });
  const destinations = locationsResult.data ?? [];
  const destinationById = new Map(destinations.map((location) => [location.id, location.name]));
  const pendingTransfers = (transfersResult.data ?? []).filter((transfer) => transfer.status === "dispatched").map((transfer) => ({
    id: transfer.id,
    transfer_no: transfer.transfer_no,
    transfer_date: transfer.transfer_date,
    destination_name: destinationById.get(transfer.destination_location_id) ?? "Lokasi tujuan",
  }));

  const allStockLocations = centralResult.data
    ? [{ id: centralResult.data.id, name: "Gudang Pusat", location_type: "central_warehouse" }, ...destinations]
    : [];
  const { data: movements } = allStockLocations.length > 0
    ? await db.from("inventory_movements")
        .select("stock_location_id,product_id,quantity_delta_base,stock_condition")
        .in("stock_location_id", allStockLocations.map((location) => location.id))
    : { data: [] };
  const stockByLocationProduct = new Map<string, { good: number; nonSellable: number }>();
  for (const movement of movements ?? []) {
    const key = movement.stock_location_id + ":" + movement.product_id;
    const current = stockByLocationProduct.get(key) ?? { good: 0, nonSellable: 0 };
    if (movement.stock_condition === "good") current.good += Number(movement.quantity_delta_base);
    else current.nonSellable += Number(movement.quantity_delta_base);
    stockByLocationProduct.set(key, current);
  }
  const transactionRows = [
    ...(receiptsHistoryResult.data ?? []).map((row) => ({ id: row.id, type: "Barang masuk", number: row.receipt_no, date: row.receipt_date, status: row.status, detail: "Penerimaan" })),
    ...(transfersResult.data ?? []).map((row) => ({ id: row.id, type: "Transfer stok", number: row.transfer_no, date: row.transfer_date, status: row.status, detail: destinationById.get(row.destination_location_id) ?? "Perpindahan lokasi" })),
    ...(returnsHistoryResult.data ?? []).map((row) => ({ id: row.id, type: "Retur", number: row.return_no, date: row.return_date, status: row.status, detail: "Pengembalian barang" })),
  ].sort((left, right) => right.date.localeCompare(left.date)).slice(0, 50);

  const stockRows = allStockLocations.flatMap((location) => products.map((product) => ({
    location_id: location.id,
    location_name: location.name,
    product_id: product.id,
    good: stockByLocationProduct.get(location.id + ":" + product.id)?.good ?? 0,
    nonSellable: stockByLocationProduct.get(location.id + ":" + product.id)?.nonSellable ?? 0,
  })));

  return (
    <>
      <AppHeader name={profile.display_name} roleLabel="Operasional Gudang"/>
      <main className="page-wrap app-main">
        <div className="page-heading">
          <div>
            <p className="eyebrow">Area kerja gudang</p>
            <h1 className="brand page-title">Transaksi Gudang</h1>
            <p className="page-description">Catat barang masuk, perpindahan stok, dan retur harian.</p>
          </div>
        </div>
        <TransactionList rows={transactionRows}/>
        <section className="surface info-panel warehouse-access-panel">
          <div className="warehouse-access-copy">
            <div className="module-icon"><ShieldCheck size={21}/></div>
            <div>
              <h2 className="info-title">Akses Gudang terbatas</h2>
              <p className="info-copy">Akun Gudang hanya dapat mengelola jenis barang, jumlah, kondisi, dan lokasi. Harga beli, harga jual, HPP, omzet, serta laba tidak tersedia di halaman ini.</p>
            </div>
          </div>
        </section>
        {centralResult.data ? (
          <>
            <section className="surface stock-overview">
              <div className="section-heading">
                <div><h2 className="brand section-title">Stok per lokasi</h2><p className="stock-caption">Saldo baik dan rusak/reject di gudang pusat, kendaraan, dan lokasi sales.</p></div>
                <span className="section-meta">{products.length} jenis barang</span>
              </div>
              {products.length === 0 ? <p className="empty-state">Master barang belum tersedia. Admin perlu menambahkan produk terlebih dahulu.</p> : (
                <div className="stock-table-wrap">
                  <table className="stock-table">
                    <thead><tr><th>Lokasi</th><th>Barang</th><th>Stok baik</th><th>Rusak / reject</th></tr></thead>
                    <tbody>{stockRows.map((stock) => {
                      const product = products.find((item) => item.id === stock.product_id);
                      if (!product) return null;
                      return <tr key={stock.location_id + ":" + stock.product_id}><td>{stock.location_name}</td><td><strong>{product.name}</strong><span>{product.sku}</span></td><td>{quantity(stock.good)} {product.unit}</td><td>{quantity(stock.nonSellable)} {product.unit}</td></tr>;
                    })}</tbody>
                  </table>
                </div>
              )}
            </section>
            <WarehouseOperations
              products={products}
              sourceLocations={[{ id: centralResult.data.id, name: "Gudang Pusat", location_type: "central_warehouse" }, ...destinations.filter((location) => location.location_type === "vehicle")]}
              destinations={destinations}
              pendingTransfers={pendingTransfers}
              today={jakartaDate()}
              centralWarehouseId={centralResult.data.id}
            />
            <WarehouseSalesReturns
              products={products}
              locations={destinations}
              today={jakartaDate()}
              centralWarehouseId={centralResult.data.id}
            />
          </>
        ) : (
          <section className="surface operation-card"><p className="empty-state">Lokasi gudang pusat belum dibuat. Admin perlu menyiapkan lokasi gudang sebelum transaksi dapat dilakukan.</p></section>
        )}
        <nav className="transaction-action-bar" aria-label="Tambah transaksi">
          <details className="transaction-add-menu">
            <summary>+ Tambah Transaksi</summary>
            <div className="transaction-add-options">
              <a href="#barang-masuk">Barang Masuk · Penerimaan</a>
              <a href="#barang-keluar">Barang Keluar · Transfer Stok</a>
            </div>
          </details>
        </nav>
        <p className="page-footnote">Tanggal transaksi menggunakan zona waktu WIB. Transaksi akun Gudang dibatasi pada tanggal kalender berjalan.</p>
      </main>
    </>
  );
}
