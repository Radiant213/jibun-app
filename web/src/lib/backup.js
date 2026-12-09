import {
  createFocusSession, createGoal, createHabit, createHomeReset, createNote,
  createProtocol, createSchedule, createTask, createTransaction, createWorkout,
  fetchFocusSessions, fetchGoals, fetchHabits, fetchHealthSummary, fetchHomeResets,
  fetchNotes, fetchProtocols, fetchSchedules, fetchTasks, fetchTransactions, fetchWorkouts,
} from "./api";
import { dateKey } from "./utils";

export async function exportAllJsonFromApi() {
  const [
    habits, tasks, goals, schedules, notes, transactions,
    focus_sessions, workouts, protocols, home_resets, health,
  ] = await Promise.all([
    fetchHabits(),
    fetchTasks(),
    fetchGoals(),
    fetchSchedules(),
    fetchNotes(),
    fetchTransactions(),
    fetchFocusSessions(),
    fetchWorkouts(),
    fetchProtocols(),
    fetchHomeResets(),
    fetchHealthSummary(),
  ]);

  const payload = {
    app: "Jibun",
    version: 2,
    exportedAt: new Date().toISOString(),
    data: {
      habits,
      tasks,
      goals,
      schedules,
      notes,
      transactions,
      focus_sessions,
      workouts,
      protocols: protocols.items || [],
      home_resets,
      health: health.history || [],
    },
  };
  downloadFile(`jibun-backup-${dateKey()}.json`, JSON.stringify(payload, null, 2), "application/json");
}

export async function importAllJsonToApi(jsonText) {
  let parsed;
  try {
    parsed = JSON.parse(jsonText);
  } catch {
    return { ok: false, count: 0, error: "File bukan JSON yang valid." };
  }

  const data = parsed?.data && typeof parsed.data === "object" ? parsed.data : parsed;
  let imported = 0;

  const jobs = [
    ["habits", (h) => createHabit({ title: h.title, category: h.category || "Umum", target_frequency: h.target_frequency || 1 })],
    ["tasks", (t) => createTask({ title: t.title, description: t.description || "", due_date: t.due_date || null, priority: t.priority || "medium" })],
    ["goals", (g) => createGoal({ title: g.title, category: g.category || "Umum", target_value: g.target_value || 100, current_value: g.current_value || 0, unit: g.unit || "%", deadline: g.deadline || null })],
    ["schedules", (s) => createSchedule({ title: s.title, event_date: s.event_date, start_time: s.start_time || null, end_time: s.end_time || null, location_or_note: s.location_or_note || "" })],
    ["notes", (n) => createNote({ title: n.title, content: n.content || "", tag: n.tag || "Umum", is_pinned: Boolean(n.is_pinned) })],
    ["transactions", (tx) => createTransaction({ tx_type: tx.tx_type, amount: Number(tx.amount) || 0, category: tx.category || "Lainnya", note: tx.note || "", tx_date: tx.tx_date || null })],
    ["focus_sessions", (f) => createFocusSession({ topic: f.topic, category: f.category || "general", duration_minutes: Number(f.duration_minutes) || 25 })],
    ["workouts", (w) => createWorkout({ workout_type: w.workout_type, duration_minutes: Number(w.duration_minutes) || 0, calories: Number(w.calories) || 0, workout_date: w.workout_date || null, note: w.note || "" })],
    ["protocols", (p) => createProtocol({ mode: p.mode || "weekday", title: p.title, is_mandatory: p.is_mandatory ?? true, sort_order: p.sort_order || 0 })],
    ["home_resets", (r) => createHomeReset({ title: r.title, schedule_label: r.schedule_label || "Harian" })],
  ];

  for (const [key, fn] of jobs) {
    const list = data?.[key];
    if (!Array.isArray(list)) continue;
    for (const item of list) {
      try {
        await fn(item);
        imported++;
      } catch {
        // Lewati item tidak valid
      }
    }
  }

  if (imported === 0) {
    return { ok: false, count: 0, error: "Tidak ada item valid yang bisa di-import." };
  }
  return { ok: true, count: imported };
}

export async function exportTransactionsCsvFromApi() {
  const rows = await fetchTransactions();
  const header = ["Tanggal", "Tipe", "Kategori", "Nominal", "Catatan"];
  const lines = rows.map((t) =>
    [t.tx_date, t.tx_type === "income" ? "Pemasukan" : "Pengeluaran", escCsv(t.category), String(t.amount), escCsv(t.note)].join(","),
  );
  downloadFile(`jibun-keuangan-${dateKey()}.csv`, [header.join(","), ...lines].join("\n"), "text/csv;charset=utf-8");
}

export async function exportTasksCsvFromApi() {
  const rows = await fetchTasks();
  const header = ["Judul", "Prioritas", "Deadline", "Selesai", "Deskripsi"];
  const lines = rows.map((t) =>
    [escCsv(t.title), escCsv(t.priority), t.due_date || "", t.is_completed ? "Ya" : "Belum", escCsv(t.description)].join(","),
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
