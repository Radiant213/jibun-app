import { useCallback, useEffect, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import CustomSelect from "../components/CustomSelect";
import { Empty, PageHeader } from "../components/ui";
import { createTask, deleteTask, fetchTasks, updateTask } from "../lib/api";
import { useAuth } from "../lib/AuthContext";
import { cn, countdownLabel, daysLeft } from "../lib/utils";

const PRIORITIES = [
  { key: "high", label: "Tinggi", dot: "bg-danger" },
  { key: "medium", label: "Sedang", dot: "bg-gold" },
  { key: "low", label: "Rendah", dot: "bg-leaf" },
];

export default function TasksPage() {
  const { refreshUser } = useAuth();
  const [tasks, setTasks] = useState([]);
  const [filter, setFilter] = useState("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [form, setForm] = useState({ title: "", priority: "medium", due_date: "", description: "" });

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await fetchTasks();
      setTasks(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(err.message || "Gagal memuat tugas.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const add = async (e) => {
    e.preventDefault();
    if (!form.title.trim()) return;
    setError("");
    try {
      await createTask({
        title: form.title.trim(),
        description: form.description.trim(),
        due_date: form.due_date || null,
        priority: form.priority,
      });
      setForm({ title: "", priority: "medium", due_date: "", description: "" });
      await load();
    } catch (err) {
      setError(err.message || "Gagal menambah tugas.");
    }
  };

  const toggleComplete = async (task) => {
    setError("");
    try {
      const updated = await updateTask(task.id, { is_completed: !task.is_completed });
      setTasks((prev) => prev.map((t) => (t.id === task.id ? updated : t)));
      await refreshUser();
    } catch (err) {
      setError(err.message || "Gagal memperbarui status tugas.");
    }
  };

  const remove = async (id) => {
    setError("");
    try {
      await deleteTask(id);
      setTasks((prev) => prev.filter((t) => t.id !== id));
    } catch (err) {
      setError(err.message || "Gagal menghapus tugas.");
    }
  };

  const visible = tasks.filter((t) => filter === "all" || t.priority === filter);
  const activeTasks = visible.filter((t) => !t.is_completed);
  const doneTasks = visible.filter((t) => t.is_completed);

  return (
    <>
      <PageHeader title="Tugas" subtitle="Catat tugas, deadline, dan selesaikan untuk dapat +10 XP." />

      {error && (
        <div className="mb-4 rounded-2xl border border-danger/30 bg-danger/10 px-4 py-3 text-xs text-danger">
          {error}
        </div>
      )}

      <form onSubmit={add} className="card mb-4 grid gap-3 md:grid-cols-6">
        <div className="md:col-span-3">
          <label htmlFor="t-title" className="label">Judul tugas</label>
          <input id="t-title" className="input" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="mis. Laporan praktikum atau PR" />
        </div>
        <div className="md:col-span-1">
          <label htmlFor="t-prio" className="label">Prioritas</label>
          <CustomSelect
            id="t-prio"
            value={form.priority}
            options={PRIORITIES.map((p) => ({ value: p.key, label: p.label }))}
            onChange={(val) => setForm({ ...form, priority: val })}
          />
        </div>
        <div className="md:col-span-2">
          <label htmlFor="t-dl" className="label">Deadline (opsional)</label>
          <input id="t-dl" type="date" className="input" value={form.due_date} onChange={(e) => setForm({ ...form, due_date: e.target.value })} />
        </div>
        <div className="md:col-span-5">
          <label htmlFor="t-desc" className="label">Deskripsi / catatan</label>
          <input id="t-desc" className="input" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="Detail yang perlu diingat" />
        </div>
        <div className="flex items-end md:col-span-1">
          <button type="submit" className="btn btn-primary w-full" disabled={!form.title.trim()}>
            <Plus size={16} /> Tambah
          </button>
        </div>
      </form>

      <div className="mb-4 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setFilter("all")}
          className={cn("btn", filter === "all" ? "btn-primary" : "btn-ghost")}
        >
          Semua
        </button>
        {PRIORITIES.map((p) => (
          <button
            type="button"
            key={p.key}
            onClick={() => setFilter(p.key)}
            className={cn("btn", filter === p.key ? "btn-primary" : "btn-ghost")}
          >
            {p.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="card py-8 text-center text-sm text-muted">Memuat tugas...</div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {[
            { key: "active", label: "Belum Selesai", list: activeTasks },
            { key: "done", label: "Selesai", list: doneTasks },
          ].map((col) => (
            <section key={col.key} className="rounded-3xl border border-line bg-surface/65 p-4 backdrop-blur-md">
              <h2 className="mb-3 flex items-center justify-between text-sm font-semibold">
                {col.label}
                <span className="chip">{col.list.length}</span>
              </h2>
              <div className="space-y-2.5">
                {col.list.length === 0 && <Empty>Kosong.</Empty>}
                {col.list.map((t) => {
                  const prio = PRIORITIES.find((p) => p.key === t.priority) || PRIORITIES[1];
                  const left = t.due_date ? daysLeft(t.due_date) : null;
                  return (
                    <article key={t.id} className="card !rounded-2xl !p-4">
                      <div className="flex items-start justify-between gap-2">
                        <label className="flex flex-1 cursor-pointer items-start gap-2.5">
                          <input
                            type="checkbox"
                            checked={t.is_completed}
                            onChange={() => toggleComplete(t)}
                            className="mt-0.5"
                          />
                          <div>
                            <h3 className={cn("font-sans text-sm font-semibold", t.is_completed && "text-muted line-through")}>
                              {t.title}
                            </h3>
                            <p className="mt-1 flex items-center gap-1.5 text-xs text-muted">
                              <span className={cn("h-2 w-2 rounded-full", prio.dot)} />
                              {prio.label}
                              {t.due_date ? ` · ${t.due_date}` : ""}
                            </p>
                          </div>
                        </label>
                        <div className="flex items-center gap-2">
                          {!t.is_completed && left !== null && (
                            <span className={cn("shrink-0 text-xs font-bold", left <= 1 ? "text-danger" : "text-muted")}>
                              {countdownLabel(left)}
                            </span>
                          )}
                          <button type="button" className="btn btn-danger px-2 py-1" onClick={() => remove(t.id)} aria-label="Hapus tugas">
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </div>
                      {t.description && <p className="mt-2 pl-6 text-xs text-muted">{t.description}</p>}
                    </article>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}
    </>
  );
}
