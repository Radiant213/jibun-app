import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  Award, CalendarClock, CalendarDays, Check, CheckCircle2, ExternalLink, Flame, ListTodo,
  MapPin, Plus, RefreshCw, Snowflake, Sparkles, Target as TargetIcon, Timer, Trash2, Wallet, Zap,
} from "lucide-react";
import HealthQuickCard from "../components/HealthQuickCard";
import HomeResetCard from "../components/HomeResetCard";
import ProtocolCard from "../components/ProtocolCard";
import { Empty, PageHeader } from "../components/ui";
import { fetchCalendarToday, getStoredUser } from "../lib/api";
import { useHabits } from "../lib/useHabits";
import { useStore } from "../lib/useStore";
import {
  DAYS_LONG, MONTHS, cn, countdownLabel, dateKey, daysLeft, rupiah,
} from "../lib/utils";

const HABIT_CATEGORIES = ["Kesehatan", "Belajar", "Produktivitas", "Umum"];

function formatEventTime(start, end) {
  if (!start) return "Sepanjang hari";
  if (!start.includes("T")) return "Sepanjang hari";
  const fmt = (iso) =>
    new Date(iso).toLocaleTimeString("id-ID", {
      hour: "2-digit",
      minute: "2-digit",
      timeZone: "Asia/Jakarta",
    });
  return end?.includes("T") ? `${fmt(start)} – ${fmt(end)}` : fmt(start);
}

