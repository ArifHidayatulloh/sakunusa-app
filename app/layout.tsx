import type { Metadata } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-plus-jakarta-sans",
  display: "swap",
});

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
    <html lang="id" className={plusJakartaSans.variable}>
      <body className="min-h-screen bg-[#F6F8FA] font-sans text-slate-900 antialiased selection:bg-[#1E3A5F]/15 selection:text-[#1E3A5F]">
        {children}
      </body>
    </html>
  );
}
