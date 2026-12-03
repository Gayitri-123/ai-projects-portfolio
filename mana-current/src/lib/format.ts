export const inr = (n: number, digits = 2) =>
  "₹" + n.toLocaleString("en-IN", { minimumFractionDigits: digits, maximumFractionDigits: digits });
export const inr0 = (n: number) => "₹" + Math.round(n).toLocaleString("en-IN");
export const num = (n: number, digits = 2) => n.toLocaleString("en-IN", { maximumFractionDigits: digits });
export const pct = (n: number) => `${n > 0 ? "+" : ""}${n.toLocaleString("en-IN", { maximumFractionDigits: 1 })}%`;

export function monthLabel(ym: string) {
  const [y, m] = ym.split("-").map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString("en-IN", { month: "long", year: "numeric" });
}
export function currentMonth() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}
export function dateLabel(iso: string) {
  if (/^\d{4}-\d{2}$/.test(iso)) return monthLabel(iso);
  const d = new Date(iso + "T00:00:00");
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" });
}
