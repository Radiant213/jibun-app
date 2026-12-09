import { Platform } from "react-native";
import * as SecureStore from "expo-secure-store";
import {
  SdkAvailabilityStatus,
  aggregateRecord,
  getGrantedPermissions,
  getSdkStatus,
  initialize,
  openHealthConnectSettings,
  readRecords,
  requestPermission,
} from "react-native-health-connect";
import { syncWorkouts, upsertHealthCheckin } from "./api";
import { syncYoutubeUsageAndAlerts } from "./jibunShield";

const LAST_SYNC_KEY = "jibun_last_health_sync";
const AUTO_SYNC_INTERVAL_MS = 15 * 60 * 1000;

let lastAutoSyncAttemptAt = 0;

export const HEALTH_PERMISSIONS = [
  { accessType: "read", recordType: "Steps" },
  { accessType: "read", recordType: "SleepSession" },
  { accessType: "read", recordType: "ExerciseSession" },
  { accessType: "read", recordType: "HeartRate" },
];

const EXERCISE_LABELS = {
  2: "Bulutangkis",
  8: "Bersepeda",
  9: "Sepeda Statis",
  13: "Calisthenics",
  25: "Elliptical",
  36: "HIIT",
  37: "Hiking",
  41: "Lompat Tali",
  56: "Lari",
  57: "Lari Treadmill",
  64: "Sepak Bola",
  70: "Latihan Beban",
  71: "Stretching",
  74: "Renang",
  79: "Jalan Kaki",
  81: "Angkat Beban",
  83: "Yoga",
};

