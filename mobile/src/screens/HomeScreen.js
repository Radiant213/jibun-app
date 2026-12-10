import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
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
import CustomBottomSheet from "../components/CustomBottomSheet";
import CustomPickerModal, { PickerField } from "../components/CustomPickerModal";
import GradientButton from "../components/GradientButton";
import JibunLogo from "../components/JibunLogo";
import SurfaceCard from "../components/SurfaceCard";
import UserAvatar from "../components/UserAvatar";
import {
  createHabit,
  createHomeReset,
  createProtocol,
  deleteHabit,
  deleteHomeReset,
  deleteProtocol,
  fetchHabits,
  fetchHealthSummary,
  fetchHomeResets,
  fetchProtocols,
  toggleHabitCheckin,
  toggleHomeReset,
  toggleProtocol,
} from "../lib/api";
import { useAuth } from "../lib/AuthContext";
import { formatMinutesReadable, formatTodayHeader } from "../lib/format";
import { getLastHealthSync, syncAllTelemetry } from "../lib/healthSync";
import {
  getQuotaSchedule,
  getTodayYoutubeMinutes,
  isWeekendToday,
  markAlarmCompletedToday,
} from "../lib/jibunShield";
import { useTheme } from "../lib/ThemeContext";
import { FONTS, RADII, SUNSET_GRADIENT } from "../theme";

const HABIT_CATEGORIES = [
  { label: "Kesehatan", value: "Kesehatan", dotColor: "#10B981" },
  { label: "Fokus", value: "Fokus", dotColor: "#F0544F" },
  { label: "Produktivitas", value: "Produktivitas", dotColor: "#FFB703" },
  { label: "Pengembangan", value: "Pengembangan", dotColor: "#38BDF8" },
  { label: "Keuangan", value: "Keuangan", dotColor: "#F4845F" },
];

const RESET_SCHEDULES = [
  { label: "Harian", value: "Harian" },
  { label: "Rabu & Sabtu", value: "Rabu & Sabtu" },
  { label: "Akhir Pekan", value: "Akhir Pekan" },
];

const PROTOCOL_MODES = [
  { label: "After-PKL (Senin–Jumat)", value: "weekday" },
  { label: "Weekend Anchor (Sabtu–Minggu)", value: "weekend" },
];

const DEFAULT_HOME_RESET_TEMPLATES = [
  { title: "Cuci alat makan setelah makan", schedule_label: "Harian" },
  { title: "Masukkan baju kotor ke keranjang / jadwal cuci", schedule_label: "Rabu & Sabtu" },
  { title: "Bereskan meja & kamar 5 menit", schedule_label: "Harian" },
];

