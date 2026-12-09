import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { HeartPulse } from "lucide-react";
import { fetchHealthSummary, upsertHealthCheckin } from "../lib/api";

export default function HealthQuickCard() {
  const [todayData, setTodayData] = useState(null);
  const [form, setForm] = useState({
    sleep_hours: "7",
    steps: "5000",
    workout_minutes: "0",
    mood_score: "4",
  });
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState("");

  const load = useCallback(async () => {
    try {
      const res = await fetchHealthSummary();
      if (res.today) {
        setTodayData(res.today);
        setForm({
          sleep_hours: String(res.today.sleep_hours ?? 0),
          steps: String(res.today.steps ?? 0),
          workout_minutes: String(res.today.workout_minutes ?? 0),
          mood_score: String(res.today.mood_score ?? 3),
        });
      }
    } catch {
      /* abaikan error jaringan sementara */
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setSavedMsg("");
    try {
      const updated = await upsertHealthCheckin({
        sleep_hours: Number(form.sleep_hours) || 0,
        steps: Number(form.steps) || 0,
        workout_minutes: Number(form.workout_minutes) || 0,
        mood_score: Number(form.mood_score) || 3,
        energy_score: todayData?.energy_score ?? 3,
        youtube_minutes: todayData?.youtube_minutes ?? 0,
        heart_rate_avg: todayData?.heart_rate_avg ?? null,
      });
      setTodayData(updated);
      setSavedMsg("Tersimpan!");
      setTimeout(() => setSavedMsg(""), 2000);
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="card space-y-3 md:col-span-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-2xl bg-rose-500/15 text-rose-600 dark:text-rose-300">
            <HeartPulse size={18} />
          </span>
          <div>
            <h2 className="text-lg font-semibold leading-tight">Health Check-in Hari Ini</h2>
            <p className="text-xs text-muted">
              {todayData
                ? `Tidur ${todayData.sleep_hours} jam · ${todayData.steps.toLocaleString("id-ID")} langkah · Workout ${todayData.workout_minutes} mnt · Mood ${todayData.mood_score}/5`
                : "Belum diisi hari ini — catat cepat kondisi fisik & moodmu."}
            </p>
          </div>
        </div>
        <Link to="/health" className="text-xs font-medium text-muted underline underline-offset-4 hover:text-ink">
          Detail &amp; histori 7 hari
        </Link>
      </div>

      <form onSubmit={handleSubmit} className="grid gap-2.5 sm:grid-cols-5">
        <div>
          <label htmlFor="hq-sleep" className="label">Tidur (jam)</label>
          <input
            id="hq-sleep"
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
          <label htmlFor="hq-steps" className="label">Langkah</label>
          <input
            id="hq-steps"
            type="number"
            min="0"
            className="input"
            value={form.steps}
            onChange={(e) => setForm({ ...form, steps: e.target.value })}
          />
        </div>
        <div>
          <label htmlFor="hq-wrk" className="label">Workout (mnt)</label>
          <input
            id="hq-wrk"
            type="number"
            min="0"
            className="input"
            value={form.workout_minutes}
            onChange={(e) => setForm({ ...form, workout_minutes: e.target.value })}
          />
        </div>
        <div>
          <label htmlFor="hq-mood" className="label">Mood (1–5)</label>
          <select
            id="hq-mood"
            className="input"
            value={form.mood_score}
            onChange={(e) => setForm({ ...form, mood_score: e.target.value })}
          >
            {[1, 2, 3, 4, 5].map((n) => (
              <option key={n} value={n}>{n}</option>
            ))}
          </select>
        </div>
        <div className="flex items-end">
          <button type="submit" className="btn btn-primary w-full" disabled={saving}>
            {saving ? "..." : savedMsg || "Simpan"}
          </button>
        </div>
      </form>
    </section>
  );
}
