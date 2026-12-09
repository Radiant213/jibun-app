"use client";

import { useState } from "react";
import { Pin, Plus, Search, Sparkles, StickyNote, Trash2 } from "lucide-react";
import { Empty, PageHeader } from "@/components/ui";
import { useStore } from "@/lib/useStore";
import type { NoteTag, QuickNote, WeeklyReflection } from "@/lib/types";
import { cn, uid } from "@/lib/utils";

const TAGS: NoteTag[] = ["Ide", "Materi", "Refleksi", "Umum"];
const TAG_STYLE: Record<NoteTag, string> = {
  Ide: "bg-gold/20 text-ink",
  Materi: "bg-sky/15 text-sky",
  Refleksi: "bg-leaf/15 text-leaf",
  Umum: "bg-paper text-muted",
};

function currentWeekKey() {
  const d = new Date();
  const oneJan = new Date(d.getFullYear(), 0, 1);
  const days = Math.floor((d.getTime() - oneJan.getTime()) / 86400000);
  const wk = Math.ceil((days + oneJan.getDay() + 1) / 7);
  return `${d.getFullYear()}-W${String(wk).padStart(2, "0")}`;
}

export default function NotesPage() {
  const [notes, setNotes, r1] = useStore<QuickNote[]>("notes", []);
  const [reflections, setReflections, r2] = useStore<Record<string, WeeklyReflection>>("reflections", {});
  const [query, setQuery] = useState("");
  const [filterTag, setFilterTag] = useState<NoteTag | "Semua">("Semua");
  const [form, setForm] = useState({ title: "", content: "", tag: "Ide" as NoteTag });

  const wkKey = currentWeekKey();
  const currentRef: WeeklyReflection = reflections[wkKey] ?? {
    week: wkKey,
    wins: "",
    blockers: "",
    nextFocus: "",
    updatedAt: "",
  };

  if (!(r1 && r2)) return <div className="h-64" />;

  const addNote = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title.trim() && !form.content.trim()) return;
    setNotes([
      {
        id: uid(),
        title: form.title.trim() || "Catatan cepat",
        content: form.content.trim(),
        tag: form.tag,
        pinned: false,
        createdAt: new Date().toISOString(),
      },
      ...notes,
    ]);
    setForm({ ...form, title: "", content: "" });
  };

  const togglePin = (id: string) =>
    setNotes(notes.map((n) => (n.id === id ? { ...n, pinned: !n.pinned } : n)));

  const updateRef = (patch: Partial<WeeklyReflection>) => {
    setReflections({
      ...reflections,
      [wkKey]: { ...currentRef, ...patch, updatedAt: new Date().toISOString() },
    });
  };

  const filtered = notes
    .filter((n) => filterTag === "Semua" || n.tag === filterTag)
    .filter((n) => {
      const q = query.trim().toLowerCase();
      if (!q) return true;
      return n.title.toLowerCase().includes(q) || n.content.toLowerCase().includes(q);
    })
    .sort((a, b) => Number(!!b.pinned) - Number(!!a.pinned));

  return (
    <>
      <PageHeader
        title="Catatan & Refleksi"
        subtitle="Brain dump cepat untuk ide/materi plus evaluasi mingguan."
      />

      <div className="grid gap-4 lg:grid-cols-3">
        {/* Quick Note Form & Weekly Reflection */}
        <div className="space-y-4">
          <form onSubmit={addNote} className="card space-y-3">
            <h2 className="flex items-center gap-2 text-lg font-semibold">
              <StickyNote size={18} className="text-gold" /> Catatan Cepat
            </h2>
            <div>
              <label htmlFor="n-title" className="label">Judul</label>
              <input
                id="n-title"
                className="input"
                placeholder="mis. Konsep integral substitusi"
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
              />
            </div>
            <div>
              <label htmlFor="n-body" className="label">Isi catatan</label>
              <textarea
                id="n-body"
                rows={3}
                className="input"
                placeholder="Tulis ide, rangkuman, atau hal yang perlu diingat..."
                value={form.content}
                onChange={(e) => setForm({ ...form, content: e.target.value })}
              />
            </div>
            <div className="flex flex-wrap gap-1.5">
              {TAGS.map((t) => (
                <button
                  type="button"
                  key={t}
                  onClick={() => setForm({ ...form, tag: t })}
                  className={cn("btn px-2.5 py-1 text-xs", form.tag === t ? "btn-primary" : "btn-ghost")}
                >
                  {t}
                </button>
              ))}
            </div>
            <button className="btn btn-primary w-full" disabled={!form.title.trim() && !form.content.trim()}>
              <Plus size={16} /> Simpan catatan
            </button>
          </form>

          <section className="card space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="flex items-center gap-2 text-lg font-semibold">
                <Sparkles size={18} className="text-leaf" /> Refleksi Mingguan
              </h2>
              <span className="chip">{wkKey}</span>
            </div>
            <div>
              <label htmlFor="r-wins" className="label">Apa yang berjalan baik minggu ini?</label>
              <textarea
                id="r-wins"
                rows={2}
                className="input"
                placeholder="mis. Konsisten workout 4x, skor tryout naik..."
                value={currentRef.wins}
                onChange={(e) => updateRef({ wins: e.target.value })}
              />
            </div>
            <div>
              <label htmlFor="r-blk" className="label">Kendala utama</label>
              <textarea
                id="r-blk"
                rows={2}
                className="input"
                placeholder="mis. Sering begadang main HP..."
                value={currentRef.blockers}
                onChange={(e) => updateRef({ blockers: e.target.value })}
              />
            </div>
            <div>
              <label htmlFor="r-next" className="label">Fokus utama minggu depan</label>
              <textarea
                id="r-next"
                rows={2}
                className="input"
                placeholder="mis. Selesaikan 3 paket soal PK..."
                value={currentRef.nextFocus}
                onChange={(e) => updateRef({ nextFocus: e.target.value })}
              />
            </div>
            <p className="text-[11px] text-muted">Tersimpan otomatis setiap kali kamu mengetik.</p>
          </section>
        </div>

        {/* Notes List */}
        <section className="card lg:col-span-2">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div className="relative flex-1 min-w-[180px]">
              <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
              <input
                className="input pl-9"
                placeholder="Cari catatan..."
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </div>
            <div className="flex flex-wrap gap-1">
              {(["Semua", ...TAGS] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setFilterTag(t)}
                  className={cn("btn px-2.5 py-1 text-xs", filterTag === t ? "btn-primary" : "btn-ghost")}
                >
                  {t}
                </button>
              ))}
            </div>
          </div>

          {filtered.length === 0 ? (
            <Empty>Belum ada catatan yang cocok.</Empty>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              {filtered.map((n) => (
                <article key={n.id} className={cn("flex flex-col justify-between rounded-2xl border border-line p-4", n.pinned ? "bg-gold/10" : "bg-paper/60")}>
                  <div>
                    <div className="mb-2 flex items-start justify-between gap-2">
                      <span className={cn("chip", TAG_STYLE[n.tag])}>{n.tag}</span>
                      <div className="flex gap-1">
                        <button
                          type="button"
                          onClick={() => togglePin(n.id)}
                          className={cn("rounded-lg p-1 text-muted hover:text-ink", n.pinned && "text-ink")}
                          aria-label={n.pinned ? "Lepas pin" : "Pin catatan"}
                        >
                          <Pin size={14} />
                        </button>
                        <button
                          type="button"
                          onClick={() => setNotes(notes.filter((x) => x.id !== n.id))}
                          className="rounded-lg p-1 text-danger hover:bg-danger/10"
                          aria-label="Hapus catatan"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>
                    <h3 className="font-semibold">{n.title}</h3>
                    {n.content && <p className="mt-1 whitespace-pre-line text-sm text-muted">{n.content}</p>}
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      </div>
    </>
  );
}
