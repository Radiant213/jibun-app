import { dateKey } from "./utils";
import type { Task, Transaction } from "./types";

export const BACKUP_KEYS = [
  "logs",
  "tasks",
  "tx",
  "budgets",
  "routines",
  "goals",
  "programs",
  "workouts",
  "events",
  "study",
  "tryouts",
  "notes",
  "reflections",
  "profile_name",
  "theme",
] as const;

export function exportAllJson() {
  const data: Record<string, unknown> = {};
  for (const key of BACKUP_KEYS) {
    const raw = localStorage.getItem(`nadi:${key}`);
    if (raw !== null) {
      try {
        data[key] = JSON.parse(raw);
      } catch {
        data[key] = raw;
      }
    }
  }
  const payload = {
    app: "Nadi",
    version: 1,
    exportedAt: new Date().toISOString(),
    data,
  };
  downloadFile(`nadi-backup-${dateKey()}.json`, JSON.stringify(payload, null, 2), "application/json");
}

export function importAllJson(jsonText: string): { ok: boolean; count: number; error?: string } {
  try {
    const parsed = JSON.parse(jsonText) as { app?: string; data?: Record<string, unknown> };
    const source = parsed.data && typeof parsed.data === "object" ? parsed.data : (parsed as Record<string, unknown>);
    let count = 0;
    for (const key of BACKUP_KEYS) {
      if (key in source) {
        localStorage.setItem(`nadi:${key}`, JSON.stringify(source[key]));
        count++;
      }
    }
    if (count === 0) {
      return { ok: false, count: 0, error: "Format file backup tidak cocok atau kosong." };
    }
    return { ok: true, count };
  } catch {
    return { ok: false, count: 0, error: "File bukan JSON yang valid." };
  }
}

export function exportTransactionsCsv() {
  const raw = localStorage.getItem("nadi:tx");
  const rows: Transaction[] = raw ? (JSON.parse(raw) as Transaction[]) : [];
  const header = ["Tanggal", "Tipe", "Kategori", "Nominal", "Catatan"];
  const lines = rows.map((t) =>
    [t.date, t.type === "in" ? "Pemasukan" : "Pengeluaran", escCsv(t.category), String(t.amount), escCsv(t.note)].join(","),
  );
  downloadFile(`nadi-keuangan-${dateKey()}.csv`, [header.join(","), ...lines].join("\n"), "text/csv;charset=utf-8");
}

export function exportTasksCsv() {
  const raw = localStorage.getItem("nadi:tasks");
  const rows: Task[] = raw ? (JSON.parse(raw) as Task[]) : [];
  const header = ["Judul", "Kategori", "Deadline", "Status", "Deskripsi"];
  const lines = rows.map((t) =>
    [escCsv(t.title), escCsv(t.category), t.deadline, t.status, escCsv(t.description)].join(","),
  );
  downloadFile(`nadi-tugas-${dateKey()}.csv`, [header.join(","), ...lines].join("\n"), "text/csv;charset=utf-8");
}

function escCsv(val: string) {
  const s = (val ?? "").replace(/"/g, '""');
  return `"${s}"`;
}

function downloadFile(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
