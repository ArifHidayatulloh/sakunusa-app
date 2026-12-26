import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import {
  Wallet,
  UserPlus,
  Sparkles,
  WalletCards,
  CalendarRange,
  CreditCard,
  CheckCircle2,
  Target,
  Repeat,
  LayoutDashboard,
  ArrowRight,
  BookOpen,
  Check,
} from "lucide-react";

const GUIDE_STEPS = [
  {
    step: 1,
    title: "Daftar Akun (Sign Up) & Masuk",
    badge: "Mulai di sini",
    icon: UserPlus,
    accent: "bg-[#EEF4FC] text-[#0F3D56]",
    href: "/login",
    cta: "Buka Halaman Login",
    points: [
      "Buka halaman Login lalu pilih tab Daftar Akun.",
      "Masukkan alamat email aktif dan password (minimal 6 karakter), lalu klik Buat Akun Baru.",
      "Jika verifikasi email aktif, buka tautan konfirmasi di inbox Anda, lalu masuk melalui tab Masuk.",
    ],
  },
  {
    step: 2,
    title: "Setup Awal dengan 3-Step Onboarding",
    badge: "Otomatis",
    icon: Sparkles,
    accent: "bg-emerald-50 text-emerald-700",
    href: "/",
    cta: "Buka Dashboard",
    points: [
      "Langkah 1: Isi Gaji / Pemasukan bulanan dan pilih Bulan Mulai Proyeksi (periode rolling 12 bulan).",
      "Langkah 2: Masukkan nama Dompet Utama (misal BCA Utama) beserta saldo awal saat ini.",
      "Langkah 3: Klik Buat Rencana Keuangan Saya — sistem otomatis menyiapkan 12 bulan proyeksi dan kategori dasar. Atau klik Pakai Data Demo (16 Cicilan) untuk langsung mencoba.",
    ],
  },
  {
    step: 3,
    title: "Atur Dompet & Rekening",
    badge: "Multi-Dompet",
    icon: WalletCards,
    accent: "bg-sky-50 text-sky-700",
    href: "/dompet",
    cta: "Kelola Dompet",
    points: [
      "Tambahkan rekening bank, e-wallet (GoPay/OVO/Dana), atau kas tunai di menu Dompet & Rekening.",
      "Setiap transaksi Pengeluaran, Pemasukan, dan Transfer antar Dompet otomatis memperbarui saldo live.",
      "Jika memiliki log lama tanpa dompet, sistem memindahkannya ke Dompet Utama — cukup edit Saldo Awal agar cocok dengan saldo rekening asli Anda.",
    ],
  },
  {
    step: 4,
    title: "Sesuaikan Kategori & Rencana 12 Bulan",
    badge: "Budget Plan",
    icon: CalendarRange,
    accent: "bg-amber-50 text-amber-700",
    href: "/proyeksi",
    cta: "Buka Proyeksi",
    points: [
      "Di menu Kelola Kategori, tambah atau ubah pos Pengeluaran maupun Pemasukan tambahan (misal Freelance).",
      "Di Proyeksi 12 Bulan, klik langsung angka pada baris Pemasukan atau Rutin, ketik nominal baru, lalu tekan Enter untuk menyimpan otomatis.",
      "Gunakan tombol ‹ ... › di header atas untuk menggeser periode rolling 12 bulan kapan saja.",
    ],
  },
  {
    step: 5,
    title: "Catat Cicilan & Bayar per Item",
    badge: "Bebas Hutang",
    icon: CreditCard,
    accent: "bg-rose-50 text-rose-600",
    href: "/cicilan",
    cta: "Buka Master Cicilan",
    points: [
      "Masukkan seluruh cicilan aktif (Shopee, GoPay, SPayLater, dll.) dengan tipe Tenor Tetap atau Variabel.",
      "Saat membayar angsuran, klik tombol Bayar 1x pada item cicilan: saldo dompet otomatis terpotong, realisasi di Tracker terisi, dan sisa tenor berkurang otomatis.",
      "Jika dilunasi lebih cepat, ubah toggle status menjadi Lunas agar proyeksi bulan mendatang langsung lega.",
    ],
  },
  {
    step: 6,
    title: "Catat Transaksi Harian & Cek Tracker Aktual",
    badge: "Realisasi",
    icon: CheckCircle2,
    accent: "bg-emerald-50 text-emerald-700",
    href: "/tracker",
    cta: "Buka Tracker Aktual",
    points: [
      "Catat pengeluaran, pemasukan, atau transfer lewat tombol + Catat Transaksi di sidebar atau menu Log Pembayaran.",
      "Setiap transaksi wajib memilih kategori agar langsung terhitung di Realisasi Budget & Donut Grafik.",
      "Di Tracker Aktual, pantau status Pemasukan (Belum Diterima / Diterima) dan Pengeluaran (Belum Bayar / Sebagian / Lunas), lalu gunakan tombol + Bayar untuk pencatatan 1-klik.",
    ],
  },
  {
    step: 7,
    title: "Tujuan Tabungan, Transaksi Berulang & Dashboard",
    badge: "All-in-One",
    icon: Target,
    accent: "bg-[#EEF4FC] text-[#0F3D56]",
    href: "/goals",
    cta: "Buka Goals Tabungan",
    points: [
      "Buat target di Tujuan Tabungan (Dana Darurat, Liburan, DP Rumah) dan klik Alokasi Dana agar tercatat sebagai transaksi resmi.",
      "Tambahkan Gaji, Listrik, Wi-Fi, atau Langganan di Transaksi Berulang — tiap bulan cukup klik Konfirmasi & Catat 1 kali.",
      "Pantau semuanya di Dashboard: Progress Bebas Hutang, Realisasi vs Rencana, Donut Pengeluaran per Kategori, dan peringatan otomatis saat budget mencapai 80% / 100%.",
    ],
  },
] as const;

