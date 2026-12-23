"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

type WarehouseUser = {
  id: string; email: string; fullName: string; isActive: boolean;
  createdAt: string; lastSignInAt: string | null; employeeId: string | null; employeeName: string | null;
};
type Employee = { id: string; full_name: string };

export default function UserManagement() {
  const router = useRouter();
  const [users, setUsers] = useState<WarehouseUser[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [editing, setEditing] = useState<WarehouseUser | null>(null);
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [newName, setNewName] = useState("");
  const [newEmail, setNewEmail] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [newEmployeeId, setNewEmployeeId] = useState("");
  const [employeeId, setEmployeeId] = useState("");

  const loadUsers = useCallback(async () => {
    setLoading(true); setError("");
    const supabase = createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { router.replace("/login"); return; }
    const { data: profile } = await supabase.from("profiles").select("role,is_active").eq("user_id", user.id).single();
    if (!profile?.is_active) { await supabase.auth.signOut(); router.replace("/login"); return; }
    if (profile.role !== "admin") { router.replace("/gudang"); return; }
    const response = await fetch("/api/admin/warehouse-users", { cache: "no-store" });
    const result = await response.json();
    if (!response.ok) setError(result.error ?? "Gagal memuat akun.");
    else { setUsers(result.users ?? []); setEmployees(result.employees ?? []); }
    setLoading(false);
  }, [router]);

  useEffect(() => { void loadUsers(); }, [loadUsers]);

  function startEdit(user: WarehouseUser) {
    setEditing(user); setFullName(user.fullName); setEmail(user.email); setPassword(""); setEmployeeId(user.employeeId ?? "");
    setNotice(""); setError("");
  }

  async function submitCreate(event: FormEvent) {
    event.preventDefault(); setSaving(true); setError(""); setNotice("");
    try {
      const response = await fetch("/api/admin/warehouse-users", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "create", fullName: newName, email: newEmail, password: newPassword, employeeId: newEmployeeId }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Akun gagal dibuat.");
      setNotice(result.message); setNewName(""); setNewEmail(""); setNewPassword(""); setNewEmployeeId(""); await loadUsers();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Terjadi kesalahan."); }
    finally { setSaving(false); }
  }

  async function submitEdit(event: FormEvent) {
    event.preventDefault(); if (!editing) return;
    setSaving(true); setError(""); setNotice("");
    try {
      const response = await fetch("/api/admin/warehouse-users", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "update", userId: editing.id, fullName, email, password, employeeId }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Perubahan gagal disimpan.");
      setNotice(result.message); setEditing(null); setPassword(""); await loadUsers();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Terjadi kesalahan."); }
    finally { setSaving(false); }
  }

  async function toggleActive(user: WarehouseUser) {
    const action = user.isActive ? "menonaktifkan" : "mengaktifkan";
    if (!window.confirm("Yakin ingin " + action + " akun " + user.email + "?")) return;
    setSaving(true); setError(""); setNotice("");
    try {
      const response = await fetch("/api/admin/warehouse-users", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "set-active", userId: user.id, isActive: !user.isActive }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Status akun gagal diubah.");
      setNotice(result.message); await loadUsers();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Terjadi kesalahan."); }
    finally { setSaving(false); }
  }

  return <div className="shell">
    <aside className="sidebar">
      <div className="brand"><div className="brand-mark">SB</div><div className="brand-copy"><div className="brand-name">TEH SEPEDA BALAP</div><div className="brand-sub">ADMIN CONTROL CENTER</div></div></div>
      <div><div className="nav-label">MANAJEMEN UTAMA</div><nav className="nav">
        <a href="/admin"><span className="nav-icon">⌂</span><span className="nav-text">Ringkasan</span></a>
        <a className="active" href="/admin/pengguna"><span className="nav-icon">♙</span><span className="nav-text">Pengguna Gudang</span></a>
      </nav></div>
      <div className="sidebar-foot">Admin dapat mengelola email login, kata sandi, dan status akun petugas gudang.</div>
      <a className="logout-btn" href="/admin">← Kembali ke dashboard</a>
    </aside>
    <main className="main">
      <header className="topbar"><div><div className="eyebrow">PENGATURAN AKUN</div><h1 className="page-title">Pengguna Gudang</h1></div><div className="avatar">AD</div></header>
      <section className="welcome"><div><div className="eyebrow" style={{color:"#b8d0c1"}}>USER ACCESS CONTROL</div><h2>Kelola akses tim gudang</h2><p>Buat akun, ubah email login, reset kata sandi, dan atur status akun.</p></div><div className="date-pill">● Admin only</div></section>
      {error && <div className="notice" role="alert">{error}</div>}
      {notice && <div className="notice" style={{borderColor:"#c8dfc5",background:"#f1f8ee",color:"#356a42"}} role="status">{notice}</div>}
      <section className="panel">
        <div className="panel-head"><div><div className="panel-title">Tambah petugas gudang</div><div className="panel-sub">Akun baru otomatis mendapat role pergudangan, bukan admin.</div></div></div>
        <form onSubmit={submitCreate} className="user-form">
          <div className="field"><label>NAMA PETUGAS</label><input required value={newName} onChange={e=>setNewName(e.target.value)} placeholder="Nama lengkap"/></div>
          <div className="field"><label>EMAIL / USERNAME LOGIN</label><input type="email" required value={newEmail} onChange={e=>setNewEmail(e.target.value)} placeholder="petugas@email.com"/></div>
          <div className="field"><label>TAUTKAN KARYAWAN</label><select required value={newEmployeeId} onChange={e=>setNewEmployeeId(e.target.value)}><option value="">Pilih data karyawan</option>{employees.map(e=><option key={e.id} value={e.id}>{e.full_name}</option>)}</select></div>
          <div className="field"><label>KATA SANDI AWAL</label><input type="password" minLength={12} required value={newPassword} onChange={e=>setNewPassword(e.target.value)} placeholder="Minimal 12 karakter"/></div>
          <button className="primary-btn" disabled={saving}>{saving ? "Menyimpan..." : "＋ Buat akun gudang"}</button>
        </form>
      </section>
      <section className="panel">
        <div className="panel-head"><div><div className="panel-title">Daftar akun gudang</div><div className="panel-sub">Kata sandi tidak pernah ditampilkan. Admin dapat menggantinya.</div></div><button className="link-small" onClick={()=>void loadUsers()}>↻ Muat ulang</button></div>
        {loading ? <p className="panel-sub">Memuat daftar akun...</p> : users.length === 0 ? <p className="panel-sub">Belum ada akun petugas gudang.</p> : <div className="user-list">{users.map(user=><div className="user-row" key={user.id}>
          <div className="user-avatar">WG</div><div className="user-info"><strong>{user.fullName || "Petugas Gudang"}</strong><span>{user.email}</span><small>{user.employeeName ? "Karyawan: " + user.employeeName + " · " : "Belum ditautkan · "}{user.lastSignInAt ? "Login terakhir " + new Date(user.lastSignInAt).toLocaleString("id-ID") : "Belum pernah login"}</small></div>
          <span className={user.isActive ? "status" : "status warn"}>{user.isActive ? "Aktif" : "Nonaktif"}</span>
          <button className="secondary-btn" onClick={()=>startEdit(user)}>Ubah akun</button>
          <button className="secondary-btn" disabled={saving} onClick={()=>void toggleActive(user)}>{user.isActive ? "Nonaktifkan" : "Aktifkan"}</button>
        </div>)}</div>}
      </section>
      {editing && <div className="modal-backdrop" role="presentation"><section className="modal-card" role="dialog" aria-modal="true" aria-labelledby="edit-user-title">
        <div className="panel-head"><div><div className="panel-title" id="edit-user-title">Ubah akun petugas</div><div className="panel-sub">Kosongkan kata sandi jika tidak ingin menggantinya.</div></div><button className="secondary-btn" onClick={()=>setEditing(null)}>Tutup</button></div>
        <form onSubmit={submitEdit}>
          <div className="field"><label>NAMA PETUGAS</label><input required value={fullName} onChange={e=>setFullName(e.target.value)}/></div>
          <div className="field"><label>EMAIL / USERNAME LOGIN</label><input type="email" required value={email} onChange={e=>setEmail(e.target.value)}/></div>
          <div className="field"><label>TAUTKAN KARYAWAN</label><select value={employeeId} onChange={e=>setEmployeeId(e.target.value)}><option value="">Belum ditautkan</option>{employees.map(e=><option key={e.id} value={e.id}>{e.full_name}</option>)}</select></div>
          <div className="field"><label>KATA SANDI BARU (OPSIONAL)</label><input type="password" minLength={12} value={password} onChange={e=>setPassword(e.target.value)} placeholder="Minimal 12 karakter"/></div>
          <button className="primary-btn" disabled={saving}>{saving ? "Menyimpan..." : "Simpan perubahan"}</button>
        </form>
      </section></div>}
    </main>
  </div>;
}
