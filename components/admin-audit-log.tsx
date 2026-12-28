"use client";

import { useState } from "react";

type AuditRow = {
  id: string;
  actor_name: string;
  action: string;
  entity_type: string;
  entity_id: string;
  reason: string | null;
  occurred_at: string;
};

function jakartaTime(value: string) {
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    dateStyle: "medium",
    timeStyle: "medium",
  }).format(new Date(value));
}

export function AdminAuditLog({ rows }: { rows: AuditRow[] }) {
  const [page, setPage] = useState(1);
  const pageSize = 10;
  const pageCount = Math.max(1, Math.ceil(rows.length / pageSize));
  const visibleRows = rows.slice((page - 1) * pageSize, page * pageSize);
  return (
    <section className="admin-report-section admin-audit-log">
      <div className="section-heading">
        <div><h2 className="brand section-title">Jejak aktivitas</h2><p className="stock-caption">Riwayat tindakan Admin dan Gudang. Data sebelum/sesudah yang bersifat privat tidak ditampilkan pada daftar ini.</p></div>
        <span className="section-meta">{rows.length} aktivitas terbaru</span>
      </div>
      <div className="surface admin-report-panel">
        {rows.length === 0 ? <p className="empty-state">Belum ada aktivitas yang tercatat.</p> : (
          <div className="report-table-wrap">
            <table className="report-table">
              <thead><tr><th>Waktu (WIB)</th><th>Petugas</th><th>Aktivitas</th><th>Jenis data</th><th>ID referensi</th><th>Alasan</th></tr></thead>
              <tbody>{visibleRows.map((row) => (
                <tr key={row.id}>
                  <td>{jakartaTime(row.occurred_at)}</td>
                  <td>{row.actor_name}</td>
                  <td><strong>{row.action}</strong></td>
                  <td>{row.entity_type}</td>
                  <td><code>{row.entity_id}</code></td>
                  <td>{row.reason ?? "—"}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        )}
        {rows.length > 0 && <div className="table-pagination"><span>Menampilkan {(page - 1) * pageSize + 1}–{Math.min(page * pageSize, rows.length)} dari {rows.length} aktivitas</span><div><button type="button" className="btn-quiet" disabled={page <= 1} onClick={() => setPage((current) => current - 1)}>Sebelumnya</button><span>Halaman {page}/{pageCount}</span><button type="button" className="btn-quiet" disabled={page >= pageCount} onClick={() => setPage((current) => current + 1)}>Berikutnya</button></div></div>}
      </div>
    </section>
  );
}
