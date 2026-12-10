import { Platform } from "react-native";
import Constants from "expo-constants";
import * as Notifications from "expo-notifications";
import * as SecureStore from "expo-secure-store";

const PREFS_KEY = "jibun_reminder_prefs";
const QUOTA_ALERT_KEY = "jibun_yt_quota_alert";
const CHANNEL_ID = "jibun-reminders";

// Pastikan notifikasi tetap muncul dengan banner & suara walau aplikasi sedang dibuka
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

export const DEFAULT_REMINDERS = [
  {
    id: "after_pkl",
    title: "After-PKL Protocol",
    scheduleLabel: "Senin–Jumat • 15:15",
    notifTitle: "Waktunya After-PKL Protocol",
    notifBody: "Tuntaskan misi wajib hari ini biar Free Time cepat terbuka!",
    kind: "weekly",
    weekdays: [2, 3, 4, 5, 6], // 1 = Minggu, 2 = Senin ... 6 = Jumat
    hour: 15,
    minute: 15,
  },
  {
    id: "home_reset",
    title: "Home Reset / Cek Wastafel",
    scheduleLabel: "Setiap hari • 20:30",
    notifTitle: "Home Reset Malam",
    notifBody: "Luangkan 5 menit buat cek wastafel & bereskan kamar sebelum tidur.",
    kind: "daily",
    hour: 20,
    minute: 30,
  },
  {
    id: "weekend_anchor",
    title: "Weekend Anchor",
    scheduleLabel: "Sabtu–Minggu • 09:30",
    notifTitle: "Pagi Akhir Pekan — Weekend Anchor",
    notifBody: "Mulai akhir pekan dengan ritme sehat lewat checklist di Jibun.",
    kind: "weekly",
    weekdays: [7, 1], // 7 = Sabtu, 1 = Minggu
    hour: 9,
    minute: 30,
  },
];

const DEFAULT_PREFS = {
  after_pkl: false,
  home_reset: false,
  weekend_anchor: false,
};

function getReminderIdentifiers(item) {
  if (item.kind === "daily") {
    return [`jibun-reminder-${item.id}`];
  }
  return item.weekdays.map((day) => `jibun-reminder-${item.id}-${day}`);
}

export async function initNotificationChannel() {
  if (Platform.OS !== "android") return;
  try {
    await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
      name: "Pengingat Rutin Jibun",
      importance: Notifications.AndroidImportance.HIGH,
      sound: "default",
      vibrationPattern: [0, 250, 250, 250],
      lightColor: "#F0544F",
    });
  } catch {
    // Abaikan jika dipanggil di lingkungan tanpa native notifications
  }
}

export async function ensureNotificationPermission() {
  await initNotificationChannel();

  const { status: existing } = await Notifications.getPermissionsAsync();
  let finalStatus = existing;
  if (existing !== "granted") {
    const requested = await Notifications.requestPermissionsAsync();
    finalStatus = requested.status;
  }

  if (finalStatus !== "granted") {
    throw new Error("Izin notifikasi belum diaktifkan di pengaturan HP.");
  }
}

async function cancelReminder(item) {
  const ids = getReminderIdentifiers(item);
  await Promise.all(
    ids.map((id) => Notifications.cancelScheduledNotificationAsync(id).catch(() => {}))
  );
}

async function scheduleReminder(item) {
  await cancelReminder(item);

  const channelPatch = Platform.OS === "android" ? { channelId: CHANNEL_ID } : {};
  const content = {
    title: item.notifTitle,
    body: item.notifBody,
    sound: "default",
  };

  if (item.kind === "daily") {
    await Notifications.scheduleNotificationAsync({
      identifier: `jibun-reminder-${item.id}`,
      content,
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DAILY,
        hour: item.hour,
        minute: item.minute,
        ...channelPatch,
      },
    });
    return;
  }

  await Promise.all(
    item.weekdays.map((weekday) =>
      Notifications.scheduleNotificationAsync({
        identifier: `jibun-reminder-${item.id}-${weekday}`,
        content,
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.WEEKLY,
          weekday,
          hour: item.hour,
          minute: item.minute,
          ...channelPatch,
        },
      })
    )
  );
}

export async function getReminderPrefs() {
  try {
    const raw = await SecureStore.getItemAsync(PREFS_KEY);
    if (!raw) return { ...DEFAULT_PREFS };
    return { ...DEFAULT_PREFS, ...JSON.parse(raw) };
  } catch {
    return { ...DEFAULT_PREFS };
  }
}

async function saveReminderPrefs(prefs) {
  await SecureStore.setItemAsync(PREFS_KEY, JSON.stringify(prefs));
  return prefs;
}

