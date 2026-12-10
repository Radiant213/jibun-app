import { useMemo, useState } from "react";

export const SLEEP_STAGE_META = {
  awake: { label: "Awake", color: "#FFB703", row: 0 },
  rem: { label: "REM sleep", color: "#F4845F", row: 1 },
  light: { label: "Light sleep", color: "#C084FC", row: 2 },
  deep: { label: "Deep sleep", color: "#8B5CF6", row: 3 },
};

const STAGE_ORDER = ["deep", "light", "rem", "awake"];

function parseClockMinutes(str) {
  if (!str || typeof str !== "string") return null;
  const parts = str.trim().split(":");
  if (parts.length < 2) return null;
  const h = Number(parts[0]);
  const m = Number(parts[1]);
  if (!Number.isFinite(h) || !Number.isFinite(m) || h < 0 || h > 23 || m < 0 || m > 59) {
    return null;
  }
  return h * 60 + m;
}

function formatClockFromMinutes(totalMin) {
  const norm = ((Math.round(totalMin) % 1440) + 1440) % 1440;
  const h = String(Math.floor(norm / 60)).padStart(2, "0");
  const m = String(norm % 60).padStart(2, "0");
  return `${h}:${m}`;
}

export function formatMinutesAsHourMin(totalMinutes) {
  const mins = Math.max(0, Math.round(Number(totalMinutes) || 0));
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (h <= 0) return `${m} mnt`;
  return `${h} j ${m} mnt`;
}

