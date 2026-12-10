import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Activity, ChevronLeft, ChevronRight, Droplets, Dumbbell, Flame, Footprints,
  HeartPulse, Moon, Plus, Route, Smartphone, SlidersHorizontal, Thermometer, Trash2, Tv, Weight,
} from "lucide-react";
import {
  HeartRateAreaChart,
  SLEEP_STAGE_META,
  SleepHypnogram,
  SleepStageDonut,
  formatMinutesAsHourMin,
} from "../components/HealthCharts";
import { Empty, PageHeader } from "../components/ui";
import {
  createWorkout, deleteWorkout, fetchHealthSummary, fetchWorkouts, upsertHealthCheckin,
} from "../lib/api";
import { useAuth } from "../lib/AuthContext";
import { DAYS_SHORT, MONTHS, cn, dateKey, formatDurationMinutes } from "../lib/utils";

const INITIAL_WORKOUT = {
  workout_type: "",
  duration_minutes: "30",
  calories: "150",
  workout_date: "",
  note: "",
};

function addDaysKey(baseDateStr, deltaDays) {
  const [y, m, d] = baseDateStr.split("-").map(Number);
  const dt = new Date(y, m - 1, d + deltaDays);
  return dateKey(dt);
}

function formatReadableDate(dateStr, todayStr) {
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(y, m - 1, d);
  const short = `${DAYS_SHORT[dt.getDay()]}, ${d} ${MONTHS[m - 1]?.slice(0, 3)}`;
  if (dateStr === todayStr) return `Hari Ini · ${short}`;
  if (dateStr === addDaysKey(todayStr, -1)) return `Kemarin · ${short}`;
  return short;
}

function computeSleepScore(row) {
  if (!row) return null;
  const deep = Number(row.sleep_deep_min) || 0;
  const light = Number(row.sleep_light_min) || 0;
  const rem = Number(row.sleep_rem_min) || 0;
  const awake = Number(row.sleep_awake_min) || 0;
  const stageTotal = deep + light + rem + awake;
  const totalMin = Math.round((Number(row.sleep_hours) || 0) * 60) || stageTotal;
  if (totalMin <= 0) return null;

  // Skor durasi (maks 55 poin, optimal 7-9 jam)
  let durationScore = 55;
  if (totalMin < 420) {
    durationScore = (totalMin / 420) * 55;
  } else if (totalMin > 540) {
    durationScore = Math.max(40, 55 - (totalMin - 540) * 0.08);
  }

  // Skor komposisi stage (maks 45 poin)
  let stageScore = 0;
  if (stageTotal > 0) {
    const deepPct = (deep / stageTotal) * 100;
    const remPct = (rem / stageTotal) * 100;
    const awakePct = (awake / stageTotal) * 100;

    const deepPts =
      deepPct >= 20 && deepPct <= 40
        ? 18
        : deepPct < 20
          ? Math.max(0, (deepPct / 20) * 18)
          : Math.max(10, 18 - (deepPct - 40) * 0.4);

    const remPts =
      remPct >= 15 && remPct <= 30
        ? 15
        : remPct < 15
          ? Math.max(0, (remPct / 15) * 15)
          : Math.max(8, 15 - (remPct - 30) * 0.35);

    const awakePts =
      awakePct <= 5 ? 12 : Math.max(0, 12 - ((awakePct - 5) / 20) * 12);

    stageScore = deepPts + remPts + awakePts;
  } else {
    stageScore = Math.min(36, (totalMin / 450) * 36);
  }

  return Math.max(1, Math.min(100, Math.round(durationScore + stageScore)));
}

function buildSleepInsights(totalHours, deepPct, lightPct, remPct, hasStages) {
  const insights = [];

  if (totalHours > 0) {
    if (totalHours >= 6 && totalHours <= 10) {
      insights.push({ label: "Durasi Tidur", value: `${totalHours.toFixed(1)} jam`, ref: "Referensi 6–10 jam", ok: true });
    } else if (totalHours < 6) {
      insights.push({ label: "Durasi Tidur", value: `${totalHours.toFixed(1)} jam`, ref: "Di bawah 6–10 jam", ok: false });
    } else {
      insights.push({ label: "Durasi Tidur", value: `${totalHours.toFixed(1)} jam`, ref: "Di atas 6–10 jam", ok: false });
    }
  }

  if (hasStages) {
    insights.push({
      label: "Deep Sleep",
      value: `${deepPct}%`,
      ref: deepPct >= 20 && deepPct <= 40 ? "Normal (20–40%)" : "Ref. 20–40%",
      ok: deepPct >= 20 && deepPct <= 40,
    });
    insights.push({
      label: "Light Sleep",
      value: `${lightPct}%`,
      ref: lightPct < 55 ? "Normal (<55%)" : "Ref. <55%",
      ok: lightPct < 55,
    });
    insights.push({
      label: "REM Sleep",
      value: `${remPct}%`,
      ref: remPct >= 15 && remPct <= 30 ? "Normal (15–30%)" : "Ref. 15–30%",
      ok: remPct >= 15 && remPct <= 30,
    });
  }

  return insights;
}

