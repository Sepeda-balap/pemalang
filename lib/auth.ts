import { redirect } from "next/navigation";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";

export type AppRole = "admin" | "warehouse";

export type AppProfile = {
  id: string;
  display_name: string;
  role: AppRole;
  is_active: boolean;
};

export async function hasAuthenticatedUser(): Promise<boolean> {
  const supabase = await createServerSupabaseClient();
  const { data: { user }, error } = await supabase.auth.getUser();
  return Boolean(user && !error);
}

export async function getAppProfile(): Promise<AppProfile | null> {
  const supabase = await createServerSupabaseClient();
  const { data: { user }, error: userError } = await supabase.auth.getUser();
  if (userError || !user) return null;

  const admin = createAdminSupabaseClient();
  const { data, error } = await admin
    .from("profiles")
    .select("id, display_name, role, is_active")
    .eq("id", user.id)
    .maybeSingle();

  if (error || !data || !data.is_active) return null;
  return data as AppProfile;
}

export async function requireRole(role: AppRole): Promise<AppProfile> {
  const profile = await getAppProfile();
  if (!profile) redirect("/access-pending");
  if (profile.role !== role) redirect(profile.role === "admin" ? "/admin" : "/gudang");
  return profile;
}
