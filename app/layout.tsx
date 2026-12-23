import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Teh Sepeda Balap | Sistem Distributor",
  description: "Sistem manajemen distribusi PT Beverly International Pekalongan."
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="id"><body>{children}</body></html>;
}