"use client";

import { useMemo, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { getBudgetItemKind } from "@/lib/budget-engine";
import type { BudgetItem, BudgetKind } from "@/types/budget";
import { Card } from "@/components/ui/card";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import { Toast, type ToastState } from "@/components/ui/toast";
import { Plus, Pencil, Trash2, Tag, Loader2 } from "lucide-react";

interface CategoriesClientProps {
  userId: string;
  initialItems: BudgetItem[];
}

export function CategoriesClient({
  userId,
  initialItems,
}: CategoriesClientProps) {
  const router = useRouter();
  const [items, setItems] = useState<BudgetItem[]>(initialItems);
  const [activeTab, setActiveTab] = useState<BudgetKind>("expense");

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [kind, setKind] = useState<BudgetKind>("expense");
  const [category, setCategory] = useState("Tagihan Rutin");
  const [dueHint, setDueHint] = useState("Bulanan");
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<ToastState | null>(null);

  function showToast(type: "success" | "error", message: string) {
    setToast({ type, message });
    setTimeout(() => {
      setToast((prev) => (prev?.message === message ? null : prev));
    }, 3000);
  }

  const visibleItems = useMemo(
    () => items.filter((item) => getBudgetItemKind(item) === activeTab),
    [items, activeTab]
  );

  function openAdd() {
    setEditingId(null);
    setName("");
    setKind(activeTab);
    setCategory(activeTab === "income" ? "Pemasukan" : "Kebutuhan Harian");
    setDueHint(activeTab === "income" ? "Bulanan" : "Fleksibel");
    setModalOpen(true);
  }

  function openEdit(item: BudgetItem) {
    setEditingId(item.id);
    setName(item.name);
    setKind(getBudgetItemKind(item));
    setCategory(item.category);
    setDueHint(item.due_hint);
    setModalOpen(true);
  }

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSaving(true);
    try {
      const supabase = createClient();

      if (editingId) {
        const { data, error } = await supabase
          .from("budget_items")
          .update({
            name: name.trim(),
            kind,
            category: category.trim(),
            due_hint: dueHint.trim() || "-",
          })
          .eq("id", editingId)
          .eq("user_id", userId)
          .select("*")
          .single();

        if (error) throw error;
        setItems((prev) =>
          prev.map((i) => (i.id === editingId ? (data as BudgetItem) : i))
        );
        showToast("success", "Kategori berhasil diperbarui.");
      } else {
        const slug = `custom_${kind}_${Date.now()}`;
        const nextOrder =
          items.reduce((max, i) => Math.max(max, i.sort_order), 0) + 1;
        const { data, error } = await supabase
          .from("budget_items")
          .insert({
            user_id: userId,
            code: slug,
            kind,
            category: category.trim(),
            name: name.trim(),
            due_hint: dueHint.trim() || "-",
            source_type: "manual_plan",
            linked_platform: null,
            sort_order: nextOrder,
          })
          .select("*")
          .single();

        if (error) throw error;
        setItems((prev) => [...prev, data as BudgetItem]);
        showToast("success", "Kategori baru berhasil ditambahkan.");
      }

      setModalOpen(false);
      router.refresh();
    } catch {
      showToast("error", "Gagal menyimpan kategori.");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(item: BudgetItem) {
    if (item.source_type !== "manual_plan") {
      showToast("error", "Pos otomatis sistem tidak dapat dihapus.");
      return;
    }
    try {
      const supabase = createClient();
      const { error } = await supabase
        .from("budget_items")
        .delete()
        .eq("id", item.id)
        .eq("user_id", userId);

      if (error) throw error;
      setItems((prev) => prev.filter((i) => i.id !== item.id));
      showToast("success", `Kategori "${item.name}" dihapus.`);
      router.refresh();
    } catch {
      showToast(
        "error",
        "Kategori tidak bisa dihapus karena sudah memiliki riwayat transaksi."
      );
    }
  }

  return (
    <div className="space-y-6">
      <Toast toast={toast} />

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-[#00273A] sm:text-2xl">
            Kelola Kategori Budget
          </h2>
          <p className="mt-0.5 text-xs text-slate-500 sm:text-sm">
            Satu daftar kategori terpadu untuk Pemasukan &amp; Pengeluaran di
            Proyeksi, Tracker, dan Log.
          </p>
        </div>
        <button
          type="button"
          onClick={openAdd}
          className="inline-flex w-fit items-center gap-1.5 rounded-xl bg-[#0F3D56] px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-[#0A2D40]"
        >
          <Plus className="h-4 w-4" />
          <span>Tambah Kategori</span>
        </button>
      </div>

      {/* Tabs: Pengeluaran vs Pemasukan */}
      <div className="inline-flex rounded-xl border border-[#E2E8F0] bg-white p-1 shadow-sm">
        <button
          type="button"
          onClick={() => setActiveTab("expense")}
          className={`rounded-lg px-4 py-1.5 text-xs font-semibold transition-colors ${
            activeTab === "expense"
              ? "bg-[#0F3D56] text-white"
              : "text-slate-600 hover:text-[#0F3D56]"
          }`}
        >
          Pengeluaran ({items.filter((i) => getBudgetItemKind(i) === "expense").length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("income")}
          className={`rounded-lg px-4 py-1.5 text-xs font-semibold transition-colors ${
            activeTab === "income"
              ? "bg-emerald-600 text-white"
              : "text-slate-600 hover:text-emerald-700"
          }`}
        >
          Pemasukan ({items.filter((i) => getBudgetItemKind(i) === "income").length})
        </button>
      </div>

      <Card className="divide-y divide-slate-100 overflow-hidden">
        {visibleItems.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-400">
            Belum ada kategori untuk tab ini.
          </div>
        ) : (
          visibleItems.map((item) => {
            const isSystem = item.source_type !== "manual_plan";
            const isIncome = getBudgetItemKind(item) === "income";
            return (
              <div
                key={item.id}
                className="flex items-center justify-between gap-3 px-5 py-3.5 hover:bg-slate-50/70"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <div
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                      isIncome
                        ? "bg-emerald-50 text-emerald-700"
                        : "bg-[#EEF4FC] text-[#0F3D56]"
                    }`}
                  >
                    <Tag className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-slate-900">
                      {item.name}
                    </p>
                    <p className="text-xs text-slate-400">
                      {item.category} • {item.due_hint}
                      {isSystem ? " • Otomatis Sistem" : ""}
                    </p>
                  </div>
                </div>

                {!isSystem && (
                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      onClick={() => openEdit(item)}
                      aria-label={`Edit ${item.name}`}
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-[#0F3D56]"
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(item)}
                      aria-label={`Hapus ${item.name}`}
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                )}
              </div>
            );
          })
        )}
      </Card>

      <BottomSheet
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingId ? "Edit Kategori" : "Tambah Kategori Budget"}
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-2 rounded-xl bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => {
                setKind("expense");
                setCategory("Kebutuhan Harian");
              }}
              className={`rounded-lg py-1.5 text-xs font-semibold ${
                kind === "expense"
                  ? "bg-[#0F3D56] text-white"
                  : "text-slate-600"
              }`}
            >
              Pengeluaran
            </button>
            <button
              type="button"
              onClick={() => {
                setKind("income");
                setCategory("Pemasukan");
              }}
              className={`rounded-lg py-1.5 text-xs font-semibold ${
                kind === "income"
                  ? "bg-emerald-600 text-white"
                  : "text-slate-600"
              }`}
            >
              Pemasukan
            </button>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Nama Pos / Kategori
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={
                kind === "income"
                  ? "Contoh: Freelance, Dividen, Bisnis Sampingan"
                  : "Contoh: Kopi & Nongkrong, Gym, Internet"
              }
              className="h-11 w-full rounded-xl border border-[#E2E8F0] px-3 text-sm focus:border-[#0F3D56] focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Grup Kategori
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="h-11 w-full rounded-xl border border-[#E2E8F0] bg-white px-3 text-sm focus:border-[#0F3D56] focus:outline-none"
              >
                {kind === "income" ? (
                  <>
                    <option value="Pemasukan">Pemasukan</option>
                    <option value="Usaha / Freelance">Usaha / Freelance</option>
                    <option value="Investasi">Investasi</option>
                  </>
                ) : (
                  <>
                    <option value="Tagihan Rutin">Tagihan Rutin</option>
                    <option value="Kewajiban">Kewajiban</option>
                    <option value="Kebutuhan Harian">Kebutuhan Harian</option>
                    <option value="Gaya Hidup">Gaya Hidup</option>
                    <option value="Lainnya">Lainnya</option>
                  </>
                )}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Jatuh Tempo / Frekuensi
              </label>
              <input
                type="text"
                value={dueHint}
                onChange={(e) => setDueHint(e.target.value)}
                placeholder="Harian / Tgl 25"
                className="h-11 w-full rounded-xl border border-[#E2E8F0] px-3 text-sm focus:border-[#0F3D56] focus:outline-none"
              />
            </div>
          </div>

          <div className="flex flex-col-reverse gap-2 pt-2 md:flex-row md:justify-end">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="h-11 w-full rounded-xl border border-[#E2E8F0] px-4 text-sm font-medium text-slate-600 hover:bg-slate-50 md:w-auto"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#0F3D56] px-5 text-sm font-semibold text-white hover:bg-[#0A2D40] disabled:opacity-60 md:h-11 md:w-auto"
            >
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>Simpan</span>
            </button>
          </div>
        </form>
      </BottomSheet>
    </div>
  );
}
