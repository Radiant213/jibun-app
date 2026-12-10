import React, { useCallback, useEffect, useMemo, useState } from "react";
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
import HealthConnectCard from "../components/HealthConnectCard";
import ScreenHeader from "../components/ScreenHeader";
import SurfaceCard from "../components/SurfaceCard";
import {
  createWorkout,
  deleteWorkout,
  fetchHealthSummary,
  fetchWorkouts,
} from "../lib/api";
import { useAuth } from "../lib/AuthContext";
import { formatMinutesReadable, formatShortDate, toLocalDateStr } from "../lib/format";
import { useTheme } from "../lib/ThemeContext";
import { FONTS, RADII, SUNSET_GRADIENT } from "../theme";

const WORKOUT_TYPES = [
  { label: "Lari / Jogging", value: "Lari", dotColor: "#F0544F" },
  { label: "Push-up & Calisthenics", value: "Calisthenics", dotColor: "#FFB703" },
  { label: "Latihan Beban / Gym", value: "Latihan Beban", dotColor: "#F4845F" },
  { label: "Jalan Kaki", value: "Jalan Kaki", dotColor: "#10B981" },
  { label: "Bersepeda", value: "Bersepeda", dotColor: "#38BDF8" },
  { label: "Stretching / Yoga", value: "Stretching", dotColor: "#A855F7" },
];

const CHART_METRICS = [
  { key: "steps", label: "Langkah", unit: "" },
  { key: "sleep_hours", label: "Tidur", unit: "j" },
  { key: "youtube_minutes", label: "YouTube", unit: "m" },
];

