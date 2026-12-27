import Link from "next/link";

export default function AccessPendingPage() {
  return (
    <main style={{display:"flex",minHeight:"100vh",alignItems:"center",justifyContent:"center",padding:20}}>
      <section className="surface pending-card">
        <div className="pending-symbol">!</div>
        <h1 className="brand pending-title">Akun belum diaktifkan</h1>
        <p className="pending-copy">Akun berhasil dikenali, tetapi profil atau hak aksesnya belum tersedia. Hubungi administrator untuk memastikan akun terdaftar sebagai Admin atau Gudang.</p>
        <Link href="/login" className="btn-primary pending-link">Kembali ke halaman masuk</Link>
      </section>
    </main>
  );
}
