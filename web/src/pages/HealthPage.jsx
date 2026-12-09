import { useCallback, useEffect, useState } from "react";
import { Activity, Footprints, HeartPulse, Moon, Smile, Tv } from "lucide-react";
import { Empty, PageHeader } from "../components/ui";
import { fetchHealthSummary, upsertHealthCheckin } from "../lib/api";

const INITIAL_FORM = {
  sleep_hours: "7",
  steps: "5000",
  workout_minutes: "0",
  mood_score: "4",
  energy_score: "4",
  youtube_minutes: "0",
  heart_rate_avg: "",
};

export default function HealthPage() {
  const [summary, setSummary] = useState({ today: null, history: [] });
  const [form, setForm] = useState(INITIAL_FORM);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await fetchHealthSummary();
      setSummary(data);
      if (data.today) {
        setForm({
          sleep_hours: String(data.today.sleep_hours ?? 0),
          steps: String(data.today.steps ?? 0),
          workout_minutes: String(data.today.workout_minutes ?? 0),
          mood_score: String(data.today.mood_score ?? 3),
          energy_score: String(data.today.energy_score ?? 3),
          youtube_minutes: String(data.today.youtube_minutes ?? 0),
          heart_rate_avg: data.today.heart_rate_avg ? String(data.today.heart_rate_avg) : "",
        });
      }
    } catch (err) {
      setError(err.message || "Gagal memuat data health.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    setMsg("");
    setError("");
    try {
      await upsertHealthCheckin({
        sleep_hours: Number(form.sleep_hours) || 0,
        steps: Number(form.steps) || 0,
        workout_minutes: Number(form.workout_minutes) || 0,
        mood_score: Number(form.mood_score) || 3,
        energy_score: Number(form.energy_score) || 3,
        youtube_minutes: Number(form.youtube_minutes) || 0,
        heart_rate_avg: form.heart_rate_avg ? Number(form.heart_rate_avg) : null,
      });
      setMsg("Data health hari ini berhasil disimpan.");
      await load();
    } catch (err) {
      setError(err.message || "Gagal menyimpan check-in health.");
    } finally {
      setSaving(false);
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

  return (
    <>
      <PageHeader
        title="Health & Daily Check-in"
        subtitle="Pantau tidur, langkah, detak jantung (Smart Band), mood, dan durasi layar 7 hari terakhir."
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

      <div className="mb-5 grid gap-3 sm:grid-cols-4">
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
      </div>

      <div className="grid gap-5 lg:grid-cols-3">
        <form onSubmit={handleSave} className="card space-y-3">
          <h2 className="flex items-center gap-2 text-lg font-semibold">
            <Activity size={18} className="text-pink-500" /> Input Check-in Hari Ini
          </h2>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="h-sleep" className="label">Tidur (jam)</label>
              <input
                id="h-sleep"
                type="number"
                step="0.5"
                min="0"
                max="24"
                className="input"
                value={form.sleep_hours}
                onChange={(e) => setForm({ ...form, sleep_hours: e.target.value })}
              />
            </div>
            <div>
              <label htmlFor="h-steps" className="label">Langkah</label>
              <input
                id="h-steps"
                type="number"
                min="0"
                className="input"
                value={form.steps}
                onChange={(e) => setForm({ ...form, steps: e.target.value })}
              />
            </div>
            <div>
              <label htmlFor="h-wrk" className="label">Workout (menit)</label>
              <input
                id="h-wrk"
                type="number"
                min="0"
                className="input"
                value={form.workout_minutes}
                onChange={(e) => setForm({ ...form, workout_minutes: e.target.value })}
              />
            </div>
            <div>
              <label htmlFor="h-hr" className="label">Heart Rate (bpm)</label>
              <input
                id="h-hr"
                type="number"
                min="0"
                className="input"
                placeholder="Opsional"
                value={form.heart_rate_avg}
                onChange={(e) => setForm({ ...form, heart_rate_avg: e.target.value })}
              />
            </div>
            <div>
              <label htmlFor="h-mood" className="label">Mood (1–5)</label>
              <select
                id="h-mood"
                className="input"
                value={form.mood_score}
                onChange={(e) => setForm({ ...form, mood_score: e.target.value })}
              >
                {[1, 2, 3, 4, 5].map((n) => (
                  <option key={n} value={n}>{n}</option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="h-energy" className="label">Energi (1–5)</label>
              <select
                id="h-energy"
                className="input"
                value={form.energy_score}
                onChange={(e) => setForm({ ...form, energy_score: e.target.value })}
              >
                {[1, 2, 3, 4, 5].map((n) => (
                  <option key={n} value={n}>{n}</option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="h-yt" className="label">Durasi YouTube / Hiburan (menit)</label>
            <input
              id="h-yt"
              type="number"
              min="0"
              className="input"
              value={form.youtube_minutes}
              onChange={(e) => setForm({ ...form, youtube_minutes: e.target.value })}
            />
          </div>

          <button type="submit" className="btn btn-primary w-full" disabled={saving}>
            {saving ? "Menyimpan..." : "Simpan Check-in Hari Ini"}
          </button>
        </form>

        <section className="card lg:col-span-2">
          <h2 className="mb-3 text-lg font-semibold">Histori 7 Hari Terakhir</h2>

          {loading ? (
            <p className="py-6 text-sm text-muted">Memuat histori health...</p>
          ) : history.length === 0 ? (
            <Empty>Belum ada data health dalam 7 hari terakhir.</Empty>
          ) : (
            <div className="space-y-2.5">
              {history.map((item) => (
                <article
                  key={item.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-paper/70 px-4 py-3 text-sm"
                >
                  <div>
                    <p className="font-display font-semibold">{item.checkin_date}</p>
                    <p className="text-xs text-muted">
                      Mood {item.mood_score}/5 · Energi {item.energy_score}/5
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2 text-xs">
                    <span className="chip">{item.sleep_hours} jam tidur</span>
                    <span className="chip">{item.steps.toLocaleString("id-ID")} langkah</span>
                    <span className="chip">{item.workout_minutes} mnt workout</span>
                    {item.heart_rate_avg && <span className="chip">{item.heart_rate_avg} bpm</span>}
                    <span className="inline-flex items-center gap-1 rounded-full bg-paper px-2.5 py-0.5 text-xs text-muted">
                      <Tv size={11} /> {item.youtube_minutes} mnt
                    </span>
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
