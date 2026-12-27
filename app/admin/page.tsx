import { BarChart3, Boxes, ClipboardList, FileSpreadsheet, PackagePlus, ShieldCheck, Truck } from "lucide-react";
import { requireRole } from "@/lib/auth";
import { AppHeader } from "@/components/app-header";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { AdminReceiptPricing } from "@/components/admin-receipt-pricing";
import { createServerSupabaseClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

type RecentSale = {
  id: string;
  sale_no: string;
  sale_date: string;
  salesperson_name: string;
  omzet: number;
};

type MonthlySummary = {
  omzet: number;
  cogs: number;
  gross_profit: number;
  transaction_count: number;
  recent_sales: RecentSale[];
};

function jakartaDate() {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Jakarta", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date());
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}

function rupiah(value: number) {
  return new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(value);
}
  const db = createAdminSupabaseClient();
  const userDb = await createServerSupabaseClient();
  const today = jakartaDate();
  const monthStart = today.slice(0, 8) + "01";
  const { data: summaryData, error: summaryError } = await userDb.rpc(
    "rpc_admin_monthly_sales_summary" as never,
    { p_start: monthStart, p_end: today } as never,
  );
  if (summaryError) throw new Error("Gagal memuat ringkasan penjualan: " + summaryError.message);
  const summary = summaryData as unknown as MonthlySummary;
  const omzetMonth = Number(summary?.omzet ?? 0);
  const cogsMonth = Number(summary?.cogs ?? 0);
  const grossProfitMonth = Number(summary?.gross_profit ?? omzetMonth - cogsMonth);
  const recentSales = summary?.recent_sales ?? [];
  const transactionCount = Number(summary?.transaction_count ?? 0);
