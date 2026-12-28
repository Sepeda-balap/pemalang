"use client";

import { useMemo, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { LoaderCircle, Pencil, Plus, Trash2, X } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

type UnitOption = { id: string; code: string; name: string; factor: number };
type ProductOption = { id: string; sku: string; name: string; base_unit_id: string; unit_options: UnitOption[] };
type LocationOption = { id: string; name: string; location_type: string };
export type ReturnEditRecord = {
  id: string; return_no: string; source_location_id: string; destination_location_id: string;
  return_date: string; notes: string | null; status: string;
  items: { id: string; product_id: string; unit_id: string; quantity: number; condition: string; notes: string | null }[];
};
type DraftItem = { product_id: string; unit_id: string; quantity: string; condition: string; notes: string };
const blankItem = (): DraftItem => ({ product_id: "", unit_id: "", quantity: "1", condition: "good", notes: "" });

export function ReturnEditButton({ returnRecord, products, locations, today, admin }: {
  returnRecord: ReturnEditRecord; products: ProductOption[]; locations: LocationOption[]; today: string; admin: boolean;
}) {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);
  const [open, setOpen] = useState(false);
  const [number, setNumber] = useState(returnRecord.return_no);
  const [source, setSource] = useState(returnRecord.source_location_id);
  const [date, setDate] = useState(returnRecord.return_date);
  const [notes, setNotes] = useState(returnRecord.notes ?? "");
  const [items, setItems] = useState<DraftItem[]>(returnRecord.items.map((item) => ({
    product_id: item.product_id, unit_id: item.unit_id, quantity: String(item.quantity),
    condition: item.condition, notes: item.notes ?? "",
  })));
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const productById = useMemo(() => new Map(products.map((item) => [item.id, item])), [products]);
  const sourceLocations = locations.filter((item) => ["vehicle", "salesperson"].includes(item.location_type));
  const destination = locations.find((item) => item.location_type === "central_warehouse");
  const patch = (index: number, value: Partial<DraftItem>) =>
    setItems((current) => current.map((item, i) => i === index ? { ...item, ...value } : item));

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage(null);
    try {
      if (!destination) throw new Error("Lokasi Gudang Pusat belum tersedia.");
      if (!number.trim()) throw new Error("Nomor retur wajib diisi.");
      if (!sourceLocations.some((item) => item.id === source)) throw new Error("Pilih lokasi asal retur.");
      if (!date || date > today || (!admin && date !== today)) throw new Error("Tanggal retur tidak sesuai batas edit.");
      const payload = items.map((item) => {
        const product = productById.get(item.product_id);
        const quantity = Number(item.quantity);
        if (!product) throw new Error("Pilih barang pada setiap baris.");
        if (!product.unit_options.some((unit) => unit.id === item.unit_id)) throw new Error("Pilih satuan yang sesuai dengan barang.");
        if (!Number.isFinite(quantity) || quantity <= 0) throw new Error("Jumlah harus lebih dari nol.");
        return { product_id: product.id, unit_id: item.unit_id, quantity, condition: item.condition, notes: item.notes.trim() || null };
      });
      const seen = new Set<string>();
      for (const item of payload) {
        const key = item.product_id + ":" + item.condition;
        if (seen.has(key)) throw new Error("Barang yang sama dengan kondisi yang sama harus digabung meskipun satuannya berbeda.");
        seen.add(key);
      }
      const { error } = await supabase.rpc("rpc_update_stock_return" as never, {
        p_return_id: returnRecord.id, p_return_no: number.trim(),
        p_source_location_id: source, p_destination_location_id: destination.id,
        p_return_date: date, p_items: payload, p_notes: notes.trim() || null,
      } as never);
      if (error) throw error;
      setOpen(false);
      router.refresh();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Edit retur gagal disimpan.");
    } finally {
      setBusy(false);
    }
  }

  if (returnRecord.status !== "posted" || (!admin && returnRecord.return_date !== today)) return null;
  return <>
    <button type="button" className="btn-quiet transaction-edit-button" onClick={() => { setMessage(null); setOpen(true); }}>
      <Pencil size={14}/> Edit
    </button>
    {open && <div className="floating-workspace-backdrop transfer-edit-backdrop" role="presentation" onMouseDown={(event) => {
      if (event.target === event.currentTarget && !busy) setOpen(false);
    }}>
      <section className="floating-workspace-dialog transfer-edit-dialog" role="dialog" aria-modal="true" aria-label="Edit retur stok">
        <header className="floating-workspace-header">
          <div><span className="eyebrow">SEPEDA BALLAP</span><h2>Edit retur stok</h2></div>
          <button type="button" className="icon-button" aria-label="Tutup" onClick={() => setOpen(false)} disabled={busy}><X size={19}/></button>
        </header>
        <div className="floating-workspace-content">
          {message && <div className="operation-message error" role="alert">{message}</div>}
          <form onSubmit={submit} className="transfer-edit-form">
            <div className="operation-grid">
              <label className="field-label">Nomor retur<input className="input" value={number} onChange={(event) => setNumber(event.target.value)} required/></label>
              <label className="field-label">Tanggal retur<input className="input" type="date" value={date} max={today} readOnly={!admin} onChange={(event) => setDate(event.target.value)} required/></label>
              <label className="field-label">Barang berasal dari<select className="input" value={source} onChange={(event) => setSource(event.target.value)} required>{sourceLocations.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
              <label className="field-label">Lokasi tujuan<input className="input" value={destination?.name ?? "Gudang Pusat"} readOnly/></label>
            </div>
            <div className="transfer-edit-lines">
              {items.map((item, index) => {
                const product = productById.get(item.product_id);
                return <div className="operation-item" key={index}>
                  <label className="field-label">Barang<select className="input" value={item.product_id} onChange={(event) => {
                    const selected = productById.get(event.target.value);
                    patch(index, { product_id: event.target.value, unit_id: selected?.base_unit_id ?? "" });
                  }} required><option value="">Pilih barang</option>{products.map((entry) => <option key={entry.id} value={entry.id}>{entry.sku} · {entry.name}</option>)}</select></label>
                  <label className="field-label">Satuan<select className="input" value={item.unit_id} onChange={(event) => patch(index, { unit_id: event.target.value })} required disabled={!product}><option value="">Pilih satuan</option>{(product?.unit_options ?? []).map((unit) => <option key={unit.id} value={unit.id}>{unit.code} · {unit.name}</option>)}</select></label>
                  <label className="field-label">Jumlah<input className="input" type="number" min="0.000001" step="0.000001" value={item.quantity} onChange={(event) => patch(index, { quantity: event.target.value })} required/></label>
                  <label className="field-label">Kondisi<select className="input" value={item.condition} onChange={(event) => patch(index, { condition: event.target.value })}><option value="good">Baik</option><option value="damaged">Rusak</option><option value="reject">Reject</option><option value="expired">Kedaluwarsa</option></select></label>
                  <label className="field-label">Catatan barang<input className="input" value={item.notes} onChange={(event) => patch(index, { notes: event.target.value })}/></label>
                  {items.length > 1 && <button type="button" className="btn-remove" onClick={() => setItems((current) => current.filter((_, i) => i !== index))}><Trash2 size={14}/> Hapus baris</button>}
                </div>;
              })}
            </div>
            <button type="button" className="btn-quiet" onClick={() => setItems((current) => [...current, blankItem()])}><Plus size={15}/> Tambah barang</button>
            <label className="field-label">Catatan retur<textarea className="input operation-textarea" value={notes} onChange={(event) => setNotes(event.target.value)}/></label>
            <div className="operation-message warning">Perubahan membalik pergerakan retur lama dan mencatat pergerakan pengganti. Edit ditolak jika stok sudah digunakan atau HPP barang sudah terpengaruh transaksi berikutnya. Setiap retur hanya dapat diedit sekali melalui alur ini.</div>
            <button className="btn-primary operation-submit" disabled={busy || products.length === 0 || sourceLocations.length === 0}>{busy ? <LoaderCircle size={16} className="spin"/> : <Pencil size={16}/>} Simpan perubahan</button>
          </form>
        </div>
      </section>
    </div>}
  </>;
}
