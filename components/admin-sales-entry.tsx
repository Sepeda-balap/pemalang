"use client";

import { useMemo, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { LoaderCircle, Plus, ShoppingCart, Trash2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

type Product = { id: string; sku: string; name: string; base_unit_id: string; unit: string };
type Location = { id: string; name: string; location_type: string; salesperson_id?: string | null };
type Salesperson = { id: string; full_name: string };
type SaleLine = { product_id: string; quantity: string; discount_amount: string };

const blankLine = (): SaleLine => ({ product_id: "", quantity: "1", discount_amount: "0" });

export function AdminSalesEntry({
  products,
  locations,
  salespeople,
  today,
}: {
  products: Product[];
  locations: Location[];
  salespeople: Salesperson[];
  today: string;
}) {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);
  const [saleNo, setSaleNo] = useState("");
  const [salespersonId, setSalespersonId] = useState("");
  const [sourceLocationId, setSourceLocationId] = useState("");
  const [lines, setLines] = useState<SaleLine[]>([blankLine()]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ kind: "success" | "error"; text: string } | null>(null);
  const productById = useMemo(() => new Map(products.map((product) => [product.id, product])), [products]);
  const validLocations = locations.filter((location) => ["vehicle", "salesperson"].includes(location.location_type));
  const selectedLocation = validLocations.find((location) => location.id === sourceLocationId);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage(null);
    try {
      if (!saleNo.trim()) throw new Error("Nomor penjualan wajib diisi.");
      if (!salespersonId) throw new Error("Pilih sales yang melakukan penjualan.");
      if (!sourceLocationId) throw new Error("Pilih sumber stok kendaraan/lokasi sales.");
      const seen = new Set<string>();
      const items = lines.map((line) => {
        const product = productById.get(line.product_id);
        const quantity = Number(line.quantity);
        const discount = Number(line.discount_amount || "0");
        if (!product) throw new Error("Pilih barang pada setiap baris penjualan.");
        if (!Number.isFinite(quantity) || quantity <= 0) throw new Error("Jumlah penjualan harus lebih dari nol.");
        if (!Number.isFinite(discount) || discount < 0) throw new Error("Diskon harus berupa nominal rupiah nol atau lebih.");
        if (seen.has(product.id)) throw new Error("Barang yang sama muncul lebih dari sekali. Gabungkan jumlah dan diskonnya dalam satu baris.");
        seen.add(product.id);
        return {
          product_id: product.id,
          source_location_id: sourceLocationId,
          unit_id: product.base_unit_id,
          quantity,
          discount_amount: discount,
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
      setLines([blankLine()]);
      setMessage({ kind: "success", text: "Penjualan berhasil diposting. Omzet bersih dihitung setelah diskon; HPP dan pengurangan stok diproses otomatis." });
      router.refresh();
    } catch (error) {
      setMessage({ kind: "error", text: error instanceof Error ? error.message : "Penjualan gagal diproses." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="surface operation-card admin-sales-entry">
      <div className="operation-heading">
        <div className="module-icon"><ShoppingCart size={20}/></div>
        <div>
          <h2>Catat penjualan</h2>
          <p>Admin memilih sales dan sumber stok, serta memasukkan diskon nominal per barang. Harga jual dan HPP dibaca dari data privat sistem.</p>
        </div>
      </div>
      {message && <div className={message.kind === "success" ? "operation-message success" : "operation-message error"} role="status">{message.text}</div>}
      <form onSubmit={submit}>
        <div className="operation-grid">
          <label className="field-label">Nomor penjualan
            <input className="input" value={saleNo} onChange={(event) => setSaleNo(event.target.value)} placeholder="JL-20261228-001" required/>
          </label>
          <label className="field-label">Sales
            <select className="input" value={salespersonId} onChange={(event) => setSalespersonId(event.target.value)} disabled={selectedLocation?.location_type === "salesperson"} required>
              <option value="">Pilih sales</option>
              {salespeople.map((person) => <option key={person.id} value={person.id}>{person.full_name}</option>)}
            </select>
          </label>
          <label className="field-label">Sumber stok
            <select className="input" value={sourceLocationId} onChange={(event) => { const nextId = event.target.value; const location = validLocations.find((item) => item.id === nextId); setSourceLocationId(nextId); if (location?.location_type === "salesperson" && location.salesperson_id) setSalespersonId(location.salesperson_id); }} required>
              <option value="">Pilih kendaraan/lokasi sales</option>
              {validLocations.map((location) => <option key={location.id} value={location.id}>{location.name}</option>)}
            </select>
          </label>
        </div>
        <div className="operation-lines">
          {lines.map((line, index) => (
            <div className="operation-item sale-line" key={index}>
              <label className="field-label">Barang
                <select className="input" value={line.product_id} onChange={(event) => setLines((current) => current.map((item, i) => i === index ? { ...item, product_id: event.target.value } : item))} required>
                  <option value="">Pilih barang</option>
                  {products.map((product) => <option key={product.id} value={product.id}>{product.sku} · {product.name} ({product.unit})</option>)}
                </select>
              </label>
              <label className="field-label">Jumlah
                <input className="input" type="number" min="0.000001" step="0.000001" value={line.quantity} onChange={(event) => setLines((current) => current.map((item, i) => i === index ? { ...item, quantity: event.target.value } : item))} required/>
              </label>
              <label className="field-label">Diskon (Rp)
                <input className="input" type="number" min="0" step="0.01" value={line.discount_amount} onChange={(event) => setLines((current) => current.map((item, i) => i === index ? { ...item, discount_amount: event.target.value } : item))} required/>
              </label>
              {lines.length > 1 && <button type="button" className="btn-remove" aria-label={`Hapus barang ${index + 1}`} onClick={() => setLines((current) => current.filter((_, i) => i !== index))}><Trash2 size={15}/> Hapus</button>}
            </div>
          ))}
        </div>
        <div className="operation-grid">
          <button type="button" className="btn-quiet" onClick={() => setLines((current) => [...current, blankLine()])}><Plus size={15}/> Tambah barang</button>
          <button className="btn-primary operation-submit" disabled={busy || products.length === 0 || salespeople.length === 0 || validLocations.length === 0}>
            {busy ? <LoaderCircle className="spin" size={16}/> : <ShoppingCart size={16}/>} Posting penjualan
          </button>
        </div>
      </form>
      <p className="page-footnote">Penjualan hanya dapat diposting oleh Admin. Jika sumber stok adalah lokasi sales, sales otomatis mengikuti pemilik lokasi. Jika sumber kendaraan, driver diambil dari penugasan kendaraan yang aktif.</p>
    </section>
  );
}
