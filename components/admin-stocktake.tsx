"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { ClipboardCheck, Plus, Trash2, LoaderCircle, AlertTriangle, CheckCircle2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

type Product = { id: string; sku: string; name: string; base_unit_id: string; is_active: boolean };
type Unit = { id: string; code: string; name: string };
type Location = { id: string; name: string; location_type: string };
type Balance = {
  location_id: string;
  product_id: string;
  stock_condition: string;
  quantity: number;
  sku: string;
  product_name: string;
  unit_code: string;
};
type CountLine = { product_id: string; condition: string; counted_quantity: string };
type VarianceRow = {
  product_id: string;
  sku: string;
  product_name: string;
  unit_code: string;
  condition: string;
  system_quantity: number;
  counted_quantity: number;
  variance: number;
};
type StocktakeResult = { status: string; variance_line_count: number; rows: VarianceRow[] };

const conditionLabels: Record<string, string> = {
  good: "Baik", damaged: "Rusak", reject: "Reject", expired: "Kedaluwarsa",
};

function formatQuantity(value: number) {
  return Number(value).toLocaleString("id-ID", { maximumFractionDigits: 6 });
}

function dateOnly(date: Date) {
  return date.toISOString().slice(0, 10);
}
function periodRange(type: string, today: string) {
  const [year, month, day] = today.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (type === "daily") return { start: today, end: today, eligible: true, hint: "" };
  if (type === "weekly") {
    const eligible = date.getUTCDay() === 0;
    const start = new Date(date);
    start.setUTCDate(start.getUTCDate() - 6);
    return { start: dateOnly(start), end: today, eligible, hint: "Tutup buku mingguan tersedia pada hari Minggu (periode Senin–Minggu)." };
  }
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const eligible = day === lastDay;
  return { start: `${year}-${String(month).padStart(2,"0")}-01`, end: today, eligible, hint: "Tutup buku bulanan tersedia pada hari terakhir bulan berjalan." };
}

