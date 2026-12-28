"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Download, LoaderCircle, Warehouse } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

type Summary = {
  balance_line_count: number;
  sellable_line_count: number;
  non_sellable_line_count: number;
  negative_balance_count: number;
};

type LocationRow = {
  location_id: string;
  location_name: string;
  location_type: string;
  balance_line_count: number;
  negative_balance_count: number;
};

type BalanceRow = {
  location_id: string;
  location_name: string;
  location_type: string;
  product_id: string;
  sku: string;
  product_name: string;
  unit_code: string;
  stock_condition: string;
  quantity: number;
};

type MovementRow = {
  movement_id: string;
  occurred_at: string;
  movement_type: string;
  stock_condition: string;
  quantity_delta: number;
  sku: string;
  product_name: string;
  unit_code: string;
  location_name: string;
  reference_type: string;
  reference_id: string;
  actor_name: string | null;
  notes: string | null;
};

type StockReport = {
  start_date: string;
  end_date: string;
  summary: Summary;
  locations: LocationRow[];
  balances: BalanceRow[];
  movements: MovementRow[];
  movement_count: number;
  movements_truncated: boolean;
};

type Props = { today: string };

const emptySummary: Summary = {
  balance_line_count: 0,
  sellable_line_count: 0,
  non_sellable_line_count: 0,
  negative_balance_count: 0,
};

