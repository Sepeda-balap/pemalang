"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { createServerSupabaseClient } from "@/lib/supabase/server";

type Result = { ok: boolean; message: string };
const val = (formData: FormData, key: string) => String(formData.get(key) ?? "").trim();

export async function updateMasterRecord(formData: FormData): Promise<Result> {
  await requireRole("admin");
  const kind = val(formData, "kind");
  const id = val(formData, "id");
  if (!id) return { ok: false, message: "ID master data tidak valid." };
  const db = createAdminSupabaseClient();
  let error: { message: string } | null = null;

  switch (kind) {
    case "category": {
      const name = val(formData, "name");
      if (!name) return { ok: false, message: "Nama kategori wajib diisi." };
      const result = await db.from("product_categories").update({ name, description: val(formData, "description") || null }).eq("id", id);
      error = result.error;
      break;
    }
    case "unit": {
      const code = val(formData, "code");
      const name = val(formData, "name");
      if (!code || !name) return { ok: false, message: "Kode dan nama satuan wajib diisi." };
      const result = await db.from("units").update({ code: code.toUpperCase(), name }).eq("id", id);
      error = result.error;
      break;
    }
    case "product": {
      const sku = val(formData, "sku");
      const name = val(formData, "name");
      if (!sku || !name) return { ok: false, message: "SKU dan nama barang wajib diisi." };
      const result = await db.from("products").update({ sku: sku.toUpperCase(), name, description: val(formData, "description") || null }).eq("id", id);
      error = result.error;
      break;
    }
    case "supplier": {
      const supplier_code = val(formData, "code");
      const name = val(formData, "name");
      if (!supplier_code || !name) return { ok: false, message: "Kode dan nama pemasok wajib diisi." };
      const result = await db.from("suppliers").update({ supplier_code: supplier_code.toUpperCase(), name, phone: val(formData, "phone") || null, address: val(formData, "address") || null }).eq("id", id);
      error = result.error;
      break;
    }
    case "vehicle": {
      const vehicle_code = val(formData, "code");
      const name = val(formData, "name");
      if (!vehicle_code || !name) return { ok: false, message: "Kode dan nama kendaraan wajib diisi." };
      const result = await db.from("vehicles").update({ vehicle_code: vehicle_code.toUpperCase(), name, license_plate: val(formData, "license_plate"), notes: val(formData, "notes") }).eq("id", id);
      error = result.error;
      if (!error) {
        const locationResult = await db.from("stock_locations").update({ name }).eq("vehicle_id", id);
        error = locationResult.error;
      }
      break;
    }
    case "driver": {
      const driver_code = val(formData, "code");
      const full_name = val(formData, "name");
      if (!driver_code || !full_name) return { ok: false, message: "Kode dan nama driver wajib diisi." };
      const result = await db.from("drivers").update({ driver_code: driver_code.toUpperCase(), full_name, phone: val(formData, "phone") || null }).eq("id", id);
      error = result.error;
      break;
    }
    case "salesperson": {
      const salesperson_code = val(formData, "code");
      const full_name = val(formData, "name");
      if (!salesperson_code || !full_name) return { ok: false, message: "Kode dan nama sales wajib diisi." };
      const result = await db.from("salespeople").update({ salesperson_code: salesperson_code.toUpperCase(), full_name, phone: val(formData, "phone") || null }).eq("id", id);
      error = result.error;
      if (!error) {
        const locationResult = await db.from("stock_locations").update({ name: full_name }).eq("salesperson_id", id);
        error = locationResult.error;
      }
      break;
    }
    default:
      return { ok: false, message: "Jenis master data tidak didukung." };
  }

  if (error) return { ok: false, message: "Master data gagal diperbarui: " + error.message };
  const userDb = await createServerSupabaseClient();
  const { error: auditError } = await userDb.rpc("rpc_admin_log_admin_event" as never, {
    p_action: "master_data.updated", p_entity_type: kind, p_entity_id: id,
    p_summary: { reason: "Master data diperbarui melalui halaman Admin" },
  } as never);
  revalidatePath("/admin");
  revalidatePath("/gudang");
  return { ok: true, message: auditError ? "Master data tersimpan, tetapi audit log gagal: " + auditError.message : "Master data berhasil diperbarui dan tercatat di audit log." };
}
