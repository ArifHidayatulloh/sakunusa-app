const idrFormatter = new Intl.NumberFormat("id-ID", {
  style: "currency",
  currency: "IDR",
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

/**
 * Format an integer Rupiah amount into Indonesian Rupiah string (e.g. "Rp 5.000.000").
 */
export function formatIDR(value: number): string {
  const safeInt = Math.round(Number.isFinite(value) ? value : 0);
  return idrFormatter.format(safeInt);
}
