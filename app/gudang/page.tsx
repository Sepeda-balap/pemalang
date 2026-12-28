import { requireRole } from "@/lib/auth";
import { AppHeader } from "@/components/app-header";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { WarehouseOperations } from "@/components/warehouse-operations";
import { WarehouseSalesReturns } from "@/components/warehouse-sales-returns";
import { TransactionList } from "@/components/transaction-list";
import { FloatingWorkspace } from "@/components/floating-workspace";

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
  const [productsResult, unitsResult, categoriesResult, conversionsResult, locationsResult, centralResult, transfersResult, receiptsHistoryResult, returnsHistoryResult, suppliersResult] = await Promise.all([
    db.from("products").select("id,sku,name,category_id,base_unit_id").eq("is_active", true).order("name"),
    db.from("units").select("id,code,name").eq("is_active", true).order("name"),
    db.from("product_categories").select("id,name").eq("is_active", true).order("name"),
    db.from("product_unit_conversions").select("id,product_id,unit_id,factor_to_base").eq("is_active", true),
    db.from("stock_locations").select("id,name,location_type").eq("is_active", true).in("location_type", ["vehicle", "salesperson"]).order("name"),
    db.from("stock_locations").select("id").eq("is_active", true).eq("location_type", "central_warehouse").maybeSingle(),
    db.from("stock_transfers").select("id,transfer_no,transfer_type,source_location_id,destination_location_id,transfer_date,notes,status,stock_transfer_items(id,product_id,unit_id,quantity)").order("created_at", { ascending: false }).limit(30),
    db.from("goods_receipts").select("id,receipt_no,receipt_date,status,supplier_id,notes").order("receipt_date", { ascending: false }).limit(30),
    db.from("stock_returns").select("id,return_no,return_date,status,source_location_id,destination_location_id,notes,stock_return_items(id,product_id,unit_id,quantity,condition,notes)").order("return_date", { ascending: false }).limit(30),
    db.from("suppliers").select("id,name").eq("is_active", true).order("name"),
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
  const editableTransfers = (transfersResult.data ?? []).map((row) => ({
    id: row.id,
    transfer_no: row.transfer_no,
    transfer_type: row.transfer_type,
    source_location_id: row.source_location_id,
    destination_location_id: row.destination_location_id,
    transfer_date: row.transfer_date,
    notes: row.notes,
    status: row.status,
    items: (row.stock_transfer_items ?? []).map((item) => ({
      id: item.id, product_id: item.product_id, unit_id: item.unit_id, quantity: Number(item.quantity),
    })),
  }));
  const pendingReceiptRows = (receiptsHistoryResult.data ?? []).filter((row) => row.status === "pending_pricing");
  const pendingReceiptIds = pendingReceiptRows.map((row) => row.id);
  const { data: pendingReceiptItemsData } = pendingReceiptIds.length > 0
    ? await db.from("goods_receipt_items").select("id,receipt_id,product_id,unit_id,quantity,condition,notes").in("receipt_id", pendingReceiptIds)
    : { data: [] };
  const editableReceipts = pendingReceiptRows.map((receipt) => ({
    id: receipt.id,
    receipt_no: receipt.receipt_no,
    supplier_id: receipt.supplier_id,
    receipt_date: receipt.receipt_date,
    notes: receipt.notes,
    status: receipt.status,
    items: (pendingReceiptItemsData ?? []).filter((item) => item.receipt_id === receipt.id).map((item) => ({
      id: item.id, product_id: item.product_id, unit_id: item.unit_id,
      quantity: Number(item.quantity), condition: item.condition, notes: item.notes,
    })),
  }));
  const editableReturns = (returnsHistoryResult.data ?? []).map((row) => ({
    id: row.id,
    return_no: row.return_no,
    source_location_id: row.source_location_id,
    destination_location_id: row.destination_location_id,
    return_date: row.return_date,
    notes: row.notes,
    status: row.status,
    items: (row.stock_return_items ?? []).map((item) => ({
      id: item.id, product_id: item.product_id, unit_id: item.unit_id,
      quantity: Number(item.quantity), condition: item.condition, notes: item.notes,
    })),
  }));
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
            <h1 className="brand page-title">Dashboard Gudang</h1>
            <p className="page-description">Pantau total persediaan dan aktivitas stok.</p>
          </div>
        </div>
        <TransactionList
          rows={transactionRows}
          editableTransfers={editableTransfers}
          editableReceipts={editableReceipts}
          editableReturns={editableReturns}
          products={products}
          suppliers={suppliersResult.data ?? []}
          locations={centralResult.data ? [{ id: centralResult.data.id, name: "Gudang Pusat", location_type: "central_warehouse" }, ...destinations] : destinations}
          today={jakartaDate()}
        />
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
            <div id="input-transaksi">
            <FloatingWorkspace title="Input Transaksi Gudang" buttonLabel="Input Transaksi" workspaceId="input-transaksi" hideTrigger>
              <WarehouseOperations
                products={products}
                sourceLocations={[{ id: centralResult.data.id, name: "Gudang Pusat", location_type: "central_warehouse" }, ...destinations.filter((location) => location.location_type === "vehicle")]}
                destinations={destinations}
                today={jakartaDate()}
                centralWarehouseId={centralResult.data.id}
              />
              <WarehouseSalesReturns
                products={products}
                locations={destinations}
                today={jakartaDate()}
                centralWarehouseId={centralResult.data.id}
              />
            </FloatingWorkspace>
            </div>
          </>
        ) : (
          <section className="surface operation-card"><p className="empty-state">Lokasi gudang pusat belum dibuat. Admin perlu menyiapkan lokasi gudang sebelum transaksi dapat dilakukan.</p></section>
        )}

        <p className="page-footnote">Tanggal transaksi menggunakan zona waktu WIB.</p>
      </main>
    </>
  );
}
