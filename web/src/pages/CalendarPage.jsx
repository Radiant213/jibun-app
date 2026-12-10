import { useCallback, useEffect, useState } from "react";
import { useGoogleLogin } from "@react-oauth/google";
import {
  CalendarPlus, Check, ChevronLeft, ChevronRight, ExternalLink,
  Link2, Plus, RefreshCw, Trash2,
} from "lucide-react";
import { Empty, PageHeader } from "../components/ui";
import {
  connectGoogleCalendar, createSchedule, deleteSchedule,
  fetchCalendarEvents, fetchTasks,
} from "../lib/api";
import { useAuth } from "../lib/AuthContext";
import { useHabits } from "../lib/useHabits";
import {
  DAYS_LONG, MONTHS, cn, countdownLabel, dateKey, daysLeft, pad,
} from "../lib/utils";

const WEEK = ["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"];

export default function CalendarPage() {
  const { user, refreshUser } = useAuth();
  const { habits, loading: hLoading, addHabit, removeHabit, checkinHabit } = useHabits();
  const [newHabit, setNewHabit] = useState("");

  const [cursor, setCursor] = useState(null);
  const [selected, setSelected] = useState(null);
  const [events, setEvents] = useState([]);
  const [tasks, setTasks] = useState([]);
  const [calLoading, setCalLoading] = useState(true);
  const [calError, setCalError] = useState("");
  const [connecting, setConnecting] = useState(false);

  const [form, setForm] = useState({ title: "", start_time: "", end_time: "", location_or_note: "" });

  const now = new Date();
  const todayKey = dateKey(now);
  const { y, m } = cursor ?? { y: now.getFullYear(), m: now.getMonth() };
  const sel = selected ?? todayKey;

  const total = new Date(y, m + 1, 0).getDate();
  const monthStart = `${y}-${pad(m + 1)}-01`;
  const monthEnd = `${y}-${pad(m + 1)}-${pad(total)}`;

  const loadMonthData = useCallback(async () => {
    setCalLoading(true);
    setCalError("");
    try {
      const [calRes, taskRes] = await Promise.all([
        fetchCalendarEvents(monthStart, monthEnd),
        fetchTasks(),
      ]);
      setEvents(calRes?.events || []);
      setTasks(Array.isArray(taskRes) ? taskRes : []);
    } catch (err) {
      setCalError(err.message || "Gagal memuat kalender.");
    } finally {
      setCalLoading(false);
    }
  }, [monthStart, monthEnd]);

  useEffect(() => {
    loadMonthData();
  }, [loadMonthData]);

  const googleConnect = useGoogleLogin({
    flow: "auth-code",
    scope: "openid email profile https://www.googleapis.com/auth/calendar.events",
    onSuccess: async (codeResponse) => {
      setConnecting(true);
      setCalError("");
      try {
        await connectGoogleCalendar(codeResponse.code);
        await refreshUser();
        await loadMonthData();
      } catch (err) {
        setCalError(err.message || "Gagal menghubungkan Google Calendar.");
      } finally {
        setConnecting(false);
      }
    },
    onError: () => setCalError("Otorisasi Google Calendar dibatalkan."),
  });

  const offset = (new Date(y, m, 1).getDay() + 6) % 7;
  const cells = [
    ...Array(offset).fill(null),
    ...Array.from({ length: total }, (_, i) => i + 1),
  ];

  const move = (delta) => {
    const d = new Date(y, m + delta, 1);
    setCursor({ y: d.getFullYear(), m: d.getMonth() });
  };

  const selEvents = events.filter((ev) => ev.date === sel);
  const selTasks = tasks.filter((t) => t.due_date === sel);
  const selDate = new Date(`${sel}T00:00:00`);

  const addLocalSchedule = async (e) => {
    e.preventDefault();
    if (!form.title.trim()) return;
    setCalError("");
    try {
      await createSchedule({
        title: form.title.trim(),
        event_date: sel,
        start_time: form.start_time || null,
        end_time: form.end_time || null,
        location_or_note: form.location_or_note.trim(),
      });
      setForm({ title: "", start_time: "", end_time: "", location_or_note: "" });
      await loadMonthData();
    } catch (err) {
      setCalError(err.message || "Gagal menambah jadwal.");
    }
  };

  const handleDeleteSchedule = async (id) => {
    setCalError("");
    try {
      await deleteSchedule(id);
      await loadMonthData();
    } catch (err) {
      setCalError(err.message || "Gagal menghapus jadwal.");
    }
  };

  const handleAddHabit = async (e) => {
    e.preventDefault();
    if (!newHabit.trim()) return;
    await addHabit({ title: newHabit.trim(), category: "Umum", target_frequency: 1 });
    setNewHabit("");
  };

  return (
    <>
      <PageHeader
        title="Kalender & Jadwal"
        subtitle="Kelola jadwal lokal, deadline tugas, dan sinkronisasi Google Calendar dalam satu tempat."
      />

      {/* Bar Status Koneksi Google Calendar */}
      <section className="card mb-4 flex flex-wrap items-center justify-between gap-3 !p-4">
        <div className="flex items-center gap-3">
          <span
            className={cn(
              "flex h-9 w-9 items-center justify-center rounded-xl",
              user?.google_connected
                ? "bg-leaf/15 text-leaf"
                : "bg-amber-400/20 text-amber-600 dark:text-amber-300",
            )}
          >
            <Link2 size={18} />
          </span>
          <div>
            <p className="text-sm font-semibold">
              {user?.google_connected ? "Google Calendar Terhubung" : "Google Calendar Belum Terhubung"}
            </p>
            <p className="text-xs text-muted">
              {user?.google_connected
                ? `Akun tersambung: ${user.google_email || user.email}`
                : "Hubungkan akun Google agar agenda kalender pribadimu tampil di sini."}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {user?.google_connected ? (
            <>
              <button
                type="button"
                onClick={() => googleConnect()}
                disabled={connecting}
                className="btn btn-ghost text-xs"
              >
                {connecting ? "Menghubungkan..." : "Hubungkan Ulang Google (Izin 2 Arah)"}
              </button>
              <button
                type="button"
                onClick={loadMonthData}
                disabled={calLoading}
                className="btn btn-primary text-xs"
              >
                <RefreshCw size={14} className={calLoading ? "animate-spin" : ""} /> Sinkronkan
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => googleConnect()}
              disabled={connecting}
              className="btn btn-primary text-xs"
            >
              {connecting ? "Menghubungkan..." : "Hubungkan Google Calendar"}
            </button>
          )}
        </div>
      </section>

      {calError && (
        <div className="mb-4 rounded-2xl border border-danger/30 bg-danger/10 px-4 py-3 text-xs text-danger">
          {calError}
        </div>
      )}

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
              const dayEvents = events.filter((ev) => ev.date === key);
              const hasLocal = dayEvents.some((ev) => ev.source === "local");
              const hasGoogle = dayEvents.some((ev) => ev.source === "google");
              const hasTask = tasks.some((t) => t.due_date === key && !t.is_completed);

              return (
                <button
                  type="button"
                  key={key}
                  onClick={() => setSelected(key)}
                  className={cn(
                    "relative flex aspect-square flex-col items-center justify-center rounded-xl bg-paper/80 text-sm font-semibold text-ink transition-all hover:bg-orange-50 dark:hover:bg-orange-950/25",
                    key === todayKey && "ring-2 ring-brand ring-offset-2",
                    key === sel && "bg-gradient-to-br from-brand/20 to-gold/25 outline outline-2 outline-offset-2 outline-ink",
                  )}
                >
                  <span>{d}</span>
                  {(hasLocal || hasGoogle || hasTask) && (
                    <span className="mt-1 flex gap-1">
                      {hasLocal && <span className="h-1.5 w-1.5 rounded-full bg-brand" title="Jadwal Lokal" />}
                      {hasGoogle && <span className="h-1.5 w-1.5 rounded-full bg-sky" title="Google Calendar" />}
                      {hasTask && <span className="h-1.5 w-1.5 rounded-full bg-danger" title="Deadline Tugas" />}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <ul className="mt-5 flex flex-wrap gap-x-4 gap-y-2 text-xs text-muted">
            <li className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-brand" /> Jadwal Lokal
            </li>
            <li className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-sky" /> Google Calendar
            </li>
            <li className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-danger" /> Deadline Tugas
            </li>
          </ul>
        </section>

        <div className="space-y-4">
          <section className="card">
            <h2 className="text-lg font-semibold">
              {DAYS_LONG[selDate.getDay()]}, {selDate.getDate()} {MONTHS[selDate.getMonth()]} {selDate.getFullYear()}
            </h2>

            <h3 className="mb-2 mt-4 text-sm font-semibold">Agenda &amp; Jadwal</h3>
            {selEvents.length === 0 ? (
              <Empty>Belum ada jadwal di tanggal ini.</Empty>
            ) : (
              <ul className="mb-3 space-y-2 text-sm">
                {selEvents.map((ev) => (
                  <li key={`${ev.source}-${ev.id}`} className="flex items-start justify-between gap-2 rounded-xl border border-line bg-paper/70 px-3 py-2.5">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={cn(
                            "rounded-full px-2 py-0.5 text-[10px] font-semibold",
                            ev.source === "google"
                              ? "bg-sky/15 text-sky"
                              : ev.google_synced
                                ? "bg-leaf/15 text-leaf"
                                : "bg-brand/15 text-brand dark:text-coral",
                          )}
                        >
                          {ev.source === "google"
                            ? "Google"
                            : ev.google_synced
                              ? "Tersinkron Google"
                              : "Lokal"}
                        </span>
                        {ev.start_time && (
                          <span className="font-display text-xs font-bold tabular-nums text-muted">
                            {ev.start_time}{ev.end_time ? `–${ev.end_time}` : ""}
                          </span>
                        )}
                      </div>
                      <p className="mt-1 font-medium">{ev.title}</p>
                      {ev.location_or_note && <p className="mt-0.5 text-xs text-muted">{ev.location_or_note}</p>}
                      {ev.html_link && (
                        <a
                          href={ev.html_link}
                          target="_blank"
                          rel="noreferrer"
                          className="mt-1 inline-flex items-center gap-1 text-[11px] font-medium text-sky hover:underline"
                        >
                          Buka di Google Calendar <ExternalLink size={10} />
                        </a>
                      )}
                    </div>
                    {ev.source === "local" && (
                      <button
                        type="button"
                        className="btn btn-danger shrink-0 px-1.5 py-1"
                        onClick={() => handleDeleteSchedule(ev.id)}
                        aria-label="Hapus jadwal"
                      >
                        <Trash2 size={13} />
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            )}

            <form onSubmit={addLocalSchedule} className="mt-3 space-y-2 rounded-xl border border-line bg-paper/50 p-3">
              <p className="text-xs font-semibold text-muted">Tambah Jadwal Lokal</p>
              <input
                className="input text-xs"
                placeholder="Nama jadwal / agenda"
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="time"
                  aria-label="Jam mulai"
                  className="input text-xs"
                  value={form.start_time}
                  onChange={(e) => setForm({ ...form, start_time: e.target.value })}
                />
                <input
                  type="time"
                  aria-label="Jam selesai"
                  className="input text-xs"
                  value={form.end_time}
                  onChange={(e) => setForm({ ...form, end_time: e.target.value })}
                />
              </div>
              <input
                className="input text-xs"
                placeholder="Lokasi / catatan (opsional)"
                value={form.location_or_note}
                onChange={(e) => setForm({ ...form, location_or_note: e.target.value })}
              />
              <button type="submit" className="btn btn-primary w-full py-1.5 text-xs" disabled={!form.title.trim()}>
                <CalendarPlus size={14} /> Simpan ke Tanggal Ini
              </button>
            </form>

            <h3 className="mb-2 mt-5 text-sm font-semibold">Deadline Tugas</h3>
            {selTasks.length === 0 ? (
              <p className="text-xs text-muted">Tidak ada deadline tugas di tanggal ini.</p>
            ) : (
              <ul className="space-y-1.5 text-xs">
                {selTasks.map((t) => (
                  <li key={t.id} className="flex justify-between gap-2 rounded-lg bg-paper px-3 py-2">
                    <span className={t.is_completed ? "text-muted line-through" : "font-medium"}>{t.title}</span>
                    {t.due_date && (
                      <span className="font-bold text-muted">{countdownLabel(daysLeft(t.due_date))}</span>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="card">
            <h2 className="text-lg font-semibold">Habit Hari Ini</h2>
            <p className="mb-3 text-xs text-muted">Check-in habit (+15 XP)</p>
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
        </div>
      </div>
    </>
  );
}
