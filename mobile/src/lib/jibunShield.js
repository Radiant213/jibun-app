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
  strictLockUntil: 0,
  bankModeUntil: 0,
  lastBlockReason: "",
  lastBlockTime: 0,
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
  const weekend = isWeekendToday();
  const clean = {
    weekdayMinutes: Math.max(1, Math.min(1440, Math.round(Number(weekdayMinutes) || 60))),
    weekendMinutes: Math.max(1, Math.min(1440, Math.round(Number(weekendMinutes) || 90))),
  };

  let activeQuota = weekend ? clean.weekendMinutes : clean.weekdayMinutes;
  let blockedByStrictLock = false;

  if (NativeShield) {
    const updated = await NativeShield.updateSettings({ dailyQuotaMinutes: activeQuota });
    if (typeof updated?.dailyQuotaMinutes === "number" && updated.dailyQuotaMinutes !== activeQuota) {
      blockedByStrictLock = true;
      activeQuota = updated.dailyQuotaMinutes;
      if (weekend) clean.weekendMinutes = activeQuota;
      else clean.weekdayMinutes = activeQuota;
    }
  }

  await SecureStore.setItemAsync(QUOTA_SCHEDULE_KEY, JSON.stringify(clean));
  return { ...clean, activeQuota, blockedByStrictLock };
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

export async function getTodayYoutubeMinutes() {
  if (!NativeShield) return 0;
  try {
    const granted = await NativeShield.isUsageAccessGranted();
    if (!granted) return 0;
    return Number(await NativeShield.getTodayYoutubeMinutes()) || 0;
  } catch {
    return 0;
  }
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

export async function activateStrictLock(durationMinutes = 1440) {
  const safeMins = Math.max(1, Math.min(2880, Math.round(Number(durationMinutes) || 1440)));
  if (!NativeShield) {
    return Date.now() + safeMins * 60_000;
  }
  return NativeShield.activateStrictLock(safeMins);
}

export async function activateBankMode(minutes = 3) {
  const safeMins = Math.max(1, Math.min(15, Math.round(Number(minutes) || 3)));
  if (!NativeShield) {
    return Date.now() + safeMins * 60_000;
  }
  return NativeShield.activateBankMode(safeMins);
}

export async function isNotificationListenerEnabled() {
  if (!NativeShield) return false;
  try {
    return Boolean(await NativeShield.isNotificationListenerEnabled());
  } catch {
    return false;
  }
}

export async function openNotificationListenerSettings() {
  if (!NativeShield) return false;
  return NativeShield.openNotificationListenerSettings();
}

export async function getPendingTransactions() {
  if (!NativeShield) return [];
  try {
    const list = await NativeShield.getPendingTransactions();
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

export async function removePendingTransaction(id) {
  if (!NativeShield || !id) return true;
  return NativeShield.removePendingTransaction(String(id));
}

export async function clearPendingTransactions() {
  if (!NativeShield) return true;
  return NativeShield.clearPendingTransactions();
}

export function computeStrictLockPresetMinutes(presetKey) {
  const now = new Date();
  if (presetKey === "today_end") {
    const endToday = new Date(now);
    endToday.setHours(23, 59, 59, 0);
    return Math.max(1, Math.min(2880, Math.ceil((endToday.getTime() - now.getTime()) / 60_000)));
  }
  if (presetKey === "weekend") {
    const nextMon = new Date(now);
    const daysUntilMon = (1 - nextMon.getDay() + 7) % 7;
    nextMon.setDate(nextMon.getDate() + daysUntilMon);
    nextMon.setHours(6, 0, 0, 0);
    if (nextMon.getTime() <= now.getTime()) {
      nextMon.setDate(nextMon.getDate() + 7);
    }
    return Math.max(60, Math.min(2880, Math.ceil((nextMon.getTime() - now.getTime()) / 60_000)));
  }
  // Default "24h"
  return 1440;
}

// --- Brutal Alarm Native Bridge (cocok 1:1 dengan JibunShieldModule.kt) ---

export async function scheduleBrutalAlarm(config) {
  if (!NativeShield) {
    return {
      ok: false,
      nativeUnavailable: true,
      id: config?.id || "",
      scheduledAt: null,
      canScheduleExactAlarms: false,
    };
  }
  return NativeShield.scheduleBrutalAlarm(JSON.stringify(config));
}

export async function cancelBrutalAlarm(alarmId) {
  if (!NativeShield) return true;
  return NativeShield.cancelBrutalAlarm(String(alarmId));
}

export async function stopActiveAlarm() {
  if (!NativeShield) return true;
  return NativeShield.stopActiveAlarm();
}

export async function getActiveAlarm() {
  if (!NativeShield) return null;
  try {
    return await NativeShield.getActiveAlarm();
  } catch {
    return null;
  }
}

export async function markAlarmCompletedToday(alarmId) {
  if (!NativeShield || !alarmId) return false;
  try {
    return await NativeShield.markAlarmCompletedToday(String(alarmId));
  } catch {
    return false;
  }
}

export async function canScheduleExactAlarms() {
  if (!NativeShield) return false;
  try {
    return Boolean(await NativeShield.canScheduleExactAlarms());
  } catch {
    return false;
  }
}

export async function openExactAlarmSettings() {
  if (!NativeShield) return false;
  return NativeShield.openExactAlarmSettings();
}

export async function canUseFullScreenIntent() {
  if (!NativeShield) return false;
  try {
    return Boolean(await NativeShield.canUseFullScreenIntent());
  } catch {
    return true;
  }
}

export async function openFullScreenIntentSettings() {
  if (!NativeShield) return false;
  return NativeShield.openFullScreenIntentSettings();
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
