import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Dumbbell, Footprints, HeartPulse, Moon, Smartphone, Tv } from "lucide-react";
import { fetchHealthSummary } from "../lib/api";
import { formatDurationMinutes } from "../lib/utils";

export default function HealthQuickCard() {
  const [today, setToday] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchHealthSummary()
      .then((res) => setToday(res?.today || null))
      .catch(() => setToday(null))
      .finally(() => setLoading(false));
  }, []);

  const youtubeMinutes = Number(today?.youtube_minutes) || 0;
  const hasData =
    today &&
    (today.sleep_hours > 0 ||
      today.steps > 0 ||
      today.workout_minutes > 0 ||
      Boolean(today.heart_rate_avg));

  return (
    <section className="card space-y-3 md:col-span-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-2xl bg-brand/15 text-brand dark:text-coral">
            <HeartPulse size={18} />
          </span>
          <div>
            <h2 className="text-lg font-semibold leading-tight">Ringkasan Kesehatan Hari Ini</h2>
            <p className="text-xs text-muted">Data otomatis dari check-in &amp; Jibun Mobile</p>
          </div>
        </div>
        <Link to="/health" className="text-xs font-medium text-muted underline underline-offset-4 hover:text-ink">
          Buka Health &amp; Workout
        </Link>
      </div>

      {loading ? (
        <p className="py-2 text-sm text-muted">Memuat ringkasan kesehatan...</p>
      ) : (
        <div className="space-y-2.5">
          {!hasData ? (
            <div className="flex items-center gap-3 rounded-2xl border border-dashed border-line bg-paper/60 px-4 py-4 text-sm text-muted">
              <Smartphone size={18} className="shrink-0 text-brand" />
              <span>Menunggu sinkronisasi dari Jibun Mobile</span>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="rounded-2xl bg-paper/75 p-3">
                <p className="flex items-center gap-1.5 text-xs text-muted">
                  <Moon size={13} className="text-sky" /> Tidur
                </p>
                <p className="mt-1 font-display text-xl font-bold">{today.sleep_hours} jam</p>
              </div>
              <div className="rounded-2xl bg-paper/75 p-3">
                <p className="flex items-center gap-1.5 text-xs text-muted">
                  <Footprints size={13} className="text-leaf" /> Langkah
                </p>
                <p className="mt-1 font-display text-xl font-bold">{today.steps.toLocaleString("id-ID")}</p>
              </div>
              <div className="rounded-2xl bg-paper/75 p-3">
                <p className="flex items-center gap-1.5 text-xs text-muted">
                  <Dumbbell size={13} className="text-amber-500" /> Workout
                </p>
                <p className="mt-1 font-display text-xl font-bold">{today.workout_minutes} mnt</p>
              </div>
              <div className="rounded-2xl bg-paper/75 p-3">
                <p className="flex items-center gap-1.5 text-xs text-muted">
                  <HeartPulse size={13} className="text-danger" /> Heart Rate
                </p>
                <p className="mt-1 font-display text-xl font-bold">
                  {today.heart_rate_avg ? `${today.heart_rate_avg} bpm` : "—"}
                </p>
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-paper/75 px-3.5 py-2.5 text-sm">
            <span className="flex items-center gap-2 text-xs font-medium text-muted">
              <Tv size={14} className="text-brand dark:text-coral" />
              Durasi YouTube Hari Ini
            </span>
            {youtubeMinutes > 0 ? (
              <span className="font-display text-sm font-bold text-ink">
                {formatDurationMinutes(youtubeMinutes)}
              </span>
            ) : (
              <span className="text-xs text-muted">
                0 mnt • Tersinkron dari Jibun Mobile
              </span>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
