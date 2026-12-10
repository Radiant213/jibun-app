import * as SecureStore from "expo-secure-store";
import {
  cancelBrutalAlarm,
  scheduleBrutalAlarm,
  stopActiveAlarm,
} from "./jibunShield";

const ALARMS_STORAGE_KEY = "jibun_brutal_alarms_v1";
const PROOF_LOGS_KEY = "jibun_alarm_proof_logs_v1";
const PROOF_RETENTION_MS = 7 * 24 * 60 * 60 * 1000;

export const DEFAULT_BRUTAL_ALARMS = [
  {
    id: "after_pkl",
    title: "After-PKL Protocol",
    scheduleLabel: "Senin–Jumat",
    enabled: false,
    hour: 15,
    minute: 15,
    days: [2, 3, 4, 5, 6],
    missionType: "photo",
    barcodeValue: "",
    barcodeLabel: "",
    requireFollowUpPhoto: false,
    linkedTaskKey: "after_pkl",
  },
  {
    id: "home_reset",
    title: "Cek Wastafel & Home Reset",
    scheduleLabel: "Setiap hari",
    enabled: false,
    hour: 20,
    minute: 30,
    days: [1, 2, 3, 4, 5, 6, 7],
    missionType: "barcode",
    barcodeValue: "",
    barcodeLabel: "Sabun / Alat Reset",
    requireFollowUpPhoto: true,
    linkedTaskKey: "home_reset",
  },
  {
    id: "bedtime",
    title: "Waktunya Tidur",
    scheduleLabel: "Setiap hari",
    enabled: false,
    hour: 22,
    minute: 30,
    days: [1, 2, 3, 4, 5, 6, 7],
    missionType: "photo",
    barcodeValue: "",
    barcodeLabel: "",
    requireFollowUpPhoto: false,
    linkedTaskKey: null,
  },
  {
    id: "weekend_anchor",
    title: "Weekend Anchor",
    scheduleLabel: "Sabtu–Minggu",
    enabled: false,
    hour: 9,
    minute: 30,
    days: [7, 1],
    missionType: "photo",
    barcodeValue: "",
    barcodeLabel: "",
    requireFollowUpPhoto: false,
    linkedTaskKey: "weekend_anchor",
  },
];

export function formatTimeHHMM(hour, minute) {
  return `${String(hour ?? 0).padStart(2, "0")}:${String(minute ?? 0).padStart(2, "0")}`;
}

export function getEffectiveMissionType(alarm) {
  if (!alarm) return "photo";
  if (alarm.isFollowUp) return "photo";
  if (alarm.missionType === "barcode" && !String(alarm.barcodeValue || "").trim()) {
    // Fallback aman jika barcode belum didaftarkan user agar alarm tetap bisa dimatikan.
    return "photo";
  }
  return alarm.missionType || "photo";
}

export async function getBrutalAlarms() {
  try {
    const raw = await SecureStore.getItemAsync(ALARMS_STORAGE_KEY);
    if (!raw) return DEFAULT_BRUTAL_ALARMS.map((a) => ({ ...a }));
    const saved = JSON.parse(raw);
    if (!Array.isArray(saved)) return DEFAULT_BRUTAL_ALARMS.map((a) => ({ ...a }));

    return DEFAULT_BRUTAL_ALARMS.map((def) => {
      const match = saved.find((it) => it.id === def.id);
      return match ? { ...def, ...match } : { ...def };
    });
  } catch {
    return DEFAULT_BRUTAL_ALARMS.map((a) => ({ ...a }));
  }
}

export async function saveBrutalAlarms(list) {
  await SecureStore.setItemAsync(ALARMS_STORAGE_KEY, JSON.stringify(list));
  return list;
}

export async function syncBrutalAlarmToNative(alarm) {
  if (!alarm?.enabled) {
    await cancelBrutalAlarm(alarm?.id || "");
    return { ok: true, skipped: true };
  }
  return scheduleBrutalAlarm({
    ...alarm,
    missionType: getEffectiveMissionType(alarm),
  });
}

export async function syncAllBrutalAlarmsToNative() {
  const alarms = await getBrutalAlarms();
  await Promise.all(
    alarms.map((alarm) => syncBrutalAlarmToNative(alarm).catch(() => null))
  );
  return alarms;
}

