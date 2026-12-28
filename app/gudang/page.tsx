import { ShieldCheck } from "lucide-react";
import { requireRole } from "@/lib/auth";
import { AppHeader } from "@/components/app-header";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { WarehouseOperations } from "@/components/warehouse-operations";
import { WarehouseSalesReturns } from "@/components/warehouse-sales-returns";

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
  const [productsResult, unitsResult, locationsResult, centralResult, transfersResult] = await Promise.all([
    db.from("products").select("id,sku,name,base_unit_id").eq("is_active", true).order("name"),
    db.from("units").select("id,code,name").eq("is_active", true).order("name"),
    db.from("stock_locations").select("id,name,location_type").eq("is_active", true).in("location_type", ["vehicle", "salesperson"]).order("name"),
    db.from("stock_locations").select("id").eq("is_active", true).eq("location_type", "central_warehouse").maybeSingle(),
    db.from("stock_transfers").select("id,transfer_no,transfer_date,destination_location_id").eq("status", "dispatched").order("created_at", { ascending: false }),
  ]);
  const unitById = new Map((unitsResult.data ?? []).map((unit) => [unit.id, unit.code]));
  const products = (productsResult.data ?? []).map((product) => ({
    ...product,
    unit: unitById.get(product.base_unit_id) ?? "unit",
  }));
  const destinations = locationsResult.data ?? [];
  const destinationById = new Map(destinations.map((location) => [location.id, location.name]));
  const pendingTransfers = (transfersResult.data ?? []).map((transfer) => ({
    id: transfer.id,
    transfer_no: transfer.transfer_no,
    transfer_date: transfer.transfer_date,
    destination_name: destinationById.get(transfer.destination_location_id) ?? "Lokasi tujuan",
  }));

  let stockRows: { product_id: string; good: number; nonSellable: number }[] = [];
  if (centralResult.data) {
    const { data: movements } = await db
      .from("inventory_movements")
      .select("product_id,quantity_delta_base,stock_condition")
      .eq("stock_location_id", centralResult.data.id);
    const stockByProduct = new Map<string, { good: number; nonSellable: number }>();
    for (const movement of movements ?? []) {
      const current = stockByProduct.get(movement.product_id) ?? { good: 0, nonSellable: 0 };
      if (movement.stock_condition === "good") current.good += Number(movement.quantity_delta_base);
      else current.nonSellable += Number(movement.quantity_delta_base);
      stockByProduct.set(movement.product_id, current);
    }
    stockRows = products.map((product) => ({
      product_id: product.id,
      good: stockByProduct.get(product.id)?.good ?? 0,
      nonSellable: stockByProduct.get(product.id)?.nonSellable ?? 0,
    }));
  }

  return (
    <>
      <AppHeader name={profile.display_name} roleLabel="Operasional Gudang"/>
      <main className="page-wrap app-main">
        <div className="page-heading">
          <div>
            <p className="eyebrow">Area kerja gudang</p>
            <h1 className="brand page-title">Halo, {profile.display_name}</h1>
            <p className="page-description">Pantau jumlah stok, catat penerimaan, dan pindahkan barang melalui ponsel atau komputer.</p>
          </div>
        </div>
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
                <div><h2 className="brand section-title">Stok gudang pusat</h2><p className="stock-caption">Jumlah berdasarkan riwayat pergerakan barang.</p></div>
                <span className="section-meta">{products.length} jenis barang</span>
              </div>
              {products.length === 0 ? <p className="empty-state">Master barang belum tersedia. Admin perlu menambahkan produk terlebih dahulu.</p> : (
                <div className="stock-table-wrap">
                  <table className="stock-table">
                    <thead><tr><th>Barang</th><th>Stok baik</th><th>Rusak / reject</th></tr></thead>
                    <tbody>{products.map((product) => {
                      const stock = stockRows.find((row) => row.product_id === product.id);
                      return <tr key={product.id}><td><strong>{product.name}</strong><span>{product.sku}</span></td><td>{quantity(stock?.good ?? 0)} {product.unit}</td><td>{quantity(stock?.nonSellable ?? 0)} {product.unit}</td></tr>;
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
        <p className="page-footnote">Tanggal transaksi menggunakan zona waktu WIB. Transaksi akun Gudang dibatasi pada tanggal kalender berjalan.</p>
      </main>
    </>
  );
}
