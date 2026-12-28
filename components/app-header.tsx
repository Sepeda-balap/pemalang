"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { LogOut, Menu, X } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

type Props = { name: string; roleLabel: string; showAdminMenu?: boolean };

export function AppHeader({ name, roleLabel, showAdminMenu = false }: Props) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  function openWorkspace(workspaceId: string) {
    window.dispatchEvent(new CustomEvent("open-floating-workspace", { detail: workspaceId }));
    setMenuOpen(false);
  }

  async function signOut() {
    setBusy(true);
    const supabase = createClient();
    await supabase.auth.signOut();
    router.replace("/login");
    router.refresh();
  }

  return (
    <header className="app-header">
      <div className="page-wrap app-header-inner">
        <div className="header-actions">
          <button type="button" aria-label={menuOpen ? "Tutup navigasi" : "Buka navigasi"} aria-expanded={menuOpen} onClick={() => setMenuOpen(!menuOpen)} className="menu-toggle">
            {menuOpen ? <X size={20}/> : <Menu size={20}/>}
          </button>
          <div>
            <div className="brand header-brand">SEPEDA BALLAP<span style={{color:"#176b4b"}}>.</span></div>
            <div className="header-role">{roleLabel}</div>
          </div>
        </div>
        <nav className={`app-primary-nav${menuOpen ? " is-open" : ""}`} aria-label="Navigasi utama">
          <a href="#daftar-transaksi" onClick={() => setMenuOpen(false)}>Riwayat</a>
          <a href="#input-transaksi" onClick={(event) => { event.preventDefault(); openWorkspace("input-transaksi"); }}>Input Transaksi</a>
          {showAdminMenu && <>
            <a href="#master-data" onClick={(event) => { event.preventDefault(); openWorkspace("master-data"); }}>Master Data</a>
            <a href="#laporan" onClick={() => setMenuOpen(false)}>Laporan</a>
            <a href="#tutup-buku" onClick={(event) => { event.preventDefault(); openWorkspace("tutup-buku"); }}>Tutup Buku</a>
            <a href="#jejak-aktivitas" onClick={(event) => { event.preventDefault(); openWorkspace("jejak-aktivitas"); }}>Jejak Aktivitas</a>
          </>}
        </nav>
        <div className="header-actions">
          <div className="header-user">{name}<small>Akun aktif</small></div>
          <button type="button" onClick={signOut} disabled={busy} className="btn-quiet">
            <LogOut size={16}/><span>{busy ? "Keluar..." : "Keluar"}</span>
          </button>
        </div>
      </div>
    </header>
  );
}
