"use client";

import { useMemo, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { LoaderCircle, Pencil, Plus, Trash2, X } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

type UnitOption = { id: string; code: string; name: string; factor: number };
type ProductOption = { id: string; sku: string; name: string; base_unit_id: string; unit_options: UnitOption[] };
type SupplierOption = { id: string; name: string };
type ReceiptItem = { id: string; product_id: string; unit_id: string; quantity: number; condition: string; notes: string | null };
export type ReceiptEditRecord = {
  id: string; receipt_no: string; supplier_id: string | null; receipt_date: string;
  notes: string | null; status: string; items: ReceiptItem[];
};
type DraftItem = { product_id: string; unit_id: string; quantity: string; condition: string; notes: string };
const blankItem = (): DraftItem => ({ product_id: "", unit_id: "", quantity: "1", condition: "good", notes: "" });

export function ReceiptEditButton({ receipt, products, suppliers, today, admin }: {
  receipt: ReceiptEditRecord; products: ProductOption[]; suppliers: SupplierOption[]; today: string; admin: boolean;
}) {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);
  const [open, setOpen] = useState(false);
  const [number, setNumber] = useState(receipt.receipt_no);
  const [supplier, setSupplier] = useState(receipt.supplier_id ?? "");
  const [date, setDate] = useState(receipt.receipt_date);
  const [notes, setNotes] = useState(receipt.notes ?? "");
  const [items, setItems] = useState<DraftItem[]>(receipt.items.map((item) => ({
    product_id: item.product_id, unit_id: item.unit_id, quantity: String(item.quantity),
    condition: item.condition, notes: item.notes ?? "",
  })));
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const productById = useMemo(() => new Map(products.map((item) => [item.id, item])), [products]);
  const patch = (index: number, value: Partial<DraftItem>) =>
    setItems((current) => current.map((item, i) => i === index ? { ...item, ...value } : item));

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage(null);
    try {
      if (!number.trim()) throw new Error("Nomor penerimaan wajib diisi.");
      if (!date || date > today || (!admin && date !== today)) throw new Error("Tanggal penerimaan tidak sesuai batas edit.");
      const payload = items.map((item) => {
        const product = productById.get(item.product_id);
        const quantity = Number(item.quantity);
        if (!product) throw new Error("Pilih barang pada setiap baris.");
        if (!item.unit_id || !product.unit_options.some((unit) => unit.id === item.unit_id)) throw new Error("Pilih satuan yang sesuai dengan barang.");
        if (!Number.isFinite(quantity) || quantity <= 0) throw new Error("Jumlah harus lebih dari nol.");
        return { product_id: product.id, unit_id: item.unit_id, quantity, condition: item.condition, notes: item.notes.trim() || null };
      });
      const { error } = await supabase.rpc("rpc_update_pending_goods_receipt" as never, {
        p_receipt_id: receipt.id, p_receipt_no: number.trim(), p_supplier_id: supplier || null,
        p_receipt_date: date, p_items: payload, p_notes: notes.trim() || null,
      } as never);
      if (error) throw error;
      setOpen(false);
      router.refresh();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Edit penerimaan gagal disimpan.");
    } finally {
      setBusy(false);
    }
  }

  if (receipt.status !== "pending_pricing" || (!admin && receipt.receipt_date !== today)) return null;
  return <>
    <button type="button" className="btn-quiet transaction-edit-button" onClick={() => { setMessage(null); setOpen(true); }}>
      <Pencil size={14}/> Edit
    </button>
    {open && <div className="floating-workspace-backdrop transfer-edit-backdrop" role="presentation" onMouseDown={(event) => {
      if (event.target === event.currentTarget && !busy) setOpen(false);
    }}>
      <section className="floating-workspace-dialog transfer-edit-dialog" role="dialog" aria-modal="true" aria-label="Edit penerimaan barang">
        <header className="floating-workspace-header">
          <div><span className="eyebrow">SEPEDA BALLAP</span><h2>Edit penerimaan barang</h2></div>
          <button type="button" className="icon-button" aria-label="Tutup" onClick={() => setOpen(false)} disabled={busy}><X size={19}/></button>
        </header>
        <div className="floating-workspace-content">
          {message && <div className="operation-message error" role="alert">{message}</div>}
          <form onSubmit={submit} className="transfer-edit-form">
            <div className="operation-grid">
              <label className="field-label">Nomor penerimaan<input className="input" value={number} onChange={(event) => setNumber(event.target.value)} required/></label>
              <label className="field-label">Tanggal penerimaan<input className="input" type="date" value={date} max={today} readOnly={!admin} onChange={(event) => setDate(event.target.value)} required/></label>
              <label className="field-label">Pemasok<select className="input" value={supplier} onChange={(event) => setSupplier(event.target.value)}><option value="">Tanpa pemasok</option>{suppliers.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
              <label className="field-label">Lokasi tujuan<input className="input" value="Gudang pusat" readOnly/></label>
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
            <label className="field-label">Catatan penerimaan<textarea className="input operation-textarea" value={notes} onChange={(event) => setNotes(event.target.value)}/></label>
            <div className="operation-message warning">Editor ini hanya untuk penerimaan yang belum diposting. Harga dan saldo stok belum berubah. Setelah Admin memposting, perubahan isi transaksi memerlukan proses koreksi HPP tersendiri.</div>
            <button className="btn-primary operation-submit" disabled={busy || products.length === 0}>{busy ? <LoaderCircle size={16} className="spin"/> : <Pencil size={16}/>} Simpan perubahan</button>
          </form>
        </div>
      </section>
    </div>}
  </>;
}