export function SleepHypnogram({ stages = [], bedtime = null, waketime = null }) {
  const [hoveredIdx, setHoveredIdx] = useState(null);

  const parsed = useMemo(() => {
    if (!Array.isArray(stages) || stages.length === 0) return null;

    const firstStart = parseClockMinutes(stages[0]?.start);
    const baseRaw = parseClockMinutes(bedtime) ?? firstStart;
    if (baseRaw === null) return null;

    const unwrap = (rawMin, refMin) => {
      if (rawMin === null) return null;
      return rawMin < refMin - 180 ? rawMin + 1440 : rawMin;
    };

    const items = [];
    for (const raw of stages) {
      const stageKey = String(raw?.stage || "").toLowerCase();
      const meta = SLEEP_STAGE_META[stageKey];
      const sRaw = parseClockMinutes(raw?.start);
      const eRaw = parseClockMinutes(raw?.end);
      if (!meta || sRaw === null || eRaw === null) continue;

      const sNorm = unwrap(sRaw, baseRaw);
      let eNorm = unwrap(eRaw, baseRaw);
      if (eNorm <= sNorm) eNorm += 1440;
      if (eNorm <= sNorm) continue;

      items.push({
        stage: stageKey,
        meta,
        startLabel: raw.start,
        endLabel: raw.end,
        startNorm: sNorm,
        endNorm: eNorm,
        durationMin: eNorm - sNorm,
      });
    }

    if (items.length === 0) return null;

    const bedNorm = parseClockMinutes(bedtime) ?? items[0].startNorm;
    let wakeNorm = unwrap(parseClockMinutes(waketime), bedNorm) ?? items[items.length - 1].endNorm;
    if (wakeNorm <= bedNorm) wakeNorm = items[items.length - 1].endNorm;

    const domainStart = Math.min(bedNorm, items[0].startNorm);
    const domainEnd = Math.max(wakeNorm, items[items.length - 1].endNorm);
    const span = Math.max(30, domainEnd - domainStart);

    return { items, domainStart, domainEnd, span };
  }, [stages, bedtime, waketime]);

  if (!parsed) {
    return (
      <div className="flex h-44 items-center justify-center rounded-2xl border border-dashed border-line bg-paper/50 px-4 text-center text-xs text-muted">
        Timeline tahap tidur (Hypnogram) akan tampil setelah data Sleep Stages tersinkron dari Health Connect.
      </div>
    );
  }

  const width = 640;
  const height = 186;
  const padLeft = 72;
  const padRight = 16;
  const padTop = 18;
  const padBottom = 32;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;
  const laneH = plotH / 4;
  const barH = 18;

  const scaleX = (val) => padLeft + ((val - parsed.domainStart) / parsed.span) * plotW;
  const laneCenterY = (row) => padTop + row * laneH + laneH / 2;

  const ticks = [0, 0.25, 0.5, 0.75, 1].map((t) => {
    const val = parsed.domainStart + parsed.span * t;
    return {
      x: scaleX(val),
      label: formatClockFromMinutes(val),
    };
  });

  const activeItem = hoveredIdx !== null ? parsed.items[hoveredIdx] : null;

  return (
    <div className="space-y-2">
      <div className="flex min-h-[20px] items-center justify-between text-xs">
        <span className="font-medium text-muted">Timeline Tahap Tidur (Hypnogram)</span>
        {activeItem ? (
          <span className="rounded-full bg-paper px-2.5 py-0.5 font-semibold text-ink">
            {activeItem.meta.label}: {activeItem.startLabel}–{activeItem.endLabel} ({activeItem.durationMin} mnt)
          </span>
        ) : (
          <span className="text-[11px] text-muted">Arahkan kursor ke balok untuk detail interval</span>
        )}
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full overflow-visible rounded-2xl border border-line/70 bg-paper/55"
        role="img"
        aria-label="Grafik hypnogram tahap tidur"
      >
        {[
          { key: "awake", row: 0, label: "Awake", color: "#FFB703" },
          { key: "rem", row: 1, label: "REM", color: "#F4845F" },
          { key: "light", row: 2, label: "Light", color: "#C084FC" },
          { key: "deep", row: 3, label: "Deep", color: "#8B5CF6" },
        ].map((lane) => {
          const y = laneCenterY(lane.row);
          return (
            <g key={lane.key}>
              <line
                x1={padLeft}
                x2={width - padRight}
                y1={y}
                y2={y}
                stroke="currentColor"
                strokeOpacity="0.1"
                strokeDasharray="3 4"
              />
              <text
                x={padLeft - 10}
                y={y + 4}
                textAnchor="end"
                fontSize="11"
                fontWeight="600"
                fill={lane.color}
              >
                {lane.label}
              </text>
            </g>
          );
        })}

        {/* Garis penghubung vertikal antar tahap tidur yang berdekatan */}
        {parsed.items.map((item, idx) => {
          if (idx === 0) return null;
          const prev = parsed.items[idx - 1];
          if (prev.meta.row === item.meta.row) return null;
          if (Math.abs(item.startNorm - prev.endNorm) > 3) return null;
          const x = scaleX(item.startNorm);
          const y1 = laneCenterY(prev.meta.row);
          const y2 = laneCenterY(item.meta.row);
          return (
            <line
              key={`conn-${idx}`}
              x1={x}
              x2={x}
              y1={y1}
              y2={y2}
              stroke="currentColor"
              strokeOpacity="0.28"
              strokeWidth="1.4"
            />
          );
        })}

        {/* Balok tiap tahap tidur */}
        {parsed.items.map((item, idx) => {
          const x1 = scaleX(item.startNorm);
          const x2 = scaleX(item.endNorm);
          const barW = Math.max(3, x2 - x1);
          const y = laneCenterY(item.meta.row) - barH / 2;
          const isHovered = hoveredIdx === idx;
          return (
            <rect
              key={`seg-${idx}`}
              x={x1}
              y={y}
              width={barW}
              height={barH}
              rx="5"
              fill={item.meta.color}
              fillOpacity={hoveredIdx === null || isHovered ? 0.95 : 0.45}
              className="cursor-pointer transition-opacity"
              onMouseEnter={() => setHoveredIdx(idx)}
              onMouseLeave={() => setHoveredIdx(null)}
            />
          );
        })}

        {/* Sumbu waktu bawah */}
        {ticks.map((tick, idx) => (
          <text
            key={`xt-${idx}`}
            x={tick.x}
            y={height - 8}
            textAnchor={idx === 0 ? "start" : idx === ticks.length - 1 ? "end" : "middle"}
            fontSize="10.5"
            fill="currentColor"
            fillOpacity="0.55"
          >
            {tick.label}
          </text>
        ))}
      </svg>
    </div>
  );
}

