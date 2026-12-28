"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { KeyRound, LoaderCircle, UserPlus, Users } from "lucide-react";
import { createWarehouseAccount, setWarehouseAccountActive, updateWarehouseAccount } from "@/app/admin/user-actions";

type Account = { id: string; email: string; display_name: string; is_active: boolean };
type Result = { ok: boolean; message: string };

export function AdminUserManagement({ accounts }: { accounts: Account[] }) {
  const router = useRouter();
  const [busy, setBusy] = useState("");
  const [message, setMessage] = useState<{ kind: "success" | "error"; text: string } | null>(null);

  async function run(
    event: FormEvent<HTMLFormElement>,
    key: string,
    action: (formData: FormData) => Promise<Result>,
  ) {
    event.preventDefault();
    setBusy(key);
    setMessage(null);
    try {
      const result = await action(new FormData(event.currentTarget));
      setMessage({ kind: result.ok ? "success" : "error", text: result.message });
      if (result.ok) router.refresh();
    } catch (error) {
      setMessage({ kind: "error", text: error instanceof Error ? error.message : "Permintaan akun gagal diproses." });
    } finally {
      setBusy("");
    }
  }

  return (
    <section className="master-data-section admin-user-management">
      <div className="section-heading">
        <div><h2 className="brand section-title">Akun pengguna Gudang</h2><p className="stock-caption">Admin membuat akun, mengubah email/nama/kata sandi, dan menonaktifkan akses Gudang.</p></div>
        <span className="section-meta">{accounts.length} akun Gudang</span>
      </div>
      {message && <div className={message.kind === "success" ? "operation-message success" : "operation-message error"} role="status">{message.text}</div>}
      <div className="master-data-grid">
        <section className="surface master-data-card">
          <div className="operation-heading"><div className="module-icon"><UserPlus size={19}/></div><div><h3>Buat akun Gudang</h3><p>Akun baru langsung ditautkan ke role warehouse.</p></div></div>
          <form onSubmit={(event) => run(event, "create", createWarehouseAccount)}>
            <label className="field-label">Nama pengguna<input className="input" name="display_name" required placeholder="Operator Gudang 1"/></label>
            <label className="field-label">Email login<input className="input" name="email" type="email" autoComplete="username" required placeholder="gudang@example.com"/></label>
            <label className="field-label">Kata sandi awal<input className="input" name="password" type="password" minLength={12} autoComplete="new-password" required placeholder="Minimal 12 karakter"/></label>
            <button className="btn-primary operation-submit" disabled={busy !== ""}>{busy === "create" ? <LoaderCircle className="spin" size={16}/> : <UserPlus size={16}/>} Buat akun Gudang</button>
          </form>
        </section>
        <section className="surface master-data-card master-data-wide">
          <div className="operation-heading"><div className="module-icon"><Users size={19}/></div><div><h3>Daftar akun Gudang</h3><p>Perubahan kata sandi bersifat opsional; kosongkan jika tidak ingin menggantinya.</p></div></div>
          {accounts.length === 0 ? <p className="empty-state">Belum ada akun Gudang. Buat akun pertama melalui formulir di sebelah kiri.</p> : accounts.map((account) => (
            <article className="surface account-management-row" key={account.id}>
              <div className="section-heading">
                <div><strong>{account.display_name}</strong><p className="stock-caption">{account.email}</p></div>
                <span className={account.is_active ? "access-pill" : "section-meta"}>{account.is_active ? "Aktif" : "Nonaktif"}</span>
              </div>
              <form onSubmit={(event) => run(event, "update:" + account.id, updateWarehouseAccount)}>
                <input type="hidden" name="user_id" value={account.id}/>
                <div className="master-form-row">
                  <label className="field-label">Nama pengguna<input className="input" name="display_name" defaultValue={account.display_name} required/></label>
                  <label className="field-label">Email login<input className="input" name="email" type="email" defaultValue={account.email} required/></label>
                  <label className="field-label">Kata sandi baru (opsional)<input className="input" name="password" type="password" minLength={12} autoComplete="new-password" placeholder="Kosongkan jika tetap"/></label>
                </div>
                <div className="operation-grid">
                  <button className="btn-primary operation-submit" disabled={busy !== ""}>{busy === "update:" + account.id ? <LoaderCircle className="spin" size={16}/> : <KeyRound size={16}/>} Simpan perubahan akun</button>
                </div>
              </form>
              <form onSubmit={(event) => run(event, "status:" + account.id, setWarehouseAccountActive)}>
                <input type="hidden" name="user_id" value={account.id}/>
                <input type="hidden" name="is_active" value={String(!account.is_active)}/>
                <button className="btn-quiet" disabled={busy !== ""}>{busy === "status:" + account.id ? <LoaderCircle className="spin" size={16}/> : null}{account.is_active ? "Nonaktifkan akun" : "Aktifkan akun"}</button>
              </form>
            </article>
          ))}
        </section>
      </div>
      <p className="page-footnote">Role disimpan di public.profiles dan diverifikasi server/database. Email dan kata sandi tidak digunakan sebagai penentu hak akses. Kata sandi tidak ditampilkan kembali setelah disimpan.</p>
    </section>
  );
}