export async function updateBrutalAlarm(alarmId, patch) {
  const current = await getBrutalAlarms();
  let updatedItem = null;
  const next = current.map((item) => {
    if (item.id !== alarmId) return item;
    updatedItem = { ...item, ...patch };
    return updatedItem;
  });

  await saveBrutalAlarms(next);
  if (updatedItem) {
    await syncBrutalAlarmToNative(updatedItem);
  }
  return { alarms: next, updated: updatedItem };
}

export async function triggerTestBrutalAlarm(delaySeconds = 5) {
  const alarms = await getBrutalAlarms();
  const sampleBarcode = alarms.find((a) => a.barcodeValue)?.barcodeValue || "";
  const sampleLabel = alarms.find((a) => a.barcodeValue)?.barcodeLabel || "Benda Uji";

  return scheduleBrutalAlarm({
    id: "test_alarm",
    title: "Tes Alarm Brutal Jibun",
    enabled: true,
    hour: new Date().getHours(),
    minute: new Date().getMinutes(),
    days: [],
    missionType: sampleBarcode ? "barcode" : "photo",
    barcodeValue: sampleBarcode,
    barcodeLabel: sampleLabel,
    requireFollowUpPhoto: false,
    triggerAtMillis: Date.now() + delaySeconds * 1000,
    isTest: true,
  });
}

export async function scheduleFollowUpAlarm(parentAlarm, delayMinutes = 5) {
  const parentId = parentAlarm?.id || "alarm";
  return scheduleBrutalAlarm({
    id: `followup_${parentId}`,
    title: `Cek Susulan: ${parentAlarm?.title || "Bukti Selesai"}`,
    enabled: true,
    hour: new Date().getHours(),
    minute: new Date().getMinutes(),
    days: [],
    missionType: "photo",
    barcodeValue: "",
    barcodeLabel: "",
    requireFollowUpPhoto: false,
    triggerAtMillis: Date.now() + delayMinutes * 60_000,
    isFollowUp: true,
  });
}

export async function snoozeOutsideAlarm(alarm, delayMinutes = 30) {
  await stopActiveAlarm();
  return scheduleBrutalAlarm({
    id: `snooze_${alarm?.id || "alarm"}`,
    title: `${alarm?.title || "Alarm Jibun"} (Tunda)`,
    enabled: true,
    hour: new Date().getHours(),
    minute: new Date().getMinutes(),
    days: [],
    missionType: getEffectiveMissionType(alarm),
    barcodeValue: alarm?.barcodeValue || "",
    barcodeLabel: alarm?.barcodeLabel || "",
    requireFollowUpPhoto: Boolean(alarm?.requireFollowUpPhoto),
    triggerAtMillis: Date.now() + delayMinutes * 60_000,
    isSnooze: true,
    isFollowUp: Boolean(alarm?.isFollowUp),
  });
}

// Pengecekan anti-curang sederhana: tolak foto terlalu kecil atau hitam polos akibat lensa ditutup jari.
export function validateLivePhotoProof(captured) {
  if (!captured?.uri || !captured?.width || !captured?.height) {
    return {
      ok: false,
      reason: "Hasil kamera tidak valid. Coba ambil foto ulang.",
    };
  }

  const base64Len = captured.base64 ? captured.base64.length : 0;
  const approxBytes = Math.floor((base64Len * 3) / 4);
  const pixelCount = Math.max(1, captured.width * captured.height);
  const bytesPerPixel = approxBytes / pixelCount;

  if (approxBytes < 16_000 || bytesPerPixel < 0.008) {
    return {
      ok: false,
      reason:
        "Foto terlalu gelap atau lensa tertutup jari. Arahkan kamera ke benda/ruangan lalu nyalakan senter jika gelap.",
    };
  }

  return { ok: true, approxBytes, bytesPerPixel };
}

export async function getAlarmProofLogs() {
  try {
    const raw = await SecureStore.getItemAsync(PROOF_LOGS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const cutoff = Date.now() - PROOF_RETENTION_MS;
    return parsed.filter((item) => Number(item.capturedAt) >= cutoff);
  } catch {
    return [];
  }
}

export async function addAlarmProofLog(entry) {
  const existing = await getAlarmProofLogs();
  const next = [
    {
      id: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      capturedAt: Date.now(),
      ...entry,
    },
    ...existing,
  ].slice(0, 30);

  await SecureStore.setItemAsync(PROOF_LOGS_KEY, JSON.stringify(next));
  return next;
}
