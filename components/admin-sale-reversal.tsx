"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, LoaderCircle, RotateCcw } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

type SaleCandidate = {
  id: string;
  sale_no: string;
  sale_date: string;
  salesperson_name: string;
  net_sales: number;
  cogs: number;
  gross_profit: number;
};

function money(value: number) {
  return new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(value);
}

export function AdminSaleReversal() {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);
  const [rows, setRows] = useState<SaleCandidate[]>([]);
  const [reasons, setReasons] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState("");
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState<{ kind: "success" | "error"; text: string } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    const { data, error } = await supabase.rpc("rpc_admin_reversible_sales" as never, { p_limit: 50 } as never);
    if (error) {
      setMessage({ kind: "error", text: "Daftar penjualan untuk koreksi gagal dimuat: " + error.message });
      setRows([]);
    } else {
      const result = data as unknown as { rows: SaleCandidate[] };
      setRows(result.rows ?? []);
    }
    setLoading(false);
  }, [supabase]);

  useEffect(() => { void load(); }, [load]);

  async function reverse(event: FormEvent<HTMLFormElement>, sale: SaleCandidate) {
    event.preventDefault();
    const reason = (reasons[sale.id] ?? "").trim();
    if (reason.length < 5) {
      setMessage({ kind: "error", text: "Alasan koreksi minimal 5 karakter." });
      return;
    }
    setBusy(sale.id);
    setMessage(null);
    try {
      const { error } = await supabase.rpc("rpc_admin_reverse_sale" as never, {
        p_sale_id: sale.id,
        p_reason: reason,
      } as never);
      if (error) throw error;
      setMessage({ kind: "success", text: `Penjualan ${sale.sale_no} dibalik. Stok dan nilai HPP dipulihkan ke lokasi sumber; transaksi tidak lagi dihitung dalam laporan.` });
      setReasons((current) => ({ ...current, [sale.id]: "" }));
      await load();
      router.refresh();
    } catch (error) {
      setMessage({ kind: "error", text: error instanceof Error ? error.message : "Koreksi penjualan gagal." });
    } finally {
      setBusy("");
    }
  }

  return (
    <section className="admin-report-section admin-sale-reversal">
      <div className="section-heading">
        <div><h2 className="brand section-title">Koreksi / reversal penjualan</h2><p className="stock-caption">Laporan tetap read-only. Jika transaksi posted salah, Admin membalik transaksi dengan alasan; stok dan HPP dipulihkan tanpa menghapus jejak.</p></div>
        <span className="section-meta">{rows.length} penjualan dapat dikoreksi</span>
      </div>
      <div className="surface admin-report-panel">
        <div className="operation-message warning"><AlertTriangle size={16}/> Reversal tidak dapat dibatalkan. Transaksi baru harus dicatat kembali dengan nomor penjualan baru jika diperlukan.</div>
        {message && <p className={message.kind === "success" ? "operation-message success" : "operation-message error"} role="status">{message.text}</p>}
        {loading ? <p className="empty-state"><LoaderCircle size={16} className="spin"/> Memuat penjualan posted...</p> : rows.length === 0 ? <p className="empty-state">Tidak ada penjualan posted yang tersedia untuk koreksi.</p> : (
          <div className="master-data-grid">
            {rows.map((sale) => (
              <article className="surface account-management-row" key={sale.id}>
                <div className="section-heading">
                  <div><strong>{sale.sale_no}</strong><p className="stock-caption">{sale.sale_date} · {sale.salesperson_name}</p></div>
                  <span className="section-meta">{money(Number(sale.net_sales))}</span>
                </div>
                <p className="stock-caption">HPP {money(Number(sale.cogs))} · Laba kotor {money(Number(sale.gross_profit))}</p>
                <form onSubmit={(event) => reverse(event, sale)}>
                  <label className="field-label">Alasan koreksi wajib diisi
                    <input className="input" value={reasons[sale.id] ?? ""} onChange={(event) => setReasons((current) => ({ ...current, [sale.id]: event.target.value }))} minLength={5} required placeholder="Contoh: salah input jumlah penjualan"/>
                  </label>
                  <button className="btn-quiet" disabled={busy !== ""}>{busy === sale.id ? <LoaderCircle className="spin" size={16}/> : <RotateCcw size={16}/>} Balik transaksi ini</button>
                </form>
              </article>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
