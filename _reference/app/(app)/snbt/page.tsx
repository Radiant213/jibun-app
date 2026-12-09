"use client";

import { useEffect, useRef, useState } from "react";
import { Award, BookOpen, CheckCircle2, Pause, Play, Plus, RotateCcw, Timer, Trash2 } from "lucide-react";
import { Empty, PageHeader } from "@/components/ui";
import { useStore } from "@/lib/useStore";
import type { DayLog, StudySession, TryoutScore } from "@/lib/types";
import { cn, dateKey, pad, uid } from "@/lib/utils";

const SUBJECTS = [
  "Penalaran Umum",
  "Pengetahuan & Pemahaman Umum",
  "Pemahaman Bacaan & Menulis",
  "Pengetahuan Kuantitatif",
  "Literasi B. Indonesia",
  "Literasi B. Inggris",
  "Penalaran Matematika",
  "Tugas / Proyek",
];

const PRESETS = [
  { label: "25 / 5", focus: 25, rest: 5 },
  { label: "50 / 10", focus: 50, rest: 10 },
  { label: "15 / 3", focus: 15, rest: 3 },
];

export default function SnbtPage() {
  const [study, setStudy, r1] = useStore<StudySession[]>("study", []);
  const [tryouts, setTryouts, r2] = useStore<TryoutScore[]>("tryouts", []);
  const [logs, setLogs, r3] = useStore<Record<string, DayLog>>("logs", {});

  // Pomodoro state
  const [presetIdx, setPresetIdx] = useState(0);
  const [phase, setPhase] = useState<"focus" | "rest">("focus");
  const [secondsLeft, setSecondsLeft] = useState(PRESETS[0].focus * 60);
  const [running, setRunning] = useState(false);
  const [subject, setSubject] = useState(SUBJECTS[0]);
  const [sessionNote, setSessionNote] = useState("");
  const [autoCheckIn, setAutoCheckIn] = useState(true);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Tryout form
  const [toForm, setToForm] = useState({ date: "", title: "", score: "", target: "650", note: "" });

  useEffect(() => {
    if (!running) return;
    intervalRef.current = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setRunning(false);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, [running]);

  if (!(r1 && r2 && r3)) return <div className="h-64" />;

  const activePreset = PRESETS[presetIdx];
  const totalPhaseSec = (phase === "focus" ? activePreset.focus : activePreset.rest) * 60;
  const progressPct = Math.round(((totalPhaseSec - secondsLeft) / totalPhaseSec) * 100);

  const selectPreset = (idx: number) => {
    setRunning(false);
    setPresetIdx(idx);
    setPhase("focus");
    setSecondsLeft(PRESETS[idx].focus * 60);
  };

  const resetTimer = () => {
    setRunning(false);
    setSecondsLeft((phase === "focus" ? activePreset.focus : activePreset.rest) * 60);
  };

  const saveStudySession = (minutes: number) => {
    if (minutes <= 0) return;
    const today = dateKey();
    setStudy([
      { id: uid(), date: today, minutes, subject, note: sessionNote.trim() || undefined },
      ...study,
    ]);
    if (autoCheckIn) {
      const cur = logs[today] ?? { workout: false, snbt: false };
      setLogs({ ...logs, [today]: { ...cur, snbt: true, rest: false } });
    }
    setSessionNote("");
  };

  const finishAndSave = () => {
    const elapsedMin = Math.max(1, Math.round((totalPhaseSec - secondsLeft) / 60) || activePreset.focus);
    saveStudySession(elapsedMin);
    setRunning(false);
    const nextPhase = phase === "focus" ? "rest" : "focus";
    setPhase(nextPhase);
    setSecondsLeft((nextPhase === "focus" ? activePreset.focus : activePreset.rest) * 60);
  };

  const today = dateKey();
  const todayMins = study.filter((s) => s.date === today).reduce((a, b) => a + b.minutes, 0);
  const weekCutoff = (() => {
    const d = new Date();
    d.setDate(d.getDate() - 6);
    return dateKey(d);
  })();
  const weekMins = study.filter((s) => s.date >= weekCutoff).reduce((a, b) => a + b.minutes, 0);

  const addTryout = (e: React.FormEvent) => {
    e.preventDefault();
    const score = Number(toForm.score);
    const target = Number(toForm.target) || 650;
    if (!toForm.title.trim() || !(score > 0)) return;
    setTryouts([
      ...tryouts,
      {
        id: uid(),
        date: toForm.date || today,
        title: toForm.title.trim(),
        score,
        target,
        note: toForm.note.trim() || undefined,
      },
    ]);
    setToForm({ ...toForm, title: "", score: "", note: "" });
  };

  const sortedTryouts = [...tryouts].sort((a, b) => a.date.localeCompare(b.date));
  const latestTryout = sortedTryouts[sortedTryouts.length - 1];
  const bestTryout = sortedTryouts.reduce<TryoutScore | null>((best, t) => (!best || t.score > best.score ? t : best), null);

  return (
    <>
      <PageHeader
        title="Fokus & SNBT"
        subtitle="Timer Pomodoro untuk sesi belajar terukur, plus grafik progres skor tryout."
      />

      <div className="grid gap-4 lg:grid-cols-3">
        {/* Pomodoro Timer */}
        <section className="card space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-lg font-semibold">
              <Timer size={18} className="text-sky" /> Timer Fokus
            </h2>
            <div className="flex gap-1 rounded-xl bg-paper p-1">
              {PRESETS.map((p, i) => (
                <button
                  key={p.label}
                  type="button"
                  onClick={() => selectPreset(i)}
                  className={cn(
                    "rounded-lg px-2 py-1 text-xs font-medium",
                    presetIdx === i ? "bg-surface shadow-sm text-ink" : "text-muted",
                  )}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          <div className="rounded-2xl bg-paper p-5 text-center">
            <span className={cn("chip mb-2", phase === "focus" ? "bg-sky/15 text-sky" : "bg-leaf/15 text-leaf")}>
              {phase === "focus" ? "Sesi Fokus" : "Istirahat"}
            </span>
            <p className="font-display text-5xl font-bold tabular-nums tracking-tight">
              {pad(Math.floor(secondsLeft / 60))}:{pad(secondsLeft % 60)}
            </p>
            <div className="mt-4 h-2 rounded-full bg-line">
              <div
                className={cn("h-2 rounded-full transition-all", phase === "focus" ? "bg-sky" : "bg-leaf")}
                style={{ width: `${Math.min(100, Math.max(0, progressPct))}%` }}
              />
            </div>
          </div>

          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setRunning(!running)}
              className="btn btn-primary flex-1"
            >
              {running ? <><Pause size={16} /> Jeda</> : <><Play size={16} /> Mulai</>}
            </button>
            <button type="button" onClick={resetTimer} className="btn btn-ghost px-3" aria-label="Reset timer">
              <RotateCcw size={16} />
            </button>
          </div>

          <div className="space-y-2 border-t border-line pt-3">
            <div>
              <label htmlFor="s-subj" className="label">Subtes / Materi</label>
              <select id="s-subj" className="input" value={subject} onChange={(e) => setSubject(e.target.value)}>
                {SUBJECTS.map((s) => <option key={s}>{s}</option>)}
              </select>
            </div>
            <div>
              <label htmlFor="s-note" className="label">Catatan sesi (opsional)</label>
              <input
                id="s-note"
                className="input"
                placeholder="mis. 20 soal penalaran logis"
                value={sessionNote}
                onChange={(e) => setSessionNote(e.target.value)}
              />
            </div>
            <label className="flex cursor-pointer items-center gap-2 text-xs text-muted">
              <input
                type="checkbox"
                checked={autoCheckIn}
                onChange={(e) => setAutoCheckIn(e.target.checked)}
                className="h-4 w-4 rounded border-line accent-ink"
              />
              Otomatis centang check-in SNBT hari ini
            </label>
            <button type="button" onClick={finishAndSave} className="btn btn-ghost w-full text-xs">
              <CheckCircle2 size={15} className="text-leaf" /> Simpan sesi belajar sekarang
            </button>
          </div>
        </section>

        {/* Tryout Chart + Study Stats */}
        <div className="space-y-4 lg:col-span-2">
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="card">
              <p className="text-xs text-muted">Belajar hari ini</p>
              <p className="font-display text-2xl font-bold">{todayMins} mnt</p>
            </div>
            <div className="card">
              <p className="text-xs text-muted">7 hari terakhir</p>
              <p className="font-display text-2xl font-bold">{(weekMins / 60).toFixed(1)} jam</p>
            </div>
            <div className="card">
              <p className="text-xs text-muted">Skor TO tertinggi</p>
              <p className="font-display text-2xl font-bold text-sky">
                {bestTryout ? bestTryout.score : "—"}
              </p>
            </div>
          </div>

          <section className="card">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 text-lg font-semibold">
                <Award size={18} className="text-gold" /> Progres Skor Tryout SNBT
              </h2>
              {latestTryout && (
                <span className="text-xs text-muted">
                  Terakhir: <b className="text-ink">{latestTryout.score}</b> / target {latestTryout.target}
                </span>
              )}
            </div>

            {sortedTryouts.length === 0 ? (
              <Empty>Belum ada data tryout. Catat hasil tryout pertamamu di bawah.</Empty>
            ) : (
              <TryoutChart data={sortedTryouts} />
            )}

            <form onSubmit={addTryout} className="mt-4 grid gap-2 border-t border-line pt-4 sm:grid-cols-6">
              <input
                className="input sm:col-span-2"
                placeholder="Nama TO (mis. TO #4)"
                value={toForm.title}
                onChange={(e) => setToForm({ ...toForm, title: e.target.value })}
              />
              <input
                type="number"
                className="input"
                placeholder="Skor (620)"
                value={toForm.score}
                onChange={(e) => setToForm({ ...toForm, score: e.target.value })}
              />
              <input
                type="number"
                className="input"
                placeholder="Target (650)"
                value={toForm.target}
                onChange={(e) => setToForm({ ...toForm, target: e.target.value })}
              />
              <input
                type="date"
                className="input"
                value={toForm.date}
                onChange={(e) => setToForm({ ...toForm, date: e.target.value })}
              />
              <button className="btn btn-primary" disabled={!toForm.title.trim() || !(Number(toForm.score) > 0)}>
                <Plus size={15} /> Catat
              </button>
            </form>

            {sortedTryouts.length > 0 && (
              <ul className="mt-4 divide-y divide-line">
                {[...sortedTryouts].reverse().map((t) => (
                  <li key={t.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                    <div>
                      <span className="font-medium">{t.title}</span>
                      <span className="ml-2 text-xs text-muted">{t.date}</span>
                      {t.note && <p className="text-xs text-muted">{t.note}</p>}
                    </div>
                    <div className="flex items-center gap-3">
                      <span className={cn("font-display font-bold tabular-nums", t.score >= t.target ? "text-leaf" : "text-ink")}>
                        {t.score}
                      </span>
                      <button
                        type="button"
                        onClick={() => setTryouts(tryouts.filter((x) => x.id !== t.id))}
                        className="btn btn-danger px-1.5 py-1"
                        aria-label="Hapus tryout"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="card">
            <h2 className="mb-3 flex items-center gap-2 text-lg font-semibold">
              <BookOpen size={18} className="text-leaf" /> Riwayat Sesi Belajar
            </h2>
            {study.length === 0 ? (
              <Empty>Belum ada sesi belajar tercatat.</Empty>
            ) : (
              <ul className="divide-y divide-line">
                {study.slice(0, 8).map((s) => (
                  <li key={s.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                    <div>
                      <p className="font-medium">{s.subject}</p>
                      <p className="text-xs text-muted">
                        {s.date}
                        {s.note ? ` · ${s.note}` : ""}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="chip">{s.minutes} mnt</span>
                      <button
                        type="button"
                        onClick={() => setStudy(study.filter((x) => x.id !== s.id))}
                        className="btn btn-danger px-1.5 py-1"
                        aria-label="Hapus sesi"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </>
  );
}

function TryoutChart({ data }: { data: TryoutScore[] }) {
  const w = 520;
  const h = 160;
  const padX = 28;
  const padY = 18;
  const scores = data.map((d) => d.score);
  const targets = data.map((d) => d.target);
  const minVal = Math.max(0, Math.min(...scores, ...targets) - 40);
  const maxVal = Math.max(...scores, ...targets) + 40;
  const range = Math.max(1, maxVal - minVal);

  const toX = (i: number) =>
    data.length === 1 ? w / 2 : padX + (i / (data.length - 1)) * (w - padX * 2);
  const toY = (v: number) => h - padY - ((v - minVal) / range) * (h - padY * 2);

  const linePts = data.map((d, i) => `${toX(i)},${toY(d.score)}`).join(" ");
  const latestTarget = data[data.length - 1].target;
  const targetY = toY(latestTarget);

  return (
    <div className="overflow-x-auto">
      <svg viewBox={`0 0 ${w} ${h}`} className="h-44 w-full min-w-[340px]">
        <line
          x1={padX}
          y1={targetY}
          x2={w - padX}
          y2={targetY}
          stroke="#1FA463"
          strokeDasharray="4 4"
          strokeWidth="1.5"
        />
        <text x={w - padX} y={targetY - 5} textAnchor="end" className="fill-leaf text-[10px] font-semibold">
          Target {latestTarget}
        </text>

        {data.length > 1 && (
          <polyline
            fill="none"
            stroke="#2F6FED"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            points={linePts}
          />
        )}

        {data.map((d, i) => {
          const cx = toX(i);
          const cy = toY(d.score);
          return (
            <g key={d.id}>
              <circle cx={cx} cy={cy} r="4.5" className="fill-sky stroke-white" strokeWidth="2" />
              <text x={cx} y={cy - 9} textAnchor="middle" className="fill-ink text-[10px] font-bold">
                {d.score}
              </text>
              <text x={cx} y={h - 3} textAnchor="middle" className="fill-muted text-[9px]">
                {d.title.slice(0, 10)}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
