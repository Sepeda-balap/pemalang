import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { createServerSupabaseClient } from "@/lib/supabase/server";

export const runtime = "nodejs";

function serviceClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const secret = process.env.SUPABASE_SECRET_KEY;
  if (!url || !secret) throw new Error("SUPABASE_SECRET_KEY belum dikonfigurasi di server.");
  return createClient(url, secret, {
    auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
  });
}

async function requireAdmin() {
  const sessionClient = await createServerSupabaseClient();
  const { data: { user }, error } = await sessionClient.auth.getUser();
  if (error || !user) return { error: NextResponse.json({ error: "Sesi login tidak valid." }, { status: 401 }) };

  const { data: profile, error: profileError } = await sessionClient
    .from("profiles").select("role,is_active").eq("user_id", user.id).single();

  if (profileError || !profile?.is_active || profile.role !== "admin") {
    return { error: NextResponse.json({ error: "Akses hanya untuk admin." }, { status: 403 }) };
  }

  try {
    return { user, admin: serviceClient() };
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : "Konfigurasi server belum lengkap.";
    return { error: NextResponse.json({ error: message }, { status: 503 }) };
  }
}

export async function GET() {
  const access = await requireAdmin();
  if ("error" in access) return access.error;

  const { data: authData, error: authError } = await access.admin.auth.admin.listUsers({ page: 1, perPage: 100 });
  if (authError) return NextResponse.json({ error: authError.message }, { status: 400 });

  const { data: profiles, error: profilesError } = await access.admin
    .from("profiles").select("user_id,full_name,role,is_active,employee_id");
  if (profilesError) return NextResponse.json({ error: profilesError.message }, { status: 400 });

  const { data: employees, error: employeesError } = await access.admin.from("employees").select("id,full_name").eq("is_active",true);
  if (employeesError) return NextResponse.json({ error: employeesError.message }, { status: 400 });
  const employeeById = new Map((employees ?? []).map((employee) => [employee.id, employee.full_name]));
  const profileById = new Map((profiles ?? []).map((profile) => [profile.user_id, profile]));
  const users = authData.users
    .map((user) => ({ user, profile: profileById.get(user.id) }))
    .filter(({ profile }) => profile?.role === "warehouse")
    .map(({ user, profile }) => ({
      id: user.id,
      email: user.email ?? "",
      fullName: profile?.full_name ?? "",
      isActive: profile?.is_active ?? false,
      createdAt: user.created_at,
      lastSignInAt: user.last_sign_in_at,
      employeeId: profile?.employee_id ?? null,
      employeeName: profile?.employee_id ? employeeById.get(profile.employee_id) ?? null : null,
    }));

  return NextResponse.json({ users, employees: employees ?? [] });
}

