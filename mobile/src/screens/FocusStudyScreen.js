import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { LinearGradient } from "expo-linear-gradient";
import * as Haptics from "expo-haptics";
import { Ionicons } from "@expo/vector-icons";
import CustomBottomSheet from "../components/CustomBottomSheet";
import CustomPickerModal, { PickerField } from "../components/CustomPickerModal";
import GradientButton from "../components/GradientButton";
import ScreenHeader from "../components/ScreenHeader";
import SurfaceCard from "../components/SurfaceCard";
import {
  createFocusSession,
  deleteFocusSession,
  fetchFocusSessions,
} from "../lib/api";
import { useAuth } from "../lib/AuthContext";
import { formatShortDate } from "../lib/format";
import { useTheme } from "../lib/ThemeContext";
import { FONTS, RADII, SUNSET_GRADIENT } from "../theme";

const GENERAL_CATEGORIES = [
  { label: "Deep Work", value: "deep_work", dotColor: "#F0544F" },
  { label: "Belajar Mandiri", value: "belajar", dotColor: "#FFB703" },
  { label: "Coding / Proyek", value: "coding", dotColor: "#38BDF8" },
  { label: "Membaca", value: "membaca", dotColor: "#10B981" },
  { label: "Umum", value: "general", dotColor: "#78716C" },
];

const SNBT_CATEGORIES = [
  { label: "SNBT • TPS & Penalaran", value: "snbt_tps", dotColor: "#F0544F" },
  { label: "SNBT • Literasi Bahasa", value: "snbt_literasi", dotColor: "#FFB703" },
  { label: "SNBT • Penalaran Matematika", value: "snbt_math", dotColor: "#F4845F" },
  ...GENERAL_CATEGORIES,
];

const PRESET_MINUTES = [15, 25, 45, 60];

