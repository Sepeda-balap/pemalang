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

function safeError(error: unknown) {
  if (!error || typeof error !== "object") {
    return { message: error instanceof Error ? error.message : "Unknown error" };
  }

  const value = error as {
    code?: string;
    message?: string;
    details?: string;
    hint?: string;
    status?: number;
  };

  return {
    code: value.code ?? null,
    message: value.message ?? "Unknown Supabase error",
    details: value.details ?? null,
    hint: value.hint ?? null,
    status: value.status ?? null,
  };
}

export async function hasAuthenticatedUser(): Promise<boolean> {
  const supabase = await createServerSupabaseClient();
  const { data: { user }, error } = await supabase.auth.getUser();
  return Boolean(user && !error);
}

export async function getAppProfile(): Promise<AppProfile | null> {
  const supabase = await createServerSupabaseClient();
  const { data: { user }, error: userError } = await supabase.auth.getUser();

  if (userError || !user) {
    if (userError) {
      console.error("[auth-profile] Auth user lookup failed", safeError(userError));
    }
    return null;
  }

  try {
    const admin = createAdminSupabaseClient();
    const { data, error } = await admin
      .from("profiles")
      .select("id, display_name, role, is_active")
      .eq("id", user.id)
      .maybeSingle();

    if (error) {
      // Never log access tokens, API keys, email addresses, or profile contents.
      console.error("[auth-profile] Profile query failed", {
        ...safeError(error),
        supabaseUrlConfigured: Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL),
        serverSecretConfigured: Boolean(process.env.SUPABASE_SECRET_KEY),
      });
      return null;
    }

    if (!data) {
      console.warn("[auth-profile] No profile row matched authenticated user", {
        supabaseUrlConfigured: Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL),
        serverSecretConfigured: Boolean(process.env.SUPABASE_SECRET_KEY),
      });
      return null;
    }

    if (data.role !== "admin" && data.role !== "warehouse") {
      console.error("[auth-profile] Profile has unsupported role", {
        roleIsValid: false,
        isActive: data.is_active === true,
      });
      return null;
    }

    if (data.is_active !== true) {
      console.warn("[auth-profile] Profile is inactive", { role: data.role });
      return null;
    }

    return data as AppProfile;
  } catch (error) {
    console.error("[auth-profile] Profile client initialization failed", {
      ...safeError(error),
      supabaseUrlConfigured: Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL),
      serverSecretConfigured: Boolean(process.env.SUPABASE_SECRET_KEY),
    });
    return null;
  }
}

export async function requireRole(role: AppRole): Promise<AppProfile> {
  const profile = await getAppProfile();
  if (!profile) redirect("/access-pending");
  if (profile.role !== role) redirect(profile.role === "admin" ? "/admin" : "/gudang");
  return profile;
}
