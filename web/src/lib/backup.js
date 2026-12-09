import { dateKey } from "./utils";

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
];

// TODO: connect to Rust API — saat seluruh modul sudah di Postgres, backup akan ambil data dari backend.
export function exportAllJson() {
  const data = {};
  for (const key of BACKUP_KEYS) {
    const raw = localStorage.getItem(`jibun:${key}`);
    if (raw !== null) {
      try {
        data[key] = JSON.parse(raw);
      } catch {
        data[key] = raw;
      }
    }
  }
  const payload = {
    app: "Jibun",
    version: 1,
    exportedAt: new Date().toISOString(),
    data,
  };
  downloadFile(`jibun-backup-${dateKey()}.json`, JSON.stringify(payload, null, 2), "application/json");
}

export function importAllJson(jsonText) {
  try {
    const parsed = JSON.parse(jsonText);
    const source = parsed.data && typeof parsed.data === "object" ? parsed.data : parsed;
    let count = 0;
    for (const key of BACKUP_KEYS) {
      if (key in source) {
        localStorage.setItem(`jibun:${key}`, JSON.stringify(source[key]));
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
  const raw = localStorage.getItem("jibun:tx");
  const rows = raw ? JSON.parse(raw) : [];
  const header = ["Tanggal", "Tipe", "Kategori", "Nominal", "Catatan"];
  const lines = rows.map((t) =>
    [t.date, t.type === "in" ? "Pemasukan" : "Pengeluaran", escCsv(t.category), String(t.amount), escCsv(t.note)].join(","),
  );
  downloadFile(`jibun-keuangan-${dateKey()}.csv`, [header.join(","), ...lines].join("\n"), "text/csv;charset=utf-8");
}

export function exportTasksCsv() {
  const raw = localStorage.getItem("jibun:tasks");
  const rows = raw ? JSON.parse(raw) : [];
  const header = ["Judul", "Kategori", "Deadline", "Status", "Deskripsi"];
  const lines = rows.map((t) =>
    [escCsv(t.title), escCsv(t.category), t.deadline, t.status, escCsv(t.description)].join(","),
  );
  downloadFile(`jibun-tugas-${dateKey()}.csv`, [header.join(","), ...lines].join("\n"), "text/csv;charset=utf-8");
}

function escCsv(val) {
  const s = (val ?? "").replace(/"/g, '""');
  return `"${s}"`;
}

function downloadFile(filename, content, mime) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