export default async function PanduanPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  return (
    <div className="min-h-screen bg-[#F6F9FF] text-[#161C22]">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 border-b border-[#E2E8F0] bg-white/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between px-4 sm:px-6">
          <Link href={user ? "/" : "/login"} className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#0F3D56] text-white shadow-sm">
              <Wallet className="h-5 w-5" />
            </div>
            <div>
              <p className="text-base font-bold leading-tight text-[#0F3D56]">
                SakuNusa
              </p>
              <p className="text-[11px] font-medium text-slate-400">
                Panduan Pengguna
              </p>
            </div>
          </Link>

          <Link
            href={user ? "/" : "/login"}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F3D56] px-4 py-2 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-[#0A2D40]"
          >
            <span>{user ? "Kembali ke Dashboard" : "Masuk / Daftar"}</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6 sm:py-10">
        {/* Hero Intro */}
        <section className="rounded-2xl bg-gradient-to-br from-[#0F3D56] via-[#134B69] to-[#0B2E42] p-6 text-white shadow-md sm:p-8">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold text-emerald-300">
            <BookOpen className="h-3.5 w-3.5" />
            <span>Panduan Lengkap Mulai dari Nol</span>
          </div>
          <h1 className="mt-3 text-2xl font-extrabold tracking-tight sm:text-3xl">
            Cara Menggunakan SakuNusa
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-200">
            Ikuti 7 langkah praktis berikut — mulai dari pendaftaran akun,
            mengatur dompet &amp; budget 12 bulan, melacak cicilan, hingga
            memantau realisasi arus kas harian secara otomatis.
          </p>
        </section>

        {/* Step-by-Step Cards */}
        <section className="mt-8 space-y-4">
          {GUIDE_STEPS.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.step}
                className="rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-[0_1px_3px_rgba(15,61,86,0.04)] sm:p-6"
              >
                <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                  <div className="flex items-start gap-3.5">
                    <div
                      className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${item.accent}`}
                    >
                      <Icon className="h-5 w-5" />
                    </div>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                          Langkah {item.step}
                        </span>
                        <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-600">
                          {item.badge}
                        </span>
                      </div>
                      <h2 className="mt-1 text-base font-bold text-[#00273A] sm:text-lg">
                        {item.title}
                      </h2>
                    </div>
                  </div>

                  <Link
                    href={item.href}
                    className="inline-flex w-fit shrink-0 items-center gap-1 rounded-xl border border-[#E2E8F0] bg-[#F6F9FF] px-3.5 py-2 text-xs font-semibold text-[#0F3D56] transition-colors hover:bg-slate-100"
                  >
                    <span>{item.cta}</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>

                <ul className="mt-4 space-y-2 border-t border-slate-100 pt-4 text-sm text-slate-600">
                  {item.points.map((pt) => (
                    <li key={pt} className="flex items-start gap-2.5">
                      <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                      <span>{pt}</span>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </section>

        {/* Quick Reference: Free vs Pro */}
        <section className="mt-8 rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-[0_1px_3px_rgba(15,61,86,0.04)]">
          <div className="flex items-center gap-2.5">
            <LayoutDashboard className="h-5 w-5 text-[#0F3D56]" />
            <h2 className="text-base font-bold text-[#00273A]">
              Perbandingan Fitur Tier Free vs Pro
            </h2>
          </div>

          <div className="mt-4 overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[#E2E8F0] bg-[#F6F9FF] text-xs font-semibold text-slate-500">
                  <th className="px-4 py-2.5">Fitur</th>
                  <th className="px-4 py-2.5">Tier Free</th>
                  <th className="px-4 py-2.5 text-emerald-700">Tier Pro</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs sm:text-sm">
                <tr>
                  <td className="px-4 py-2.5 font-medium text-slate-800">
                    Dompet &amp; Rekening
                  </td>
                  <td className="px-4 py-2.5 text-slate-600">Maks. 2 dompet</td>
                  <td className="px-4 py-2.5 font-semibold text-emerald-700">
                    Unlimited
                  </td>
                </tr>
                <tr>
                  <td className="px-4 py-2.5 font-medium text-slate-800">
                    Master Cicilan Aktif
                  </td>
                  <td className="px-4 py-2.5 text-slate-600">
                    Maks. 3 cicilan
                  </td>
                  <td className="px-4 py-2.5 font-semibold text-emerald-700">
                    Unlimited
                  </td>
                </tr>
                <tr>
                  <td className="px-4 py-2.5 font-medium text-slate-800">
                    Proyeksi Arus Kas
                  </td>
                  <td className="px-4 py-2.5 text-slate-600">3 bulan</td>
                  <td className="px-4 py-2.5 font-semibold text-emerald-700">
                    12 bulan penuh
                  </td>
                </tr>
                <tr>
                  <td className="px-4 py-2.5 font-medium text-slate-800">
                    Ekspor CSV
                  </td>
                  <td className="px-4 py-2.5 text-slate-400">Terkunci</td>
                  <td className="px-4 py-2.5 font-semibold text-emerald-700">
                    Aktif
                  </td>
                </tr>
                <tr>
                  <td className="px-4 py-2.5 font-medium text-slate-800">
                    Tracker, Log 3 Tipe, Goals, &amp; Transaksi Berulang
                  </td>
                  <td className="px-4 py-2.5 font-semibold text-emerald-700">
                    Tersedia
                  </td>
                  <td className="px-4 py-2.5 font-semibold text-emerald-700">
                    Tersedia
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        {/* Bottom CTA */}
        <div className="mt-8 flex flex-col items-center justify-center gap-3 text-center">
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <Repeat className="h-4 w-4 text-[#0F3D56]" />
            <span>
              Tip: Biasakan mencatat transaksi harian kurang dari 10 detik lewat
              tombol + Catat di HP Anda.
            </span>
          </div>
          <Link
            href={user ? "/" : "/login"}
            className="inline-flex items-center gap-2 rounded-xl bg-[#0F3D56] px-6 py-3 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#0A2D40]"
          >
            <span>{user ? "Mulai Kelola Keuangan" : "Daftar Sekarang"}</span>
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </main>
    </div>
  );
}
