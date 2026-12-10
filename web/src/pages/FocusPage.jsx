import { useCallback, useEffect, useRef, useState } from "react";
import { BookOpen, CheckCircle2, Pause, Play, RotateCcw, Timer, Trash2 } from "lucide-react";
import CustomSelect from "../components/CustomSelect";
import { Empty, PageHeader } from "../components/ui";
import { createFocusSession, deleteFocusSession, fetchFocusSessions } from "../lib/api";
import { useAuth } from "../lib/AuthContext";
import { cn, pad } from "../lib/utils";

const GENERAL_TOPICS = ["Belajar Mandiri", "Proyek / Coding", "Membaca", "Tugas", "Umum"];
const SNBT_TOPICS = [
  "Penalaran Umum",
  "Pengetahuan & Pemahaman Umum",
  "Pemahaman Bacaan & Menulis",
  "Pengetahuan Kuantitatif",
  "Literasi B. Indonesia",
  "Literasi B. Inggris",
  "Penalaran Matematika",
  "Proyek / Tugas",
];

const PRESETS = [
  { label: "25 / 5", focus: 25, rest: 5 },
  { label: "50 / 10", focus: 50, rest: 10 },
  { label: "15 / 3", focus: 15, rest: 3 },
];

export default function FocusPage() {
  const { user, refreshUser } = useAuth();
  const showSnbt = Boolean(user?.preferences?.show_snbt);
  const categories = showSnbt ? SNBT_TOPICS : GENERAL_TOPICS;

  const [sessions, setSessions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [presetIdx, setPresetIdx] = useState(0);
  const [phase, setPhase] = useState("focus");
  const [secondsLeft, setSecondsLeft] = useState(PRESETS[0].focus * 60);
  const [running, setRunning] = useState(false);
  const [category, setCategory] = useState(categories[0]);
  const [topic, setTopic] = useState("");
  const intervalRef = useRef(null);

  useEffect(() => {
    setCategory(categories[0]);
  }, [showSnbt]); // eslint-disable-line react-hooks/exhaustive-deps

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await fetchFocusSessions();
      setSessions(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(err.message || "Gagal memuat riwayat sesi fokus.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (!running) return;
    intervalRef.current = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setRunning(false);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, [running]);

  const activePreset = PRESETS[presetIdx];
  const totalPhaseSec = (phase === "focus" ? activePreset.focus : activePreset.rest) * 60;
  const progressPct = Math.round(((totalPhaseSec - secondsLeft) / totalPhaseSec) * 100);

  const selectPreset = (idx) => {
    setRunning(false);
    setPresetIdx(idx);
    setPhase("focus");
    setSecondsLeft(PRESETS[idx].focus * 60);
  };

  const resetTimer = () => {
    setRunning(false);
    setSecondsLeft((phase === "focus" ? activePreset.focus : activePreset.rest) * 60);
  };

  const finishAndSave = async () => {
    const elapsedMin = Math.max(1, Math.round((totalPhaseSec - secondsLeft) / 60) || activePreset.focus);
    setError("");
    try {
      await createFocusSession({
        topic: topic.trim() || category,
        category: showSnbt ? category : "general",
        duration_minutes: elapsedMin,
      });
      setTopic("");
      setRunning(false);
      const nextPhase = phase === "focus" ? "rest" : "focus";
      setPhase(nextPhase);
      setSecondsLeft((nextPhase === "focus" ? activePreset.focus : activePreset.rest) * 60);
      await Promise.all([load(), refreshUser()]);
    } catch (err) {
      setError(err.message || "Gagal menyimpan sesi fokus.");
    }
  };

  const handleDelete = async (id) => {
    setError("");
    try {
      await deleteFocusSession(id);
      setSessions((prev) => prev.filter((s) => s.id !== id));
    } catch (err) {
      setError(err.message || "Gagal menghapus sesi.");
    }
  };

  const now = new Date();
  const todayPrefix = now.toISOString().slice(0, 10);
  const weekCutoff = Date.now() - 7 * 86400000;
  const todayMins = sessions
    .filter((s) => s.completed_at?.slice(0, 10) === todayPrefix)
    .reduce((a, b) => a + b.duration_minutes, 0);
  const weekMins = sessions
    .filter((s) => new Date(s.completed_at).getTime() >= weekCutoff)
    .reduce((a, b) => a + b.duration_minutes, 0);

  return (
    <>
      <PageHeader
        title={showSnbt ? "Fokus & SNBT" : "Fokus & Belajar"}
        subtitle={
          showSnbt
            ? "Timer Pomodoro untuk sesi persiapan SNBT terukur (+15 XP per sesi)."
            : "Timer Pomodoro untuk menjaga fokus kerja & belajar harian (+15 XP per sesi)."
        }
      />

      {error && (
        <div className="mb-4 rounded-2xl border border-danger/30 bg-danger/10 px-4 py-3 text-xs text-danger">
          {error}
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-3">
        <section className="card space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-lg font-semibold">
              <Timer size={18} className="text-sky" /> Timer Fokus
            </h2>
            <div className="flex gap-1 rounded-xl bg-paper p-1">
              {PRESETS.map((p, i) => (
                <button
                  key={p.label}
                  type="button"
                  onClick={() => selectPreset(i)}
                  className={cn(
                    "rounded-lg px-2 py-1 text-xs font-medium",
                    presetIdx === i ? "bg-surface text-ink shadow-sm" : "text-muted",
                  )}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          <div className="rounded-2xl bg-paper p-5 text-center">
            <span className={cn("chip mb-2", phase === "focus" ? "bg-sky/15 text-sky" : "bg-leaf/15 text-leaf")}>
              {phase === "focus" ? "Sesi Fokus" : "Istirahat"}
            </span>
            <p className="font-display text-5xl font-bold tabular-nums tracking-tight">
              {pad(Math.floor(secondsLeft / 60))}:{pad(secondsLeft % 60)}
            </p>
            <div className="mt-4 h-2 rounded-full bg-line">
              <div
                className={cn("h-2 rounded-full transition-all", phase === "focus" ? "bg-sky" : "bg-leaf")}
                style={{ width: `${Math.min(100, Math.max(0, progressPct))}%` }}
              />
            </div>
          </div>

          <div className="flex gap-2">
            <button type="button" onClick={() => setRunning(!running)} className="btn btn-primary flex-1">
              {running ? <><Pause size={16} /> Jeda</> : <><Play size={16} /> Mulai</>}
            </button>
            <button type="button" onClick={resetTimer} className="btn btn-ghost px-3" aria-label="Reset timer">
              <RotateCcw size={16} />
            </button>
          </div>

          <div className="space-y-2 border-t border-line pt-3">
            <div>
              <label htmlFor="f-cat" className="label">{showSnbt ? "Subtes / Materi SNBT" : "Kategori"}</label>
              <CustomSelect
                id="f-cat"
                value={category}
                options={categories}
                onChange={setCategory}
              />
            </div>
            <div>
              <label htmlFor="f-topic" className="label">Topik sesi (opsional)</label>
              <input
                id="f-topic"
                className="input"
                placeholder={showSnbt ? "mis. 20 soal penalaran logis" : "mis. Belajar Rust Axum"}
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
              />
            </div>
            <button type="button" onClick={finishAndSave} className="btn btn-ghost w-full text-xs">
              <CheckCircle2 size={15} className="text-leaf" /> Simpan Sesi (+15 XP)
            </button>
          </div>
        </section>

        <div className="space-y-4 lg:col-span-2">
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="card">
              <p className="text-xs text-muted">Fokus hari ini</p>
              <p className="font-display text-2xl font-bold">{todayMins} mnt</p>
            </div>
            <div className="card">
              <p className="text-xs text-muted">7 hari terakhir</p>
              <p className="font-display text-2xl font-bold">{(weekMins / 60).toFixed(1)} jam</p>
            </div>
            <div className="card">
              <p className="text-xs text-muted">Total sesi</p>
              <p className="font-display text-2xl font-bold text-sky">{sessions.length}</p>
            </div>
          </div>

          <section className="card">
            <h2 className="mb-3 flex items-center gap-2 text-lg font-semibold">
              <BookOpen size={18} className="text-leaf" /> Riwayat Sesi Fokus
            </h2>
            {loading ? (
              <p className="py-4 text-sm text-muted">Memuat riwayat...</p>
            ) : sessions.length === 0 ? (
              <Empty>Belum ada sesi fokus tercatat.</Empty>
            ) : (
              <ul className="divide-y divide-line">
                {sessions.slice(0, 20).map((s) => (
                  <li key={s.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                    <div>
                      <p className="font-medium">{s.topic}</p>
                      <p className="text-xs text-muted">
                        {new Date(s.completed_at).toLocaleString("id-ID", {
                          day: "2-digit",
                          month: "short",
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                        {s.category !== "general" ? ` · ${s.category}` : ""}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="chip">{s.duration_minutes} mnt</span>
                      <button
                        type="button"
                        onClick={() => handleDelete(s.id)}
                        className="btn btn-danger px-1.5 py-1"
                        aria-label="Hapus sesi"
                      >
                        <Trash2 size={13} />
                      </button>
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
