"use client";

import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { Empty, PageHeader } from "@/components/ui";
import { useStore } from "@/lib/useStore";
import type { DayLog, WorkoutEntry, WorkoutProgram } from "@/lib/types";
import { dateKey, uid } from "@/lib/utils";

export default function WorkoutPage() {
  const [programs, setPrograms, r1] = useStore<WorkoutProgram[]>("programs", []);
  const [entries, setEntries, r2] = useStore<WorkoutEntry[]>("workouts", []);
  const [logs, setLogs, r3] = useStore<Record<string, DayLog>>("logs", {});
  const [pForm, setPForm] = useState({ name: "", target: "" });
  const [eForm, setEForm] = useState({ date: "", program: "", exercise: "", sets: "3", reps: "10", weight: "0" });

  if (!(r1 && r2 && r3)) return <div className="h-64" />;

  const addProgram = (e: React.FormEvent) => {
    e.preventDefault();
    if (!pForm.name.trim()) return;
    setPrograms([...programs, { id: uid(), name: pForm.name.trim(), target: pForm.target.trim() }]);
    setPForm({ name: "", target: "" });
  };

  const addEntry = (e: React.FormEvent) => {
    e.preventDefault();
    if (!eForm.exercise.trim()) return;
    const date = eForm.date || dateKey();
    setEntries([
      {
        id: uid(),
        date,
        program: eForm.program,
        exercise: eForm.exercise.trim(),
        sets: Number(eForm.sets) || 0,
        reps: Number(eForm.reps) || 0,
        weight: Number(eForm.weight) || 0,
      },
      ...entries,
    ]);
    // otomatis warnai kalender hijau untuk tanggal tersebut
    const prev: DayLog = logs[date] ?? { workout: false, snbt: false };
    setLogs({ ...logs, [date]: { ...prev, workout: true, rest: false } });
    setEForm({ ...eForm, exercise: "" });
  };

  const sorted = [...entries].sort((a, b) => b.date.localeCompare(a.date));
  const sessions = new Set(entries.map((e) => e.date)).size;
  const volume = entries.reduce((s, e) => s + e.sets * e.reps * e.weight, 0);

  return (
    <>
      <PageHeader title="Workout" subtitle="Program latihan, target, dan riwayat. Mencatat latihan otomatis menandai kalender." />

      <div className="mb-4 grid grid-cols-3 gap-3">
        <div className="card !p-4"><p className="text-xs text-muted">Sesi tercatat</p><p className="font-display text-2xl font-bold">{sessions}</p></div>
        <div className="card !p-4"><p className="text-xs text-muted">Total set</p><p className="font-display text-2xl font-bold">{entries.reduce((s, e) => s + e.sets, 0)}</p></div>
        <div className="card !p-4"><p className="text-xs text-muted">Volume (kg)</p><p className="font-display text-2xl font-bold">{volume.toLocaleString("id-ID")}</p></div>
      </div>

      <div className="grid gap-4 lg:grid-cols-5">
        <div className="space-y-4 lg:col-span-2">
          <form onSubmit={addProgram} className="card space-y-3">
            <h2 className="text-lg font-semibold">Program latihan</h2>
            <div>
              <label htmlFor="p-name" className="label">Nama program</label>
              <input id="p-name" className="input" value={pForm.name} onChange={(e) => setPForm({ ...pForm, name: e.target.value })} placeholder="mis. Push / Cardio" />
            </div>
            <div>
              <label htmlFor="p-target" className="label">Target repetisi / beban</label>
              <input id="p-target" className="input" value={pForm.target} onChange={(e) => setPForm({ ...pForm, target: e.target.value })} placeholder="Bench 4x8 @40kg" />
            </div>
            <button className="btn btn-primary w-full" disabled={!pForm.name.trim()}><Plus size={16} /> Tambah program</button>
            {programs.length === 0 ? (
              <Empty>Belum ada program.</Empty>
            ) : (
              <ul className="space-y-2 pt-1">
                {programs.map((p) => (
                  <li key={p.id} className="flex items-start justify-between gap-2 rounded-xl bg-paper px-3 py-2">
                    <div>
                      <p className="text-sm font-semibold">{p.name}</p>
                      {p.target && <p className="text-xs text-muted">{p.target}</p>}
                    </div>
                    <button type="button" className="btn btn-danger px-2 py-1" onClick={() => setPrograms(programs.filter((x) => x.id !== p.id))} aria-label="Hapus program"><Trash2 size={14} /></button>
                  </li>
                ))}
              </ul>
            )}
          </form>
        </div>

        <div className="space-y-4 lg:col-span-3">
          <form onSubmit={addEntry} className="card grid gap-3 sm:grid-cols-6">
            <h2 className="text-lg font-semibold sm:col-span-6">Catat latihan</h2>
            <div className="sm:col-span-3">
              <label htmlFor="e-ex" className="label">Gerakan</label>
              <input id="e-ex" className="input" value={eForm.exercise} onChange={(e) => setEForm({ ...eForm, exercise: e.target.value })} placeholder="mis. Bench press" />
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="e-prog" className="label">Program</label>
              <select id="e-prog" className="input" value={eForm.program} onChange={(e) => setEForm({ ...eForm, program: e.target.value })}>
                <option value="">—</option>
                {programs.map((p) => <option key={p.id}>{p.name}</option>)}
              </select>
            </div>
            <div className="sm:col-span-1">
              <label htmlFor="e-set" className="label">Set</label>
              <input id="e-set" type="number" min="0" className="input" value={eForm.sets} onChange={(e) => setEForm({ ...eForm, sets: e.target.value })} />
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="e-rep" className="label">Repetisi</label>
              <input id="e-rep" type="number" min="0" className="input" value={eForm.reps} onChange={(e) => setEForm({ ...eForm, reps: e.target.value })} />
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="e-w" className="label">Beban (kg)</label>
              <input id="e-w" type="number" min="0" step="0.5" className="input" value={eForm.weight} onChange={(e) => setEForm({ ...eForm, weight: e.target.value })} />
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="e-date" className="label">Tanggal</label>
              <input id="e-date" type="date" className="input" value={eForm.date} onChange={(e) => setEForm({ ...eForm, date: e.target.value })} />
            </div>
            <div className="sm:col-span-6">
              <button className="btn btn-primary w-full" disabled={!eForm.exercise.trim()}>Simpan latihan</button>
            </div>
          </form>

          <section className="card">
            <h2 className="mb-3 text-lg font-semibold">Riwayat</h2>
            {sorted.length === 0 ? (
              <Empty>Belum ada latihan tercatat.</Empty>
            ) : (
              <ul className="divide-y divide-line">
                {sorted.slice(0, 50).map((e) => (
                  <li key={e.id} className="flex items-center justify-between gap-3 py-2.5">
                    <div>
                      <p className="text-sm font-medium">{e.exercise}</p>
                      <p className="text-xs text-muted">{e.date}{e.program ? ` · ${e.program}` : ""}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm tabular-nums">{e.sets}×{e.reps}{e.weight ? ` @ ${e.weight}kg` : ""}</span>
                      <button className="btn btn-danger px-2 py-1" onClick={() => setEntries(entries.filter((x) => x.id !== e.id))} aria-label="Hapus catatan"><Trash2 size={14} /></button>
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
