"use client";

import Link from "next/link";
import { BookOpen, CalendarClock, Check, Dumbbell, Flame, ListTodo, Sparkles, Target as TargetIcon, Timer, Wallet } from "lucide-react";
import { Empty, PageHeader } from "@/components/ui";
import { useStore } from "@/lib/useStore";
import type { CalendarEvent, DayLog, Goal, Routine, Task, Transaction } from "@/lib/types";
import {
  DAYS_LONG, MONTHS, STATUS_CLASS, cn, countdownLabel, dateKey, daysLeft, rupiah, statusOf, streakOf,
} from "@/lib/utils";

export default function Dashboard() {
  const [logs, setLogs, r1] = useStore<Record<string, DayLog>>("logs", {});
  const [tasks, , r2] = useStore<Task[]>("tasks", []);
  const [tx, , r3] = useStore<Transaction[]>("tx", []);
  const [routines, , r4] = useStore<Routine[]>("routines", []);
  const [goals, , r5] = useStore<Goal[]>("goals", []);
  const [events, , r6] = useStore<CalendarEvent[]>("events", []);

  if (!(r1 && r2 && r3 && r4 && r5 && r6)) return <div className="h-64" />;

  const now = new Date();
  const today = dateKey(now);
  const log: DayLog = logs[today] ?? { workout: false, snbt: false };
  const toggle = (k: "workout" | "snbt") =>
    setLogs({ ...logs, [today]: { ...log, [k]: !log[k], rest: false } });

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

  const streak = streakOf(logs);
  const last7 = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - (6 - i));
    return { key: dateKey(d), label: DAYS_LONG[d.getDay()].slice(0, 1) };
  });

  const isEmpty = !tasks.length && !tx.length && !routines.length && !goals.length && !events.length && !Object.keys(logs).length;

  return (
    <>
      <PageHeader
        title={`${DAYS_LONG[now.getDay()]}, ${now.getDate()} ${MONTHS[now.getMonth()]}`}
        subtitle="Ringkasan aktivitas, dompet, dan targetmu hari ini."
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Link href="/snbt" className="btn btn-ghost text-xs">
              <Timer size={14} className="text-pink-500" /> Mulai Fokus
            </Link>
            <Link href="/tasks" className="btn btn-ghost text-xs">
              <ListTodo size={14} className="text-amber-500" /> + Tugas
            </Link>
          </div>
        }
      />

      <div className="grid gap-5 md:grid-cols-6">
        {/* Check-in */}
        <section className="card relative overflow-hidden md:col-span-4">
          <div className="pointer-events-none absolute -right-12 -top-12 h-40 w-40 rounded-full bg-gradient-to-br from-pink-400/15 to-amber-300/20 blur-2xl" />
          <div className="relative mb-4 flex items-center justify-between">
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
              <Flame size={14} className={streak ? "text-amber-500" : ""} />
              {streak} hari beruntun
            </span>
          </div>
          <div className="relative grid grid-cols-2 gap-3.5">
            <button
              onClick={() => toggle("workout")}
              aria-pressed={log.workout}
              className={cn(
                "flex h-32 flex-col justify-between rounded-2xl border p-4 text-left transition-all duration-200 hover:-translate-y-0.5 active:scale-[0.98]",
                log.workout
                  ? "border-emerald-400/40 bg-gradient-to-br from-emerald-500 to-teal-500 text-white shadow-lg shadow-emerald-500/25"
                  : "border-line bg-paper/70 hover:border-pink-300 hover:bg-surface hover:shadow-md",
              )}
            >
              <span className="flex items-center justify-between">
                <span className={cn("flex h-9 w-9 items-center justify-center rounded-xl", log.workout ? "bg-white/20" : "bg-emerald-500/10 text-emerald-600")}>
                  <Dumbbell size={20} />
                </span>
                {log.workout && <Check size={20} />}
              </span>
              <span className="font-display text-lg font-semibold sm:text-xl">
                {log.workout ? "Workout selesai" : "Sudah workout?"}
              </span>
            </button>
            <button
              onClick={() => toggle("snbt")}
              aria-pressed={log.snbt}
              className={cn(
                "flex h-32 flex-col justify-between rounded-2xl border p-4 text-left transition-all duration-200 hover:-translate-y-0.5 active:scale-[0.98]",
                log.snbt
                  ? "border-indigo-400/40 bg-gradient-to-br from-indigo-500 to-violet-500 text-white shadow-lg shadow-indigo-500/25"
                  : "border-line bg-paper/70 hover:border-pink-300 hover:bg-surface hover:shadow-md",
              )}
            >
              <span className="flex items-center justify-between">
                <span className={cn("flex h-9 w-9 items-center justify-center rounded-xl", log.snbt ? "bg-white/20" : "bg-indigo-500/10 text-indigo-600")}>
                  <BookOpen size={20} />
                </span>
                {log.snbt && <Check size={20} />}
              </span>
              <span className="font-display text-lg font-semibold sm:text-xl">
                {log.snbt ? "SNBT selesai" : "Sudah belajar SNBT?"}
              </span>
            </button>
          </div>
          {log.workout && log.snbt && (
            <p className="mt-3 rounded-xl border border-amber-300/60 bg-gradient-to-r from-pink-500/15 to-amber-400/25 px-4 py-2 text-sm font-semibold">
              Kombo! Dua target hari ini beres.
            </p>
          )}
          <div className="mt-4 flex items-center justify-between gap-2">
            <div className="flex gap-1.5">
              {last7.map((d) => (
                <div key={d.key} className="flex flex-col items-center gap-1">
                  <span className={cn("h-7 w-7 rounded-lg", STATUS_CLASS[statusOf(logs[d.key])])} />
                  <span className="text-[10px] text-muted">{d.label}</span>
                </div>
              ))}
            </div>
            <Link href="/calendar" className="text-sm font-medium text-muted underline underline-offset-4 hover:text-ink">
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
          <Link href="/finance" className="btn btn-ghost mt-4 w-full">Catat transaksi</Link>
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
            <Empty>Belum ada jadwal. <Link href="/schedule" className="underline">Tambah rutinitas</Link></Empty>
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
            <Empty>Tidak ada tugas aktif. <Link href="/tasks" className="underline">Tambah tugas</Link></Empty>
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
            <Empty>Belum ada target. <Link href="/goals" className="underline">Buat target</Link></Empty>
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
