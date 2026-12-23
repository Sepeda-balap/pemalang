"use client";

import {FormEvent,useCallback,useEffect,useState} from "react";
import {useRouter} from "next/navigation";
import {createClient} from "@/lib/supabase/client";

type Product={id:string;sku:string;name:string;base_unit_id:string|null};
type Location={id:string;name:string;location_type:string};
type Employee={id:string;full_name:string};
type Row=Record<string,unknown>;

export default function GiftIssueWorkspace(){
 const router=useRouter();
 const [products,setProducts]=useState<Product[]>([]);
 const [locations,setLocations]=useState<Location[]>([]);
 const [employees,setEmployees]=useState<Employee[]>([]);
 const [rows,setRows]=useState<Row[]>([]);
 const [giftLines,setGiftLines]=useState<Row[]>([]);
 const [sourceId,setSourceId]=useState("");
 const [productId,setProductId]=useState("");
 const [quantity,setQuantity]=useState("1");
 const [recipient,setRecipient]=useState("");
 const [employeeId,setEmployeeId]=useState("");
 const [reason,setReason]=useState("");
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
  const [p,l,e,g,gl]=await Promise.all([
   db.from("products").select("id,sku,name,base_unit_id").eq("is_active",true).order("name"),
   db.from("locations").select("id,name,location_type").eq("is_active",true).order("name"),
   db.from("employees").select("id,full_name").eq("is_active",true).order("full_name"),
   db.from("gift_issues").select("id,issue_no,source_location_id,issued_at,recipient_name,sales_employee_id,reason,status").order("created_at",{ascending:false}).limit(50),
   db.from("gift_issue_lines").select("id,gift_issue_id,product_id,quantity").limit(200)
  ]);
  if(p.error)setError(p.error.message);if(l.error)setError(l.error.message);if(e.error)setError(e.error.message);if(g.error)setError(g.error.message);if(gl.error)setError(gl.error.message);
  setProducts((p.data??[]) as Product[]);setLocations((l.data??[]) as Location[]);setEmployees((e.data??[]) as Employee[]);setRows((g.data??[]) as Row[]);setGiftLines((gl.data??[]) as Row[]);
  const central=(l.data??[]).find(x=>x.location_type==="central_warehouse");if(central)setSourceId(v=>v||central.id);
  setLoading(false);
 },[router]);
 useEffect(()=>{void load();},[load]);

 async function submit(e:FormEvent){
  e.preventDefault();setSaving(true);setError("");setNotice("");
  try{
   const db=createClient();const {data:{user}}=await db.auth.getUser();
   if(!user)throw new Error("Sesi login berakhir.");
   const source=locations.find(x=>x.id===sourceId&&x.location_type==="central_warehouse");
   const product=products.find(x=>x.id===productId);
   if(!source||!product)throw new Error("Pilih gudang pusat dan produk.");
   const issueNo="GI-"+new Date().toISOString().replace(/[-:.TZ]/g,"").slice(0,14);
   const {data:header,error:he}=await db.from("gift_issues").insert({
    issue_no:issueNo,source_location_id:source.id,issued_at:new Date().toISOString(),
    recipient_name:recipient.trim()||null,sales_employee_id:employeeId||null,reason:reason.trim()||null,
    recorded_by:user.id,status:"draft"
   }).select("id").single();
   if(he||!header)throw he??new Error("Transaksi hadiah gagal dibuat.");
   const {error:le}=await db.from("gift_issue_lines").insert({
    gift_issue_id:header.id,product_id:product.id,quantity:Number(quantity),unit_id:product.base_unit_id
   });
   if(le)throw le;
   const {error:pe}=await db.rpc("admin_post_gift_issue",{p_gift_issue_id:header.id});
   if(pe)throw pe;
   setNotice("Hadiah diposting. Stok berkurang dan HPP dicatat sebagai beban promosi/hadiah.");
   setProductId("");setQuantity("1");setRecipient("");setEmployeeId("");setReason("");await load();
  }catch(x){setError(x instanceof Error?x.message:"Gagal memproses hadiah.");await load();}
  finally{setSaving(false);}
 }
 return <div className="main">
  <header className="topbar"><div><div className="eyebrow">ADMIN CONTROL CENTER · PERSEDIAAN</div><h1 className="page-title">Pengeluaran Hadiah & Promosi</h1></div><button className="secondary-btn" onClick={()=>void load()}>↻ Muat ulang</button></header>
  <section className="welcome"><div><div className="eyebrow" style={{color:"#b8d0c1"}}>GIFT & PROMOTION</div><h2>Catat barang gratis / hadiah</h2><p>Barang hadiah tidak dicatat sebagai penjualan; HPP menjadi beban promosi.</p></div><div className="date-pill">● Admin only</div></section>
  {error&&<div className="notice" role="alert">{error}</div>}{notice&&<div className="notice" role="status">{notice}</div>}
  <section className="panel"><div className="panel-head"><div><div className="panel-title">Buat pengeluaran hadiah</div><div className="panel-sub">Stok hanya dapat dikeluarkan dari gudang pusat dan kondisi baik.</div></div></div>
   <form className="user-form" onSubmit={submit}>
    <div className="field"><label>GUDANG SUMBER</label><select required value={sourceId} onChange={e=>setSourceId(e.target.value)}><option value="">Pilih gudang</option>{locations.filter(x=>x.location_type==="central_warehouse").map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select></div>
    <div className="field"><label>PRODUK</label><select required value={productId} onChange={e=>setProductId(e.target.value)}><option value="">Pilih produk</option>{products.map(p=><option key={p.id} value={p.id}>{p.sku} · {p.name}</option>)}</select></div>
    <div className="field"><label>JUMLAH</label><input type="number" min="0.001" step="0.001" required value={quantity} onChange={e=>setQuantity(e.target.value)}/></div>
    <div className="field"><label>PENERIMA</label><input value={recipient} onChange={e=>setRecipient(e.target.value)} placeholder="Nama penerima hadiah"/></div>
    <div className="field"><label>SALES TERKAIT</label><select value={employeeId} onChange={e=>setEmployeeId(e.target.value)}><option value="">Tidak ada</option>{employees.map(e=><option key={e.id} value={e.id}>{e.full_name}</option>)}</select></div>
    <div className="field"><label>ALASAN / KETERANGAN</label><input value={reason} onChange={e=>setReason(e.target.value)} placeholder="Promosi, bonus, sampel, dll."/></div>
    <button className="primary-btn" disabled={saving||!productId||!sourceId}>Posting pengeluaran hadiah</button>
   </form>
  </section>
  <section className="panel"><div className="panel-head"><div><div className="panel-title">Riwayat hadiah</div><div className="panel-sub">Transaksi hadiah yang sudah tercatat.</div></div></div>
   <div className="table-wrap"><table className="table"><thead><tr><th>NOMOR</th><th>TANGGAL</th><th>ITEM / JUMLAH</th><th>PENERIMA</th><th>SALES</th><th>ALASAN</th><th>STATUS</th></tr></thead><tbody>{loading?<tr><td colSpan={7}>Memuat...</td></tr>:rows.map(r=><tr key={String(r.id)}><td>{String(r.issue_no)}</td><td>{new Date(String(r.issued_at)).toLocaleDateString("id-ID")}</td><td>{giftLines.filter(x=>x.gift_issue_id===r.id).map(x=>`${products.find(p=>p.id===x.product_id)?.name??"Produk"} × ${Number(x.quantity).toLocaleString("id-ID")}`).join(", ")||"-"}</td><td>{String(r.recipient_name??"-")}</td><td>{employees.find(e=>e.id===r.sales_employee_id)?.full_name??"-"}</td><td>{String(r.reason??"-")}</td><td><span className="status">{String(r.status)}</span></td></tr>)}</tbody></table></div>
  </section>
 </div>;
}
