"use client";

import { useMemo, useState, type Dispatch, type SetStateAction, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { ArrowDownToLine, ArrowLeftRight, CheckCircle2, LoaderCircle } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

type UnitOption = { id: string; code: string; name: string; factor: number };
type Product = { id: string; sku: string; name: string; base_unit_id: string; unit: string; category_name: string; unit_options: UnitOption[] };
type Location = { id: string; name: string; location_type: string };
type PendingTransfer = { id: string; transfer_no: string; destination_name: string; transfer_date: string };

type Props = {
  products: Product[];
  sourceLocations: Location[];
  destinations: Location[];
  pendingTransfers: PendingTransfer[];
  today: string;
  centralWarehouseId: string;
};

type ItemDraft = { product_id: string; unit_id: string; quantity: string; condition: string };

function newItem(): ItemDraft {
  return { product_id: "", unit_id: "", quantity: "1", condition: "good" };
}

export function WarehouseOperations({ products, sourceLocations, destinations, pendingTransfers, today, centralWarehouseId }: Props) {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);
  const [receiptNo, setReceiptNo] = useState("");
  const [receiptItems, setReceiptItems] = useState<ItemDraft[]>([newItem()]);
  const [receiptNotes, setReceiptNotes] = useState("");
  const [transferNo, setTransferNo] = useState("");
  const [destinationId, setDestinationId] = useState("");
  const [sourceLocationId, setSourceLocationId] = useState(centralWarehouseId);
  const [transferItems, setTransferItems] = useState<ItemDraft[]>([newItem()]);
  const [transferNotes, setTransferNotes] = useState("");
  const [busy, setBusy] = useState("");
  const [message, setMessage] = useState<{ kind: "success" | "error"; text: string } | null>(null);

  const productById = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);
  const selectedSource = sourceLocations.find((location) => location.id === sourceLocationId);
  const availableDestinations = destinations.filter((location) =>
    location.id !== sourceLocationId && (selectedSource?.location_type !== "vehicle" || location.location_type === "vehicle"),
  );

  function updateItem(
    setter: Dispatch<SetStateAction<ItemDraft[]>>,
    index: number,
    patch: Partial<ItemDraft>,
  ) {
    setter((current) => current.map((item, i) => (i === index ? { ...item, ...patch } : item)));
  }

  async function submitReceipt(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy("receipt");
    setMessage(null);
    try {
      if (!receiptNo.trim()) throw new Error("Nomor penerimaan wajib diisi.");
      const items = receiptItems.map((item) => {
        const product = productById.get(item.product_id);
        const quantity = Number(item.quantity);
        if (!product) throw new Error("Pilih barang pada setiap baris penerimaan.");
        if (!Number.isFinite(quantity) || quantity <= 0) throw new Error("Jumlah barang harus lebih dari nol.");
        return { product_id: product.id, unit_id: item.unit_id || product.base_unit_id, quantity, condition: item.condition };
      });
      const { error } = await supabase.rpc("rpc_create_goods_receipt" as never, {
        p_receipt_no: receiptNo.trim(),
        p_supplier_id: null,
        p_receipt_date: today,
        p_items: items,
        p_notes: receiptNotes.trim() || null,
      } as never);
      if (error) throw error;
      setReceiptNo("");
      setReceiptItems([newItem()]);
      setReceiptNotes("");
      setMessage({ kind: "success", text: "Penerimaan tersimpan. Admin perlu menetapkan harga sebelum stok masuk ke persediaan siap jual." });
      router.refresh();
    } catch (error) {
      setMessage({ kind: "error", text: error instanceof Error ? error.message : "Penerimaan gagal disimpan." });
    } finally {
      setBusy("");
    }
  }

  async function submitTransfer(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy("transfer");
    setMessage(null);
    try {
      const source = sourceLocations.find((item) => item.id === sourceLocationId);
      const destination = availableDestinations.find((item) => item.id === destinationId);
      if (!source) throw new Error("Pilih lokasi sumber transfer.");
      if (!destination) throw new Error("Pilih tujuan transfer yang sesuai.");
      if (!transferNo.trim()) throw new Error("Nomor transfer wajib diisi.");
      const items = transferItems.map((item) => {
        const product = productById.get(item.product_id);
        const quantity = Number(item.quantity);
        if (!product) throw new Error("Pilih barang pada setiap baris transfer.");
        if (!Number.isFinite(quantity) || quantity <= 0) throw new Error("Jumlah barang harus lebih dari nol.");
        return { product_id: product.id, unit_id: item.unit_id || product.base_unit_id, quantity };
      });
      const transferType = source.location_type === "central_warehouse"
        ? destination.location_type === "vehicle" ? "warehouse_to_vehicle" : "warehouse_to_salesperson"
        : "vehicle_to_vehicle";
      const { data: transferId, error: createError } = await supabase.rpc("rpc_create_stock_transfer" as never, {
        p_transfer_no: transferNo.trim(),
        p_transfer_type: transferType,
        p_source: sourceLocationId,
        p_destination: destinationId,
        p_transfer_date: today,
        p_items: items,
        p_notes: transferNotes.trim() || null,
      } as never);
      if (createError) throw createError;
      const { error: dispatchError } = await supabase.rpc("rpc_dispatch_stock_transfer" as never, { p_transfer_id: transferId as string } as never);
      if (dispatchError) {
        setMessage({ kind: "error", text: "Transfer tercatat sebagai draft, tetapi belum berhasil dikirim: " + dispatchError.message });
      } else {
        setMessage({ kind: "success", text: "Transfer berhasil dikirim dan stok sekarang tercatat dalam perjalanan menuju tujuan." });
      }
      setTransferNo("");
      setTransferItems([newItem()]);
      setTransferNotes("");
      router.refresh();
    } catch (error) {
      setMessage({ kind: "error", text: error instanceof Error ? error.message : "Transfer gagal diproses." });
    } finally {
      setBusy("");
    }
  }

  async function receiveTransfer(id: string) {
    setBusy("receive:" + id);
    setMessage(null);
    const { error } = await supabase.rpc("rpc_receive_stock_transfer" as never, { p_transfer_id: id } as never);
    if (error) setMessage({ kind: "error", text: "Penerimaan transfer gagal: " + error.message });
    else setMessage({ kind: "success", text: "Transfer diterima. Stok telah masuk ke lokasi tujuan." });
    setBusy("");
    router.refresh();
  }

  const formRow = (items: ItemDraft[], setter: Dispatch<SetStateAction<ItemDraft[]>>, index: number, key: string) => (
    <div className="operation-item" key={key}>
      <label className="field-label">Barang
        <select className="input" value={items[index].product_id} onChange={(e) => {
          const product = productById.get(e.target.value);
          updateItem(setter, index, { product_id: e.target.value, unit_id: product?.base_unit_id ?? "" });
        }} required>
          <option value="">Pilih barang</option>
          {products.map((product) => <option key={product.id} value={product.id}>{product.sku} · {product.name} · {product.category_name}</option>)}
        </select>
      </label>
      <label className="field-label">Satuan
        <select className="input" value={items[index].unit_id || (productById.get(items[index].product_id)?.base_unit_id ?? "")} onChange={(e) => updateItem(setter, index, { unit_id: e.target.value })} required disabled={!items[index].product_id}>
          <option value="">Pilih satuan</option>
          {(productById.get(items[index].product_id)?.unit_options ?? []).map((unit) => <option key={unit.id} value={unit.id}>{unit.code} · {unit.name}{unit.factor > 1 ? " (" + unit.factor.toLocaleString("id-ID") + " " + (productById.get(items[index].product_id)?.unit ?? "unit") + ")" : ""}</option>)}
        </select>
      </label>
      <label className="field-label">Jumlah
        <input className="input" type="number" min="0.000001" step="0.000001" value={items[index].quantity} onChange={(e) => updateItem(setter, index, { quantity: e.target.value })} required />
      </label>
      {key.startsWith("receipt") && <label className="field-label">Kondisi
        <select className="input" value={items[index].condition} onChange={(e) => updateItem(setter, index, { condition: e.target.value })}>
          <option value="good">Baik</option><option value="damaged">Rusak</option><option value="reject">Reject</option><option value="expired">Kedaluwarsa</option>
        </select>
      </label>}
      {items.length > 1 && <button type="button" className="btn-remove" onClick={() => setter((current) => current.filter((_, i) => i !== index))}>Hapus</button>}
    </div>
  );

  return (
    <section className="warehouse-operations">
      {message && <div className={message.kind === "success" ? "operation-message success" : "operation-message error"} role="status">{message.text}</div>}
      <div className="operation-grid">
        <section className="surface operation-card" id="barang-masuk">
          <div className="operation-heading"><div className="module-icon"><ArrowDownToLine size={20}/></div><div><h2>Penerimaan barang</h2><p>Catat barang dan jumlah. Harga hanya dapat diisi Admin.</p></div></div>
          <form onSubmit={submitReceipt}>
            <label className="field-label">Nomor penerimaan<input className="input" value={receiptNo} onChange={(e) => setReceiptNo(e.target.value)} placeholder="PB-20261227-001" required /></label>
            <div className="operation-lines">
              {receiptItems.map((_, index) => formRow(receiptItems, setReceiptItems, index, "receipt-" + index))}
            </div>
            <button type="button" className="btn-quiet" onClick={() => setReceiptItems((current) => [...current, newItem()])}>+ Tambah barang</button>
            <label className="field-label">Catatan (opsional)<textarea className="input operation-textarea" value={receiptNotes} onChange={(e) => setReceiptNotes(e.target.value)} /></label>
            <button className="btn-primary operation-submit" disabled={busy !== "" || products.length === 0}>{busy === "receipt" ? <LoaderCircle className="spin" size={17}/> : null} Simpan penerimaan</button>
          </form>
        </section>

        <section className="surface operation-card" id="barang-keluar">
          <div className="operation-heading"><div className="module-icon"><ArrowLeftRight size={20}/></div><div><h2>Transfer stok</h2><p>Pindahkan stok dari gudang ke kendaraan/lokasi sales atau antar kendaraan.</p></div></div>
          <form onSubmit={submitTransfer}>
            <label className="field-label">Nomor transfer<input className="input" value={transferNo} onChange={(e) => setTransferNo(e.target.value)} placeholder="TR-20261227-001" required /></label>
            <label className="field-label">Lokasi sumber
              <select className="input" value={sourceLocationId} onChange={(e) => { setSourceLocationId(e.target.value); setDestinationId(""); }} required>
                {sourceLocations.map((location) => <option key={location.id} value={location.id}>{location.name}</option>)}
              </select>
            </label>
            <label className="field-label">Lokasi tujuan
              <select className="input" value={destinationId} onChange={(e) => setDestinationId(e.target.value)} required>
                <option value="">Pilih tujuan</option>
                {availableDestinations.map((location) => <option key={location.id} value={location.id}>{location.name}</option>)}
              </select>
            </label>
            <div className="operation-lines">
              {transferItems.map((_, index) => formRow(transferItems, setTransferItems, index, "transfer-" + index))}
            </div>
            <button type="button" className="btn-quiet" onClick={() => setTransferItems((current) => [...current, newItem()])}>+ Tambah barang</button>
            <label className="field-label">Catatan (opsional)<textarea className="input operation-textarea" value={transferNotes} onChange={(e) => setTransferNotes(e.target.value)} /></label>
            <button className="btn-primary operation-submit" disabled={busy !== "" || products.length === 0 || sourceLocations.length === 0 || availableDestinations.length === 0}>{busy === "transfer" ? <LoaderCircle className="spin" size={17}/> : null} Kirim transfer</button>
          </form>
        </section>
      </div>

      <section className="surface operation-card pending-transfers">
        <div className="operation-heading"><div className="module-icon"><CheckCircle2 size={20}/></div><div><h2>Transfer dalam perjalanan</h2><p>Konfirmasi saat barang telah diterima di lokasi tujuan.</p></div></div>
        {pendingTransfers.length === 0 ? <p className="empty-state">Tidak ada transfer yang menunggu penerimaan.</p> : pendingTransfers.map((transfer) => (
          <div className="pending-transfer-row" key={transfer.id}>
            <div><strong>{transfer.transfer_no}</strong><span>{transfer.destination_name} · {transfer.transfer_date}</span></div>
            <button type="button" className="btn-primary" onClick={() => receiveTransfer(transfer.id)} disabled={busy !== ""}>{busy === "receive:" + transfer.id ? "Memproses..." : "Barang diterima"}</button>
          </div>
        ))}
      </section>
    </section>
  );
}