export default function FocusStudyScreen({ navigation }) {
  const { colors } = useTheme();
  const { user, refreshUser } = useAuth();
  const showSnbt = Boolean(user?.preferences?.show_snbt);

  const categories = useMemo(
    () => (showSnbt ? SNBT_CATEGORIES : GENERAL_CATEGORIES),
    [showSnbt]
  );

  const [sessions, setSessions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Pomodoro / timer state
  const [targetMinutes, setTargetMinutes] = useState(25);
  const [secondsLeft, setSecondsLeft] = useState(25 * 60);
  const [running, setRunning] = useState(false);
  const [topic, setTopic] = useState("");
  const [category, setCategory] = useState(categories[0].value);
  const [pickerVisible, setPickerVisible] = useState(false);
  const [manualSheetOpen, setManualSheetOpen] = useState(false);
  const [manualDuration, setManualDuration] = useState("30");
  const [saving, setSaving] = useState(false);
  const timerRef = useRef(null);

  const loadSessions = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    try {
      const list = await fetchFocusSessions();
      setSessions(Array.isArray(list) ? list : []);
    } catch (err) {
      Alert.alert("Gagal Memuat", err.message || "Coba lagi.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadSessions(false);
  }, [loadSessions]);

  const completeAndSaveSession = useCallback(
    async (minutesCompleted) => {
      setRunning(false);
      setSaving(true);
      try {
        await createFocusSession({
          topic: topic.trim() || "Sesi Fokus",
          category,
          duration_minutes: Math.max(1, Math.round(minutesCompleted)),
        });
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
        await Promise.all([loadSessions(false), refreshUser()]);
        Alert.alert("Sesi Tersimpan (+15 XP)", `${minutesCompleted} menit fokus tercatat!`);
        setSecondsLeft(targetMinutes * 60);
      } catch (err) {
        Alert.alert("Gagal Menyimpan", err.message || "Coba lagi.");
      } finally {
        setSaving(false);
      }
    },
    [topic, category, targetMinutes, loadSessions, refreshUser]
  );

  useEffect(() => {
    if (!running) return undefined;
    timerRef.current = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          clearInterval(timerRef.current);
          completeAndSaveSession(targetMinutes);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timerRef.current);
  }, [running, targetMinutes, completeAndSaveSession]);

  const handleSelectPreset = (mins) => {
    if (running) return;
    Haptics.selectionAsync().catch(() => {});
    setTargetMinutes(mins);
    setSecondsLeft(mins * 60);
  };

  const handleFinishEarly = () => {
    const elapsedSec = targetMinutes * 60 - secondsLeft;
    const minsDone = Math.max(1, Math.round(elapsedSec / 60));
    completeAndSaveSession(minsDone);
  };

  const handleSaveManual = async () => {
    const mins = parseInt(manualDuration, 10) || 25;
    setManualSheetOpen(false);
    await completeAndSaveSession(mins);
  };

  const handleDelete = (item) => {
    Alert.alert("Hapus Sesi", `Hapus catatan "${item.topic}"?`, [
      { text: "Batal", style: "cancel" },
      {
        text: "Hapus",
        style: "destructive",
        onPress: async () => {
          await deleteFocusSession(item.id);
          setSessions((prev) => prev.filter((s) => s.id !== item.id));
        },
      },
    ]);
  };

  const mm = String(Math.floor(secondsLeft / 60)).padStart(2, "0");
  const ss = String(secondsLeft % 60).padStart(2, "0");
  const categoryLabel =
    categories.find((c) => c.value === category)?.label || category;
  const totalFocusToday = sessions.reduce((acc, s) => acc + (Number(s.duration_minutes) || 0), 0);

  return (
    <SafeAreaView edges={["top"]} style={[styles.safe, { backgroundColor: colors.bg }]}>
      <ScreenHeader
        title="Fokus & Belajar"
        subtitle={showSnbt ? "Mode SNBT Aktif • +15 XP per sesi" : "Deep Work Timer • +15 XP per sesi"}
        onBack={() => navigation.goBack()}
        rightAction={
          <Pressable
            onPress={() => setManualSheetOpen(true)}
            style={[styles.headerBtn, { backgroundColor: colors.surfaceSoft }]}
          >
            <Ionicons name="add" size={20} color={colors.brand} />
          </Pressable>
        }
      />

      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => loadSessions(true)}
            tintColor={colors.brand}
          />
        }
      >
        {/* Kartu Timer Fokus */}
        <LinearGradient
          colors={SUNSET_GRADIENT}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.timerHero}
        >
          <Text style={styles.timerLabel}>
            {running ? "Fokus Berjalan..." : "Siap Deep Work"}
          </Text>
          <Text style={styles.clock}>{mm}:{ss}</Text>
          <Text style={styles.timerSub}>
            {topic.trim() || "Tentukan topik di bawah"} • {categoryLabel}
          </Text>

          <View style={styles.presetRow}>
            {PRESET_MINUTES.map((m) => (
              <Pressable
                key={m}
                disabled={running}
                onPress={() => handleSelectPreset(m)}
                style={[
                  styles.presetChip,
                  {
                    backgroundColor:
                      targetMinutes === m ? "rgba(18,17,19,0.5)" : "rgba(255,255,255,0.22)",
                    opacity: running ? 0.5 : 1,
                  },
                ]}
              >
                <Text style={styles.presetText}>{m}m</Text>
              </Pressable>
            ))}
          </View>
        </LinearGradient>

        <SurfaceCard>
          <View style={{ gap: 6 }}>
            <Text style={[styles.inputLabel, { color: colors.textMuted }]}>Topik Fokus</Text>
            <TextInput
              value={topic}
              onChangeText={setTopic}
              placeholder={
                showSnbt
                  ? "Contoh: Latihan Soal Penalaran Kuantitatif"
                  : "Contoh: Belajar Rust / Kerjakan Laporan"
              }
              placeholderTextColor={colors.textMuted}
              style={[styles.input, { backgroundColor: colors.bg, borderColor: colors.border, color: colors.text }]}
            />
          </View>

          <PickerField
            label="Kategori"
            value={categoryLabel}
            onPress={() => setPickerVisible(true)}
          />

          <View style={styles.actionRow}>
            <View style={{ flex: 1 }}>
              <GradientButton
                title={running ? "Jeda Timer" : "Mulai Fokus"}
                icon={running ? "pause" : "play"}
                onPress={() => {
                  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
                  setRunning((v) => !v);
                }}
              />
            </View>
            {(running || secondsLeft < targetMinutes * 60) && (
              <Pressable
                onPress={handleFinishEarly}
                disabled={saving}
                style={[styles.doneBtn, { backgroundColor: colors.surfaceSoft, borderColor: colors.border }]}
              >
                <Ionicons name="checkmark-done" size={18} color={colors.leaf} />
                <Text style={[styles.doneBtnText, { color: colors.leaf }]}>Simpan</Text>
              </Pressable>
            )}
          </View>
        </SurfaceCard>

        {/* Riwayat Sesi */}
        <SurfaceCard>
          <View style={styles.rowBetween}>
            <Text style={[styles.cardTitle, { color: colors.text }]}>Riwayat Sesi</Text>
            <Text style={[styles.totalPill, { color: colors.brand }]}>
              Total: {totalFocusToday} mnt
            </Text>
          </View>

          {loading && !refreshing ? (
            <ActivityIndicator size="small" color={colors.brand} />
          ) : sessions.length === 0 ? (
            <Text style={[styles.emptyText, { color: colors.textMuted }]}>
              Belum ada sesi fokus tercatat.
            </Text>
          ) : (
            sessions.map((s) => (
              <View
                key={s.id}
                style={[styles.sessRow, { backgroundColor: colors.bg, borderColor: colors.border }]}
              >
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={[styles.sessTitle, { color: colors.text }]}>{s.topic}</Text>
                  <Text style={[styles.sessMeta, { color: colors.textMuted }]}>
                    {s.duration_minutes} menit • {s.category} • {formatShortDate(String(s.completed_at).slice(0, 10))}
                  </Text>
                </View>
                <Pressable onPress={() => handleDelete(s)} hitSlop={8}>
                  <Ionicons name="trash-outline" size={17} color={colors.textMuted} />
                </Pressable>
              </View>
            ))
          )}
        </SurfaceCard>
      </ScrollView>

      <CustomPickerModal
        visible={pickerVisible}
        onClose={() => setPickerVisible(false)}
        title="Pilih Kategori Fokus"
        options={categories}
        selectedValue={category}
        onSelect={setCategory}
      />

      <CustomBottomSheet
        visible={manualSheetOpen}
        onClose={() => setManualSheetOpen(false)}
        title="Catat Sesi Manual"
        subtitle="Untuk sesi belajar offline yang sudah dilakukan"
      >
        <View style={{ gap: 6 }}>
          <Text style={[styles.inputLabel, { color: colors.textMuted }]}>Durasi (menit)</Text>
          <TextInput
            value={manualDuration}
            onChangeText={setManualDuration}
            keyboardType="number-pad"
            style={[styles.input, { backgroundColor: colors.bg, borderColor: colors.border, color: colors.text }]}
          />
        </View>
        <GradientButton title="Simpan Sesi" icon="checkmark" loading={saving} onPress={handleSaveManual} />
      </CustomBottomSheet>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  headerBtn: { width: 38, height: 38, borderRadius: 19, alignItems: "center", justifyContent: "center" },
  content: { padding: 16, paddingBottom: 32, gap: 14 },
  timerHero: { borderRadius: RADII.lg, padding: 20, alignItems: "center", gap: 8 },
  timerLabel: { fontFamily: FONTS.bold, fontSize: 12, color: "rgba(255,255,255,0.9)", includeFontPadding: false },
  clock: { fontFamily: FONTS.extrabold, fontSize: 48, lineHeight: 54, color: "#FFFFFF", letterSpacing: 1, includeFontPadding: false, textAlignVertical: "center" },
  timerSub: { fontFamily: FONTS.medium, fontSize: 12, color: "rgba(255,255,255,0.9)", includeFontPadding: false },
  presetRow: { flexDirection: "row", gap: 8, marginTop: 6 },
  presetChip: { minHeight: 30, paddingHorizontal: 14, paddingVertical: 6, borderRadius: RADII.pill, alignItems: "center", justifyContent: "center" },
  presetText: { fontFamily: FONTS.bold, fontSize: 12, lineHeight: 15, color: "#FFFFFF", includeFontPadding: false, textAlignVertical: "center" },
  inputLabel: { fontFamily: FONTS.semibold, fontSize: 12, includeFontPadding: false },
  input: { borderWidth: 1, borderRadius: RADII.md, minHeight: 46, paddingHorizontal: 14, paddingVertical: 11, fontFamily: FONTS.medium, fontSize: 14, includeFontPadding: false },
  actionRow: { flexDirection: "row", gap: 10 },
  doneBtn: { minHeight: 48, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, borderWidth: 1, borderRadius: RADII.md, paddingHorizontal: 14 },
  doneBtnText: { fontFamily: FONTS.bold, fontSize: 13, lineHeight: 17, includeFontPadding: false, textAlignVertical: "center" },
  rowBetween: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  cardTitle: { fontFamily: FONTS.bold, fontSize: 16, includeFontPadding: false },
  totalPill: { fontFamily: FONTS.bold, fontSize: 12, includeFontPadding: false },
  emptyText: { fontFamily: FONTS.regular, fontSize: 13, fontStyle: "italic", includeFontPadding: false },
  sessRow: { flexDirection: "row", alignItems: "center", gap: 10, borderWidth: 1, borderRadius: RADII.md, padding: 12 },
  sessTitle: { fontFamily: FONTS.bold, fontSize: 14, includeFontPadding: false },
  sessMeta: { fontFamily: FONTS.regular, fontSize: 12, includeFontPadding: false },
});
