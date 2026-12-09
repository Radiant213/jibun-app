import { useCallback, useEffect, useState } from "react";
import { Home, Plus, Sparkles, Trash2 } from "lucide-react";
import {
  createHomeReset,
  deleteHomeReset,
  fetchHomeResets,
  toggleHomeReset,
} from "../lib/api";
import { useAuth } from "../lib/AuthContext";
import { cn } from "../lib/utils";
import { Empty } from "./ui";

const DEFAULT_TEMPLATES = [
  { title: "Cuci alat makan setelah makan", schedule_label: "Harian" },
  { title: "Masukkan baju kotor ke keranjang / jadwal cuci", schedule_label: "Harian" },
  { title: "Bereskan meja & kamar 5 menit", schedule_label: "Harian" },
];

export default function HomeResetCard() {
  const { refreshUser } = useAuth();
  const [items, setItems] = useState([]);
  const [title, setTitle] = useState("");
  const [schedule, setSchedule] = useState("Harian");
  const [loading, setLoading] = useState(true);
  const [seeding, setSeeding] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await fetchHomeResets();
      setItems(Array.isArray(res) ? res : []);
    } catch (err) {
      setError(err.message || "Gagal memuat Home Reset.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleAdd = async (e) => {
    e.preventDefault();
    if (!title.trim()) return;
    setError("");
    try {
      await createHomeReset({ title: title.trim(), schedule_label: schedule.trim() || "Harian" });
      setTitle("");
      await load();
    } catch (err) {
      setError(err.message || "Gagal menambah Home Reset.");
    }
  };

  const handleSeed = async () => {
    setSeeding(true);
    setError("");
    try {
      for (const tpl of DEFAULT_TEMPLATES) {
        await createHomeReset(tpl);
      }
      await load();
    } catch (err) {
      setError(err.message || "Gagal mengisi template default.");
    } finally {
      setSeeding(false);
    }
  };

  const handleToggle = async (id) => {
    setError("");
    try {
      const res = await toggleHomeReset(id);
      setItems((prev) =>
        prev.map((it) => (it.id === id ? { ...it, completed_today: res.completed_today } : it)),
      );
      await refreshUser();
    } catch (err) {
      setError(err.message || "Gagal memperbarui Home Reset.");
    }
  };

  const handleDelete = async (id) => {
    setError("");
    try {
      await deleteHomeReset(id);
      setItems((prev) => prev.filter((it) => it.id !== id));
    } catch (err) {
      setError(err.message || "Gagal menghapus item.");
    }
  };

  return (
    <section className="card space-y-4 md:col-span-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-2xl bg-amber-400/20 text-amber-600 dark:text-amber-300">
            <Home size={18} />
          </span>
          <div>
            <h2 className="text-lg font-semibold leading-tight">Home Reset</h2>
            <p className="text-xs text-muted">Micro-chores cepat biar kamar &amp; rumah tetap rapi</p>
          </div>
        </div>
        <span className="chip">+10 XP</span>
      </div>

      {error && <p className="text-xs text-danger">{error}</p>}

      {loading && items.length === 0 ? (
        <p className="py-4 text-center text-sm text-muted">Memuat Home Reset...</p>
      ) : items.length === 0 ? (
        <div className="space-y-3">
          <Empty>Belum ada item Home Reset.</Empty>
          <button
            type="button"
            onClick={handleSeed}
            disabled={seeding}
            className="btn btn-ghost w-full text-xs"
          >
            <Sparkles size={14} className="text-brand" />
            {seeding ? "Menambahkan..." : "Isi Template Default"}
          </button>
        </div>
      ) : (
        <ul className="space-y-2">
          {items.map((it) => (
            <li
              key={it.id}
              className={cn(
                "flex items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-sm",
                it.completed_today
                  ? "border-emerald-400/40 bg-emerald-500/10"
                  : "border-line bg-paper/70",
              )}
            >
              <label className="flex flex-1 cursor-pointer items-center gap-2.5">
                <input
                  type="checkbox"
                  checked={it.completed_today}
                  onChange={() => handleToggle(it.id)}
                />
                <span className={cn("font-medium", it.completed_today && "text-muted line-through")}>
                  {it.title}
                </span>
                <span className="rounded-full bg-paper px-2 py-0.5 text-[10px] font-medium text-muted">
                  {it.schedule_label}
                </span>
              </label>
              <button
                type="button"
                onClick={() => handleDelete(it.id)}
                className="btn btn-danger px-1.5 py-1"
                aria-label={`Hapus ${it.title}`}
              >
                <Trash2 size={13} />
              </button>
            </li>
          ))}
        </ul>
      )}

      <form onSubmit={handleAdd} className="grid grid-cols-6 gap-2 border-t border-line pt-3">
        <input
          className="input col-span-3 text-xs"
          placeholder="Tambah micro-chore..."
          value={title}
          onChange={(e) => setTitle(e.target.value)}
        />
        <input
          className="input col-span-2 text-xs"
          placeholder="Jadwal (Harian)"
          value={schedule}
          onChange={(e) => setSchedule(e.target.value)}
        />
        <button type="submit" className="btn btn-primary col-span-1 px-2" disabled={!title.trim()} aria-label="Tambah home reset">
          <Plus size={15} />
        </button>
      </form>
    </section>
  );
}
