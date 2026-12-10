import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  Award, CalendarClock, CalendarDays, Check, CheckCircle2, ExternalLink, Flame, ListTodo,
  MapPin, Plus, RefreshCw, Snowflake, Sparkles, Target as TargetIcon, Timer, Trash2, Wallet, Zap,
} from "lucide-react";
import CustomSelect from "../components/CustomSelect";
import HealthQuickCard from "../components/HealthQuickCard";
import HomeResetCard from "../components/HomeResetCard";
import ProtocolCard from "../components/ProtocolCard";
import UserAvatar from "../components/UserAvatar";
import { Empty, PageHeader } from "../components/ui";
import {
  fetchCalendarEvents, fetchGoals, fetchTasks, fetchTransactions,
} from "../lib/api";
import { useAuth } from "../lib/AuthContext";
import { useHabits } from "../lib/useHabits";
import {
  DAYS_LONG, MONTHS, cn, countdownLabel, dateKey, daysLeft, rupiah,
} from "../lib/utils";

const HABIT_CATEGORIES = ["Kesehatan", "Belajar", "Produktivitas", "Umum"];

function formatEventTime(ev) {
  if (ev.source === "local") {
    if (!ev.start_time) return "Sepanjang hari";
    return ev.end_time ? `${ev.start_time} – ${ev.end_time}` : ev.start_time;
  }
  if (!ev.start || !ev.start.includes("T")) return "Sepanjang hari";
  const fmt = (iso) =>
    new Date(iso).toLocaleTimeString("id-ID", {
      hour: "2-digit",
      minute: "2-digit",
      timeZone: "Asia/Jakarta",
    });
  return ev.end?.includes("T") ? `${fmt(ev.start)} – ${fmt(ev.end)}` : fmt(ev.start);
}

