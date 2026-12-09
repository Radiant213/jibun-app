import type { DayLog } from "./types";

export const pad = (n: number) => String(n).padStart(2, "0");

export const dateKey = (d: Date = new Date()) =>
  `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);

export const rupiah = (n: number) =>
  new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(n);

export const DAYS_SHORT = ["Min", "Sen", "Sel", "Rab", "Kam", "Jum", "Sab"];
export const DAYS_LONG = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];
export const MONTHS = [
  "Januari", "Februari", "Maret", "April", "Mei", "Juni",
  "Juli", "Agustus", "September", "Oktober", "November", "Desember",
];

export function cn(...c: (string | false | undefined | null)[]) {
  return c.filter(Boolean).join(" ");
}

/** Selisih hari kalender antara deadline dan hari ini (negatif = sudah lewat). */
export function daysLeft(deadline: string) {
  const end = new Date(deadline);
  const now = new Date();
  const a = new Date(end.getFullYear(), end.getMonth(), end.getDate()).getTime();
  const b = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  return Math.round((a - b) / 86400000);
}

export function countdownLabel(n: number) {
  if (n < 0) return `Lewat ${-n} hari`;
  if (n === 0) return "Hari ini";
  return `H-${n}`;
}

export function formatDeadline(deadline: string) {
  const d = new Date(deadline);
  return `${d.getDate()} ${MONTHS[d.getMonth()].slice(0, 3)} ${d.getFullYear()}, ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export type DayStatus = "both" | "workout" | "snbt" | "rest" | "none";

export function statusOf(log?: DayLog): DayStatus {
  if (!log) return "none";
  if (log.workout && log.snbt) return "both";
  if (log.workout) return "workout";
  if (log.snbt) return "snbt";
  if (log.rest) return "rest";
  return "none";
}

// Class ditulis utuh supaya terdeteksi Tailwind.
export const STATUS_CLASS: Record<DayStatus, string> = {
  both: "bg-gold text-[#2D142C]",
  workout: "bg-leaf text-white",
  snbt: "bg-sky text-white",
  rest: "bg-rest text-[#2D142C] dark:bg-pink-900/50 dark:text-pink-100",
  none: "bg-paper text-ink",
};

export const STATUS_LABEL: Record<DayStatus, string> = {
  both: "Workout + SNBT",
  workout: "Workout",
  snbt: "Belajar SNBT",
  rest: "Hari istirahat",
  none: "Belum diisi",
};

/** Berapa hari berturut-turut ada aktivitas (workout atau SNBT). */
export function streakOf(logs: Record<string, DayLog>) {
  const done = (d: Date) => {
    const l = logs[dateKey(d)];
    return !!l && (l.workout || l.snbt);
  };
  const cur = new Date();
  if (!done(cur)) cur.setDate(cur.getDate() - 1);
  let n = 0;
  while (done(cur)) {
    n++;
    cur.setDate(cur.getDate() - 1);
  }
  return n;
}

export interface SessionUserInfo {
  name: string;
  email: string;
  picture: string;
}

/** Baca info user dari cookie `nadi_user` di browser (jika sudah login). */
export function getCookieUser(): SessionUserInfo | null {
  if (typeof document === "undefined") return null;
  try {
    const match = document.cookie.match(/(?:^|; )nadi_user=([^;]*)/);
    if (!match) return null;
    const parsed = JSON.parse(decodeURIComponent(match[1])) as Partial<SessionUserInfo>;
    return {
      name: parsed.name || "",
      email: parsed.email || "",
      picture: parsed.picture || "",
    };
  } catch {
    return null;
  }
}