function shiftDate(value: string, days: number) {
  const date = new Date(value + "T00:00:00Z");
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function quantity(value: number) {
  return Number(value).toLocaleString("id-ID", { maximumFractionDigits: 3 });
}

function csvCell(value: string | number | null) {
  let text = value === null ? "" : String(value);
  if (typeof value !== "number" && /^[=+@\-\t\r]/.test(text)) text = "'" + text;
  return '"' + text.replace(/"/g, '""') + '"';
}

function jakartaDateTime(value: string) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Jakarta", year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
  }).formatToParts(new Date(value));
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}T${values.hour}:${values.minute}:${values.second}+07:00`;
}

const conditionLabel: Record<string, string> = {
  good: "Baik",
  damaged: "Rusak",
  reject: "Reject",
  expired: "Kedaluwarsa",
};

const movementLabel: Record<string, string> = {
  receipt: "Barang masuk",
  transfer_out: "Transfer keluar",
  transfer_in: "Transfer masuk",
  sale: "Penjualan",
  return_out: "Retur keluar",
  return_in: "Retur masuk",
  adjustment_in: "Penyesuaian masuk",
  adjustment_out: "Penyesuaian keluar",
  writeoff: "Penghapusan stok",
  opening_balance: "Stok awal",
  reversal: "Koreksi / reversal",
};

const locationLabel: Record<string, string> = {
  central_warehouse: "Gudang pusat",
  vehicle: "Kendaraan",
  salesperson: "Lokasi sales",
  in_transit: "Dalam perjalanan",
};

const PAGE_SIZE = 10;
function pageRows<T>(rows: T[], page: number) {
  return rows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
}
function TablePagination({ total, page, onPage }: { total: number; page: number; onPage: (page: number) => void }) {
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  return <div className="table-pagination"><span>Menampilkan {total === 0 ? 0 : (page - 1) * PAGE_SIZE + 1}–{Math.min(page * PAGE_SIZE, total)} dari {total} baris</span><div><button type="button" className="btn-quiet" disabled={page <= 1} onClick={() => onPage(page - 1)}>Sebelumnya</button><span>Halaman {page}/{pages}</span><button type="button" className="btn-quiet" disabled={page >= pages} onClick={() => onPage(page + 1)}>Berikutnya</button></div></div>;
}

export function AdminStockReport({ today }: Props) {
  const supabase = useMemo(() => createClient(), []);
  const [startDate, setStartDate] = useState(today.slice(0, 8) + "01");
  const [endDate, setEndDate] = useState(today);
  const [report, setReport] = useState<StockReport | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [activePeriod, setActivePeriod] = useState<"week" | "month" | "year" | null>("month");
  const [locationPage, setLocationPage] = useState(1);
  const [balancePage, setBalancePage] = useState(1);
  const [vehiclePage, setVehiclePage] = useState(1);
  const [movementPage, setMovementPage] = useState(1);

  const loadReport = useCallback(async (start: string, end: string) => {
    setBusy(true);
    setError("");
    try {
      const { data, error: rpcError } = await supabase.rpc(
        "rpc_admin_stock_report" as never,
        { p_start: start, p_end: end } as never,
      );
      if (rpcError) throw rpcError;
      setReport(data as unknown as StockReport);
    } catch (err) {
      setReport(null);
      setError(err instanceof Error ? err.message : "Laporan stok gagal dimuat.");
    } finally {
      setBusy(false);
    }
  }, [supabase]);

  useEffect(() => {
    setLocationPage(1);
    setBalancePage(1);
    setVehiclePage(1);
    setMovementPage(1);
    void loadReport(startDate, endDate);
  }, [loadReport, startDate, endDate]);

  function choosePeriod(period: "week" | "month" | "year") {
    const start = period === "week"
      ? shiftDate(today, -((new Date(today + "T00:00:00Z").getUTCDay() + 6) % 7))
      : period === "month" ? today.slice(0, 8) + "01" : today.slice(0, 4) + "-01-01";
    setActivePeriod(period);
    setStartDate(start);
    setEndDate(today);
  }

  function exportCsv() {
    if (!report) return;
    const lines: (string | number | null)[][] = [
      ["SALDO STOK SAAT INI"],
      ["Lokasi", "Jenis lokasi", "SKU", "Barang", "Kondisi", "Jumlah", "Satuan"],
      ...report.balances.map((row) => [
        row.location_name, locationLabel[row.location_type] ?? row.location_type,
        row.sku, row.product_name, conditionLabel[row.stock_condition] ?? row.stock_condition,
        row.quantity, row.unit_code,
      ]),
      [],
      ["RIWAYAT PERGERAKAN STOK", report.start_date + " s.d. " + report.end_date],
      ["Waktu", "Jenis", "Lokasi", "SKU", "Barang", "Kondisi", "Perubahan", "Satuan", "Referensi", "ID Referensi", "Petugas", "Catatan"],
      ...report.movements.map((row) => [
        jakartaDateTime(row.occurred_at), movementLabel[row.movement_type] ?? row.movement_type,
        row.location_name, row.sku, row.product_name,
        conditionLabel[row.stock_condition] ?? row.stock_condition,
        row.quantity_delta, row.unit_code, row.reference_type,
        row.reference_id, row.actor_name, row.notes,
      ]),
    ];
    const csv = "\uFEFF" + lines.map((row) => row.map(csvCell).join(",")).join("\r\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "laporan-stok-" + report.start_date + "-sd-" + report.end_date + ".csv";
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
  }

  const summary = report?.summary ?? emptySummary;
  const vehicleBalances = (report?.balances ?? []).filter((row) => row.location_type === "vehicle");
  const visibleLocations = pageRows(report?.locations ?? [], locationPage);
  const visibleBalances = pageRows(report?.balances ?? [], balancePage);
  const visibleVehicles = pageRows(vehicleBalances, vehiclePage);
  const visibleMovements = pageRows(report?.movements ?? [], movementPage);

  return (
    <section className="admin-report-section">
      <div className="section-heading">
        <div>
          <h2 className="brand section-title">Laporan stok & pergerakan</h2>
          <p className="stock-caption">Saldo dihitung dari seluruh ledger. Ringkasan menghitung baris saldo produk/kondisi agar satuan berbeda tidak dijumlahkan. Filter tanggal hanya berlaku untuk riwayat pergerakan.</p>
        </div>
        <span className="section-meta">Admin</span>
      </div>
      <div className="surface admin-report-panel">
        <div className="report-controls">
          <div className="report-period-buttons">
            <button type="button" className={activePeriod === "week" ? "btn-quiet report-period-button is-active" : "btn-quiet report-period-button"} aria-pressed={activePeriod === "week"} onClick={() => choosePeriod("week")}>Minggu ini</button>
            <button type="button" className={activePeriod === "month" ? "btn-quiet report-period-button is-active" : "btn-quiet report-period-button"} aria-pressed={activePeriod === "month"} onClick={() => choosePeriod("month")}>Bulan ini</button>
            <button type="button" className={activePeriod === "year" ? "btn-quiet report-period-button is-active" : "btn-quiet report-period-button"} aria-pressed={activePeriod === "year"} onClick={() => choosePeriod("year")}>Tahun ini</button>
          </div>
          <div className="report-date-fields">
            <label className="field-label">Dari tanggal<input className="input" type="date" value={startDate} max={endDate} onChange={(event) => { setActivePeriod(null); setStartDate(event.target.value); }}/></label>
            <label className="field-label">Sampai tanggal<input className="input" type="date" value={endDate} min={startDate} max={today} onChange={(event) => { setActivePeriod(null); setEndDate(event.target.value); }}/></label>
          </div>
          <button type="button" className="btn-primary report-export" onClick={exportCsv} disabled={!report || busy}>
            <Download size={16}/> Ekspor untuk Excel
          </button>
        </div>
        {error && <p className="operation-message error" role="alert">{error}</p>}
        <div className="report-summary-grid">
          <article className="report-summary-card"><span>Saldo produk-lokasi</span><strong>{quantity(Number(summary.balance_line_count))}</strong></article>
          <article className="report-summary-card"><span>Saldo baik / layak jual</span><strong>{quantity(Number(summary.sellable_line_count))}</strong></article>
          <article className="report-summary-card"><span>Saldo rusak / reject / kedaluwarsa</span><strong>{quantity(Number(summary.non_sellable_line_count))}</strong></article>
          <article className="report-summary-card"><span>Saldo negatif terdeteksi</span><strong>{summary.negative_balance_count}</strong></article>
          <article className="report-summary-card"><span>Lokasi dengan stok</span><strong>{report?.locations.length ?? 0}</strong></article>
          <article className="report-summary-card"><span>Mutasi pada periode</span><strong>{report?.movement_count ?? 0}</strong></article>
        </div>

        <div className="report-table-heading"><div><strong>Ringkasan lokasi</strong><span>Jumlah saldo produk/kondisi; satuan tiap produk tidak dicampur</span></div></div>
        <div className="report-table-wrap">
          <table className="report-table">
            <thead><tr><th>Lokasi</th><th>Jenis lokasi</th><th>Baris saldo</th><th>Saldo negatif</th></tr></thead>
            <tbody>
              {!busy && report?.locations.length === 0 && <tr><td colSpan={4} className="report-empty">Belum ada lokasi dengan saldo stok.</td></tr>}
              {visibleLocations.map((row) => <tr key={row.location_id}>
                <td>{row.location_name}</td><td>{locationLabel[row.location_type] ?? row.location_type}</td>
                <td>{quantity(Number(row.balance_line_count))}</td><td>{quantity(Number(row.negative_balance_count))}</td>
              </tr>)}
            </tbody>
          </table>
        </div>
        <TablePagination total={report?.locations.length ?? 0} page={locationPage} onPage={setLocationPage}/>
        <div className="report-table-heading"><div><strong>Saldo per lokasi</strong><span>Stok terkini berdasarkan ledger, bukan hanya periode yang dipilih</span></div>{busy && <span className="report-loading"><LoaderCircle size={15} className="spin"/> Memuat</span>}</div>
        <div className="report-table-wrap">
          <table className="report-table">
            <thead><tr><th>Lokasi</th><th>Jenis lokasi</th><th>SKU / Barang</th><th>Kondisi</th><th>Jumlah</th><th>Satuan</th></tr></thead>
            <tbody>
              {!busy && report?.balances.length === 0 && <tr><td colSpan={6} className="report-empty">Belum ada saldo stok.</td></tr>}
              {visibleBalances.map((row) => <tr key={row.location_id + row.product_id + row.stock_condition}>
                <td>{row.location_name}</td><td>{locationLabel[row.location_type] ?? row.location_type}</td>
                <td><strong>{row.product_name}</strong><span>{row.sku}</span></td>
                <td>{conditionLabel[row.stock_condition] ?? row.stock_condition}</td>
                <td>{quantity(Number(row.quantity))}</td><td>{row.unit_code}</td>
              </tr>)}
            </tbody>
          </table>
        </div>
        <TablePagination total={report?.balances.length ?? 0} page={balancePage} onPage={setBalancePage}/>

        <div className="report-table-heading"><div><strong>Stok per mobil</strong><span>Saldo terkini khusus lokasi kendaraan, termasuk barang baik dan barang nonlayak jual.</span></div></div>
        <div className="report-table-wrap">
          <table className="report-table">
            <thead><tr><th>Mobil</th><th>SKU / Barang</th><th>Kondisi</th><th>Jumlah</th><th>Satuan</th></tr></thead>
            <tbody>
              {!busy && vehicleBalances.length === 0 && <tr><td colSpan={5} className="report-empty">Belum ada stok tercatat di mobil.</td></tr>}
              {visibleVehicles.map((row) => <tr key={row.location_id + row.product_id + row.stock_condition}>
                <td>{row.location_name}</td><td><strong>{row.product_name}</strong><span>{row.sku}</span></td>
                <td>{conditionLabel[row.stock_condition] ?? row.stock_condition}</td><td>{quantity(Number(row.quantity))}</td><td>{row.unit_code}</td>
              </tr>)}
            </tbody>
          </table>
        </div>
        <TablePagination total={vehicleBalances.length} page={vehiclePage} onPage={setVehiclePage}/>

        <div className="report-table-heading"><div><strong>Riwayat pergerakan barang</strong><span>{report?.start_date ?? startDate} sampai {report?.end_date ?? endDate}</span></div></div>
        {report?.movements_truncated && <p className="operation-message">Ditampilkan 500 mutasi terbaru dari {report.movement_count} mutasi pada periode ini. Ekspor juga mengikuti batas tampilan.</p>}
        <div className="report-table-wrap">
          <table className="report-table">
            <thead><tr><th>Waktu WIB</th><th>Jenis mutasi</th><th>Lokasi</th><th>Barang</th><th>Kondisi</th><th>Perubahan</th><th>Petugas / Referensi</th></tr></thead>
            <tbody>
              {!busy && report?.movements.length === 0 && <tr><td colSpan={7} className="report-empty">Tidak ada pergerakan pada periode ini.</td></tr>}
              {visibleMovements.map((row) => <tr key={row.movement_id}>
                <td>{new Intl.DateTimeFormat("id-ID", { dateStyle: "short", timeStyle: "short", timeZone: "Asia/Jakarta" }).format(new Date(row.occurred_at))}</td>
                <td>{movementLabel[row.movement_type] ?? row.movement_type}</td>
                <td>{row.location_name}</td>
                <td><strong>{row.product_name}</strong><span>{row.sku}</span></td>
                <td>{conditionLabel[row.stock_condition] ?? row.stock_condition}</td>
                <td className={Number(row.quantity_delta) < 0 ? "stock-delta-negative" : "stock-delta-positive"}>{Number(row.quantity_delta) > 0 ? "+" : ""}{quantity(Number(row.quantity_delta))} {row.unit_code}</td>
                <td><strong>{row.actor_name ?? "Sistem"}</strong><span>{row.reference_type} · {row.reference_id.slice(0, 8)}</span></td>
              </tr>)}
            </tbody>
          </table>
        </div>
        <TablePagination total={report?.movements.length ?? 0} page={movementPage} onPage={setMovementPage}/>
        <p className="report-footnote"><Warehouse size={14}/> Stok dalam satuan dasar produk. Lokasi transit ditampilkan terpisah sampai transfer diterima.</p>
      </div>
    </section>
  );
}
