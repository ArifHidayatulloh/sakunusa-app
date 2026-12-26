import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { AppShell } from "@/components/app-shell";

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

  const { count } = await supabase
    .from("budget_items")
    .select("id", { count: "exact", head: true })
    .eq("user_id", user.id);

  const hasInitialData = (count ?? 0) > 0;

  return (
    <AppShell
      userId={user.id}
      userEmail={user.email ?? ""}
      hasInitialData={hasInitialData}
    >
      {children}
    </AppShell>
  );
}