export async function POST(request: NextRequest) {
  const origin = request.headers.get("origin");
  if (origin && new URL(origin).host !== request.nextUrl.host) {
    return NextResponse.json({ error: "Origin permintaan tidak diizinkan." }, { status: 403 });
  }
  const access = await requireAdmin();
  if ("error" in access) return access.error;

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Format permintaan tidak valid." }, { status: 400 });
  }

  const action = body.action;
  if (action === "create") {
    const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const password = typeof body.password === "string" ? body.password : "";
    const fullName = typeof body.fullName === "string" ? body.fullName.trim() : "";
    const employeeId = typeof body.employeeId === "string" ? body.employeeId : "";
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json({ error: "Masukkan email login yang valid." }, { status: 400 });
    }
    if (password.length < 12) return NextResponse.json({ error: "Kata sandi minimal 12 karakter." }, { status: 400 });
    if (!fullName) return NextResponse.json({ error: "Nama petugas wajib diisi." }, { status: 400 });
    if (!employeeId) return NextResponse.json({ error: "Tautkan akun ke data karyawan terlebih dahulu." }, { status: 400 });
    const { data: employee } = await access.admin.from("employees").select("id").eq("id", employeeId).eq("is_active", true).single();
    if (!employee) return NextResponse.json({ error: "Karyawan aktif tidak ditemukan." }, { status: 400 });

    const { data, error } = await access.admin.auth.admin.createUser({
      email, password, email_confirm: true, user_metadata: { full_name: fullName },
    });
    if (error || !data.user) return NextResponse.json({ error: error?.message ?? "Akun gagal dibuat." }, { status: 400 });

    const { error: profileError } = await access.admin.from("profiles").upsert({
      user_id: data.user.id, full_name: fullName, role: "warehouse", is_active: true, employee_id: employeeId,
    }, { onConflict: "user_id" });
    if (profileError) {
      await access.admin.auth.admin.deleteUser(data.user.id);
      return NextResponse.json({ error: profileError.message }, { status: 400 });
    }
    return NextResponse.json({ ok: true, message: "Akun petugas gudang berhasil dibuat." });
  }

  const userId = typeof body.userId === "string" ? body.userId : "";
  if (!userId || userId === access.user.id) {
    return NextResponse.json({ error: "Akun tujuan tidak valid." }, { status: 400 });
  }

  const { data: target, error: targetError } = await access.admin
    .from("profiles").select("role").eq("user_id", userId).single();
  if (targetError || target?.role !== "warehouse") {
    return NextResponse.json({ error: "Admin hanya dapat mengelola akun petugas gudang." }, { status: 403 });
  }

  if (action === "update") {
    const attributes: { email?: string; password?: string; user_metadata?: { full_name: string } } = {};
    const profileUpdates: { full_name?: string; employee_id?: string | null } = {};
    if (typeof body.email === "string" && body.email.trim()) {
      const email = body.email.trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return NextResponse.json({ error: "Email login tidak valid." }, { status: 400 });
      attributes.email = email;
    }
    if (typeof body.password === "string" && body.password.length > 0) {
      if (body.password.length < 12) return NextResponse.json({ error: "Kata sandi minimal 12 karakter." }, { status: 400 });
      attributes.password = body.password;
    }
    const fullName = typeof body.fullName === "string" ? body.fullName.trim() : "";
    if (fullName) { attributes.user_metadata = { full_name: fullName }; profileUpdates.full_name = fullName; }
    if (typeof body.employeeId === "string") {
      const employeeId = body.employeeId || null;
      if (employeeId) {
        const { data: employee } = await access.admin.from("employees").select("id").eq("id", employeeId).eq("is_active", true).single();
        if (!employee) return NextResponse.json({ error: "Karyawan aktif tidak ditemukan." }, { status: 400 });
      }
      profileUpdates.employee_id = employeeId;
    }
    if (Object.keys(attributes).length === 0 && Object.keys(profileUpdates).length === 0) return NextResponse.json({ error: "Tidak ada perubahan yang diminta." }, { status: 400 });

    if (Object.keys(attributes).length > 0) {
      const { error } = await access.admin.auth.admin.updateUserById(userId, attributes);
      if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    }
    if (Object.keys(profileUpdates).length > 0) {
      const { error: updateError } = await access.admin.from("profiles").update(profileUpdates).eq("user_id", userId);
      if (updateError) return NextResponse.json({ error: updateError.message }, { status: 400 });
    }
    return NextResponse.json({ ok: true, message: "Data login petugas berhasil diperbarui." });
  }

  if (action === "set-active") {
    const isActive = body.isActive === true;
    const { error: profileError } = await access.admin.from("profiles").update({ is_active: isActive }).eq("user_id", userId);
    if (profileError) return NextResponse.json({ error: profileError.message }, { status: 400 });
    const { error: authError } = await access.admin.auth.admin.updateUserById(userId, {
      ban_duration: isActive ? "none" : "876000h",
    });
    if (authError) {
      await access.admin.from("profiles").update({ is_active: !isActive }).eq("user_id", userId);
      return NextResponse.json({ error: authError.message }, { status: 400 });
    }
    return NextResponse.json({ ok: true, message: isActive ? "Akun diaktifkan." : "Akun dinonaktifkan." });
  }

  return NextResponse.json({ error: "Aksi tidak dikenal." }, { status: 400 });
}