export default function DashboardPage() {
  const { habits, loading, error, reload, addHabit, removeHabit, checkinHabit } = useHabits();
  const [habitForm, setHabitForm] = useState({ title: "", category: "Kesehatan", target_frequency: "1" });
  const [submitting, setSubmitting] = useState(false);
  const [actionError, setActionError] = useState("");
  const [calendar, setCalendar] = useState({ connected: false, events: [] });
  const [calLoading, setCalLoading] = useState(true);
  const [userStats, setUserStats] = useState(() => getStoredUser() || {});

  useEffect(() => {
    const sync = () => setUserStats(getStoredUser() || {});
    window.addEventListener("jibun:profile-change", sync);
    return () => window.removeEventListener("jibun:profile-change", sync);
  }, []);

  const loadCalendar = useCallback(async () => {
    setCalLoading(true);
    try {
      const data = await fetchCalendarToday();
      setCalendar(data);
    } catch {
      setCalendar({ connected: false, events: [] });
    } finally {
      setCalLoading(false);
    }
  }, []);

  useEffect(() => {
    loadCalendar();
  }, [loadCalendar]);

  // TODO: connect to Rust API (tasks, finance, routines, goals, events masih pakai localStorage sementara)
  const [tasks, , r2] = useStore("tasks", []);
  const [tx, , r3] = useStore("tx", []);
  const [routines, , r4] = useStore("routines", []);
  const [goals, , r5] = useStore("goals", []);
  const [events, , r6] = useStore("events", []);

  if (!(r2 && r3 && r4 && r5 && r6)) return <div className="h-64" />;

  const now = new Date();
  const today = dateKey(now);

  const handleCreateHabit = async (e) => {
    e.preventDefault();
    if (!habitForm.title.trim() || submitting) return;
    setSubmitting(true);
    setActionError("");
    try {
      await addHabit({
        title: habitForm.title.trim(),
        category: habitForm.category,
        target_frequency: Number(habitForm.target_frequency) || 1,
      });
      setHabitForm({ ...habitForm, title: "" });
    } catch (err) {
      setActionError(err.message || "Gagal menambah habit.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleCheckin = async (id) => {
    setActionError("");
    try {
      await checkinHabit(id);
    } catch (err) {
      setActionError(err.message || "Gagal memperbarui check-in.");
    }
  };

  const handleDeleteHabit = async (e, id) => {
    e.stopPropagation();
    setActionError("");
    try {
      await removeHabit(id);
    } catch (err) {
      setActionError(err.message || "Gagal menghapus habit.");
    }
  };

  const doneCount = habits.filter((h) => h.completed_today).length;

  const month = today.slice(0, 7);
  const monthTx = tx.filter((t) => t.date.startsWith(month));
  const income = monthTx.filter((t) => t.type === "in").reduce((s, t) => s + t.amount, 0);
  const expense = monthTx.filter((t) => t.type === "out").reduce((s, t) => s + t.amount, 0);
  const todayExpense = tx.filter((t) => t.date === today && t.type === "out").reduce((s, t) => s + t.amount, 0);

  const urgent = tasks
    .filter((t) => t.status !== "done")
    .sort((a, b) => a.deadline.localeCompare(b.deadline))
    .slice(0, 3);

  const todays = routines
    .filter((r) => r.days.includes(now.getDay()))
    .map((r) => ({ id: r.id, time: r.time, title: r.title, isAgenda: false }))
    .concat(
      events
        .filter((ev) => ev.date === today)
        .map((ev) => ({ id: ev.id, time: ev.time || "", title: ev.title, isAgenda: true })),
    )
    .sort((a, b) => (a.time || "99:99").localeCompare(b.time || "99:99"));
  const hhmm = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
  const nextIdx = todays.findIndex((r) => r.time && r.time >= hhmm);

  return (
    <>
      <PageHeader
        title={`${DAYS_LONG[now.getDay()]}, ${now.getDate()} ${MONTHS[now.getMonth()]}`}
        subtitle="Ringkasan habit, aktivitas, dompet, dan targetmu hari ini di Jibun."
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Link to="/snbt" className="btn btn-ghost text-xs">
              <Timer size={14} className="text-pink-500" /> Mulai Fokus
            </Link>
            <Link to="/tasks" className="btn btn-ghost text-xs">
              <ListTodo size={14} className="text-amber-500" /> + Tugas
            </Link>
          </div>
        }
      />

      <div className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="card flex items-center gap-3 !p-3.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-pink-500/15 text-pink-600 dark:text-pink-300">
            <Zap size={18} />
          </span>
          <div>
            <p className="text-[11px] text-muted">Total XP</p>
            <p className="font-display text-lg font-bold">{userStats.total_xp ?? 0} XP</p>
          </div>
        </div>
        <div className="card flex items-center gap-3 !p-3.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-400/20 text-amber-600 dark:text-amber-300">
            <Flame size={18} />
          </span>
          <div>
            <p className="text-[11px] text-muted">Streak Aktif</p>
            <p className="font-display text-lg font-bold">{userStats.current_streak ?? 0} hari</p>
          </div>
        </div>
        <div className="card flex items-center gap-3 !p-3.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-500/15 text-indigo-600 dark:text-indigo-300">
            <Award size={18} />
          </span>
          <div>
            <p className="text-[11px] text-muted">Rekor Terlama</p>
            <p className="font-display text-lg font-bold">{userStats.longest_streak ?? 0} hari</p>
          </div>
        </div>
        <div className="card flex items-center gap-3 !p-3.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-sky/15 text-sky">
            <Snowflake size={18} />
          </span>
          <div>
            <p className="text-[11px] text-muted">Streak Freeze</p>
            <p className="font-display text-lg font-bold">{userStats.streak_freezes ?? 1}</p>
          </div>
        </div>
      </div>

      <div className="grid gap-5 md:grid-cols-6">
        {/* Check-in Habit (Backend Rust) */}
        <section className="card relative overflow-hidden md:col-span-4">
          <div className="pointer-events-none absolute -right-12 -top-12 h-40 w-40 rounded-full bg-gradient-to-br from-pink-400/15 to-amber-300/20 blur-2xl" />
          <div className="relative mb-4 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <span className="flex h-9 w-9 items-center justify-center rounded-2xl bg-gradient-to-br from-pink-500/15 to-amber-400/20 text-pink-600 dark:text-pink-300">
                <Sparkles size={18} />
              </span>
              <div>
                <h2 className="text-lg font-semibold leading-tight">Check-in hari ini</h2>
                <p className="text-xs text-muted">Jaga konsistensi harianmu</p>
              </div>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-300/60 bg-amber-100/90 px-3 py-1 text-xs font-semibold text-amber-800 shadow-sm dark:border-amber-500/30 dark:bg-amber-500/20 dark:text-amber-300">
              <Flame size={14} className={doneCount ? "text-amber-500" : ""} />
              {doneCount} / {habits.length} selesai
            </span>
          </div>

          <form onSubmit={handleCreateHabit} className="relative mb-4 grid gap-2 sm:grid-cols-6">
            <input
              className="input sm:col-span-3"
              placeholder="Tambah habit baru (mis. Olahraga 30 mnt)"
              value={habitForm.title}
              onChange={(e) => setHabitForm({ ...habitForm, title: e.target.value })}
            />
            <select
              className="input sm:col-span-2"
              aria-label="Kategori habit"
              value={habitForm.category}
              onChange={(e) => setHabitForm({ ...habitForm, category: e.target.value })}
            >
              {HABIT_CATEGORIES.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
            <button
              type="submit"
              className="btn btn-primary sm:col-span-1"
              disabled={!habitForm.title.trim() || submitting}
            >
              <Plus size={16} /> Tambah
            </button>
          </form>

          {(error || actionError) && (
            <div className="mb-3 flex items-center justify-between gap-2 rounded-xl border border-danger/30 bg-danger/10 px-3 py-2 text-xs text-danger">
              <span>{actionError || error}</span>
              <button type="button" onClick={reload} className="inline-flex items-center gap-1 font-semibold underline">
                <RefreshCw size={12} /> Coba lagi
              </button>
            </div>
          )}

          {loading ? (
            <p className="py-8 text-center text-sm text-muted">Memuat habit dari backend Rust...</p>
          ) : habits.length === 0 ? (
            <Empty>Belum ada habit. Tambahkan habit pertamamu di atas!</Empty>
          ) : (
            <div className="relative grid gap-3 sm:grid-cols-2">
              {habits.map((h) => (
                <div
                  key={h.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => handleToggleCheckin(h.id)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      handleToggleCheckin(h.id);
                    }
                  }}
                  aria-pressed={h.completed_today}
                  className={cn(
                    "flex cursor-pointer flex-col justify-between rounded-2xl border p-4 text-left transition-all duration-200 hover:-translate-y-0.5 active:scale-[0.98]",
                    h.completed_today
                      ? "border-emerald-400/40 bg-gradient-to-br from-emerald-500 to-teal-500 text-white shadow-lg shadow-emerald-500/25"
                      : "border-line bg-paper/70 hover:border-pink-300 hover:bg-surface hover:shadow-md",
                  )}
                >
                  <div className="flex items-start justify-between gap-2">
                    <span
                      className={cn(
                        "rounded-full px-2.5 py-0.5 text-[11px] font-semibold",
                        h.completed_today ? "bg-white/20 text-white" : "bg-pink-500/10 text-pink-600 dark:text-pink-300",
                      )}
                    >
                      {h.category}
                    </span>
                    <div className="flex items-center gap-1.5">
                      {h.completed_today && <Check size={18} />}
                      <button
                        type="button"
                        onClick={(e) => handleDeleteHabit(e, h.id)}
                        aria-label={`Hapus habit ${h.title}`}
                        className={cn(
                          "rounded-lg p-1 transition-colors",
                          h.completed_today
                            ? "text-white/80 hover:bg-white/20 hover:text-white"
                            : "text-muted hover:bg-danger/10 hover:text-danger",
                        )}
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                  <div className="mt-4">
                    <p className="font-display text-lg font-semibold leading-snug">{h.title}</p>
                    <p className={cn("mt-0.5 text-xs", h.completed_today ? "text-white/85" : "text-muted")}>
                      {h.completed_today ? "Selesai hari ini" : `Target ${h.target_frequency}x / hari`}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}

          {habits.length > 0 && doneCount === habits.length && (
            <p className="mt-3 flex items-center gap-2 rounded-xl border border-amber-300/60 bg-gradient-to-r from-pink-500/15 to-amber-400/25 px-4 py-2 text-sm font-semibold">
              <CheckCircle2 size={16} className="text-leaf" /> Mantap! Semua habit hari ini sudah selesai.
            </p>
          )}

          <div className="mt-4 flex items-center justify-end">
            <Link to="/calendar" className="text-sm font-medium text-muted underline underline-offset-4 hover:text-ink">
              Buka kalender
            </Link>
          </div>
        </section>

        {/* Dompet */}
        <section className="card relative overflow-hidden md:col-span-2">
          <div className="pointer-events-none absolute -bottom-10 -right-10 h-32 w-32 rounded-full bg-amber-400/15 blur-2xl" />
          <div className="mb-3 flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-2xl bg-amber-400/15 text-amber-600 dark:text-amber-300">
              <Wallet size={18} />
            </span>
            <h2 className="text-lg font-semibold">Dompet bulan ini</h2>
          </div>
          <p className="text-xs text-muted">Sisa saldo</p>
          <p className={cn("font-display text-3xl font-bold tracking-tight", income - expense < 0 && "text-danger")}>
            {rupiah(income - expense)}
          </p>
          <dl className="mt-4 space-y-2 rounded-2xl bg-paper/70 p-3 text-sm">
            <div className="flex justify-between"><dt className="text-muted">Pemasukan</dt><dd className="font-medium text-leaf">{rupiah(income)}</dd></div>
            <div className="flex justify-between"><dt className="text-muted">Pengeluaran</dt><dd className="font-medium text-danger">{rupiah(expense)}</dd></div>
            <div className="flex justify-between border-t border-line pt-2"><dt className="text-muted">Keluar hari ini</dt><dd className="font-semibold">{rupiah(todayExpense)}</dd></div>
          </dl>
          <Link to="/finance" className="btn btn-ghost mt-4 w-full">Catat transaksi</Link>
        </section>

        <ProtocolCard />
        <HomeResetCard />
        <HealthQuickCard />

        {/* Agenda Hari Ini (Google Calendar) */}
        <section className="card md:col-span-6">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <span className="flex h-9 w-9 items-center justify-center rounded-2xl bg-indigo-500/15 text-indigo-600 dark:text-indigo-300">
                <CalendarDays size={18} />
              </span>
              <div>
                <h2 className="text-lg font-semibold leading-tight">Agenda Hari Ini</h2>
                <p className="text-xs text-muted">Sinkronisasi Google Calendar (WIB)</p>
              </div>
            </div>
            <button type="button" onClick={loadCalendar} className="btn btn-ghost px-3 py-1.5 text-xs">
              <RefreshCw size={13} className={calLoading ? "animate-spin" : ""} /> Segarkan
            </button>
          </div>
          {calLoading ? (
            <p className="py-4 text-sm text-muted">Memuat agenda Google Calendar...</p>
          ) : !calendar.connected ? (
            <Empty>
              Google Calendar belum terhubung. Masuk menggunakan tombol <b>Lanjutkan dengan Google</b> untuk melihat agendamu hari ini.
            </Empty>
          ) : calendar.events.length === 0 ? (
            <Empty>Tidak ada agenda Google Calendar hari ini.</Empty>
          ) : (
            <ul className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
              {calendar.events.map((ev) => (
                <li key={ev.id} className="flex flex-col justify-between rounded-2xl border border-line bg-paper/70 p-3.5">
                  <div>
                    <p className="text-xs font-semibold text-sky">{formatEventTime(ev.start, ev.end)}</p>
                    <p className="mt-1 font-medium text-ink">{ev.summary}</p>
                    {ev.location && (
                      <p className="mt-1 flex items-center gap-1 text-xs text-muted">
                        <MapPin size={12} /> <span className="truncate">{ev.location}</span>
                      </p>
                    )}
                  </div>
                  {ev.html_link && (
                    <a
                      href={ev.html_link}
                      target="_blank"
                      rel="noreferrer"
                      className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-pink-600 hover:underline dark:text-pink-400"
                    >
                      Buka di Calendar <ExternalLink size={11} />
                    </a>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Jadwal */}
        <section className="card md:col-span-2">
          <div className="mb-3 flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-2xl bg-pink-500/15 text-pink-600 dark:text-pink-300">
              <CalendarClock size={18} />
            </span>
            <h2 className="text-lg font-semibold">Jadwal hari ini</h2>
          </div>
          {todays.length === 0 ? (
            <Empty>Belum ada jadwal. <Link to="/schedule" className="underline">Tambah rutinitas</Link></Empty>
          ) : (
            <ol className="space-y-2">
              {todays.map((r, i) => (
                <li
                  key={r.id}
                  className={cn(
                    "flex items-center justify-between gap-3 rounded-xl px-3 py-2 text-sm",
                    i === nextIdx
                      ? "bg-gradient-to-r from-pink-500 to-rose-500 text-white shadow-sm shadow-pink-500/20"
                      : r.time && r.time < hhmm
                        ? "text-muted line-through"
                        : "bg-paper",
                  )}
                >
                  <div className="flex items-center gap-3">
                    <span className="w-12 font-semibold tabular-nums">{r.time || "—"}</span>
                    <span>{r.title}</span>
                  </div>
                  {r.isAgenda && (
                    <span className={cn("rounded-full px-2 py-0.5 text-[10px] font-semibold", i === nextIdx ? "bg-white/20 text-white" : "bg-sky/15 text-sky")}>
                      Agenda
                    </span>
                  )}
                </li>
              ))}
            </ol>
          )}
        </section>

        {/* Tugas mepet */}
        <section className="card md:col-span-2">
          <div className="mb-3 flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-2xl bg-rose-500/15 text-rose-600 dark:text-rose-300">
              <ListTodo size={18} />
            </span>
            <h2 className="text-lg font-semibold">Tugas paling mepet</h2>
          </div>
          {urgent.length === 0 ? (
            <Empty>Tidak ada tugas aktif. <Link to="/tasks" className="underline">Tambah tugas</Link></Empty>
          ) : (
            <ul className="space-y-2">
              {urgent.map((t) => {
                const n = daysLeft(t.deadline);
                return (
                  <li key={t.id} className="rounded-xl bg-paper px-3 py-2">
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-sm font-medium">{t.title}</span>
                      <span className={cn("shrink-0 text-xs font-bold", n <= 1 ? "text-danger" : "text-muted")}>
                        {countdownLabel(n)}
                      </span>
                    </div>
                    <span className="text-xs text-muted">{t.category}</span>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {/* Target */}
        <section className="card md:col-span-2">
          <div className="mb-3 flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-2xl bg-amber-400/20 text-amber-600 dark:text-amber-300">
              <TargetIcon size={18} />
            </span>
            <h2 className="text-lg font-semibold">Target tahunan</h2>
          </div>
          {goals.length === 0 ? (
            <Empty>Belum ada target. <Link to="/goals" className="underline">Buat target</Link></Empty>
          ) : (
            <ul className="space-y-3">
              {goals.slice(0, 4).map((g) => (
                <li key={g.id}>
                  <div className="mb-1 flex justify-between gap-2 text-sm">
                    <span className="font-medium">{g.title}</span>
                    <span className="tabular-nums text-muted">{g.progress}%</span>
                  </div>
                  <div className="h-2.5 rounded-full bg-paper">
                    <div className="h-2.5 rounded-full bg-gradient-to-r from-pink-500 to-amber-400" style={{ width: `${g.progress}%` }} />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </>
  );
}
