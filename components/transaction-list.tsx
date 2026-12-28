"use client";

import { TransferEditButton, type TransferEditRecord } from "@/components/transfer-edit-button";
import { ReceiptEditButton, type ReceiptEditRecord } from "@/components/receipt-edit-button";
import { ReturnEditButton, type ReturnEditRecord } from "@/components/return-edit-button";
import { SaleEditButton, type SaleEditRecord } from "@/components/sale-edit-button";
import { useState } from "react";

export type TransactionRow = {
  id: string;
  type: string;
  number: string;
  date: string;
  status: string;
  detail?: string | null;
};

type UnitOption = { id: string; code: string; name: string; factor: number };
type ProductOption = {
  id: string; sku: string; name: string; base_unit_id: string;
  unit_options: UnitOption[];
};
type LocationOption = { id: string; name: string; location_type: string };
type SupplierOption = { id: string; name: string };

const statusLabels: Record<string, string> = {
  draft: "Draft",
  pending_pricing: "Menunggu harga Admin",
  posted: "Selesai",
  dispatched: "Terkirim",
  received: "Stok berpindah",
  cancelled: "Dibatalkan",
};

export function TransactionList({
  rows,
  emptyText = "Belum ada transaksi.",
  editableTransfers = [],
  editableReceipts = [],
  editableReturns = [],
  editableSales = [],
  products = [],
  locations = [],
  suppliers = [],
  salespeople = [],
  today = "",
  admin = false,
}: {
  rows: TransactionRow[];
  emptyText?: string;
  editableTransfers?: TransferEditRecord[];
  editableReceipts?: ReceiptEditRecord[];
  editableReturns?: ReturnEditRecord[];
  editableSales?: SaleEditRecord[];
  products?: ProductOption[];
  locations?: LocationOption[];
  suppliers?: SupplierOption[];
  salespeople?: { id: string; full_name: string }[];
  today?: string;
  admin?: boolean;
}) {
  const [page, setPage] = useState(1);
  const pageSize = 10;
  const pageCount = Math.max(1, Math.ceil(rows.length / pageSize));
  const visibleRows = rows.slice((page - 1) * pageSize, page * pageSize);
  const transferById = new Map(editableTransfers.map((transfer) => [transfer.id, transfer]));
  const receiptById = new Map(editableReceipts.map((receipt) => [receipt.id, receipt]));
  const returnById = new Map(editableReturns.map((item) => [item.id, item]));
  const saleById = new Map(editableSales.map((item) => [item.id, item]));
  return (
    <section className="surface transaction-list-section" id="daftar-transaksi">
      <div className="section-heading">
        <div><h2 className="brand section-title">Daftar Transaksi</h2><p className="stock-caption">Riwayat transaksi terbaru, diurutkan berdasarkan tanggal.</p></div>
        <span className="section-meta">{rows.length} transaksi</span>
      </div>
      {rows.length === 0 ? <p className="empty-state">{emptyText}</p> : (
        <div className="transaction-list">
          {visibleRows.map((row) => (
            <article className="transaction-row" key={row.type + ":" + row.id}>
              <div className="transaction-main">
                <span className="transaction-type">{row.type}</span>
                <strong>{row.number}</strong>
                <small>{row.date}{row.detail ? " · " + row.detail : ""}</small>
              </div>
              <div className="transaction-row-actions">
                <span className={"transaction-status status-" + row.status}>{statusLabels[row.status] ?? row.status}</span>
                {row.type === "Transfer stok" && transferById.has(row.id) && (
                  <TransferEditButton
                    transfer={transferById.get(row.id)!}
                    products={products}
                    locations={locations}
                    today={today}
                    admin={admin}
                  />
                )}
                {row.type === "Barang masuk" && receiptById.has(row.id) && (
                  <ReceiptEditButton
                    receipt={receiptById.get(row.id)!}
                    products={products}
                    suppliers={suppliers}
                    today={today}
                    admin={admin}
                  />
                )}
                {row.type === "Penjualan" && admin && saleById.has(row.id) && (
                  <SaleEditButton sale={saleById.get(row.id)!} products={products} locations={locations} salespeople={salespeople} today={today}/>
                )}
                {row.type === "Retur" && returnById.has(row.id) && (
                  <ReturnEditButton
                    returnRecord={returnById.get(row.id)!}
                    products={products}
                    locations={locations}
                    today={today}
                    admin={admin}
                  />
                )}
              </div>
            </article>
          ))}
        </div>
      )}
      {rows.length > 0 && <div className="table-pagination"><span>Menampilkan {(page - 1) * pageSize + 1}–{Math.min(page * pageSize, rows.length)} dari {rows.length} transaksi</span><div><button type="button" className="btn-quiet" disabled={page <= 1} onClick={() => setPage((current) => current - 1)}>Sebelumnya</button><span>Halaman {page}/{pageCount}</span><button type="button" className="btn-quiet" disabled={page >= pageCount} onClick={() => setPage((current) => current + 1)}>Berikutnya</button></div></div>}
    </section>
  );
}
