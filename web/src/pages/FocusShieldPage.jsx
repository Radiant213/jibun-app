import { useCallback, useEffect, useRef, useState } from "react";
import { Award, CheckCircle2, Flame, Plus, RotateCcw, Shield, Timer, Trash2, Zap } from "lucide-react";
import { Empty, PageHeader } from "../components/ui";
import {
  createFocusShield, deleteFocusShield, fetchFocusShield, logFocusUrge, resetFocusShield,
} from "../lib/api";
import { cn } from "../lib/utils";

const CHALLENGES = [
  "Push-up 20x sekarang",
  "Cuci muka & minum segelas air",
  "Bereskan wastafel sekarang",
  "Squat 25x di tempat sekarang",
  "Jalan cepat 3 menit keluar kamar",
  "Rapikan meja kerja selama 3 menit",
];

const TRIGGERS = ["Bosen", "Capek", "Habis Scroll", "Sendirian"];

function formatTimer(sec) {
  const m = String(Math.floor(sec / 60)).padStart(2, "0");
  const s = String(sec % 60).padStart(2, "0");
  return `${m}:${s}`;
}

export default function FocusShieldPage() {
  const [data, setData] = useState({ trackers: [], recent_urges: [] });
  const [newLabel, setNewLabel] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [urgeActive, setUrgeActive] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(300);
  const [challenge, setChallenge] = useState(CHALLENGES[0]);
  const [triggerTag, setTriggerTag] = useState(TRIGGERS[0]);
  const [selectedTrackerId, setSelectedTrackerId] = useState("");
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState("");
  const timerRef = useRef(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await fetchFocusShield();
      const trackers = res?.trackers || [];
      setData({ trackers, recent_urges: res?.recent_urges || [] });
      setSelectedTrackerId((prev) => prev || trackers[0]?.id || "");
    } catch (err) {
      setError(err.message || "Gagal memuat Focus Shield.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (!urgeActive) return;
    timerRef.current = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          clearInterval(timerRef.current);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [urgeActive]);

  const handleAddTracker = async (e) => {
    e.preventDefault();
    if (!newLabel.trim()) return;
    setError("");
    try {
      await createFocusShield(newLabel.trim());
      setNewLabel("");
      await load();
    } catch (err) {
      setError(err.message || "Gagal menambah tracker.");
    }
  };

  const handleResetTracker = async (tracker) => {
    if (!confirm(`Reset tracker "${tracker.label}" ke hari ke-0? Rekor terlama tetap tersimpan.`)) return;
    setSaving(true);
    setError("");
    try {
      await resetFocusShield(tracker.id);
      setFeedback(`Tracker "${tracker.label}" di-reset ke hari ke-0.`);
      await load();
    } catch (err) {
      setError(err.message || "Gagal reset tracker.");
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteTracker = async (tracker) => {
    if (!confirm(`Hapus tracker "${tracker.label}"?`)) return;
    setError("");
    try {
      await deleteFocusShield(tracker.id);
      await load();
    } catch (err) {
      setError(err.message || "Gagal menghapus tracker.");
    }
  };

  const startUrgeReset = () => {
    const pick = CHALLENGES[Math.floor(Math.random() * CHALLENGES.length)];
    setChallenge(pick);
    setSecondsLeft(300);
    setUrgeActive(true);
    setFeedback("");
  };

  const handleSaveUrge = async (survived) => {
    setSaving(true);
    setError("");
    try {
      await logFocusUrge({
        trigger_tag: triggerTag,
        action_taken: challenge,
        survived,
      });
      if (!survived && selectedTrackerId) {
        await resetFocusShield(selectedTrackerId);
      }
      setUrgeActive(false);
      setFeedback(
        survived
          ? "Berhasil melewati dorongan! Log tersimpan."
          : "Tracker di-reset dengan jujur. Rekor terbaik tetap tersimpan.",
      );
      await load();
    } catch (err) {
      setError(err.message || "Gagal menyimpan log.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <PageHeader
        title="Focus Shield"
        subtitle="Multi-tracker penjaga stabilitas fokus & rutinitas harian. 100% privat untukmu."
      />

      {error && (
        <div className="mb-4 rounded-2xl border border-danger/30 bg-danger/10 px-4 py-3 text-sm text-danger">
          {error}
        </div>
      )}

      {feedback && (
        <div className="mb-4 rounded-2xl border border-leaf/30 bg-leaf/15 px-4 py-3 text-sm font-medium text-leaf">
          {feedback}
        </div>
      )}

      {loading && data.trackers.length === 0 ? (
        <div className="card py-12 text-center text-sm text-muted">Memuat Focus Shield...</div>
      ) : (
        <div className="grid gap-5 lg:grid-cols-3">
          <div className="space-y-5 lg:col-span-2">
            {/* Daftar Multi-Tracker */}
            <section className="card space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="flex items-center gap-2 text-lg font-semibold">
                  <Shield size={18} className="text-sky" /> Tracker Aktif
                </h2>
                <form onSubmit={handleAddTracker} className="flex gap-2">
                  <input
                    className="input py-1.5 text-xs"
                    placeholder="Tracker baru (mis. Bebas Scroll)"
                    value={newLabel}
                    onChange={(e) => setNewLabel(e.target.value)}
                  />
                  <button type="submit" className="btn btn-primary px-3 py-1.5 text-xs" disabled={!newLabel.trim()}>
                    <Plus size={14} /> Tambah
                  </button>
                </form>
              </div>

              {data.trackers.length === 0 ? (
                <Empty>Belum ada tracker.</Empty>
              ) : (
                <div className="grid gap-3 sm:grid-cols-2">
                  {data.trackers.map((t) => (
                    <article key={t.id} className="rounded-2xl border border-line bg-paper/80 p-4">
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="font-semibold text-ink">{t.label}</h3>
                        <div className="flex gap-1">
                          <button
                            type="button"
                            onClick={() => handleResetTracker(t)}
                            disabled={saving}
                            className="btn btn-ghost px-2 py-1 text-[11px]"
                            title="Reset tracker ini"
                          >
                            <RotateCcw size={12} /> Reset
                          </button>
                          {data.trackers.length > 1 && (
                            <button
                              type="button"
                              onClick={() => handleDeleteTracker(t)}
                              className="btn btn-danger px-2 py-1"
                              aria-label={`Hapus ${t.label}`}
                            >
                              <Trash2 size={12} />
                            </button>
                          )}
                        </div>
                      </div>
                      <div className="mt-3 flex items-end justify-between">
                        <div>
                          <p className="flex items-center gap-1 text-[11px] text-muted">
                            <Flame size={12} className="text-amber-500" /> Berjalan
                          </p>
                          <p className="font-display text-3xl font-bold">{t.current_days} hari</p>
                        </div>
                        <div className="text-right">
                          <p className="flex items-center justify-end gap-1 text-[11px] text-muted">
                            <Award size={12} className="text-sky" /> Rekor
                          </p>
                          <p className="font-display text-xl font-bold text-sky">{t.best_days} hari</p>
                        </div>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </section>

            {/* Tombol Reset 5 Menit */}
            <section className="card">
              {!urgeActive ? (
                <div className="rounded-2xl border border-coral/40 bg-gradient-to-r from-brand/10 to-gold/15 p-5">
                  <h3 className="text-base font-semibold">Merasa goyah atau terdistraksi?</h3>
                  <p className="mt-1 text-sm text-muted">
                    Alihkan perhatian selama 5 menit dengan satu tantangan fisik singkat sebelum mengambil keputusan apa pun.
                  </p>
                  <button
                    type="button"
                    onClick={startUrgeReset}
                    className="btn btn-primary mt-4 w-full py-3 text-base sm:w-auto"
                  >
                    <Timer size={18} /> Reset 5 Menit (Urge Button)
                  </button>
                </div>
              ) : (
                <div className="space-y-4 rounded-2xl border border-sky/40 bg-paper p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="chip bg-sky/15 text-sky">Mode Alihkan Fokus (5 Menit)</span>
                    <span className="font-display text-4xl font-bold tabular-nums text-ink">
                      {formatTimer(secondsLeft)}
                    </span>
                  </div>

                  <div className="rounded-xl border border-amber-300/60 bg-amber-400/15 p-4">
                    <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-amber-700 dark:text-amber-300">
                      <Zap size={13} /> Tantangan Fisik Sekarang
                    </p>
                    <p className="mt-1 font-display text-xl font-bold">{challenge}</p>
                  </div>

                  <div>
                    <span className="label">Apa pemicunya saat ini?</span>
                    <div className="flex flex-wrap gap-2">
                      {TRIGGERS.map((tag) => (
                        <button
                          key={tag}
                          type="button"
                          onClick={() => setTriggerTag(tag)}
                          className={cn("btn px-3 py-1.5 text-xs", triggerTag === tag ? "btn-primary" : "btn-ghost")}
                        >
                          {tag}
                        </button>
                      ))}
                    </div>
                  </div>

                  {data.trackers.length > 0 && (
                    <div>
                      <label htmlFor="fs-select" className="label">Tracker terkait (jika perlu reset)</label>
                      <select
                        id="fs-select"
                        className="input text-xs"
                        value={selectedTrackerId}
                        onChange={(e) => setSelectedTrackerId(e.target.value)}
                      >
                        {data.trackers.map((t) => (
                          <option key={t.id} value={t.id}>{t.label}</option>
                        ))}
                      </select>
                    </div>
                  )}

                  <div className="flex flex-wrap gap-2 pt-1">
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => handleSaveUrge(true)}
                      className="btn btn-primary flex-1"
                    >
                      <CheckCircle2 size={16} /> Berhasil Lewati (Simpan Log)
                    </button>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => handleSaveUrge(false)}
                      className="btn btn-ghost text-xs text-danger"
                    >
                      Terlewat &amp; Reset Tracker
                    </button>
                  </div>
                </div>
              )}
            </section>
          </div>

          <section className="card space-y-3">
            <h2 className="text-lg font-semibold">Catatan Pengalihan</h2>
            <p className="text-xs text-muted">Pantau pola pemicu agar makin mudah dihindari.</p>

            {data.recent_urges.length === 0 ? (
              <Empty>Belum ada catatan. Bagus, tetap jaga ritme fokusmu!</Empty>
            ) : (
              <ul className="divide-y divide-line">
                {data.recent_urges.map((u) => (
                  <li key={u.id} className="py-2.5 text-sm">
                    <div className="flex items-center justify-between gap-2">
                      <span className="chip">{u.trigger_tag}</span>
                      <span className={cn("text-xs font-semibold", u.survived ? "text-leaf" : "text-danger")}>
                        {u.survived ? "Bertahan" : "Reset"}
                      </span>
                    </div>
                    <p className="mt-1 text-xs font-medium text-ink">{u.action_taken}</p>
                    <p className="mt-0.5 text-[11px] text-muted">
                      {new Date(u.created_at).toLocaleString("id-ID", {
                        day: "2-digit",
                        month: "short",
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}
    </>
  );
}
