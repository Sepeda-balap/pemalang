"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

type Row = Record<string, unknown>;
const today = () => new Date().toLocaleDateString("en-CA");
const money = (value: unknown) => new Intl.NumberFormat("id-ID",{style:"currency",currency:"IDR",maximumFractionDigits:0}).format(Number(value??0));

export default function FinanceWorkspace() {
  const router=useRouter();
  const [stores,setStores]=useState<Row[]>([]);
  const [suppliers,setSuppliers]=useState<Row[]>([]);
  const [employees,setEmployees]=useState<Row[]>([]);
  const [pl,setPl]=useState<Row[]>([]);
  const [cash,setCash]=useState<Row[]>([]);
  const [ar,setAr]=useState<Row[]>([]);
  const [ap,setAp]=useState<Row[]>([]);
  const [expenses,setExpenses]=useState<Row[]>([]);
  const [settlements,setSettlements]=useState<Row[]>([]);
  const [supplierPayments,setSupplierPayments]=useState<Row[]>([]);
  const [loading,setLoading]=useState(true);
  const [saving,setSaving]=useState(false);
  const [error,setError]=useState("");
  const [notice,setNotice]=useState("");
  const [expenseDate,setExpenseDate]=useState(today());
  const [category,setCategory]=useState("Operasional");
  const [description,setDescription]=useState("");
  const [amount,setAmount]=useState("");
  const [paymentMethod,setPaymentMethod]=useState("cash");
  const [employeeId,setEmployeeId]=useState("");
  const [storeId,setStoreId]=useState("");
  const [settlementDate,setSettlementDate]=useState(today());
  const [settlementAmount,setSettlementAmount]=useState("");
  const [settlementMethod,setSettlementMethod]=useState("cash");
  const [settlementNotes,setSettlementNotes]=useState("");
  const [supplierId,setSupplierId]=useState("");
  const [supplierPaymentDate,setSupplierPaymentDate]=useState(today());
  const [supplierPaymentAmount,setSupplierPaymentAmount]=useState("");
  const [supplierPaymentMethod,setSupplierPaymentMethod]=useState("bank");
  const [supplierPaymentNotes,setSupplierPaymentNotes]=useState("");
  const [newSupplier,setNewSupplier]=useState("");
  const [supplierPhone,setSupplierPhone]=useState("");

  const load=useCallback(async()=>{
    setLoading(true);setError("");
    const db=createClient();
    const {data:{user}}=await db.auth.getUser();
    if(!user){router.replace("/login");return;}
    const {data:profile}=await db.from("profiles").select("role,is_active").eq("user_id",user.id).single();
    if(!profile?.is_active){await db.auth.signOut();router.replace("/login");return;}
    if(profile.role!=="admin"){router.replace("/gudang");return;}
    const results=await Promise.all([
      db.from("locations").select("id,name,location_type").eq("is_active",true).eq("location_type","consignment_store").order("name"),
      db.from("suppliers").select("id,name,phone").eq("is_active",true).order("name"),
      db.from("employees").select("id,full_name,job_role").eq("is_active",true).order("full_name"),
      db.from("admin_profit_loss").select("period,account_type,account_code,account_name,amount").order("period",{ascending:false}).limit(100),
      db.from("admin_cash_flow").select("entry_date,net_cash_flow").order("entry_date",{ascending:false}).limit(60),
      db.from("admin_receivable_balances").select("store_location_id,store_name,outstanding").order("store_name"),
      db.from("admin_payable_balances").select("supplier_id,supplier_name,outstanding").order("supplier_name"),
      db.from("admin_expense_records").select("id,expense_date,category,description,amount,payment_method,created_at").order("expense_date",{ascending:false}).limit(30),
      db.from("admin_cash_settlements").select("id,store_location_id,settlement_date,amount,payment_method,notes").order("settlement_date",{ascending:false}).limit(30),
      db.from("admin_supplier_payments").select("id,supplier_id,supplier_name,payment_date,amount,payment_method,notes").order("payment_date",{ascending:false}).limit(30),
    ]);
    const failed=results.find(x=>x.error);
    if(failed?.error)setError(failed.error.message);
    setStores((results[0].data??[]) as Row[]);setSuppliers((results[1].data??[]) as Row[]);setEmployees((results[2].data??[]) as Row[]);
    setPl((results[3].data??[]) as Row[]);setCash((results[4].data??[]) as Row[]);setAr((results[5].data??[]) as Row[]);
    setAp((results[6].data??[]) as Row[]);setExpenses((results[7].data??[]) as Row[]);setSettlements((results[8].data??[]) as Row[]);setSupplierPayments((results[9].data??[]) as Row[]);
    setLoading(false);
  },[router]);
  useEffect(()=>{void load();},[load]);

  async function submitExpense(e:FormEvent){
    e.preventDefault();setSaving(true);setError("");setNotice("");
    try{
      const db=createClient();
      const {error:e1}=await db.rpc("admin_record_expense",{p_expense_date:expenseDate,p_category:category,p_description:description,p_amount:Number(amount),p_payment_method:paymentMethod,p_related_employee_id:employeeId||null});
      if(e1)throw e1;
      setAmount("");setDescription("");setNotice("Biaya operasional dicatat dan jurnal kas/bank diperbarui.");await load();
    }catch(x){setError(x instanceof Error?x.message:"Gagal mencatat biaya.");}finally{setSaving(false);}
  }
  async function submitSettlement(e:FormEvent){
    e.preventDefault();setSaving(true);setError("");setNotice("");
    try{
      const db=createClient();
      const {error:e1}=await db.rpc("record_consignment_settlement",{p_store_location_id:storeId,p_settlement_date:settlementDate,p_amount:Number(settlementAmount),p_payment_method:settlementMethod,p_notes:settlementNotes||null});
      if(e1)throw e1;
      setSettlementAmount("");setSettlementNotes("");setNotice("Setoran toko dicatat dan piutang toko berkurang.");await load();
    }catch(x){setError(x instanceof Error?x.message:"Gagal mencatat setoran toko.");}finally{setSaving(false);}
  }
  async function submitSupplierPayment(e:FormEvent){
    e.preventDefault();setSaving(true);setError("");setNotice("");
    try{
      const db=createClient();
      const {error:e1}=await db.rpc("admin_record_supplier_payment",{p_supplier_id:supplierId,p_payment_date:supplierPaymentDate,p_amount:Number(supplierPaymentAmount),p_payment_method:supplierPaymentMethod,p_notes:supplierPaymentNotes||null});
      if(e1)throw e1;
      setSupplierPaymentAmount("");setSupplierPaymentNotes("");setNotice("Pembayaran pemasok dicatat dan utang berkurang.");await load();
    }catch(x){setError(x instanceof Error?x.message:"Gagal mencatat pembayaran pemasok.");}finally{setSaving(false);}
  }
  async function createSupplier(e:FormEvent){
    e.preventDefault();setSaving(true);setError("");setNotice("");
    try{
      const db=createClient();
      const {error:e1}=await db.from("suppliers").insert({name:newSupplier.trim(),phone:supplierPhone.trim()||null});
      if(e1)throw e1;
      setNewSupplier("");setSupplierPhone("");setNotice("Pemasok berhasil ditambahkan.");await load();
    }catch(x){setError(x instanceof Error?x.message:"Gagal menambahkan pemasok.");}finally{setSaving(false);}
  }
  const totalRevenue=pl.filter(x=>x.account_type==="revenue").reduce((s,x)=>s+Number(x.amount??0),0);
  const totalExpenses=pl.filter(x=>x.account_type==="expense").reduce((s,x)=>s+Number(x.amount??0),0);
  const totalAR=ar.reduce((s,x)=>s+Number(x.outstanding??0),0);
  const totalAP=ap.reduce((s,x)=>s+Number(x.outstanding??0),0);

  return <div className="main">
    <header className="topbar"><div><div className="eyebrow">ADMIN CONTROL CENTER · KEUANGAN</div><h1 className="page-title">Keuangan & Akuntansi</h1></div><button className="secondary-btn" onClick={()=>void load()}>↻ Muat ulang</button></header>
    <section className="welcome"><div><div className="eyebrow" style={{color:"#b8d0c1"}}>FINANCE CONTROL</div><h2>Arus uang dan kinerja usaha</h2><p>Laba-rugi, piutang konsinyasi, utang pemasok, kas/bank, dan biaya.</p></div><div className="date-pill">● Admin only</div></section>
    {error&&<div className="notice" role="alert">{error}</div>}{notice&&<div className="notice" role="status">{notice}</div>}
    <div className="stats">
      <div className="stat"><div className="stat-top">Pendapatan tercatat</div><div className="stat-value">{money(totalRevenue)}</div><div className="stat-note">Akumulasi periode yang tampil</div></div>
      <div className="stat"><div className="stat-top">Beban tercatat</div><div className="stat-value">{money(totalExpenses)}</div><div className="stat-note">Termasuk HPP dan beban usaha</div></div>
      <div className="stat"><div className="stat-top">Piutang toko</div><div className="stat-value">{money(totalAR)}</div><div className="stat-note">Saldo konsinyasi belum disetor</div></div>
      <div className="stat"><div className="stat-top">Utang pemasok</div><div className="stat-value">{money(totalAP)}</div><div className="stat-note">Saldo pembelian belum dibayar</div></div>
    </div>
    <div className="content-grid">
      <section className="panel"><div className="panel-head"><div><div className="panel-title">Laporan laba-rugi</div><div className="panel-sub">Dikelompokkan per bulan dan akun.</div></div></div>
        <div className="table-wrap"><table className="table"><thead><tr><th>PERIODE</th><th>AKUN</th><th>JENIS</th><th>NILAI</th></tr></thead><tbody>{loading?<tr><td colSpan={4}>Memuat...</td></tr>:pl.map((x,i)=><tr key={i}><td>{String(x.period).slice(0,7)}</td><td>{String(x.account_code)} · {String(x.account_name)}</td><td>{x.account_type==="revenue"?"Pendapatan":"Beban"}</td><td>{money(x.amount)}</td></tr>)}</tbody></table></div>
      </section>
      <section className="panel"><div className="panel-head"><div><div className="panel-title">Arus kas harian</div><div className="panel-sub">Perubahan bersih akun kas dan bank.</div></div></div>
        <div className="table-wrap"><table className="table"><thead><tr><th>TANGGAL</th><th>ARUS BERSIH</th></tr></thead><tbody>{cash.map((x,i)=><tr key={i}><td>{String(x.entry_date)}</td><td>{money(x.net_cash_flow)}</td></tr>)}</tbody></table></div>
      </section>
    </div>
    <div className="content-grid">
      <section className="panel"><div className="panel-head"><div><div className="panel-title">Piutang toko konsinyasi</div><div className="panel-sub">Catat setoran untuk mengurangi saldo piutang.</div></div></div>
        <form className="user-form" onSubmit={submitSettlement}>
          <div className="field"><label>TOKO</label><select required value={storeId} onChange={e=>setStoreId(e.target.value)}><option value="">Pilih toko</option>{stores.map(x=><option key={String(x.id)} value={String(x.id)}>{String(x.name)}</option>)}</select></div>
          <div className="field"><label>TANGGAL</label><input type="date" required value={settlementDate} onChange={e=>setSettlementDate(e.target.value)}/></div>
          <div className="field"><label>JUMLAH SETORAN</label><input type="number" min="1" step="0.01" required value={settlementAmount} onChange={e=>setSettlementAmount(e.target.value)}/></div>
          <div className="field"><label>MASUK KE</label><select value={settlementMethod} onChange={e=>setSettlementMethod(e.target.value)}><option value="cash">Kas</option><option value="bank">Bank</option></select></div>
          <div className="field"><label>CATATAN</label><input value={settlementNotes} onChange={e=>setSettlementNotes(e.target.value)}/></div>
          <button className="primary-btn" disabled={saving||!storeId}>Catat setoran</button>
        </form>
        <div className="table-wrap"><table className="table"><thead><tr><th>TOKO</th><th>SALDO PIUTANG</th></tr></thead><tbody>{ar.map(x=><tr key={String(x.store_location_id)}><td>{String(x.store_name)}</td><td>{money(x.outstanding)}</td></tr>)}</tbody></table></div>
      </section>
      <section className="panel"><div className="panel-head"><div><div className="panel-title">Utang pemasok</div><div className="panel-sub">Bayar sesuai saldo utang pemasok.</div></div></div>
        <form className="user-form" onSubmit={submitSupplierPayment}>
          <div className="field"><label>PEMASOK</label><select required value={supplierId} onChange={e=>setSupplierId(e.target.value)}><option value="">Pilih pemasok</option>{suppliers.map(x=><option key={String(x.id)} value={String(x.id)}>{String(x.name)}</option>)}</select></div>
          <div className="field"><label>TANGGAL</label><input type="date" required value={supplierPaymentDate} onChange={e=>setSupplierPaymentDate(e.target.value)}/></div>
          <div className="field"><label>JUMLAH PEMBAYARAN</label><input type="number" min="1" step="0.01" required value={supplierPaymentAmount} onChange={e=>setSupplierPaymentAmount(e.target.value)}/></div>
          <div className="field"><label>KELUAR DARI</label><select value={supplierPaymentMethod} onChange={e=>setSupplierPaymentMethod(e.target.value)}><option value="bank">Bank</option><option value="cash">Kas</option></select></div>
          <div className="field"><label>CATATAN</label><input value={supplierPaymentNotes} onChange={e=>setSupplierPaymentNotes(e.target.value)}/></div>
          <button className="primary-btn" disabled={saving||!supplierId}>Catat pembayaran</button>
        </form>
        <div className="table-wrap"><table className="table"><thead><tr><th>PEMASOK</th><th>SALDO UTANG</th></tr></thead><tbody>{ap.map(x=><tr key={String(x.supplier_id)}><td>{String(x.supplier_name)}</td><td>{money(x.outstanding)}</td></tr>)}</tbody></table></div>
      </section>
    </div>
    <div className="content-grid">
      <section className="panel"><div className="panel-head"><div><div className="panel-title">Catat biaya usaha</div><div className="panel-sub">Biaya langsung masuk ke jurnal dan laporan laba-rugi.</div></div></div>
        <form className="user-form" onSubmit={submitExpense}>
          <div className="field"><label>TANGGAL</label><input type="date" required value={expenseDate} onChange={e=>setExpenseDate(e.target.value)}/></div>
          <div className="field"><label>KATEGORI</label><input required value={category} onChange={e=>setCategory(e.target.value)}/></div>
          <div className="field"><label>NILAI (RP)</label><input type="number" min="1" step="0.01" required value={amount} onChange={e=>setAmount(e.target.value)}/></div>
          <div className="field"><label>DIBAYAR DARI</label><select value={paymentMethod} onChange={e=>setPaymentMethod(e.target.value)}><option value="cash">Kas</option><option value="bank">Bank</option></select></div>
          <div className="field"><label>KARYAWAN TERKAIT</label><select value={employeeId} onChange={e=>setEmployeeId(e.target.value)}><option value="">Tidak terkait</option>{employees.map(x=><option key={String(x.id)} value={String(x.id)}>{String(x.full_name)}</option>)}</select></div>
          <div className="field"><label>KETERANGAN</label><input value={description} onChange={e=>setDescription(e.target.value)}/></div>
          <button className="primary-btn" disabled={saving}>Simpan biaya</button>
        </form>
      </section>
      <section className="panel"><div className="panel-head"><div><div className="panel-title">Tambah pemasok</div><div className="panel-sub">Master pemasok untuk pencatatan pembelian dan utang.</div></div></div>
        <form className="user-form" onSubmit={createSupplier}>
          <div className="field"><label>NAMA PEMASOK</label><input required value={newSupplier} onChange={e=>setNewSupplier(e.target.value)} placeholder="Nama pemasok"/></div>
          <div className="field"><label>TELEPON</label><input value={supplierPhone} onChange={e=>setSupplierPhone(e.target.value)} placeholder="Nomor telepon"/></div>
          <button className="primary-btn" disabled={saving}>Tambah pemasok</button>
        </form>
        <div className="table-wrap"><table className="table"><thead><tr><th>PEMASOK</th><th>TELEPON</th></tr></thead><tbody>{suppliers.map(x=><tr key={String(x.id)}><td>{String(x.name)}</td><td>{String(x.phone??"-")}</td></tr>)}</tbody></table></div>
      </section>
    </div>
    <section className="panel"><div className="panel-head"><div><div className="panel-title">Biaya dan setoran terbaru</div><div className="panel-sub">Ringkasan transaksi kas/bank terbaru.</div></div></div>
      <div className="table-wrap"><table className="table"><thead><tr><th>TANGGAL</th><th>JENIS</th><th>KETERANGAN</th><th>NILAI</th><th>METODE</th></tr></thead><tbody>
        {expenses.map(x=><tr key={String(x.id)}><td>{String(x.expense_date)}</td><td>Biaya · {String(x.category)}</td><td>{String(x.description??"-")}</td><td>{money(x.amount)}</td><td>{String(x.payment_method)}</td></tr>)}
        {settlements.map(x=><tr key={String(x.id)}><td>{String(x.settlement_date)}</td><td>Setoran toko</td><td>{String(stores.find(s=>s.id===x.store_location_id)?.name??"Toko")}</td><td>{money(x.amount)}</td><td>{String(x.payment_method)}</td></tr>)}
        {supplierPayments.map(x=><tr key={String(x.id)}><td>{String(x.payment_date)}</td><td>Pembayaran pemasok</td><td>{String(x.supplier_name)}</td><td>{money(x.amount)}</td><td>{String(x.payment_method)}</td></tr>)}
      </tbody></table></div>
    </section>
  </div>;
}
