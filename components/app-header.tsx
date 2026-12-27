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
    <header className="sticky top-0 z-20 border-b border-[#e5ebe7] bg-white/95 backdrop-blur">
      <div className="page-wrap flex min-h-[72px] items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <button type="button" aria-label="Buka menu" onClick={() => setMenuOpen(!menuOpen)} className="rounded-lg p-2 text-[#52645a] md:hidden">
            {menuOpen ? <X size={20}/> : <Menu size={20}/>}
          </button>
          <div>
            <div className="brand text-lg font-extrabold">SEPEDA BALLAP<span className="text-[#176b4b]">.</span></div>
            <div className="text-[11px] font-semibold uppercase tracking-[.14em] text-[#718078]">{roleLabel}</div>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <div className="hidden text-right sm:block">
            <div className="text-sm font-bold">{name}</div>
            <div className="text-xs muted">Akun aktif</div>
          </div>
          <button type="button" onClick={signOut} disabled={busy} className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-[#e5ebe7] px-3 text-sm font-semibold text-[#52645a] hover:bg-[#f5f7f6]">
            <LogOut size={16}/><span className="hidden sm:inline">{busy ? "Keluar..." : "Keluar"}</span>
          </button>
        </div>
      </div>
      {menuOpen && <div className="border-t border-[#e5ebe7] bg-white px-4 py-3 text-sm text-[#718078] md:hidden">Menu modul akan aktif bertahap setelah alur transaksi dan hak akses selesai diuji.</div>}
    </header>
  );
}
