"use client";

import { useMemo, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { LoaderCircle, Pencil, Plus, Trash2, X } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

type UnitOption = { id: string; code: string; name: string; factor: number };
type ProductOption = { id: string; sku: string; name: string; base_unit_id: string; unit_options: UnitOption[] };
type LocationOption = { id: string; name: string; location_type: string; salesperson_id?: string | null };
type SalespersonOption = { id: string; full_name: string };
type DraftLine = { product_id: string; unit_id: string; quantity: string; discount_amount: string };
const blankLine = (): DraftLine => ({ product_id: "", unit_id: "", quantity: "1", discount_amount: "0" });

export type SaleEditRecord = {
  id: string; sale_no: string; sale_date: string; salesperson_id: string;
  driver_id_snapshot: string | null; notes: string | null; salesperson_name: string;
  items: { id: string; product_id: string; source_location_id: string; unit_id: string; quantity: number; discount_amount: number }[];
};

export function SaleEditButton({ sale, products, locations, salespeople, today }: {
  sale: SaleEditRecord; products: ProductOption[]; locations: LocationOption[];
  salespeople: SalespersonOption[]; today: string;
}) {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);
  const [open, setOpen] = useState(false);
  const [number, setNumber] = useState(sale.sale_no);
  const [date, setDate] = useState(sale.sale_date);
  const [salesperson, setSalesperson] = useState(sale.salesperson_id);
  const [source, setSource] = useState(sale.items[0]?.source_location_id ?? "");
  const [notes, setNotes] = useState(sale.notes ?? "");
  const [reason, setReason] = useState("");
  const [items, setItems] = useState<DraftLine[]>(sale.items.map((item) => ({
    product_id: item.product_id, unit_id: item.unit_id, quantity: String(item.quantity),
    discount_amount: String(item.discount_amount),
  })));
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const productById = useMemo(() => new Map(products.map((item) => [item.id, item])), [products]);
  const validLocations = locations.filter((item) => ["vehicle", "salesperson"].includes(item.location_type));
  const selectedLocation = validLocations.find((item) => item.id === source);
  const patch = (index: number, value: Partial<DraftLine>) =>
    setItems((current) => current.map((item, i) => i === index ? { ...item, ...value } : item));

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setMessage(null);
    try {
      if (!number.trim()) throw new Error("Nomor penjualan wajib diisi.");
      if (!source || !validLocations.some((item) => item.id === source)) throw new Error("Pilih sumber stok kendaraan/lokasi sales.");
      if (!salespeople.some((item) => item.id === salesperson)) throw new Error("Pilih sales yang aktif.");
      if (!date || date > today) throw new Error("Tanggal penjualan tidak boleh melewati hari ini.");
      const payload = items.map((item) => {
        const product = productById.get(item.product_id);
        const quantity = Number(item.quantity), discount = Number(item.discount_amount || "0");
        if (!product) throw new Error("Pilih barang pada setiap baris.");
        if (!product.unit_options.some((unit) => unit.id === item.unit_id)) throw new Error("Pilih satuan yang sesuai dengan barang.");
        if (!Number.isFinite(quantity) || quantity <= 0) throw new Error("Jumlah harus lebih dari nol.");
        if (!Number.isFinite(discount) || discount < 0) throw new Error("Diskon tidak valid.");
        return { product_id: product.id, source_location_id: source, unit_id: item.unit_id, quantity, discount_amount: discount };
      });
      const seen = new Set<string>();
      for (const item of payload) {
        const key = item.product_id + ":" + item.unit_id + ":" + item.source_location_id;
        if (seen.has(key)) throw new Error("Barang, satuan, dan lokasi yang sama harus digabung.");
        seen.add(key);
      }
      if (reason.trim().length < 5) throw new Error("Alasan perubahan minimal 5 karakter.");
      const { error } = await supabase.rpc("rpc_admin_update_sale" as never, {
        p_sale_id: sale.id, p_sale_no: number.trim(), p_sale_date: date,
        p_salesperson_id: salesperson, p_items: payload, p_notes: notes.trim() || null,
        p_reason: reason.trim(),
      } as never);
      if (error) throw error;
      setOpen(false); router.refresh();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Edit penjualan gagal disimpan.");
    } finally { setBusy(false); }
  }

  return <>
    <button type="button" className="btn-quiet transaction-edit-button" onClick={() => { setMessage(null); setOpen(true); }}>
      <Pencil size={14}/> Edit
    </button>
    {open && <div className="floating-workspace-backdrop transfer-edit-backdrop" role="presentation" onMouseDown={(event) => {
      if (event.target === event.currentTarget && !busy) setOpen(false);
    }}>
      <section className="floating-workspace-dialog transfer-edit-dialog" role="dialog" aria-modal="true" aria-label="Edit penjualan">
        <header className="floating-workspace-header">
          <div><span className="eyebrow">SEPEDA BALLAP</span><h2>Edit penjualan</h2></div>
          <button type="button" className="icon-button" aria-label="Tutup" onClick={() => setOpen(false)} disabled={busy}><X size={19}/></button>
        </header>
        <div className="floating-workspace-content">
          {message && <div className="operation-message error" role="alert">{message}</div>}
          <form onSubmit={submit} className="transfer-edit-form">
            <div className="operation-grid">
              <label className="field-label">Nomor penjualan<input className="input" value={number} onChange={(e) => setNumber(e.target.value)} required/></label>
              <label className="field-label">Tanggal penjualan<input className="input" type="date" value={date} max={today} onChange={(e) => setDate(e.target.value)} required/></label>
              <label className="field-label">Sales<select className="input" value={salesperson} onChange={(e) => setSalesperson(e.target.value)} required disabled={selectedLocation?.location_type === "salesperson"}>
                <option value="">Pilih sales</option>{salespeople.map((item) => <option key={item.id} value={item.id}>{item.full_name}</option>)}
              </select></label>
              <label className="field-label">Sumber stok<select className="input" value={source} onChange={(e) => {
                const next = e.target.value, location = validLocations.find((item) => item.id === next);
                setSource(next); if (location?.location_type === "salesperson" && location.salesperson_id) setSalesperson(location.salesperson_id);
              }} required><option value="">Pilih sumber stok</option>{validLocations.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
            </div>
            <div className="transfer-edit-lines">
              {items.map((item, index) => {
                const product = productById.get(item.product_id);
                return <div className="operation-item" key={index}>
                  <label className="field-label">Barang<select className="input" value={item.product_id} onChange={(e) => {
                    const selected = productById.get(e.target.value);
                    patch(index, { product_id: e.target.value, unit_id: selected?.base_unit_id ?? "" });
                  }} required><option value="">Pilih barang</option>{products.map((entry) => <option key={entry.id} value={entry.id}>{entry.sku} · {entry.name}</option>)}</select></label>
                  <label className="field-label">Satuan<select className="input" value={item.unit_id} onChange={(e) => patch(index, { unit_id: e.target.value })} required disabled={!product}>
                    <option value="">Pilih satuan</option>{(product?.unit_options ?? []).map((unit) => <option key={unit.id} value={unit.id}>{unit.code} · {unit.name}</option>)}
                  </select></label>
                  <label className="field-label">Jumlah<input className="input" type="number" min="0.000001" step="0.000001" value={item.quantity} onChange={(e) => patch(index, { quantity: e.target.value })} required/></label>
                  <label className="field-label">Diskon (Rp)<input className="input" type="number" min="0" step="0.01" value={item.discount_amount} onChange={(e) => patch(index, { discount_amount: e.target.value })} required/></label>
                  {items.length > 1 && <button type="button" className="btn-remove" onClick={() => setItems((current) => current.filter((_, i) => i !== index))}><Trash2 size={14}/> Hapus baris</button>}
                </div>;
              })}
            </div>
            <button type="button" className="btn-quiet" onClick={() => setItems((current) => [...current, blankLine()])}><Plus size={15}/> Tambah barang</button>
            <label className="field-label">Catatan penjualan<textarea className="input operation-textarea" value={notes} onChange={(e) => setNotes(e.target.value)}/></label>
            <label className="field-label">Alasan perubahan (wajib)<input className="input" value={reason} onChange={(e) => setReason(e.target.value)} minLength={5} required placeholder="Contoh: jumlah barang salah dicatat"/></label>
            <div className="operation-message warning">Editor mempertahankan nomor identitas transaksi dan mencatat pembalikan serta posting pengganti. Jika stok tidak cukup, saldo HPP tidak cocok, atau ada transaksi HPP lanjutan, perubahan ditolak. Setiap penjualan hanya dapat diedit sekali.</div>
            <button className="btn-primary operation-submit" disabled={busy || products.length === 0 || validLocations.length === 0 || salespeople.length === 0}>
              {busy ? <LoaderCircle size={16} className="spin"/> : <Pencil size={16}/>} Simpan perubahan
            </button>
          </form>
        </div>
      </section>
    </div>}
  </>;
}
