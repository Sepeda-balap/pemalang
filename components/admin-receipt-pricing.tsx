"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { BadgeCheck, LoaderCircle } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

type ReceiptItem = {
  id: string;
  product_name: string;
  sku: string;
  unit: string;
  quantity: number;
  condition: string;
};

type Receipt = {
  id: string;
  receipt_no: string;
  receipt_date: string;
  items: ReceiptItem[];
};

export function AdminReceiptPricing({ receipts }: { receipts: Receipt[] }) {
  const router = useRouter();
  const [prices, setPrices] = useState<Record<string, { purchase: string; sale: string }>>({});
  const [busy, setBusy] = useState("");
  const [message, setMessage] = useState<{ kind: "success" | "error"; text: string } | null>(null);

  function changePrice(id: string, field: "purchase" | "sale", value: string) {
    setPrices((current) => ({
      ...current,
      [id]: { purchase: current[id]?.purchase ?? "", sale: current[id]?.sale ?? "", [field]: value },
    }));
  }

  async function postReceipt(receipt: Receipt) {
    setBusy(receipt.id);
    setMessage(null);
    try {
      const pricing = receipt.items.map((item) => {
        const value = prices[item.id];
        if (!value || value.purchase.trim() === "" || value.sale.trim() === "") {
          throw new Error("Lengkapi harga beli dan harga jual untuk setiap barang.");
        }
        const purchase = Number(value.purchase);
        const sale = Number(value.sale);
        if (!Number.isFinite(purchase) || purchase < 0 || !Number.isFinite(sale) || sale < 0) {
          throw new Error("Harga harus berupa angka nol atau lebih.");
        }
        return { receipt_item_id: item.id, purchase_unit_price: purchase, sale_unit_price: sale };
      });
      const supabase = createClient();
      const { error } = await supabase.rpc("rpc_price_and_post_goods_receipt" as never, {
        p_receipt_id: receipt.id,
        p_pricing: pricing,
      } as never);
      if (error) throw error;
      setMessage({ kind: "success", text: "Harga berhasil disimpan. Penerimaan diposting dan stok masuk ke gudang." });
      router.refresh();
    } catch (error) {
      setMessage({ kind: "error", text: error instanceof Error ? error.message : "Gagal menetapkan harga penerimaan." });
    } finally {
      setBusy("");
    }
  }

  return (
    <section className="admin-pricing">
      {message && <div className={message.kind === "success" ? "operation-message success" : "operation-message error"} role="status">{message.text}</div>}
      <div className="section-heading">
        <h2 className="brand section-title">Menunggu penetapan harga</h2>
        <span className="section-meta">{receipts.length} penerimaan</span>
      </div>
      {receipts.length === 0 ? (
        <section className="surface operation-card"><p className="empty-state">Belum ada penerimaan yang menunggu harga dari Admin.</p></section>
      ) : receipts.map((receipt) => (
        <section className="surface pricing-card" key={receipt.id}>
          <div className="pricing-card-heading">
            <div><h3>{receipt.receipt_no}</h3><p>Tanggal penerimaan: {receipt.receipt_date}</p></div>
            <span className="pricing-status">Menunggu harga</span>
          </div>
          <div className="pricing-items">
            {receipt.items.map((item) => (
              <div className="pricing-item" key={item.id}>
                <div className="pricing-product"><strong>{item.product_name}</strong><span>{item.sku} · {item.quantity} {item.unit} · {item.condition === "good" ? "Baik" : item.condition}</span></div>
                <label className="field-label">Harga beli / {item.unit}
                  <input className="input" type="number" min="0" step="0.01" inputMode="decimal" placeholder="0" value={prices[item.id]?.purchase ?? ""} onChange={(event) => changePrice(item.id, "purchase", event.target.value)} />
                </label>
                <label className="field-label">Harga jual / {item.unit}
                  <input className="input" type="number" min="0" step="0.01" inputMode="decimal" placeholder="0" value={prices[item.id]?.sale ?? ""} onChange={(event) => changePrice(item.id, "sale", event.target.value)} />
                </label>
              </div>
            ))}
          </div>
          <button type="button" className="btn-primary operation-submit" onClick={() => postReceipt(receipt)} disabled={busy !== ""}>
            {busy === receipt.id ? <LoaderCircle className="spin" size={17}/> : <BadgeCheck size={17}/>}
            Tetapkan harga & posting stok
          </button>
        </section>
      ))}
    </section>
  );
}