export function SleepStageDonut({ deepMin = 0, lightMin = 0, remMin = 0, awakeMin = 0, totalMin = 0 }) {
  const segments = STAGE_ORDER.map((key) => {
    const val =
      key === "deep"
        ? deepMin
        : key === "light"
          ? lightMin
          : key === "rem"
            ? remMin
            : awakeMin;
    return {
      key,
      label: SLEEP_STAGE_META[key].label,
      color: SLEEP_STAGE_META[key].color,
      minutes: Math.max(0, Math.round(Number(val) || 0)),
    };
  });

  const stageSum = segments.reduce((s, it) => s + it.minutes, 0);
  const displayTotal = totalMin > 0 ? totalMin : stageSum;

  const size = 148;
  const cx = size / 2;
  const cy = size / 2;
  const r = 52;
  const circumference = 2 * Math.PI * r;

  let offset = 0;

  return (
    <div className="relative flex h-[148px] w-[148px] shrink-0 items-center justify-center">
      <svg viewBox={`0 0 ${size} ${size}`} className="h-full w-full -rotate-90">
        <circle
          cx={cx}
          cy={cy}
          r={r}
          fill="none"
          stroke="currentColor"
          strokeOpacity="0.1"
          strokeWidth="16"
        />
        {stageSum > 0 &&
          segments
            .filter((seg) => seg.minutes > 0)
            .map((seg) => {
              const frac = seg.minutes / stageSum;
              const dashLen = frac * circumference;
              const currentOffset = offset;
              offset += dashLen;
              return (
                <circle
                  key={seg.key}
                  cx={cx}
                  cy={cy}
                  r={r}
                  fill="none"
                  stroke={seg.color}
                  strokeWidth="16"
                  strokeDasharray={`${dashLen} ${Math.max(0, circumference - dashLen)}`}
                  strokeDashoffset={-currentOffset}
                  strokeLinecap="butt"
                />
              );
            })}
      </svg>
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className="text-[10px] font-medium uppercase tracking-wider text-muted">Total</span>
        <span className="font-display text-sm font-bold leading-tight text-ink">
          {displayTotal > 0 ? formatMinutesAsHourMin(displayTotal) : "—"}
        </span>
      </div>
    </div>
  );
}

