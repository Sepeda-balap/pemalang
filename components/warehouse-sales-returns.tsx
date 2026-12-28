"use client";

import { useMemo, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { LoaderCircle, Plus, RotateCcw, Trash2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

type Product = { id: string; sku: string; name: string; base_unit_id: string; unit: string };
type Location = { id: string; name: string; location_type: string };
type ReturnLine = { product_id: string; quantity: string; condition: string };
const blankLine = (): ReturnLine => ({ product_id: "", quantity: "1", condition: "good" });

export function WarehouseSalesReturns({
  products,
  locations,
  today,
  centralWarehouseId,
}: {
  products: Product[];
  locations: Location[];
  today: string;
  centralWarehouseId: string;
}) {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);
  const [returnNo, setReturnNo] = useState("");
  const [sourceLocationId, setSourceLocationId] = useState("");
  const [lines, setLines] = useState<ReturnLine[]>([blankLine()]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ kind: "success" | "error"; text: string } | null>(null);
  const productById = useMemo(() => new Map(products.map((product) => [product.id, product])), [products]);
  const validLocations = locations.filter((location) => ["vehicle", "salesperson"].includes(location.location_type));

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage(null);
    try {
      if (!returnNo.trim()) throw new Error("Nomor retur wajib diisi.");
      if (!sourceLocationId) throw new Error("Pilih kendaraan/lokasi sales asal barang.");
      const seen = new Set<string>();
      const items = lines.map((line) => {
        const product = productById.get(line.product_id);
        const quantity = Number(line.quantity);
        if (!product) throw new Error("Pilih barang pada setiap baris retur.");
        if (!Number.isFinite(quantity) || quantity <= 0) throw new Error("Jumlah retur harus lebih dari nol.");
        const lineKey = product.id + ":" + line.condition;
        if (seen.has(lineKey)) throw new Error("Barang dengan kondisi yang sama muncul lebih dari sekali. Gabungkan jumlahnya.");
        seen.add(lineKey);
        return { product_id: product.id, unit_id: product.base_unit_id, quantity, condition: line.condition };
      });
      const { error } = await supabase.rpc("rpc_create_stock_return" as never, {
        p_return_no: returnNo.trim(),
        p_source_location_id: sourceLocationId,
        p_destination_location_id: centralWarehouseId,
        p_return_date: today,
        p_items: items,
        p_notes: null,
      } as never);
      if (error) throw error;
      setReturnNo("");
      setLines([blankLine()]);
      setMessage({ kind: "success", text: "Retur stok berhasil diposting. Barang baik kembali siap jual; barang rusak/reject/kedaluwarsa masuk saldo non-sellable." });
      router.refresh();
    } catch (error) {
      setMessage({ kind: "error", text: error instanceof Error ? error.message : "Retur gagal diproses." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="surface operation-card warehouse-returns">
      <div className="operation-heading">
        <div className="module-icon"><RotateCcw size={20}/></div>
        <div><h2>Retur stok ke gudang</h2><p>Catat sisa barang dari kendaraan/lokasi sales yang dikembalikan ke gudang pusat. Pilih kondisi setiap barang.</p></div>
      </div>
      {message && <div className={message.kind === "success" ? "operation-message success" : "operation-message error"} role="status">{message.text}</div>}
      <form onSubmit={submit}>
        <div className="operation-grid">
          <label className="field-label">Nomor retur
            <input className="input" value={returnNo} onChange={(event) => setReturnNo(event.target.value)} placeholder="RT-20261228-001" required/>
          </label>
          <label className="field-label">Barang berasal dari
            <select className="input" value={sourceLocationId} onChange={(event) => setSourceLocationId(event.target.value)} required>
              <option value="">Pilih kendaraan/lokasi sales</option>
              {validLocations.map((location) => <option key={location.id} value={location.id}>{location.name}</option>)}
            </select>
          </label>
        </div>
        <div className="operation-lines">
          {lines.map((line, index) => (
            <div className="operation-item return-line" key={index}>
              <label className="field-label">Barang
                <select className="input" value={line.product_id} onChange={(event) => setLines((current) => current.map((item, i) => i === index ? { ...item, product_id: event.target.value } : item))} required>
                  <option value="">Pilih barang</option>
                  {products.map((product) => <option key={product.id} value={product.id}>{product.sku} · {product.name} ({product.unit})</option>)}
                </select>
              </label>
              <label className="field-label">Jumlah
                <input className="input" type="number" min="0.000001" step="0.000001" value={line.quantity} onChange={(event) => setLines((current) => current.map((item, i) => i === index ? { ...item, quantity: event.target.value } : item))} required/>
              </label>
              <label className="field-label">Kondisi
                <select className="input" value={line.condition} onChange={(event) => setLines((current) => current.map((item, i) => i === index ? { ...item, condition: event.target.value } : item))}>
                  <option value="good">Baik</option><option value="damaged">Rusak</option><option value="reject">Reject</option><option value="expired">Kedaluwarsa</option>
                </select>
              </label>
              {lines.length > 1 && <button type="button" className="btn-remove" aria-label={`Hapus barang ${index + 1}`} onClick={() => setLines((current) => current.filter((_, i) => i !== index))}><Trash2 size={15}/> Hapus</button>}
            </div>
          ))}
        </div>
        <div className="operation-grid">
          <button type="button" className="btn-quiet" onClick={() => setLines((current) => [...current, blankLine()])}><Plus size={15}/> Tambah barang</button>
          <button className="btn-primary operation-submit" disabled={busy || products.length === 0 || validLocations.length === 0}>
            {busy ? <LoaderCircle className="spin" size={16}/> : <RotateCcw size={16}/>} Posting retur ke gudang
          </button>
        </div>
      </form>
      <p className="page-footnote">Form Gudang tidak memuat harga, omzet, diskon, atau HPP. Retur ini adalah pengembalian sisa stok, bukan refund pelanggan.</p>
    </section>
  );
}
