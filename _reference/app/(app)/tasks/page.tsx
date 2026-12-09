"use client";

import { useState } from "react";
import { ArrowLeft, ArrowRight, Plus, Trash2 } from "lucide-react";
import { Empty, PageHeader } from "@/components/ui";
import { useStore } from "@/lib/useStore";
import type { Category, Task, TaskStatus } from "@/lib/types";
import { cn, countdownLabel, daysLeft, formatDeadline, uid } from "@/lib/utils";

const CATEGORIES: Category[] = ["Sekolah", "SNBT", "Proyek"];
const COLUMNS: { key: TaskStatus; label: string }[] = [
  { key: "todo", label: "To-Do" },
  { key: "progress", label: "In Progress" },
  { key: "done", label: "Done" },
];

const CAT_DOT: Record<Category, string> = {
  Sekolah: "bg-gold",
  SNBT: "bg-sky",
  Proyek: "bg-leaf",
};

export default function TasksPage() {
  const [tasks, setTasks, ready] = useStore<Task[]>("tasks", []);
  const [filter, setFilter] = useState<Category | "Semua">("Semua");
  const [form, setForm] = useState({ title: "", category: "Sekolah" as Category, deadline: "", description: "" });

  if (!ready) return <div className="h-64" />;

  const add = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title.trim() || !form.deadline) return;
    setTasks([...tasks, { id: uid(), ...form, title: form.title.trim(), status: "todo" }]);
    setForm({ ...form, title: "", description: "" });
  };

  const move = (id: string, dir: -1 | 1) =>
    setTasks(
      tasks.map((t) => {
        if (t.id !== id) return t;
        const i = COLUMNS.findIndex((c) => c.key === t.status) + dir;
        return COLUMNS[i] ? { ...t, status: COLUMNS[i].key } : t;
      }),
    );

  const visible = tasks.filter((t) => filter === "Semua" || t.category === filter);

  return (
    <>
      <PageHeader title="Tugas" subtitle="Catat tugas, deadline, dan pantau statusnya." />

      <form onSubmit={add} className="card mb-4 grid gap-3 md:grid-cols-6">
        <div className="md:col-span-3">
          <label htmlFor="t-title" className="label">Judul tugas</label>
          <input id="t-title" className="input" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="mis. Laporan praktikum kimia" />
        </div>
        <div className="md:col-span-1">
          <label htmlFor="t-cat" className="label">Kategori</label>
          <select id="t-cat" className="input" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value as Category })}>
            {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
          </select>
        </div>
        <div className="md:col-span-2">
          <label htmlFor="t-dl" className="label">Deadline</label>
          <input id="t-dl" type="datetime-local" className="input" value={form.deadline} onChange={(e) => setForm({ ...form, deadline: e.target.value })} />
        </div>
        <div className="md:col-span-5">
          <label htmlFor="t-desc" className="label">Deskripsi / catatan</label>
          <input id="t-desc" className="input" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="Detail yang perlu diingat" />
        </div>
        <div className="flex items-end md:col-span-1">
          <button className="btn btn-primary w-full" disabled={!form.title.trim() || !form.deadline}>
            <Plus size={16} /> Tambah
          </button>
        </div>
      </form>

      <div className="mb-4 flex flex-wrap gap-2">
        {(["Semua", ...CATEGORIES] as const).map((c) => (
          <button
            key={c}
            onClick={() => setFilter(c)}
            aria-pressed={filter === c}
            className={cn("btn", filter === c ? "btn-primary" : "btn-ghost")}
          >
            {c}
          </button>
        ))}
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        {COLUMNS.map((col, ci) => {
          const items = visible
            .filter((t) => t.status === col.key)
            .sort((a, b) => a.deadline.localeCompare(b.deadline));
          return (
            <section key={col.key} className="rounded-3xl border border-line bg-surface/65 p-3 backdrop-blur-md">
              <h2 className="mb-3 flex items-center justify-between px-2 text-sm font-semibold">
                {col.label}
                <span className="chip">{items.length}</span>
              </h2>
              <div className="space-y-2">
                {items.length === 0 && <Empty>Kosong.</Empty>}
                {items.map((t) => {
                  const n = daysLeft(t.deadline);
                  return (
                    <article key={t.id} className="card !rounded-2xl !p-4">
                      <div className="flex items-start justify-between gap-2">
                        <h3 className={cn("font-sans text-sm font-semibold", t.status === "done" && "text-muted line-through")}>{t.title}</h3>
                        {t.status !== "done" && (
                          <span className={cn("shrink-0 text-xs font-bold", n <= 1 ? "text-danger" : "text-muted")}>{countdownLabel(n)}</span>
                        )}
                      </div>
                      <p className="mt-1 flex items-center gap-1.5 text-xs text-muted">
                        <span className={cn("h-2 w-2 rounded-full", CAT_DOT[t.category])} />
                        {t.category} · {formatDeadline(t.deadline)}
                      </p>
                      {t.description && <p className="mt-2 text-sm text-muted">{t.description}</p>}
                      <div className="mt-3 flex items-center justify-between">
                        <div className="flex gap-1">
                          <button className="btn btn-ghost px-2 py-1" onClick={() => move(t.id, -1)} disabled={ci === 0} aria-label="Pindah ke kolom sebelumnya"><ArrowLeft size={14} /></button>
                          <button className="btn btn-ghost px-2 py-1" onClick={() => move(t.id, 1)} disabled={ci === COLUMNS.length - 1} aria-label="Pindah ke kolom berikutnya"><ArrowRight size={14} /></button>
                        </div>
                        <button className="btn btn-danger px-2 py-1" onClick={() => setTasks(tasks.filter((x) => x.id !== t.id))} aria-label="Hapus tugas"><Trash2 size={14} /></button>
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>
    </>
  );
}
