import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export const cn = (...c: ClassValue[]) => twMerge(clsx(c));

export function fmtDate(d: Date | string | null | undefined, opts: Intl.DateTimeFormatOptions = { day: "2-digit", month: "short", year: "numeric" }, tz?: string) {
  if (!d) return "—";
  const date = typeof d === "string" ? new Date(d) : d;
  if (isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("en-AU", { ...opts, timeZone: tz ?? (isDateOnly(date) ? "UTC" : undefined) }).format(date);
}
// Calendar dates are stored as UTC midnight (@db.Date); render them in UTC to avoid day shifts.
const isDateOnly = (d: Date) => d.getUTCHours() === 0 && d.getUTCMinutes() === 0 && d.getUTCSeconds() === 0 && d.getUTCMilliseconds() === 0;

export function fmtDateTime(d: Date | string | null | undefined, tz?: string) {
  if (!d) return "—";
  return new Intl.DateTimeFormat("en-AU", { day: "2-digit", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", timeZone: tz }).format(new Date(d));
}

export function fmtMoney(v: unknown, currency = "AUD") {
  const n = Number(v ?? 0);
  return new Intl.NumberFormat(currency === "NPR" ? "en-NP" : "en-AU", { style: "currency", currency }).format(n);
}

export function daysUntil(d: Date | string | null | undefined) {
  if (!d) return null;
  const t = new Date(d);
  const today = new Date();
  const utcToday = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  const utcT = Date.UTC(t.getUTCFullYear(), t.getUTCMonth(), t.getUTCDate());
  return Math.round((utcT - utcToday) / 86400000);
}

export const fullName = (p: { firstName?: string | null; middleName?: string | null; lastName?: string | null }) =>
  [p.firstName, p.middleName, p.lastName].filter(Boolean).join(" ");

export function toDateInput(d: Date | string | null | undefined) {
  if (!d) return "";
  const x = new Date(d);
  return isNaN(x.getTime()) ? "" : x.toISOString().slice(0, 10);
}

export function initials(name: string) {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((s) => s[0]!.toUpperCase()).join("");
}

export const TIMEZONES = [
  "Australia/Sydney", "Australia/Melbourne", "Australia/Brisbane", "Australia/Adelaide", "Australia/Darwin",
  "Australia/Perth", "Australia/Hobart", "Australia/Canberra", "Asia/Kathmandu", "UTC",
];
export const AU_STATES = ["NSW", "VIC", "QLD", "SA", "WA", "TAS", "NT", "ACT"];

export type Tone = "neutral" | "primary" | "success" | "warning" | "danger" | "info";
export function statusTone(status: string): Tone {
  const s = status.toUpperCase();
  if (["VERIFIED", "GRANTED", "PAID", "ACCEPTED", "ACTIVE", "CONFIRMED", "COMPLETED", "SENT", "CONVERTED", "WON", "APPROVED"].includes(s)) return "success";
  if (["REJECTED", "REFUSED", "EXPIRED", "VOID", "OVERDUE", "FAILED", "DEAD", "SUSPENDED", "LOST", "CANCELLED"].includes(s)) return "danger";
  if (["UNDER_REVIEW", "PENDING", "PENDING_REVIEW", "PENDING_VERIFICATION", "PARTIALLY_PAID", "FURTHER INFORMATION REQUESTED", "REQUESTED", "URGENT", "HIGH", "QUEUED"].includes(s)) return "warning";
  if (["UPLOADED", "LODGED", "IN_PROGRESS", "ISSUED", "SCHEDULED", "QUALIFIED"].includes(s)) return "info";
  return "neutral";
}