export default function HealthPage() {
  const { refreshUser } = useAuth();
  const todayStr = useMemo(() => dateKey(new Date()), []);
  const minDateStr = useMemo(() => addDaysKey(todayStr, -6), [todayStr]);

  const [tab, setTab] = useState("health");
  const [selectedDate, setSelectedDate] = useState(todayStr);

  const [summary, setSummary] = useState({ today: null, selected_date: todayStr, history: [] });
  const [workouts, setWorkouts] = useState([]);
  const [showManual, setShowManual] = useState(false);
  const [manualForm, setManualForm] = useState({
    steps: "",
    distance_km: "",
    calories_kcal: "",
    sleep_hours: "",
    spo2_avg: "",
    weight_kg: "",
    body_temp_c: "",
  });
  const [wForm, setWForm] = useState(INITIAL_WORKOUT);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [hData, wData] = await Promise.all([
        fetchHealthSummary(selectedDate),
        fetchWorkouts(),
      ]);
      setSummary(hData);
      setWorkouts(Array.isArray(wData) ? wData : []);

      const row = hData?.today;
      setManualForm({
        steps: row?.steps != null ? String(row.steps) : "",
        distance_km: row?.distance_km != null ? String(row.distance_km) : "",
        calories_kcal: row?.calories_kcal != null ? String(row.calories_kcal) : "",
        sleep_hours: row?.sleep_hours ? String(row.sleep_hours) : "",
        spo2_avg: row?.spo2_avg != null ? String(row.spo2_avg) : "",
        weight_kg: row?.weight_kg != null ? String(row.weight_kg) : "",
        body_temp_c: row?.body_temp_c != null ? String(row.body_temp_c) : "",
      });
    } catch (err) {
      setError(err.message || "Gagal memuat data kesehatan & workout.");
    } finally {
      setLoading(false);
    }
  }, [selectedDate]);

  useEffect(() => {
    load();
  }, [load]);

  const handleSaveManual = async (e) => {
    e.preventDefault();
    setSaving(true);
    setMsg("");
    setError("");
    try {
      const payload = { checkin_date: selectedDate };
      if (manualForm.steps !== "") payload.steps = Number(manualForm.steps);
      if (manualForm.distance_km !== "") payload.distance_km = Number(manualForm.distance_km);
      if (manualForm.calories_kcal !== "") payload.calories_kcal = Number(manualForm.calories_kcal);
      if (manualForm.sleep_hours !== "") payload.sleep_hours = Number(manualForm.sleep_hours);
      if (manualForm.spo2_avg !== "") payload.spo2_avg = Number(manualForm.spo2_avg);
      if (manualForm.weight_kg !== "") payload.weight_kg = Number(manualForm.weight_kg);
      if (manualForm.body_temp_c !== "") payload.body_temp_c = Number(manualForm.body_temp_c);

      await upsertHealthCheckin(payload);
      setMsg(`Metrik ${selectedDate} berhasil diperbarui.`);
      setShowManual(false);
      await load();
    } catch (err) {
      setError(err.message || "Gagal menyimpan metrik kesehatan.");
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

  const detail = summary.today;
  const history = summary.history || [];

  // Kalkulasi Tidur
  const deepMin = Number(detail?.sleep_deep_min) || 0;
  const lightMin = Number(detail?.sleep_light_min) || 0;
  const remMin = Number(detail?.sleep_rem_min) || 0;
  const awakeMin = Number(detail?.sleep_awake_min) || 0;
  const stageSumMin = deepMin + lightMin + remMin + awakeMin;
  const sleepTotalMin = Math.round((Number(detail?.sleep_hours) || 0) * 60) || stageSumMin;
  const sleepTotalHours = sleepTotalMin > 0 ? sleepTotalMin / 60 : Number(detail?.sleep_hours) || 0;
  const sleepScore = computeSleepScore(detail);
  const hasStages = stageSumMin > 0;
  const deepPct = hasStages ? Math.round((deepMin / stageSumMin) * 100) : 0;
  const lightPct = hasStages ? Math.round((lightMin / stageSumMin) * 100) : 0;
  const remPct = hasStages ? Math.round((remMin / stageSumMin) * 100) : 0;
  const awakePct = hasStages ? Math.max(0, 100 - deepPct - lightPct - remPct) : 0;
  const sleepInsights = buildSleepInsights(sleepTotalHours, deepPct, lightPct, remPct, hasStages);

  // Kalkulasi Detak Jantung
  const hrSamples = Array.isArray(detail?.hr_samples) ? detail.hr_samples : [];
  const sampleBpms = hrSamples.map((s) => Number(s?.bpm)).filter((v) => Number.isFinite(v) && v > 0);
  const hrMin = detail?.hr_min ?? (sampleBpms.length ? Math.min(...sampleBpms) : null);
  const hrMax = detail?.hr_max ?? (sampleBpms.length ? Math.max(...sampleBpms) : null);
  const hrLast = detail?.hr_last ?? detail?.heart_rate_avg ?? null;
  const hrLastTime = detail?.hr_last_time || (hrSamples.length ? hrSamples[hrSamples.length - 1]?.t : null);
  const hrResting = detail?.hr_resting ?? null;

  // Grafik YouTube 7 hari terakhir
  const selectedYoutube = Number(detail?.youtube_minutes) || 0;
  const chartHistory = [...history].slice(0, 7).reverse();
  const maxChartYt = Math.max(60, ...chartHistory.map((r) => Number(r.youtube_minutes) || 0));

  const hasBodyMetrics = detail?.weight_kg != null || detail?.body_temp_c != null;

  const totalWorkoutMins = workouts.reduce((s, w) => s + w.duration_minutes, 0);
  const totalCalories = workouts.reduce((s, w) => s + w.calories, 0);

  return (
    <>
      <PageHeader
        title="Health & Workout"
        subtitle="Pantau tidur, detak jantung 24 jam, aktivitas, SpO2 dari Health Connect & riwayat latihan (+20 XP)."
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
        <div className="space-y-5">
          {/* Bar Pemilih Tanggal (7 Hari Terakhir) */}
          <div className="card flex flex-wrap items-center justify-between gap-3 !p-3.5">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setSelectedDate((prev) => (prev > minDateStr ? addDaysKey(prev, -1) : prev))}
                disabled={selectedDate <= minDateStr}
                className="btn btn-ghost !h-9 !w-9 !p-0"
                aria-label="Hari sebelumnya"
              >
                <ChevronLeft size={17} />
              </button>
              <div className="min-w-[175px] text-center">
                <p className="font-display text-sm font-bold text-ink">
                  {formatReadableDate(selectedDate, todayStr)}
                </p>
                <p className="text-[11px] text-muted">{selectedDate}</p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedDate((prev) => (prev < todayStr ? addDaysKey(prev, 1) : prev))}
                disabled={selectedDate >= todayStr}
                className="btn btn-ghost !h-9 !w-9 !p-0"
                aria-label="Hari berikutnya"
              >
                <ChevronRight size={17} />
              </button>
              {selectedDate !== todayStr && (
                <button
                  type="button"
                  onClick={() => setSelectedDate(todayStr)}
                  className="rounded-full bg-brand/15 px-3 py-1 text-xs font-semibold text-brand hover:bg-brand/25 dark:text-coral"
                >
                  Hari Ini
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => setShowManual((v) => !v)}
              className="btn btn-ghost px-3 py-1.5 text-xs"
            >
              <SlidersHorizontal size={14} />
              {showManual ? "Tutup Input Manual" : "Koreksi / Input Manual"}
            </button>
          </div>

          {showManual && (
            <form onSubmit={handleSaveManual} className="card space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="flex items-center gap-2 text-base font-semibold">
                  <Activity size={17} className="text-brand" /> Perbarui Data Sensor ({selectedDate})
                </h2>
                <span className="text-xs text-muted">Field kosong tidak menimpa data lama</span>
              </div>
              <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-7">
                <div>
                  <label htmlFor="m-sleep" className="label">Tidur (jam)</label>
                  <input id="m-sleep" type="number" step="0.1" min="0" max="24" className="input" value={manualForm.sleep_hours} onChange={(e) => setManualForm({ ...manualForm, sleep_hours: e.target.value })} />
                </div>
                <div>
                  <label htmlFor="m-steps" className="label">Langkah</label>
                  <input id="m-steps" type="number" min="0" className="input" value={manualForm.steps} onChange={(e) => setManualForm({ ...manualForm, steps: e.target.value })} />
                </div>
                <div>
                  <label htmlFor="m-dist" className="label">Jarak (km)</label>
                  <input id="m-dist" type="number" step="0.01" min="0" className="input" value={manualForm.distance_km} onChange={(e) => setManualForm({ ...manualForm, distance_km: e.target.value })} />
                </div>
                <div>
                  <label htmlFor="m-cal" className="label">Kalori (kcal)</label>
                  <input id="m-cal" type="number" min="0" className="input" value={manualForm.calories_kcal} onChange={(e) => setManualForm({ ...manualForm, calories_kcal: e.target.value })} />
                </div>
                <div>
                  <label htmlFor="m-spo2" className="label">SpO2 (%)</label>
                  <input id="m-spo2" type="number" step="0.1" min="50" max="100" className="input" value={manualForm.spo2_avg} onChange={(e) => setManualForm({ ...manualForm, spo2_avg: e.target.value })} />
                </div>
                <div>
                  <label htmlFor="m-weight" className="label">Berat (kg)</label>
                  <input id="m-weight" type="number" step="0.1" min="1" max="300" className="input" value={manualForm.weight_kg} onChange={(e) => setManualForm({ ...manualForm, weight_kg: e.target.value })} />
                </div>
                <div>
                  <label htmlFor="m-temp" className="label">Suhu (°C)</label>
                  <input id="m-temp" type="number" step="0.1" min="30" max="45" className="input" value={manualForm.body_temp_c} onChange={(e) => setManualForm({ ...manualForm, body_temp_c: e.target.value })} />
                </div>
              </div>
              <div className="flex justify-end">
                <button type="submit" className="btn btn-primary" disabled={saving}>
                  {saving ? "Menyimpan..." : "Simpan Perubahan"}
                </button>
              </div>
            </form>
          )}

          {/* Kartu Aktivitas, SpO2, & YouTube */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            <div className="card !p-4">
              <p className="flex items-center gap-1.5 text-xs text-muted">
                <Footprints size={14} className="text-leaf" /> Langkah
              </p>
              <p className="mt-1 font-display text-2xl font-bold">
                {(Number(detail?.steps) || 0).toLocaleString("id-ID")}
              </p>
              <p className="mt-0.5 text-[11px] text-muted">Target 8.000–10.000 langkah</p>
            </div>

            <div className="card !p-4">
              <p className="flex items-center gap-1.5 text-xs text-muted">
                <Route size={14} className="text-sky" /> Jarak Tempuh
              </p>
              <p className="mt-1 font-display text-2xl font-bold">
                {detail?.distance_km != null ? `${Number(detail.distance_km).toFixed(2)} km` : "—"}
              </p>
              <p className="mt-0.5 text-[11px] text-muted">
                Workout: {detail?.workout_minutes || 0} mnt
              </p>
            </div>

            <div className="card !p-4">
              <p className="flex items-center gap-1.5 text-xs text-muted">
                <Flame size={14} className="text-coral" /> Kalori Terbakar
              </p>
              <p className="mt-1 font-display text-2xl font-bold">
                {detail?.calories_kcal != null
                  ? `${Number(detail.calories_kcal).toLocaleString("id-ID")} kcal`
                  : "—"}
              </p>
              <p className="mt-0.5 text-[11px] text-muted">Aktif harian</p>
            </div>

            <div className="card !p-4">
              <p className="flex items-center gap-1.5 text-xs text-muted">
                <Droplets size={14} className="text-sky" /> Oksigen Darah (SpO2)
              </p>
              <p className="mt-1 font-display text-2xl font-bold">
                {detail?.spo2_avg != null ? `${Number(detail.spo2_avg).toFixed(1)}%` : "—"}
              </p>
              <p className="mt-0.5 text-[11px] text-muted">
                {detail?.spo2_min != null
                  ? `Minimum ${Number(detail.spo2_min).toFixed(0)}% · Normal 95–100%`
                  : "Normal 95–100%"}
              </p>
            </div>

            <div className="card !p-4 sm:col-span-2 lg:col-span-1">
              <p className="flex items-center gap-1.5 text-xs text-muted">
                <Tv size={14} className="text-brand" /> Durasi YouTube
              </p>
              <p className="mt-1 font-display text-2xl font-bold">
                {selectedYoutube > 0 ? formatDurationMinutes(selectedYoutube) : "0 mnt"}
              </p>
              <p className="mt-0.5 text-[11px] text-muted">Tersinkron dari Jibun Mobile</p>
            </div>
          </div>

          {/* Smart Hide: Metrik Tambahan (Berat Badan & Suhu Tubuh hanya tampil jika tersedia) */}
          {hasBodyMetrics && (
            <div className="grid gap-4 sm:grid-cols-2">
              {detail?.weight_kg != null && (
                <div className="card flex items-center justify-between !p-4">
                  <div className="flex items-center gap-3">
                    <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-amber-400/15 text-amber-600 dark:text-amber-300">
                      <Weight size={18} />
                    </span>
                    <div>
                      <p className="text-xs text-muted">Berat Badan</p>
                      <p className="font-display text-xl font-bold">{Number(detail.weight_kg).toFixed(1)} kg</p>
                    </div>
                  </div>
                  <span className="chip">Smart Hide Aktif</span>
                </div>
              )}
              {detail?.body_temp_c != null && (
                <div className="card flex items-center justify-between !p-4">
                  <div className="flex items-center gap-3">
                    <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-brand/15 text-brand dark:text-coral">
                      <Thermometer size={18} />
                    </span>
                    <div>
                      <p className="text-xs text-muted">Suhu Tubuh</p>
                      <p className="font-display text-xl font-bold">{Number(detail.body_temp_c).toFixed(1)} °C</p>
                    </div>
                  </div>
                  <span className="chip">Normal 36.1–37.2°C</span>
                </div>
              )}
            </div>
          )}

          {/* Kartu Tidur (Sleep — Referensi Huawei Health) */}
          <section className="card space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="flex items-center gap-3">
                <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-violet-500/15 text-violet-500">
                  <Moon size={22} />
                </span>
                <div>
                  <h2 className="text-lg font-semibold leading-tight">Tidur (Sleep)</h2>
                  <p className="text-xs text-muted">
                    Hypnogram, tahap tidur &amp; evaluasi proporsi ala Huawei Health
                  </p>
                </div>
              </div>

              {sleepScore !== null && (
                <div className="flex items-center gap-2.5 rounded-2xl border border-violet-400/30 bg-violet-500/10 px-4 py-2">
                  <div>
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-muted">
                      Jibun Sleep Score
                    </p>
                    <p className="font-display text-xl font-bold text-violet-600 dark:text-violet-300">
                      {sleepScore} <span className="text-xs font-normal text-muted">/ 100</span>
                    </p>
                  </div>
                  <span className="rounded-full bg-violet-500/20 px-2.5 py-0.5 text-[11px] font-semibold text-violet-700 dark:text-violet-200">
                    {sleepScore >= 80 ? "Sangat Baik" : sleepScore >= 60 ? "Cukup" : "Perlu Perbaikan"}
                  </span>
                </div>
              )}
            </div>

            {loading ? (
              <p className="py-6 text-sm text-muted">Memuat data tidur...</p>
            ) : sleepTotalMin <= 0 && !detail?.sleep_stages?.length ? (
              <div className="flex items-center gap-3 rounded-2xl border border-dashed border-line bg-paper/60 px-4 py-5 text-sm text-muted">
                <Smartphone size={18} className="shrink-0 text-brand" />
                <span>Belum ada data tidur pada {selectedDate}. Menunggu sinkronisasi dari Jibun Mobile.</span>
              </div>
            ) : (
              <>
                <div className="grid gap-3 rounded-2xl border border-line/70 bg-paper/60 p-4 sm:grid-cols-3">
                  <div>
                    <p className="text-xs text-muted">Total Durasi Tidur</p>
                    <p className="mt-0.5 font-display text-2xl font-bold text-ink">
                      {formatMinutesAsHourMin(sleepTotalMin)}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-muted">Bed time</p>
                    <p className="mt-0.5 font-display text-xl font-semibold text-ink">
                      {detail?.sleep_bedtime || "—"}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-muted">Woke up</p>
                    <p className="mt-0.5 font-display text-xl font-semibold text-ink">
                      {detail?.sleep_waketime || "—"}
                    </p>
                  </div>
                </div>

                {/* Hypnogram Timeline */}
                <SleepHypnogram
                  stages={detail?.sleep_stages}
                  bedtime={detail?.sleep_bedtime}
                  waketime={detail?.sleep_waketime}
                />

                {/* Donut Ring Chart + Rincian Stage + Insight Referensi */}
                <div className="grid items-center gap-6 lg:grid-cols-12">
                  <div className="flex flex-col items-center justify-center gap-4 sm:flex-row lg:col-span-6">
                    <SleepStageDonut
                      deepMin={deepMin}
                      lightMin={lightMin}
                      remMin={remMin}
                      awakeMin={awakeMin}
                      totalMin={sleepTotalMin}
                    />
                    <div className="grid w-full grid-cols-2 gap-2.5">
                      {[
                        { key: "deep", min: deepMin, pct: deepPct },
                        { key: "light", min: lightMin, pct: lightPct },
                        { key: "rem", min: remMin, pct: remPct },
                        { key: "awake", min: awakeMin, pct: awakePct },
                      ].map((item) => {
                        const meta = SLEEP_STAGE_META[item.key];
                        return (
                          <div key={item.key} className="rounded-2xl border border-line/70 bg-paper/60 p-3">
                            <p className="flex items-center gap-1.5 text-xs font-medium text-muted">
                              <span
                                className="h-2.5 w-2.5 rounded-full"
                                style={{ backgroundColor: meta.color }}
                              />
                              {meta.label}
                            </p>
                            <p className="mt-1 font-display text-base font-bold text-ink">
                              {hasStages ? formatMinutesAsHourMin(item.min) : "—"}
                            </p>
                            <p className="text-[11px] text-muted">{hasStages ? `${item.pct}%` : "Belum ada data"}</p>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Baris Insight Referensi */}
                  <div className="space-y-2.5 lg:col-span-6">
                    <p className="text-xs font-semibold uppercase tracking-wider text-muted">
                      Insight Referensi Kualitas Tidur
                    </p>
                    <div className="grid gap-2 sm:grid-cols-2">
                      {sleepInsights.map((ins) => (
                        <div
                          key={ins.label}
                          className="flex items-center justify-between gap-2 rounded-2xl border border-line/70 bg-paper/60 px-3.5 py-2.5 text-xs"
                        >
                          <div>
                            <p className="font-semibold text-ink">{ins.label}</p>
                            <p className="text-[11px] text-muted">{ins.ref}</p>
                          </div>
                          <span
                            className={cn(
                              "rounded-full px-2.5 py-0.5 font-semibold",
                              ins.ok
                                ? "bg-leaf/15 text-leaf"
                                : "bg-amber-400/20 text-amber-700 dark:text-amber-300",
                            )}
                          >
                            {ins.value}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </>
            )}
          </section>

          {/* Kartu Detak Jantung (Heart Rate 24 Jam — Referensi Huawei Health) */}
          <section className="card space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-brand/15 text-brand dark:text-coral">
                  <HeartPulse size={22} />
                </span>
                <div>
                  <h2 className="text-lg font-semibold leading-tight">Detak Jantung (Heart Rate)</h2>
                  <p className="text-xs text-muted">Rentang harian, titik terbaru &amp; kurva 24 jam</p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full border border-line bg-paper px-3 py-1 text-xs font-semibold text-ink">
                  {hrMin != null && hrMax != null
                    ? `${hrMin}–${hrMax} bpm`
                    : detail?.heart_rate_avg
                      ? `Rata-rata ${detail.heart_rate_avg} bpm`
                      : "Rentang — bpm"}
                </span>
                <span className="rounded-full border border-coral/35 bg-brand/10 px-3 py-1 text-xs font-semibold text-brand dark:text-coral">
                  Resting heart rate {hrResting != null ? `${hrResting} bpm` : "— bpm"}
                </span>
              </div>
            </div>

            <div className="grid gap-3 rounded-2xl border border-line/70 bg-paper/60 p-4 sm:grid-cols-3">
              <div>
                <p className="text-xs text-muted">Rentang Harian</p>
                <p className="mt-0.5 font-display text-2xl font-bold text-ink">
                  {hrMin != null && hrMax != null ? `${hrMin}–${hrMax} bpm` : "—"}
                </p>
              </div>
              <div>
                <p className="text-xs text-muted">
                  Detak Terbaru {hrLastTime ? `(${hrLastTime})` : ""}
                </p>
                <p className="mt-0.5 font-display text-2xl font-bold text-brand dark:text-coral">
                  {hrLast != null ? `${hrLast} bpm` : "—"}
                </p>
              </div>
              <div>
                <p className="text-xs text-muted">Resting Heart Rate</p>
                <p className="mt-0.5 font-display text-2xl font-bold text-ink">
                  {hrResting != null ? `${hrResting} bpm` : "—"}
                </p>
              </div>
            </div>

            <HeartRateAreaChart samples={hrSamples} />
          </section>

          {/* Kartu Durasi YouTube 7 Hari & Ringkasan Histori Mingguan */}
          <section className="card space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-semibold">Tren YouTube &amp; Ringkasan 7 Hari Terakhir</h2>
              <span className="text-xs text-muted">Data sensor &amp; screen time dari Jibun Mobile</span>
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
                    const active = item.checkin_date === selectedDate;
                    return (
                      <button
                        type="button"
                        key={`yt-${item.id}`}
                        onClick={() => setSelectedDate(item.checkin_date)}
                        className={cn(
                          "flex flex-col items-center gap-1.5 rounded-xl p-1 transition-colors",
                          active ? "bg-brand/10" : "hover:bg-paper",
                        )}
                      >
                        <span className="text-[10px] font-medium text-muted">
                          {formatDurationMinutes(mins)}
                        </span>
                        <div className="flex h-20 w-full items-end rounded-lg bg-surface/80 p-1">
                          <div
                            className={cn(
                              "w-full rounded-md transition-all",
                              mins > 0
                                ? "bg-gradient-to-t from-brand via-coral to-gold"
                                : "bg-line/70",
                            )}
                            style={{ height: `${heightPct}%` }}
                          />
                        </div>
                        <span className={cn("text-[10px]", active ? "font-bold text-brand dark:text-coral" : "text-muted")}>
                          {item.checkin_date.slice(5)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {loading ? (
              <p className="py-4 text-sm text-muted">Memuat histori kesehatan...</p>
            ) : history.length === 0 ? (
              <Empty>Belum ada data kesehatan dalam 7 hari terakhir.</Empty>
            ) : (
              <div className="space-y-2.5">
                {history.map((item) => {
                  const sleepM = Math.round((Number(item.sleep_hours) || 0) * 60);
                  const hrVal = item.hr_last || item.heart_rate_avg || item.hr_resting;
                  return (
                    <button
                      type="button"
                      key={item.id}
                      onClick={() => setSelectedDate(item.checkin_date)}
                      className={cn(
                        "flex w-full flex-wrap items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-left text-sm transition-colors",
                        item.checkin_date === selectedDate
                          ? "border-brand/50 bg-brand/5"
                          : "border-line bg-paper/70 hover:border-coral/50",
                      )}
                    >
                      <div>
                        <p className="font-display font-semibold text-ink">{item.checkin_date}</p>
                        <p className="text-xs text-muted">
                          {item.calories_kcal ? `${item.calories_kcal.toLocaleString("id-ID")} kcal` : `${item.workout_minutes} mnt workout`}
                          {item.distance_km != null ? ` · ${Number(item.distance_km).toFixed(2)} km` : ""}
                        </p>
                      </div>
                      <div className="flex flex-wrap gap-2 text-xs">
                        <span className="chip">{sleepM > 0 ? `${formatMinutesAsHourMin(sleepM)} tidur` : "0 jam tidur"}</span>
                        <span className="chip">{item.steps.toLocaleString("id-ID")} langkah</span>
                        {hrVal && <span className="chip">{hrVal} bpm</span>}
                        {item.spo2_avg != null && <span className="chip">SpO2 {Number(item.spo2_avg).toFixed(0)}%</span>}
                        <span className="inline-flex items-center gap-1 rounded-full bg-paper px-2.5 py-0.5 text-xs text-muted">
                          <Tv size={11} /> {item.youtube_minutes > 0 ? formatDurationMinutes(item.youtube_minutes) : "0 mnt"}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </section>
        </div>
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
