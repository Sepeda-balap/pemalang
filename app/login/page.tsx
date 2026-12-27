import { redirect } from "next/navigation";
import { getAppProfile } from "@/lib/auth";
import { LoginForm } from "./login-form";

export const dynamic = "force-dynamic";

export default async function LoginPage() {
  const profile = await getAppProfile();
  if (profile) redirect(profile.role === "admin" ? "/admin" : "/gudang");

  return (
    <main className="min-h-screen grid lg:grid-cols-[1.05fr_.95fr]">
      <section className="hidden lg:flex flex-col justify-between bg-[#123f30] p-14 text-white">
        <div className="brand text-2xl font-extrabold">SEPEDA BALLAP<span className="text-[#a8d9bf]">.</span></div>
        <div className="max-w-xl">
          <p className="mb-5 text-xs font-bold uppercase tracking-[.24em] text-[#a8d9bf]">Warehouse operations</p>
          <h1 className="brand text-5xl font-extrabold leading-[1.12]">Stok tertata.<br/>Operasional terkendali.</h1>
          <p className="mt-6 max-w-md text-base leading-7 text-white/70">Satu tempat untuk memantau pergerakan barang, persediaan kendaraan, dan omzet penjualan.</p>
        </div>
        <p className="text-sm text-white/50">Gudang & Omzet · V2</p>
      </section>
      <section className="flex items-center justify-center px-6 py-12">
        <div className="w-full max-w-[420px]">
          <div className="mb-10 lg:hidden brand text-xl font-extrabold">SEPEDA BALLAP<span className="text-[#176b4b]">.</span></div>
          <p className="mb-2 text-xs font-bold uppercase tracking-[.2em] text-[#176b4b]">Selamat datang</p>
          <h2 className="brand text-3xl font-extrabold tracking-tight">Masuk ke akun</h2>
          <p className="mt-2 mb-8 text-sm muted">Gunakan akun Admin atau Gudang yang telah didaftarkan.</p>
          <LoginForm />
          <p className="mt-8 text-center text-xs muted">Akses dibatasi sesuai peran akun.</p>
        </div>
      </section>
    </main>
  );
}