export default function HomeScreen({ navigation }) {
  const isFocused = useIsFocused();
  const { colors } = useTheme();
  const { user, refreshUser } = useAuth();

  const [protocols, setProtocols] = useState({
    today_mode: "weekday",
    play_unlocked: false,
    mandatory_total: 0,
    mandatory_done: 0,
    items: [],
  });
  const [homeResets, setHomeResets] = useState([]);
  const [habits, setHabits] = useState([]);
  const [telemetry, setTelemetry] = useState({
    sleepHours: 0,
    steps: 0,
    workoutMinutes: 0,
    heartRateAvg: null,
    youtubeMinutes: 0,
    activeQuota: 60,
  });

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [xpBanner, setXpBanner] = useState("");
  const [error, setError] = useState("");

  // Modal sheet state ("protocol" | "reset" | "habit" | null)
  const [sheetType, setSheetType] = useState(null);
  const [saving, setSaving] = useState(false);
  const [titleInput, setTitleInput] = useState("");
  const [protocolMode, setProtocolMode] = useState("weekday");
  const [protocolMandatory, setProtocolMandatory] = useState(true);
  const [resetSchedule, setResetSchedule] = useState("Harian");
  const [habitCategory, setHabitCategory] = useState("Kesehatan");
  const [pickerType, setPickerType] = useState(null);

  const flashXp = (label) => {
    setXpBanner(label);
    setTimeout(() => setXpBanner(""), 2200);
  };

  const refreshTelemetrySnapshot = useCallback(async () => {
    try {
      const [healthRes, ytNative, quotas, lastSync] = await Promise.all([
        fetchHealthSummary().catch(() => null),
        getTodayYoutubeMinutes().catch(() => 0),
        getQuotaSchedule(),
        getLastHealthSync().catch(() => null),
      ]);
      const todayRow = healthRes?.today || null;
      const activeQuota = isWeekendToday() ? quotas.weekendMinutes : quotas.weekdayMinutes;
      const ytMinutes = Math.max(Number(ytNative) || 0, Number(todayRow?.youtube_minutes) || 0);

      setTelemetry({
        sleepHours: Number(todayRow?.sleep_hours) || Number(lastSync?.sleepHours) || 0,
        steps: Number(todayRow?.steps) || Number(lastSync?.steps) || 0,
        workoutMinutes: Number(todayRow?.workout_minutes) || Number(lastSync?.workoutMinutes) || 0,
        heartRateAvg: todayRow?.heart_rate_avg ?? lastSync?.heartRateAvg ?? null,
        youtubeMinutes: ytMinutes,
        activeQuota,
      });
    } catch {
      // Abaikan error minor telemetri
    }
  }, []);

  const loadAll = useCallback(
    async (isRefresh = false) => {
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      setError("");

      try {
        const [pRes, hrRes, hRes] = await Promise.all([
          fetchProtocols(),
          fetchHomeResets(),
          fetchHabits(),
        ]);
        const hrList = Array.isArray(hrRes) ? hrRes : [];
        setProtocols(pRes);
        setHomeResets(hrList);
        setHabits(Array.isArray(hRes) ? hRes : []);

        if (pRes?.play_unlocked) {
          markAlarmCompletedToday(
            pRes.today_mode === "weekend" ? "weekend_anchor" : "after_pkl"
          );
        }
        if (hrList.length > 0 && hrList.every((it) => it.completed_today)) {
          markAlarmCompletedToday("home_reset");
        }

        if (isRefresh) {
          await syncAllTelemetry({ force: false });
        }
        await Promise.all([refreshTelemetrySnapshot(), refreshUser()]);
      } catch (err) {
        setError(err.message || "Gagal memuat data hari ini.");
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [refreshTelemetrySnapshot, refreshUser]
  );

  useEffect(() => {
    loadAll(false);
  }, [loadAll]);

  // Auto-refresh telemetri & durasi YouTube setiap 15 detik selama Tab Hari Ini dibuka.
  useEffect(() => {
    if (!isFocused) return undefined;
    const timer = setInterval(async () => {
      await syncAllTelemetry({ force: false });
      await refreshTelemetrySnapshot();
    }, 15_000);
    return () => clearInterval(timer);
  }, [isFocused, refreshTelemetrySnapshot]);

  const handleToggleProtocol = async (item) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    try {
      const res = await toggleProtocol(item.id);
      const [pRes] = await Promise.all([fetchProtocols(), refreshUser()]);
      setProtocols(pRes);
      if (res?.completed_today) {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
        flashXp("+10 XP • Protokol selesai!");
      }
      if (pRes?.play_unlocked) {
        markAlarmCompletedToday(
          pRes.today_mode === "weekend" ? "weekend_anchor" : "after_pkl"
        );
      }
    } catch (err) {
      setError(err.message || "Gagal memperbarui protokol.");
    }
  };

  const handleToggleHomeReset = async (item) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    try {
      const res = await toggleHomeReset(item.id);
      setHomeResets((prev) => {
        const next = prev.map((it) =>
          it.id === item.id ? { ...it, completed_today: res.completed_today } : it
        );
        if (next.length > 0 && next.every((it) => it.completed_today)) {
          markAlarmCompletedToday("home_reset");
        }
        return next;
      });
      if (res?.completed_today) {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
        flashXp("+10 XP • Home Reset beres!");
      }
      await refreshUser();
    } catch (err) {
      setError(err.message || "Gagal memperbarui Home Reset.");
    }
  };

  const handleToggleHabit = async (item) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    try {
      const res = await toggleHabitCheckin(item.id);
      setHabits((prev) =>
        prev.map((h) => (h.id === item.id ? { ...h, completed_today: res.checked_in } : h))
      );
      if (res?.checked_in) {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
        flashXp("+15 XP • Habit tercatat!");
      }
      await refreshUser();
    } catch (err) {
      setError(err.message || "Gagal check-in habit.");
    }
  };

  const confirmDelete = (label, onConfirm) => {
    Alert.alert("Hapus Item", `Yakin ingin menghapus "${label}"?`, [
      { text: "Batal", style: "cancel" },
      { text: "Hapus", style: "destructive", onPress: onConfirm },
    ]);
  };

  const openAddSheet = (type) => {
    setTitleInput("");
    setProtocolMode(protocols.today_mode || "weekday");
    setProtocolMandatory(true);
    setResetSchedule("Harian");
    setHabitCategory("Kesehatan");
    setSheetType(type);
  };

  const handleCreateItem = async () => {
    const cleanTitle = titleInput.trim();
    if (!cleanTitle) {
      Alert.alert("Judul Kosong", "Isi nama item terlebih dahulu.");
      return;
    }

    setSaving(true);
    try {
      if (sheetType === "protocol") {
        await createProtocol({
          mode: protocolMode,
          title: cleanTitle,
          is_mandatory: protocolMandatory,
          sort_order: (protocols.items?.length || 0) + 1,
        });
      } else if (sheetType === "reset") {
        await createHomeReset({
          title: cleanTitle,
          schedule_label: resetSchedule,
        });
      } else if (sheetType === "habit") {
        await createHabit({
          title: cleanTitle,
          category: habitCategory,
          target_frequency: 1,
        });
      }
      setSheetType(null);
      await loadAll(false);
    } catch (err) {
      Alert.alert("Gagal Menambahkan", err.message || "Coba lagi.");
    } finally {
      setSaving(false);
    }
  };

  const handleSeedHomeResetDefaults = async () => {
    setSaving(true);
    try {
      await Promise.all(DEFAULT_HOME_RESET_TEMPLATES.map((tpl) => createHomeReset(tpl)));
      await loadAll(false);
    } catch (err) {
      Alert.alert("Gagal Mengisi Template", err.message || "Coba lagi.");
    } finally {
      setSaving(false);
    }
  };

  const todayProtocols = (protocols.items || []).filter(
    (it) => it.mode === protocols.today_mode
  );
  const protocolTitle =
    protocols.today_mode === "weekend" ? "Weekend Anchor" : "After-PKL Protocol";

  const ytQuota = Math.max(1, telemetry.activeQuota || 60);
  const ytPct = Math.min(100, Math.round((telemetry.youtubeMinutes / ytQuota) * 100));

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.bg }]} edges={["top"]}>
      <ScrollView
        contentContainerStyle={styles.container}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => loadAll(true)}
            tintColor={colors.brand}
            colors={[colors.brand]}
          />
        }
      >
        {/* Header Modern */}
        <View style={styles.headerRow}>
          <Pressable
            onPress={() => navigation?.navigate("Menu", { screen: "Profile" })}
            style={({ pressed }) => [styles.headerLeft, { opacity: pressed ? 0.8 : 1 }]}
          >
            <View style={[styles.avatarRing, { borderColor: `${colors.brand}55` }]}>
              <UserAvatar
                name={user?.name || "Teman"}
                avatarUrl={user?.avatar_url}
                size={40}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.greeting, { color: colors.text }]} numberOfLines={1}>
                Halo, {user?.name || "Teman"}
              </Text>
              <View style={styles.dateBrandRow}>
                <JibunLogo size={13} />
                <Text style={[styles.dateText, { color: colors.textMuted }]} numberOfLines={1}>
                  {formatTodayHeader()}
                </Text>
              </View>
            </View>
          </Pressable>

          <View style={styles.badgesRow}>
            <View style={[styles.pill, { backgroundColor: `${colors.amber}24` }]}>
              <Ionicons name="flame" size={14} color={colors.amber} />
              <Text style={[styles.pillText, { color: colors.text }]}>
                {user?.current_streak ?? 0}h
              </Text>
            </View>
            <LinearGradient
              colors={SUNSET_GRADIENT}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={styles.xpGradientPill}
            >
              <Ionicons name="flash" size={13} color="#FFFFFF" />
              <Text style={styles.xpGradientText}>{user?.total_xp ?? 0} XP</Text>
            </LinearGradient>
          </View>
        </View>

        {!!xpBanner && (
          <LinearGradient
            colors={SUNSET_GRADIENT}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={styles.xpToast}
          >
            <Ionicons name="sparkles" size={16} color="#FFFFFF" />
            <Text style={styles.xpToastText}>{xpBanner}</Text>
          </LinearGradient>
        )}

        {!!error && (
          <View style={[styles.errorBox, { backgroundColor: `${colors.danger}18` }]}>
            <Text style={[styles.errorText, { color: colors.danger }]}>{error}</Text>
          </View>
        )}

        {loading && !refreshing ? (
          <ActivityIndicator size="large" color={colors.brand} style={{ marginTop: 48 }} />
        ) : (
          <>
            {/* Ringkasan Telemetri Hari Ini */}
            <SurfaceCard>
              <View style={styles.sectionHeader}>
                <View>
                  <Text style={[styles.cardTitle, { color: colors.text }]}>
                    Telemetri Hari Ini
                  </Text>
                  <Text style={[styles.cardSub, { color: colors.textMuted }]}>
                    Auto-sinkron Health Connect & YouTube
                  </Text>
                </View>
                <Pressable
                  onPress={() => navigation?.navigate("Menu", { screen: "HealthWorkout" })}
                  style={[styles.miniLink, { backgroundColor: colors.surfaceSoft }]}
                >
                  <Text style={[styles.miniLinkText, { color: colors.brand }]}>Detail →</Text>
                </Pressable>
              </View>

              <View style={styles.telemetryGrid}>
                <MetricTile
                  icon="moon-outline"
                  label="Tidur"
                  value={telemetry.sleepHours > 0 ? `${telemetry.sleepHours} jam` : "—"}
                  color={colors.sky}
                  colors={colors}
                />
                <MetricTile
                  icon="footsteps-outline"
                  label="Langkah"
                  value={
                    telemetry.steps > 0 ? telemetry.steps.toLocaleString("id-ID") : "—"
                  }
                  color={colors.leaf}
                  colors={colors}
                />
                <MetricTile
                  icon="barbell-outline"
                  label="Workout"
                  value={telemetry.workoutMinutes > 0 ? `${telemetry.workoutMinutes} mnt` : "—"}
                  color={colors.coral}
                  colors={colors}
                />
                <MetricTile
                  icon="heart-outline"
                  label="Detak Jantung"
                  value={telemetry.heartRateAvg ? `${telemetry.heartRateAvg} bpm` : "—"}
                  color={colors.danger}
                  colors={colors}
                />
              </View>

              <View style={[styles.ytBox, { backgroundColor: colors.bg, borderColor: colors.border }]}>
                <View style={styles.ytTopRow}>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                    <Ionicons name="logo-youtube" size={16} color={colors.brand} />
                    <Text style={[styles.ytLabel, { color: colors.text }]}>
                      YouTube Hari Ini
                    </Text>
                  </View>
                  <Text style={[styles.ytCount, { color: ytPct >= 90 ? colors.danger : colors.brand }]}>
                    {formatMinutesReadable(telemetry.youtubeMinutes)} / {ytQuota} mnt ({ytPct}%)
                  </Text>
                </View>
                <View style={[styles.ytTrack, { backgroundColor: colors.surfaceSoft }]}>
                  <LinearGradient
                    colors={SUNSET_GRADIENT}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 0 }}
                    style={[styles.ytFill, { width: `${Math.max(ytPct, telemetry.youtubeMinutes > 0 ? 4 : 0)}%` }]}
                  />
                </View>
              </View>
            </SurfaceCard>

            {/* Daily Protocol + Free Time Unlock */}
            <SurfaceCard>
              <View style={styles.sectionHeader}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.cardTitle, { color: colors.text }]}>{protocolTitle}</Text>
                  <Text style={[styles.cardSub, { color: colors.textMuted }]}>
                    {protocols.today_mode === "weekend"
                      ? "Mode Akhir Pekan • +10 XP"
                      : "Mode Senin–Jumat • +10 XP"}
                  </Text>
                </View>
                <Pressable
                  onPress={() => openAddSheet("protocol")}
                  style={[styles.addChip, { backgroundColor: `${colors.brand}1A` }]}
                >
                  <Ionicons name="add" size={15} color={colors.brand} />
                  <Text style={[styles.addChipText, { color: colors.brand }]}>Tambah</Text>
                </Pressable>
              </View>

              {protocols.play_unlocked ? (
                <LinearGradient
                  colors={["rgba(16,185,129,0.22)", "rgba(255,183,3,0.16)"]}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={[styles.unlockBanner, { borderColor: `${colors.leaf}66` }]}
                >
                  <Ionicons name="game-controller" size={18} color={colors.leaf} />
                  <Text style={[styles.unlockText, { color: colors.leaf }]}>
                    Free Time / Gaming Terbuka! Semua misi wajib hari ini selesai.
                  </Text>
                </LinearGradient>
              ) : (
                <View
                  style={[
                    styles.unlockBanner,
                    { backgroundColor: `${colors.amber}16`, borderColor: `${colors.amber}55` },
                  ]}
                >
                  <Ionicons name="lock-closed" size={16} color={colors.amber} />
                  <Text style={[styles.unlockText, { color: colors.text }]}>
                    Free Time terkunci ({protocols.mandatory_done}/{protocols.mandatory_total} wajib)
                  </Text>
                </View>
              )}

              {todayProtocols.length === 0 ? (
                <Text style={[styles.emptyText, { color: colors.textMuted }]}>
                  Belum ada item protokol untuk mode ini. Tap "+ Tambah" di atas.
                </Text>
              ) : (
                todayProtocols.map((it) => (
                  <CheckRow
                    key={it.id}
                    label={it.title}
                    tag={it.is_mandatory ? "Wajib" : "Opsional"}
                    checked={it.completed_today}
                    onPress={() => handleToggleProtocol(it)}
                    onDelete={() =>
                      confirmDelete(it.title, async () => {
                        await deleteProtocol(it.id);
                        loadAll(false);
                      })
                    }
                    colors={colors}
                  />
                ))
              )}
            </SurfaceCard>

            {/* Home Reset */}
            <SurfaceCard>
              <View style={styles.sectionHeader}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.cardTitle, { color: colors.text }]}>Home Reset</Text>
                  <Text style={[styles.cardSub, { color: colors.textMuted }]}>
                    Micro-chores harian • +10 XP
                  </Text>
                </View>
                <Pressable
                  onPress={() => openAddSheet("reset")}
                  style={[styles.addChip, { backgroundColor: `${colors.brand}1A` }]}
                >
                  <Ionicons name="add" size={15} color={colors.brand} />
                  <Text style={[styles.addChipText, { color: colors.brand }]}>Tambah</Text>
                </Pressable>
              </View>

              {homeResets.length === 0 ? (
                <View style={{ gap: 10 }}>
                  <Text style={[styles.emptyText, { color: colors.textMuted }]}>
                    Belum ada daftar Home Reset.
                  </Text>
                  <GradientButton
                    small
                    title="Isi 3 Template Default"
                    icon="sparkles"
                    loading={saving}
                    onPress={handleSeedHomeResetDefaults}
                  />
                </View>
              ) : (
                homeResets.map((it) => (
                  <CheckRow
                    key={it.id}
                    label={it.title}
                    tag={it.schedule_label}
                    checked={it.completed_today}
                    onPress={() => handleToggleHomeReset(it)}
                    onDelete={() =>
                      confirmDelete(it.title, async () => {
                        await deleteHomeReset(it.id);
                        loadAll(false);
                      })
                    }
                    colors={colors}
                  />
                ))
              )}
            </SurfaceCard>

            {/* Habits Hari Ini */}
            <SurfaceCard>
              <View style={styles.sectionHeader}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.cardTitle, { color: colors.text }]}>Habits Hari Ini</Text>
                  <Text style={[styles.cardSub, { color: colors.textMuted }]}>
                    Konsistensi harian • +15 XP
                  </Text>
                </View>
                <Pressable
                  onPress={() => openAddSheet("habit")}
                  style={[styles.addChip, { backgroundColor: `${colors.brand}1A` }]}
                >
                  <Ionicons name="add" size={15} color={colors.brand} />
                  <Text style={[styles.addChipText, { color: colors.brand }]}>Tambah</Text>
                </Pressable>
              </View>

              {habits.length === 0 ? (
                <Text style={[styles.emptyText, { color: colors.textMuted }]}>
                  Belum ada habit terdaftar. Tap "+ Tambah" untuk mulai.
                </Text>
              ) : (
                habits.map((h) => (
                  <CheckRow
                    key={h.id}
                    label={h.title}
                    tag={h.category}
                    checked={h.completed_today}
                    onPress={() => handleToggleHabit(h)}
                    onDelete={() =>
                      confirmDelete(h.title, async () => {
                        await deleteHabit(h.id);
                        loadAll(false);
                      })
                    }
                    colors={colors}
                  />
                ))
              )}
            </SurfaceCard>
          </>
        )}
      </ScrollView>

      {/* Bottom Sheet Tambah Item Hari Ini */}
      <CustomBottomSheet
        visible={Boolean(sheetType)}
        onClose={() => setSheetType(null)}
        title={
          sheetType === "protocol"
            ? "Tambah Protokol Harian"
            : sheetType === "reset"
              ? "Tambah Home Reset"
              : "Tambah Habit Baru"
        }
      >
        <View style={{ gap: 6 }}>
          <Text style={[styles.inputLabel, { color: colors.textMuted }]}>Nama / Aktivitas</Text>
          <TextInput
            value={titleInput}
            onChangeText={setTitleInput}
            placeholder={
              sheetType === "protocol"
                ? "Contoh: Mandi & ganti baju rumah"
                : sheetType === "reset"
                  ? "Contoh: Cuci piring setelah makan"
                  : "Contoh: Workout 20 menit"
            }
            placeholderTextColor={colors.textMuted}
            style={[
              styles.input,
              { backgroundColor: colors.bg, borderColor: colors.border, color: colors.text },
            ]}
          />
        </View>

        {sheetType === "protocol" && (
          <>
            <PickerField
              label="Mode Jadwal"
              value={
                PROTOCOL_MODES.find((m) => m.value === protocolMode)?.label || protocolMode
              }
              onPress={() => setPickerType("protocolMode")}
            />
            <View style={styles.switchRow}>
              <Text style={[styles.switchLabel, { color: colors.text }]}>
                Wajib diselesaikan sebelum Free Time
              </Text>
              <Switch
                value={protocolMandatory}
                onValueChange={setProtocolMandatory}
                trackColor={{ false: colors.border, true: colors.brand }}
                thumbColor="#FFFFFF"
              />
            </View>
          </>
        )}

        {sheetType === "reset" && (
          <PickerField
            label="Jadwal"
            value={resetSchedule}
            onPress={() => setPickerType("resetSchedule")}
          />
        )}

        {sheetType === "habit" && (
          <PickerField
            label="Kategori"
            value={habitCategory}
            onPress={() => setPickerType("habitCategory")}
          />
        )}

        <GradientButton
          title="Simpan"
          icon="checkmark"
          loading={saving}
          onPress={handleCreateItem}
        />
      </CustomBottomSheet>

      <CustomPickerModal
        visible={pickerType === "protocolMode"}
        onClose={() => setPickerType(null)}
        title="Pilih Mode Protokol"
        options={PROTOCOL_MODES}
        selectedValue={protocolMode}
        onSelect={setProtocolMode}
      />
      <CustomPickerModal
        visible={pickerType === "resetSchedule"}
        onClose={() => setPickerType(null)}
        title="Pilih Jadwal Home Reset"
        options={RESET_SCHEDULES}
        selectedValue={resetSchedule}
        onSelect={setResetSchedule}
      />
      <CustomPickerModal
        visible={pickerType === "habitCategory"}
        onClose={() => setPickerType(null)}
        title="Pilih Kategori Habit"
        options={HABIT_CATEGORIES}
        selectedValue={habitCategory}
        onSelect={setHabitCategory}
      />
    </SafeAreaView>
  );
}

