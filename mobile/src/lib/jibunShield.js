import { Platform } from "react-native";
import { requireOptionalNativeModule } from "expo-modules-core";
import * as SecureStore from "expo-secure-store";
import { upsertHealthCheckin } from "./api";
import { checkAndNotifyYoutubeQuota } from "./notifications";

const NativeShield =
  Platform.OS === "android" ? requireOptionalNativeModule("JibunShield") : null;

const QUOTA_SCHEDULE_KEY = "jibun_shield_quota_schedule";
const LAST_YT_UPLOAD_KEY = "jibun_last_yt_upload";

export const DEFAULT_SHIELD_SETTINGS = {
  blockShorts: true,
  blockFullYoutube: false,
  dailyQuotaMinutes: 60,
  bedtimeEnabled: true,
  bedtimeStart: "22:30",
  bedtimeEnd: "06:00",
  emergencyUnlockUntil: 0,
};

export const DEFAULT_QUOTA_SCHEDULE = {
  weekdayMinutes: 60,
  weekendMinutes: 90,
};

export function isShieldNativeAvailable() {
  return Boolean(NativeShield);
}

export function isWeekendToday() {
  const day = new Date().getDay();
  return day === 0 || day === 6;
}

export async function getQuotaSchedule() {
  try {
    const raw = await SecureStore.getItemAsync(QUOTA_SCHEDULE_KEY);
    if (!raw) return { ...DEFAULT_QUOTA_SCHEDULE };
    const parsed = JSON.parse(raw);
    return {
      weekdayMinutes: Number(parsed.weekdayMinutes) || 60,
      weekendMinutes: Number(parsed.weekendMinutes) || 90,
    };
  } catch {
    return { ...DEFAULT_QUOTA_SCHEDULE };
  }
}

export async function saveQuotaSchedule({ weekdayMinutes, weekendMinutes }) {
  const clean = {
    weekdayMinutes: Math.max(1, Math.min(1440, Math.round(Number(weekdayMinutes) || 60))),
    weekendMinutes: Math.max(1, Math.min(1440, Math.round(Number(weekendMinutes) || 90))),
  };
  await SecureStore.setItemAsync(QUOTA_SCHEDULE_KEY, JSON.stringify(clean));

  const activeQuota = isWeekendToday() ? clean.weekendMinutes : clean.weekdayMinutes;
  if (NativeShield) {
    await NativeShield.updateSettings({ dailyQuotaMinutes: activeQuota });
  }
  return { ...clean, activeQuota };
}

export async function getShieldStatus() {
  const quotas = await getQuotaSchedule();
  const activeQuota = isWeekendToday() ? quotas.weekendMinutes : quotas.weekdayMinutes;

  if (!NativeShield) {
    return {
      nativeAvailable: false,
      accessibilityEnabled: false,
      usageAccessGranted: false,
      todayYoutubeMinutes: 0,
      quotas,
      settings: { ...DEFAULT_SHIELD_SETTINGS, dailyQuotaMinutes: activeQuota },
    };
  }

  const [settings, accessibilityEnabled, usageAccessGranted, todayYoutubeMinutes] =
    await Promise.all([
      NativeShield.getSettings(),
      NativeShield.isAccessibilityEnabled(),
      NativeShield.isUsageAccessGranted(),
      NativeShield.getTodayYoutubeMinutes(),
    ]);

  // Pastikan batas kuota hari ini di SharedPreferences sesuai mode Weekday/Weekend.
  if (settings?.dailyQuotaMinutes !== activeQuota) {
    await NativeShield.updateSettings({ dailyQuotaMinutes: activeQuota });
  }

  return {
    nativeAvailable: true,
    accessibilityEnabled: Boolean(accessibilityEnabled),
    usageAccessGranted: Boolean(usageAccessGranted),
    todayYoutubeMinutes: Number(todayYoutubeMinutes) || 0,
    quotas,
    settings: {
      ...DEFAULT_SHIELD_SETTINGS,
      ...settings,
      dailyQuotaMinutes: activeQuota,
    },
  };
}

export async function updateShieldSettings(patch) {
  if (!NativeShield) {
    return { ...DEFAULT_SHIELD_SETTINGS, ...patch };
  }
  return NativeShield.updateSettings(patch);
}

export async function openAccessibilitySettings() {
  if (!NativeShield) return false;
  return NativeShield.openAccessibilitySettings();
}

export async function openUsageAccessSettings() {
  if (!NativeShield) return false;
  return NativeShield.openUsageAccessSettings();
}

export async function activateEmergencyUnlock(minutes = 10) {
  if (!NativeShield) {
    return Date.now() + minutes * 60_000;
  }
  return NativeShield.activateEmergencyUnlock(minutes);
}

function todayLocalDate() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export async function syncYoutubeUsageAndAlerts({ forceUpload = false } = {}) {
  if (!NativeShield) return null;

  const usageGranted = await NativeShield.isUsageAccessGranted();
  if (!usageGranted) return null;

  const [todayMinutes, quotas, settings] = await Promise.all([
    NativeShield.getTodayYoutubeMinutes(),
    getQuotaSchedule(),
    NativeShield.getSettings(),
  ]);

  const activeQuota = isWeekendToday() ? quotas.weekendMinutes : quotas.weekdayMinutes;
  const minutes = Number(todayMinutes) || 0;

  if (settings?.blockFullYoutube) {
    await checkAndNotifyYoutubeQuota(minutes, activeQuota);
  }

  // Kirim youtube_minutes ke backend saat berubah atau dipaksa sync.
  try {
    const todayStr = todayLocalDate();
    const lastRaw = await SecureStore.getItemAsync(LAST_YT_UPLOAD_KEY);
    const last = lastRaw ? JSON.parse(lastRaw) : null;

    if (forceUpload || last?.date !== todayStr || last?.minutes !== minutes) {
      await upsertHealthCheckin({
        checkin_date: todayStr,
        youtube_minutes: minutes,
      });
      await SecureStore.setItemAsync(
        LAST_YT_UPLOAD_KEY,
        JSON.stringify({ date: todayStr, minutes })
      );
    }
  } catch {
    // Sinkronisasi di background tidak boleh mengganggu UI
  }

  return minutes;
}