export async function setReminderEnabled(reminderId, enabled) {
  const item = DEFAULT_REMINDERS.find((r) => r.id === reminderId);
  if (!item) {
    throw new Error("Jenis pengingat tidak ditemukan.");
  }

  if (enabled) {
    await ensureNotificationPermission();
    await scheduleReminder(item);
  } else {
    await cancelReminder(item);
  }

  const current = await getReminderPrefs();
  return saveReminderPrefs({ ...current, [reminderId]: enabled });
}

export async function setAllRemindersEnabled(enabled) {
  if (enabled) {
    await ensureNotificationPermission();
    await Promise.all(DEFAULT_REMINDERS.map(scheduleReminder));
  } else {
    await Promise.all(DEFAULT_REMINDERS.map(cancelReminder));
  }

  const next = {
    after_pkl: enabled,
    home_reset: enabled,
    weekend_anchor: enabled,
  };
  return saveReminderPrefs(next);
}

export async function sendTestNotification() {
  await ensureNotificationPermission();
  const channelPatch = Platform.OS === "android" ? { channelId: CHANNEL_ID } : {};

  await Notifications.scheduleNotificationAsync({
    content: {
      title: "Tes Notifikasi Jibun",
      body: "Berhasil! Pengingat rutin Android kamu sudah siap bunyi.",
      sound: "default",
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
      seconds: 5,
      repeats: false,
      ...channelPatch,
    },
  });
}

export async function scheduleBankModeReminder(minutes = 3) {
  try {
    await ensureNotificationPermission();
    const channelPatch = Platform.OS === "android" ? { channelId: CHANNEL_ID } : {};
    const safeMinutes = Math.max(1, Math.min(15, Math.round(Number(minutes) || 3)));
    const identifier = "jibun-bank-mode-reminder";

    await Notifications.cancelScheduledNotificationAsync(identifier).catch(() => {});
    await Notifications.scheduleNotificationAsync({
      identifier,
      content: {
        title: "Mode M-Banking Selesai",
        body: "Selesai transaksi di m-banking? Ketuk untuk aktifkan kembali Jibun Shield",
        sound: "default",
        data: { route: "YoutubeShield", openAccessibility: true },
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
        seconds: safeMinutes * 60,
        repeats: false,
        ...channelPatch,
      },
    });
  } catch {
    // Jangan blokir pembukaan M-Banking jika izin notifikasi belum diberikan
  }
}

// Mendaftarkan Expo Push Token secara aman (tidak error jika Firebase belum dikonfigurasi).
export async function registerExpoPushTokenIfPossible(onSaveToken) {
  try {
    await ensureNotificationPermission();
    const projectId =
      Constants?.expoConfig?.extra?.eas?.projectId ?? Constants?.easConfig?.projectId;
    const tokenRes = await Notifications.getExpoPushTokenAsync(
      projectId ? { projectId } : undefined
    );
    const token = tokenRes?.data;
    if (token && typeof onSaveToken === "function") {
      await onSaveToken(token);
    }
    return token || null;
  } catch {
    return null;
  }
}

function localDateString() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export async function checkAndNotifyYoutubeQuota(todayMinutes, dailyQuotaMinutes) {
  if (!dailyQuotaMinutes || dailyQuotaMinutes <= 0 || todayMinutes <= 0) return;

  const pct = (todayMinutes / dailyQuotaMinutes) * 100;
  if (pct < 75) return;

  const today = localDateString();
  let state = { date: today, level: 0 };
  try {
    const raw = await SecureStore.getItemAsync(QUOTA_ALERT_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed?.date === today) state = parsed;
    }
  } catch {
    // Abaikan parse error
  }

  const nextLevel = pct >= 90 ? 90 : 75;
  if (state.level >= nextLevel) return;

  try {
    await ensureNotificationPermission();
    await Notifications.scheduleNotificationAsync({
      content: {
        title:
          nextLevel === 90
            ? "Kuota YouTube Hampir Habis (90%)"
            : "Pengingat Kuota YouTube (75%)",
        body: `Pemakaian hari ini ${todayMinutes} dari ${dailyQuotaMinutes} menit.`,
        sound: "default",
      },
      trigger: Platform.OS === "android" ? { channelId: CHANNEL_ID } : null,
    });
    await SecureStore.setItemAsync(
      QUOTA_ALERT_KEY,
      JSON.stringify({ date: today, level: nextLevel })
    );
  } catch {
    // Jangan ganggu flow UI jika izin notifikasi belum aktif
  }
}
