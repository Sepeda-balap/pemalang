"use client";

import { useMemo, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { BadgePlus, LoaderCircle, Users, Truck, Boxes, Ruler, Tags } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

type Category = { id: string; name: string };
type Unit = { id: string; code: string; name: string };
type Product = { id: string; sku: string; name: string; base_unit_id: string };
type ConversionDraft = { unit_id: string; factor: string };
type Vehicle = { id: string; vehicle_code: string; name: string; license_plate: string };
type Driver = { id: string; driver_code: string | null; full_name: string };
type MasterData = {
  categories: Category[];
  conversions: { id: string; product_id: string; unit_id: string; factor_to_base: number }[];
  conversionVersions: { id: string; product_id: string; unit_id: string; factor_to_base: number; effective_from: string; created_at: string; created_by: string | null; created_by_name: string }[];
  units: Unit[];
  products: Product[];
  suppliers: { id: string; supplier_code: string | null; name: string }[];
  vehicles: Vehicle[];
  drivers: Driver[];
  salespeople: { id: string; salesperson_code: string | null; full_name: string }[];
};

export function AdminMasterData(data: MasterData) {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);
  const [busy, setBusy] = useState("");
  const [newConversions, setNewConversions] = useState<ConversionDraft[]>([{ unit_id: "", factor: "" }]);\n  const [newBaseUnitId, setNewBaseUnitId] = useState("");
  const [message, setMessage] = useState<{ kind: "success" | "error"; text: string } | null>(null);

  async function submit(
    event: FormEvent<HTMLFormElement>,
    rpc: string,
    payload: (values: FormData) => Record<string, unknown>,
    successText: string,
  ) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = new FormData(form);
    setBusy(rpc);
    setMessage(null);
    try {
      const { error } = await supabase.rpc(rpc as never, payload(values) as never);
      if (error) throw error;
      form.reset();
      setMessage({ kind: "success", text: successText });
      router.refresh();
    } catch (error) {
      setMessage({ kind: "error", text: error instanceof Error ? error.message : "Data gagal disimpan." });
    } finally {
      setBusy("");
    }
  }

  function textValue(values: FormData, key: string) {
    return String(values.get(key) ?? "").trim();
  }

  function optionalValue(values: FormData, key: string) {
    return textValue(values, key) || null;
  }

  async function submitProduct(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = new FormData(form);
    setBusy("rpc_admin_create_product_with_conversions");
    setMessage(null);
    try {
      const conversionRows = newConversions.filter((row) => row.unit_id || row.factor);
      if (conversionRows.some((row) => !row.unit_id || !row.factor || Number(row.factor) <= 0)) {
        throw new Error("Lengkapi satuan dan faktor positif pada setiap konversi.");
      }
      const effectiveFrom = textValue(values, "conversion_effective_from");
      if (conversionRows.length > 0 && !effectiveFrom) {
        throw new Error("Tanggal berlaku konversi wajib diisi.");
      }
      const { error } = await supabase.rpc("rpc_admin_create_product_with_conversions" as never, {
        p_sku: textValue(values, "sku"),
        p_name: textValue(values, "name"),
        p_category_id: optionalValue(values, "category_id"),
        p_base_unit_id: optionalValue(values, "base_unit_id"),
        p_new_unit_code: optionalValue(values, "new_unit_code"),
        p_new_unit_name: optionalValue(values, "new_unit_name"),
        p_description: optionalValue(values, "description"),
        p_conversions: conversionRows.map((row) => ({ unit_id: row.unit_id, factor_to_base: Number(row.factor) })),
        p_effective_from: conversionRows.length > 0 ? effectiveFrom : null,
      } as never);
      if (error) throw error;
      form.reset();
      setNewConversions([{ unit_id: "", factor: "" }]);\n      setNewBaseUnitId("");
      setMessage({ kind: "success", text: "Barang, satuan, dan konversi berhasil disimpan." });
      router.refresh();
    } catch (error) {
      setMessage({ kind: "error", text: error instanceof Error ? error.message : "Barang gagal disimpan." });
    } finally {
      setBusy("");
    }
  }

  function submitButton(rpc: string, label: string) {
    return <button className="btn-primary operation-submit" disabled={busy !== ""}>{busy === rpc ? <LoaderCircle className="spin" size={16}/> : <BadgePlus size={16}/>} {label}</button>;
  }

  return (
    <section className="master-data-section" id="master-data">
      <div className="section-heading">
        <div><h2 className="brand section-title">Master data</h2><p className="stock-caption">Siapkan barang, satuan, pemasok, armada, driver, dan sales sebelum transaksi.</p></div>
        <span className="section-meta">{data.products.length} produk · {data.vehicles.length} kendaraan · {data.salespeople.length} sales</span>
      </div>
      {message && <div className={message.kind === "success" ? "operation-message success" : "operation-message error"} role="status">{message.text}</div>}
      <div className="master-data-grid">
        <section className="surface master-data-card">
          <div className="operation-heading"><div className="module-icon"><Tags size={19}/></div><div><h3>Kategori barang</h3><p>{data.categories.length} kategori tersedia</p></div></div>
          <form onSubmit={(event) => submit(event, "rpc_admin_create_category", (v) => ({ p_name: textValue(v, "name"), p_description: optionalValue(v, "description") }), "Kategori berhasil ditambahkan.")}>
            <label className="field-label">Nama kategori<input className="input" name="name" required placeholder="Minuman" /></label>
            <label className="field-label">Keterangan (opsional)<input className="input" name="description" placeholder="Kategori produk" /></label>
            {submitButton("rpc_admin_create_category", "Tambah kategori")}
          </form>
        </section>

        <section className="surface master-data-card">
          <div className="operation-heading"><div className="module-icon"><Ruler size={19}/></div><div><h3>Satuan barang</h3><p>{data.units.length} satuan tersedia</p></div></div>
          <form onSubmit={(event) => submit(event, "rpc_admin_create_unit", (v) => ({ p_code: textValue(v, "code"), p_name: textValue(v, "name") }), "Satuan berhasil ditambahkan.")}>
            <div className="master-form-row">
              <label className="field-label">Kode<input className="input" name="code" required placeholder="PCS" /></label>
              <label className="field-label">Nama<input className="input" name="name" required placeholder="Pcs" /></label>
            </div>
            {submitButton("rpc_admin_create_unit", "Tambah satuan")}
          </form>
        </section>

        <section className="surface master-data-card master-data-wide">
          <div className="operation-heading"><div className="module-icon"><Boxes size={19}/></div><div><h3>Produk</h3><p>Nama barang, kategori, dan satuan ditentukan di sini. Satuan kemasan tambahan dapat diatur melalui konversi.</p></div></div>
          <form onSubmit={submitProduct}>
            <div className="master-form-row master-product-fields">
              <label className="field-label">SKU / kode barang<input className="input" name="sku" required placeholder="TEH-001" /></label>
              <label className="field-label">Nama barang<input className="input" name="name" required placeholder="Teh botol" /></label>
              <label className="field-label">Kategori<select className="input" name="category_id" defaultValue=""><option value="">Tanpa kategori</option>{data.categories.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
              <label className="field-label">Satuan dasar<select className="input" name="base_unit_id" value={newBaseUnitId} onChange={(event) => setNewBaseUnitId(event.target.value)}><option value="">Pilih satuan yang tersedia</option>{data.units.map((item) => <option key={item.id} value={item.id}>{item.code} · {item.name}</option>)}</select></label>
              <label className="field-label">Kode satuan baru (opsional)<input className="input" name="new_unit_code" placeholder="DUS" /></label>
              <label className="field-label">Nama satuan baru (opsional)<input className="input" name="new_unit_name" placeholder="Dus" /></label>
            </div>
            <div className="master-inline-conversions">
              <div className="operation-heading"><div><h4>Satuan kemasan</h4><p>Tambahkan beberapa konversi sekaligus.</p></div></div>
              {newConversions.map((conversion, index) => (
                <div className="master-form-row" key={index}>
                  <label className="field-label">Satuan kemasan
                    <select className="input" value={conversion.unit_id} onChange={(event) => setNewConversions((rows) => rows.map((row, i) => i === index ? { ...row, unit_id: event.target.value } : row))}>
                      <option value="">Pilih satuan</option>
                      {data.units.map((unit) => <option key={unit.id} value={unit.id}>{unit.code} · {unit.name}</option>)}
                    </select>
                  </label>
                  <label className="field-label">Isi dalam satuan dasar
                    <input className="input" type="number" min="0.000001" step="0.000001" value={conversion.factor} onChange={(event) => setNewConversions((rows) => rows.map((row, i) => i === index ? { ...row, factor: event.target.value } : row))} placeholder="20" />
                  </label>
                  {newConversions.length > 1 && <button type="button" className="btn-remove" onClick={() => setNewConversions((rows) => rows.filter((_, i) => i !== index))}>Hapus</button>}
                </div>
              ))}
              <button type="button" className="btn-quiet" onClick={() => setNewConversions((rows) => [...rows, { unit_id: "", factor: "" }])}>+ Tambah satuan kemasan</button>
              <label className="field-label">Tanggal mulai berlaku konversi<input className="input" name="conversion_effective_from" type="date" /></label>
            </div>
            <label className="field-label">Keterangan (opsional)<input className="input" name="description" /></label>
            {submitButton("rpc_admin_create_product_with_conversions", "Tambah produk")}
          </form>
        </section>

        <section className="surface master-data-card master-data-wide">
          <div className="operation-heading"><div className="module-icon"><Ruler size={19}/></div><div><h3>Konversi kemasan barang</h3><p>Tetapkan faktor dan tanggal mulai berlaku. Versi lama tetap tersimpan.</p></div></div>
          <form onSubmit={(event) => submit(event, "rpc_admin_set_product_unit_conversion_effective", (v) => ({ p_product_id: textValue(v, "product_id"), p_unit_id: textValue(v, "unit_id"), p_factor_to_base: Number(textValue(v, "factor")), p_effective_from: textValue(v, "effective_from") }), "Versi konversi berhasil disimpan.")}>
            <div className="master-form-row">
              <label className="field-label">Produk<select className="input" name="product_id" required defaultValue=""><option value="">Pilih produk</option>{data.products.map((item) => <option key={item.id} value={item.id}>{item.sku} · {item.name}</option>)}</select></label>
              <label className="field-label">Satuan kemasan<select className="input" name="unit_id" required defaultValue=""><option value="">Pilih satuan selain satuan dasar</option>{data.units.map((item) => <option key={item.id} value={item.id}>{item.code} · {item.name}</option>)}</select></label>
              <label className="field-label">Faktor ke satuan dasar<input className="input" name="factor" type="number" min="0.000001" step="0.000001" required placeholder="24" /></label>
              <label className="field-label">Berlaku mulai<input className="input" name="effective_from" type="date" required /></label>
            </div>
            {submitButton("rpc_admin_set_product_unit_conversion_effective", "Simpan versi konversi")}
          </form>
          <div className="master-list">
            {data.conversions.length === 0 ? <p className="empty-state">Belum ada konversi satuan produk.</p> : data.conversions.map((item) => {
              const product = data.products.find((entry) => entry.id === item.product_id);
              const unit = data.units.find((entry) => entry.id === item.unit_id);
              return <div className="master-list-row" key={item.id}><span><strong>{product?.sku ?? "Produk"} · {product?.name ?? "Tidak ditemukan"}</strong><small>{unit?.code ?? "Satuan"} → satuan dasar</small></span><strong>{Number(item.factor_to_base).toLocaleString("id-ID")}</strong></div>;
            })}
          </div>
          {data.conversionVersions.length > 0 && (
            <div className="master-list">
              <h4>Riwayat perubahan</h4>
              {data.conversionVersions.map((item) => {
                const product = data.products.find((entry) => entry.id === item.product_id);
                const unit = data.units.find((entry) => entry.id === item.unit_id);
                return (
                  <div className="master-list-row" key={item.id}>
                    <span>
                      <strong>{product?.sku ?? "Produk"} · {product?.name ?? "Tidak ditemukan"} — {unit?.code ?? "Satuan"}</strong>
                      <small>Berlaku {new Date(item.effective_from + "T00:00:00").toLocaleDateString("id-ID")} · {item.created_by_name} · dicatat {new Date(item.created_at).toLocaleString("id-ID")}</small>
                    </span>
                    <strong>{Number(item.factor_to_base).toLocaleString("id-ID")}</strong>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <section className="surface master-data-card">
          <div className="operation-heading"><div className="module-icon"><Truck size={19}/></div><div><h3>Kendaraan</h3><p>{data.vehicles.length} kendaraan terdaftar</p></div></div>
          <form onSubmit={(event) => submit(event, "rpc_admin_create_vehicle", (v) => ({ p_vehicle_code: textValue(v, "code"), p_name: textValue(v, "name"), p_license_plate: textValue(v, "plate"), p_notes: optionalValue(v, "notes") }), "Kendaraan dan lokasi stok kendaraan berhasil dibuat.")}>
            <label className="field-label">Kode kendaraan<input className="input" name="code" required placeholder="MOBIL-01" /></label>
            <label className="field-label">Nama kendaraan<input className="input" name="name" required placeholder="Mobil 1" /></label>
            <label className="field-label">Nomor polisi<input className="input" name="plate" required placeholder="G 1234 AB" /></label>
            <label className="field-label">Catatan (opsional)<input className="input" name="notes" /></label>
            {submitButton("rpc_admin_create_vehicle", "Tambah kendaraan")}
          </form>
        </section>

        <section className="surface master-data-card">
          <div className="operation-heading"><div className="module-icon"><Users size={19}/></div><div><h3>Driver</h3><p>{data.drivers.length} driver terdaftar</p></div></div>
          <form onSubmit={(event) => submit(event, "rpc_admin_create_driver", (v) => ({ p_driver_code: optionalValue(v, "code"), p_full_name: textValue(v, "name"), p_phone: optionalValue(v, "phone") }), "Driver berhasil ditambahkan.")}>
            <label className="field-label">Kode driver (opsional)<input className="input" name="code" placeholder="DRV-01" /></label>
            <label className="field-label">Nama lengkap<input className="input" name="name" required placeholder="Nama driver" /></label>
            <label className="field-label">Nomor telepon (opsional)<input className="input" name="phone" /></label>
            {submitButton("rpc_admin_create_driver", "Tambah driver")}
          </form>
        </section>

        <section className="surface master-data-card">
          <div className="operation-heading"><div className="module-icon"><Users size={19}/></div><div><h3>Sales</h3><p>{data.salespeople.length} sales terdaftar</p></div></div>
          <form onSubmit={(event) => submit(event, "rpc_admin_create_salesperson", (v) => ({ p_salesperson_code: optionalValue(v, "code"), p_full_name: textValue(v, "name"), p_phone: optionalValue(v, "phone") }), "Sales dan lokasi stok sales berhasil dibuat.")}>
            <label className="field-label">Kode sales (opsional)<input className="input" name="code" placeholder="SLS-01" /></label>
            <label className="field-label">Nama lengkap<input className="input" name="name" required placeholder="Nama sales" /></label>
            <label className="field-label">Nomor telepon (opsional)<input className="input" name="phone" /></label>
            {submitButton("rpc_admin_create_salesperson", "Tambah sales")}
          </form>
        </section>

        <section className="surface master-data-card">
          <div className="operation-heading"><div className="module-icon"><BadgePlus size={19}/></div><div><h3>Pemasok</h3><p>{data.suppliers.length} pemasok terdaftar</p></div></div>
          <form onSubmit={(event) => submit(event, "rpc_admin_create_supplier", (v) => ({ p_supplier_code: optionalValue(v, "code"), p_name: textValue(v, "name"), p_phone: optionalValue(v, "phone"), p_address: optionalValue(v, "address") }), "Pemasok berhasil ditambahkan.")}>
            <label className="field-label">Kode pemasok (opsional)<input className="input" name="code" /></label>
            <label className="field-label">Nama pemasok<input className="input" name="name" required /></label>
            <label className="field-label">Telepon (opsional)<input className="input" name="phone" /></label>
            <label className="field-label">Alamat (opsional)<input className="input" name="address" /></label>
            {submitButton("rpc_admin_create_supplier", "Tambah pemasok")}
          </form>
        </section>

        <section className="surface master-data-card master-data-wide">
          <div className="operation-heading"><div className="module-icon"><Users size={19}/></div><div><h3>Penugasan driver kendaraan</h3><p>Setiap penjualan dari kendaraan menyimpan snapshot driver aktif saat transaksi.</p></div></div>
          <form onSubmit={(event) => submit(event, "rpc_admin_assign_vehicle_driver", (v) => ({ p_vehicle_id: textValue(v, "vehicle_id"), p_driver_id: textValue(v, "driver_id"), p_reason: optionalValue(v, "reason") }), "Penugasan driver kendaraan berhasil diperbarui.")}>
            <div className="master-form-row">
              <label className="field-label">Kendaraan<select className="input" name="vehicle_id" required defaultValue=""><option value="">Pilih kendaraan</option>{data.vehicles.map((item) => <option key={item.id} value={item.id}>{item.vehicle_code} · {item.name} ({item.license_plate})</option>)}</select></label>
              <label className="field-label">Driver<select className="input" name="driver_id" required defaultValue=""><option value="">Pilih driver</option>{data.drivers.map((item) => <option key={item.id} value={item.id}>{item.driver_code ? item.driver_code + " · " : ""}{item.full_name}</option>)}</select></label>
            </div>
            <label className="field-label">Alasan penugasan (opsional)<input className="input" name="reason" placeholder="Pergantian driver" /></label>
            {submitButton("rpc_admin_assign_vehicle_driver", "Simpan penugasan driver")}
          </form>
        </section>
      </div>
    </section>
  );
}
