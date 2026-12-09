import { useCallback, useEffect, useState } from "react";
import { Gamepad2, Lock, Plus, ShieldCheck, Trash2 } from "lucide-react";
import { createProtocol, deleteProtocol, fetchProtocols, toggleProtocol } from "../lib/api";
import { useAuth } from "../lib/AuthContext";
import { cn } from "../lib/utils";
import { Empty } from "./ui";

export default function ProtocolCard() {
  const { refreshUser } = useAuth();
  const [data, setData] = useState({
    today_mode: "weekday",
    play_unlocked: false,
    mandatory_total: 0,
    mandatory_done: 0,
    items: [],
  });
  const [viewMode, setViewMode] = useState(null);
  const [title, setTitle] = useState("");
  const [mandatory, setMandatory] = useState(true);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await fetchProtocols();
      setData(res);
      setViewMode((prev) => prev || res.today_mode);
    } catch (err) {
      setError(err.message || "Gagal memuat Daily Protocol.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const activeMode = viewMode || data.today_mode;
  const visibleItems = data.items.filter((it) => it.mode === activeMode);

  const handleAdd = async (e) => {
    e.preventDefault();
    if (!title.trim()) return;
    setError("");
    try {
      await createProtocol({
        mode: activeMode,
        title: title.trim(),
        is_mandatory: mandatory,
        sort_order: visibleItems.length,
      });
      setTitle("");
      await load();
    } catch (err) {
      setError(err.message || "Gagal menambah protokol.");
    }
  };

  const handleToggle = async (id) => {
    setError("");
    try {
      await toggleProtocol(id);
      await Promise.all([load(), refreshUser()]);
    } catch (err) {
      setError(err.message || "Gagal memperbarui protokol.");
    }
  };

  const handleDelete = async (id) => {
    setError("");
    try {
      await deleteProtocol(id);
      await load();
    } catch (err) {
      setError(err.message || "Gagal menghapus protokol.");
    }
  };

  const isTodayMode = activeMode === data.today_mode;
  const titleLabel =
    activeMode === "weekday" ? "After-PKL Protocol" : "Weekend Anchor";

  return (
    <section className="card space-y-4 md:col-span-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-2xl bg-brand/15 text-brand dark:text-coral">
            <ShieldCheck size={18} />
          </span>
          <div>
            <h2 className="text-lg font-semibold leading-tight">{titleLabel}</h2>
            <p className="text-xs text-muted">
              {data.today_mode === "weekday"
                ? "Mode hari ini: Weekday (Senin–Jumat)"
                : "Mode hari ini: Weekend (Sabtu–Minggu)"}
            </p>
          </div>
        </div>

        <div className="flex gap-1 rounded-xl bg-paper p-1 text-xs">
          {["weekday", "weekend"].map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setViewMode(m)}
              className={cn(
                "rounded-lg px-2.5 py-1 font-medium",
                activeMode === m ? "bg-surface text-ink shadow-sm" : "text-muted",
              )}
            >
              {m === "weekday" ? "Weekday" : "Weekend"}
            </button>
          ))}
        </div>
      </div>

      {/* Indikator Free Time / Gaming Unlock */}
      <div
        className={cn(
          "flex items-center justify-between gap-2 rounded-2xl border px-3.5 py-2.5 text-xs font-semibold",
          data.play_unlocked
            ? "border-emerald-400/50 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
            : "border-amber-300/60 bg-amber-400/15 text-amber-800 dark:text-amber-300",
        )}
      >
        <span className="flex items-center gap-2">
          {data.play_unlocked ? <Gamepad2 size={15} /> : <Lock size={14} />}
          {data.play_unlocked
            ? "Free Time / Gaming Terbuka!"
            : data.mandatory_total === 0
              ? "Tambahkan protokol wajib untuk mengaktifkan Earn Your Play"
              : `Selesaikan wajib hari ini (${data.mandatory_done}/${data.mandatory_total}) untuk buka Free Time / Gaming`}
        </span>
        <span className="chip">+10 XP</span>
      </div>

      {error && <p className="text-xs text-danger">{error}</p>}

      {loading && data.items.length === 0 ? (
        <p className="py-4 text-center text-sm text-muted">Memuat protokol...</p>
      ) : visibleItems.length === 0 ? (
        <Empty>Belum ada item {titleLabel}.</Empty>
      ) : (
        <ul className="space-y-2">
          {visibleItems.map((it) => (
            <li
              key={it.id}
              className={cn(
                "flex items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-sm",
                it.completed_today && isTodayMode
                  ? "border-emerald-400/40 bg-emerald-500/10"
                  : "border-line bg-paper/70",
              )}
            >
              <label className="flex flex-1 cursor-pointer items-center gap-2.5">
                <input
                  type="checkbox"
                  checked={it.completed_today}
                  disabled={!isTodayMode}
                  onChange={() => handleToggle(it.id)}
                />
                <span className={cn("font-medium", it.completed_today && isTodayMode && "text-muted line-through")}>
                  {it.title}
                </span>
                {it.is_mandatory && (
                  <span className="rounded-full bg-brand/10 px-2 py-0.5 text-[10px] font-semibold text-brand dark:text-coral">
                    Wajib
                  </span>
                )}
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

      <form onSubmit={handleAdd} className="space-y-2 border-t border-line pt-3">
        <div className="flex gap-2">
          <input
            className="input text-xs"
            placeholder={`Tambah langkah ${titleLabel}...`}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
          <button type="submit" className="btn btn-primary px-3" disabled={!title.trim()} aria-label="Tambah protokol">
            <Plus size={15} />
          </button>
        </div>
        <label className="flex cursor-pointer items-center gap-2 text-xs text-muted">
          <input
            type="checkbox"
            checked={mandatory}
            onChange={(e) => setMandatory(e.target.checked)}
          />
          Syarat wajib buka Free Time / Gaming
        </label>
      </form>
    </section>
  );
}
