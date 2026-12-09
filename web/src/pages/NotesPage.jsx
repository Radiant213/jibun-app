import { useCallback, useEffect, useState } from "react";
import { Pin, Plus, Search, StickyNote, Trash2 } from "lucide-react";
import { Empty, PageHeader } from "../components/ui";
import { createNote, deleteNote, fetchNotes, updateNote } from "../lib/api";
import { cn } from "../lib/utils";

const TAGS = ["Ide", "Materi", "Refleksi", "Umum"];
const TAG_STYLE = {
  Ide: "bg-gold/20 text-ink",
  Materi: "bg-sky/15 text-sky",
  Refleksi: "bg-leaf/15 text-leaf",
  Umum: "bg-paper text-muted",
};

export default function NotesPage() {
  const [notes, setNotes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [filterTag, setFilterTag] = useState("Semua");
  const [form, setForm] = useState({ title: "", content: "", tag: "Ide" });

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await fetchNotes();
      setNotes(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(err.message || "Gagal memuat catatan.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const addNote = async (e) => {
    e.preventDefault();
    if (!form.title.trim() && !form.content.trim()) return;
    setError("");
    try {
      await createNote({
        title: form.title.trim() || "Catatan cepat",
        content: form.content.trim(),
        tag: form.tag,
        is_pinned: false,
      });
      setForm({ ...form, title: "", content: "" });
      await load();
    } catch (err) {
      setError(err.message || "Gagal menyimpan catatan.");
    }
  };

  const togglePin = async (note) => {
    setError("");
    try {
      const updated = await updateNote(note.id, { is_pinned: !note.is_pinned });
      setNotes((prev) =>
        prev
          .map((n) => (n.id === note.id ? updated : n))
          .sort((a, b) => Number(b.is_pinned) - Number(a.is_pinned)),
      );
    } catch (err) {
      setError(err.message || "Gagal mengubah pin.");
    }
  };

  const remove = async (id) => {
    setError("");
    try {
      await deleteNote(id);
      setNotes((prev) => prev.filter((n) => n.id !== id));
    } catch (err) {
      setError(err.message || "Gagal menghapus catatan.");
    }
  };

  const filtered = notes
    .filter((n) => filterTag === "Semua" || n.tag === filterTag)
    .filter((n) => {
      const q = query.trim().toLowerCase();
      if (!q) return true;
      return n.title.toLowerCase().includes(q) || n.content.toLowerCase().includes(q);
    });

  return (
    <>
      <PageHeader
        title="Catatan"
        subtitle="Simpan ide, materi belajar, dan refleksi harian ke database Jibun."
      />

      {error && (
        <div className="mb-4 rounded-2xl border border-danger/30 bg-danger/10 px-4 py-3 text-xs text-danger">
          {error}
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-3">
        <form onSubmit={addNote} className="card h-fit space-y-3">
          <h2 className="flex items-center gap-2 text-lg font-semibold">
            <StickyNote size={18} className="text-gold" /> Catatan Cepat
          </h2>
          <div>
            <label htmlFor="n-title" className="label">Judul</label>
            <input
              id="n-title"
              className="input"
              placeholder="mis. Konsep arsitektur Axum"
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
            />
          </div>
          <div>
            <label htmlFor="n-body" className="label">Isi catatan</label>
            <textarea
              id="n-body"
              rows={4}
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
          <button type="submit" className="btn btn-primary w-full" disabled={!form.title.trim() && !form.content.trim()}>
            <Plus size={16} /> Simpan catatan
          </button>
        </form>

        <section className="card lg:col-span-2">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div className="relative min-w-[180px] flex-1">
              <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
              <input
                className="input pl-9"
                placeholder="Cari catatan..."
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </div>
            <div className="flex flex-wrap gap-1">
              {["Semua", ...TAGS].map((t) => (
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

          {loading ? (
            <p className="py-6 text-sm text-muted">Memuat catatan...</p>
          ) : filtered.length === 0 ? (
            <Empty>Belum ada catatan yang cocok.</Empty>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              {filtered.map((n) => (
                <article key={n.id} className={cn("flex flex-col justify-between rounded-2xl border border-line p-4", n.is_pinned ? "bg-gold/10" : "bg-paper/60")}>
                  <div>
                    <div className="mb-2 flex items-start justify-between gap-2">
                      <span className={cn("chip", TAG_STYLE[n.tag] || TAG_STYLE.Umum)}>{n.tag}</span>
                      <div className="flex gap-1">
                        <button
                          type="button"
                          onClick={() => togglePin(n)}
                          className={cn("rounded-lg p-1 text-muted hover:text-ink", n.is_pinned && "text-ink")}
                          aria-label={n.is_pinned ? "Lepas pin" : "Pin catatan"}
                        >
                          <Pin size={14} />
                        </button>
                        <button
                          type="button"
                          onClick={() => remove(n.id)}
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
