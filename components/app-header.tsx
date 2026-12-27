"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { LogOut, Menu, X } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

type Props = { name: string; roleLabel: string };

export function AppHeader({ name, roleLabel }: Props) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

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
        <div className="header-actions">
          <div className="header-user">{name}<small>Akun aktif</small></div>
          <button type="button" onClick={signOut} disabled={busy} className="btn-quiet">
            <LogOut size={16}/><span>{busy ? "Keluar..." : "Keluar"}</span>
          </button>
        </div>
      </div>
      {menuOpen && <div className="mobile-menu">Menu modul akan aktif bertahap setelah alur transaksi dan hak akses selesai diuji.</div>}
    </header>
  );
}