function toLocalDateStr(dateInput) {
  const d = dateInput instanceof Date ? dateInput : new Date(dateInput);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function getTimeRanges() {
  const now = new Date();
  const startOfToday = new Date(now);
  startOfToday.setHours(0, 0, 0, 0);

  // Tidur semalam bisa dimulai sejak sore hari kemarin.
  const sleepWindowStart = new Date(startOfToday);
  sleepWindowStart.setDate(sleepWindowStart.getDate() - 1);
  sleepWindowStart.setHours(18, 0, 0, 0);

  // Tarik workout 3 hari terakhir untuk antisipasi keterlambatan sinkronisasi jam.
  const workoutWindowStart = new Date(startOfToday);
  workoutWindowStart.setDate(workoutWindowStart.getDate() - 2);

  return { now, startOfToday, sleepWindowStart, workoutWindowStart };
}

export async function getLastHealthSync() {
  try {
    const raw = await SecureStore.getItemAsync(LAST_SYNC_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export async function checkHealthConnectState() {
  if (Platform.OS !== "android") {
    return { available: false, reason: "Hanya tersedia di Android", connected: false };
  }

  try {
    const status = await getSdkStatus();
    if (status === SdkAvailabilityStatus.SDK_UNAVAILABLE_PROVIDER_UPDATE_REQUIRED) {
      return {
        available: false,
        needsUpdate: true,
        reason: "Aplikasi Health Connect di HP perlu diperbarui.",
        connected: false,
      };
    }
    if (status !== SdkAvailabilityStatus.SDK_AVAILABLE) {
      return {
        available: false,
        reason: "Health Connect belum tersedia di perangkat ini.",
        connected: false,
      };
    }

    const ready = await initialize();
    if (!ready) {
      return {
        available: false,
        reason: "Gagal menginisialisasi SDK Health Connect.",
        connected: false,
      };
    }

    const granted = await getGrantedPermissions();
    const grantedTypes = new Set(
      (granted || [])
        .filter((p) => p.accessType === "read")
        .map((p) => p.recordType)
    );
    const connected = HEALTH_PERMISSIONS.every((p) => grantedTypes.has(p.recordType));

    return { available: true, connected, grantedCount: grantedTypes.size };
  } catch {
    return {
      available: false,
      reason: "Butuh build APK native (tidak tersedia di Expo Go).",
      connected: false,
    };
  }
}

export async function connectHealthConnect() {
  const state = await checkHealthConnectState();
  if (!state.available) {
    throw new Error(state.reason || "Health Connect tidak tersedia.");
  }

  const granted = await requestPermission(HEALTH_PERMISSIONS);
  const grantedTypes = new Set(
    (granted || [])
      .filter((p) => p.accessType === "read")
      .map((p) => p.recordType)
  );
  return HEALTH_PERMISSIONS.every((p) => grantedTypes.has(p.recordType));
}

export function openHealthSettings() {
  try {
    openHealthConnectSettings();
  } catch {
    // Abaikan jika dibuka di lingkungan non-native
  }
}

async function readTodaySteps(startOfToday, now) {
  const filter = {
    operator: "between",
    startTime: startOfToday.toISOString(),
    endTime: now.toISOString(),
  };

  try {
    const agg = await aggregateRecord({ recordType: "Steps", timeRangeFilter: filter });
    if (typeof agg?.COUNT_TOTAL === "number") {
      return Math.max(0, Math.round(agg.COUNT_TOTAL));
    }
  } catch {
    // Fallback ke readRecords jika aggregate gagal pada provider tertentu
  }

  const res = await readRecords("Steps", { timeRangeFilter: filter });
  return (res?.records || []).reduce((acc, rec) => acc + (Number(rec.count) || 0), 0);
}

async function readTodaySleepHours(sleepWindowStart, startOfToday, now) {
  const res = await readRecords("SleepSession", {
    timeRangeFilter: {
      operator: "between",
      startTime: sleepWindowStart.toISOString(),
      endTime: now.toISOString(),
    },
  });

  const startTodayMs = startOfToday.getTime();
  const nowMs = now.getTime();
  let totalSleepMs = 0;

  for (const session of res?.records || []) {
    const endMs = new Date(session.endTime).getTime();
    const startMs = new Date(session.startTime).getTime();
    // Hitung sesi tidur yang bangun/selesai pada hari ini.
    if (endMs >= startTodayMs && endMs <= nowMs && endMs > startMs) {
      totalSleepMs += endMs - startMs;
    }
  }

  return Math.round((totalSleepMs / 3_600_000) * 10) / 10;
}

async function readTodayAvgHeartRate(startOfToday, now) {
  const filter = {
    operator: "between",
    startTime: startOfToday.toISOString(),
    endTime: now.toISOString(),
  };

  try {
    const agg = await aggregateRecord({ recordType: "HeartRate", timeRangeFilter: filter });
    if (typeof agg?.BPM_AVG === "number" && agg.BPM_AVG > 0) {
      return Math.round(agg.BPM_AVG);
    }
  } catch {
    // Fallback hitung rata-rata sampel
  }

  const res = await readRecords("HeartRate", { timeRangeFilter: filter });
  let sum = 0;
  let count = 0;
  for (const rec of res?.records || []) {
    for (const sample of rec.samples || []) {
      if (sample.beatsPerMinute > 0) {
        sum += sample.beatsPerMinute;
        count += 1;
      }
    }
  }
  return count > 0 ? Math.round(sum / count) : null;
}

async function readRecentWorkouts(workoutWindowStart, now, todayStr) {
  const res = await readRecords("ExerciseSession", {
    timeRangeFilter: {
      operator: "between",
      startTime: workoutWindowStart.toISOString(),
      endTime: now.toISOString(),
    },
  });

  const payload = [];
  let todayWorkoutMinutes = 0;

  for (const rec of res?.records || []) {
    const startMs = new Date(rec.startTime).getTime();
    const endMs = new Date(rec.endTime).getTime();
    if (!(endMs > startMs)) continue;

    const durationMinutes = Math.max(1, Math.round((endMs - startMs) / 60_000));
    const workoutDate = toLocalDateStr(startMs);
    const label =
      (rec.title && rec.title.trim()) ||
      EXERCISE_LABELS[rec.exerciseType] ||
      "Olahraga";

    const externalId =
      rec.metadata?.id || `hc_${rec.startTime}_${rec.endTime}_${rec.exerciseType ?? 0}`;

    payload.push({
      external_id: String(externalId).slice(0, 128),
      workout_type: label.slice(0, 64),
      duration_minutes: durationMinutes,
      calories: 0,
      source: "health_connect",
      workout_date: workoutDate,
      note: rec.notes ? String(rec.notes).trim() : "",
    });

    if (workoutDate === todayStr) {
      todayWorkoutMinutes += durationMinutes;
    }
  }

  return { payload, todayWorkoutMinutes };
}

export async function syncHealthConnectNow({ requestIfMissing = false } = {}) {
  let state = await checkHealthConnectState();
  if (!state.available) {
    throw new Error(state.reason || "Health Connect tidak tersedia.");
  }

  if (!state.connected) {
    if (!requestIfMissing) {
      throw new Error("Izin Health Connect belum diberikan.");
    }
    const ok = await connectHealthConnect();
    if (!ok) {
      throw new Error("Sebagian izin Health Connect belum diizinkan.");
    }
  }

  const { now, startOfToday, sleepWindowStart, workoutWindowStart } = getTimeRanges();
  const todayStr = toLocalDateStr(now);

  const [steps, sleepHours, heartRateAvg, workoutsData, youtubeMinutes] =
    await Promise.all([
      readTodaySteps(startOfToday, now),
      readTodaySleepHours(sleepWindowStart, startOfToday, now),
      readTodayAvgHeartRate(startOfToday, now),
      readRecentWorkouts(workoutWindowStart, now, todayStr),
      syncYoutubeUsageAndAlerts({ forceUpload: false }).catch(() => null),
    ]);

  // Partial upsert: hanya kirim metrik yang punya nilai agar tidak menimpa metrik lain di backend.
  const checkinPayload = {
    checkin_date: todayStr,
    ...(sleepHours > 0 ? { sleep_hours: sleepHours } : {}),
    ...(steps > 0 ? { steps } : {}),
    ...(workoutsData.todayWorkoutMinutes > 0
      ? { workout_minutes: workoutsData.todayWorkoutMinutes }
      : {}),
    ...(heartRateAvg ? { heart_rate_avg: heartRateAvg } : {}),
    ...(typeof youtubeMinutes === "number" ? { youtube_minutes: youtubeMinutes } : {}),
  };

  if (Object.keys(checkinPayload).length > 1) {
    await upsertHealthCheckin(checkinPayload);
  }

  let workoutsInserted = 0;
  let xpEarned = 0;
  if (workoutsData.payload.length > 0) {
    const syncRes = await syncWorkouts(workoutsData.payload);
    workoutsInserted = Number(syncRes?.inserted_count) || 0;
    xpEarned = Number(syncRes?.xp_earned) || 0;
  }

  const summary = {
    syncedAt: new Date().toISOString(),
    date: todayStr,
    steps,
    sleepHours,
    workoutMinutes: workoutsData.todayWorkoutMinutes,
    heartRateAvg,
    youtubeMinutes,
    workoutsTotal: workoutsData.payload.length,
    workoutsInserted,
    xpEarned,
  };

  await SecureStore.setItemAsync(LAST_SYNC_KEY, JSON.stringify(summary));
  return summary;
}

export async function autoSyncOnAppOpen() {
  const now = Date.now();
  if (now - lastAutoSyncAttemptAt < AUTO_SYNC_INTERVAL_MS) {
    return null;
  }
  lastAutoSyncAttemptAt = now;

  try {
    await syncYoutubeUsageAndAlerts({ forceUpload: false });
    const state = await checkHealthConnectState();
    if (!state.available || !state.connected) {
      return null;
    }
    return await syncHealthConnectNow({ requestIfMissing: false });
  } catch {
    return null;
  }
}
