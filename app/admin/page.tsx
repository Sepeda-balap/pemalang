import { BarChart3, Boxes, ClipboardList, FileSpreadsheet, PackagePlus, Truck } from "lucide-react";
import { requireRole } from "@/lib/auth";
import { AppHeader } from "@/components/app-header";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { AdminReceiptPricing } from "@/components/admin-receipt-pricing";
import { AdminMasterData } from "@/components/admin-master-data";
import { AdminOpeningStock } from "@/components/admin-opening-stock";
import { AdminSalesReport } from "@/components/admin-sales-report";
import { AdminStockReport } from "@/components/admin-stock-report";
import { AdminSalesEntry } from "@/components/admin-sales-entry";
import { AdminUserManagement } from "@/components/admin-user-management";
import { AdminAuditLog } from "@/components/admin-audit-log";
import { AdminSaleReversal } from "@/components/admin-sale-reversal";
import { AdminStockAdjustment } from "@/components/admin-stock-adjustment";
import { AdminStocktake } from "@/components/admin-stocktake";
import { AdminMasterMaintenance } from "@/components/admin-master-maintenance";
import { TransactionList } from "@/components/transaction-list";
import type { SaleEditRecord } from "@/components/sale-edit-button";
import { FloatingWorkspace } from "@/components/floating-workspace";

export const dynamic = "force-dynamic";

type RecentSale = {
  id: string;
  sale_no: string;
  sale_date: string;
  salesperson_name: string;
  driver_name: string | null;
  omzet: number;
};

type MonthlySummary = {
  omzet: number;
  cogs: number;
  gross_profit: number;
  transaction_count: number;
  recent_sales: RecentSale[];
};

function jakartaDate() {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}

