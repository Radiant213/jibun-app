"use client";

import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { Empty, PageHeader } from "@/components/ui";
import { useStore } from "@/lib/useStore";
import type { Goal } from "@/lib/types";
import { uid } from "@/lib/utils";

export default function GoalsPage() {
  const [goals, setGoals, ready] = useStore<Goal[]>("goals", []);
  const [form, setForm] = useState({ title: "", note: "" });

  if (!ready) return <div className="h-64" />;

  const year = new Date().getFullYear();
  const avg = goals.length ? Math.round(goals.reduce((s, g) => s + g.progress, 0) / goals.length) : 0;

  const add = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title.trim()) return;
    setGoals([...goals, { id: uid(), title: form.title.trim(), note: form.note.trim(), progress: 0 }]);
    setForm({ title: "", note: "" });
  };

  const setProgress = (id: string, progress: number) =>
    setGoals(goals.map((g) => (g.id === id ? { ...g, progress: Math.max(0, Math.min(100, progress)) } : g)));

  return (
    <>
      <PageHeader title={`Target ${year}`} subtitle="Target besar tahun ini. Geser progresnya kapan saja." />

      <section className="card mb-4">
        <div className="mb-2 flex justify-between text-sm">
          <span className="font-medium">Progres keseluruhan</span>
          <span className="font-semibold tabular-nums">{avg}%</span>
        </div>
        <div className="h-3 rounded-full bg-paper"><div className="h-3 rounded-full bg-ink" style={{ width: `${avg}%` }} /></div>
      </section>

      <form onSubmit={add} className="card mb-4 grid gap-3 md:grid-cols-6">
        <div className="md:col-span-3">
          <label htmlFor="g-title" className="label">Target baru</label>
          <input id="g-title" className="input" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="mis. Skor tryout SNBT tembus 650" />
        </div>
        <div className="md:col-span-2">
          <label htmlFor="g-note" className="label">Catatan</label>
          <input id="g-note" className="input" value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} placeholder="Opsional" />
        </div>
        <div className="flex items-end">
          <button className="btn btn-primary w-full" disabled={!form.title.trim()}><Plus size={16} /> Tambah</button>
        </div>
      </form>

      {goals.length === 0 ? (
        <Empty>Belum ada target tahun ini. Tulis satu di atas.</Empty>
      ) : (
        <ul className="grid gap-4 md:grid-cols-2">
          {goals.map((g) => (
            <li key={g.id} className="card">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h2 className="text-base font-semibold">{g.title}</h2>
                  {g.note && <p className="mt-0.5 text-sm text-muted">{g.note}</p>}
                </div>
                <button className="btn btn-danger px-2 py-1" onClick={() => setGoals(goals.filter((x) => x.id !== g.id))} aria-label="Hapus target"><Trash2 size={14} /></button>
              </div>
              <div className="mt-4 flex items-center gap-3">
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  value={g.progress}
                  onChange={(e) => setProgress(g.id, Number(e.target.value))}
                  aria-label={`Progres ${g.title}`}
                  className="h-2 w-full cursor-pointer accent-ink"
                />
                <span className="w-12 text-right font-display text-lg font-bold tabular-nums">{g.progress}%</span>
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
