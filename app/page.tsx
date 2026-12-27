import { redirect } from "next/navigation";
import { getAppProfile } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const profile = await getAppProfile();
  if (!profile) redirect("/login");
  redirect(profile.role === "admin" ? "/admin" : "/gudang");
}