function MetricTile({ icon, label, value, color, colors }) {
  return (
    <View style={[styles.metricTile, { backgroundColor: colors.bg, borderColor: colors.border }]}>
      <View style={[styles.metricIcon, { backgroundColor: `${color}1D` }]}>
        <Ionicons name={icon} size={16} color={color} />
      </View>
      <Text style={[styles.metricVal, { color: colors.text }]} numberOfLines={1}>
        {value}
      </Text>
      <Text style={[styles.metricLabel, { color: colors.textMuted }]}>{label}</Text>
    </View>
  );
}

function CheckRow({ label, tag, checked, onPress, onDelete, colors }) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.row,
        {
          backgroundColor: checked ? `${colors.leaf}14` : colors.bg,
          borderColor: checked ? `${colors.leaf}55` : colors.border,
          opacity: pressed ? 0.85 : 1,
        },
      ]}
    >
      <View
        style={[
          styles.checkbox,
          {
            backgroundColor: checked ? colors.leaf : "transparent",
            borderColor: checked ? colors.leaf : colors.textMuted,
          },
        ]}
      >
        {checked && <Ionicons name="checkmark" size={14} color="#FFFFFF" />}
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text
          style={[
            styles.rowLabel,
            {
              color: checked ? colors.textMuted : colors.text,
              textDecorationLine: checked ? "line-through" : "none",
            },
          ]}
        >
          {label}
        </Text>
      </View>
      {tag ? (
        <View style={[styles.tagPill, { backgroundColor: `${colors.coral}1F` }]}>
          <Text style={[styles.tagText, { color: colors.brand }]}>{tag}</Text>
        </View>
      ) : null}
      {onDelete ? (
        <Pressable onPress={onDelete} hitSlop={8} style={{ padding: 2 }}>
          <Ionicons name="trash-outline" size={16} color={colors.textMuted} />
        </Pressable>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  container: { padding: 16, paddingBottom: 32, gap: 16 },
  headerRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 },
  headerLeft: { flexDirection: "row", alignItems: "center", gap: 10, flex: 1 },
  avatarRing: { width: 44, height: 44, borderRadius: 22, borderWidth: 1.5, alignItems: "center", justifyContent: "center" },
  greeting: { fontFamily: FONTS.extrabold, fontSize: 18, includeFontPadding: false },
  dateBrandRow: { flexDirection: "row", alignItems: "center", gap: 5, marginTop: 2 },
  dateText: { fontFamily: FONTS.medium, fontSize: 12, includeFontPadding: false },
  badgesRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  pill: { minHeight: 28, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 4, paddingHorizontal: 10, paddingVertical: 5, borderRadius: RADII.pill },
  pillText: { fontFamily: FONTS.bold, fontSize: 12, lineHeight: 15, includeFontPadding: false, textAlignVertical: "center" },
  xpGradientPill: { minHeight: 28, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 4, paddingHorizontal: 10, paddingVertical: 5, borderRadius: RADII.pill },
  xpGradientText: { fontFamily: FONTS.extrabold, fontSize: 12, lineHeight: 15, color: "#FFFFFF", includeFontPadding: false, textAlignVertical: "center" },
  xpToast: { minHeight: 40, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, paddingVertical: 9, paddingHorizontal: 14, borderRadius: RADII.md },
  xpToastText: { fontFamily: FONTS.bold, color: "#FFFFFF", fontSize: 13, lineHeight: 17, includeFontPadding: false, textAlignVertical: "center" },
  errorBox: { borderRadius: RADII.md, padding: 12 },
  errorText: { fontFamily: FONTS.semibold, fontSize: 13, includeFontPadding: false },
  sectionHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 },
  cardTitle: { fontFamily: FONTS.bold, fontSize: 17, includeFontPadding: false },
  cardSub: { fontFamily: FONTS.regular, fontSize: 12, marginTop: 1, includeFontPadding: false },
  miniLink: { minHeight: 28, paddingHorizontal: 11, paddingVertical: 5, borderRadius: RADII.pill, alignItems: "center", justifyContent: "center" },
  miniLinkText: { fontFamily: FONTS.bold, fontSize: 12, lineHeight: 15, includeFontPadding: false, textAlignVertical: "center" },
  telemetryGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  metricTile: { width: "48.6%", borderWidth: 1, borderRadius: RADII.md, padding: 11, gap: 4 },
  metricIcon: { width: 28, height: 28, borderRadius: 14, alignItems: "center", justifyContent: "center", marginBottom: 2 },
  metricVal: { fontFamily: FONTS.extrabold, fontSize: 15, includeFontPadding: false },
  metricLabel: { fontFamily: FONTS.medium, fontSize: 11, includeFontPadding: false },
  ytBox: { borderWidth: 1, borderRadius: RADII.md, padding: 12, gap: 8 },
  ytTopRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  ytLabel: { fontFamily: FONTS.semibold, fontSize: 13, includeFontPadding: false },
  ytCount: { fontFamily: FONTS.bold, fontSize: 12, includeFontPadding: false },
  ytTrack: { height: 8, borderRadius: RADII.pill, overflow: "hidden" },
  ytFill: { height: "100%", borderRadius: RADII.pill },
  addChip: { minHeight: 30, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 4, paddingHorizontal: 11, paddingVertical: 6, borderRadius: RADII.pill },
  addChipText: { fontFamily: FONTS.bold, fontSize: 12, lineHeight: 15, includeFontPadding: false, textAlignVertical: "center" },
  unlockBanner: { flexDirection: "row", alignItems: "center", gap: 8, padding: 11, borderRadius: RADII.md, borderWidth: 1 },
  unlockText: { fontFamily: FONTS.semibold, fontSize: 12, flex: 1, lineHeight: 17, includeFontPadding: false },
  emptyText: { fontFamily: FONTS.regular, fontSize: 13, fontStyle: "italic", paddingVertical: 4, includeFontPadding: false },
  row: { flexDirection: "row", alignItems: "center", gap: 10, borderWidth: 1, borderRadius: RADII.md, padding: 12 },
  checkbox: { width: 22, height: 22, borderRadius: 7, borderWidth: 1.8, alignItems: "center", justifyContent: "center" },
  rowLabel: { fontFamily: FONTS.semibold, fontSize: 14, lineHeight: 19, includeFontPadding: false },
  tagPill: { minHeight: 22, paddingHorizontal: 8, paddingVertical: 3, borderRadius: RADII.pill, alignItems: "center", justifyContent: "center" },
  tagText: { fontFamily: FONTS.bold, fontSize: 10, lineHeight: 13, includeFontPadding: false, textAlignVertical: "center" },
  inputLabel: { fontFamily: FONTS.semibold, fontSize: 12, includeFontPadding: false },
  input: { borderWidth: 1, borderRadius: RADII.md, minHeight: 46, paddingHorizontal: 14, paddingVertical: 11, fontFamily: FONTS.medium, fontSize: 14, includeFontPadding: false },
  switchRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 },
  switchLabel: { fontFamily: FONTS.medium, fontSize: 13, flex: 1, includeFontPadding: false },
});
