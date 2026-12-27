"use client";

import { useMemo, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Plus, Trash2, LoaderCircle, Boxes } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

type Product = { id: string; sku: string; name: string; base_unit_id: string };
type Unit = { id: string; code: string; name: string };
type OpeningItem = {
  product_id: string;
  quantity: string;
  purchase_unit_price: string;
  sale_unit_price: string;
  condition: "good" | "damaged" | "reject" | "expired";
};

function blankItem(): OpeningItem {
  return { product_id: "", quantity: "1", purchase_unit_price: "0", sale_unit_price: "0", condition: "good" };
}

type Props = { products: Product[]; units: Unit[]; today: string };

export function AdminOpeningStock({ products, units, today }: Props) {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);
  const [openingNo, setOpeningNo] = useState("");
  const [openingDate, setOpeningDate] = useState(today);
  const [notes, setNotes] = useState("");
  const [items, setItems] = useState<OpeningItem[]>([blankItem()]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ kind: "success" | "error"; text: string } | null>(null);
  const unitById = useMemo(() => new Map(units.map((unit) => [unit.id, unit])), [units]);

  function patchItem(index: number, patch: Partial<OpeningItem>) {
    setItems((current) => current.map((item, i) => i === index ? { ...item, ...patch } : item));
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage(null);
    try {
      if (!openingNo.trim()) throw new Error("Nomor stok awal wajib diisi.");
      if (!openingDate || openingDate > today) throw new Error("Tanggal stok awal tidak boleh melewati hari ini.");
      const seen = new Set<string>();
      const payload = items.map((item) => {
        const product = products.find((entry) => entry.id === item.product_id);
        const quantity = Number(item.quantity);
        const purchase = Number(item.purchase_unit_price);
        const sale = Number(item.sale_unit_price);
        if (!product) throw new Error("Pilih barang pada setiap baris.");
        if (!Number.isFinite(quantity) || quantity <= 0) throw new Error("Jumlah harus lebih dari nol.");
        if (!Number.isFinite(purchase) || purchase < 0 || !Number.isFinite(sale) || sale < 0) throw new Error("Harga tidak boleh negatif.");
        if (seen.has(product.id)) throw new Error("Barang duplikat. Gabungkan jumlahnya dalam satu baris.");
        seen.add(product.id);
        return {
          product_id: product.id,
          unit_id: product.base_unit_id,
          quantity,
          purchase_unit_price: purchase,
          sale_unit_price: sale,
          condition: item.condition,
        };
      });
      const { error } = await supabase.rpc("rpc_admin_post_opening_stock" as never, {
        p_opening_no: openingNo.trim(),
        p_opening_date: openingDate,
        p_items: payload,
        p_notes: notes.trim() || null,
      } as never);
      if (error) throw error;
      setMessage({ kind: "success", text: "Stok awal berhasil diposting. Saldo gudang dan HPP sudah diperbarui." });
      setOpeningNo("");
      setNotes("");
      setItems([blankItem()]);
      router.refresh();
    } catch (error) {
      setMessage({ kind: "error", text: error instanceof Error ? error.message : "Stok awal gagal disimpan." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="surface opening-stock-section">
      <div className="section-heading">
        <div className="operation-heading">
          <div className="module-icon"><Boxes size={19}/></div>
          <div><h2 className="brand section-title">Input stok awal</h2><p className="stock-caption">Khusus Admin · tetapkan jumlah, kondisi, harga beli, dan harga jual awal.</p></div>
        </div>
        <span className="section-meta">Stok gudang pusat</span>
      </div>
      {message && <div className={message.kind === "success" ? "operation-message success" : "operation-message error"} role="status">{message.text}</div>}
      <form className="opening-stock-form" onSubmit={submit}>
        <div className="master-form-row">
          <label className="field-label">Nomor stok awal<input className="input" value={openingNo} onChange={(event) => setOpeningNo(event.target.value)} required placeholder="OPEN-2026-001"/></label>
          <label className="field-label">Tanggal<input className="input" type="date" value={openingDate} max={today} onChange={(event) => setOpeningDate(event.target.value)} required/></label>
        </div>
        <div className="opening-stock-lines">
          {items.map((item, index) => {
            const product = products.find((entry) => entry.id === item.product_id);
            const unit = product ? unitById.get(product.base_unit_id) : undefined;
            return (
              <div className="opening-stock-line" key={index}>
                <div className="opening-line-heading"><strong>Barang {index + 1}</strong>{items.length > 1 && <button type="button" className="icon-button" aria-label={`Hapus barang ${index + 1}`} onClick={() => setItems((current) => current.filter((_, i) => i !== index))}><Trash2 size={16}/></button>}</div>
                <div className="opening-line-fields">
                  <label className="field-label opening-product-field">Barang<select className="input" value={item.product_id} onChange={(event) => patchItem(index, { product_id: event.target.value })} required><option value="">Pilih produk</option>{products.map((entry) => <option key={entry.id} value={entry.id}>{entry.sku} · {entry.name}</option>)}</select><small>{unit ? `Satuan dasar: ${unit.code} · ${unit.name}` : "Gunakan satuan dasar produk."}</small></label>
                  <label className="field-label">Jumlah<input className="input" type="number" min="0.000001" step="0.000001" value={item.quantity} onChange={(event) => patchItem(index, { quantity: event.target.value })} required/></label>
                  <label className="field-label">Kondisi<select className="input" value={item.condition} onChange={(event) => patchItem(index, { condition: event.target.value as OpeningItem["condition"] })}><option value="good">Baik / siap jual</option><option value="damaged">Rusak</option><option value="reject">Reject</option><option value="expired">Kedaluwarsa</option></select></label>
                  <label className="field-label">Harga beli / satuan<input className="input" type="number" min="0" step="0.01" value={item.purchase_unit_price} onChange={(event) => patchItem(index, { purchase_unit_price: event.target.value })} required/></label>
                  <label className="field-label">Harga jual / satuan<input className="input" type="number" min="0" step="0.01" value={item.sale_unit_price} onChange={(event) => patchItem(index, { sale_unit_price: event.target.value })} required/></label>
                </div>
              </div>
            );
          })}
        </div>
        <button type="button" className="btn-secondary" onClick={() => setItems((current) => [...current, blankItem()])}><Plus size={16}/> Tambah barang</button>
        <label className="field-label">Catatan (opsional)<textarea className="input" rows={2} value={notes} onChange={(event) => setNotes(event.target.value)} placeholder="Keterangan saldo awal sebelum aplikasi digunakan."/></label>
        <div className="opening-stock-warning">Pastikan jumlah fisik dan nilai harga sudah benar. Posting stok awal akan langsung menambah saldo gudang dan tidak dapat dihapus; koreksi harus melalui transaksi penyesuaian/audit.</div>
        <button className="btn-primary operation-submit" type="submit" disabled={busy || products.length === 0}>{busy ? <LoaderCircle className="spin" size={16}/> : <Boxes size={16}/>} {busy ? "Memproses..." : "Posting stok awal"}</button>
      </form>
    </section>
  );
}
