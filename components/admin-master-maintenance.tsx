"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { LoaderCircle, Save } from "lucide-react";
import { updateMasterRecord } from "@/app/admin/master-actions";

type Kind = "category" | "unit" | "product" | "supplier" | "vehicle" | "driver" | "salesperson";
type Item = { id: string; [key: string]: string | null };
type Field = { key: string; label: string; multiline?: boolean };
type Section = { kind: Kind; title: string; items: Item[]; fields: Field[] };

export function AdminMasterMaintenance({ sections }: { sections: Section[] }) {
  const router = useRouter();
  const [busy, setBusy] = useState("");
  const [message, setMessage] = useState<{ kind: "success" | "error"; text: string } | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>, key: string) {
    event.preventDefault();
    setBusy(key);
    setMessage(null);
    try {
      const result = await updateMasterRecord(new FormData(event.currentTarget));
      setMessage({ kind: result.ok ? "success" : "error", text: result.message });
      if (result.ok) router.refresh();
    } catch (error) {
      setMessage({ kind: "error", text: error instanceof Error ? error.message : "Master data gagal diperbarui." });
    } finally {
      setBusy("");
    }
  }

  return (
    <section className="master-data-section admin-master-maintenance" id="master-maintenance">
      <div className="section-heading">
        <div><h2 className="brand section-title">Pemeliharaan master data</h2><p className="stock-caption">Ubah identitas barang, satuan, kategori, pemasok, kendaraan, driver, dan sales tanpa menghapus histori transaksi.</p></div>
        <span className="section-meta">Admin</span>
      </div>
      {message && <div className={message.kind === "success" ? "operation-message success" : "operation-message error"} role="status">{message.text}</div>}
      <div className="master-data-grid">
        {sections.map((section) => (
          <section className="surface master-data-card" key={section.kind}>
            <div className="operation-heading"><div><h3>{section.title}</h3><p>{section.items.length} data aktif</p></div></div>
            {section.items.length === 0 ? <p className="empty-state">Belum ada data.</p> : (
              <div className="maintenance-list">
                {section.items.map((item) => (
                  <form className="maintenance-item" key={item.id} onSubmit={(event) => submit(event, section.kind + ":" + item.id)}>
                    <input type="hidden" name="kind" value={section.kind}/>
                    <input type="hidden" name="id" value={item.id}/>
                    {section.fields.map((field) => (
                      <label className="field-label" key={field.key}>{field.label}
                        {field.multiline
                          ? <textarea className="input operation-textarea" name={field.key} defaultValue={item[field.key] ?? ""}/>
                          : <input className="input" name={field.key} defaultValue={item[field.key] ?? ""} required={field.key !== "phone" && field.key !== "address" && field.key !== "notes" && field.key !== "description"}/>}
                      </label>
                    ))}
                    <button className="btn-quiet" disabled={busy !== ""}>{busy === section.kind + ":" + item.id ? <LoaderCircle className="spin" size={15}/> : <Save size={15}/>} Simpan</button>
                  </form>
                ))}
              </div>
            )}
          </section>
        ))}
      </div>
      <p className="page-footnote">Penghapusan fisik tidak disediakan agar histori stok, HPP, retur, dan penjualan tetap utuh. Perubahan satuan dasar produk tidak dilakukan di sini; gunakan modul konversi satuan untuk kemasan alternatif.</p>
    </section>
  );
}
