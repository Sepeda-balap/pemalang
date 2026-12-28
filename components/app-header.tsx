"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ChevronDown, LogOut, Menu, X } from "lucide-react";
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
          <button type="button" aria-label="Buka menu" onClick={() => setMenuOpen(!menuOpen)} className="menu-toggle">
            {menuOpen ? <X size={20}/> : <Menu size={20}/>}
          </button>
          <div>
            <div className="brand header-brand">SEPEDA BALLAP<span style={{color:"#176b4b"}}>.</span></div>
            <div className="header-role">{roleLabel}</div>
          </div>
        </div>
        <nav className="app-primary-nav" aria-label="Navigasi utama">
          <a href="#daftar-transaksi" onClick={() => setMenuOpen(false)}>Riwayat</a>
          <a href="#input-transaksi" onClick={() => openWorkspace("input-transaksi")}>Input Transaksi</a>
          {showAdminMenu && <a href="#master-data" onClick={() => openWorkspace("master-data")}>Master Data</a>}
          {showAdminMenu && <a href="#laporan" onClick={() => setMenuOpen(false)}>Laporan</a>}
        </nav>
        <div className="header-actions">
          {showAdminMenu && <details className="header-master-menu">
            <summary>Master Data <ChevronDown size={14}/></summary>
            <div className="header-master-dropdown">
              <a href="#master-data" onClick={() => openWorkspace("master-data")}>Buka Master Data</a>
              <a href="#pengguna">Akun Gudang</a>
            </div>
          </details>}
          <div className="header-user">{name}<small>Akun aktif</small></div>
          <button type="button" onClick={signOut} disabled={busy} className="btn-quiet">
            <LogOut size={16}/><span>{busy ? "Keluar..." : "Keluar"}</span>
          </button>
        </div>
      </div>
      {menuOpen && <nav className="mobile-menu" aria-label="Navigasi mobile">
        <a href="#daftar-transaksi" onClick={() => setMenuOpen(false)}>Riwayat Transaksi</a>
        <a href="#input-transaksi" onClick={() => openWorkspace("input-transaksi")}>Input Transaksi</a>
        {showAdminMenu && <a href="#master-data" onClick={() => openWorkspace("master-data")}>Master Data</a>}
        {showAdminMenu && <a href="#laporan" onClick={() => setMenuOpen(false)}>Laporan</a>}
      </nav>}
    </header>
  );
}
