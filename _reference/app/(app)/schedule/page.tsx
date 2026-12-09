"use client";

import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { Empty, PageHeader } from "@/components/ui";
import { useStore } from "@/lib/useStore";
import type { Routine } from "@/lib/types";
import { DAYS_LONG, DAYS_SHORT, cn, uid } from "@/lib/utils";

const ORDER = [1, 2, 3, 4, 5, 6, 0]; // tampil Senin dulu

export default function SchedulePage() {
  const [routines, setRoutines, ready] = useStore<Routine[]>("routines", []);
  const [day, setDay] = useState<number | null>(null);
  const [form, setForm] = useState({ time: "07:00", title: "", days: [1, 2, 3, 4, 5] as number[] });

  if (!ready) return <div className="h-64" />;

  const activeDay = day ?? new Date().getDay();
  const list = routines.filter((r) => r.days.includes(activeDay)).sort((a, b) => a.time.localeCompare(b.time));

  const toggleDay = (d: number) =>
    setForm({ ...form, days: form.days.includes(d) ? form.days.filter((x) => x !== d) : [...form.days, d] });

  const add = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title.trim() || form.days.length === 0) return;
    setRoutines([...routines, { id: uid(), time: form.time, title: form.title.trim(), days: form.days }]);
    setForm({ ...form, title: "" });
  };

  return (
    <>
      <PageHeader title="Jadwal harian" subtitle="Rutinitas yang berulang tiap minggu." />

      <div className="grid gap-4 lg:grid-cols-3">
        <form onSubmit={add} className="card h-fit space-y-3">
          <h2 className="text-lg font-semibold">Tambah rutinitas</h2>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label htmlFor="r-time" className="label">Jam</label>
              <input id="r-time" type="time" className="input" value={form.time} onChange={(e) => setForm({ ...form, time: e.target.value })} />
            </div>
            <div className="col-span-2">
              <label htmlFor="r-title" className="label">Kegiatan</label>
              <input id="r-title" className="input" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="mis. Latihan soal" />
            </div>
          </div>
          <fieldset>
            <legend className="label">Berulang di hari</legend>
            <div className="flex flex-wrap gap-1.5">
              {ORDER.map((d) => (
                <button
                  type="button"
                  key={d}
                  aria-pressed={form.days.includes(d)}
                  onClick={() => toggleDay(d)}
                  className={cn("btn px-3 py-1", form.days.includes(d) ? "btn-primary" : "btn-ghost")}
                >
                  {DAYS_SHORT[d]}
                </button>
              ))}
            </div>
          </fieldset>
          <button className="btn btn-primary w-full" disabled={!form.title.trim() || form.days.length === 0}>
            <Plus size={16} /> Tambah
          </button>
        </form>

        <section className="card lg:col-span-2">
          <div className="mb-4 flex flex-wrap gap-1.5">
            {ORDER.map((d) => (
              <button
                key={d}
                onClick={() => setDay(d)}
                aria-pressed={activeDay === d}
                className={cn("btn px-3 py-1", activeDay === d ? "btn-primary" : "btn-ghost")}
              >
                {DAYS_SHORT[d]}
              </button>
            ))}
          </div>
          <h2 className="mb-3 text-lg font-semibold">{DAYS_LONG[activeDay]}</h2>
          {list.length === 0 ? (
            <Empty>Belum ada kegiatan di hari ini.</Empty>
          ) : (
            <ul className="space-y-2">
              {list.map((r) => (
                <li key={r.id} className="flex items-center justify-between gap-3 rounded-xl bg-paper px-4 py-3">
                  <div className="flex items-center gap-4">
                    <span className="w-14 font-display text-lg font-semibold tabular-nums">{r.time}</span>
                    <div>
                      <p className="text-sm font-medium">{r.title}</p>
                      <p className="text-xs text-muted">{r.days.length === 7 ? "Setiap hari" : ORDER.filter((d) => r.days.includes(d)).map((d) => DAYS_SHORT[d]).join(", ")}</p>
                    </div>
                  </div>
                  <button className="btn btn-danger px-2 py-1" onClick={() => setRoutines(routines.filter((x) => x.id !== r.id))} aria-label="Hapus rutinitas"><Trash2 size={14} /></button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </>
  );
}
