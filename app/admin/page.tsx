"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase/client";
import { LayoutDashboard, Package, Warehouse, Store, ShoppingBag, Truck, Users, Wallet, ChartNoAxesCombined, Settings, LogOut, Bell, Search, Plus, ArrowUpRight, ArrowDownRight, ChevronDown, Leaf, Menu } from "lucide-react";

type Product = { id:string; sku:string; name:string };
type Balance = { product_id:string; location_id:string; condition:string; quantity:number };

const nav = [
  { label:"UTAMA",items:[["Ringkasan","/admin",LayoutDashboard],["Persediaan","/admin/stok",Package],["Gudang pusat","/admin/gudang",Warehouse],["Toko konsinyasi","/admin/toko",Store]] },
  { label:"OPERASIONAL",items:[["Penerimaan barang","/admin/penerimaan",ShoppingBag],["Distribusi & transfer","/admin/distribusi",Truck],["Penjualan toko","/admin/penjualan",ChartNoAxesCombined],["Retur barang","/admin/retur",ArrowDownRight]] },
  { label:"MANAJEMEN",items:[["Karyawan & payroll","/admin/karyawan",Users],["Keuangan","/admin/keuangan",Wallet],["Pengaturan","/admin/pengaturan",Settings]] }
] as const;

export default function AdminPage() {
  const router=useRouter();
  const [name,setName]=useState("Administrator");
  const [products,setProducts]=useState<Product[]>([]);
  const [balances,setBalances]=useState<Balance[]>([]);
  const [loading,setLoading]=useState(true);
  const [error,setError]=useState("");
  const [menu,setMenu]=useState(false);

  useEffect(()=>{ (async()=>{
    const {data:{user}}=await supabase.auth.getUser();
    if(!user){router.replace("/login");return;}
    const {data:profile}=await supabase.from("profiles").select("full_name,role,is_active").eq("user_id",user.id).single();
    if(!profile?.is_active || profile.role!=="admin"){router.replace("/gudang");return;}
    setName(profile.full_name || "Administrator");
    const [p,b]=await Promise.all([
      supabase.from("products").select("id,sku,name").eq("is_active",true).order("name").limit(8),
      supabase.from("stock_balances").select("product_id,location_id,condition,quantity")
    ]);
    if(p.error || b.error) setError("Data belum dapat dimuat. Pastikan migration database sudah lengkap.");
    setProducts(p.data??[]);setBalances((b.data??[]) as Balance[]);setLoading(false);
  })(); },[router]);

  async function logout(){await supabase.auth.signOut();router.replace("/login");}
  const good=balances.filter(x=>x.condition==="good").reduce((s,x)=>s+Number(x.quantity),0);
  const reject=balances.filter(x=>x.condition==="reject"||x.condition==="damaged").reduce((s,x)=>s+Number(x.quantity),0);
  const locations=new Set(balances.map(x=>x.location_id)).size;

  return <div className="app-shell">
    <aside className={menu?"sidebar open":"sidebar"}>
      <a className="side-brand" href="/admin"><span className="brand-mark"><Leaf size={21}/></span><span><b>SEPEDA BALAP</b><small>BUSINESS CONTROL</small></span></a>
      <div className="workspace"><span className="workspace-dot"/><span>PT Beverly International<small>PEKALONGAN · DISTRIBUTOR</small></span><ChevronDown size={15}/></div>
      <nav className="side-nav">{nav.map(group=><div className="nav-group" key={group.label}><small>{group.label}</small>{group.items.map(([label,href,Icon])=><a key={href} className={href==="/admin"?"nav-link active":"nav-link"} href={href}><Icon size={18}/><span>{label}</span>{href==="/admin"&&<i/>}</a>)}</div>)}</nav>
      <div className="sidebar-bottom"><div className="help-card"><span>Butuh bantuan?</span><p>Hubungi tim pengelola sistem.</p><a href="mailto:admin@tehsepeda.com">Pusat bantuan ↗</a></div><button className="profile-mini" onClick={logout}><span className="avatar">AD</span><span><b>{name}</b><small>Owner / Admin</small></span><LogOut size={17}/></button></div>
    </aside>
    <main className="main-area">
      <header className="topbar"><button className="mobile-menu" onClick={()=>setMenu(!menu)}><Menu/></button><div className="breadcrumb">Workspace <span>/</span> <b>Ringkasan</b></div><div className="top-actions"><label className="searchbox"><Search size={16}/><input placeholder="Cari produk, transaksi..."/></label><button className="notification"><Bell size={19}/><i/></button><div className="top-user"><span className="avatar">AD</span><span><b>{name}</b><small>Administrator</small></span><ChevronDown size={15}/></div></div></header>
      <div className="page-content">
        <div className="welcome-row"><div><span className="eyebrow">RABU, 23 DESEMBER 2026</span><h1>Selamat datang, {name.split(" ")[0]} 👋</h1><p>Berikut gambaran operasional Teh Sepeda Balap hari ini.</p></div><button className="primary-button compact" onClick={()=>router.push("/admin/penerimaan")}><Plus size={17}/> Catat penerimaan</button></div>
        {error&&<div className="notice">{error}</div>}
        <section className="metric-grid">
          <article className="metric-card"><div className="metric-top"><span>Total jenis produk</span><span className="metric-icon sage"><Package size={19}/></span></div><strong>{loading?"—":products.length}</strong><small>Produk aktif yang terdaftar</small><div className="metric-foot"><span className="metric-positive"><ArrowUpRight size={14}/> Master barang</span><span>Data produk</span></div></article>
          <article className="metric-card"><div className="metric-top"><span>Stok layak jual</span><span className="metric-icon green"><Warehouse size={19}/></span></div><strong>{loading?"—":good.toLocaleString("id-ID")}</strong><small>Total unit di seluruh lokasi</small><div className="metric-foot"><span className="metric-positive">● Tersedia</span><span>{locations} lokasi</span></div></article>
          <article className="metric-card"><div className="metric-top"><span>Stok reject & rusak</span><span className="metric-icon orange"><Package size={19}/></span></div><strong>{loading?"—":reject.toLocaleString("id-ID")}</strong><small>Dipisahkan dari stok layak jual</small><div className="metric-foot"><span className="metric-warning">Perlu pemeriksaan</span><span>Kontrol kualitas</span></div></article>
          <article className="metric-card"><div className="metric-top"><span>Lokasi persediaan</span><span className="metric-icon blue"><Store size={19}/></span></div><strong>{loading?"—":locations}</strong><small>Gudang pusat dan toko konsinyasi</small><div className="metric-foot"><span className="metric-positive">● Multi lokasi</span><span>Jaringan distribusi</span></div></article>
        </section>
        <section className="content-grid">
          <article className="panel inventory-panel"><div className="panel-heading"><div><h3>Ringkasan persediaan</h3><p>Produk aktif dalam sistem inventaris</p></div><a href="/admin/stok">Lihat semua <ArrowUpRight size={15}/></a></div>
            <div className="table-wrap"><table><thead><tr><th>PRODUK</th><th>SKU</th><th>STATUS</th></tr></thead><tbody>{loading?<tr><td colSpan={3}>Memuat data...</td></tr>:products.length?products.map(p=><tr key={p.id}><td><div className="product-cell"><span className="product-thumb"><Leaf size={17}/></span><b>{p.name}</b></div></td><td className="muted-cell">{p.sku}</td><td><span className="status-pill">Aktif</span></td></tr>):<tr><td colSpan={3}>Belum ada produk. Tambahkan master barang untuk memulai.</td></tr>}</tbody></table></div>
          </article>
          <article className="panel quick-panel"><div className="panel-heading"><div><h3>Akses cepat</h3><p>Aktivitas operasional utama</p></div></div><div className="quick-list">
            <a href="/admin/penerimaan"><span className="quick-icon sage"><ShoppingBag size={19}/></span><span><b>Penerimaan barang</b><small>Input barang datang & harga</small></span><ArrowUpRight size={16}/></a>
            <a href="/admin/distribusi"><span className="quick-icon green"><Truck size={19}/></span><span><b>Transfer ke toko</b><small>Distribusi stok konsinyasi</small></span><ArrowUpRight size={16}/></a>
            <a href="/admin/penjualan"><span className="quick-icon blue"><ChartNoAxesCombined size={19}/></span><span><b>Laporan penjualan</b><small>Penjualan aktual dari toko</small></span><ArrowUpRight size={16}/></a>
            <a href="/admin/retur"><span className="quick-icon orange"><ArrowDownRight size={19}/></span><span><b>Retur toko</b><small>Barang kembali & kondisi</small></span><ArrowUpRight size={16}/></a>
          </div></article>
        </section>
        <div className="footnote"><Leaf size={15}/> Data persediaan berasal dari pergerakan stok. Pengiriman ke toko konsinyasi bukan penjualan sampai barang benar-benar terjual.</div>
      </div>
    </main>
  </div>;
}