import { redirect } from "next/navigation";
import { getAppProfile, hasAuthenticatedUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const authenticated = await hasAuthenticatedUser();
  if (!authenticated) redirect("/login");

  const profile = await getAppProfile();
  if (!profile) redirect("/access-pending");
  redirect(profile.role === "admin" ? "/admin" : "/gudang");
}
