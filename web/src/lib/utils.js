import { API_URL } from "./api";

export function resolveAvatarUrl(avatarUrl) {
  if (!avatarUrl || typeof avatarUrl !== "string") return "";
  const clean = avatarUrl.trim();
  if (!clean) return "";
  if (/^https?:\/\//i.test(clean) || clean.startsWith("data:") || clean.startsWith("blob:")) {
    return clean;
  }
  if (clean.startsWith("/")) {
    return `${API_URL}${clean}`;
  }
  return clean;
}

export const pad = (n) => String(n).padStart(2, "0");

export const dateKey = (d = new Date()) =>
  `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);

export const rupiah = (n) =>
  new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(n);

export const DAYS_SHORT = ["Min", "Sen", "Sel", "Rab", "Kam", "Jum", "Sab"];
export const DAYS_LONG = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];
export const MONTHS = [
  "Januari", "Februari", "Maret", "April", "Mei", "Juni",
  "Juli", "Agustus", "September", "Oktober", "November", "Desember",
];

export function cn(...c) {
  return c.filter(Boolean).join(" ");
}

export function formatDurationMinutes(minutes) {
  const mins = Math.max(0, Math.round(Number(minutes) || 0));
  if (mins < 60) return `${mins} mnt`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return m > 0 ? `${h}j ${m}m` : `${h}j`;
}

export function daysLeft(deadline) {
  const end = new Date(deadline);
  const now = new Date();
  const a = new Date(end.getFullYear(), end.getMonth(), end.getDate()).getTime();
  const b = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  return Math.round((a - b) / 86400000);
}

export function countdownLabel(n) {
  if (n < 0) return `Lewat ${-n} hari`;
  if (n === 0) return "Hari ini";
  return `H-${n}`;
}

export function formatDeadline(deadline) {
  const d = new Date(deadline);
  return `${d.getDate()} ${MONTHS[d.getMonth()].slice(0, 3)} ${d.getFullYear()}, ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function statusOf(log) {
  if (!log) return "none";
  if (log.workout && log.snbt) return "both";
  if (log.workout) return "workout";
  if (log.snbt) return "snbt";
  if (log.rest) return "rest";
  return "none";
}

export const STATUS_CLASS = {
  both: "bg-gold text-[#2D142C]",
  workout: "bg-leaf text-white",
  snbt: "bg-sky text-white",
  rest: "bg-rest text-[#1C1917] dark:bg-orange-900/40 dark:text-amber-100",
  none: "bg-paper text-ink",
};

export const STATUS_LABEL = {
  both: "Workout + SNBT",
  workout: "Workout",
  snbt: "Belajar SNBT",
  rest: "Hari istirahat",
  none: "Belum diisi",
};

export function streakOf(logs) {
  const done = (d) => {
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
