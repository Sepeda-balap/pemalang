"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

type Role = "admin" | "warehouse";
type ModuleKey = "products" | "stock" | "locations" | "receipts" | "pricing" | "transfers" | "returns" | "history" | "sales";
type Product = { id: string; sku: string; name: string; base_unit_id: string | null };
type Unit = { id: string; code: string; name: string };
type Supplier = { id: string; name: string };
type Location = { id: string; code: string; name: string; location_type: string };
type Row = Record<string, unknown>;
const labels: Record<ModuleKey, { title: string; description: string }> = {
  products: { title: "Master Produk", description: "Kelola katalog produk dan satuan barang." },
  stock: { title: "Persediaan", description: "Pantau stok berdasarkan lokasi dan kondisi barang." },
  locations: { title: "Lokasi & Toko", description: "Kelola gudang pusat dan toko konsinyasi." },
  receipts: { title: "Penerimaan Barang", description: "Catat barang masuk. Stok baru tersedia setelah admin melengkapi harga dan mem-posting penerimaan." },
  pricing: { title: "Validasi Harga Penerimaan", description: "Lengkapi harga beli dan harga jual sebelum stok penerimaan masuk ke persediaan." },
  transfers: { title: "Distribusi ke Toko", description: "Pindahkan stok gudang ke toko konsinyasi tanpa mengakui penjualan." },
  returns: { title: "Retur Toko", description: "Terima kembali barang konsinyasi dan pisahkan kondisinya." },
  history: { title: "Riwayat Pergerakan", description: "Telusuri pergerakan kuantitas barang." },
  sales: { title: "Penjualan Konsinyasi", description: "Catat penjualan aktual dari toko. Penjualan memotong stok toko dan membukukan piutang serta HPP." },
};

