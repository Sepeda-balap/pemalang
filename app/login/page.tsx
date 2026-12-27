import { redirect } from "next/navigation";
import { getAppProfile, hasAuthenticatedUser } from "@/lib/auth";
import { LoginForm } from "./login-form";

export const dynamic = "force-dynamic";

export default async function LoginPage() {
  const authenticated = await hasAuthenticatedUser();
  if (authenticated) {
    const profile = await getAppProfile();
    if (profile) redirect(profile.role === "admin" ? "/admin" : "/gudang");
    redirect("/access-pending");
  }

  return (
    <main className="login-layout">
      <section className="login-brand-panel">
        <div className="brand login-brand">SEPEDA BALLAP<span style={{color:"#a8d9bf"}}>.</span></div>
        <div className="login-brand-content">
          <p className="login-kicker">Warehouse operations</p>
          <h1 className="brand login-hero-title">Stok tertata.<br/>Operasional terkendali.</h1>
          <p className="login-hero-copy">Satu tempat untuk memantau pergerakan barang, persediaan kendaraan, dan omzet penjualan.</p>
        </div>
        <p className="login-foot">Gudang & Omzet · V2</p>
      </section>
      <section className="login-form-panel">
        <div className="login-form-inner">
          <div className="brand login-mobile-brand">SEPEDA BALLAP<span style={{color:"#176b4b"}}>.</span></div>
          <p className="login-welcome">Selamat datang</p>
          <h2 className="brand login-title">Masuk ke akun</h2>
          <p className="login-subtitle">Gunakan akun Admin atau Gudang yang telah didaftarkan.</p>
          <LoginForm />
          <p className="login-note">Akses dibatasi sesuai peran akun.</p>
        </div>
      </section>
    </main>
  );
}
