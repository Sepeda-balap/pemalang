import type { Metadata } from "next";
import "./globals.css";
import "./operations.css";

export const metadata: Metadata = {
  title: "Teh Sepeda Balap | Sistem Distribusi",
  description: "Platform operasional usaha distribusi Teh Sepeda Balap yang bekerja sama dengan mitra produsen."
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="id"><body>{children}</body></html>;
}