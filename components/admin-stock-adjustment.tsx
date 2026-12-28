"use client";

import { useMemo, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { ClipboardCheck, LoaderCircle, Plus, Trash2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

type Product = { id: string; sku: string; name: string; base_unit_id: string };
type Unit = { id: string; code: string; name: string };
type Location = { id: string; name: string; location_type: string };
type AdjustmentLine = { product_id: string; unit_id: string; quantity: string; condition: string; direction: string; unit_cost: string };
const blankLine = (): AdjustmentLine => ({ product_id: "", unit_id: "", quantity: "1", condition: "good", direction: "increase", unit_cost: "" });

export function AdminStockAdjustment({
  products,
  units,
  locations,
  today,
}: {
  products: Product[];
  units: Unit[];
  locations: Location[];
  today: string;
}) {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);
  const [adjustmentNo, setAdjustmentNo] = useState("");
  const [locationId, setLocationId] = useState("");
  const [reason, setReason] = useState("");
  const [lines, setLines] = useState<AdjustmentLine[]>([blankLine()]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ kind: "success" | "error"; text: string } | null>(null);
  const productById = useMemo(() => new Map(products.map((product) => [product.id, product])), [products]);
  const unitById = useMemo(() => new Map(units.map((unit) => [unit.id, unit])), [units]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage(null);
    try {
      if (!adjustmentNo.trim()) throw new Error("Nomor penyesuaian wajib diisi.");
      if (!locationId) throw new Error("Pilih lokasi stok.");
      if (reason.trim().length < 5) throw new Error("Alasan penyesuaian minimal 5 karakter.");
      const seen = new Set<string>();
      const items = lines.map((line) => {
        const product = productById.get(line.product_id);
        const unit = unitById.get(line.unit_id);
        const quantity = Number(line.quantity);
        const unitCost = line.unit_cost.trim() === "" ? null : Number(line.unit_cost);
        if (!product || !unit) throw new Error("Pilih barang dan satuan pada setiap baris.");
        if (!Number.isFinite(quantity) || quantity <= 0) throw new Error("Jumlah harus lebih dari nol.");
        if (unitCost !== null && (!Number.isFinite(unitCost) || unitCost < 0)) throw new Error("Biaya satuan tidak valid.");
        const key = [product.id, unit.id, line.condition, line.direction].join(":");
        if (seen.has(key)) throw new Error("Kombinasi barang, satuan, kondisi, dan arah tidak boleh berulang.");
        seen.add(key);
        return {
          product_id: product.id,
          unit_id: unit.id,
          quantity,
          condition: line.condition,
          direction: line.direction,
          unit_cost: unitCost,
        };
      });
      const { error } = await supabase.rpc("rpc_admin_adjust_stock" as never, {
        p_adjustment_no: adjustmentNo.trim(),
        p_adjustment_date: today,
        p_location_id: locationId,
        p_items: items,
        p_reason: reason.trim(),
      } as never);
      if (error) throw error;
      setAdjustmentNo("");
      setReason("");
      setLines([blankLine()]);
      setMessage({ kind: "success", text: "Penyesuaian stok berhasil diposting. Ledger jumlah dan nilai HPP diperbarui serta dicatat di audit log." });
      router.refresh();
    } catch (error) {
      setMessage({ kind: "error", text: error instanceof Error ? error.message : "Penyesuaian stok gagal diproses." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="surface operation-card admin-stock-adjustment">
      <div className="operation-heading">
        <div className="module-icon"><ClipboardCheck size={20}/></div>
        <div><h2>Penyesuaian stok fisik</h2><p>Admin mencatat selisih hasil stock opname dengan alasan wajib. Penyesuaian masuk/keluar memperbarui jumlah dan nilai persediaan.</p></div>
      </div>
      {message && <div className={message.kind === "success" ? "operation-message success" : "operation-message error"} role="status">{message.text}</div>}
      <form onSubmit={submit}>
        <div className="operation-grid">
          <label className="field-label">Nomor penyesuaian<input className="input" value={adjustmentNo} onChange={(event) => setAdjustmentNo(event.target.value)} placeholder="ADJ-20261228-001" required/></label>
          <label className="field-label">Lokasi stok<select className="input" value={locationId} onChange={(event) => setLocationId(event.target.value)} required><option value="">Pilih lokasi</option>{locations.map((location) => <option key={location.id} value={location.id}>{location.name}</option>)}</select></label>
          <label className="field-label">Alasan / hasil stock opname<input className="input" value={reason} onChange={(event) => setReason(event.target.value)} minLength={5} required placeholder="Contoh: selisih hitung fisik"/></label>
        </div>
        <div className="operation-lines">
          {lines.map((line, index) => {
            const product = productById.get(line.product_id);
            return <div className="operation-item adjustment-line" key={index}>
              <label className="field-label">Barang<select className="input" value={line.product_id} onChange={(event) => { const selected = productById.get(event.target.value); setLines((current) => current.map((item, i) => i === index ? { ...item, product_id: event.target.value, unit_id: selected?.base_unit_id ?? "" } : item)); }} required><option value="">Pilih barang</option>{products.map((item) => <option key={item.id} value={item.id}>{item.sku} · {item.name}</option>)}</select></label>
              <label className="field-label">Arah<select className="input" value={line.direction} onChange={(event) => setLines((current) => current.map((item, i) => i === index ? { ...item, direction: event.target.value } : item))}><option value="increase">Tambah</option><option value="decrease">Kurangi</option></select></label>
              <label className="field-label">Kondisi<select className="input" value={line.condition} onChange={(event) => setLines((current) => current.map((item, i) => i === index ? { ...item, condition: event.target.value } : item))}><option value="good">Baik</option><option value="damaged">Rusak</option><option value="reject">Reject</option><option value="expired">Kedaluwarsa</option></select></label>
              <label className="field-label">Jumlah<input className="input" type="number" min="0.000001" step="0.000001" value={line.quantity} onChange={(event) => setLines((current) => current.map((item, i) => i === index ? { ...item, quantity: event.target.value } : item))} required/></label>
              <label className="field-label">Biaya/unit saat tambah (Rp)<input className="input" type="number" min="0" step="0.01" value={line.unit_cost} onChange={(event) => setLines((current) => current.map((item, i) => i === index ? { ...item, unit_cost: event.target.value } : item))} placeholder="Otomatis dari biaya rata-rata"/></label>
              <span className="field-hint">{product ? unitById.get(product.base_unit_id)?.code ?? "Satuan dasar" : "Pilih barang terlebih dahulu"}</span>
              {lines.length > 1 && <button type="button" className="btn-remove" aria-label={`Hapus baris ${index + 1}`} onClick={() => setLines((current) => current.filter((_, i) => i !== index))}><Trash2 size={15}/> Hapus</button>}
            </div>;
          })}
        </div>
        <div className="operation-grid">
          <button type="button" className="btn-quiet" onClick={() => setLines((current) => [...current, blankLine()])}><Plus size={15}/> Tambah barang</button>
          <button className="btn-primary operation-submit" disabled={busy || products.length === 0 || locations.length === 0}>{busy ? <LoaderCircle className="spin" size={16}/> : <ClipboardCheck size={16}/>} Posting penyesuaian</button>
        </div>
      </form>
      <p className="page-footnote">Jika biaya/unit dikosongkan, sistem memakai biaya rata-rata pool terkait. Untuk penambahan stok produk yang belum memiliki biaya rata-rata, Admin wajib mengisi biaya per satuan.</p>
    </section>
  );
}
