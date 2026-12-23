import Link from "next/link";

export default function Home() {
  return <main className="landing">
    <header className="landing-nav">
      <Link href="/" className="brand"><span className="brand-mark">SB</span><span><strong className="brand-name">TEH SEPEDA BALAP</strong><small className="brand-sub">DISTRIBUTION OPERATIONS</small></span></Link>
      <Link href="/login" className="landing-login">Masuk ke sistem <span>→</span></Link>
    </header>
    <section className="landing-hero">
      <div className="landing-copy">
        <div className="eyebrow">DISTRIBUTION · INVENTORY · CONSIGNMENT</div>
        <h1>Menghubungkan produk, toko, dan <em>pelanggan.</em></h1>
        <p>Teh Sepeda Balap membangun pengelolaan distribusi yang tertib—mulai dari persediaan, pengiriman ke toko konsinyasi, pencatatan penjualan, hingga pelaporan operasional.</p>
        <div className="landing-actions"><Link href="/login" className="landing-cta">Masuk ke dashboard <span>↗</span></Link><span className="landing-caption">Satu sistem untuk admin dan tim pergudangan.</span></div>
      </div>
      <div className="landing-art" aria-label="Ilustrasi daun teh">
        <div className="tea-orbit orbit-one"></div><div className="tea-orbit orbit-two"></div>
        <div className="tea-leaf leaf-one">✦</div><div className="tea-leaf leaf-two">❧</div><div className="tea-seal">SB</div>
        <div className="art-caption">DISTRIBUTION<br/>MADE ORGANIZED</div>
      </div>
    </section>
    <section className="landing-details">
      <div><span>01 / INVENTORY</span><strong>Persediaan terkendali</strong><p>Stok tercatat berdasarkan produk, lokasi, dan kondisi barang.</p></div>
      <div><span>02 / CONSIGNMENT</span><strong>Distribusi transparan</strong><p>Pengiriman ke toko dipisahkan dari penjualan yang benar-benar terjadi.</p></div>
      <div><span>03 / OPERATIONS</span><strong>Aktivitas terhubung</strong><p>Admin dan tim gudang bekerja dalam sistem dengan batas akses masing-masing.</p></div>
    </section>
    <footer className="landing-footer"><span>TEH SEPEDA BALAP</span><span>Bekerja sama dengan mitra produsen dan pemasok.</span><span>© 2026</span></footer>
  </main>;
}