export default function DashboardPage() {
  const { user } = useAuth();
  const { habits, loading, error, reload, addHabit, removeHabit, checkinHabit } = useHabits();
  const [habitForm, setHabitForm] = useState({ title: "", category: "Kesehatan", target_frequency: "1" });
  const [submitting, setSubmitting] = useState(false);
  const [actionError, setActionError] = useState("");

  const [calendar, setCalendar] = useState({ google_connected: false, events: [] });
  const [calLoading, setCalLoading] = useState(true);
  const [tasks, setTasks] = useState([]);
  const [tx, setTx] = useState([]);
  const [goals, setGoals] = useState([]);

  const now = new Date();
  const today = dateKey(now);
  const currentMonth = today.slice(0, 7);

  const loadSummary = useCallback(async () => {
    setCalLoading(true);
    try {
      const [calRes, taskRes, txRes, goalRes] = await Promise.all([
        fetchCalendarEvents(today, today),
        fetchTasks(),
        fetchTransactions(currentMonth),
        fetchGoals(),
      ]);
      setCalendar(calRes);
      setTasks(Array.isArray(taskRes) ? taskRes : []);
      setTx(Array.isArray(txRes) ? txRes : []);
      setGoals(Array.isArray(goalRes) ? goalRes : []);
    } catch {
      /* ditangani per widget */
    } finally {
      setCalLoading(false);
    }
  }, [today, currentMonth]);

  useEffect(() => {
    loadSummary();
  }, [loadSummary]);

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

  const income = tx.filter((t) => t.tx_type === "income").reduce((s, t) => s + t.amount, 0);
  const expense = tx.filter((t) => t.tx_type === "expense").reduce((s, t) => s + t.amount, 0);
  const todayExpense = tx
    .filter((t) => t.tx_date === today && t.tx_type === "expense")
    .reduce((s, t) => s + t.amount, 0);

  const urgent = tasks
    .filter((t) => !t.is_completed)
    .sort((a, b) => (a.due_date || "9999-12-31").localeCompare(b.due_date || "9999-12-31"))
    .slice(0, 3);

  const localTodays = calendar.events.filter((ev) => ev.source === "local");
  const googleTodays = calendar.events.filter((ev) => ev.source === "google");

  return (
    <>
      <PageHeader
        title={`${DAYS_LONG[now.getDay()]}, ${now.getDate()} ${MONTHS[now.getMonth()]}`}
        subtitle="Ringkasan habit, aktivitas, dompet, dan targetmu hari ini di Jibun."
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Link to="/focus" className="btn btn-ghost text-xs">
              <Timer size={14} className="text-brand" /> Mulai Fokus
            </Link>
            <Link to="/tasks" className="btn btn-ghost text-xs">
              <ListTodo size={14} className="text-amber-500" /> + Tugas
            </Link>
            <Link to="/settings" className="btn btn-ghost !py-1.5 !pl-1.5 !pr-3 text-xs">
              <UserAvatar name={user?.name || "P"} avatarUrl={user?.avatar_url} size="xs" />
              <span className="max-w-[110px] truncate">{user?.name || "Profil"}</span>
            </Link>
          </div>
        }
      />

      <div className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="card flex items-center gap-3 !p-3.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand/15 text-brand dark:text-coral">
            <Zap size={18} />
          </span>
          <div>
            <p className="text-[11px] text-muted">Total XP</p>
            <p className="font-display text-lg font-bold">{user?.total_xp ?? 0} XP</p>
          </div>
        </div>
        <div className="card flex items-center gap-3 !p-3.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-400/20 text-amber-600 dark:text-amber-300">
            <Flame size={18} />
          </span>
          <div>
            <p className="text-[11px] text-muted">Streak Aktif</p>
            <p className="font-display text-lg font-bold">{user?.current_streak ?? 0} hari</p>
          </div>
        </div>
        <div className="card flex items-center gap-3 !p-3.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-500/15 text-indigo-600 dark:text-indigo-300">
            <Award size={18} />
          </span>
          <div>
            <p className="text-[11px] text-muted">Rekor Terlama</p>
            <p className="font-display text-lg font-bold">{user?.longest_streak ?? 0} hari</p>
          </div>
        </div>
        <div className="card flex items-center gap-3 !p-3.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-sky/15 text-sky">
            <Snowflake size={18} />
          </span>
          <div>
            <p className="text-[11px] text-muted">Streak Freeze</p>
            <p className="font-display text-lg font-bold">{user?.streak_freezes ?? 1}</p>
          </div>
        </div>
      </div>

      <div className="grid gap-5 md:grid-cols-6">
        {/* Check-in Habit */}
        <section className="card relative overflow-hidden md:col-span-4">
          <div className="pointer-events-none absolute -right-12 -top-12 h-40 w-40 rounded-full bg-gradient-to-br from-brand/15 to-gold/20 blur-2xl" />
          <div className="relative mb-4 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <span className="flex h-9 w-9 items-center justify-center rounded-2xl bg-gradient-to-br from-brand/15 to-gold/20 text-brand dark:text-coral">
                <Sparkles size={18} />
              </span>
              <div>
                <h2 className="text-lg font-semibold leading-tight">Check-in hari ini</h2>
                <p className="text-xs text-muted">Jaga konsistensi harianmu (+15 XP)</p>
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
            <CustomSelect
              className="sm:col-span-2"
              ariaLabel="Kategori habit"
              value={habitForm.category}
              options={HABIT_CATEGORIES}
              onChange={(val) => setHabitForm({ ...habitForm, category: val })}
            />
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
            <p className="py-8 text-center text-sm text-muted">Memuat habit...</p>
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
                      : "border-line bg-paper/70 hover:border-coral hover:bg-surface hover:shadow-md",
                  )}
                >
                  <div className="flex items-start justify-between gap-2">
                    <span
                      className={cn(
                        "rounded-full px-2.5 py-0.5 text-[11px] font-semibold",
                        h.completed_today ? "bg-white/20 text-white" : "bg-brand/10 text-brand dark:text-coral",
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
            <p className="mt-3 flex items-center gap-2 rounded-xl border border-amber-300/60 bg-gradient-to-r from-brand/10 to-gold/20 px-4 py-2 text-sm font-semibold">
              <CheckCircle2 size={16} className="text-leaf" /> Mantap! Semua habit hari ini sudah selesai.
            </p>
          )}

          <div className="mt-4 flex items-center justify-end">
            <Link to="/calendar" className="text-sm font-medium text-muted underline underline-offset-4 hover:text-ink">
              Buka kalender &amp; jadwal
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

        {/* Agenda Hari Ini (Google Calendar + Jadwal Lokal) */}
        <section className="card md:col-span-6">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <span className="flex h-9 w-9 items-center justify-center rounded-2xl bg-indigo-500/15 text-indigo-600 dark:text-indigo-300">
                <CalendarDays size={18} />
              </span>
              <div>
                <h2 className="text-lg font-semibold leading-tight">Agenda Hari Ini</h2>
                <p className="text-xs text-muted">
                  Jadwal lokal &amp; {calendar.google_connected ? "Google Calendar terhubung" : "Google Calendar belum terhubung"}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Link to="/calendar" className="btn btn-ghost px-3 py-1.5 text-xs">Kelola Jadwal</Link>
              <button type="button" onClick={loadSummary} className="btn btn-ghost px-3 py-1.5 text-xs">
                <RefreshCw size={13} className={calLoading ? "animate-spin" : ""} /> Segarkan
              </button>
            </div>
          </div>
          {calLoading ? (
            <p className="py-4 text-sm text-muted">Memuat agenda hari ini...</p>
          ) : calendar.events.length === 0 ? (
            <Empty>
              Belum ada agenda hari ini.{" "}
              {!calendar.google_connected && (
                <Link to="/calendar" className="underline">Hubungkan Google Calendar atau tambah jadwal</Link>
              )}
            </Empty>
          ) : (
            <ul className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
              {[...localTodays, ...googleTodays].map((ev) => (
                <li key={`${ev.source}-${ev.id}`} className="flex flex-col justify-between rounded-2xl border border-line bg-paper/70 p-3.5">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-semibold text-sky">{formatEventTime(ev)}</p>
                      <span
                        className={cn(
                          "rounded-full px-2 py-0.5 text-[10px] font-semibold",
                          ev.source === "google"
                            ? "bg-indigo-500/15 text-indigo-600 dark:text-indigo-300"
                            : "bg-brand/15 text-brand dark:text-coral",
                        )}
                      >
                        {ev.source === "google" ? "Google" : "Lokal"}
                      </span>
                    </div>
                    <p className="mt-1 font-medium text-ink">{ev.title}</p>
                    {ev.location_or_note && (
                      <p className="mt-1 flex items-center gap-1 text-xs text-muted">
                        <MapPin size={12} /> <span className="truncate">{ev.location_or_note}</span>
                      </p>
                    )}
                  </div>
                  {ev.html_link && (
                    <a
                      href={ev.html_link}
                      target="_blank"
                      rel="noreferrer"
                      className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-brand hover:underline dark:text-coral"
                    >
                      Buka di Calendar <ExternalLink size={11} />
                    </a>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Jadwal lokal singkat */}
        <section className="card md:col-span-2">
          <div className="mb-3 flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-2xl bg-brand/15 text-brand dark:text-coral">
              <CalendarClock size={18} />
            </span>
            <h2 className="text-lg font-semibold">Jadwal lokal</h2>
          </div>
          {localTodays.length === 0 ? (
            <Empty>Belum ada jadwal lokal hari ini. <Link to="/calendar" className="underline">Tambah di Kalender</Link></Empty>
          ) : (
            <ol className="space-y-2">
              {localTodays.map((r) => (
                <li key={r.id} className="flex items-center gap-3 rounded-xl bg-paper px-3 py-2 text-sm">
                  <span className="w-12 font-semibold tabular-nums">{r.start_time || "—"}</span>
                  <span className="truncate">{r.title}</span>
                </li>
              ))}
            </ol>
          )}
        </section>

        {/* Tugas mepet */}
        <section className="card md:col-span-2">
          <div className="mb-3 flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-2xl bg-coral/20 text-brand dark:text-coral">
              <ListTodo size={18} />
            </span>
            <h2 className="text-lg font-semibold">Tugas paling mepet</h2>
          </div>
          {urgent.length === 0 ? (
            <Empty>Tidak ada tugas aktif. <Link to="/tasks" className="underline">Tambah tugas</Link></Empty>
          ) : (
            <ul className="space-y-2">
              {urgent.map((t) => {
                const n = t.due_date ? daysLeft(t.due_date) : null;
                return (
                  <li key={t.id} className="rounded-xl bg-paper px-3 py-2">
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-sm font-medium">{t.title}</span>
                      {n !== null && (
                        <span className={cn("shrink-0 text-xs font-bold", n <= 1 ? "text-danger" : "text-muted")}>
                          {countdownLabel(n)}
                        </span>
                      )}
                    </div>
                    <span className="text-xs capitalize text-muted">Prioritas: {t.priority}</span>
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
              {goals.slice(0, 4).map((g) => {
                const pct = Math.min(100, Math.round((g.current_value / Math.max(1, g.target_value)) * 100));
                return (
                  <li key={g.id}>
                    <div className="mb-1 flex justify-between gap-2 text-sm">
                      <span className="font-medium">{g.title}</span>
                      <span className="tabular-nums text-muted">{pct}%</span>
                    </div>
                    <div className="h-2.5 rounded-full bg-paper">
                      <div className="h-2.5 rounded-full bg-gradient-to-r from-brand via-coral to-gold" style={{ width: `${pct}%` }} />
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
    </>
  );
}
