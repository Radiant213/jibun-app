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
import { Ionicons } from "@expo/vector-icons";
import {
  activateEmergencyUnlock,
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
import { useTheme } from "../lib/ThemeContext";
import { RADII } from "../theme";

const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const EMERGENCY_WAIT_SECONDS = 60;

export default function YoutubeShieldScreen({ navigation }) {
  const { colors } = useTheme();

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
  const [bedtimeStartText, setBedtimeStartText] = useState("22:30");
  const [bedtimeEndText, setBedtimeEndText] = useState("06:00");

  // Emergency 60-detik countdown modal
  const [emergencyModalVisible, setEmergencyModalVisible] = useState(false);
  const [waitSeconds, setWaitSeconds] = useState(EMERGENCY_WAIT_SECONDS);
  const [nowMs, setNowMs] = useState(Date.now());

  const loadStatus = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    try {
      const status = await getShieldStatus();
      setNativeAvailable(status.nativeAvailable);
      setAccessibilityEnabled(status.accessibilityEnabled);
      setUsageAccessGranted(status.usageAccessGranted);
      setTodayMinutes(status.todayYoutubeMinutes);
      setSettings(status.settings);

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
  }, [loadStatus]);

  useEffect(() => {
    const unsubFocus = navigation.addListener("focus", () => loadStatus(false));
    const appSub = AppState.addEventListener("change", (nextState) => {
      if (nextState === "active") {
        loadStatus(false);
      }
    });
    return () => {
      unsubFocus?.();
      appSub.remove();
    };
  }, [navigation, loadStatus]);

  // Timer 60 detik di dalam modal Pintu Darurat agar tidak dipakai impulsif
  useEffect(() => {
    if (!emergencyModalVisible) return undefined;
    setWaitSeconds(EMERGENCY_WAIT_SECONDS);
    const timer = setInterval(() => {
      setWaitSeconds((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [emergencyModalVisible]);

  // Refresh sisa waktu emergency unlock jika sedang aktif
  useEffect(() => {
    if (!settings.emergencyUnlockUntil || settings.emergencyUnlockUntil <= Date.now()) {
      return undefined;
    }
    const timer = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [settings.emergencyUnlockUntil]);

  async function handleToggle(key, nextValue) {
    setSettings((prev) => ({ ...prev, [key]: nextValue }));
    try {
      const updated = await updateShieldSettings({ [key]: nextValue });
      setSettings((prev) => ({ ...prev, ...updated }));
    } catch (err) {
      Alert.alert("Gagal Menyimpan", err.message || "Coba lagi.");
      loadStatus(false);
    }
  }

  async function handleSaveQuota() {
    const weekday = parseInt(weekdayQuotaText, 10);
    const weekend = parseInt(weekendQuotaText, 10);
    if (!weekday || weekday < 1 || !weekend || weekend < 1) {
      Alert.alert("Input Tidak Valid", "Masukkan angka menit minimal 1 menit.");
      return;
    }

    setSaving(true);
    try {
      const saved = await saveQuotaSchedule({
        weekdayMinutes: weekday,
        weekendMinutes: weekend,
      });
      setSettings((prev) => ({ ...prev, dailyQuotaMinutes: saved.activeQuota }));
      Alert.alert(
        "Kuota Disimpan",
        `Weekday: ${saved.weekdayMinutes} mnt • Weekend: ${saved.weekendMinutes} mnt.`
      );
    } catch (err) {
      Alert.alert("Gagal Menyimpan", err.message || "Coba lagi.");
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveBedtime() {
    const start = bedtimeStartText.trim();
    const end = bedtimeEndText.trim();
    if (!TIME_RE.test(start) || !TIME_RE.test(end)) {
      Alert.alert(
        "Format Jam Salah",
        "Gunakan format 24 jam HH:mm, misalnya 22:30 dan 06:00."
      );
      return;
    }

    setSaving(true);
    try {
      const updated = await updateShieldSettings({
        bedtimeStart: start,
        bedtimeEnd: end,
      });
      setSettings((prev) => ({ ...prev, ...updated }));
      Alert.alert("Mode Jam Tidur Disimpan", `Aktif setiap ${start} – ${end}.`);
    } catch (err) {
      Alert.alert("Gagal Menyimpan", err.message || "Coba lagi.");
    } finally {
      setSaving(false);
    }
  }

  async function handleConfirmEmergency() {
    if (waitSeconds > 0) return;
    setSaving(true);
    try {
      const until = await activateEmergencyUnlock(10);
      setSettings((prev) => ({ ...prev, emergencyUnlockUntil: until }));
      setNowMs(Date.now());
      setEmergencyModalVisible(false);
      Alert.alert(
        "Pintu Darurat Aktif (10 Menit)",
        "Jibun Shield dijeda selama 10 menit ke depan."
      );
    } catch (err) {
      Alert.alert("Gagal Mengaktifkan", err.message || "Coba lagi.");
    } finally {
      setSaving(false);
    }
  }

  const activeQuota = settings.dailyQuotaMinutes || 60;
  const pctRaw = Math.round((todayMinutes / Math.max(1, activeQuota)) * 100);
  const pctBar = Math.min(100, Math.max(0, pctRaw));
  const barColor =
    pctRaw >= 90 ? colors.danger : pctRaw >= 75 ? colors.amber : colors.leaf;

  const emergencyRemainingSec = Math.max(
    0,
    Math.ceil(((settings.emergencyUnlockUntil || 0) - nowMs) / 1000)
  );
  const emergencyMins = Math.floor(emergencyRemainingSec / 60);
  const emergencySecs = String(emergencyRemainingSec % 60).padStart(2, "0");

  return (
    <SafeAreaView edges={["top"]} style={[styles.safe, { backgroundColor: colors.bg }]}>
      <View style={[styles.topBar, { borderBottomColor: colors.border }]}>
        <Pressable onPress={() => navigation.goBack()} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={22} color={colors.text} />
        </Pressable>
        <Text style={[styles.topTitle, { color: colors.text }]}>
          YouTube & Jam Tidur Shield
        </Text>
        <Pressable onPress={() => loadStatus(true)} style={styles.backBtn}>
          <Ionicons name="refresh" size={20} color={colors.brand} />
        </Pressable>
      </View>

      {loading ? (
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
                Modul native Android Jibun Shield aktif di build APK (.apk). Pengaturan
                di Expo Go hanya pratinjau.
              </Text>
            </View>
          )}

          {/* Status Izin Sistem Android */}
          <View
            style={[
              styles.card,
              { backgroundColor: colors.card, borderColor: colors.border },
            ]}
          >
            <Text style={[styles.sectionTitle, { color: colors.text }]}>
              Status Izin Sistem Android
            </Text>

            <PermissionRow
              title="Layanan Aksesibilitas (Accessibility)"
              subtitle="Diperlukan untuk mendeteksi Shorts & mengunci YouTube saat jam tidur"
              granted={accessibilityEnabled}
              btnLabel={accessibilityEnabled ? "Pengaturan" : "Aktifkan"}
              onPress={openAccessibilitySettings}
              colors={colors}
            />

            <View style={[styles.divider, { backgroundColor: colors.border }]} />

            <PermissionRow
              title="Akses Penggunaan (Usage Stats)"
              subtitle="Diperlukan untuk menghitung durasi YouTube harian secara akurat"
              granted={usageAccessGranted}
              btnLabel={usageAccessGranted ? "Pengaturan" : "Izinkan"}
              onPress={openUsageAccessSettings}
              colors={colors}
            />
          </View>

          {/* Progres Kuota YouTube Hari Ini */}
          <View
            style={[
              styles.card,
              { backgroundColor: colors.card, borderColor: colors.border },
            ]}
          >
            <View style={styles.rowBetween}>
              <View>
                <Text style={[styles.sectionTitle, { color: colors.text }]}>
                  Pemakaian YouTube Hari Ini
                </Text>
                <Text style={[styles.subText, { color: colors.textMuted }]}>
                  {isWeekendToday() ? "Batas Weekend aktif" : "Batas Weekday aktif"} •{" "}
                  peringatan otomatis di 75% & 90%
                </Text>
              </View>
              <Text style={[styles.pctText, { color: barColor }]}>{pctRaw}%</Text>
            </View>

            <View style={[styles.track, { backgroundColor: colors.surfaceSoft }]}>
              <View
                style={[styles.fill, { width: `${pctBar}%`, backgroundColor: barColor }]}
              />
            </View>

            <Text style={[styles.quotaCount, { color: colors.text }]}>
              {todayMinutes} / {activeQuota} menit
            </Text>
          </View>

          {/* Saklar 1: Blokir YouTube Shorts Permanen */}
          <View
            style={[
              styles.card,
              { backgroundColor: colors.card, borderColor: colors.border },
            ]}
          >
            <View style={styles.switchRow}>
              <View style={styles.switchTextWrap}>
                <Text style={[styles.rowTitle, { color: colors.text }]}>
                  Blokir YouTube Shorts Permanen
                </Text>
                <Text style={[styles.subText, { color: colors.textMuted }]}>
                  Otomatis keluar dari player Shorts begitu dibuka
                </Text>
              </View>
              <Switch
                value={settings.blockShorts}
                onValueChange={(val) => handleToggle("blockShorts", val)}
                trackColor={{ false: colors.border, true: colors.brand }}
                thumbColor="#FFFFFF"
              />
            </View>
          </View>

          {/* Saklar 2: Batas Kuota YouTube Penuh */}
          <View
            style={[
              styles.card,
              { backgroundColor: colors.card, borderColor: colors.border },
            ]}
          >
            <View style={styles.switchRow}>
              <View style={styles.switchTextWrap}>
                <Text style={[styles.rowTitle, { color: colors.text }]}>
                  Batas Kuota YouTube Penuh
                </Text>
                <Text style={[styles.subText, { color: colors.textMuted }]}>
                  Kunci total aplikasi YouTube jika durasi hari ini mencapai batas
                </Text>
              </View>
              <Switch
                value={settings.blockFullYoutube}
                onValueChange={(val) => handleToggle("blockFullYoutube", val)}
                trackColor={{ false: colors.border, true: colors.brand }}
                thumbColor="#FFFFFF"
              />
            </View>

            <View style={styles.twoCols}>
              <View style={styles.inputCol}>
                <Text style={[styles.inputLabel, { color: colors.textMuted }]}>
                  Weekday (mnt)
                </Text>
                <TextInput
                  value={weekdayQuotaText}
                  onChangeText={setWeekdayQuotaText}
                  keyboardType="number-pad"
                  style={[
                    styles.input,
                    {
                      backgroundColor: colors.bg,
                      borderColor: colors.border,
                      color: colors.text,
                    },
                  ]}
                />
              </View>
              <View style={styles.inputCol}>
                <Text style={[styles.inputLabel, { color: colors.textMuted }]}>
                  Weekend (mnt)
                </Text>
                <TextInput
                  value={weekendQuotaText}
                  onChangeText={setWeekendQuotaText}
                  keyboardType="number-pad"
                  style={[
                    styles.input,
                    {
                      backgroundColor: colors.bg,
                      borderColor: colors.border,
                      color: colors.text,
                    },
                  ]}
                />
              </View>
            </View>

            <Pressable
              onPress={handleSaveQuota}
              disabled={saving}
              style={({ pressed }) => [
                styles.secondaryBtn,
                {
                  backgroundColor: colors.surfaceSoft,
                  borderColor: colors.border,
                  opacity: pressed || saving ? 0.75 : 1,
                },
              ]}
            >
              <Text style={[styles.secondaryBtnText, { color: colors.brand }]}>
                Simpan Batas Kuota
              </Text>
            </Pressable>
          </View>

          {/* Saklar 3: Mode Jam Tidur */}
          <View
            style={[
              styles.card,
              { backgroundColor: colors.card, borderColor: colors.border },
            ]}
          >
            <View style={styles.switchRow}>
              <View style={styles.switchTextWrap}>
                <Text style={[styles.rowTitle, { color: colors.text }]}>
                  Mode Jam Tidur
                </Text>
                <Text style={[styles.subText, { color: colors.textMuted }]}>
                  Kunci YouTube otomatis di jam istirahat (mendukung lewat tengah malam)
                </Text>
              </View>
              <Switch
                value={settings.bedtimeEnabled}
                onValueChange={(val) => handleToggle("bedtimeEnabled", val)}
                trackColor={{ false: colors.border, true: colors.brand }}
                thumbColor="#FFFFFF"
              />
            </View>

            <View style={styles.twoCols}>
              <View style={styles.inputCol}>
                <Text style={[styles.inputLabel, { color: colors.textMuted }]}>
                  Mulai (HH:mm)
                </Text>
                <TextInput
                  value={bedtimeStartText}
                  onChangeText={setBedtimeStartText}
                  placeholder="22:30"
                  placeholderTextColor={colors.textMuted}
                  maxLength={5}
                  style={[
                    styles.input,
                    {
                      backgroundColor: colors.bg,
                      borderColor: colors.border,
                      color: colors.text,
                    },
                  ]}
                />
              </View>
              <View style={styles.inputCol}>
                <Text style={[styles.inputLabel, { color: colors.textMuted }]}>
                  Selesai (HH:mm)
                </Text>
                <TextInput
                  value={bedtimeEndText}
                  onChangeText={setBedtimeEndText}
                  placeholder="06:00"
                  placeholderTextColor={colors.textMuted}
                  maxLength={5}
                  style={[
                    styles.input,
                    {
                      backgroundColor: colors.bg,
                      borderColor: colors.border,
                      color: colors.text,
                    },
                  ]}
                />
              </View>
            </View>

            <Pressable
              onPress={handleSaveBedtime}
              disabled={saving}
              style={({ pressed }) => [
                styles.secondaryBtn,
                {
                  backgroundColor: colors.surfaceSoft,
                  borderColor: colors.border,
                  opacity: pressed || saving ? 0.75 : 1,
                },
              ]}
            >
              <Text style={[styles.secondaryBtnText, { color: colors.brand }]}>
                Simpan Jam Tidur
              </Text>
            </Pressable>
          </View>

          {/* Pintu Darurat 10 Menit */}
          <View
            style={[
              styles.card,
              { backgroundColor: colors.card, borderColor: colors.border },
            ]}
          >
            <Text style={[styles.sectionTitle, { color: colors.text }]}>
              Pintu Darurat 10 Menit
            </Text>
            <Text style={[styles.subText, { color: colors.textMuted }]}>
              Jika perlu membuka YouTube untuk urusan mendesak saat dikunci. Perlu
              menunggu hening 60 detik agar tidak dipakai secara impulsif.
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
                style={({ pressed }) => [
                  styles.emergencyBtn,
                  {
                    borderColor: colors.amber,
                    backgroundColor: `${colors.amber}1A`,
                    opacity: pressed ? 0.8 : 1,
                  },
                ]}
              >
                <Ionicons name="timer-outline" size={18} color={colors.amber} />
                <Text style={[styles.emergencyBtnText, { color: colors.text }]}>
                  Buka Pintu Darurat (10 Menit)
                </Text>
              </Pressable>
            )}
          </View>
        </ScrollView>
      )}

      {/* Modal Countdown Hening 60 Detik */}
      <Modal
        visible={emergencyModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setEmergencyModalVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <View
            style={[
              styles.modalCard,
              { backgroundColor: colors.card, borderColor: colors.border },
            ]}
          >
            <Ionicons name="hourglass-outline" size={32} color={colors.amber} />
            <Text style={[styles.modalTitle, { color: colors.text }]}>
              Jeda Hening Sebelum Membuka
            </Text>
            <Text style={[styles.modalDesc, { color: colors.textMuted }]}>
              Tarik napas sejenak. Pastikan kamu memang butuh membuka YouTube untuk hal
              penting, bukan sekadar bosan.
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

            <Pressable
              onPress={handleConfirmEmergency}
              disabled={waitSeconds > 0 || saving}
              style={({ pressed }) => [
                styles.confirmEmergencyBtn,
                {
                  backgroundColor:
                    waitSeconds > 0 ? colors.border : colors.brand,
                  opacity: pressed ? 0.8 : 1,
                },
              ]}
            >
              <Text style={styles.confirmEmergencyText}>
                {waitSeconds > 0
                  ? `Tunggu ${waitSeconds} dtk...`
                  : "Aktifkan Buka Darurat 10 Menit"}
              </Text>
            </Pressable>

            <Pressable
              onPress={() => setEmergencyModalVisible(false)}
              style={styles.cancelLink}
            >
              <Text style={[styles.cancelText, { color: colors.textMuted }]}>
                Batalkan (Tetap Terkunci)
              </Text>
            </Pressable>
          </View>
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
              {
                backgroundColor: granted ? `${colors.leaf}22` : `${colors.danger}22`,
              },
            ]}
          >
            <Text
              style={[
                styles.badgeText,
                { color: granted ? colors.leaf : colors.danger },
              ]}
            >
              {granted ? "Aktif" : "Belum"}
            </Text>
          </View>
        </View>
        <Text style={[styles.subText, { color: colors.textMuted }]}>{subtitle}</Text>
      </View>
      <Pressable
        onPress={onPress}
        style={({ pressed }) => [
          styles.smallActionBtn,
          {
            backgroundColor: granted ? colors.surfaceSoft : colors.brand,
            opacity: pressed ? 0.8 : 1,
          },
        ]}
      >
        <Text
          style={[
            styles.smallActionText,
            { color: granted ? colors.text : "#FFFFFF" },
          ]}
        >
          {btnLabel}
        </Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderBottomWidth: 1,
  },
  backBtn: { padding: 6 },
  topTitle: { fontSize: 17, fontWeight: "700" },
  centerBox: { flex: 1, alignItems: "center", justifyContent: "center" },
  content: { padding: 16, paddingBottom: 36, gap: 14 },
  noticeBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    padding: 12,
    borderRadius: RADII.md,
    borderWidth: 1,
  },
  noticeText: { flex: 1, fontSize: 12, fontWeight: "600" },
  card: {
    borderRadius: RADII.lg,
    borderWidth: 1,
    padding: 16,
    gap: 12,
  },
  sectionTitle: { fontSize: 16, fontWeight: "700" },
  rowTitle: { fontSize: 14, fontWeight: "700" },
  subText: { fontSize: 12, lineHeight: 17 },
  divider: { height: 1 },
  permRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  permHeader: { flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" },
  badge: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: RADII.pill },
  badgeText: { fontSize: 11, fontWeight: "700" },
  smallActionBtn: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: RADII.sm,
  },
  smallActionText: { fontSize: 12, fontWeight: "700" },
  rowBetween: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  pctText: { fontSize: 16, fontWeight: "800" },
  track: { height: 10, borderRadius: RADII.pill, overflow: "hidden" },
  fill: { height: "100%", borderRadius: RADII.pill },
  quotaCount: { fontSize: 13, fontWeight: "700" },
  switchRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  switchTextWrap: { flex: 1, gap: 2 },
  twoCols: { flexDirection: "row", gap: 10 },
  inputCol: { flex: 1, gap: 4 },
  inputLabel: { fontSize: 12, fontWeight: "600" },
  input: {
    borderWidth: 1,
    borderRadius: RADII.sm,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 14,
    fontWeight: "600",
  },
  secondaryBtn: {
    borderWidth: 1,
    borderRadius: RADII.md,
    paddingVertical: 11,
    alignItems: "center",
  },
  secondaryBtnText: { fontSize: 13, fontWeight: "700" },
  emergencyActiveBox: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    borderWidth: 1,
    borderRadius: RADII.md,
    paddingVertical: 12,
  },
  emergencyActiveText: { fontSize: 14, fontWeight: "700" },
  emergencyBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    borderWidth: 1,
    borderRadius: RADII.md,
    paddingVertical: 12,
  },
  emergencyBtnText: { fontSize: 14, fontWeight: "700" },
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.55)",
    alignItems: "center",
    justifyContent: "center",
    padding: 20,
  },
  modalCard: {
    width: "100%",
    borderRadius: RADII.lg,
    borderWidth: 1,
    padding: 20,
    alignItems: "center",
    gap: 12,
  },
  modalTitle: { fontSize: 18, fontWeight: "800", textAlign: "center" },
  modalDesc: { fontSize: 13, textAlign: "center", lineHeight: 19 },
  countdownPill: {
    borderWidth: 1.5,
    borderRadius: RADII.pill,
    paddingHorizontal: 22,
    paddingVertical: 10,
    marginVertical: 4,
  },
  countdownNumber: { fontSize: 20, fontWeight: "800" },
  confirmEmergencyBtn: {
    width: "100%",
    borderRadius: RADII.md,
    paddingVertical: 13,
    alignItems: "center",
  },
  confirmEmergencyText: { color: "#FFFFFF", fontSize: 14, fontWeight: "700" },
  cancelLink: { paddingVertical: 6 },
  cancelText: { fontSize: 13, fontWeight: "600" },
});
