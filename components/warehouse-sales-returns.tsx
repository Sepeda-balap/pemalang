"use client";

import { useMemo, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { BadgeCheck, RotateCcw, ShoppingCart, LoaderCircle } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

type Product = { id: string; sku: string; name: string; base_unit_id: string; unit: string };
type Location = { id: string; name: string; location_type: string };
type Salesperson = { id: string; full_name: string };
type SaleLine = { product_id: string; quantity: string };
type ReturnLine = { product_id: string; quantity: string; condition: string };

const newSaleLine = (): SaleLine => ({ product_id: "", quantity: "1" });
const newReturnLine = (): ReturnLine => ({ product_id: "", quantity: "1", condition: "good" });

export function WarehouseSalesReturns({
  products,
  locations,
  salespeople,
  today,
  centralWarehouseId,
}: {
  products: Product[];
  locations: Location[];
  salespeople: Salesperson[];
  today: string;
  centralWarehouseId: string;
}) {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);
  const [saleNo, setSaleNo] = useState("");
  const [salespersonId, setSalespersonId] = useState("");
  const [saleLocationId, setSaleLocationId] = useState("");
  const [saleLines, setSaleLines] = useState<SaleLine[]>([newSaleLine()]);
  const [returnNo, setReturnNo] = useState("");
  const [returnLocationId, setReturnLocationId] = useState("");
  const [returnLines, setReturnLines] = useState<ReturnLine[]>([newReturnLine()]);
  const [busy, setBusy] = useState("");
  const [message, setMessage] = useState<{ kind: "success" | "error"; text: string } | null>(null);

  const productById = useMemo(() => new Map(products.map((product) => [product.id, product])), [products]);
  const validLocations = locations.filter((location) => ["vehicle", "salesperson"].includes(location.location_type));

  async function submitSale(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy("sale");
    setMessage(null);
    try {
      if (!saleNo.trim()) throw new Error("Nomor penjualan wajib diisi.");
      if (!salespersonId) throw new Error("Pilih sales yang melakukan penjualan.");
      if (!saleLocationId) throw new Error("Pilih sumber stok kendaraan/lokasi sales.");
      const items = saleLines.map((line) => {
        const product = productById.get(line.product_id);
        const quantity = Number(line.quantity);
        if (!product) throw new Error("Pilih barang pada setiap baris penjualan.");
        if (!Number.isFinite(quantity) || quantity <= 0) throw new Error("Jumlah penjualan harus lebih dari nol.");
        return {
          product_id: product.id,
          source_location_id: saleLocationId,
          unit_id: product.base_unit_id,
          quantity,
        };
      });
      const { error } = await supabase.rpc("rpc_create_sale" as never, {
        p_sale_no: saleNo.trim(),
        p_sale_date: today,
        p_salesperson_id: salespersonId,
        p_items: items,
        p_notes: null,
      } as never);
      if (error) throw error;
      setSaleNo("");
      setSaleLines([newSaleLine()]);
      setMessage({ kind: "success", text: "Penjualan berhasil diposting. Stok sumber berkurang dan omzet serta HPP dihitung otomatis oleh sistem." });
      router.refresh();
    } catch (error) {
      setMessage({ kind: "error", text: error instanceof Error ? error.message : "Penjualan gagal disimpan." });
    } finally {
      setBusy("");
    }
  }

  async function submitReturn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy("return");
    setMessage(null);
    try {
      if (!returnNo.trim()) throw new Error("Nomor retur wajib diisi.");
      if (!returnLocationId) throw new Error("Pilih kendaraan/lokasi sales asal barang.");
      const items = returnLines.map((line) => {
        const product = productById.get(line.product_id);
        const quantity = Number(line.quantity);
        if (!product) throw new Error("Pilih barang pada setiap baris retur.");
        if (!Number.isFinite(quantity) || quantity <= 0) throw new Error("Jumlah retur harus lebih dari nol.");
        return {
          product_id: product.id,
          unit_id: product.base_unit_id,
          quantity,
          condition: line.condition,
        };
      });
      const { error } = await supabase.rpc("rpc_create_stock_return" as never, {
        p_return_no: returnNo.trim(),
        p_source_location_id: returnLocationId,
        p_destination_location_id: centralWarehouseId,
        p_return_date: today,
        p_items: items,
        p_notes: null,
      } as never);
      if (error) throw error;
      setReturnNo("");
      setReturnLines([newReturnLine()]);
      setMessage({ kind: "success", text: "Retur stok berhasil diposting ke gudang pusat. Barang baik tetap siap jual; barang rusak/reject/kedaluwarsa masuk stok non-sellable." });
      router.refresh();
    } catch (error) {
      setMessage({ kind: "error", text: error instanceof Error ? error.message : "Retur gagal disimpan." });
    } finally {
      setBusy("");
    }
  }

  function productSelect(value: string, onChange: (value: string) => void) {
    return (
      <select className="input" value={value} onChange={(event) => onChange(event.target.value)} required>
        <option value="">Pilih barang</option>
        {products.map((product) => <option key={product.id} value={product.id}>{product.sku} · {product.name} ({product.unit})</option>)}
      </select>
    );
  }

  return (
    <section className="warehouse-sales-returns">
      <div className="section-heading">
        <div><h2 className="brand section-title">Penjualan & retur stok</h2><p className="stock-caption">Pencatatan transaksi harian dari kendaraan/lokasi sales.</p></div>
      </div>
      {message && <div className={message.kind === "success" ? "operation-message success" : "operation-message error"} role="status">{message.text}</div>}
      <div className="operation-grid">
        <section className="surface operation-card">
          <div className="operation-heading"><div className="module-icon"><ShoppingCart size={20}/></div><div><h2>Catat penjualan</h2><p>Pilih sales dan sumber stok. Driver diambil otomatis dari penugasan aktif kendaraan. Harga dan HPP dihitung sistem, tidak ditampilkan ke Gudang.</p></div></div>
          <form onSubmit={submitSale}>
            <label className="field-label">Nomor penjualan<input className="input" value={saleNo} onChange={(event) => setSaleNo(event.target.value)} placeholder="JL-20261227-001" required /></label>
            <label className="field-label">Sales
              <select className="input" value={salespersonId} onChange={(event) => setSalespersonId(event.target.value)} required>
                <option value="">Pilih sales</option>
                {salespeople.map((person) => <option key={person.id} value={person.id}>{person.full_name}</option>)}
              </select>
            </label>
            <label className="field-label">Stok berasal dari
              <select className="input" value={saleLocationId} onChange={(event) => setSaleLocationId(event.target.value)} required>
                <option value="">Pilih kendaraan/lokasi sales</option>
                {validLocations.map((location) => <option key={location.id} value={location.id}>{location.name}</option>)}
              </select>
            </label>
            <div className="operation-lines">
              {saleLines.map((line, index) => (
                <div className="operation-item sale-line" key={index}>
                  <label className="field-label">Barang{productSelect(line.product_id, (value) => setSaleLines((current) => current.map((item, i) => i === index ? { ...item, product_id: value } : item)) )}</label>
                  <label className="field-label">Jumlah<input className="input" type="number" min="0.000001" step="0.000001" value={line.quantity} onChange={(event) => setSaleLines((current) => current.map((item, i) => i === index ? { ...item, quantity: event.target.value } : item))} required /></label>
                  {saleLines.length > 1 && <button type="button" className="btn-remove" onClick={() => setSaleLines((current) => current.filter((_, i) => i !== index))}>Hapus</button>}
                </div>
              ))}
            </div>
            <button type="button" className="btn-quiet" onClick={() => setSaleLines((current) => [...current, newSaleLine()])}>+ Tambah barang</button>
            <button className="btn-primary operation-submit" disabled={busy !== "" || products.length === 0 || salespeople.length === 0 || validLocations.length === 0}>{busy === "sale" ? <LoaderCircle className="spin" size={17}/> : null} Posting penjualan</button>
          </form>
        </section>

        <section className="surface operation-card">
          <div className="operation-heading"><div className="module-icon"><RotateCcw size={20}/></div><div><h2>Retur stok ke gudang</h2><p>Untuk sisa barang yang dikembalikan dari kendaraan/lokasi sales, bukan refund pelanggan.</p></div></div>
          <form onSubmit={submitReturn}>
            <label className="field-label">Nomor retur<input className="input" value={returnNo} onChange={(event) => setReturnNo(event.target.value)} placeholder="RT-20261227-001" required /></label>
            <label className="field-label">Barang berasal dari
              <select className="input" value={returnLocationId} onChange={(event) => setReturnLocationId(event.target.value)} required>
                <option value="">Pilih kendaraan/lokasi sales</option>
                {validLocations.map((location) => <option key={location.id} value={location.id}>{location.name}</option>)}
              </select>
            </label>
            <div className="operation-lines">
              {returnLines.map((line, index) => (
                <div className="operation-item return-line" key={index}>
                  <label className="field-label">Barang{productSelect(line.product_id, (value) => setReturnLines((current) => current.map((item, i) => i === index ? { ...item, product_id: value } : item)))}</label>
                  <label className="field-label">Jumlah<input className="input" type="number" min="0.000001" step="0.000001" value={line.quantity} onChange={(event) => setReturnLines((current) => current.map((item, i) => i === index ? { ...item, quantity: event.target.value } : item))} required /></label>
                  <label className="field-label">Kondisi
                    <select className="input" value={line.condition} onChange={(event) => setReturnLines((current) => current.map((item, i) => i === index ? { ...item, condition: event.target.value } : item))}>
                      <option value="good">Baik</option><option value="damaged">Rusak</option><option value="reject">Reject</option><option value="expired">Kedaluwarsa</option>
                    </select>
                  </label>
                  {returnLines.length > 1 && <button type="button" className="btn-remove" onClick={() => setReturnLines((current) => current.filter((_, i) => i !== index))}>Hapus</button>}
                </div>
              ))}
            </div>
            <button type="button" className="btn-quiet" onClick={() => setReturnLines((current) => [...current, newReturnLine()])}>+ Tambah barang</button>
            <button className="btn-primary operation-submit" disabled={busy !== "" || products.length === 0 || validLocations.length === 0}>{busy === "return" ? <LoaderCircle className="spin" size={17}/> : null} Posting retur ke gudang</button>
          </form>
        </section>
      </div>
      <p className="page-footnote">Nominal penjualan, harga satuan, dan HPP hanya dapat dilihat Admin. Pencatatan Gudang hanya mengirim barang, jumlah, sales, dan lokasi.</p>
    </section>
  );
}
