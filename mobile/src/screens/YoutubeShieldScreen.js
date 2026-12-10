import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  AppState,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useIsFocused } from "@react-navigation/native";
import { LinearGradient } from "expo-linear-gradient";
import * as Haptics from "expo-haptics";
import { Ionicons } from "@expo/vector-icons";
import GradientButton from "../components/GradientButton";
import ScreenHeader from "../components/ScreenHeader";
import SurfaceCard from "../components/SurfaceCard";
import { syncAllTelemetry } from "../lib/healthSync";
import {
  activateBankMode,
  activateEmergencyUnlock,
  activateStrictLock,
  computeStrictLockPresetMinutes,
  DEFAULT_QUOTA_SCHEDULE,
  DEFAULT_SHIELD_SETTINGS,
  getShieldStatus,
  isWeekendToday,
  openAccessibilitySettings,
  openUsageAccessSettings,
  saveQuotaSchedule,
  syncYoutubeUsageAndAlerts,
  updateShieldSettings,
} from "../lib/jibunShield";
import { scheduleBankModeReminder } from "../lib/notifications";
import { useTheme } from "../lib/ThemeContext";
import { FONTS, RADII, SUNSET_GRADIENT } from "../theme";
import { BrutalAlarmPanel } from "./BrutalAlarmScreen";

const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const EMERGENCY_WAIT_SECONDS = 60;
const FRICTION_WAIT_SECONDS = 10;
const FRICTION_PHRASE = "saya sadar menunda target";

function formatRemainingCountdown(sec) {
  const s = Math.max(0, Math.floor(sec));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const remSec = s % 60;
  if (hrs > 0) {
    return `${hrs}j ${String(mins).padStart(2, "0")}m ${String(remSec).padStart(2, "0")}d`;
  }
  return `${mins}m ${String(remSec).padStart(2, "0")}d`;
}

