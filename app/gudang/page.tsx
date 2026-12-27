import { ShieldCheck } from "lucide-react";
import { requireRole } from "@/lib/auth";
import { AppHeader } from "@/components/app-header";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { WarehouseOperations } from "@/components/warehouse-operations";

export const dynamic = "force-dynamic";

function jakartaDate() {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Jakarta", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date());
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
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

  return (
    <>
      <AppHeader name={profile.display_name} roleLabel="Operasional Gudang"/>
      <main className="page-wrap app-main">
        <div className="page-heading">
          <div>
            <p className="eyebrow">Area kerja gudang</p>
            <h1 className="brand page-title">Halo, {profile.display_name}</h1>
            <p className="page-description">Catat penerimaan dan perpindahan barang melalui ponsel atau komputer.</p>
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
          <WarehouseOperations
            products={products}
            destinations={destinations}
            pendingTransfers={pendingTransfers}
            today={jakartaDate()}
            centralWarehouseId={centralResult.data.id}
          />
        ) : (
          <section className="surface operation-card"><p className="empty-state">Lokasi gudang pusat belum dibuat. Admin perlu menyiapkan lokasi gudang sebelum transaksi dapat dilakukan.</p></section>
        )}
        <p className="page-footnote">Tanggal transaksi menggunakan zona waktu WIB. Transaksi akun Gudang dibatasi pada tanggal kalender berjalan.</p>
      </main>
    </>
  );
}