export function HeartRateAreaChart({ samples = [] }) {
  const [hoveredPoint, setHoveredPoint] = useState(null);

  const normalized = useMemo(() => {
    if (!Array.isArray(samples) || samples.length === 0) return [];
    const pts = [];
    for (const s of samples) {
      const m = parseClockMinutes(s?.t || s?.time);
      const bpm = Number(s?.bpm);
      if (m === null || !Number.isFinite(bpm) || bpm <= 0) continue;
      pts.push({
        minute: m,
        timeLabel: s.t || s.time,
        bpm: Math.round(bpm),
      });
    }
    return pts.sort((a, b) => a.minute - b.minute);
  }, [samples]);

  if (normalized.length === 0) {
    return (
      <div className="flex h-52 items-center justify-center rounded-2xl border border-dashed border-line bg-paper/50 px-4 text-center text-xs text-muted">
        Grafik detak jantung 24 jam akan muncul otomatis setelah sinkronisasi sampel HR dari Health Connect.
      </div>
    );
  }

  const width = 640;
  const height = 220;
  const padLeft = 40;
  const padRight = 18;
  const padTop = 16;
  const padBottom = 30;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const Y_MIN = 20;
  const Y_MAX = 220;
  const scaleX = (m) => padLeft + (Math.min(1440, Math.max(0, m)) / 1440) * plotW;
  const scaleY = (bpm) => {
    const clamped = Math.min(Y_MAX, Math.max(Y_MIN, bpm));
    return padTop + ((Y_MAX - clamped) / (Y_MAX - Y_MIN)) * plotH;
  };
  const baseLineY = scaleY(Y_MIN);

  // Pecah garis jika terdapat jeda lebih dari 4 jam agar tidak membentuk jembatan lurus semu.
  const segments = [];
  let currentSeg = [];
  for (const pt of normalized) {
    if (currentSeg.length === 0 || pt.minute - currentSeg[currentSeg.length - 1].minute <= 240) {
      currentSeg.push(pt);
    } else {
      segments.push(currentSeg);
      currentSeg = [pt];
    }
  }
  if (currentSeg.length > 0) segments.push(currentSeg);

  const yTicks = [20, 70, 120, 170, 220];
  const xTicks = [
    { min: 0, label: "00:00" },
    { min: 360, label: "06:00" },
    { min: 720, label: "12:00" },
    { min: 1080, label: "18:00" },
    { min: 1440, label: "24:00" },
  ];

  return (
    <div className="space-y-2">
      <div className="flex min-h-[20px] items-center justify-between text-xs">
        <span className="font-medium text-muted">Grafik 24 Jam (bpm)</span>
        {hoveredPoint ? (
          <span className="rounded-full bg-brand/15 px-2.5 py-0.5 font-semibold text-brand dark:text-coral">
            {hoveredPoint.timeLabel} · {hoveredPoint.bpm} bpm
          </span>
        ) : (
          <span className="text-[11px] text-muted">{normalized.length} titik sampel tercatat</span>
        )}
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full overflow-visible rounded-2xl border border-line/70 bg-paper/55"
        role="img"
        aria-label="Grafik detak jantung 24 jam"
      >
        <defs>
          <linearGradient id="jibunHrAreaGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#F0544F" stopOpacity="0.34" />
            <stop offset="100%" stopColor="#F0544F" stopOpacity="0.0" />
          </linearGradient>
        </defs>

        {yTicks.map((yVal) => {
          const y = scaleY(yVal);
          return (
            <g key={`yt-${yVal}`}>
              <line
                x1={padLeft}
                x2={width - padRight}
                y1={y}
                y2={y}
                stroke="currentColor"
                strokeOpacity="0.1"
                strokeDasharray="3 4"
              />
              <text
                x={padLeft - 8}
                y={y + 3.5}
                textAnchor="end"
                fontSize="10.5"
                fill="currentColor"
                fillOpacity="0.55"
              >
                {yVal}
              </text>
            </g>
          );
        })}

        {segments.map((seg, idx) => {
          if (seg.length === 1) {
            const px = scaleX(seg[0].minute);
            const py = scaleY(seg[0].bpm);
            return (
              <circle
                key={`dot-only-${idx}`}
                cx={px}
                cy={py}
                r="4"
                fill="#F0544F"
              />
            );
          }

          const lineCoords = seg.map((p) => `${scaleX(p.minute).toFixed(1)},${scaleY(p.bpm).toFixed(1)}`);
          const firstX = scaleX(seg[0].minute).toFixed(1);
          const lastX = scaleX(seg[seg.length - 1].minute).toFixed(1);
          const areaPath = `M ${firstX},${baseLineY.toFixed(1)} L ${lineCoords.join(" L ")} L ${lastX},${baseLineY.toFixed(1)} Z`;

          return (
            <g key={`hr-seg-${idx}`}>
              <path d={areaPath} fill="url(#jibunHrAreaGrad)" />
              <polyline
                fill="none"
                stroke="#F0544F"
                strokeWidth="2.5"
                strokeLinejoin="round"
                strokeLinecap="round"
                points={lineCoords.join(" ")}
              />
            </g>
          );
        })}

        {/* Titik interaktif */}
        {normalized.map((pt, idx) => {
          const cx = scaleX(pt.minute);
          const cy = scaleY(pt.bpm);
          const active = hoveredPoint === pt;
          return (
            <circle
              key={`pt-${idx}`}
              cx={cx}
              cy={cy}
              r={active ? 5 : 3}
              fill={active ? "#FFB703" : "#F0544F"}
              fillOpacity={active || normalized.length <= 36 ? 0.95 : 0.01}
              stroke="#FFFFFF"
              strokeWidth={active ? 1.5 : 0}
              className="cursor-pointer"
              onMouseEnter={() => setHoveredPoint(pt)}
              onMouseLeave={() => setHoveredPoint(null)}
            />
          );
        })}

        {xTicks.map((tick) => (
          <text
            key={`xt-${tick.min}`}
            x={scaleX(tick.min)}
            y={height - 8}
            textAnchor={tick.min === 0 ? "start" : tick.min === 1440 ? "end" : "middle"}
            fontSize="10.5"
            fill="currentColor"
            fillOpacity="0.55"
          >
            {tick.label}
          </text>
        ))}
      </svg>
    </div>
  );
}