function rupiah(value: number) {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(value);
}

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
  const db = createAdminSupabaseClient();
  const userDb = await createServerSupabaseClient();
  const today = jakartaDate();
  const monthStart = today.slice(0, 8) + "01";
  const [authUsersResult, warehouseProfilesResult] = await Promise.all([
    db.auth.admin.listUsers({ page: 1, perPage: 100 }),
    db.from("profiles").select("id,display_name,is_active").eq("role", "warehouse").order("display_name"),
  ]);
  if (authUsersResult.error) throw new Error("Gagal memuat akun pengguna: " + authUsersResult.error.message);
  if (warehouseProfilesResult.error) throw new Error("Gagal memuat profil Gudang: " + warehouseProfilesResult.error.message);
  const emailByUserId = new Map(authUsersResult.data.users.map((user) => [user.id, user.email ?? ""]));
  const warehouseAccounts = (warehouseProfilesResult.data ?? []).map((profile) => ({
    id: profile.id,
    display_name: profile.display_name,
    is_active: profile.is_active,
    email: emailByUserId.get(profile.id) ?? "",
  }));

  const { data: summaryData, error: summaryError } = await userDb.rpc(
    "rpc_admin_monthly_sales_summary" as never,
    { p_start: monthStart, p_end: today } as never,
  );
  if (summaryError) {
    throw new Error("Gagal memuat ringkasan penjualan: " + summaryError.message);
  }
  const summary = summaryData as unknown as MonthlySummary;
  const { data: auditData, error: auditError } = await userDb.rpc("rpc_admin_audit_logs" as never, { p_limit: 50 } as never);
  if (auditError) throw new Error("Gagal memuat jejak aktivitas: " + auditError.message);
  const auditRows = (auditData as unknown as { rows: { id: string; actor_name: string; action: string; entity_type: string; entity_id: string; reason: string | null; occurred_at: string }[] }).rows ?? [];
  const { data: stocktakeReportData, error: stocktakeReportError } = await userDb.rpc(
    "rpc_admin_stock_report" as never,
    { p_start: today, p_end: today } as never,
  );
  if (stocktakeReportError) throw new Error("Gagal memuat saldo untuk tutup buku: " + stocktakeReportError.message);
  const stocktakeBalances = ((stocktakeReportData as unknown as {
    balances?: { location_id: string; product_id: string; stock_condition: string; quantity: number; sku: string; product_name: string; unit_code: string }[];
  })?.balances ?? []);
  const { data: stocktakeProductsData, error: stocktakeProductsError } = await db
    .from("products")
    .select("id,sku,name,base_unit_id,is_active")
    .order("name");
  if (stocktakeProductsError) throw new Error("Gagal memuat daftar barang untuk stock opname: " + stocktakeProductsError.message);
  const omzetMonth = Number(summary?.omzet ?? 0);
  const cogsMonth = Number(summary?.cogs ?? 0);
  const grossProfitMonth = Number(summary?.gross_profit ?? omzetMonth - cogsMonth);
  const recentSales = summary?.recent_sales ?? [];
  const transactionCount = Number(summary?.transaction_count ?? 0);
  const { data: editableSalesData, error: editableSalesError } = await userDb.rpc("rpc_admin_editable_sales" as never, { p_limit: 50 } as never);
  if (editableSalesError) throw new Error("Gagal memuat transaksi untuk editor penjualan: " + editableSalesError.message);
  const editableSales = ((editableSalesData as unknown as { rows: SaleEditRecord[] })?.rows ?? []);

  const [receiptHistoryResult, transferHistoryResult, returnHistoryResult, openingHistoryResult] = await Promise.all([
    db.from("goods_receipts").select("id,receipt_no,receipt_date,status,supplier_id,notes").order("receipt_date", { ascending: false }).limit(30),
    db.from("stock_transfers").select("id,transfer_no,transfer_type,source_location_id,destination_location_id,transfer_date,notes,status,stock_transfer_items(id,product_id,unit_id,quantity)").order("transfer_date", { ascending: false }).limit(30),
    db.from("stock_returns").select("id,return_no,return_date,status,source_location_id,destination_location_id,notes,stock_return_items(id,product_id,unit_id,quantity,condition,notes)").order("return_date", { ascending: false }).limit(30),
    db.from("stock_opening_batches" as never).select("id,opening_no,opening_date,status").order("opening_date", { ascending: false }).limit(30) as unknown as Promise<{ data: { id: string; opening_no: string; opening_date: string; status: string }[] | null; error: unknown }>,
  ]);
  const editableTransfers = (transferHistoryResult.data ?? []).map((row) => ({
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
  const editableReturns = (returnHistoryResult.data ?? []).map((row) => ({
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
    ...(receiptHistoryResult.data ?? []).map((row) => ({ id: row.id, type: "Barang masuk", number: row.receipt_no, date: row.receipt_date, status: row.status, detail: "Penerimaan" })),
    ...(transferHistoryResult.data ?? []).map((row) => ({ id: row.id, type: "Transfer stok", number: row.transfer_no, date: row.transfer_date, status: row.status, detail: "Perpindahan lokasi" })),
    ...(returnHistoryResult.data ?? []).map((row) => ({ id: row.id, type: "Retur", number: row.return_no, date: row.return_date, status: row.status, detail: "Pengembalian barang" })),
    ...(openingHistoryResult.data ?? []).map((row) => ({ id: row.id, type: "Stok awal", number: row.opening_no, date: row.opening_date, status: row.status, detail: "Saldo awal persediaan" })),
    ...editableSales.map((row) => ({ id: row.id, type: "Penjualan", number: row.sale_no, date: row.sale_date, status: "posted", detail: row.salesperson_name })),
  ].sort((left, right) => right.date.localeCompare(left.date)).slice(0, 50);

  const { data: receipts } = await db
    .from("goods_receipts")
    .select("id,receipt_no,receipt_date,supplier_id,notes,status")
    .eq("status", "pending_pricing")
    .order("created_at", { ascending: true });


  const [categoriesResult, unitsResult, productsMasterResult, suppliersResult, vehiclesResult, driversResult, salespeopleResult, saleLocationsResult, conversionsResult, conversionVersionsResult, adjustmentLocationsResult] = await Promise.all([
    db.from("product_categories").select("id,name,description").eq("is_active", true).order("name"),
    db.from("units").select("id,code,name").eq("is_active", true).order("name"),
    db.from("products").select("id,sku,name,category_id,base_unit_id,description").eq("is_active", true).order("name"),
    db.from("suppliers").select("id,supplier_code,name,phone,address").eq("is_active", true).order("name"),
    db.from("vehicles").select("id,vehicle_code,name,license_plate,notes").eq("is_active", true).order("name"),
    db.from("drivers").select("id,driver_code,full_name,phone").eq("is_active", true).order("full_name"),
    db.from("salespeople").select("id,salesperson_code,full_name,phone").eq("is_active", true).order("full_name"),
    db.from("stock_locations").select("id,name,location_type,salesperson_id").eq("is_active", true).in("location_type", ["vehicle", "salesperson"]).order("name"),
    db.from("product_unit_conversions").select("id,product_id,unit_id,factor_to_base").eq("is_active", true),
    db.from("product_unit_conversion_versions" as never).select("id,product_id,unit_id,factor_to_base,effective_from,created_at,created_by").order("effective_from", { ascending: false }).limit(200) as unknown as Promise<{ data: { id: string; product_id: string; unit_id: string; factor_to_base: number; effective_from: string; created_at: string; created_by: string | null }[] | null; error: { message: string } | null }>,
    db.from("stock_locations").select("id,name,location_type").eq("is_active", true).in("location_type", ["central_warehouse", "vehicle", "salesperson"]).order("name"),
  ]);
  if (conversionVersionsResult.error) throw new Error("Gagal memuat riwayat konversi: " + conversionVersionsResult.error.message);
  const conversionVersionRows = conversionVersionsResult.data ?? [];
  const conversionActorIds = [...new Set(conversionVersionRows.map((row) => row.created_by).filter((id): id is string => Boolean(id)))];
  const conversionActorNames = new Map<string, string>();
  if (conversionActorIds.length > 0) {
    const { data: actorRows, error: actorError } = await db.from("profiles").select("id,display_name").in("id", conversionActorIds);
    if (actorError) throw new Error("Gagal memuat identitas admin konversi: " + actorError.message);
    for (const actor of actorRows ?? []) conversionActorNames.set(actor.id, actor.display_name);
  }
  const conversionVersions = conversionVersionRows.map((row) => ({
    ...row,
    created_by_name: conversionActorNames.get(row.created_by ?? "") ?? "Admin",
  }));
  const transferProducts = (productsMasterResult.data ?? []).map((product) => {
    const base = (unitsResult.data ?? []).find((unit) => unit.id === product.base_unit_id);
    const unitOptions = [
      ...(base ? [{ id: base.id, code: base.code, name: base.name, factor: 1 }] : []),
      ...(conversionsResult.data ?? []).filter((conversion) => conversion.product_id === product.id).map((conversion) => {
        const unit = (unitsResult.data ?? []).find((entry) => entry.id === conversion.unit_id);
        return unit ? { id: unit.id, code: unit.code, name: unit.name, factor: Number(conversion.factor_to_base) } : null;
      }).filter((unit): unit is { id: string; code: string; name: string; factor: number } => unit !== null),
    ];
    return { ...product, unit_options: unitOptions };
  });
  const masterData = {
    categories: categoriesResult.data ?? [],
    units: unitsResult.data ?? [],
    conversions: conversionsResult.data ?? [],
    conversionVersions,
    products: productsMasterResult.data ?? [],
    suppliers: suppliersResult.data ?? [],
    vehicles: vehiclesResult.data ?? [],
    drivers: driversResult.data ?? [],
    salespeople: salespeopleResult.data ?? [],
  };

  const receiptRows = receipts ?? [];
  const receiptIds = receiptRows.map((receipt) => receipt.id);
  type ReceiptItemRow = {
    id: string;
    receipt_id: string;
    product_id: string;
    unit_id: string;
    quantity: number;
    condition: string;
    notes: string | null;
  };
  let receiptItems: ReceiptItemRow[] = [];
  let productRows: { id: string; sku: string; name: string }[] = [];
  let unitRows: { id: string; code: string; name: string }[] = [];

  if (receiptIds.length > 0) {
    const [itemsResult, productsResult, unitsResult] = await Promise.all([
      db.from("goods_receipt_items")
        .select("id,receipt_id,product_id,unit_id,quantity,condition,notes")
        .in("receipt_id", receiptIds),
      db.from("products").select("id,sku,name"),
      db.from("units").select("id,code,name"),
    ]);
    receiptItems = itemsResult.data ?? [];
    productRows = productsResult.data ?? [];
    unitRows = unitsResult.data ?? [];
  }

  const productById = new Map(productRows.map((product) => [product.id, product]));
  const unitById = new Map(unitRows.map((unit) => [unit.id, unit]));
  const pendingReceipts = receiptRows.map((receipt) => ({
    ...receipt,
    items: receiptItems
      .filter((item) => item.receipt_id === receipt.id)
      .map((item) => ({
        id: item.id,
        product_id: item.product_id,
        unit_id: item.unit_id,
        quantity: item.quantity,
        condition: item.condition,
        notes: item.notes,
        product_name: productById.get(item.product_id)?.name ?? "Barang",
        sku: productById.get(item.product_id)?.sku ?? "-",
        unit: unitById.get(item.unit_id)?.code ?? "-",
      })),
  }));

  return (
    <>
      <AppHeader name={profile.display_name} roleLabel="Administrator" showAdminMenu/>
      <main className="page-wrap app-main">
        <div className="page-heading">
          <div>
            <p className="eyebrow">Ringkasan operasional</p>
            <h1 className="brand page-title">Dashboard Admin</h1>
            <p className="page-description">Ringkasan stok, transaksi, dan omzet operasional.</p>
          </div>
        </div>
        <TransactionList rows={transactionRows} editableTransfers={editableTransfers} editableReceipts={pendingReceipts} editableReturns={editableReturns} editableSales={editableSales} products={transferProducts} locations={adjustmentLocationsResult.data ?? []} suppliers={masterData.suppliers} salespeople={masterData.salespeople} today={today} admin/>
        <section className="surface info-panel">
          <div>
            <h2 className="info-title">Alur penerimaan barang</h2>
            <p className="info-copy">Gudang mencatat jenis barang, jumlah, dan kondisi. Admin menetapkan harga beli serta harga jual sebelum penerimaan diposting dan stok bertambah.</p>
          </div>
          <div className="info-status"><small>Menunggu harga</small>{pendingReceipts.length} penerimaan</div>
        </section>
        <div id="master-data">
        <FloatingWorkspace title="Master Data" buttonLabel="Master Data" workspaceId="master-data" hideTrigger>
          <AdminMasterData {...masterData}/>
          <AdminMasterMaintenance sections={[
          { kind: "category", title: "Kategori", items: masterData.categories.map((item) => ({ id: item.id, name: item.name, description: item.description })), fields: [{ key: "name", label: "Nama kategori" }, { key: "description", label: "Keterangan", multiline: true }] },
          { kind: "unit", title: "Satuan", items: masterData.units.map((item) => ({ id: item.id, code: item.code, name: item.name })), fields: [{ key: "code", label: "Kode satuan" }, { key: "name", label: "Nama satuan" }] },
          { kind: "product", title: "Barang", items: masterData.products.map((item) => ({ id: item.id, sku: item.sku, name: item.name, description: item.description })), fields: [{ key: "sku", label: "SKU" }, { key: "name", label: "Nama barang" }, { key: "description", label: "Keterangan", multiline: true }] },
          { kind: "supplier", title: "Pemasok", items: masterData.suppliers.map((item) => ({ id: item.id, code: item.supplier_code, name: item.name, phone: item.phone, address: item.address })), fields: [{ key: "code", label: "Kode pemasok" }, { key: "name", label: "Nama pemasok" }, { key: "phone", label: "Telepon" }, { key: "address", label: "Alamat", multiline: true }] },
          { kind: "vehicle", title: "Kendaraan", items: masterData.vehicles.map((item) => ({ id: item.id, code: item.vehicle_code, name: item.name, license_plate: item.license_plate, notes: item.notes })), fields: [{ key: "code", label: "Kode kendaraan" }, { key: "name", label: "Nama kendaraan" }, { key: "license_plate", label: "Nomor polisi" }, { key: "notes", label: "Catatan", multiline: true }] },
          { kind: "driver", title: "Driver", items: masterData.drivers.map((item) => ({ id: item.id, code: item.driver_code, name: item.full_name, phone: item.phone })), fields: [{ key: "code", label: "Kode driver" }, { key: "name", label: "Nama driver" }, { key: "phone", label: "Telepon" }] },
          { kind: "salesperson", title: "Sales", items: masterData.salespeople.map((item) => ({ id: item.id, code: item.salesperson_code, name: item.full_name, phone: item.phone })), fields: [{ key: "code", label: "Kode sales" }, { key: "name", label: "Nama sales" }, { key: "phone", label: "Telepon" }] },
          ]}/>
          <div id="pengguna"><AdminUserManagement accounts={warehouseAccounts}/></div>
        </FloatingWorkspace>
        </div>
        <div id="input-transaksi">
        <FloatingWorkspace title="Input Transaksi Admin" buttonLabel="Input Transaksi" workspaceId="input-transaksi" hideTrigger>
          <AdminReceiptPricing receipts={pendingReceipts}/>
          <AdminOpeningStock products={masterData.products} units={masterData.units} today={today}/>
          <AdminStockAdjustment products={masterData.products} units={masterData.units} locations={adjustmentLocationsResult.data ?? []} today={today}/>
          <AdminSalesEntry
            products={masterData.products.map((product) => ({ ...product, unit: masterData.units.find((unit) => unit.id === product.base_unit_id)?.code ?? "unit" }))}
            locations={saleLocationsResult.data ?? []}
            salespeople={masterData.salespeople}
            today={today}
          />
          <AdminSaleReversal/>
        </FloatingWorkspace>
        </div>
        <section id="laporan">
          <AdminSalesReport today={today}/>
          <AdminStockReport today={today}/>
        </section>
        <div id="tutup-buku">
          <FloatingWorkspace title="Tutup Buku & Stock Opname" buttonLabel="Tutup Buku" workspaceId="tutup-buku" hideTrigger>
            <AdminStocktake
              products={stocktakeProductsData ?? []}
              units={masterData.units}
              locations={adjustmentLocationsResult.data ?? []}
              balances={stocktakeBalances}
              today={today}
            />
          </FloatingWorkspace>
        </div>
        <div id="jejak-aktivitas">
          <FloatingWorkspace title="Jejak Aktivitas" buttonLabel="Jejak Aktivitas" workspaceId="jejak-aktivitas" hideTrigger>
            <AdminAuditLog rows={auditRows}/>
          </FloatingWorkspace>
        </div>
        <section className="admin-financial-section">
          <div className="section-heading">
            <div>
              <h2 className="brand section-title">Omzet bulan berjalan</h2>
              <p className="stock-caption">{monthStart} sampai {today} · berdasarkan transaksi yang sudah diposting</p>
            </div>
          </div>
          <div className="financial-grid">
            <article className="surface financial-card"><span>Omzet bersih</span><strong>{rupiah(omzetMonth)}</strong></article>
            <article className="surface financial-card"><span>HPP barang terjual</span><strong>{rupiah(cogsMonth)}</strong></article>
            <article className="surface financial-card"><span>Laba kotor</span><strong>{rupiah(grossProfitMonth)}</strong></article>
          </div>
          <section className="surface recent-sales-card">
            <div className="section-heading">
              <h3 className="brand section-title">Penjualan terbaru</h3>
              <span className="section-meta">{transactionCount} transaksi bulan ini</span>
            </div>
            {recentSales.length === 0 ? (
              <p className="empty-state">Belum ada penjualan yang diposting bulan ini.</p>
            ) : (
              <div className="recent-sales-list">
                {recentSales.map((sale) => (
                  <div className="recent-sale-row" key={sale.id}>
                    <div><strong>{sale.sale_no}</strong><span>{sale.sale_date} · {sale.salesperson_name}{sale.driver_name ? " · Driver: " + sale.driver_name : ""}</span></div>
                    <strong>{rupiah(Number(sale.omzet))}</strong>
                  </div>
                ))}
              </div>
            )}
          </section>
        </section>
        <div className="section-heading admin-module-heading">
          <h2 className="brand section-title">Modul aplikasi</h2>
          <span className="section-meta">Modul yang tersedia</span>
        </div>
        <section className="dashboard-grid">
          {modules.map(({ title, description, icon: Icon }) => (
            <article key={title} className="surface module-card">
              <div className="module-icon"><Icon size={20}/></div>
              <h3 className="module-title">{title}</h3>
              <p className="module-description">{description}</p>
              <p className="module-state">Tersedia pada halaman Admin</p>
            </article>
          ))}
        </section>

        <p className="page-footnote">Gudang & Omzet V2 · Zona waktu operasional Asia/Jakarta</p>
      </main>
    </>
  );
}
