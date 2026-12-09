import { useCallback, useEffect, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { Empty, PageHeader } from "../components/ui";
import { createGoal, deleteGoal, fetchGoals, updateGoal } from "../lib/api";

export default function GoalsPage() {
  const [goals, setGoals] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [form, setForm] = useState({
    title: "",
    category: "Umum",
    target_value: "100",
    unit: "%",
    deadline: "",
  });

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await fetchGoals();
      setGoals(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(err.message || "Gagal memuat target.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const year = new Date().getFullYear();
  const avg = goals.length
    ? Math.round(
        goals.reduce(
          (s, g) => s + Math.min(100, Math.round((g.current_value / Math.max(1, g.target_value)) * 100)),
          0,
        ) / goals.length,
      )
    : 0;

  const add = async (e) => {
    e.preventDefault();
    if (!form.title.trim()) return;
    setError("");
    try {
      await createGoal({
        title: form.title.trim(),
        category: form.category.trim() || "Umum",
        target_value: Number(form.target_value) || 100,
        current_value: 0,
        unit: form.unit.trim() || "%",
        deadline: form.deadline || null,
      });
      setForm({ title: "", category: "Umum", target_value: "100", unit: "%", deadline: "" });
      await load();
    } catch (err) {
      setError(err.message || "Gagal menambah target.");
    }
  };

  const handleProgress = async (goal, nextValue) => {
    const clamped = Math.max(0, Math.min(goal.target_value, nextValue));
    setGoals((prev) => prev.map((g) => (g.id === goal.id ? { ...g, current_value: clamped } : g)));
    try {
      await updateGoal(goal.id, { current_value: clamped });
    } catch (err) {
      setError(err.message || "Gagal memperbarui progres.");
      await load();
    }
  };

  const remove = async (id) => {
    setError("");
    try {
      await deleteGoal(id);
      setGoals((prev) => prev.filter((g) => g.id !== id));
    } catch (err) {
      setError(err.message || "Gagal menghapus target.");
    }
  };

  return (
    <>
      <PageHeader title={`Target ${year}`} subtitle="Target besar tahun ini. Geser progresnya kapan saja." />

      {error && (
        <div className="mb-4 rounded-2xl border border-danger/30 bg-danger/10 px-4 py-3 text-xs text-danger">
          {error}
        </div>
      )}

      <section className="card mb-4">
        <div className="mb-2 flex justify-between text-sm">
          <span className="font-medium">Progres keseluruhan</span>
          <span className="font-semibold tabular-nums">{avg}%</span>
        </div>
        <div className="h-3 rounded-full bg-paper">
          <div className="h-3 rounded-full bg-gradient-to-r from-brand via-coral to-gold" style={{ width: `${avg}%` }} />
        </div>
      </section>

      <form onSubmit={add} className="card mb-4 grid gap-3 md:grid-cols-6">
        <div className="md:col-span-2">
          <label htmlFor="g-title" className="label">Target baru</label>
          <input id="g-title" className="input" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="mis. Baca 12 buku tahun ini" />
        </div>
        <div>
          <label htmlFor="g-cat" className="label">Kategori</label>
          <input id="g-cat" className="input" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} placeholder="Umum" />
        </div>
        <div>
          <label htmlFor="g-target" className="label">Target angka</label>
          <input id="g-target" type="number" min="1" className="input" value={form.target_value} onChange={(e) => setForm({ ...form, target_value: e.target.value })} />
        </div>
        <div>
          <label htmlFor="g-unit" className="label">Satuan</label>
          <input id="g-unit" className="input" value={form.unit} onChange={(e) => setForm({ ...form, unit: e.target.value })} placeholder="% / buku / jam" />
        </div>
        <div className="flex items-end">
          <button type="submit" className="btn btn-primary w-full" disabled={!form.title.trim()}><Plus size={16} /> Tambah</button>
        </div>
      </form>

      {loading ? (
        <div className="card py-8 text-center text-sm text-muted">Memuat target...</div>
      ) : goals.length === 0 ? (
        <Empty>Belum ada target tahun ini. Tulis satu di atas.</Empty>
      ) : (
        <ul className="grid gap-4 md:grid-cols-2">
          {goals.map((g) => {
            const pct = Math.min(100, Math.round((g.current_value / Math.max(1, g.target_value)) * 100));
            return (
              <li key={g.id} className="card">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="chip mb-1">{g.category}</span>
                    <h2 className="text-base font-semibold">{g.title}</h2>
                    <p className="text-xs text-muted">
                      {g.current_value} / {g.target_value} {g.unit}
                      {g.deadline ? ` · Deadline ${g.deadline}` : ""}
                    </p>
                  </div>
                  <button type="button" className="btn btn-danger px-2 py-1" onClick={() => remove(g.id)} aria-label="Hapus target"><Trash2 size={14} /></button>
                </div>
                <div className="mt-4 flex items-center gap-3">
                  <input
                    type="range"
                    min={0}
                    max={g.target_value}
                    step={Math.max(1, Math.round(g.target_value / 20))}
                    value={g.current_value}
                    onChange={(e) => handleProgress(g, Number(e.target.value))}
                    aria-label={`Progres ${g.title}`}
                    className="h-2 w-full cursor-pointer accent-brand"
                  />
                  <span className="w-12 text-right font-display text-lg font-bold tabular-nums">{pct}%</span>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
