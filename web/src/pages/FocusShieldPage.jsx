import { useCallback, useEffect, useRef, useState } from "react";
import { Award, CheckCircle2, Flame, RotateCcw, Shield, Timer, Zap } from "lucide-react";
import { Empty, PageHeader } from "../components/ui";
import { fetchFocusShield, logFocusUrge, resetFocusShield } from "../lib/api";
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
  const [shield, setShield] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // State timer "Reset 5 Menit"
  const [urgeActive, setUrgeActive] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(300);
  const [challenge, setChallenge] = useState(CHALLENGES[0]);
  const [triggerTag, setTriggerTag] = useState(TRIGGERS[0]);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState("");
  const timerRef = useRef(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await fetchFocusShield();
      setShield(data);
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
      if (!survived) {
        await resetFocusShield();
      }
      setUrgeActive(false);
      setFeedback(
        survived
          ? "Berhasil melewati dorongan! Log tersimpan."
          : "Streak di-reset dengan jujur. Rekor terbaik tetap tersimpan.",
      );
      await load();
    } catch (err) {
      setError(err.message || "Gagal menyimpan log.");
    } finally {
      setSaving(false);
    }
  };

  const handleManualReset = async () => {
    if (!confirm("Reset counter hari berjalan ke 0? Rekor terlama akan tetap tersimpan.")) return;
    setSaving(true);
    try {
      const updated = await resetFocusShield();
      setShield(updated);
      setFeedback("Counter berhasil di-reset ke hari ke-0.");
    } catch (err) {
      setError(err.message || "Gagal reset streak.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <PageHeader
        title="Focus Shield"
        subtitle="Penjaga stabilitas fokus & rutinitas harian. 100% privat untukmu."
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

      {loading && !shield ? (
        <div className="card py-12 text-center text-sm text-muted">Memuat Focus Shield...</div>
      ) : (
        <div className="grid gap-5 lg:grid-cols-3">
          {/* Streak Counter & Urge Button */}
          <section className="card space-y-5 lg:col-span-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-sky/15 text-sky">
                  <Shield size={20} />
                </span>
                <div>
                  <h2 className="text-lg font-semibold">{shield?.label || "Full Clean Streak"}</h2>
                  <p className="text-xs text-muted">Konsistensi harian tanpa gangguan impulsif</p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleManualReset}
                disabled={saving}
                className="btn btn-ghost px-3 py-1.5 text-xs"
              >
                <RotateCcw size={13} /> Reset Counter
              </button>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="rounded-2xl border border-line bg-paper/80 p-5">
                <p className="flex items-center gap-1.5 text-xs font-medium text-muted">
                  <Flame size={14} className="text-amber-500" /> Hari Berjalan
                </p>
                <p className="mt-1 font-display text-5xl font-bold tracking-tight">
                  {shield?.current_days ?? 0}
                  <span className="ml-2 text-base font-normal text-muted">hari</span>
                </p>
              </div>
              <div className="rounded-2xl border border-line bg-paper/80 p-5">
                <p className="flex items-center gap-1.5 text-xs font-medium text-muted">
                  <Award size={14} className="text-sky" /> Rekor Terlama
                </p>
                <p className="mt-1 font-display text-5xl font-bold tracking-tight text-sky">
                  {shield?.best_days ?? 0}
                  <span className="ml-2 text-base font-normal text-muted">hari</span>
                </p>
              </div>
            </div>

            {!urgeActive ? (
              <div className="rounded-2xl border border-pink-300/60 bg-gradient-to-r from-pink-500/10 to-amber-400/15 p-5">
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
                    Terlewat &amp; Reset Streak
                  </button>
                </div>
              </div>
            )}
          </section>

          {/* Riwayat Log Dorongan */}
          <section className="card space-y-3">
            <h2 className="text-lg font-semibold">Catatan Pengalihan</h2>
            <p className="text-xs text-muted">Pantau pola pemicu agar makin mudah dihindari.</p>

            {!shield?.recent_urges?.length ? (
              <Empty>Belum ada catatan. Bagus, tetap jaga ritme fokusmu!</Empty>
            ) : (
              <ul className="divide-y divide-line">
                {shield.recent_urges.map((u) => (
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
