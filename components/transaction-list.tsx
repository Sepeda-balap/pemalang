"use client";

export type TransactionRow = {
  id: string;
  type: string;
  number: string;
  date: string;
  status: string;
  detail?: string | null;
};

const statusLabels: Record<string, string> = {
  draft: "Draft",
  pending_pricing: "Menunggu harga Admin",
  posted: "Selesai",
  dispatched: "Dalam perjalanan",
  received: "Diterima",
  cancelled: "Dibatalkan",
};

export function TransactionList({ rows, emptyText = "Belum ada transaksi." }: { rows: TransactionRow[]; emptyText?: string }) {
  return (
    <section className="surface transaction-list-section" id="daftar-transaksi">
      <div className="section-heading">
        <div><h2 className="brand section-title">Daftar Transaksi</h2><p className="stock-caption">Riwayat transaksi terbaru, diurutkan berdasarkan tanggal.</p></div>
        <span className="section-meta">{rows.length} transaksi</span>
      </div>
      {rows.length === 0 ? <p className="empty-state">{emptyText}</p> : (
        <div className="transaction-list">
          {rows.map((row) => (
            <article className="transaction-row" key={row.type + ":" + row.id}>
              <div className="transaction-main">
                <span className="transaction-type">{row.type}</span>
                <strong>{row.number}</strong>
                <small>{row.date}{row.detail ? " · " + row.detail : ""}</small>
              </div>
              <span className={"transaction-status status-" + row.status}>{statusLabels[row.status] ?? row.status}</span>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