export default function HealthWorkoutScreen({ navigation }) {
  const { colors } = useTheme();
  const { refreshUser } = useAuth();

  const [activeTab, setActiveTab] = useState("health");
  const [chartMetric, setChartMetric] = useState("steps");
  const [health, setHealth] = useState({ today: null, history: [] });
  const [workouts, setWorkouts] = useState([]);
  const [syncKey, setSyncKey] = useState(0);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Modal catat workout manual
  const [sheetOpen, setSheetOpen] = useState(false);
  const [workoutType, setWorkoutType] = useState("Calisthenics");
  const [durationInput, setDurationInput] = useState("30");
  const [caloriesInput, setCaloriesInput] = useState("150");
  const [noteInput, setNoteInput] = useState("");
  const [pickerVisible, setPickerVisible] = useState(false);
  const [saving, setSaving] = useState(false);

  const loadAll = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    try {
      const [hRes, wRes] = await Promise.all([
        fetchHealthSummary(),
        fetchWorkouts(),
      ]);
      setHealth({
        today: hRes?.today || null,
        history: Array.isArray(hRes?.history) ? hRes.history : [],
      });
      setWorkouts(Array.isArray(wRes) ? wRes : []);
    } catch (err) {
      Alert.alert("Gagal Memuat", err.message || "Coba lagi.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadAll(false);
  }, [loadAll]);

  const orderedHistory = useMemo(() => {
    return [...(health.history || [])]
      .sort((a, b) => String(a.checkin_date).localeCompare(String(b.checkin_date)))
      .slice(-7);
  }, [health.history]);

  const chartMax = useMemo(() => {
    const vals = orderedHistory.map((d) => Number(d[chartMetric]) || 0);
    return Math.max(1, ...vals);
  }, [orderedHistory, chartMetric]);

  const handleSaveWorkout = async () => {
    const duration = parseInt(durationInput, 10) || 20;
    const calories = parseInt(caloriesInput, 10) || 0;
    setSaving(true);
    try {
      await createWorkout({
        workout_type: workoutType,
        duration_minutes: duration,
        calories,
        source: "manual",
        workout_date: toLocalDateStr(),
        note: noteInput.trim(),
      });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      setSheetOpen(false);
      setNoteInput("");
      await Promise.all([loadAll(false), refreshUser()]);
    } catch (err) {
      Alert.alert("Gagal Menyimpan", err.message || "Coba lagi.");
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteWorkout = (item) => {
    Alert.alert("Hapus Workout", `Hapus catatan ${item.workout_type}?`, [
      { text: "Batal", style: "cancel" },
      {
        text: "Hapus",
        style: "destructive",
        onPress: async () => {
          await deleteWorkout(item.id);
          setWorkouts((prev) => prev.filter((w) => w.id !== item.id));
        },
      },
    ]);
  };

  return (
    <SafeAreaView edges={["top"]} style={[styles.safe, { backgroundColor: colors.bg }]}>
      <ScreenHeader
        title="Health & Workout"
        subtitle="Sinkronisasi Huawei Health & catatan latihan"
        onBack={() => navigation.goBack()}
      />

      {/* Segment Tabs */}
      <View style={styles.segmentWrap}>
        <View style={[styles.segmentBar, { backgroundColor: colors.card, borderColor: colors.border }]}>
          {[
            { key: "health", label: "Ringkasan Kesehatan" },
            { key: "workouts", label: "Riwayat Workout" },
          ].map((tab) => {
            const active = activeTab === tab.key;
            return (
              <Pressable
                key={tab.key}
                onPress={() => {
                  Haptics.selectionAsync().catch(() => {});
                  setActiveTab(tab.key);
                }}
                style={[
                  styles.segmentBtn,
                  active && { backgroundColor: `${colors.brand}1E` },
                ]}
              >
                <Text
                  style={[
                    styles.segmentLabel,
                    { color: active ? colors.brand : colors.textMuted },
                  ]}
                >
                  {tab.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      {loading && !refreshing ? (
        <ActivityIndicator size="large" color={colors.brand} style={{ marginTop: 40 }} />
      ) : (
        <ScrollView
          contentContainerStyle={styles.content}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setSyncKey((k) => k + 1);
                loadAll(true);
              }}
              tintColor={colors.brand}
            />
          }
        >
          <HealthConnectCard
            refreshKey={syncKey}
            onSynced={async () => {
              await Promise.all([loadAll(false), refreshUser()]);
            }}
          />

          {activeTab === "health" ? (
            <>
              {/* Grafik Batang 7 Hari */}
              <SurfaceCard>
                <View style={styles.rowBetween}>
                  <Text style={[styles.cardTitle, { color: colors.text }]}>
                    Grafik 7 Hari Terakhir
                  </Text>
                </View>

                <View style={styles.metricTabRow}>
                  {CHART_METRICS.map((m) => {
                    const active = chartMetric === m.key;
                    return (
                      <Pressable
                        key={m.key}
                        onPress={() => setChartMetric(m.key)}
                        style={[
                          styles.metricChip,
                          {
                            backgroundColor: active ? `${colors.brand}20` : colors.bg,
                            borderColor: active ? colors.brand : colors.border,
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.metricChipText,
                            { color: active ? colors.brand : colors.textMuted },
                          ]}
                        >
                          {m.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>

                {orderedHistory.length === 0 ? (
                  <Text style={[styles.emptyText, { color: colors.textMuted }]}>
                    Belum ada riwayat data kesehatan.
                  </Text>
                ) : (
                  <View style={styles.chartRow}>
                    {orderedHistory.map((row) => {
                      const val = Number(row[chartMetric]) || 0;
                      const pct = Math.max(6, Math.round((val / chartMax) * 100));
                      const unit =
                        CHART_METRICS.find((m) => m.key === chartMetric)?.unit || "";
                      const shortDay = String(row.checkin_date).slice(8, 10);
                      return (
                        <View key={row.id || row.checkin_date} style={styles.barCol}>
                          <Text style={[styles.barVal, { color: colors.textMuted }]} numberOfLines={1}>
                            {val > 0 ? `${val}${unit}` : "0"}
                          </Text>
                          <View style={[styles.barTrack, { backgroundColor: colors.surfaceSoft }]}>
                            <LinearGradient
                              colors={SUNSET_GRADIENT}
                              style={[styles.barFill, { height: `${pct}%` }]}
                            />
                          </View>
                          <Text style={[styles.barDay, { color: colors.text }]}>{shortDay}</Text>
                        </View>
                      );
                    })}
                  </View>
                )}
              </SurfaceCard>

              {/* Riwayat Checkin Harian */}
              <SurfaceCard>
                <Text style={[styles.cardTitle, { color: colors.text }]}>
                  Catatan Kesehatan 7 Hari
                </Text>
                {orderedHistory.length === 0 ? (
                  <Text style={[styles.emptyText, { color: colors.textMuted }]}>
                    Data akan muncul setelah sinkronisasi Health Connect atau YouTube.
                  </Text>
                ) : (
                  [...orderedHistory].reverse().map((item) => (
                    <View
                      key={item.id || item.checkin_date}
                      style={[styles.histRow, { backgroundColor: colors.bg, borderColor: colors.border }]}
                    >
                      <View style={styles.rowBetween}>
                        <Text style={[styles.histDate, { color: colors.text }]}>
                          {formatShortDate(item.checkin_date)}
                        </Text>
                        {item.heart_rate_avg ? (
                          <Text style={[styles.hrText, { color: colors.danger }]}>
                            ♥ {item.heart_rate_avg} bpm
                          </Text>
                        ) : null}
                      </View>
                      <Text style={[styles.histMeta, { color: colors.textMuted }]}>
                        Tidur {item.sleep_hours ?? 0}j • {(item.steps ?? 0).toLocaleString("id-ID")} langkah • Workout {item.workout_minutes ?? 0}m • YT {formatMinutesReadable(item.youtube_minutes ?? 0)}
                      </Text>
                    </View>
                  ))
                )}
              </SurfaceCard>
            </>
          ) : (
            <SurfaceCard>
              <View style={styles.rowBetween}>
                <View>
                  <Text style={[styles.cardTitle, { color: colors.text }]}>
                    Riwayat Latihan
                  </Text>
                  <Text style={[styles.subText, { color: colors.textMuted }]}>
                    Otomatis dari Health Connect atau catat manual (+20 XP)
                  </Text>
                </View>
                <GradientButton
                  small
                  title="Catat"
                  icon="add"
                  onPress={() => setSheetOpen(true)}
                />
              </View>

              {workouts.length === 0 ? (
                <Text style={[styles.emptyText, { color: colors.textMuted }]}>
                  Belum ada catatan workout.
                </Text>
              ) : (
                workouts.map((w) => {
                  const isHC = w.source === "health_connect";
                  return (
                    <View
                      key={w.id}
                      style={[styles.workoutRow, { backgroundColor: colors.bg, borderColor: colors.border }]}
                    >
                      <View style={{ flex: 1, gap: 4 }}>
                        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                          <Text style={[styles.workoutTitle, { color: colors.text }]}>
                            {w.workout_type}
                          </Text>
                          <View
                            style={[
                              styles.sourcePill,
                              {
                                backgroundColor: isHC
                                  ? `${colors.coral}22`
                                  : colors.surfaceSoft,
                              },
                            ]}
                          >
                            <Text
                              style={[
                                styles.sourceText,
                                { color: isHC ? colors.brand : colors.textMuted },
                              ]}
                            >
                              {isHC ? "Health Connect" : "Manual"}
                            </Text>
                          </View>
                        </View>
                        <Text style={[styles.histMeta, { color: colors.textMuted }]}>
                          {formatShortDate(w.workout_date)} • {w.duration_minutes} mnt
                          {w.calories > 0 ? ` • ${w.calories} kkal` : ""}
                        </Text>
                      </View>
                      <Pressable onPress={() => handleDeleteWorkout(w)} hitSlop={8}>
                        <Ionicons name="trash-outline" size={17} color={colors.textMuted} />
                      </Pressable>
                    </View>
                  );
                })
              )}
            </SurfaceCard>
          )}
        </ScrollView>
      )}

      {/* Bottom Sheet Catat Workout Manual */}
      <CustomBottomSheet
        visible={sheetOpen}
        onClose={() => setSheetOpen(false)}
        title="Catat Workout Manual"
        subtitle="Menambah +20 XP dan memperbarui streak harian"
      >
        <PickerField
          label="Jenis Latihan"
          value={workoutType}
          onPress={() => setPickerVisible(true)}
        />

        <View style={{ flexDirection: "row", gap: 10 }}>
          <View style={{ flex: 1, gap: 6 }}>
            <Text style={[styles.inputLabel, { color: colors.textMuted }]}>Durasi (menit)</Text>
            <TextInput
              value={durationInput}
              onChangeText={setDurationInput}
              keyboardType="number-pad"
              style={[styles.input, { backgroundColor: colors.bg, borderColor: colors.border, color: colors.text }]}
            />
          </View>
          <View style={{ flex: 1, gap: 6 }}>
            <Text style={[styles.inputLabel, { color: colors.textMuted }]}>Kalori (opsional)</Text>
            <TextInput
              value={caloriesInput}
              onChangeText={setCaloriesInput}
              keyboardType="number-pad"
              style={[styles.input, { backgroundColor: colors.bg, borderColor: colors.border, color: colors.text }]}
            />
          </View>
        </View>

        <View style={{ gap: 6 }}>
          <Text style={[styles.inputLabel, { color: colors.textMuted }]}>Catatan</Text>
          <TextInput
            value={noteInput}
            onChangeText={setNoteInput}
            placeholder="Contoh: 4 set push-up + plank 1 menit"
            placeholderTextColor={colors.textMuted}
            style={[styles.input, { backgroundColor: colors.bg, borderColor: colors.border, color: colors.text }]}
          />
        </View>

        <GradientButton title="Simpan Workout" icon="barbell" loading={saving} onPress={handleSaveWorkout} />
      </CustomBottomSheet>

      <CustomPickerModal
        visible={pickerVisible}
        onClose={() => setPickerVisible(false)}
        title="Pilih Jenis Workout"
        options={WORKOUT_TYPES}
        selectedValue={workoutType}
        onSelect={setWorkoutType}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  segmentWrap: { paddingHorizontal: 16, paddingTop: 12 },
  segmentBar: { flexDirection: "row", borderRadius: RADII.md, borderWidth: 1, padding: 4, gap: 4 },
  segmentBtn: { flex: 1, minHeight: 38, paddingVertical: 8, borderRadius: RADII.sm, alignItems: "center", justifyContent: "center" },
  segmentLabel: { fontFamily: FONTS.bold, fontSize: 12, lineHeight: 16, includeFontPadding: false, textAlignVertical: "center" },
  content: { padding: 16, paddingBottom: 32, gap: 14 },
  rowBetween: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  cardTitle: { fontFamily: FONTS.bold, fontSize: 16, includeFontPadding: false },
  subText: { fontFamily: FONTS.regular, fontSize: 12, includeFontPadding: false },
  metricTabRow: { flexDirection: "row", gap: 8 },
  metricChip: { minHeight: 28, borderWidth: 1, borderRadius: RADII.pill, paddingHorizontal: 12, paddingVertical: 5, alignItems: "center", justifyContent: "center" },
  metricChipText: { fontFamily: FONTS.bold, fontSize: 11, lineHeight: 14, includeFontPadding: false, textAlignVertical: "center" },
  chartRow: { flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between", height: 150, paddingTop: 10 },
  barCol: { flex: 1, alignItems: "center", gap: 6 },
  barVal: { fontFamily: FONTS.bold, fontSize: 10, includeFontPadding: false },
  barTrack: { width: 22, height: 96, borderRadius: RADII.pill, justifyContent: "flex-end", overflow: "hidden" },
  barFill: { width: "100%", borderRadius: RADII.pill },
  barDay: { fontFamily: FONTS.bold, fontSize: 11, includeFontPadding: false },
  emptyText: { fontFamily: FONTS.regular, fontSize: 13, fontStyle: "italic", includeFontPadding: false },
  histRow: { borderWidth: 1, borderRadius: RADII.md, padding: 11, gap: 4 },
  histDate: { fontFamily: FONTS.bold, fontSize: 13, includeFontPadding: false },
  hrText: { fontFamily: FONTS.bold, fontSize: 12, includeFontPadding: false },
  histMeta: { fontFamily: FONTS.regular, fontSize: 12, includeFontPadding: false },
  workoutRow: { flexDirection: "row", alignItems: "center", gap: 10, borderWidth: 1, borderRadius: RADII.md, padding: 12 },
  workoutTitle: { fontFamily: FONTS.bold, fontSize: 14, includeFontPadding: false },
  sourcePill: { minHeight: 22, paddingHorizontal: 8, paddingVertical: 3, borderRadius: RADII.pill, alignItems: "center", justifyContent: "center" },
  sourceText: { fontFamily: FONTS.bold, fontSize: 10, lineHeight: 13, includeFontPadding: false, textAlignVertical: "center" },
  inputLabel: { fontFamily: FONTS.semibold, fontSize: 12, includeFontPadding: false },
  input: { borderWidth: 1, borderRadius: RADII.md, minHeight: 46, paddingHorizontal: 14, paddingVertical: 11, fontFamily: FONTS.medium, fontSize: 14, includeFontPadding: false },
});
