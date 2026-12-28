"use client";

import { useEffect, useState, type ReactNode } from "react";
import { Plus, X } from "lucide-react";

export function FloatingWorkspace({ title, buttonLabel = "Tambah Transaksi", workspaceId, hideTrigger = false, children }: {
  title: string;
  buttonLabel?: string;
  workspaceId?: string;
  hideTrigger?: boolean;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!workspaceId) return;
    const openWorkspace = (event: Event) => {
      if ((event as CustomEvent<string>).detail === workspaceId) setOpen(true);
    };
    window.addEventListener("open-floating-workspace", openWorkspace);
    return () => window.removeEventListener("open-floating-workspace", openWorkspace);
  }, [workspaceId]);

  return (
    <>
      {!hideTrigger && <button type="button" className="floating-workspace-trigger" onClick={() => setOpen(true)}>
        <Plus size={18}/>{buttonLabel}
      </button>}
      {open && (
        <div className="floating-workspace-backdrop" role="presentation" onMouseDown={(event) => {
          if (event.target === event.currentTarget) setOpen(false);
        }}>
          <section className="floating-workspace-dialog" role="dialog" aria-modal="true" aria-label={title}>
            <header className="floating-workspace-header">
              <div><span className="eyebrow">SEPEDA BALLAP</span><h2>{title}</h2></div>
              <button type="button" className="icon-button" aria-label="Tutup" onClick={() => setOpen(false)}><X size={19}/></button>
            </header>
            <div className="floating-workspace-content">{children}</div>
          </section>
        </div>
      )}
    </>
  );
}
