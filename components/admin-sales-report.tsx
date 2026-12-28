"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Download, FileSpreadsheet, LoaderCircle } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

type ReportSummary = {
  transaction_count: number;
  line_count: number;
  gross_sales: number;
  discount: number;
  net_sales: number;
  cogs: number;
  gross_profit: number;
};

type ReportLine = {
  sale_id: string;
  sale_no: string;
  sale_date: string;
  salesperson_name: string;
  driver_name: string | null;
  source_location: string;
  sku: string;
  product_name: string;
  unit_code: string;
  quantity: number;
  gross_amount: number;
  discount_amount: number;
  net_amount: number;
  cogs_amount: number;
  gross_profit: number;
};

type ReportResult = {
  start_date: string;
  end_date: string;
  summary: ReportSummary;
  rows: ReportLine[];
};

type Props = { today: string };

const emptySummary: ReportSummary = {
  transaction_count: 0, line_count: 0, gross_sales: 0, discount: 0,
  net_sales: 0, cogs: 0, gross_profit: 0,
};

function shiftDate(value: string, days: number) {
  const date = new Date(value + "T00:00:00Z");
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function csvCell(value: string | number | null) {
  let text = value === null ? "" : String(value);
  if (typeof value !== "number" && /^[=+@\-\t\r]/.test(text)) text = "'" + text;
  return '"' + text.replace(/"/g, '""') + '"';
}

function money(value: number) {
  return new Intl.NumberFormat("id-ID", {
    style: "currency", currency: "IDR", maximumFractionDigits: 0,
  }).format(value);
}

const PAGE_SIZE = 10;
function TablePagination({ total, page, onPage }: { total: number; page: number; onPage: (page: number) => void }) {
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  return <div className="table-pagination"><span>Menampilkan {total === 0 ? 0 : (page - 1) * PAGE_SIZE + 1}–{Math.min(page * PAGE_SIZE, total)} dari {total} baris</span><div><button type="button" className="btn-quiet" disabled={page <= 1} onClick={() => onPage(page - 1)}>Sebelumnya</button><span>Halaman {page}/{pages}</span><button type="button" className="btn-quiet" disabled={page >= pages} onClick={() => onPage(page + 1)}>Berikutnya</button></div></div>;
}

export function AdminSalesReport({ today }: Props) {
  const supabase = useMemo(() => createClient(), []);
  const initialStart = today.slice(0, 8) + "01";
  const [startDate, setStartDate] = useState(initialStart);
  const [endDate, setEndDate] = useState(today);
  const [report, setReport] = useState<ReportResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [activePeriod, setActivePeriod] = useState<"week" | "month" | "year" | null>("month");
  const [page, setPage] = useState(1);

  const loadReport = useCallback(async (start: string, end: string) => {
    setBusy(true);
    setError("");
    try {
      const { data, error: rpcError } = await supabase.rpc(
        "rpc_admin_sales_report" as never,
        { p_start: start, p_end: end } as never,
      );
      if (rpcError) throw rpcError;
      const result = data as unknown as ReportResult;
      setReport(result);
    } catch (err) {
      setReport(null);
      setError(err instanceof Error ? err.message : "Laporan gagal dimuat.");
    } finally {
      setBusy(false);
    }
  }, [supabase]);

  useEffect(() => {
    setPage(1);
    void loadReport(startDate, endDate);
  }, [loadReport, startDate, endDate]);

  function choosePeriod(period: "week" | "month" | "year") {
    const start = period === "week"
      ? shiftDate(today, -((new Date(today + "T00:00:00Z").getUTCDay() + 6) % 7))
      : period === "month" ? today.slice(0, 8) + "01" : today.slice(0, 4) + "-01-01";
    setActivePeriod(period);
    setStartDate(start);
    setEndDate(today);
    setPage(1);
  }

  function exportCsv() {
    if (!report) return;
    const headers = [
      "Tanggal", "No. Penjualan", "Sales", "Driver", "Lokasi Sumber",
      "SKU", "Nama Barang", "Jumlah", "Satuan", "Penjualan Kotor",
      "Diskon", "Omzet Bersih", "HPP", "Laba Kotor",
    ];
    const rows = report.rows.map((line) => [
      line.sale_date, line.sale_no, line.salesperson_name, line.driver_name,
      line.source_location, line.sku, line.product_name, line.quantity,
      line.unit_code, line.gross_amount, line.discount_amount, line.net_amount,
      line.cogs_amount, line.gross_profit,
    ]);
    const csv = "\uFEFF" + [headers, ...rows].map((row) => row.map(csvCell).join(",")).join("\r\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "laporan-penjualan-" + report.start_date + "-sd-" + report.end_date + ".csv";
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
  }

  const summary = report?.summary ?? emptySummary;
  const visibleRows = (report?.rows ?? []).slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  return (
    <section className="admin-report-section">
      <div className="section-heading">
        <div>
          <h2 className="brand section-title">Laporan penjualan</h2>
          <p className="stock-caption">Rincian omzet, diskon, HPP, dan laba kotor. Data finansial hanya tersedia untuk Admin.</p>
        </div>
        <span className="section-meta">Detail transaksi posted</span>
      </div>
      <div className="surface admin-report-panel">
        <div className="report-controls">
          <div className="report-period-buttons">
            <button type="button" className={activePeriod === "week" ? "btn-quiet report-period-button is-active" : "btn-quiet report-period-button"} aria-pressed={activePeriod === "week"} onClick={() => choosePeriod("week")}>Minggu ini</button>
            <button type="button" className={activePeriod === "month" ? "btn-quiet report-period-button is-active" : "btn-quiet report-period-button"} aria-pressed={activePeriod === "month"} onClick={() => choosePeriod("month")}>Bulan ini</button>
            <button type="button" className={activePeriod === "year" ? "btn-quiet report-period-button is-active" : "btn-quiet report-period-button"} aria-pressed={activePeriod === "year"} onClick={() => choosePeriod("year")}>Tahun ini</button>
          </div>
          <div className="report-date-fields">
            <label className="field-label">Dari tanggal<input className="input" type="date" value={startDate} max={endDate} onChange={(event) => { setActivePeriod(null); setPage(1); setStartDate(event.target.value); }}/></label>
            <label className="field-label">Sampai tanggal<input className="input" type="date" value={endDate} min={startDate} max={today} onChange={(event) => { setActivePeriod(null); setPage(1); setEndDate(event.target.value); }}/></label>
          </div>
          <button type="button" className="btn-primary report-export" onClick={exportCsv} disabled={!report || report.rows.length === 0 || busy}>
            <Download size={16}/> Ekspor untuk Excel
          </button>
        </div>
        {error && <p className="operation-message error" role="alert">{error}</p>}
        <div className="report-summary-grid">
          <article className="report-summary-card"><span>Penjualan kotor</span><strong>{money(Number(summary.gross_sales))}</strong></article>
          <article className="report-summary-card"><span>Diskon</span><strong>{money(Number(summary.discount))}</strong></article>
          <article className="report-summary-card"><span>Omzet bersih</span><strong>{money(Number(summary.net_sales))}</strong></article>
          <article className="report-summary-card"><span>HPP</span><strong>{money(Number(summary.cogs))}</strong></article>
          <article className="report-summary-card"><span>Laba kotor</span><strong>{money(Number(summary.gross_profit))}</strong></article>
          <article className="report-summary-card"><span>Transaksi / baris</span><strong>{summary.transaction_count} / {summary.line_count}</strong></article>
        </div>
        <div className="report-table-heading">
          <div><strong>Rincian barang terjual</strong><span>{report?.start_date ?? startDate} sampai {report?.end_date ?? endDate}</span></div>
          {busy && <span className="report-loading"><LoaderCircle size={15} className="spin"/> Memuat laporan</span>}
        </div>
        <div className="report-table-wrap">
          <table className="report-table">
            <thead><tr>
              <th>Tanggal / No. transaksi</th><th>Sales / Driver</th><th>Lokasi</th>
              <th>Barang</th><th>Jumlah</th><th>Omzet bersih</th><th>HPP</th><th>Laba kotor</th>
            </tr></thead>
            <tbody>
              {!busy && report?.rows.length === 0 && <tr><td colSpan={8} className="report-empty">Tidak ada penjualan pada rentang tanggal ini.</td></tr>}
              {visibleRows.map((line, index) => (
                <tr key={line.sale_id + "-" + line.sku + "-" + index}>
                  <td><strong>{line.sale_date}</strong><span>{line.sale_no}</span></td>
                  <td><strong>{line.salesperson_name}</strong><span>{line.driver_name ?? "Tanpa driver kendaraan"}</span></td>
                  <td>{line.source_location}</td>
                  <td><strong>{line.product_name}</strong><span>{line.sku}</span></td>
                  <td>{Number(line.quantity).toLocaleString("id-ID")} {line.unit_code}</td>
                  <td>{money(Number(line.net_amount))}</td>
                  <td>{money(Number(line.cogs_amount))}</td>
                  <td>{money(Number(line.gross_profit))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <TablePagination total={report?.rows.length ?? 0} page={page} onPage={setPage}/>
        <p className="report-footnote"><FileSpreadsheet size={14}/> Ekspor menghasilkan CSV UTF-8 dengan BOM agar nama barang dan angka terbaca baik di Microsoft Excel.</p>
      </div>
    </section>
  );
}