export default function YoutubeShieldScreen({ navigation, route }) {
  const isFocused = useIsFocused();
  const { colors } = useTheme();

  const [activeTab, setActiveTab] = useState(route?.params?.initialTab || "shield");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [saving, setSaving] = useState(false);

  const [nativeAvailable, setNativeAvailable] = useState(false);
  const [accessibilityEnabled, setAccessibilityEnabled] = useState(false);
  const [usageAccessGranted, setUsageAccessGranted] = useState(false);
  const [todayMinutes, setTodayMinutes] = useState(0);
  const [settings, setSettings] = useState(DEFAULT_SHIELD_SETTINGS);

  const [weekdayQuotaText, setWeekdayQuotaText] = useState(
    String(DEFAULT_QUOTA_SCHEDULE.weekdayMinutes)
  );
  const [weekendQuotaText, setWeekendQuotaText] = useState(
    String(DEFAULT_QUOTA_SCHEDULE.weekendMinutes)
  );
  const [savedQuotas, setSavedQuotas] = useState(DEFAULT_QUOTA_SCHEDULE);
  const [bedtimeStartText, setBedtimeStartText] = useState("22:30");
  const [bedtimeEndText, setBedtimeEndText] = useState("06:00");

  const [emergencyModalVisible, setEmergencyModalVisible] = useState(false);
  const [waitSeconds, setWaitSeconds] = useState(EMERGENCY_WAIT_SECONDS);
  const [nowMs, setNowMs] = useState(Date.now());

  // Modal friksi default (saat Strict Lock mati dan user melemahkan proteksi)
  const [frictionAction, setFrictionAction] = useState(null);
  const [frictionWait, setFrictionWait] = useState(FRICTION_WAIT_SECONDS);
  const [frictionPhrase, setFrictionPhrase] = useState("");
  const [frictionPasteError, setFrictionPasteError] = useState("");

  const loadStatus = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    try {
      const status = await getShieldStatus();
      setNativeAvailable(status.nativeAvailable);
      setAccessibilityEnabled(status.accessibilityEnabled);
      setUsageAccessGranted(status.usageAccessGranted);
      setTodayMinutes(status.todayYoutubeMinutes);
      setSettings(status.settings);
      setSavedQuotas(status.quotas);

      setWeekdayQuotaText(String(status.quotas.weekdayMinutes));
      setWeekendQuotaText(String(status.quotas.weekendMinutes));
      setBedtimeStartText(status.settings.bedtimeStart || "22:30");
      setBedtimeEndText(status.settings.bedtimeEnd || "06:00");

      if (status.nativeAvailable && status.usageAccessGranted) {
        await syncYoutubeUsageAndAlerts({ forceUpload: false });
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadStatus(false);
    const unsubFocus = navigation.addListener("focus", () => loadStatus(false));
    const appSub = AppState.addEventListener("change", (nextState) => {
      if (nextState === "active") loadStatus(false);
    });
    return () => {
      unsubFocus?.();
      appSub.remove();
    };
  }, [navigation, loadStatus]);

  useEffect(() => {
    if (!isFocused) return undefined;
    const timer = setInterval(async () => {
      await syncAllTelemetry({ force: false });
      const status = await getShieldStatus().catch(() => null);
      if (status) {
        setTodayMinutes(status.todayYoutubeMinutes);
        setAccessibilityEnabled(status.accessibilityEnabled);
        setUsageAccessGranted(status.usageAccessGranted);
        setSettings((prev) => ({ ...prev, ...status.settings }));
      }
    }, 15_000);
    return () => clearInterval(timer);
  }, [isFocused]);

  useEffect(() => {
    if (!emergencyModalVisible) return undefined;
    setWaitSeconds(EMERGENCY_WAIT_SECONDS);
    const timer = setInterval(() => {
      setWaitSeconds((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [emergencyModalVisible]);

  useEffect(() => {
    const emergencyPending =
      settings.emergencyUnlockUntil && settings.emergencyUnlockUntil > Date.now();
    const strictPending =
      settings.strictLockUntil && settings.strictLockUntil > Date.now();
    const bankPending =
      settings.bankModeUntil && settings.bankModeUntil > Date.now();
    if (!emergencyPending && !strictPending && !bankPending) {
      return undefined;
    }
    const timer = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [settings.emergencyUnlockUntil, settings.strictLockUntil, settings.bankModeUntil]);

  useEffect(() => {
    if (!frictionAction) return undefined;
    setFrictionWait(FRICTION_WAIT_SECONDS);
    setFrictionPhrase("");
    setFrictionPasteError("");
    const timer = setInterval(() => {
      setFrictionWait((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [frictionAction]);

  const strictRemainingSec = Math.max(
    0,
    Math.ceil(((settings.strictLockUntil || 0) - nowMs) / 1000)
  );
  const strictActive = strictRemainingSec > 0;
  const bankRemainingSec = Math.max(
    0,
    Math.ceil(((settings.bankModeUntil || 0) - nowMs) / 1000)
  );
  const bankModeActive = bankRemainingSec > 0;

  async function handleActivateBankMode() {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    setSaving(true);
    try {
      const until = await activateBankMode(3);
      setSettings((prev) => ({ ...prev, bankModeUntil: until }));
      setNowMs(Date.now());
      await scheduleBankModeReminder(3);
      await openAccessibilitySettings();
    } catch (err) {
      Alert.alert("Gagal", err.message || "Tidak dapat mengaktifkan Mode M-Banking.");
    } finally {
      setSaving(false);
    }
  }

  async function applyToggleChange(key, nextValue) {
    Haptics.selectionAsync().catch(() => {});
    setSettings((prev) => ({ ...prev, [key]: nextValue }));
    try {
      const updated = await updateShieldSettings({ [key]: nextValue });
      setSettings((prev) => ({ ...prev, ...updated }));
    } catch (err) {
      Alert.alert("Gagal Menyimpan", err.message || "Coba lagi.");
      loadStatus(false);
    }
  }

  function handleToggle(key, nextValue) {
    if (strictActive && settings[key] && !nextValue) {
      Alert.alert(
        "Terkunci Mode Ketat",
        "Saklar yang sedang aktif tidak dapat dimatikan selama Strict Lock berjalan."
      );
      return;
    }

    // Friksi wajib jika mematikan proteksi aktif saat Strict Lock tidak aktif.
    if (!strictActive && settings[key] && !nextValue) {
      const labels = {
        blockShorts: "Matikan Blokir YouTube Shorts",
        blockFullYoutube: "Matikan Batas Kuota YouTube",
        bedtimeEnabled: "Matikan Mode Jam Tidur",
      };
      setFrictionAction({
        title: labels[key] || "Matikan Perlindungan Shield",
        onConfirm: () => applyToggleChange(key, false),
      });
      return;
    }

    applyToggleChange(key, nextValue);
  }

  async function commitQuotaSave(weekday, weekend) {
    setSaving(true);
    try {
      const saved = await saveQuotaSchedule({
        weekdayMinutes: weekday,
        weekendMinutes: weekend,
      });
      setSavedQuotas({ weekdayMinutes: saved.weekdayMinutes, weekendMinutes: saved.weekendMinutes });
      setWeekdayQuotaText(String(saved.weekdayMinutes));
      setWeekendQuotaText(String(saved.weekendMinutes));
      setSettings((prev) => ({ ...prev, dailyQuotaMinutes: saved.activeQuota }));
      if (saved.blockedByStrictLock) {
        Alert.alert(
          "Dibatasi Strict Lock",
          "Mode Kunci Ketat mencegah kenaikan kuota. Nilai tetap dikunci."
        );
      } else {
        Alert.alert(
          "Kuota Disimpan",
          `Weekday: ${saved.weekdayMinutes} mnt • Weekend: ${saved.weekendMinutes} mnt.`
        );
      }
    } catch (err) {
      Alert.alert("Gagal Menyimpan", err.message || "Coba lagi.");
    } finally {
      setSaving(false);
    }
  }

  function handleSaveQuota() {
    const weekday = parseInt(weekdayQuotaText, 10);
    const weekend = parseInt(weekendQuotaText, 10);
    if (!weekday || weekday < 1 || !weekend || weekend < 1) {
      Alert.alert("Input Tidak Valid", "Masukkan angka menit minimal 1 menit.");
      return;
    }

    const isRaising =
      weekday > savedQuotas.weekdayMinutes || weekend > savedQuotas.weekendMinutes;

    if (strictActive && isRaising) {
      Alert.alert(
        "Terkunci Mode Ketat",
        "Selama Strict Lock aktif, kamu hanya boleh menurunkan kuota, tidak boleh menaikkannya."
      );
      setWeekdayQuotaText(String(savedQuotas.weekdayMinutes));
      setWeekendQuotaText(String(savedQuotas.weekendMinutes));
      return;
    }

    if (!strictActive && isRaising) {
      setFrictionAction({
        title: `Naikkan Kuota YouTube (Weekday ${weekday}m / Weekend ${weekend}m)`,
        onConfirm: () => commitQuotaSave(weekday, weekend),
      });
      return;
    }

    commitQuotaSave(weekday, weekend);
  }

  async function handleSaveBedtime() {
    const start = bedtimeStartText.trim();
    const end = bedtimeEndText.trim();
    if (!TIME_RE.test(start) || !TIME_RE.test(end)) {
      Alert.alert("Format Jam Salah", "Gunakan format 24 jam HH:mm, mis. 22:30 dan 06:00.");
      return;
    }

    setSaving(true);
    try {
      const updated = await updateShieldSettings({ bedtimeStart: start, bedtimeEnd: end });
      setSettings((prev) => ({ ...prev, ...updated }));
      const rejected =
        strictActive &&
        settings.bedtimeEnabled &&
        (updated.bedtimeStart !== start || updated.bedtimeEnd !== end);
      setBedtimeStartText(updated.bedtimeStart || start);
      setBedtimeEndText(updated.bedtimeEnd || end);

      if (rejected) {
        Alert.alert(
          "Ditolak Strict Lock",
          "Mode Kunci Ketat aktif: tidak boleh memperpendek atau menghindari jam tidur."
        );
      } else {
        Alert.alert("Mode Jam Tidur Disimpan", `Aktif setiap ${start} – ${end}.`);
      }
    } catch (err) {
      Alert.alert("Gagal Menyimpan", err.message || "Coba lagi.");
    } finally {
      setSaving(false);
    }
  }

  function confirmActivateStrictLock(presetKey, label) {
    const durationMinutes = computeStrictLockPresetMinutes(presetKey);
    Alert.alert(
      `Aktifkan Strict Lock (${label})?`,
      "Selama terkunci, saklar aktif tidak bisa dimatikan, kuota tidak bisa dinaikkan, jam tidur tidak bisa diperpendek, dan pengaturan Aksesibilitas/Jibun akan dikunci. Hanya Pintu Darurat 10 menit yang tersisa.",
      [
        { text: "Batal", style: "cancel" },
        {
          text: "Kunci Sekarang",
          style: "destructive",
          onPress: async () => {
            setSaving(true);
            try {
              const until = await activateStrictLock(durationMinutes);
              setSettings((prev) => ({ ...prev, strictLockUntil: until }));
              setNowMs(Date.now());
              Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
            } catch (err) {
              Alert.alert("Gagal Mengunci", err.message || "Coba lagi.");
            } finally {
              setSaving(false);
            }
          },
        },
      ]
    );
  }

  function handleFrictionPhraseChange(nextText) {
    if (nextText.length - frictionPhrase.length > 2) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
      setFrictionPasteError("Tempel (paste) dinonaktifkan — ketik manual huruf demi huruf.");
      return;
    }
    setFrictionPasteError("");
    setFrictionPhrase(nextText);
  }

  async function handleConfirmFriction() {
    if (
      !frictionAction ||
      frictionWait > 0 ||
      frictionPhrase.trim().toLowerCase() !== FRICTION_PHRASE
    ) {
      return;
    }
    const fn = frictionAction.onConfirm;
    setFrictionAction(null);
    await fn?.();
  }

  async function handleConfirmEmergency() {
    if (waitSeconds > 0) return;
    setSaving(true);
    try {
      const until = await activateEmergencyUnlock(10);
      setSettings((prev) => ({ ...prev, emergencyUnlockUntil: until }));
      setNowMs(Date.now());
      setEmergencyModalVisible(false);
      Alert.alert("Pintu Darurat Aktif (10 Menit)", "Jibun Shield dijeda selama 10 menit.");
    } catch (err) {
      Alert.alert("Gagal Mengaktifkan", err.message || "Coba lagi.");
    } finally {
      setSaving(false);
    }
  }

  const activeQuota = settings.dailyQuotaMinutes || 60;
  const pctRaw = Math.round((todayMinutes / Math.max(1, activeQuota)) * 100);
  const pctBar = Math.min(100, Math.max(0, pctRaw));
  const barColor = pctRaw >= 90 ? colors.danger : pctRaw >= 75 ? colors.amber : colors.leaf;

  const emergencyRemainingSec = Math.max(
    0,
    Math.ceil(((settings.emergencyUnlockUntil || 0) - nowMs) / 1000)
  );
  const emergencyMins = Math.floor(emergencyRemainingSec / 60);
  const emergencySecs = String(emergencyRemainingSec % 60).padStart(2, "0");

  return (
    <SafeAreaView edges={["top"]} style={[styles.safe, { backgroundColor: colors.bg }]}>
      <ScreenHeader
        title="YouTube & Alarm Shield"
        subtitle="Blokir Shorts, kuota harian, jam tidur & alarm keras"
        onBack={() => navigation.goBack()}
      />

      {/* Segment Switcher YouTube Shield | Brutal Alarm */}
      <View style={styles.segmentWrap}>
        <View style={[styles.segmentBar, { backgroundColor: colors.card, borderColor: colors.border }]}>
          {[
            { key: "shield", label: "YouTube Shield" },
            { key: "alarm", label: "Brutal Alarm" },
          ].map((tab) => {
            const active = activeTab === tab.key;
            return (
              <Pressable
                key={tab.key}
                onPress={() => {
                  Haptics.selectionAsync().catch(() => {});
                  setActiveTab(tab.key);
                }}
                style={[styles.segmentBtn, active && { backgroundColor: `${colors.brand}1E` }]}
              >
                <Text style={[styles.segmentLabel, { color: active ? colors.brand : colors.textMuted }]}>
                  {tab.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      {activeTab === "alarm" ? (
        <BrutalAlarmPanel navigation={navigation} />
      ) : loading ? (
        <View style={styles.centerBox}>
          <ActivityIndicator size="large" color={colors.brand} />
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={styles.content}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => loadStatus(true)}
              tintColor={colors.brand}
            />
          }
        >
          {!nativeAvailable && (
            <View
              style={[
                styles.noticeBox,
                { backgroundColor: `${colors.amber}22`, borderColor: colors.amber },
              ]}
            >
              <Ionicons name="information-circle" size={18} color={colors.amber} />
              <Text style={[styles.noticeText, { color: colors.text }]}>
                Modul native Android Jibun Shield aktif di build APK (.apk).
              </Text>
            </View>
          )}

          <SurfaceCard>
            <Text style={[styles.sectionTitle, { color: colors.text }]}>
              Status Izin Sistem Android
            </Text>
            <PermissionRow
              title="Layanan Aksesibilitas"
              subtitle="Mendeteksi Shorts & mengunci YouTube saat jam tidur"
              granted={accessibilityEnabled}
              btnLabel={accessibilityEnabled ? "Cek" : "Aktifkan"}
              onPress={openAccessibilitySettings}
              colors={colors}
            />
            <View style={[styles.divider, { backgroundColor: colors.border }]} />
            <PermissionRow
              title="Akses Penggunaan (Usage Stats)"
              subtitle="Menghitung durasi YouTube harian secara presisi WIB"
              granted={usageAccessGranted}
              btnLabel={usageAccessGranted ? "Cek" : "Izinkan"}
              onPress={openUsageAccessSettings}
              colors={colors}
            />
            <View style={[styles.divider, { backgroundColor: colors.border }]} />
            <View style={styles.bankModeBox}>
              <View style={{ flex: 1, gap: 3 }}>
                <View style={styles.permHeader}>
                  <Text style={[styles.rowTitle, { color: colors.text }]}>
                    Mode M-Banking (SeaBank)
                  </Text>
                  {bankModeActive && (
                    <View style={[styles.badge, { backgroundColor: `${colors.sky}22` }]}>
                      <Text style={[styles.badgeText, { color: colors.sky }]}>
                        {formatRemainingCountdown(bankRemainingSec)}
                      </Text>
                    </View>
                  )}
                </View>
                <Text style={[styles.subText, { color: colors.textMuted }]}>
                  Izinkan sementara 3 menit untuk membuka Pengaturan Aksesibilitas tanpa ditendang Strict Lock.
                </Text>
              </View>
              <Pressable
                onPress={handleActivateBankMode}
                disabled={saving}
                style={({ pressed }) => [
                  styles.bankBtn,
                  {
                    backgroundColor: bankModeActive ? `${colors.sky}22` : `${colors.amber}22`,
                    borderColor: bankModeActive ? colors.sky : colors.amber,
                    opacity: pressed || saving ? 0.8 : 1,
                  },
                ]}
              >
                <Ionicons
                  name="card-outline"
                  size={15}
                  color={bankModeActive ? colors.sky : colors.amber}
                />
                <Text
                  style={[
                    styles.bankBtnText,
                    { color: bankModeActive ? colors.sky : colors.amber },
                  ]}
                >
                  Mode M-Banking (3 Mnt)
                </Text>
              </Pressable>
            </View>
          </SurfaceCard>

          <SurfaceCard>
            <View style={styles.rowBetween}>
              <View>
                <Text style={[styles.sectionTitle, { color: colors.text }]}>
                  Pemakaian YouTube Hari Ini
                </Text>
                <Text style={[styles.subText, { color: colors.textMuted }]}>
                  {isWeekendToday() ? "Batas Weekend" : "Batas Weekday"} • notif di 75% &amp; 90%
                </Text>
              </View>
              <Text style={[styles.pctText, { color: barColor }]}>{pctRaw}%</Text>
            </View>

            <View style={[styles.track, { backgroundColor: colors.surfaceSoft }]}>
              <LinearGradient
                colors={SUNSET_GRADIENT}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={[styles.fill, { width: `${pctBar}%` }]}
              />
            </View>
            <Text style={[styles.quotaCount, { color: colors.text }]}>
              {todayMinutes} / {activeQuota} menit
            </Text>

            <View style={[styles.diagBox, { backgroundColor: colors.bg, borderColor: colors.border }]}>
              <Ionicons name="pulse-outline" size={15} color={colors.textMuted} />
              <Text style={[styles.diagText, { color: colors.textMuted }]}>
                {settings.lastBlockReason && settings.lastBlockTime > 0
                  ? `Blokir terakhir: ${settings.lastBlockReason} (${new Date(
                      settings.lastBlockTime
                    ).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" })})`
                  : "Belum ada aktivitas blokir tercatat."}
              </Text>
            </View>
          </SurfaceCard>

          {/* Kartu Mode Kunci Ketat (Strict Lock) */}
          <SurfaceCard style={strictActive ? { borderColor: `${colors.brand}80` } : undefined}>
            <View style={styles.rowBetween}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8, flex: 1 }}>
                <View
                  style={[
                    styles.lockIconBox,
                    { backgroundColor: strictActive ? `${colors.brand}22` : colors.surfaceSoft },
                  ]}
                >
                  <Ionicons
                    name={strictActive ? "lock-closed" : "lock-open-outline"}
                    size={18}
                    color={strictActive ? colors.brand : colors.amber}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.sectionTitle, { color: colors.text }]}>
                    Mode Kunci Ketat (Strict Lock)
                  </Text>
                  <Text style={[styles.subText, { color: colors.textMuted }]}>
                    Kunci saklar aktif, kuota &amp; anti-tamper Pengaturan Jibun
                  </Text>
                </View>
              </View>
              {strictActive && (
                <LinearGradient
                  colors={SUNSET_GRADIENT}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={styles.strictBadgePill}
                >
                  <Text style={styles.strictBadgeText}>TERKUNCI</Text>
                </LinearGradient>
              )}
            </View>

            {strictActive ? (
              <View
                style={[
                  styles.strictActiveBox,
                  { backgroundColor: colors.bg, borderColor: `${colors.brand}55` },
                ]}
              >
                <Text style={[styles.strictTimerText, { color: colors.brand }]}>
                  Sisa waktu: {formatRemainingCountdown(strictRemainingSec)}
                </Text>
                <Text style={[styles.subText, { color: colors.textMuted }]}>
                  Berakhir{" "}
                  {new Date(settings.strictLockUntil).toLocaleString("id-ID", {
                    day: "2-digit",
                    month: "short",
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                  {" "}• Tidak bisa dibatalkan lebih awal.
                </Text>
              </View>
            ) : null}

            <View style={styles.presetGrid}>
              {[
                { key: "today_end", label: "Sampai 23:59 Hari Ini" },
                { key: "24h", label: "Kunci 24 Jam" },
                { key: "weekend", label: "Kunci Weekend (s/d Senin 06:00)" },
              ].map((preset) => (
                <Pressable
                  key={preset.key}
                  disabled={saving}
                  onPress={() => confirmActivateStrictLock(preset.key, preset.label)}
                  style={({ pressed }) => [
                    styles.strictPresetBtn,
                    {
                      backgroundColor: colors.surfaceSoft,
                      borderColor: colors.border,
                      opacity: pressed || saving ? 0.78 : 1,
                    },
                  ]}
                >
                  <Ionicons name="lock-closed-outline" size={14} color={colors.brand} />
                  <Text style={[styles.strictPresetText, { color: colors.text }]}>
                    {strictActive ? `Perpanjang: ${preset.label}` : preset.label}
                  </Text>
                </Pressable>
              ))}
            </View>
          </SurfaceCard>

          <SurfaceCard>
            <View style={styles.switchRow}>
              <View style={styles.switchTextWrap}>
                <View style={styles.lockTitleRow}>
                  <Text style={[styles.rowTitle, { color: colors.text }]}>
                    Blokir YouTube Shorts Permanen
                  </Text>
                  {strictActive && settings.blockShorts && (
                    <Ionicons name="lock-closed" size={14} color={colors.amber} />
                  )}
                </View>
                <Text style={[styles.subText, { color: colors.textMuted }]}>
                  Otomatis keluar dari player &amp; tab Shorts
                </Text>
              </View>
              <Switch
                value={settings.blockShorts}
                disabled={strictActive && settings.blockShorts}
                onValueChange={(val) => handleToggle("blockShorts", val)}
                trackColor={{ false: colors.border, true: colors.brand }}
                thumbColor="#FFFFFF"
              />
            </View>
          </SurfaceCard>

          <SurfaceCard>
            <View style={styles.switchRow}>
              <View style={styles.switchTextWrap}>
                <View style={styles.lockTitleRow}>
                  <Text style={[styles.rowTitle, { color: colors.text }]}>
                    Batas Kuota YouTube Penuh
                  </Text>
                  {strictActive && settings.blockFullYoutube && (
                    <Ionicons name="lock-closed" size={14} color={colors.amber} />
                  )}
                </View>
                <Text style={[styles.subText, { color: colors.textMuted }]}>
                  {strictActive
                    ? "Strict Lock aktif: hanya boleh turunkan batas menit"
                    : "Kunci layar penuh saat durasi hari ini mencapai batas"}
                </Text>
              </View>
              <Switch
                value={settings.blockFullYoutube}
                disabled={strictActive && settings.blockFullYoutube}
                onValueChange={(val) => handleToggle("blockFullYoutube", val)}
                trackColor={{ false: colors.border, true: colors.brand }}
                thumbColor="#FFFFFF"
              />
            </View>

            <View style={styles.twoCols}>
              <View style={styles.inputCol}>
                <Text style={[styles.inputLabel, { color: colors.textMuted }]}>Weekday (mnt)</Text>
                <TextInput
                  value={weekdayQuotaText}
                  onChangeText={setWeekdayQuotaText}
                  keyboardType="number-pad"
                  style={[styles.input, { backgroundColor: colors.bg, borderColor: colors.border, color: colors.text }]}
                />
              </View>
              <View style={styles.inputCol}>
                <Text style={[styles.inputLabel, { color: colors.textMuted }]}>Weekend (mnt)</Text>
                <TextInput
                  value={weekendQuotaText}
                  onChangeText={setWeekendQuotaText}
                  keyboardType="number-pad"
                  style={[styles.input, { backgroundColor: colors.bg, borderColor: colors.border, color: colors.text }]}
                />
              </View>
            </View>

            <Pressable
              onPress={handleSaveQuota}
              disabled={saving}
              style={[styles.secondaryBtn, { backgroundColor: colors.surfaceSoft, borderColor: colors.border }]}
            >
              <Text style={[styles.secondaryBtnText, { color: colors.brand }]}>
                Simpan Batas Kuota
              </Text>
            </Pressable>
          </SurfaceCard>

          <SurfaceCard>
            <View style={styles.switchRow}>
              <View style={styles.switchTextWrap}>
                <View style={styles.lockTitleRow}>
                  <Text style={[styles.rowTitle, { color: colors.text }]}>Mode Jam Tidur</Text>
                  {strictActive && settings.bedtimeEnabled && (
                    <Ionicons name="lock-closed" size={14} color={colors.amber} />
                  )}
                </View>
                <Text style={[styles.subText, { color: colors.textMuted }]}>
                  {strictActive && settings.bedtimeEnabled
                    ? "Strict Lock aktif: jam tidur tidak bisa diperpendek"
                    : "Kunci YouTube otomatis di jam istirahat (lewat tengah malam)"}
                </Text>
              </View>
              <Switch
                value={settings.bedtimeEnabled}
                disabled={strictActive && settings.bedtimeEnabled}
                onValueChange={(val) => handleToggle("bedtimeEnabled", val)}
                trackColor={{ false: colors.border, true: colors.brand }}
                thumbColor="#FFFFFF"
              />
            </View>

            <View style={styles.twoCols}>
              <View style={styles.inputCol}>
                <Text style={[styles.inputLabel, { color: colors.textMuted }]}>Mulai</Text>
                <TextInput
                  value={bedtimeStartText}
                  onChangeText={setBedtimeStartText}
                  placeholder="22:30"
                  placeholderTextColor={colors.textMuted}
                  style={[styles.input, { backgroundColor: colors.bg, borderColor: colors.border, color: colors.text }]}
                />
              </View>
              <View style={styles.inputCol}>
                <Text style={[styles.inputLabel, { color: colors.textMuted }]}>Selesai</Text>
                <TextInput
                  value={bedtimeEndText}
                  onChangeText={setBedtimeEndText}
                  placeholder="06:00"
                  placeholderTextColor={colors.textMuted}
                  style={[styles.input, { backgroundColor: colors.bg, borderColor: colors.border, color: colors.text }]}
                />
              </View>
            </View>

            <Pressable
              onPress={handleSaveBedtime}
              disabled={saving}
              style={[styles.secondaryBtn, { backgroundColor: colors.surfaceSoft, borderColor: colors.border }]}
            >
              <Text style={[styles.secondaryBtnText, { color: colors.brand }]}>
                Simpan Jam Tidur
              </Text>
            </Pressable>
          </SurfaceCard>

          <SurfaceCard>
            <Text style={[styles.sectionTitle, { color: colors.text }]}>
              Pintu Darurat 10 Menit
            </Text>
            <Text style={[styles.subText, { color: colors.textMuted }]}>
              Perlu jeda hening 60 detik sebelum membuka YouTube sementara.
            </Text>

            {emergencyRemainingSec > 0 ? (
              <View
                style={[
                  styles.emergencyActiveBox,
                  { backgroundColor: `${colors.leaf}1F`, borderColor: colors.leaf },
                ]}
              >
                <Ionicons name="lock-open-outline" size={18} color={colors.leaf} />
                <Text style={[styles.emergencyActiveText, { color: colors.leaf }]}>
                  Akses Darurat Aktif — sisa {emergencyMins}:{emergencySecs}
                </Text>
              </View>
            ) : (
              <Pressable
                onPress={() => setEmergencyModalVisible(true)}
                style={[
                  styles.emergencyBtn,
                  { borderColor: colors.amber, backgroundColor: `${colors.amber}1A` },
                ]}
              >
                <Ionicons name="timer-outline" size={18} color={colors.amber} />
                <Text style={[styles.emergencyBtnText, { color: colors.text }]}>
                  Buka Pintu Darurat (10 Menit)
                </Text>
              </Pressable>
            )}
          </SurfaceCard>
        </ScrollView>
      )}

      <Modal
        visible={emergencyModalVisible}
        transparent
        statusBarTranslucent
        animationType="fade"
        onRequestClose={() => setEmergencyModalVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <SurfaceCard style={{ alignItems: "center", gap: 12 }}>
            <Ionicons name="hourglass-outline" size={32} color={colors.amber} />
            <Text style={[styles.modalTitle, { color: colors.text }]}>
              Jeda Hening Sebelum Membuka
            </Text>
            <Text style={[styles.modalDesc, { color: colors.textMuted }]}>
              Tarik napas sejenak. Pastikan kamu memang butuh membuka YouTube untuk hal penting.
            </Text>

            <View
              style={[
                styles.countdownPill,
                {
                  backgroundColor: colors.surfaceSoft,
                  borderColor: waitSeconds === 0 ? colors.leaf : colors.amber,
                },
              ]}
            >
              <Text
                style={[
                  styles.countdownNumber,
                  { color: waitSeconds === 0 ? colors.leaf : colors.brand },
                ]}
              >
                {waitSeconds > 0 ? `${waitSeconds} detik` : "Siap Dibuka"}
              </Text>
            </View>

            <View style={{ width: "100%" }}>
              <GradientButton
                title={waitSeconds > 0 ? `Tunggu ${waitSeconds} dtk...` : "Aktifkan Buka Darurat 10 Menit"}
                disabled={waitSeconds > 0 || saving}
                loading={saving}
                onPress={handleConfirmEmergency}
              />
            </View>

            <Pressable onPress={() => setEmergencyModalVisible(false)} style={{ paddingVertical: 6 }}>
              <Text style={[styles.cancelText, { color: colors.textMuted }]}>
                Batalkan (Tetap Terkunci)
              </Text>
            </Pressable>
          </SurfaceCard>
        </View>
      </Modal>

      {/* Modal Friksi Default (Tunggu 10 dtk + Ketik Frasa Sadar) */}
      <Modal
        visible={Boolean(frictionAction)}
        transparent
        statusBarTranslucent
        animationType="fade"
        onRequestClose={() => setFrictionAction(null)}
      >
        <View style={styles.modalBackdrop}>
          <SurfaceCard style={{ gap: 12 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              <Ionicons name="warning-outline" size={24} color={colors.coral} />
              <Text style={[styles.sectionTitle, { color: colors.text, flex: 1 }]}>
                Konfirmasi Pelemahan Shield
              </Text>
            </View>

            <Text style={[styles.subText, { color: colors.textMuted }]}>
              Aksi: <Text style={{ fontFamily: FONTS.bold, color: colors.text }}>{frictionAction?.title}</Text>
            </Text>

            <View
              style={[
                styles.frictionTimerBox,
                {
                  backgroundColor: colors.bg,
                  borderColor: frictionWait === 0 ? colors.leaf : colors.amber,
                },
              ]}
            >
              <Text
                style={[
                  styles.frictionTimerNum,
                  { color: frictionWait === 0 ? colors.leaf : colors.amber },
                ]}
              >
                {frictionWait > 0 ? `Tunggu ${frictionWait} detik...` : "Jeda 10 detik selesai"}
              </Text>
            </View>

            <View style={{ gap: 6 }}>
              <Text style={[styles.inputLabel, { color: colors.textMuted }]}>
                Ketik manual: &quot;{FRICTION_PHRASE}&quot;
              </Text>
              <TextInput
                value={frictionPhrase}
                onChangeText={handleFrictionPhraseChange}
                contextMenuHidden
                autoCorrect={false}
                autoCapitalize="none"
                placeholder={FRICTION_PHRASE}
                placeholderTextColor={colors.textMuted}
                style={[
                  styles.input,
                  {
                    backgroundColor: colors.bg,
                    borderColor: colors.border,
                    color: colors.text,
                  },
                ]}
              />
              {!!frictionPasteError && (
                <Text style={[styles.subText, { color: colors.danger }]}>
                  {frictionPasteError}
                </Text>
              )}
            </View>

            <GradientButton
              title="Konfirmasi Perubahan"
              disabled={
                frictionWait > 0 ||
                frictionPhrase.trim().toLowerCase() !== FRICTION_PHRASE
              }
              onPress={handleConfirmFriction}
            />

            <Pressable onPress={() => setFrictionAction(null)} style={{ alignItems: "center", paddingVertical: 6 }}>
              <Text style={[styles.cancelText, { color: colors.textMuted }]}>
                Batalkan (Pertahankan Proteksi)
              </Text>
            </Pressable>
          </SurfaceCard>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

function PermissionRow({ title, subtitle, granted, btnLabel, onPress, colors }) {
  return (
    <View style={styles.permRow}>
      <View style={styles.switchTextWrap}>
        <View style={styles.permHeader}>
          <Text style={[styles.rowTitle, { color: colors.text }]}>{title}</Text>
          <View
            style={[
              styles.badge,
              { backgroundColor: granted ? `${colors.leaf}22` : `${colors.danger}22` },
            ]}
          >
            <Text style={[styles.badgeText, { color: granted ? colors.leaf : colors.danger }]}>
              {granted ? "Aktif" : "Belum"}
            </Text>
          </View>
        </View>
        <Text style={[styles.subText, { color: colors.textMuted }]}>{subtitle}</Text>
      </View>
      <Pressable
        onPress={onPress}
        style={[
          styles.smallActionBtn,
          { backgroundColor: granted ? colors.surfaceSoft : colors.brand },
        ]}
      >
        <Text style={[styles.smallActionText, { color: granted ? colors.text : "#FFFFFF" }]}>
          {btnLabel}
        </Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  segmentWrap: { paddingHorizontal: 16, paddingTop: 12 },
  segmentBar: { flexDirection: "row", borderRadius: RADII.md, borderWidth: 1, padding: 4, gap: 4 },
  segmentBtn: {
    flex: 1,
    minHeight: 38,
    paddingVertical: 8,
    borderRadius: RADII.sm,
    alignItems: "center",
    justifyContent: "center",
  },
  segmentLabel: {
    fontFamily: FONTS.bold,
    fontSize: 12,
    lineHeight: 16,
    includeFontPadding: false,
    textAlignVertical: "center",
  },
  centerBox: { flex: 1, alignItems: "center", justifyContent: "center" },
  content: { padding: 16, paddingBottom: 32, gap: 14 },
  noticeBox: { flexDirection: "row", alignItems: "center", gap: 10, borderWidth: 1, borderRadius: RADII.md, padding: 12 },
  noticeText: { flex: 1, fontFamily: FONTS.semibold, fontSize: 12, lineHeight: 17, includeFontPadding: false },
  sectionTitle: { fontFamily: FONTS.bold, fontSize: 16, includeFontPadding: false },
  divider: { height: 1 },
  permRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 },
  permHeader: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 8 },
  rowTitle: { fontFamily: FONTS.bold, fontSize: 14, includeFontPadding: false },
  subText: { fontFamily: FONTS.regular, fontSize: 12, lineHeight: 17, includeFontPadding: false },
  badge: {
    minHeight: 22,
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: RADII.pill,
    alignItems: "center",
    justifyContent: "center",
  },
  badgeText: {
    fontFamily: FONTS.bold,
    fontSize: 11,
    lineHeight: 14,
    includeFontPadding: false,
    textAlignVertical: "center",
  },
  smallActionBtn: {
    minHeight: 34,
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: RADII.sm,
    alignItems: "center",
    justifyContent: "center",
  },
  smallActionText: {
    fontFamily: FONTS.bold,
    fontSize: 12,
    lineHeight: 16,
    includeFontPadding: false,
    textAlignVertical: "center",
  },
  bankModeBox: { gap: 10 },
  bankBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    minHeight: 42,
    borderWidth: 1,
    borderRadius: RADII.md,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  bankBtnText: {
    fontFamily: FONTS.bold,
    fontSize: 13,
    lineHeight: 17,
    includeFontPadding: false,
    textAlignVertical: "center",
  },
  diagBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderWidth: 1,
    borderRadius: RADII.sm,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  diagText: {
    flex: 1,
    fontFamily: FONTS.medium,
    fontSize: 11,
    lineHeight: 15,
    includeFontPadding: false,
  },
  rowBetween: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  pctText: { fontFamily: FONTS.extrabold, fontSize: 16, includeFontPadding: false },
  track: { height: 10, borderRadius: RADII.pill, overflow: "hidden" },
  fill: { height: "100%", borderRadius: RADII.pill },
  quotaCount: { fontFamily: FONTS.bold, fontSize: 13, includeFontPadding: false },
  switchRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 },
  switchTextWrap: { flex: 1, gap: 2 },
  twoCols: { flexDirection: "row", gap: 10 },
  inputCol: { flex: 1, gap: 4 },
  inputLabel: { fontFamily: FONTS.semibold, fontSize: 12, includeFontPadding: false },
  input: {
    borderWidth: 1,
    borderRadius: RADII.sm,
    minHeight: 42,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontFamily: FONTS.semibold,
    fontSize: 14,
    includeFontPadding: false,
  },
  secondaryBtn: {
    borderWidth: 1,
    borderRadius: RADII.md,
    minHeight: 42,
    paddingVertical: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  secondaryBtnText: {
    fontFamily: FONTS.bold,
    fontSize: 13,
    lineHeight: 17,
    includeFontPadding: false,
    textAlignVertical: "center",
  },
  emergencyActiveBox: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    borderWidth: 1,
    borderRadius: RADII.md,
    minHeight: 44,
    paddingVertical: 11,
  },
  emergencyActiveText: {
    fontFamily: FONTS.bold,
    fontSize: 14,
    lineHeight: 18,
    includeFontPadding: false,
    textAlignVertical: "center",
  },
  emergencyBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    borderWidth: 1,
    borderRadius: RADII.md,
    minHeight: 44,
    paddingVertical: 11,
  },
  emergencyBtnText: {
    fontFamily: FONTS.bold,
    fontSize: 14,
    lineHeight: 18,
    includeFontPadding: false,
    textAlignVertical: "center",
  },
  modalBackdrop: { flex: 1, backgroundColor: "rgba(10,9,11,0.65)", justifyContent: "center", padding: 20 },
  modalTitle: { fontFamily: FONTS.extrabold, fontSize: 18, textAlign: "center", includeFontPadding: false },
  modalDesc: { fontFamily: FONTS.regular, fontSize: 13, textAlign: "center", lineHeight: 19, includeFontPadding: false },
  countdownPill: {
    borderWidth: 1.5,
    borderRadius: RADII.pill,
    minWidth: 156,
    minHeight: 50,
    paddingHorizontal: 24,
    paddingVertical: 10,
    marginVertical: 4,
    alignItems: "center",
    justifyContent: "center",
  },
  countdownNumber: {
    fontFamily: FONTS.extrabold,
    fontSize: 20,
    lineHeight: 26,
    textAlign: "center",
    textAlignVertical: "center",
    includeFontPadding: false,
  },
  cancelText: { fontFamily: FONTS.semibold, fontSize: 13, includeFontPadding: false },
  lockIconBox: { width: 36, height: 36, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  strictBadgePill: {
    minHeight: 24,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: RADII.pill,
    alignItems: "center",
    justifyContent: "center",
  },
  strictBadgeText: {
    fontFamily: FONTS.extrabold,
    fontSize: 10,
    lineHeight: 13,
    color: "#FFFFFF",
    letterSpacing: 0.6,
    includeFontPadding: false,
    textAlignVertical: "center",
  },
  strictActiveBox: { borderWidth: 1, borderRadius: RADII.md, padding: 12, gap: 4 },
  strictTimerText: { fontFamily: FONTS.extrabold, fontSize: 16, includeFontPadding: false },
  presetGrid: { gap: 8 },
  strictPresetBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderWidth: 1,
    borderRadius: RADII.md,
    minHeight: 42,
    paddingHorizontal: 13,
    paddingVertical: 10,
  },
  strictPresetText: {
    fontFamily: FONTS.bold,
    fontSize: 13,
    lineHeight: 17,
    includeFontPadding: false,
    textAlignVertical: "center",
  },
  lockTitleRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  frictionTimerBox: {
    borderWidth: 1,
    borderRadius: RADII.md,
    minHeight: 44,
    paddingVertical: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  frictionTimerNum: {
    fontFamily: FONTS.extrabold,
    fontSize: 15,
    lineHeight: 20,
    includeFontPadding: false,
    textAlignVertical: "center",
  },
});
