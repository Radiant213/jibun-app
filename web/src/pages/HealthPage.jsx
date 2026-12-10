import { useCallback, useEffect, useState } from "react";
import {
  Activity, Dumbbell, Flame, Footprints, HeartPulse, Moon, Plus, Smile, Trash2, Tv,
} from "lucide-react";
import CustomSelect from "../components/CustomSelect";
import { Empty, PageHeader } from "../components/ui";
import {
  createWorkout, deleteWorkout, fetchHealthSummary, fetchWorkouts, upsertHealthCheckin,
} from "../lib/api";
import { useAuth } from "../lib/AuthContext";
import { cn, formatDurationMinutes } from "../lib/utils";

const INITIAL_HEALTH = {
  sleep_hours: "7",
  steps: "5000",
  workout_minutes: "0",
  mood_score: "4",
  energy_score: "4",
  youtube_minutes: "0",
  heart_rate_avg: "",
};

const INITIAL_WORKOUT = {
  workout_type: "",
  duration_minutes: "30",
  calories: "150",
  workout_date: "",
  note: "",
};

export default function HealthPage() {
  const { refreshUser } = useAuth();
  const [tab, setTab] = useState("health"); // health | workout

  const [summary, setSummary] = useState({ today: null, history: [] });
  const [workouts, setWorkouts] = useState([]);
  const [hForm, setHForm] = useState(INITIAL_HEALTH);
  const [wForm, setWForm] = useState(INITIAL_WORKOUT);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [hData, wData] = await Promise.all([fetchHealthSummary(), fetchWorkouts()]);
      setSummary(hData);
      setWorkouts(Array.isArray(wData) ? wData : []);
      if (hData?.today) {
        setHForm({
          sleep_hours: String(hData.today.sleep_hours ?? 0),
          steps: String(hData.today.steps ?? 0),
          workout_minutes: String(hData.today.workout_minutes ?? 0),
          mood_score: String(hData.today.mood_score ?? 3),
          energy_score: String(hData.today.energy_score ?? 3),
          youtube_minutes: String(hData.today.youtube_minutes ?? 0),
          heart_rate_avg: hData.today.heart_rate_avg ? String(hData.today.heart_rate_avg) : "",
        });
      }
    } catch (err) {
      setError(err.message || "Gagal memuat data kesehatan & workout.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleSaveHealth = async (e) => {
    e.preventDefault();
    setSaving(true);
    setMsg("");
    setError("");
    try {
      await upsertHealthCheckin({
        sleep_hours: Number(hForm.sleep_hours) || 0,
        steps: Number(hForm.steps) || 0,
        workout_minutes: Number(hForm.workout_minutes) || 0,
        mood_score: Number(hForm.mood_score) || 3,
        energy_score: Number(hForm.energy_score) || 3,
        youtube_minutes: Number(hForm.youtube_minutes) || 0,
        heart_rate_avg: hForm.heart_rate_avg ? Number(hForm.heart_rate_avg) : null,
      });
      setMsg("Data kesehatan hari ini tersimpan.");
      await load();
    } catch (err) {
      setError(err.message || "Gagal menyimpan data kesehatan.");
    } finally {
      setSaving(false);
    }
  };

  const handleAddWorkout = async (e) => {
    e.preventDefault();
    if (!wForm.workout_type.trim()) return;
    setSaving(true);
    setMsg("");
    setError("");
    try {
      await createWorkout({
        workout_type: wForm.workout_type.trim(),
        duration_minutes: Number(wForm.duration_minutes) || 0,
        calories: Number(wForm.calories) || 0,
        source: "manual",
        workout_date: wForm.workout_date || null,
        note: wForm.note.trim(),
      });
      setWForm(INITIAL_WORKOUT);
      setMsg("Workout tercatat (+20 XP)!");
      await Promise.all([load(), refreshUser()]);
    } catch (err) {
      setError(err.message || "Gagal mencatat workout.");
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteWorkout = async (id) => {
    setError("");
    try {
      await deleteWorkout(id);
      setWorkouts((prev) => prev.filter((w) => w.id !== id));
    } catch (err) {
      setError(err.message || "Gagal menghapus workout.");
    }
  };

  const history = summary.history || [];
  const count = history.length || 1;
  const avgSleep = history.length
    ? (history.reduce((s, r) => s + r.sleep_hours, 0) / count).toFixed(1)
    : "—";
  const avgSteps = history.length
    ? Math.round(history.reduce((s, r) => s + r.steps, 0) / count).toLocaleString("id-ID")
    : "—";
  const avgMood = history.length
    ? (history.reduce((s, r) => s + r.mood_score, 0) / count).toFixed(1)
    : "—";
  const hrRows = history.filter((r) => r.heart_rate_avg);
  const avgHr = hrRows.length
    ? Math.round(hrRows.reduce((s, r) => s + r.heart_rate_avg, 0) / hrRows.length)
    : "—";
  const todayYoutube = Number(summary.today?.youtube_minutes) || 0;
  const chartHistory = [...history].slice(0, 7).reverse();
  const maxChartYt = Math.max(60, ...chartHistory.map((r) => Number(r.youtube_minutes) || 0));

  const totalWorkoutMins = workouts.reduce((s, w) => s + w.duration_minutes, 0);
  const totalCalories = workouts.reduce((s, w) => s + w.calories, 0);

  return (
    <>
      <PageHeader
        title="Health & Workout"
        subtitle="Pantau tidur, langkah, heart rate dari Smart Band/Mobile, dan riwayat latihan fisik (+20 XP)."
        action={
          <div className="flex gap-1 rounded-xl bg-paper p-1 text-xs">
            <button
              type="button"
              onClick={() => setTab("health")}
              className={cn("rounded-lg px-3 py-1.5 font-semibold", tab === "health" ? "bg-surface text-ink shadow-sm" : "text-muted")}
            >
              Ringkasan Kesehatan
            </button>
            <button
              type="button"
              onClick={() => setTab("workout")}
              className={cn("rounded-lg px-3 py-1.5 font-semibold", tab === "workout" ? "bg-surface text-ink shadow-sm" : "text-muted")}
            >
              Riwayat Workout
            </button>
          </div>
        }
      />

      {error && (
        <div className="mb-4 rounded-2xl border border-danger/30 bg-danger/10 px-4 py-3 text-sm text-danger">
          {error}
        </div>
      )}
      {msg && (
        <div className="mb-4 rounded-2xl border border-leaf/30 bg-leaf/15 px-4 py-3 text-sm font-medium text-leaf">
          {msg}
        </div>
      )}

      {tab === "health" ? (
        <>
          <div className="mb-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <div className="card !p-4">
              <p className="flex items-center gap-1.5 text-xs text-muted"><Moon size={13} className="text-sky" /> Rata-rata Tidur</p>
              <p className="mt-1 font-display text-2xl font-bold">{avgSleep} jam</p>
            </div>
            <div className="card !p-4">
              <p className="flex items-center gap-1.5 text-xs text-muted"><Footprints size={13} className="text-leaf" /> Rata-rata Langkah</p>
              <p className="mt-1 font-display text-2xl font-bold">{avgSteps}</p>
            </div>
            <div className="card !p-4">
              <p className="flex items-center gap-1.5 text-xs text-muted"><HeartPulse size={13} className="text-danger" /> Rata-rata Heart Rate</p>
              <p className="mt-1 font-display text-2xl font-bold">{avgHr} {avgHr !== "—" ? "bpm" : ""}</p>
            </div>
            <div className="card !p-4">
              <p className="flex items-center gap-1.5 text-xs text-muted"><Smile size={13} className="text-amber-500" /> Rata-rata Mood</p>
              <p className="mt-1 font-display text-2xl font-bold">{avgMood} / 5</p>
            </div>
            <div className="card !p-4 sm:col-span-2 lg:col-span-1">
              <p className="flex items-center gap-1.5 text-xs text-muted"><Tv size={13} className="text-brand" /> YouTube Hari Ini</p>
              {todayYoutube > 0 ? (
                <p className="mt-1 font-display text-2xl font-bold">{formatDurationMinutes(todayYoutube)}</p>
              ) : (
                <>
                  <p className="mt-1 font-display text-2xl font-bold">0 mnt</p>
                  <p className="text-[11px] text-muted">Tersinkron dari Jibun Mobile</p>
                </>
              )}
            </div>
          </div>

          <div className="grid gap-5 lg:grid-cols-3">
            <form onSubmit={handleSaveHealth} className="card space-y-3">
              <h2 className="flex items-center gap-2 text-lg font-semibold">
                <Activity size={18} className="text-brand" /> Catat / Perbarui Data Hari Ini
              </h2>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="h-sleep" className="label">Tidur (jam)</label>
                  <input id="h-sleep" type="number" step="0.5" min="0" max="24" className="input" value={hForm.sleep_hours} onChange={(e) => setHForm({ ...hForm, sleep_hours: e.target.value })} />
                </div>
                <div>
                  <label htmlFor="h-steps" className="label">Langkah</label>
                  <input id="h-steps" type="number" min="0" className="input" value={hForm.steps} onChange={(e) => setHForm({ ...hForm, steps: e.target.value })} />
                </div>
                <div>
                  <label htmlFor="h-wrk" className="label">Workout (menit)</label>
                  <input id="h-wrk" type="number" min="0" className="input" value={hForm.workout_minutes} onChange={(e) => setHForm({ ...hForm, workout_minutes: e.target.value })} />
                </div>
                <div>
                  <label htmlFor="h-hr" className="label">Heart Rate (bpm)</label>
                  <input id="h-hr" type="number" min="0" className="input" placeholder="Opsional" value={hForm.heart_rate_avg} onChange={(e) => setHForm({ ...hForm, heart_rate_avg: e.target.value })} />
                </div>
                <div>
                  <label htmlFor="h-mood" className="label">Mood (1–5)</label>
                  <CustomSelect
                    id="h-mood"
                    value={hForm.mood_score}
                    options={["1", "2", "3", "4", "5"]}
                    onChange={(val) => setHForm({ ...hForm, mood_score: val })}
                  />
                </div>
                <div>
                  <label htmlFor="h-energy" className="label">Energi (1–5)</label>
                  <CustomSelect
                    id="h-energy"
                    value={hForm.energy_score}
                    options={["1", "2", "3", "4", "5"]}
                    onChange={(val) => setHForm({ ...hForm, energy_score: val })}
                  />
                </div>
              </div>

              <div>
                <label htmlFor="h-yt" className="label">Durasi YouTube / Hiburan (menit)</label>
                <input id="h-yt" type="number" min="0" className="input" value={hForm.youtube_minutes} onChange={(e) => setHForm({ ...hForm, youtube_minutes: e.target.value })} />
              </div>

              <button type="submit" className="btn btn-primary w-full" disabled={saving}>
                {saving ? "Menyimpan..." : "Simpan Data Kesehatan"}
              </button>
            </form>

            <section className="card space-y-4 lg:col-span-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-lg font-semibold">Histori 7 Hari Terakhir</h2>
                <span className="text-xs text-muted">Termasuk durasi YouTube dari Jibun Mobile</span>
              </div>

              {!loading && chartHistory.length > 0 && (
                <div className="rounded-2xl border border-line/70 bg-paper/60 p-3.5">
                  <div className="mb-2 flex items-center justify-between text-xs">
                    <span className="flex items-center gap-1.5 font-medium text-ink">
                      <Tv size={13} className="text-brand" /> Grafik Durasi YouTube (7 Hari)
                    </span>
                    <span className="text-muted">Skala maks {formatDurationMinutes(maxChartYt)}</span>
                  </div>
                  <div className="grid grid-cols-7 items-end gap-2 pt-2">
                    {chartHistory.map((item) => {
                      const mins = Number(item.youtube_minutes) || 0;
                      const heightPct = mins > 0 ? Math.max(10, Math.round((mins / maxChartYt) * 100)) : 4;
                      return (
                        <div key={`yt-${item.id}`} className="flex flex-col items-center gap-1.5">
                          <span className="text-[10px] font-medium text-muted">
                            {formatDurationMinutes(mins)}
                          </span>
                          <div className="flex h-20 w-full items-end rounded-lg bg-surface/80 p-1">
                            <div
                              className={cn(
                                "w-full rounded-md transition-all",
                                mins > 0
                                  ? "bg-gradient-to-t from-brand via-coral to-gold"
                                  : "bg-line/70"
                              )}
                              style={{ height: `${heightPct}%` }}
                            />
                          </div>
                          <span className="text-[10px] text-muted">{item.checkin_date.slice(5)}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {loading ? (
                <p className="py-6 text-sm text-muted">Memuat histori kesehatan...</p>
              ) : history.length === 0 ? (
                <Empty>Belum ada data kesehatan dalam 7 hari terakhir.</Empty>
              ) : (
                <div className="space-y-2.5">
                  {history.map((item) => (
                    <article key={item.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-paper/70 px-4 py-3 text-sm">
                      <div>
                        <p className="font-display font-semibold">{item.checkin_date}</p>
                        <p className="text-xs text-muted">Mood {item.mood_score}/5 · Energi {item.energy_score}/5</p>
                      </div>
                      <div className="flex flex-wrap gap-2 text-xs">
                        <span className="chip">{item.sleep_hours} jam tidur</span>
                        <span className="chip">{item.steps.toLocaleString("id-ID")} langkah</span>
                        <span className="chip">{item.workout_minutes} mnt workout</span>
                        {item.heart_rate_avg && <span className="chip">{item.heart_rate_avg} bpm</span>}
                        <span className="inline-flex items-center gap-1 rounded-full bg-paper px-2.5 py-0.5 text-xs text-muted">
                          <Tv size={11} />{" "}
                          {item.youtube_minutes > 0
                            ? formatDurationMinutes(item.youtube_minutes)
                            : "0 mnt • Jibun Mobile"}
                        </span>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </section>
          </div>
        </>
      ) : (
        <>
          <div className="mb-5 grid gap-3 sm:grid-cols-3">
            <div className="card !p-4">
              <p className="flex items-center gap-1.5 text-xs text-muted"><Dumbbell size={13} className="text-leaf" /> Total Sesi</p>
              <p className="mt-1 font-display text-2xl font-bold">{workouts.length}</p>
            </div>
            <div className="card !p-4">
              <p className="flex items-center gap-1.5 text-xs text-muted"><Activity size={13} className="text-sky" /> Total Durasi</p>
              <p className="mt-1 font-display text-2xl font-bold">{totalWorkoutMins} mnt</p>
            </div>
            <div className="card !p-4">
              <p className="flex items-center gap-1.5 text-xs text-muted"><Flame size={13} className="text-amber-500" /> Estimasi Kalori</p>
              <p className="mt-1 font-display text-2xl font-bold">{totalCalories.toLocaleString("id-ID")} kkal</p>
            </div>
          </div>

          <div className="grid gap-5 lg:grid-cols-3">
            <form onSubmit={handleAddWorkout} className="card h-fit space-y-3">
              <h2 className="flex items-center gap-2 text-lg font-semibold">
                <Dumbbell size={18} className="text-leaf" /> Catat Workout (+20 XP)
              </h2>
              <div>
                <label htmlFor="w-type" className="label">Jenis Latihan</label>
                <input
                  id="w-type"
                  className="input"
                  placeholder="mis. Push Day / Lari 5K / Calisthenics"
                  value={wForm.workout_type}
                  onChange={(e) => setWForm({ ...wForm, workout_type: e.target.value })}
                  required
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="w-dur" className="label">Durasi (menit)</label>
                  <input id="w-dur" type="number" min="0" className="input" value={wForm.duration_minutes} onChange={(e) => setWForm({ ...wForm, duration_minutes: e.target.value })} />
                </div>
                <div>
                  <label htmlFor="w-cal" className="label">Kalori (kkal)</label>
                  <input id="w-cal" type="number" min="0" className="input" value={wForm.calories} onChange={(e) => setWForm({ ...wForm, calories: e.target.value })} />
                </div>
              </div>
              <div>
                <label htmlFor="w-date" className="label">Tanggal (opsional)</label>
                <input id="w-date" type="date" className="input" value={wForm.workout_date} onChange={(e) => setWForm({ ...wForm, workout_date: e.target.value })} />
              </div>
              <div>
                <label htmlFor="w-note" className="label">Catatan</label>
                <input id="w-note" className="input" placeholder="Detail set / jarak / pace" value={wForm.note} onChange={(e) => setWForm({ ...wForm, note: e.target.value })} />
              </div>
              <button type="submit" className="btn btn-primary w-full" disabled={saving || !wForm.workout_type.trim()}>
                <Plus size={16} /> Simpan Workout
              </button>
            </form>

            <section className="card lg:col-span-2">
              <h2 className="mb-3 text-lg font-semibold">Riwayat Latihan</h2>
              {loading ? (
                <p className="py-6 text-sm text-muted">Memuat riwayat workout...</p>
              ) : workouts.length === 0 ? (
                <Empty>Belum ada latihan tercatat.</Empty>
              ) : (
                <ul className="divide-y divide-line">
                  {workouts.map((w) => (
                    <li key={w.id} className="flex items-center justify-between gap-3 py-3 text-sm">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-semibold">{w.workout_type}</span>
                          {w.source === "health_connect" ? (
                            <span className="inline-flex items-center rounded-full border border-coral/35 bg-gradient-to-r from-brand/15 to-gold/20 px-2.5 py-0.5 text-[10px] font-semibold text-brand dark:border-gold/30 dark:text-gold">
                              Health Connect
                            </span>
                          ) : (
                            <span className="rounded-full bg-paper px-2 py-0.5 text-[10px] font-medium text-muted">
                              Manual
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-muted">
                          {w.workout_date}
                          {w.note ? ` · ${w.note}` : ""}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="chip">{w.duration_minutes} mnt · {w.calories} kkal</span>
                        <button type="button" className="btn btn-danger px-2 py-1" onClick={() => handleDeleteWorkout(w.id)} aria-label="Hapus workout">
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        </>
      )}
    </>
  );
}
