"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";

type ActionResult = { ok: boolean; message: string };

function value(formData: FormData, key: string) {
  return String(formData.get(key) ?? "").trim();
}

function validEmail(email: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

export async function createWarehouseAccount(formData: FormData): Promise<ActionResult> {
  await requireRole("admin");
  const email = value(formData, "email").toLowerCase();
  const displayName = value(formData, "display_name");
  const password = String(formData.get("password") ?? "");
  if (!validEmail(email)) return { ok: false, message: "Alamat email tidak valid." };
  if (!displayName) return { ok: false, message: "Nama pengguna wajib diisi." };
  if (password.length < 12) return { ok: false, message: "Kata sandi awal minimal 12 karakter." };

  const admin = createAdminSupabaseClient();
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { display_name: displayName },
  });
  if (error || !data.user) return { ok: false, message: error?.message ?? "Akun Auth gagal dibuat." };

  const { error: profileError } = await admin.from("profiles").insert({
    id: data.user.id,
    display_name: displayName,
    role: "warehouse",
    is_active: true,
  });
  if (profileError) {
    await admin.auth.admin.deleteUser(data.user.id);
    return { ok: false, message: "Profil Gudang gagal dibuat: " + profileError.message };
  }

  revalidatePath("/admin");
  return { ok: true, message: "Akun Gudang berhasil dibuat dan dapat digunakan untuk login." };
}

export async function updateWarehouseAccount(formData: FormData): Promise<ActionResult> {
  await requireRole("admin");
  const userId = value(formData, "user_id");
  const email = value(formData, "email").toLowerCase();
  const displayName = value(formData, "display_name");
  const password = String(formData.get("password") ?? "");
  if (!userId) return { ok: false, message: "ID akun tidak valid." };
  if (!validEmail(email)) return { ok: false, message: "Alamat email tidak valid." };
  if (!displayName) return { ok: false, message: "Nama pengguna wajib diisi." };
  if (password && password.length < 12) return { ok: false, message: "Kata sandi baru minimal 12 karakter." };

  const admin = createAdminSupabaseClient();
  const { data: profile, error: lookupError } = await admin.from("profiles")
    .select("id,role")
    .eq("id", userId)
    .maybeSingle();
  if (lookupError || !profile || profile.role !== "warehouse") {
    return { ok: false, message: "Akun Gudang tidak ditemukan atau tidak dapat diubah." };
  }

  const authUpdate: { email: string; email_confirm: boolean; password?: string } = {
    email,
    email_confirm: true,
  };
  if (password) authUpdate.password = password;
  const { error: authError } = await admin.auth.admin.updateUserById(userId, authUpdate);
  if (authError) return { ok: false, message: "Perubahan kredensial gagal: " + authError.message };

  const { error: profileError } = await admin.from("profiles")
    .update({ display_name: displayName })
    .eq("id", userId)
    .eq("role", "warehouse");
  if (profileError) return { ok: false, message: "Kredensial berubah, tetapi nama profil gagal diperbarui: " + profileError.message };

  revalidatePath("/admin");
  return { ok: true, message: "Akun Gudang berhasil diperbarui." };
}

export async function setWarehouseAccountActive(formData: FormData): Promise<ActionResult> {
  await requireRole("admin");
  const userId = value(formData, "user_id");
  const active = value(formData, "is_active") === "true";
  if (!userId) return { ok: false, message: "ID akun tidak valid." };

  const admin = createAdminSupabaseClient();
  const { data: profile, error: lookupError } = await admin.from("profiles")
    .select("id,role")
    .eq("id", userId)
    .maybeSingle();
  if (lookupError || !profile || profile.role !== "warehouse") {
    return { ok: false, message: "Hanya akun Gudang yang dapat diubah statusnya." };
  }

  const { error } = await admin.from("profiles")
    .update({ is_active: active })
    .eq("id", userId)
    .eq("role", "warehouse");
  if (error) return { ok: false, message: "Status akun gagal diperbarui: " + error.message };

  revalidatePath("/admin");
  return { ok: true, message: active ? "Akun Gudang diaktifkan." : "Akun Gudang dinonaktifkan." };
}
