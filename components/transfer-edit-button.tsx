"use client";

import { useMemo, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { LoaderCircle, Pencil, Plus, Trash2, X } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

type UnitOption = { id: string; code: string; name: string; factor: number };
type ProductOption = { id: string; sku: string; name: string; base_unit_id: string; unit_options: UnitOption[] };
type LocationOption = { id: string; name: string; location_type: string };
export type TransferEditRecord = {
  id: string; transfer_no: string; transfer_type: string;
  source_location_id: string; destination_location_id: string;
  transfer_date: string; notes: string | null; status: string;
  items: { id?: string; product_id: string; unit_id: string; quantity: number }[];
};
type DraftItem = { product_id: string; unit_id: string; quantity: string };
const blankItem = (): DraftItem => ({ product_id: "", unit_id: "", quantity: "1" });

export function TransferEditButton({
  transfer, products, locations, today, admin,
}: {
  transfer: TransferEditRecord;
  products: ProductOption[];
  locations: LocationOption[];
  today: string;
  admin: boolean;
}) {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);
  const [open, setOpen] = useState(false);
  const [number, setNumber] = useState(transfer.transfer_no);
  const [date, setDate] = useState(transfer.transfer_date);
  const [source, setSource] = useState(transfer.source_location_id);
  const [destination, setDestination] = useState(transfer.destination_location_id);
  const [notes, setNotes] = useState(transfer.notes ?? "");
  const [items, setItems] = useState<DraftItem[]>(transfer.items.map((item) => ({
    product_id: item.product_id, unit_id: item.unit_id, quantity: String(item.quantity),
  })));
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const productById = useMemo(() => new Map(products.map((item) => [item.id, item])), [products]);
  const sourceLocation = locations.find((item) => item.id === source);
  const choices = locations.filter((item) => item.id !== source &&
    (sourceLocation?.location_type === "central_warehouse"
      ? item.location_type === "vehicle" || item.location_type === "salesperson"
      : sourceLocation?.location_type === "vehicle" && item.location_type === "vehicle"));
  const patch = (index: number, value: Partial<DraftItem>) =>
    setItems((current) => current.map((item, i) => i === index ? { ...item, ...value } : item));

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage(null);
    try {
      const from = locations.find((item) => item.id === source);
      const to = locations.find((item) => item.id === destination);
      if (!from || !to) throw new Error("Pilih lokasi sumber dan tujuan.");
      if (!number.trim()) throw new Error("Nomor transfer wajib diisi.");
      if (!date || date > today) throw new Error("Tanggal transfer tidak valid.");
      const transferType = from.location_type === "central_warehouse"
        ? to.location_type === "vehicle" ? "warehouse_to_vehicle" : "warehouse_to_salesperson"
        : "vehicle_to_vehicle";
      const payload = items.map((item) => {
        const product = productById.get(item.product_id);
        const quantity = Number(item.quantity);
        if (!product) throw new Error("Pilih barang pada setiap baris.");
        if (!item.unit_id) throw new Error("Pilih satuan barang.");
        if (!Number.isFinite(quantity) || quantity <= 0) throw new Error("Jumlah harus lebih dari nol.");
        return { product_id: product.id, unit_id: item.unit_id, quantity };
      });
      const { error } = await supabase.rpc("rpc_update_stock_transfer" as never, {
        p_transfer_id: transfer.id,
        p_transfer_no: number.trim(),
        p_transfer_type: transferType,
        p_source: source,
        p_destination: destination,
        p_transfer_date: date,
        p_items: payload,
        p_notes: notes.trim() || null,
      } as never);
      if (error) throw error;
      setOpen(false);
      router.refresh();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Edit transfer gagal disimpan.");
    } finally {
      setBusy(false);
    }
  }

  if (transfer.status !== "received" || (!admin && transfer.transfer_date !== today)) return null;
  return (
    <>
      <button type="button" className="btn-quiet transaction-edit-button" onClick={() => { setMessage(null); setOpen(true); }}>
        <Pencil size={14}/> Edit
      </button>
      {open && (
        <div className="floating-workspace-backdrop transfer-edit-backdrop" role="presentation" onMouseDown={(event) => {
          if (event.target === event.currentTarget && !busy) setOpen(false);
        }}>
          <section className="floating-workspace-dialog transfer-edit-dialog" role="dialog" aria-modal="true" aria-label="Edit transfer stok">
            <header className="floating-workspace-header">
              <div><span className="eyebrow">SEPEDA BALLAP</span><h2>Edit transfer stok</h2></div>
              <button type="button" className="icon-button" aria-label="Tutup" onClick={() => setOpen(false)} disabled={busy}><X size={19}/></button>
            </header>
            <div className="floating-workspace-content">
              {message && <div className="operation-message error" role="alert">{message}</div>}
              <form onSubmit={submit} className="transfer-edit-form">
                <div className="operation-grid">
                  <label className="field-label">Nomor transfer<input className="input" value={number} onChange={(event) => setNumber(event.target.value)} required/></label>
                  <label className="field-label">Tanggal transfer<input className="input" type="date" value={date} max={today} readOnly={!admin} onChange={(event) => setDate(event.target.value)} required/></label>
                  <label className="field-label">Lokasi sumber<select className="input" value={source} onChange={(event) => { setSource(event.target.value); setDestination(""); }} required>{locations.filter((item) => item.location_type === "central_warehouse" || item.location_type === "vehicle").map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
                  <label className="field-label">Lokasi tujuan<select className="input" value={destination} onChange={(event) => setDestination(event.target.value)} required><option value="">Pilih tujuan</option>{choices.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
                </div>
                <div className="transfer-edit-lines">
                  {items.map((item, index) => {
                    const product = productById.get(item.product_id);
                    return <div className="operation-item" key={index}>
                      <label className="field-label">Barang<select className="input" value={item.product_id} onChange={(event) => {
                        const selected = productById.get(event.target.value);
                        patch(index, { product_id: event.target.value, unit_id: selected?.base_unit_id ?? "" });
                      }} required><option value="">Pilih barang</option>{products.map((productOption) => <option key={productOption.id} value={productOption.id}>{productOption.sku} · {productOption.name}</option>)}</select></label>
                      <label className="field-label">Satuan<select className="input" value={item.unit_id} onChange={(event) => patch(index, { unit_id: event.target.value })} required disabled={!product}><option value="">Pilih satuan</option>{(product?.unit_options ?? []).map((unit) => <option key={unit.id} value={unit.id}>{unit.code} · {unit.name}</option>)}</select></label>
                      <label className="field-label">Jumlah<input className="input" type="number" min="0.000001" step="0.000001" value={item.quantity} onChange={(event) => patch(index, { quantity: event.target.value })} required/></label>
                      {items.length > 1 && <button type="button" className="btn-remove" onClick={() => setItems((current) => current.filter((_, i) => i !== index))}><Trash2 size={14}/> Hapus baris</button>}
                    </div>;
                  })}
                </div>
                <button type="button" className="btn-quiet" onClick={() => setItems((current) => [...current, blankItem()])}><Plus size={15}/> Tambah barang</button>
                <label className="field-label">Catatan<textarea className="input operation-textarea" value={notes} onChange={(event) => setNotes(event.target.value)}/></label>
                <div className="operation-message warning">Simpan akan membalik pergerakan transfer lama dan mencatat pergerakan baru. Jika stok tujuan sudah terpakai sehingga saldo tidak cukup untuk pembalikan, sistem menolak perubahan.</div>
                <button className="btn-primary operation-submit" disabled={busy || products.length === 0 || choices.length === 0}>{busy ? <LoaderCircle size={16} className="spin"/> : <Pencil size={16}/>} Simpan perubahan</button>
              </form>
            </div>
          </section>
        </div>
      )}
    </>
  );
}
