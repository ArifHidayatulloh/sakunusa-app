import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { AppShell } from "@/components/app-shell";
import type { SubscriptionTier } from "@/types/budget";

export default async function AuthenticatedLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const [{ count }, { data: sub }] = await Promise.all([
    supabase
      .from("budget_items")
      .select("id", { count: "exact", head: true })
      .eq("user_id", user.id),
    supabase
      .from("user_subscriptions")
      .select("tier, default_start_month")
      .eq("user_id", user.id)
      .maybeSingle(),
  ]);

  const hasInitialData = (count ?? 0) > 0;
  const tier: SubscriptionTier = sub?.tier === "pro" ? "pro" : "free";
  const startMonth = sub?.default_start_month || "2026-12";

  return (
    <AppShell
      userId={user.id}
      userEmail={user.email ?? ""}
      hasInitialData={hasInitialData}
      tier={tier}
      startMonth={startMonth}
    >
      {children}
    </AppShell>
  );
}
