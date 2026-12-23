"use client";

import { FormEvent,useCallback,useEffect,useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

type Employee={id:string;employee_code:string|null;full_name:string;job_role:string;phone:string|null};
type Payroll={id:string;employee_id:string;payroll_month:string;base_salary:number;allowances:number;incentives:number;deductions:number;advances:number;net_pay:number;notes:string|null;status:string;payment_method:string|null;paid_at:string|null};
const today=()=>new Date().toLocaleDateString("en-CA");
const money=(v:unknown)=>new Intl.NumberFormat("id-ID",{style:"currency",currency:"IDR",maximumFractionDigits:0}).format(Number(v??0));

export default function PayrollWorkspace(){
 const router=useRouter();
 const [employees,setEmployees]=useState<Employee[]>([]);
 const [payrolls,setPayrolls]=useState<Payroll[]>([]);
 const [employeeAdvances,setEmployeeAdvances]=useState<Record<string,unknown>[]>([]);
 const [activity,setActivity]=useState<Record<string,unknown>[]>([]);
 const [loading,setLoading]=useState(true);
 const [saving,setSaving]=useState(false);
 const [error,setError]=useState("");
 const [notice,setNotice]=useState("");
 const [employeeName,setEmployeeName]=useState("");
 const [employeeCode,setEmployeeCode]=useState("");
 const [jobRole,setJobRole]=useState("warehouse");
 const [phone,setPhone]=useState("");
 const [employeeId,setEmployeeId]=useState("");
 const [payrollMonth,setPayrollMonth]=useState(today().slice(0,7)+"-01");
 const [baseSalary,setBaseSalary]=useState("0");
 const [allowances,setAllowances]=useState("0");
 const [incentives,setIncentives]=useState("0");
 const [deductions,setDeductions]=useState("0");
 const [advances,setAdvances]=useState("0");
 const [notes,setNotes]=useState("");
 const [advanceEmployeeId,setAdvanceEmployeeId]=useState("");
 const [advanceDate,setAdvanceDate]=useState(today());
 const [advanceAmount,setAdvanceAmount]=useState("");
 const [advanceMethod,setAdvanceMethod]=useState("cash");
 const [advanceNotes,setAdvanceNotes]=useState("");

 const load=useCallback(async()=>{
  setLoading(true);setError("");
  const db=createClient();
  const {data:{user}}=await db.auth.getUser();
  if(!user){router.replace("/login");return;}
  const {data:profile}=await db.from("profiles").select("role,is_active").eq("user_id",user.id).single();
  if(!profile?.is_active){await db.auth.signOut();router.replace("/login");return;}
  if(profile.role!=="admin"){router.replace("/gudang");return;}
  const [e,p,a,act]=await Promise.all([
   db.from("employees").select("id,employee_code,full_name,job_role,phone").eq("is_active",true).order("full_name"),
   db.from("admin_payroll_records").select("id,employee_id,payroll_month,base_salary,allowances,incentives,deductions,advances,net_pay,notes,status,payment_method,paid_at").order("payroll_month",{ascending:false}).limit(100),
   db.from("admin_employee_advances").select("id,employee_id,employee_name,advance_date,amount,payment_method,notes").order("advance_date",{ascending:false}).limit(50),
   db.from("admin_employee_activity").select("employee_id,employee_code,employee_name,account_name,account_active,movement_count,last_activity").order("employee_name")
  ]);
  if(e.error)setError(e.error.message);if(p.error)setError(p.error.message);
  setEmployees((e.data??[]) as Employee[]);setPayrolls((p.data??[]) as Payroll[]);
  setLoading(false);
 },[router]);
 useEffect(()=>{void load();},[load]);

 async function addEmployee(e:FormEvent){
  e.preventDefault();setSaving(true);setError("");setNotice("");
  try{
   const db=createClient();
   const {error:e1}=await db.from("employees").insert({employee_code:employeeCode.trim()||null,full_name:employeeName.trim(),job_role:jobRole,phone:phone.trim()||null});
   if(e1)throw e1;
   setEmployeeName("");setEmployeeCode("");setPhone("");setNotice("Karyawan berhasil ditambahkan.");await load();
  }catch(x){setError(x instanceof Error?x.message:"Gagal menambahkan karyawan.");}finally{setSaving(false);}
 }
 async function createPayroll(e:FormEvent){
  e.preventDefault();setSaving(true);setError("");setNotice("");
  try{
   const db=createClient();
   const {data,error:e1}=await db.rpc("admin_create_payroll",{
    p_employee_id:employeeId,p_payroll_month:payrollMonth,p_base_salary:Number(baseSalary),
    p_allowances:Number(allowances),p_incentives:Number(incentives),p_deductions:Number(deductions),
    p_advances:Number(advances),p_notes:notes||null
   });
   if(e1)throw e1;
   setNotice("Draft payroll dibuat. Periksa komponen sebelum mem-posting.");
   setBaseSalary("0");setAllowances("0");setIncentives("0");setDeductions("0");setAdvances("0");setNotes("");
   await load();
  }catch(x){setError(x instanceof Error?x.message:"Gagal membuat payroll.");}finally{setSaving(false);}
 }
 async function recordAdvance(e:FormEvent){
  e.preventDefault();setSaving(true);setError("");setNotice("");
  try{const db=createClient();const {error:e1}=await db.rpc("admin_record_employee_advance",{p_employee_id:advanceEmployeeId,p_advance_date:advanceDate,p_amount:Number(advanceAmount),p_payment_method:advanceMethod,p_notes:advanceNotes||null});if(e1)throw e1;setAdvanceAmount("");setAdvanceNotes("");setNotice("Uang muka karyawan dicatat sebagai piutang karyawan dan mengurangi kas/bank.");await load();}
  catch(x){setError(x instanceof Error?x.message:"Gagal mencatat uang muka.");}finally{setSaving(false);}
 }
 async function postPayroll(id:string){
  setSaving(true);setError("");setNotice("");
  try{const db=createClient();const {error:e1}=await db.rpc("admin_post_payroll",{p_payroll_id:id});if(e1)throw e1;setNotice("Payroll diposting ke jurnal beban gaji dan utang gaji.");await load();}
  catch(x){setError(x instanceof Error?x.message:"Gagal mem-posting payroll.");}finally{setSaving(false);}
 }
 async function payPayroll(id:string,method:"cash"|"bank"){
  setSaving(true);setError("");setNotice("");
  try{const db=createClient();const {error:e1}=await db.rpc("admin_pay_payroll",{p_payroll_id:id,p_payment_method:method});if(e1)throw e1;setNotice("Pembayaran payroll berhasil dicatat.");await load();}
  catch(x){setError(x instanceof Error?x.message:"Gagal membayar payroll.");}finally{setSaving(false);}
 }
 const employeeNameById=(id:string)=>employees.find(e=>e.id===id)?.full_name??"Karyawan tidak ditemukan";

 return <div className="main">
  <header className="topbar"><div><div className="eyebrow">ADMIN CONTROL CENTER · SDM</div><h1 className="page-title">Karyawan & Penggajian</h1></div><button className="secondary-btn" onClick={()=>void load()}>↻ Muat ulang</button></header>
  <section className="welcome"><div><div className="eyebrow" style={{color:"#b8d0c1"}}>PEOPLE & PAYROLL</div><h2>Data karyawan dan payroll bulanan</h2><p>Komponen gaji dapat dimasukkan manual dan diposting setelah diperiksa.</p></div><div className="date-pill">● Admin only</div></section>
  {error&&<div className="notice" role="alert">{error}</div>}{notice&&<div className="notice" role="status">{notice}</div>}
  <div className="content-grid">
   <section className="panel"><div className="panel-head"><div><div className="panel-title">Tambah karyawan</div><div className="panel-sub">Master karyawan untuk aktivitas gudang, penjualan, dan payroll.</div></div></div>
    <form className="user-form" onSubmit={addEmployee}>
     <div className="field"><label>NAMA LENGKAP</label><input required value={employeeName} onChange={e=>setEmployeeName(e.target.value)}/></div>
     <div className="field"><label>KODE KARYAWAN</label><input value={employeeCode} onChange={e=>setEmployeeCode(e.target.value)} placeholder="EMP-001"/></div>
     <div className="field"><label>JABATAN</label><select value={jobRole} onChange={e=>setJobRole(e.target.value)}><option value="warehouse">Gudang</option><option value="sales">Sales</option><option value="driver">Driver</option><option value="admin">Administrasi</option><option value="other">Lainnya</option></select></div>
     <div className="field"><label>TELEPON</label><input value={phone} onChange={e=>setPhone(e.target.value)}/></div>
     <button className="primary-btn" disabled={saving}>Tambah karyawan</button>
    </form>
    <div className="table-wrap"><table className="table"><thead><tr><th>KODE</th><th>NAMA</th><th>JABATAN</th></tr></thead><tbody>{employees.map(e=><tr key={e.id}><td>{e.employee_code??"-"}</td><td>{e.full_name}</td><td>{e.job_role}</td></tr>)}</tbody></table></div>
   </section>
   <section className="panel"><div className="panel-head"><div><div className="panel-title">Buat payroll bulanan</div><div className="panel-sub">Nilai bersih dihitung dari komponen yang dimasukkan.</div></div></div>
    <form className="user-form" onSubmit={createPayroll}>
     <div className="field"><label>KARYAWAN</label><select required value={employeeId} onChange={e=>setEmployeeId(e.target.value)}><option value="">Pilih karyawan</option>{employees.map(e=><option key={e.id} value={e.id}>{e.full_name}</option>)}</select></div>
     <div className="field"><label>BULAN PAYROLL</label><input type="date" required value={payrollMonth} onChange={e=>setPayrollMonth(e.target.value)}/></div>
     <div className="field"><label>GAJI POKOK</label><input type="number" min="0" step="0.01" required value={baseSalary} onChange={e=>setBaseSalary(e.target.value)}/></div>
     <div className="field"><label>TUNJANGAN</label><input type="number" min="0" step="0.01" value={allowances} onChange={e=>setAllowances(e.target.value)}/></div>
     <div className="field"><label>INSENTIF</label><input type="number" min="0" step="0.01" value={incentives} onChange={e=>setIncentives(e.target.value)}/></div>
     <div className="field"><label>POTONGAN</label><input type="number" min="0" step="0.01" value={deductions} onChange={e=>setDeductions(e.target.value)}/></div>
     <div className="field"><label>KASBON / UANG MUKA</label><input type="number" min="0" step="0.01" value={advances} onChange={e=>setAdvances(e.target.value)}/></div>
     <div className="field"><label>CATATAN</label><input value={notes} onChange={e=>setNotes(e.target.value)}/></div>
     <button className="primary-btn" disabled={saving||!employeeId}>Buat draft payroll</button>
    </form>
   </section>
  </div>
    <section className="panel"><div className="panel-head"><div><div className="panel-title">Uang muka / kasbon karyawan</div><div className="panel-sub">Dicatat sebagai piutang karyawan dan dapat dikurangkan pada payroll.</div></div></div>
   <form className="user-form" onSubmit={recordAdvance}>
    <div className="field"><label>KARYAWAN</label><select required value={advanceEmployeeId} onChange={e=>setAdvanceEmployeeId(e.target.value)}><option value="">Pilih karyawan</option>{employees.map(e=><option key={e.id} value={e.id}>{e.full_name}</option>)}</select></div>
    <div className="field"><label>TANGGAL</label><input type="date" required value={advanceDate} onChange={e=>setAdvanceDate(e.target.value)}/></div>
    <div className="field"><label>NILAI KASBON</label><input type="number" min="1" step="0.01" required value={advanceAmount} onChange={e=>setAdvanceAmount(e.target.value)}/></div>
    <div className="field"><label>DIBAYAR DARI</label><select value={advanceMethod} onChange={e=>setAdvanceMethod(e.target.value)}><option value="cash">Kas</option><option value="bank">Bank</option></select></div>
    <div className="field"><label>CATATAN</label><input value={advanceNotes} onChange={e=>setAdvanceNotes(e.target.value)}/></div>
    <button className="primary-btn" disabled={saving||!advanceEmployeeId}>Catat kasbon</button>
   </form>
   <div className="table-wrap"><table className="table"><thead><tr><th>TANGGAL</th><th>KARYAWAN</th><th>NILAI</th><th>METODE</th><th>CATATAN</th></tr></thead><tbody>{employeeAdvances.map(x=><tr key={String(x.id)}><td>{String(x.advance_date)}</td><td>{String(x.employee_name)}</td><td>{money(x.amount)}</td><td>{String(x.payment_method)}</td><td>{String(x.notes??"-")}</td></tr>)}</tbody></table></div>
  </section>
  <section className="panel"><div className="panel-head"><div><div className="panel-title">Aktivitas petugas gudang</div><div className="panel-sub">Aktivitas stok ditautkan ke data karyawan melalui akun login masing-masing.</div></div></div>
   <div className="table-wrap"><table className="table"><thead><tr><th>KARYAWAN</th><th>AKUN LOGIN</th><th>STATUS AKUN</th><th>AKTIVITAS STOK</th><th>TERAKHIR AKTIF</th></tr></thead><tbody>{activity.map(x=><tr key={String(x.employee_id)}><td>{String(x.employee_name)}</td><td>{String(x.account_name??"Belum ada akun")}</td><td>{x.account_name?x.account_active?"Aktif":"Nonaktif":"-"}</td><td>{Number(x.movement_count??0).toLocaleString("id-ID")}</td><td>{x.last_activity?new Date(String(x.last_activity)).toLocaleString("id-ID"):"-"}</td></tr>)}</tbody></table></div>
  </section>
  <section className="panel"><div className="panel-head"><div><div className="panel-title">Riwayat payroll</div><div className="panel-sub">Posting akan mengakui beban dan utang gaji. Pembayaran mengurangi kas/bank.</div></div></div>
   <div className="table-wrap"><table className="table"><thead><tr><th>BULAN</th><th>KARYAWAN</th><th>GAJI POKOK</th><th>INSENTIF</th><th>POTONGAN</th><th>BERSIH</th><th>STATUS</th><th>AKSI</th></tr></thead><tbody>
    {loading?<tr><td colSpan={8}>Memuat...</td></tr>:payrolls.map(p=><tr key={p.id}>
     <td>{p.payroll_month.slice(0,7)}</td><td>{employeeNameById(p.employee_id)}</td><td>{money(p.base_salary)}</td><td>{money(p.incentives)}</td><td>{money(Number(p.deductions)+Number(p.advances))}</td><td>{money(p.net_pay)}</td><td><span className="status">{p.status==="draft"?"Draft":p.status==="posted"?"Siap dibayar":"Dibayar"}</span></td>
     <td>{p.status==="draft"?<button className="secondary-btn" disabled={saving} onClick={()=>void postPayroll(p.id)}>Posting</button>:p.status==="posted"?<div className="action-row"><button className="secondary-btn" disabled={saving} onClick={()=>void payPayroll(p.id,"cash")}>Bayar kas</button><button className="secondary-btn" disabled={saving} onClick={()=>void payPayroll(p.id,"bank")}>Bayar bank</button></div>:p.payment_method??"-"}</td>
    </tr>)}</tbody></table></div>
  </section>
 </div>;
}
