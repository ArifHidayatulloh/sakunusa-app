"use client";

export interface ToastState {
  type: "success" | "error";
  message: string;
}

export function Toast({ toast }: { toast: ToastState | null }) {
  if (!toast) return null;

  return (
    <div
      role="status"
      className={`fixed bottom-20 right-4 z-50 rounded-xl border px-4 py-3 text-sm font-medium shadow-[0_12px_28px_rgba(15,61,86,0.12)] lg:bottom-6 ${
        toast.type === "success"
          ? "border-emerald-200 bg-emerald-50 text-emerald-800"
          : "border-rose-200 bg-rose-50 text-rose-800"
      }`}
    >
      {toast.message}
    </div>
  );
}
