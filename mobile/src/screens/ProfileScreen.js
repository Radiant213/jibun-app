import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import HealthConnectCard from "../components/HealthConnectCard";
import JibunLogo from "../components/JibunLogo";
import { useAuth } from "../lib/AuthContext";
import { getShieldStatus } from "../lib/jibunShield";
import {
  DEFAULT_REMINDERS,
  getReminderPrefs,
  sendTestNotification,
  setAllRemindersEnabled,
  setReminderEnabled,
} from "../lib/notifications";
import { useTheme } from "../lib/ThemeContext";
import { RADII } from "../theme";

export default function ProfileScreen({ navigation }) {
  const { colors, isDark, toggleTheme } = useTheme();
  const { user, refreshUser, logout } = useAuth();

  const [reminderPrefs, setReminderPrefs] = useState({
    after_pkl: false,
    home_reset: false,
    weekend_anchor: false,
  });
  const [shieldInfo, setShieldInfo] = useState(null);
  const [syncRefreshKey, setSyncRefreshKey] = useState(0);
  const [busyReminderId, setBusyReminderId] = useState(null);
  const [testingNotif, setTestingNotif] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const loadPrefs = useCallback(async () => {
    const [prefs, shield] = await Promise.all([
      getReminderPrefs(),
      getShieldStatus().catch(() => null),
    ]);
    setReminderPrefs(prefs);
    if (shield) setShieldInfo(shield);
  }, []);

  useEffect(() => {
    loadPrefs();
    const unsub = navigation?.addListener("focus", () => {
      loadPrefs();
      setSyncRefreshKey((k) => k + 1);
    });
    return unsub;
  }, [loadPrefs, navigation]);

  async function onRefresh() {
    setRefreshing(true);
    try {
      await Promise.all([refreshUser(), loadPrefs()]);
      setSyncRefreshKey((k) => k + 1);
    } finally {
      setRefreshing(false);
    }
  }

  async function handleToggleReminder(id, nextValue) {
    setBusyReminderId(id);
    try {
      const updated = await setReminderEnabled(id, nextValue);
      setReminderPrefs(updated);
    } catch (err) {
      Alert.alert(
        "Gagal Mengatur Pengingat",
        err.message || "Pastikan izin notifikasi sudah diaktifkan."
      );
    } finally {
      setBusyReminderId(null);
    }
  }

  const activeCount = DEFAULT_REMINDERS.filter((item) => reminderPrefs[item.id]).length;
  const allEnabled = activeCount === DEFAULT_REMINDERS.length;

  async function handleToggleAllReminders() {
    setBusyReminderId("all");
    try {
      const updated = await setAllRemindersEnabled(!allEnabled);
      setReminderPrefs(updated);
    } catch (err) {
      Alert.alert(
        "Gagal Mengatur Pengingat",
        err.message || "Pastikan izin notifikasi sudah diaktifkan."
      );
    } finally {
      setBusyReminderId(null);
    }
  }

  async function handleTestNotification() {
    setTestingNotif(true);
    try {
      await sendTestNotification();
      Alert.alert(
        "Tes Notifikasi Terjadwal",
        "Notifikasi akan muncul dan berbunyi dalam 5 detik."
      );
    } catch (err) {
      Alert.alert(
        "Izin Notifikasi Diperlukan",
        err.message || "Tidak dapat menjadwalkan notifikasi."
      );
    } finally {
      setTestingNotif(false);
    }
  }

  function confirmLogout() {
    Alert.alert("Keluar Akun", "Yakin mau keluar dari Jibun di perangkat ini?", [
      { text: "Batal", style: "cancel" },
      { text: "Keluar", style: "destructive", onPress: logout },
    ]);
  }

  const displayName = user?.name || "Pengguna Jibun";
  const initial = displayName.trim().charAt(0).toUpperCase() || "J";

  return (
    <SafeAreaView
      edges={["top"]}
      style={[styles.safe, { backgroundColor: colors.bg }]}
    >
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={colors.brand}
          />
        }
      >
        <View style={styles.headerRow}>
          <View style={styles.brandRow}>
            <JibunLogo size={28} />
            <Text style={[styles.pageTitle, { color: colors.text }]}>
              Profil & Pengingat
            </Text>
          </View>
        </View>

        <View
          style={[
            styles.card,
            { backgroundColor: colors.card, borderColor: colors.border },
          ]}
        >
          <View style={styles.profileTop}>
            <View
              style={[
                styles.avatar,
                { backgroundColor: colors.surfaceSoft, borderColor: colors.brand },
              ]}
            >
              <Text style={[styles.avatarText, { color: colors.brand }]}>
                {initial}
              </Text>
            </View>
            <View style={styles.profileInfo}>
              <Text style={[styles.name, { color: colors.text }]} numberOfLines={1}>
                {displayName}
              </Text>
              <Text style={[styles.username, { color: colors.brand }]} numberOfLines={1}>
                {user?.username ? `@${user.username}` : "Belum mengatur @username"}
              </Text>
              {user?.email ? (
                <Text
                  style={[styles.email, { color: colors.textMuted }]}
                  numberOfLines={1}
                >
                  {user.email}
                </Text>
              ) : null}
            </View>
          </View>

          <View style={[styles.statsRow, { borderTopColor: colors.border }]}>
            <View style={styles.statBox}>
              <Text style={[styles.statValue, { color: colors.coral }]}>
                {user?.current_streak ?? 0} hari
              </Text>
              <Text style={[styles.statLabel, { color: colors.textMuted }]}>
                Streak Aktif
              </Text>
            </View>
            <View style={[styles.statDivider, { backgroundColor: colors.border }]} />
            <View style={styles.statBox}>
              <Text style={[styles.statValue, { color: colors.amber }]}>
                {user?.total_xp ?? 0} XP
              </Text>
              <Text style={[styles.statLabel, { color: colors.textMuted }]}>
                Total XP
              </Text>
            </View>
            <View style={[styles.statDivider, { backgroundColor: colors.border }]} />
            <View style={styles.statBox}>
              <Text style={[styles.statValue, { color: colors.leaf }]}>
                {user?.longest_streak ?? 0} hari
              </Text>
              <Text style={[styles.statLabel, { color: colors.textMuted }]}>
                Rekor Streak
              </Text>
            </View>
          </View>
        </View>

        <View
          style={[
            styles.card,
            { backgroundColor: colors.card, borderColor: colors.border },
          ]}
        >
          <View style={styles.reminderHeader}>
            <View style={styles.settingLeft}>
              <Ionicons name="shield-half" size={20} color={colors.brand} />
              <View style={styles.settingTextWrap}>
                <Text style={[styles.sectionTitle, { color: colors.text }]}>
                  YouTube & Jam Tidur Shield
                </Text>
                <Text style={[styles.rowSub, { color: colors.textMuted }]}>
                  {shieldInfo
                    ? `Shorts ${shieldInfo.settings.blockShorts ? "diblokir" : "bebas"} • Jam tidur ${shieldInfo.settings.bedtimeEnabled ? `${shieldInfo.settings.bedtimeStart}–${shieldInfo.settings.bedtimeEnd}` : "mati"}`
                    : "Blokir Shorts, kuota harian, & mode jam tidur"}
                </Text>
              </View>
            </View>
          </View>

          {shieldInfo && (
            <View style={styles.shieldStatusRow}>
              <Text style={[styles.rowSub, { color: colors.textMuted }]}>
                YouTube hari ini:{" "}
                <Text style={{ color: colors.text, fontWeight: "700" }}>
                  {shieldInfo.todayYoutubeMinutes}/{shieldInfo.settings.dailyQuotaMinutes} mnt
                </Text>
              </Text>
              <Text
                style={[
                  styles.shieldPill,
                  {
                    color: shieldInfo.accessibilityEnabled ? colors.leaf : colors.amber,
                    backgroundColor: shieldInfo.accessibilityEnabled
                      ? `${colors.leaf}20`
                      : `${colors.amber}22`,
                  },
                ]}
              >
                {shieldInfo.accessibilityEnabled ? "Shield Aktif" : "Butuh Izin"}
              </Text>
            </View>
          )}

          <Pressable
            onPress={() => navigation?.navigate("YoutubeShield")}
            style={({ pressed }) => [
              styles.shieldNavBtn,
              {
                backgroundColor: colors.surfaceSoft,
                borderColor: colors.border,
                opacity: pressed ? 0.8 : 1,
              },
            ]}
          >
            <Text style={[styles.shieldNavText, { color: colors.brand }]}>
              Kelola YouTube & Jam Tidur Shield
            </Text>
            <Ionicons name="chevron-forward" size={16} color={colors.brand} />
          </Pressable>
        </View>

        <HealthConnectCard onSynced={refreshUser} refreshKey={syncRefreshKey} />

        <View
          style={[
            styles.card,
            { backgroundColor: colors.card, borderColor: colors.border },
          ]}
        >
          <Text style={[styles.sectionTitle, { color: colors.text }]}>
            Tampilan Aplikasi
          </Text>
          <View style={styles.settingRow}>
            <View style={styles.settingLeft}>
              <Ionicons
                name={isDark ? "moon" : "sunny"}
                size={20}
                color={isDark ? colors.amber : colors.coral}
              />
              <View style={styles.settingTextWrap}>
                <Text style={[styles.rowTitle, { color: colors.text }]}>
                  Mode Gelap (Dark Mode)
                </Text>
                <Text style={[styles.rowSub, { color: colors.textMuted }]}>
                  {isDark ? "Tema malam hangat aktif" : "Tema Japanese Sunset terang"}
                </Text>
              </View>
            </View>
            <Switch
              value={isDark}
              onValueChange={toggleTheme}
              trackColor={{ false: colors.border, true: colors.brand }}
              thumbColor="#FFFFFF"
            />
          </View>
        </View>

        <View
          style={[
            styles.card,
            { backgroundColor: colors.card, borderColor: colors.border },
          ]}
        >
          <View style={styles.reminderHeader}>
            <View style={styles.reminderHeaderText}>
              <Text style={[styles.sectionTitle, { color: colors.text }]}>
                Pengingat Rutin Android
              </Text>
              <Text style={[styles.rowSub, { color: colors.textMuted }]}>
                Jadwal lokal otomatis ({activeCount}/{DEFAULT_REMINDERS.length} aktif)
              </Text>
            </View>
            <Pressable
              onPress={handleToggleAllReminders}
              disabled={busyReminderId !== null}
              style={({ pressed }) => [
                styles.pillBtn,
                {
                  backgroundColor: colors.surfaceSoft,
                  borderColor: colors.border,
                  opacity: pressed ? 0.75 : 1,
                },
              ]}
            >
              <Text style={[styles.pillBtnText, { color: colors.brand }]}>
                {allEnabled ? "Matikan Semua" : "Aktifkan Semua"}
              </Text>
            </Pressable>
          </View>

          {DEFAULT_REMINDERS.map((item, idx) => {
            const enabled = Boolean(reminderPrefs[item.id]);
            const isBusy = busyReminderId === item.id || busyReminderId === "all";
            return (
              <View
                key={item.id}
                style={[
                  styles.reminderRow,
                  idx > 0 && { borderTopWidth: 1, borderTopColor: colors.border },
                ]}
              >
                <View style={styles.settingTextWrap}>
                  <Text style={[styles.rowTitle, { color: colors.text }]}>
                    {item.title}
                  </Text>
                  <Text style={[styles.rowSub, { color: colors.textMuted }]}>
                    {item.scheduleLabel}
                  </Text>
                </View>
                {isBusy ? (
                  <ActivityIndicator size="small" color={colors.brand} />
                ) : (
                  <Switch
                    value={enabled}
                    onValueChange={(val) => handleToggleReminder(item.id, val)}
                    trackColor={{ false: colors.border, true: colors.brand }}
                    thumbColor="#FFFFFF"
                  />
                )}
              </View>
            );
          })}

          <Pressable
            onPress={handleTestNotification}
            disabled={testingNotif}
            style={({ pressed }) => [
              styles.testBtn,
              {
                backgroundColor: colors.brand,
                opacity: pressed || testingNotif ? 0.8 : 1,
              },
            ]}
          >
            <Ionicons name="notifications-outline" size={18} color="#FFFFFF" />
            <Text style={styles.testBtnText}>
              {testingNotif
                ? "Menjadwalkan..."
                : "Tes Notifikasi Sekarang (5 detik)"}
            </Text>
          </Pressable>
        </View>

        <Pressable
          onPress={confirmLogout}
          style={({ pressed }) => [
            styles.logoutBtn,
            {
              borderColor: colors.danger,
              backgroundColor: colors.card,
              opacity: pressed ? 0.75 : 1,
            },
          ]}
        >
          <Ionicons name="log-out-outline" size={20} color={colors.danger} />
          <Text style={[styles.logoutText, { color: colors.danger }]}>
            Keluar dari Akun
          </Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
  },
  content: {
    padding: 16,
    paddingBottom: 32,
    gap: 14,
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 2,
  },
  brandRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  pageTitle: {
    fontSize: 22,
    fontWeight: "700",
  },
  card: {
    borderRadius: RADII.lg,
    borderWidth: 1,
    padding: 16,
    gap: 12,
  },
  profileTop: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
  },
  avatar: {
    width: 54,
    height: 54,
    borderRadius: 27,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: {
    fontSize: 22,
    fontWeight: "800",
  },
  profileInfo: {
    flex: 1,
    gap: 2,
  },
  name: {
    fontSize: 18,
    fontWeight: "700",
  },
  username: {
    fontSize: 14,
    fontWeight: "600",
  },
  email: {
    fontSize: 12,
  },
  statsRow: {
    flexDirection: "row",
    alignItems: "center",
    borderTopWidth: 1,
    paddingTop: 12,
  },
  statBox: {
    flex: 1,
    alignItems: "center",
    gap: 2,
  },
  statDivider: {
    width: 1,
    height: 28,
  },
  statValue: {
    fontSize: 15,
    fontWeight: "700",
  },
  statLabel: {
    fontSize: 11,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: "700",
  },
  settingRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  settingLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    flex: 1,
  },
  settingTextWrap: {
    flex: 1,
    gap: 2,
  },
  rowTitle: {
    fontSize: 15,
    fontWeight: "600",
  },
  rowSub: {
    fontSize: 12,
  },
  reminderHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  reminderHeaderText: {
    flex: 1,
    gap: 2,
  },
  pillBtn: {
    borderWidth: 1,
    borderRadius: RADII.pill,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  pillBtnText: {
    fontSize: 12,
    fontWeight: "700",
  },
  shieldStatusRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  shieldPill: {
    fontSize: 11,
    fontWeight: "700",
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: RADII.pill,
  },
  shieldNavBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    borderWidth: 1,
    borderRadius: RADII.md,
    paddingVertical: 11,
  },
  shieldNavText: {
    fontSize: 13,
    fontWeight: "700",
  },
  reminderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    paddingTop: 12,
  },
  testBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    borderRadius: RADII.md,
    paddingVertical: 12,
    marginTop: 4,
  },
  testBtnText: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "700",
  },
  logoutBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    borderRadius: RADII.md,
    borderWidth: 1,
    paddingVertical: 14,
  },
  logoutText: {
    fontSize: 15,
    fontWeight: "700",
  },
});
