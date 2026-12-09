import { useState } from "react";
import { CalendarPlus, Check, ChevronLeft, ChevronRight, Plus, Trash2 } from "lucide-react";
import { PageHeader } from "../components/ui";
import { useHabits } from "../lib/useHabits";
import { useStore } from "../lib/useStore";
import {
  DAYS_LONG, MONTHS, STATUS_CLASS, STATUS_LABEL, cn, countdownLabel, dateKey, daysLeft, statusOf, streakOf, uid,
} from "../lib/utils";

const WEEK = ["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"];
const LEGEND = ["workout", "snbt", "both", "rest", "none"];

export default function CalendarPage() {
  const { habits, loading: hLoading, error: hError, addHabit, removeHabit, checkinHabit } = useHabits();
  const [newHabit, setNewHabit] = useState("");

  // TODO: connect to Rust API (riwayat kalender multi-tanggal & agenda masih di localStorage sementara)
  const [logs, setLogs, ready] = useStore("logs", {});
  const [tasks, , tReady] = useStore("tasks", []);
  const [events, setEvents, eReady] = useStore("events", []);
  const [cursor, setCursor] = useState(null);
  const [selected, setSelected] = useState(null);
  const [form, setForm] = useState({ time: "", title: "", note: "" });

  if (!ready || !tReady || !eReady) return <div className="h-64" />;

  const now = new Date();
  const todayKey = dateKey(now);
  const { y, m } = cursor ?? { y: now.getFullYear(), m: now.getMonth() };
  const sel = selected ?? todayKey;

  const offset = (new Date(y, m, 1).getDay() + 6) % 7;
  const total = new Date(y, m + 1, 0).getDate();
  const cells = [
    ...Array(offset).fill(null),
    ...Array.from({ length: total }, (_, i) => i + 1),
  ];

  const move = (delta) => {
    const d = new Date(y, m + delta, 1);
    setCursor({ y: d.getFullYear(), m: d.getMonth() });
  };

  const selLog = logs[sel] ?? { workout: false, snbt: false };
  const update = (patch) => setLogs({ ...logs, [sel]: { ...selLog, ...patch } });

  let w = 0;
  let s = 0;
  let both = 0;
  for (let d = 1; d <= total; d++) {
    const l = logs[dateKey(new Date(y, m, d))];
    if (l?.workout) w++;
    if (l?.snbt) s++;
    if (l?.workout && l?.snbt) both++;
  }

  const weeks = 20;
  const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - ((now.getDay() + 6) % 7));
  const start = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() - (weeks - 1) * 7);

  const selTasks = tasks.filter((t) => t.deadline.slice(0, 10) === sel);
  const selEvents = events
    .filter((ev) => ev.date === sel)
    .sort((a, b) => (a.time || "99:99").localeCompare(b.time || "99:99"));
  const selDate = new Date(`${sel}T00:00:00`);

  const addEvent = (e) => {
    e.preventDefault();
    if (!form.title.trim()) return;
    setEvents([
      ...events,
      {
        id: uid(),
        date: sel,
        time: form.time || undefined,
        title: form.title.trim(),
        note: form.note.trim() || undefined,
      },
    ]);
    setForm({ time: "", title: "", note: "" });
  };

  const handleAddHabit = async (e) => {
    e.preventDefault();
    if (!newHabit.trim()) return;
    try {
      await addHabit({ title: newHabit.trim(), category: "Umum", target_frequency: 1 });
      setNewHabit("");
    } catch {
      /* error ditampilkan oleh useHabits */
    }
  };

  return (
    <>
      <PageHeader title="Kalender progres" subtitle="Klik tanggal untuk check-in habit atau tambah jadwal & meeting." />

      <div className="grid gap-4 lg:grid-cols-3">
        <section className="card lg:col-span-2">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-xl font-semibold">{MONTHS[m]} {y}</h2>
            <div className="flex gap-1">
              <button type="button" className="btn btn-ghost px-2" onClick={() => move(-1)} aria-label="Bulan sebelumnya"><ChevronLeft size={18} /></button>
              <button type="button" className="btn btn-ghost" onClick={() => { setCursor(null); setSelected(null); }}>Hari ini</button>
              <button type="button" className="btn btn-ghost px-2" onClick={() => move(1)} aria-label="Bulan berikutnya"><ChevronRight size={18} /></button>
            </div>
          </div>

          <div className="grid grid-cols-7 gap-1.5 text-center text-xs text-muted">
            {WEEK.map((d) => <div key={d} className="pb-1">{d}</div>)}
            {cells.map((d, i) => {
              if (d === null) return <div key={`e${i}`} />;
              const key = dateKey(new Date(y, m, d));
              const st = statusOf(logs[key]);
              const hasEvent = events.some((ev) => ev.date === key);
              const hasTask = tasks.some((t) => t.deadline.slice(0, 10) === key && t.status !== "done");
              return (
                <button
                  type="button"
                  key={key}
                  onClick={() => setSelected(key)}
                  className={cn(
                    "relative flex aspect-square flex-col items-center justify-center rounded-xl text-sm font-semibold transition-shadow",
                    STATUS_CLASS[st],
                    key === todayKey && "ring-2 ring-ink ring-offset-2",
                    key === sel && "outline outline-2 outline-offset-2 outline-ink",
                  )}
                >
                  <span>{d}</span>
                  {(hasEvent || hasTask) && (
                    <span className="mt-0.5 flex gap-0.5">
                      {hasEvent && (
                        <span
                          className={cn(
                            "h-1.5 w-1.5 rounded-full",
                            st === "workout" || st === "snbt" ? "bg-white" : "bg-ink",
                          )}
                          title="Ada jadwal"
                        />
                      )}
                      {hasTask && (
                        <span
                          className="h-1.5 w-1.5 rounded-full bg-danger"
                          title="Ada deadline tugas"
                        />
                      )}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <ul className="mt-5 flex flex-wrap gap-x-4 gap-y-2 text-xs text-muted">
            {LEGEND.map((k) => (
              <li key={k} className="flex items-center gap-1.5">
                <span className={cn("h-3.5 w-3.5 rounded", STATUS_CLASS[k], k === "none" ? "border border-line" : "")} />
                {STATUS_LABEL[k]}
              </li>
            ))}
          </ul>
        </section>

        <div className="space-y-4">
          <section className="card">
            <h2 className="text-lg font-semibold">Habit hari ini</h2>
            <p className="mb-3 text-xs text-muted">Tersimpan langsung ke database backend Rust.</p>

            {hError && <p className="mb-2 text-xs text-danger">{hError}</p>}

            {hLoading ? (
              <p className="text-sm text-muted">Memuat habit...</p>
            ) : habits.length === 0 ? (
              <p className="text-sm text-muted">Belum ada habit terdaftar.</p>
            ) : (
              <ul className="space-y-2">
                {habits.map((h) => (
                  <li key={h.id} className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => checkinHabit(h.id)}
                      className={cn(
                        "btn flex-1 justify-between text-left text-xs",
                        h.completed_today ? "bg-leaf text-white" : "btn-ghost",
                      )}
                    >
                      <span className="truncate">{h.title}</span>
                      {h.completed_today && <Check size={14} />}
                    </button>
                    <button
                      type="button"
                      onClick={() => removeHabit(h.id)}
                      className="btn btn-danger px-2 py-2"
                      aria-label={`Hapus ${h.title}`}
                    >
                      <Trash2 size={14} />
                    </button>
                  </li>
                ))}
              </ul>
            )}

            <form onSubmit={handleAddHabit} className="mt-3 flex gap-2">
              <input
                className="input text-xs"
                placeholder="Tambah habit cepat..."
                value={newHabit}
                onChange={(e) => setNewHabit(e.target.value)}
              />
              <button type="submit" className="btn btn-primary px-3" disabled={!newHabit.trim()} aria-label="Tambah habit">
                <Plus size={15} />
              </button>
            </form>
          </section>

          <section className="card">
            <h2 className="text-lg font-semibold">
              {DAYS_LONG[selDate.getDay()]}, {selDate.getDate()} {MONTHS[selDate.getMonth()]} {selDate.getFullYear()}
            </h2>
            <div className="mt-3 grid gap-2">
              <button
                type="button"
                className={cn("btn", selLog.workout ? "bg-leaf text-white" : "btn-ghost")}
                onClick={() => update({ workout: !selLog.workout, rest: false })}
                aria-pressed={selLog.workout}
              >
                {selLog.workout ? "Workout selesai" : "Tandai workout"}
              </button>
              <button
                type="button"
                className={cn("btn", selLog.snbt ? "bg-sky text-white" : "btn-ghost")}
                onClick={() => update({ snbt: !selLog.snbt, rest: false })}
                aria-pressed={selLog.snbt}
              >
                {selLog.snbt ? "SNBT selesai" : "Tandai belajar SNBT"}
              </button>
              <button
                type="button"
                className={cn("btn", selLog.rest && !selLog.workout && !selLog.snbt ? "bg-rest" : "btn-ghost")}
                onClick={() => update({ rest: !selLog.rest, workout: false, snbt: false })}
                aria-pressed={!!selLog.rest}
              >
                Hari istirahat
              </button>
            </div>

            <h3 className="mb-2 mt-5 text-sm font-semibold">Jadwal &amp; agenda tanggal ini</h3>
            {selEvents.length === 0 ? (
              <p className="text-sm text-muted">Belum ada jadwal di tanggal ini.</p>
            ) : (
              <ul className="mb-3 space-y-1.5 text-sm">
                {selEvents.map((ev) => (
                  <li key={ev.id} className="flex items-start justify-between gap-2 rounded-lg bg-paper px-3 py-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        {ev.time && <span className="font-display text-xs font-bold tabular-nums text-sky">{ev.time}</span>}
                        <span className="font-medium">{ev.title}</span>
                      </div>
                      {ev.note && <p className="mt-0.5 text-xs text-muted">{ev.note}</p>}
                    </div>
                    <button
                      type="button"
                      className="btn btn-danger shrink-0 px-1.5 py-1"
                      onClick={() => setEvents(events.filter((x) => x.id !== ev.id))}
                      aria-label="Hapus jadwal"
                    >
                      <Trash2 size={13} />
                    </button>
                  </li>
                ))}
              </ul>
            )}

            <form onSubmit={addEvent} className="mt-2 space-y-2 rounded-xl border border-line bg-paper/50 p-3">
              <div className="grid grid-cols-3 gap-2">
                <input
                  type="time"
                  aria-label="Jam jadwal (opsional)"
                  className="input"
                  value={form.time}
                  onChange={(e) => setForm({ ...form, time: e.target.value })}
                />
                <input
                  className="input col-span-2"
                  aria-label="Nama jadwal atau meeting"
                  placeholder="mis. Meeting proyek"
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                />
              </div>
              <input
                className="input"
                aria-label="Catatan jadwal (opsional)"
                placeholder="Catatan / lokasi / link (opsional)"
                value={form.note}
                onChange={(e) => setForm({ ...form, note: e.target.value })}
              />
              <button className="btn btn-primary w-full py-1.5 text-xs" disabled={!form.title.trim()}>
                <CalendarPlus size={14} /> Tambah ke tanggal ini
              </button>
            </form>

            <h3 className="mb-2 mt-5 text-sm font-semibold">Deadline tanggal ini</h3>
            {selTasks.length === 0 ? (
              <p className="text-sm text-muted">Tidak ada deadline.</p>
            ) : (
              <ul className="space-y-1.5 text-sm">
                {selTasks.map((t) => (
                  <li key={t.id} className="flex justify-between gap-2 rounded-lg bg-paper px-3 py-1.5">
                    <span className={t.status === "done" ? "text-muted line-through" : ""}>{t.title}</span>
                    <span className="text-xs font-bold text-muted">{countdownLabel(daysLeft(t.deadline))}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="card">
            <h2 className="mb-3 text-lg font-semibold">Bulan ini</h2>
            <dl className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-xl bg-leaf/10 p-2"><dd className="font-display text-2xl font-bold">{w}</dd><dt className="text-xs text-muted">Workout</dt></div>
              <div className="rounded-xl bg-sky/10 p-2"><dd className="font-display text-2xl font-bold">{s}</dd><dt className="text-xs text-muted">SNBT</dt></div>
              <div className="rounded-xl bg-gold/20 p-2"><dd className="font-display text-2xl font-bold">{both}</dd><dt className="text-xs text-muted">Kombo</dt></div>
            </dl>
            <p className="mt-3 text-sm text-muted">Beruntun saat ini: <b className="text-ink">{streakOf(logs)} hari</b></p>
          </section>
        </div>
      </div>

      <section className="card mt-4">
        <h2 className="mb-3 text-lg font-semibold">20 minggu terakhir</h2>
        <div className="overflow-x-auto">
          <div className="flex w-max gap-1">
            {Array.from({ length: weeks }, (_, wk) => (
              <div key={wk} className="flex flex-col gap-1">
                {Array.from({ length: 7 }, (_, r) => {
                  const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + wk * 7 + r);
                  if (d > now) return <span key={r} className="h-4 w-4" />;
                  const key = dateKey(d);
                  return (
                    <span
                      key={r}
                      title={`${key} — ${STATUS_LABEL[statusOf(logs[key])]}`}
                      className={cn("h-4 w-4 rounded-[4px]", statusOf(logs[key]) === "none" ? "bg-line/60" : STATUS_CLASS[statusOf(logs[key])])}
                    />
                  );
                })}
              </div>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}