export default function OperationsModule({ role, moduleKey }: { role: Role; moduleKey: ModuleKey }) {
  const router = useRouter();
  const [products, setProducts] = useState<Product[]>([]);
  const [units, setUnits] = useState<Unit[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [locations, setLocations] = useState<Location[]>([]);
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [name, setName] = useState("");
  const [sku, setSku] = useState("");
  const [unitId, setUnitId] = useState("");
  const [locationName, setLocationName] = useState("");
  const [locationCode, setLocationCode] = useState("");
  const [address, setAddress] = useState("");
  const [productId, setProductId] = useState("");
  const [quantity, setQuantity] = useState("1");
  const [condition, setCondition] = useState("good");
  const [destinationId, setDestinationId] = useState("");
  const [sourceId, setSourceId] = useState("");
  const [storeId, setStoreId] = useState("");
  const [supplierId, setSupplierId] = useState("");
  const [salePrice, setSalePrice] = useState("");
  const [discount, setDiscount] = useState("0");
  const [receiptPrices, setReceiptPrices] = useState<Record<string, { purchase: string; selling: string }>>({});

  const load = useCallback(async () => {
    setLoading(true); setError("");
    const db = createClient();
    const { data: { user } } = await db.auth.getUser();
    if (!user) { router.replace("/login"); return; }
    const { data: profile } = await db.from("profiles").select("role,is_active").eq("user_id", user.id).single();
    if (!profile?.is_active) { await db.auth.signOut(); router.replace("/login"); return; }
    if (profile.role !== role) { router.replace(profile.role === "admin" ? "/admin" : "/gudang"); return; }
    const [p, u, l, s] = await Promise.all([
      db.from("products").select("id,sku,name,base_unit_id").eq("is_active", true).order("name"),
      db.from("units").select("id,code,name").order("name"),
      db.from("locations").select("id,code,name,location_type").eq("is_active", true).order("name"),
      db.from("suppliers").select("id,name").eq("is_active",true).order("name"),
    ]);
    if (p.error || u.error || l.error || s.error) setError("Data master belum dapat dimuat. Periksa koneksi atau kebijakan akses.");
    setProducts((p.data ?? []) as Product[]); setUnits((u.data ?? []) as Unit[]); setLocations((l.data ?? []) as Location[]); setSuppliers((s.data ?? []) as Supplier[]);
    const central = (l.data ?? []).find((x) => x.location_type === "central_warehouse");
    if (central) setSourceId((v) => v || central.id);
    if (central) setDestinationId((v) => v || central.id);

    if (moduleKey === "stock") {
      const { data, error: e } = await db.from("stock_balances").select("product_id,location_id,condition,quantity").order("location_id");
      if (e) setError(e.message); setRows((data ?? []) as Row[]);
    } else if (moduleKey === "history") {
      const { data, error: e } = await db.from("inventory_movements").select("id,product_id,location_id,quantity_delta,condition,movement_type,occurred_at,notes").order("occurred_at", { ascending: false }).limit(100);
      if (e) setError(e.message); setRows((data ?? []) as Row[]);
    } else if (moduleKey === "receipts" || moduleKey === "pricing") {
      const { data, error: e } = await db.from("goods_receipts").select("id,receipt_no,location_id,supplier_id,status,received_at,notes").order("created_at", { ascending: false }).limit(100);
      if (e) setError(e.message); setRows((data ?? []) as Row[]);
    } else if (moduleKey === "transfers") {
      const { data, error: e } = await db.from("stock_transfers").select("id,transfer_no,source_location_id,destination_location_id,status,created_at").order("created_at", { ascending: false }).limit(100);
      if (e) setError(e.message); setRows((data ?? []) as Row[]);
    } else if (moduleKey === "returns") {
      const { data, error: e } = await db.from("store_returns").select("id,return_no,source_store_id,receiving_location_id,status,returned_at,reason").order("created_at", { ascending: false }).limit(100);
      if (e) setError(e.message); setRows((data ?? []) as Row[]);
    } else if (moduleKey === "sales") {
      const { data, error: e } = await db.from("store_sales_reports").select("id,report_no,store_location_id,sales_date,status,created_at").order("created_at", { ascending: false }).limit(100);
      if (e) setError(e.message); setRows((data ?? []) as Row[]);
    }
    setLoading(false);
  }, [moduleKey, role, router]);

  useEffect(() => { void load(); }, [load]);

  async function submit(event: FormEvent) {
    event.preventDefault(); setSaving(true); setError(""); setNotice("");
    const db = createClient();
    try {
      const { data: { user } } = await db.auth.getUser();
      if (!user) throw new Error("Sesi login berakhir. Silakan masuk kembali.");
      if (moduleKey === "products") {
        if (role !== "admin") throw new Error("Hanya admin yang dapat mengubah master produk.");
        const { error: e } = await db.from("products").insert({ sku: sku.trim(), name: name.trim(), base_unit_id: unitId || null });
        if (e) throw e;
        setName(""); setSku(""); setNotice("Produk berhasil ditambahkan.");
      } else if (moduleKey === "locations") {
        if (role !== "admin") throw new Error("Hanya admin yang dapat mengubah lokasi.");
        const { error: e } = await db.from("locations").insert({ code: locationCode.trim().toUpperCase(), name: locationName.trim(), address: address.trim() || null, location_type: "consignment_store" });
        if (e) throw e;
        setLocationCode(""); setLocationName(""); setAddress(""); setNotice("Toko konsinyasi berhasil ditambahkan.");
      } else if (moduleKey === "receipts") {
        const central = locations.find((x) => x.location_type === "central_warehouse");
        if (!central || !productId || !supplierId) throw new Error("Pilih pemasok, produk, dan pastikan gudang pusat sudah tersedia.");
        const receiptNo = "GR-" + new Date().toISOString().replace(/[-:.TZ]/g, "").slice(0, 14);
        const { data: header, error: he } = await db.from("goods_receipts").insert({ receipt_no: receiptNo, location_id: central.id, supplier_id: supplierId, received_at: new Date().toISOString(), status: "pending_pricing", recorded_by: user.id }).select("id").single();
        if (he || !header) throw he ?? new Error("Penerimaan gagal dibuat.");
        const product = products.find((x) => x.id === productId);
        const { error: le } = await db.from("goods_receipt_lines").insert({ receipt_id: header.id, product_id: productId, quantity: Number(quantity), unit_id: product?.base_unit_id ?? units[0]?.id, condition });
        if (le) throw le;
        setNotice("Penerimaan tersimpan sebagai menunggu harga. Admin harus melengkapi harga sebelum stok tersedia.");
      } else if (moduleKey === "transfers") {
        const central = locations.find((x) => x.id === sourceId && x.location_type === "central_warehouse");
        const store = locations.find((x) => x.id === destinationId && x.location_type === "consignment_store");
        if (!central || !store || !productId) throw new Error("Pilih gudang pusat, toko tujuan, dan produk.");
        const transferNo = "TR-" + new Date().toISOString().replace(/[-:.TZ]/g, "").slice(0, 14);
        const { data: header, error: he } = await db.from("stock_transfers").insert({ transfer_no: transferNo, source_location_id: central.id, destination_location_id: store.id, status: "draft" }).select("id").single();
        if (he || !header) throw he ?? new Error("Transfer gagal dibuat.");
        const product = products.find((x) => x.id === productId);
        const { error: le } = await db.from("stock_transfer_lines").insert({ transfer_id: header.id, product_id: productId, quantity: Number(quantity), unit_id: product?.base_unit_id ?? units[0]?.id, condition });
        if (le) throw le;
        const { error: pe } = await db.rpc("dispatch_stock_transfer", { p_transfer_id: header.id });
        if (pe) throw pe;
        setNotice("Transfer dikirim. Stok akan tercatat di toko setelah barang diterima dan dikonfirmasi.");
      } else if (moduleKey === "sales") {
        const store = locations.find((x) => x.id === storeId && x.location_type === "consignment_store");
        if (!store || !productId) throw new Error("Pilih toko dan produk yang dijual.");
        const unitPrice = Number(salePrice), discountAmount = Number(discount);
        if (!Number.isFinite(unitPrice) || unitPrice <= 0 || !Number.isFinite(discountAmount) || discountAmount < 0) {
          throw new Error("Harga jual harus lebih dari nol dan diskon tidak boleh negatif.");
        }
        const reportNo = "SJ-" + new Date().toISOString().replace(/[-:.TZ]/g, "").slice(0, 14);
        const { data: header, error: he } = await db.from("store_sales_reports").insert({
          report_no: reportNo, store_location_id: store.id, sales_date: new Date().toISOString().slice(0,10),
          status: "draft", reported_by: user.id
        }).select("id").single();
        if (he || !header) throw he ?? new Error("Laporan penjualan gagal dibuat.");
        const product = products.find((x) => x.id === productId);
        const { data: line, error: le } = await db.from("store_sales_report_lines").insert({
          report_id: header.id, product_id: productId, quantity_sold: Number(quantity),
          unit_id: product?.base_unit_id ?? units[0]?.id
        }).select("id").single();
        if (le || !line) throw le ?? new Error("Baris penjualan gagal dibuat.");
        const { error: priceError } = await db.rpc("admin_set_store_sale_line_financials", {
          p_sales_line_id: line.id, p_sale_unit_price: unitPrice, p_discount_amount: discountAmount
        });
        if (priceError) throw priceError;
        const { error: postError } = await db.rpc("post_store_sales_report", { p_report_id: header.id });
        if (postError) throw postError;
        setNotice("Penjualan aktual diposting. Stok toko berkurang dan jurnal pendapatan serta HPP telah dibuat.");
      } else if (moduleKey === "returns") {
        const store = locations.find((x) => x.id === sourceId && x.location_type === "consignment_store");
        const central = locations.find((x) => x.id === destinationId && x.location_type === "central_warehouse");
        if (!store || !central || !productId) throw new Error("Pilih toko asal, gudang penerima, dan produk.");
        const returnNo = "RT-" + new Date().toISOString().replace(/[-:.TZ]/g, "").slice(0, 14);
        const { data: header, error: he } = await db.from("store_returns").insert({ return_no: returnNo, source_store_id: store.id, receiving_location_id: central.id, returned_at: new Date().toISOString(), status: "draft", recorded_by: user.id }).select("id").single();
        if (he || !header) throw he ?? new Error("Retur gagal dibuat.");
        const product = products.find((x) => x.id === productId);
        const { error: le } = await db.from("store_return_lines").insert({ return_id: header.id, product_id: productId, quantity: Number(quantity), unit_id: product?.base_unit_id ?? units[0]?.id, condition });
        if (le) throw le;
        const { error: pe } = await db.rpc("post_store_return", { p_return_id: header.id });
        if (pe) throw pe;
        setNotice("Retur berhasil diposting dan stok diperbarui sesuai kondisi barang.");
      }
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Transaksi gagal disimpan.");
      await load();
    } finally { setSaving(false); }
  }

  async function postReceipt(receiptId: string) {
    setSaving(true); setError(""); setNotice("");
    const db = createClient();
    try {
      const { data: lines, error: le } = await db.from("goods_receipt_lines").select("id").eq("receipt_id", receiptId);
      if (le || !lines?.length) throw le ?? new Error("Penerimaan belum memiliki baris barang.");
      const prices = lines.map((line) => {
        const value = receiptPrices[line.id];
        if (!value || value.purchase === "" || value.selling === "") throw new Error("Lengkapi semua harga beli dan harga jual untuk setiap baris.");
        const purchase = Number(value.purchase), selling = Number(value.selling);
        if (!Number.isFinite(purchase) || !Number.isFinite(selling) || purchase < 0 || selling < 0) throw new Error("Harga harus berupa angka nol atau lebih.");
        return { receipt_line_id: line.id, purchase_unit_price: purchase, selling_unit_price: selling };
      });
      const { error: pe } = await db.rpc("admin_price_and_post_receipt", { p_receipt_id: receiptId, p_prices: prices });
      if (pe) throw pe;
      setNotice("Harga disimpan dan penerimaan diposting. Stok sekarang tersedia.");
      await load();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Penerimaan gagal diposting."); }
    finally { setSaving(false); }
  }

  async function receiveTransfer(transferId: string) {
    setSaving(true); setError(""); setNotice("");
    const db = createClient();
    try {
      const { error: receiveError } = await db.rpc("receive_stock_transfer", { p_transfer_id: transferId });
      if (receiveError) throw receiveError;
      setNotice("Penerimaan transfer berhasil dikonfirmasi. Stok toko sudah diperbarui.");
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Transfer belum dapat diterima.");
    } finally { setSaving(false); }
  }

  const title = labels[moduleKey];
  const productName = (id: unknown) => products.find((x) => x.id === id)?.name ?? "Produk tidak ditemukan";
  const locationNameById = (id: unknown) => locations.find((x) => x.id === id)?.name ?? "Lokasi tidak ditemukan";
  const statusLabel = (value: unknown) => (({ pending_pricing: "Menunggu harga", draft: "Draft", in_transit: "Dalam perjalanan", received: "Diterima", posted: "Diposting", cancelled: "Dibatalkan" } as Record<string, string>)[String(value)] ?? String(value ?? "-"));
  const canSubmit = ["products", "locations", "receipts", "transfers", "returns", "sales"].includes(moduleKey);

  return <div className="main">
    <header className="topbar"><div><div className="eyebrow">MODUL OPERASIONAL · TEH SEPEDA BALAP</div><h1 className="page-title">{title.title}</h1></div><button className="secondary-btn" onClick={() => void load()}>↻ Muat ulang</button></header>
    <section className="welcome"><div><div className="eyebrow" style={{color:"#b8d0c1"}}>{role === "admin" ? "ADMIN CONTROL CENTER" : "WAREHOUSE PORTAL"}</div><h2>{title.title}</h2><p>{title.description}</p></div><div className="date-pill">● {role === "admin" ? "Admin" : "Gudang"}</div></section>
    {error && <div className="notice" role="alert">{error}</div>}
    {notice && <div className="notice" role="status" style={{borderColor:"#c8dfc5",background:"#f1f8ee",color:"#356a42"}}>{notice}</div>}

    {canSubmit && <section className="panel">
      <div className="panel-head"><div><div className="panel-title">{moduleKey === "products" ? "Tambah produk" : moduleKey === "locations" ? "Tambah toko konsinyasi" : moduleKey === "receipts" ? "Catat penerimaan baru" : moduleKey === "transfers" ? "Buat pengiriman stok" : "Catat retur toko"}</div><div className="panel-sub">Semua transaksi dicatat dengan identitas pengguna yang sedang masuk.</div></div></div>
      <form onSubmit={submit} className="user-form">
        {moduleKey === "products" && <><div className="field"><label>KODE SKU</label><input required value={sku} onChange={e=>setSku(e.target.value)} placeholder="TSB-001"/></div><div className="field"><label>NAMA PRODUK</label><input required value={name} onChange={e=>setName(e.target.value)} placeholder="Nama produk"/></div><div className="field"><label>SATUAN DASAR</label><select required value={unitId} onChange={e=>setUnitId(e.target.value)}><option value="">Pilih satuan</option>{units.map(u=><option key={u.id} value={u.id}>{u.name} ({u.code})</option>)}</select></div></>}
        {moduleKey === "locations" && <><div className="field"><label>KODE TOKO</label><input required value={locationCode} onChange={e=>setLocationCode(e.target.value)} placeholder="TOKO-001"/></div><div className="field"><label>NAMA TOKO</label><input required value={locationName} onChange={e=>setLocationName(e.target.value)} placeholder="Nama toko konsinyasi"/></div><div className="field"><label>ALAMAT (OPSIONAL)</label><input value={address} onChange={e=>setAddress(e.target.value)} placeholder="Alamat toko"/></div></>}
        {["receipts","transfers","returns","sales"].includes(moduleKey) && <>
          {moduleKey === "transfers" && <div className="field"><label>TOKO TUJUAN</label><select required value={destinationId} onChange={e=>setDestinationId(e.target.value)}><option value="">Pilih toko</option>{locations.filter(x=>x.location_type==="consignment_store").map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select></div>}
          {moduleKey === "receipts" && <div className="field"><label>PEMASOK</label><select required value={supplierId} onChange={e=>setSupplierId(e.target.value)}><option value="">Pilih pemasok</option>{suppliers.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></div>}
          {moduleKey === "returns" && <div className="field"><label>TOKO ASAL</label><select required value={sourceId} onChange={e=>setSourceId(e.target.value)}><option value="">Pilih toko</option>{locations.filter(x=>x.location_type==="consignment_store").map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select></div>}
          {moduleKey === "sales" && <div className="field"><label>TOKO</label><select required value={storeId} onChange={e=>setStoreId(e.target.value)}><option value="">Pilih toko</option>{locations.filter(x=>x.location_type==="consignment_store").map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select></div>}
          <div className="field"><label>PRODUK</label><select required value={productId} onChange={e=>setProductId(e.target.value)}><option value="">Pilih produk</option>{products.map(p=><option key={p.id} value={p.id}>{p.sku} · {p.name}</option>)}</select></div>
          <div className="field"><label>JUMLAH</label><input type="number" min="0.001" step="0.001" required value={quantity} onChange={e=>setQuantity(e.target.value)}/></div>
          {moduleKey !== "sales" && <div className="field"><label>KONDISI BARANG</label><select value={condition} onChange={e=>setCondition(e.target.value)}><option value="good">Baik / layak jual</option><option value="reject">Reject</option><option value="damaged">Rusak</option></select></div>}
          {moduleKey === "sales" && <><div className="field"><label>HARGA JUAL PER UNIT (RP)</label><input type="number" min="0.01" step="0.01" required value={salePrice} onChange={e=>setSalePrice(e.target.value)} placeholder="0"/></div><div className="field"><label>DISKON TOTAL (RP)</label><input type="number" min="0" step="0.01" value={discount} onChange={e=>setDiscount(e.target.value)}/></div></>}
        </>}
        <button className="primary-btn" disabled={saving}>{saving ? "Menyimpan..." : "Simpan transaksi"}</button>
      </form>
    </section>}

    {moduleKey === "pricing" && <section className="panel"><div className="panel-head"><div><div className="panel-title">Penerimaan menunggu harga</div><div className="panel-sub">Harga hanya terlihat pada akun admin.</div></div></div>{loading ? <p className="panel-sub">Memuat...</p> : rows.filter(r=>r.status==="pending_pricing").length===0 ? <p className="panel-sub">Tidak ada penerimaan yang menunggu harga.</p> : rows.filter(r=>r.status==="pending_pricing").map(r=><ReceiptPriceCard key={String(r.id)} receipt={r} supplierName={suppliers.find(s=>s.id===r.supplier_id)?.name??"Pemasok belum dipilih"} saving={saving} prices={receiptPrices} setPrices={setReceiptPrices} onPost={postReceipt}/>)}</section>}

    {moduleKey === "stock" && <section className="panel"><div className="panel-head"><div><div className="panel-title">Saldo stok per lokasi</div><div className="panel-sub">Kuantitas tidak mencakup nilai atau harga barang.</div></div></div><div className="table-wrap"><table className="table"><thead><tr><th>PRODUK</th><th>LOKASI</th><th>KONDISI</th><th>JUMLAH</th></tr></thead><tbody>{loading?<tr><td colSpan={4}>Memuat...</td></tr>:rows.map((r,i)=><tr key={i}><td>{productName(r.product_id)}</td><td>{locationNameById(r.location_id)}</td><td>{String(r.condition)}</td><td>{Number(r.quantity).toLocaleString("id-ID")}</td></tr>)}</tbody></table></div></section>}

    {moduleKey === "history" && <section className="panel"><div className="panel-head"><div><div className="panel-title">100 aktivitas terakhir</div><div className="panel-sub">Pergerakan stok berdasarkan transaksi yang diposting.</div></div></div><div className="table-wrap"><table className="table"><thead><tr><th>WAKTU</th><th>PRODUK</th><th>LOKASI</th><th>JENIS</th><th>KONDISI</th><th>PERUBAHAN</th></tr></thead><tbody>{loading?<tr><td colSpan={6}>Memuat...</td></tr>:rows.map(r=><tr key={String(r.id)}><td>{new Date(String(r.occurred_at)).toLocaleString("id-ID")}</td><td>{productName(r.product_id)}</td><td>{locationNameById(r.location_id)}</td><td>{String(r.movement_type)}</td><td>{String(r.condition)}</td><td>{Number(r.quantity_delta)>0?"+":""}{Number(r.quantity_delta).toLocaleString("id-ID")}</td></tr>)}</tbody></table></div></section>}

    {["receipts","transfers","returns","sales"].includes(moduleKey) && <section className="panel"><div className="panel-head"><div><div className="panel-title">Riwayat transaksi</div><div className="panel-sub">Status transaksi dan lokasi terkait.</div></div></div><div className="table-wrap"><table className="table"><thead><tr><th>NOMOR</th><th>LOKASI</th><th>STATUS</th><th>WAKTU</th><th>AKSI</th></tr></thead><tbody>{loading?<tr><td colSpan={5}>Memuat...</td></tr>:rows.map(r=><tr key={String(r.id)}><td>{String(r.receipt_no??r.transfer_no??r.return_no??r.report_no)}</td><td>{locationNameById(r.location_id??r.destination_location_id??r.source_store_id??r.store_location_id)}</td><td><span className="status">{statusLabel(r.status)}</span></td><td>{new Date(String(r.received_at??r.created_at??r.returned_at??r.sales_date)).toLocaleString("id-ID")}</td><td>{moduleKey==="transfers"&&r.status==="in_transit"?<button className="secondary-btn" disabled={saving} onClick={()=>void receiveTransfer(String(r.id))}>Konfirmasi diterima</button>:"-"}</td></tr>)}</tbody></table></div></section>}

    {moduleKey === "products" && <section className="panel"><div className="panel-head"><div><div className="panel-title">Daftar produk aktif</div><div className="panel-sub">Master produk bersama untuk penerimaan, transfer, retur, dan hadiah.</div></div></div><div className="table-wrap"><table className="table"><thead><tr><th>SKU</th><th>NAMA PRODUK</th><th>SATUAN</th></tr></thead><tbody>{loading?<tr><td colSpan={3}>Memuat...</td></tr>:products.map(p=><tr key={p.id}><td>{p.sku}</td><td>{p.name}</td><td>{units.find(u=>u.id===p.base_unit_id)?.name??"-"}</td></tr>)}</tbody></table></div></section>}

    {moduleKey === "locations" && <section className="panel"><div className="panel-head"><div><div className="panel-title">Daftar lokasi aktif</div><div className="panel-sub">Satu gudang pusat dan toko konsinyasi.</div></div></div><div className="table-wrap"><table className="table"><thead><tr><th>KODE</th><th>NAMA</th><th>JENIS</th></tr></thead><tbody>{locations.map(l=><tr key={l.id}><td>{l.code}</td><td>{l.name}</td><td>{l.location_type==="central_warehouse"?"Gudang pusat":"Toko konsinyasi"}</td></tr>)}</tbody></table></div></section>}
  </div>;
}

function ReceiptPriceCard({ receipt, supplierName, saving, prices, setPrices, onPost }: {
  receipt: Row; supplierName: string; saving: boolean;
  prices: Record<string, { purchase: string; selling: string }>;
  setPrices: (value: Record<string, { purchase: string; selling: string }>) => void;
  onPost: (id: string) => void;
}) {
  const [lines, setLines] = useState<{id:string;product_id:string;quantity:number}[]>([]);
  const [productLabels, setProductLabels] = useState<Record<string,string>>({});
  useEffect(() => { (async () => {
    const db=createClient();
    const {data}=await db.from("goods_receipt_lines").select("id,product_id,quantity").eq("receipt_id",String(receipt.id));
    const values=(data??[]) as {id:string;product_id:string;quantity:number}[];
    setLines(values);
    if(values.length){const ids=values.map(x=>x.product_id);const {data:products}=await db.from("products").select("id,name").in("id",ids);setProductLabels(Object.fromEntries((products??[]).map(x=>[x.id,x.name])));}
  })(); },[receipt.id]);
  return <div className="receipt-price-card">
    <div className="panel-head"><div><div className="panel-title">{String(receipt.receipt_no)}</div><div className="panel-sub">Penerimaan {new Date(String(receipt.received_at)).toLocaleString("id-ID")} · {supplierName}</div></div><span className="status warn">Menunggu harga</span></div>
    {lines.map(line=><div className="price-line" key={line.id}><strong>{productLabels[line.product_id]??"Memuat produk"} · {line.quantity}</strong><div className="price-inputs"><label>Harga beli<input type="number" min="0" step="0.01" value={prices[line.id]?.purchase??""} onChange={e=>setPrices({...prices,[line.id]:{purchase:e.target.value,selling:prices[line.id]?.selling??""}})}/></label><label>Harga jual<input type="number" min="0" step="0.01" value={prices[line.id]?.selling??""} onChange={e=>setPrices({...prices,[line.id]:{purchase:prices[line.id]?.purchase??"",selling:e.target.value}})}/></label></div></div>)}
    <button className="primary-btn" disabled={saving||lines.length===0} onClick={()=>onPost(String(receipt.id))}>Simpan harga & posting stok</button>
  </div>;
}
