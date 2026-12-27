import Link from "next/link";

export default function AccessPendingPage() {
  return (
    <main className="flex min-h-screen items-center justify-center px-5 py-12">
      <section className="surface w-full max-w-lg p-7 text-center md:p-9">
        <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-[#fff3df] text-2xl">!</div>
        <h1 className="brand mt-5 text-2xl font-extrabold">Akun belum diaktifkan</h1>
        <p className="mt-3 text-sm leading-6 muted">Akun berhasil dikenali, tetapi profil atau hak aksesnya belum tersedia. Hubungi administrator untuk memastikan akun terdaftar sebagai Admin atau Gudang.</p>
        <Link href="/login" className="btn-primary mt-7">Kembali ke halaman masuk</Link>
      </section>
    </main>
  );
}
