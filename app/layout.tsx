import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "SakuNusa — Personal Budget & Debt Payoff Planner",
  description:
    "Perencanaan budget 12 bulan, pelacakan cicilan, dan tracker aktual pengeluaran pribadi.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id">
      <body className="min-h-screen bg-slate-50 font-sans text-slate-900 antialiased">
        {children}
      </body>
    </html>
  );
}