export function AdminStocktake({
  products, units, locations, balances, today,
}: {
  products: Product[];
  units: Unit[];
  locations: Location[];
  balances: Balance[];
  today: string;
}) {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);
  const [periodType, setPeriodType] = useState("daily");
  const [locationId, setLocationId] = useState(locations[0]?.id ?? "");
  const [lines, setLines] = useState<CountLine[]>([]);
  const [result, setResult] = useState<StocktakeResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [variancePage, setVariancePage] = useState(0);
  const [varianceSearch, setVarianceSearch] = useState("");
  const [varianceCondition, setVarianceCondition] = useState("all");
  const variancePageSize = 10;
  const range = periodRange(periodType, today);
  const productById = useMemo(() => new Map(products.map((item) => [item.id, item])), [products]);
  const unitById = useMemo(() => new Map(units.map((item) => [item.id, item])), [units]);
  const currentBalances = useMemo(() => balances.filter((item) => item.location_id === locationId && Number(item.quantity) !== 0), [balances, locationId]);
  const filteredVarianceRows = useMemo(() => {
    if (!result) return [];
    const query = varianceSearch.trim().toLocaleLowerCase("id-ID");
    return result.rows.filter((row) => {
      const matchesCondition = varianceCondition === "all" || row.condition === varianceCondition;
      const searchable = `${row.sku} ${row.product_name}`.toLocaleLowerCase("id-ID");
      return matchesCondition && (!query || searchable.includes(query));
    });
  }, [result, varianceSearch, varianceCondition]);
  const variancePageCount = Math.max(1, Math.ceil(filteredVarianceRows.length / variancePageSize));
  const visibleVarianceRows = filteredVarianceRows.slice(variancePage * variancePageSize, (variancePage + 1) * variancePageSize);

  useEffect(() => {
    setLines((current) => {
      const previous = new Map(current.map((line) => [line.product_id + ":" + line.condition, line.counted_quantity]));
      const requiredLines = [
        ...products.filter((product) => product.is_active || currentBalances.some((item) => item.product_id === product.id)).map((product) => ({ product_id: product.id, condition: "good" })),
        ...currentBalances.filter((item) => item.stock_condition !== "good").map((item) => ({
          product_id: item.product_id, condition: item.stock_condition,
        })),
      ];
      return requiredLines.map((item) => ({
        ...item,
        counted_quantity: previous.get(item.product_id + ":" + item.condition) ?? "",
      }));
    });
  }, [locationId, currentBalances, products]);

  function updateLine(index: number, patch: Partial<CountLine>) {
    setLines((current) => current.map((line, i) => i === index ? { ...line, ...patch } : line));
  }

  function addLine() {
    setLines((current) => [...current, { product_id: "", condition: "good", counted_quantity: "" }]);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setResult(null);
    setMessage(null);
    try {
      if (!locationId) throw new Error("Pilih lokasi yang akan dihitung.");
      if (!range.eligible) throw new Error(range.hint);
      if (lines.some((line) => !line.product_id || line.counted_quantity.trim() === "")) {
        throw new Error("Isi hitungan fisik setiap baris. Gunakan angka 0 jika barang tidak ditemukan.");
      }
      const seen = new Set<string>();
      const counts = lines.map((line) => {
        const quantity = Number(line.counted_quantity);
        if (!Number.isFinite(quantity) || quantity < 0) throw new Error("Jumlah fisik harus angka nol atau lebih.");
        const key = line.product_id + ":" + line.condition;
        if (seen.has(key)) throw new Error("Barang dan kondisi yang sama hanya boleh satu baris.");
        seen.add(key);
        return { product_id: line.product_id, stock_condition: line.condition, counted_quantity_base: quantity };
      });
      const { data, error } = await supabase.rpc("rpc_admin_submit_stocktake" as never, {
        p_period_type: periodType,
        p_period_start: range.start,
        p_period_end: range.end,
        p_location_id: locationId,
        p_counts: counts,
      } as never);
      if (error) throw error;
      const payload = data as unknown as StocktakeResult;
      setResult(payload);
      setVariancePage(0);
      setVarianceSearch("");
      setVarianceCondition("all");
      if (payload.status === "closed") {
        setMessage("Tutup buku berhasil. Seluruh stok fisik sama dengan saldo sistem; periode kini terkunci.");
      } else {
        setMessage(`Ditemukan ${payload.variance_line_count} baris selisih. Periode belum ditutup. Buat Koreksi Stok, lalu hitung dan kirim ulang.`);
      }
      router.refresh();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Tutup buku gagal diproses.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="surface operation-card admin-stocktake">
      <div className="operation-heading">
        <div className="module-icon"><ClipboardCheck size={20}/></div>
        <div><h2>Tutup buku & pemeriksaan stok</h2><p>Hitung stok fisik per lokasi. Periode hanya bisa ditutup jika seluruh selisih sudah diselesaikan melalui Koreksi Stok.</p></div>
      </div>
      <form onSubmit={submit}>
        <div className="operation-grid">
          <label className="field-label">Periode
            <select className="input" value={periodType} onChange={(event) => { setPeriodType(event.target.value); setResult(null); setMessage(null); }}>
              <option value="daily">Harian</option><option value="weekly">Mingguan</option><option value="monthly">Bulanan</option>
            </select>
          </label>
          <label className="field-label">Lokasi
            <select className="input" value={locationId} onChange={(event) => { setLocationId(event.target.value); setResult(null); setMessage(null); }}>
              <option value="">Pilih lokasi</option>{locations.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
            </select>
          </label>
          <div className="field-label">Rentang periode
            <div className="input" aria-live="polite">{range.start} s.d. {range.end}</div>
          </div>
        </div>
        {!range.eligible && <div className="operation-message error"><AlertTriangle size={16}/> {range.hint}</div>}
        <div className="stocktake-count-list">
          <div className="section-heading">
            <div><h3>Hitung fisik</h3><p className="stock-caption">Jumlah dihitung dalam satuan dasar. Kolom wajib diisi manual, termasuk angka 0.</p></div>
            <span className="section-meta">{lines.length} baris</span>
          </div>
          {lines.map((line, index) => {
            const product = productById.get(line.product_id);
            const system = currentBalances.find((item) => item.product_id === line.product_id && item.stock_condition === line.condition);
            return <div className="operation-item stocktake-line" key={index}>
              <label className="field-label">Barang
                <select className="input" value={line.product_id} onChange={(event) => updateLine(index, { product_id: event.target.value })} required>
                  <option value="">Pilih barang</option>{products.filter((item) => item.is_active || currentBalances.some((balance) => balance.product_id === item.id)).map((item) => <option key={item.id} value={item.id}>{item.sku} · {item.name}{item.is_active ? "" : " · Nonaktif (masih ada stok)"}</option>)}
                </select>
              </label>
              <label className="field-label">Kondisi
                <select className="input" value={line.condition} onChange={(event) => updateLine(index, { condition: event.target.value })}>
                  {Object.entries(conditionLabels).map(([value,label]) => <option key={value} value={value}>{label}</option>)}
                </select>
              </label>
              <label className="field-label">Stok sistem
                <span className="input stocktake-system-value">{system ? formatQuantity(system.quantity) : "0"} {product ? unitById.get(product.base_unit_id)?.code ?? "" : ""}</span>
              </label>
              <label className="field-label">Hitung fisik
                <input className="input" type="number" min="0" step="0.000001" value={line.counted_quantity} onChange={(event) => updateLine(index, { counted_quantity: event.target.value })} placeholder="Wajib dihitung" required/>
              </label>
              <button type="button" className="btn-remove" aria-label={`Hapus baris ${index + 1}`} onClick={() => setLines((current) => current.filter((_, i) => i !== index))}><Trash2 size={15}/> Hapus</button>
            </div>;
          })}
          <button type="button" className="btn-quiet" onClick={addLine}><Plus size={15}/> Tambah barang yang ditemukan secara fisik</button>
        </div>
        {message && <div className="stocktake-alert-backdrop" role="presentation">
          <section className={`stocktake-alert-dialog ${result?.status === "closed" ? "success" : "error"}`} role="alertdialog" aria-modal="true" aria-labelledby="stocktake-alert-title" aria-describedby="stocktake-alert-message">
            <div className="stocktake-alert-icon">{result?.status === "closed" ? <CheckCircle2 size={22}/> : <AlertTriangle size={22}/>}</div>
            <h3 id="stocktake-alert-title">{result?.status === "closed" ? "Tutup buku berhasil" : "Pemeriksaan stok perlu ditindaklanjuti"}</h3>
            <p id="stocktake-alert-message">{message}</p>
            <button type="button" className="btn-primary stocktake-alert-close" onClick={() => setMessage(null)}>Tutup</button>
          </section>
        </div>}
        {result?.rows?.length ? <div className="stocktake-variance">
          <div className="section-heading">
            <div><h3>Rincian perbandingan stok</h3><p className="stock-caption">Gunakan pencarian dan filter kondisi. Maksimal 10 baris ditampilkan per halaman.</p></div>
            <span className="section-meta">{filteredVarianceRows.length === 0 ? "0" : `${variancePage * variancePageSize + 1}–${Math.min((variancePage + 1) * variancePageSize, filteredVarianceRows.length)}`} dari {filteredVarianceRows.length} data</span>
          </div>
          <div className="stocktake-filter-bar">
            <label className="field-label">Cari barang
              <input type="search" value={varianceSearch} onChange={(event) => { setVarianceSearch(event.target.value); setVariancePage(0); }} placeholder="Cari SKU atau nama barang"/>
            </label>
            <label className="field-label">Filter kondisi
              <select value={varianceCondition} onChange={(event) => { setVarianceCondition(event.target.value); setVariancePage(0); }}>
                <option value="all">Semua kondisi</option>
                <option value="good">Baik</option>
                <option value="damaged">Rusak</option>
                <option value="reject">Reject</option>
                <option value="expired">Kedaluwarsa</option>
              </select>
            </label>
          </div>
          <div className="report-table-wrap"><table className="report-table"><thead><tr><th>Barang</th><th>Kondisi</th><th>Sistem</th><th>Fisik</th><th>Selisih</th></tr></thead>
            <tbody>{visibleVarianceRows.map((row) => <tr key={row.product_id + row.condition}>
              <td>{row.sku} · {row.product_name}</td><td>{conditionLabels[row.condition] ?? row.condition}</td>
              <td>{formatQuantity(row.system_quantity)} {row.unit_code}</td>
              <td>{formatQuantity(row.counted_quantity)} {row.unit_code}</td>
              <td className={Number(row.variance) === 0 ? "" : "stocktake-variance-value"}>{formatQuantity(row.variance)} {row.unit_code}</td>
            </tr>)}
            {visibleVarianceRows.length === 0 && <tr><td colSpan={5} className="report-empty">Tidak ada data yang sesuai dengan filter.</td></tr>}</tbody></table></div>
          {filteredVarianceRows.length > variancePageSize && <div className="stocktake-pagination">
            <button type="button" className="btn-quiet" disabled={variancePage === 0} onClick={() => setVariancePage((page) => Math.max(0, page - 1))}>Sebelumnya</button>
            <span className="section-meta">Halaman {variancePage + 1} dari {variancePageCount}</span>
            <button type="button" className="btn-quiet" disabled={variancePage + 1 >= variancePageCount} onClick={() => setVariancePage((page) => Math.min(variancePageCount - 1, page + 1))}>Berikutnya</button>
          </div>}
        </div> : null}
        <button className="btn-primary operation-submit" disabled={busy || !range.eligible || !locationId}>
          {busy ? <LoaderCircle className="spin" size={16}/> : <ClipboardCheck size={16}/>} {result?.status === "needs_adjustment" ? "Periksa ulang & tutup buku" : "Periksa stok & tutup buku"}
        </button>
      </form>
      <p className="page-footnote">Setelah periode ditutup, sistem menolak pencatatan pergerakan stok dengan tanggal di dalam periode tersebut. Koreksi harus diselesaikan sebelum penutupan.</p>
    </section>
  );
}
