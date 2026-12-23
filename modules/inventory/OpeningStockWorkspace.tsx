"use client";

import {FormEvent,useCallback,useEffect,useState} from "react";
import {useRouter} from "next/navigation";
import {createClient} from "@/lib/supabase/client";

type Product={id:string;sku:string;name:string;base_unit_id:string|null};
type Location={id:string;code:string;name:string;location_type:string};
type Row=Record<string,unknown>;
const money=(v:unknown)=>new Intl.NumberFormat("id-ID",{style:"currency",currency:"IDR",maximumFractionDigits:0}).format(Number(v??0));

export default function OpeningStockWorkspace(){
 const router=useRouter();
 const [products,setProducts]=useState<Product[]>([]);
 const [locations,setLocations]=useState<Location[]>([]);
 const [rows,setRows]=useState<Row[]>([]);
 const [unitId,setUnitId]=useState("");
 const [productId,setProductId]=useState("");
 const [locationId,setLocationId]=useState("");
 const [quantity,setQuantity]=useState("1");
 const [condition,setCondition]=useState("good");
 const [unitCost,setUnitCost]=useState("");
 const [loading,setLoading]=useState(true);
 const [saving,setSaving]=useState(false);
 const [error,setError]=useState("");
 const [notice,setNotice]=useState("");

 const load=useCallback(async()=>{
  setLoading(true);setError("");
  const db=createClient();const {data:{user}}=await db.auth.getUser();
  if(!user){router.replace("/login");return;}
  const {data:profile}=await db.from("profiles").select("role,is_active").eq("user_id",user.id).single();
  if(!profile?.is_active){await db.auth.signOut();router.replace("/login");return;}
  if(profile.role!=="admin"){router.replace("/gudang");return;}
  const [p,l,u]=await Promise.all([
   db.from("products").select("id,sku,name,base_unit_id").eq("is_active",true).order("name"),
   db.from("locations").select("id,code,name,location_type").eq("is_active",true).order("name"),
   db.from("admin_opening_stock_entries").select("id,product_id,product_name,location_id,location_name,quantity_delta,condition,unit_cost,occurred_at").order("occurred_at",{ascending:false}).limit(100)
  ]);
  if(p.error)setError(p.error.message);if(l.error)setError(l.error.message);if(u.error)setError(u.error.message);
  setProducts((p.data??[]) as Product[]);setLocations((l.data??[]) as Location[]);setRows((u.data??[]) as Row[]);
  const central=(l.data??[]).find(x=>x.location_type==="central_warehouse");
  if(central)setLocationId(v=>v||central.id);
  setLoading(false);
 },[router]);
 useEffect(()=>{void load();},[load]);

 async function submit(e:FormEvent){
  e.preventDefault();setSaving(true);setError("");setNotice("");
  try{
   const db=createClient();
   const {error:e1}=await db.rpc("admin_record_opening_stock",{
    p_product_id:productId,p_location_id:locationId,p_quantity:Number(quantity),p_condition:condition,p_unit_cost:Number(unitCost)
   });
   if(e1)throw e1;
   setNotice("Saldo awal dan nilai persediaan berhasil dicatat. Setiap produk/lokasi/kondisi hanya dapat memiliki satu transaksi saldo awal.");
   setQuantity("1");setUnitCost("");await load();
  }catch(x){setError(x instanceof Error?x.message:"Gagal mencatat saldo awal.");}finally{setSaving(false);}
 }
 return <div className="main">
  <header className="topbar"><div><div className="eyebrow">ADMIN CONTROL CENTER · PERSEDIAAN</div><h1 className="page-title">Saldo Awal Persediaan</h1></div><button className="secondary-btn" onClick={()=>void load()}>↻ Muat ulang</button></header>
  <section className="welcome"><div><div className="eyebrow" style={{color:"#b8d0c1"}}>OPENING INVENTORY</div><h2>Inisialisasi stok dan HPP</h2><p>Masukkan jumlah dan harga pokok awal sebelum barang ditransfer atau dijual.</p></div><div className="date-pill">● Admin only</div></section>
  {error&&<div className="notice" role="alert">{error}</div>}{notice&&<div className="notice" role="status">{notice}</div>}
  <section className="panel"><div className="panel-head"><div><div className="panel-title">Catat saldo awal</div><div className="panel-sub">Sistem membuat jurnal debit persediaan dan kredit modal awal.</div></div></div>
   <form className="user-form" onSubmit={submit}>
    <div className="field"><label>PRODUK</label><select required value={productId} onChange={e=>setProductId(e.target.value)}><option value="">Pilih produk</option>{products.map(p=><option key={p.id} value={p.id}>{p.sku} · {p.name}</option>)}</select></div>
    <div className="field"><label>LOKASI</label><select required value={locationId} onChange={e=>setLocationId(e.target.value)}><option value="">Pilih lokasi</option>{locations.map(l=><option key={l.id} value={l.id}>{l.name}</option>)}</select></div>
    <div className="field"><label>JUMLAH</label><input type="number" min="0.001" step="0.001" required value={quantity} onChange={e=>setQuantity(e.target.value)}/></div>
    <div className="field"><label>KONDISI</label><select value={condition} onChange={e=>setCondition(e.target.value)}><option value="good">Baik / layak jual</option><option value="reject">Reject</option><option value="damaged">Rusak</option></select></div>
    <div className="field"><label>HARGA POKOK PER UNIT (RP)</label><input type="number" min="0" step="0.01" required value={unitCost} onChange={e=>setUnitCost(e.target.value)}/></div>
    <button className="primary-btn" disabled={saving||!productId||!locationId}>Simpan saldo awal</button>
   </form>
  </section>
  <section className="panel"><div className="panel-head"><div><div className="panel-title">Riwayat saldo awal</div><div className="panel-sub">Nilai ini menjadi dasar perhitungan weighted-average cost.</div></div></div>
   <div className="table-wrap"><table className="table"><thead><tr><th>WAKTU</th><th>PRODUK</th><th>LOKASI</th><th>KONDISI</th><th>JUMLAH</th><th>HPP/UNIT</th><th>NILAI</th></tr></thead><tbody>{loading?<tr><td colSpan={7}>Memuat...</td></tr>:rows.map(r=><tr key={String(r.id)}><td>{new Date(String(r.occurred_at)).toLocaleString("id-ID")}</td><td>{String(r.product_name)}</td><td>{String(r.location_name)}</td><td>{String(r.condition)}</td><td>{Number(r.quantity_delta).toLocaleString("id-ID")}</td><td>{money(r.unit_cost)}</td><td>{money(Number(r.quantity_delta)*Number(r.unit_cost))}</td></tr>)}</tbody></table></div>
  </section>
 </div>;
}
