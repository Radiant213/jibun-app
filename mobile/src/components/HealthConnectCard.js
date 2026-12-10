import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Alert, Pressable, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import GradientButton from "./GradientButton";
import SurfaceCard from "./SurfaceCard";
import {
  checkHealthConnectState,
  connectHealthConnect,
  getLastHealthSync,
  openHealthSettings,
  syncHealthConnectNow,
} from "../lib/healthSync";
import { useTheme } from "../lib/ThemeContext";
import { FONTS, RADII } from "../theme";

function formatSyncTime(iso) {
  if (!iso) return "Belum pernah sinkronisasi";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "Sudah sinkronisasi";
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  return `Terakhir sinkron: ${hh}:${mm}`;
}

export default function HealthConnectCard({ onSynced, refreshKey = 0 }) {
  const { colors } = useTheme();
  const [hcState, setHcState] = useState({ available: true, connected: false });
  const [summary, setSummary] = useState(null);
  const [syncing, setSyncing] = useState(false);

  const loadInfo = useCallback(async () => {
    const [state, last] = await Promise.all([
      checkHealthConnectState(),
      getLastHealthSync(),
    ]);
    setHcState(state);
    setSummary(last);
  }, []);

  useEffect(() => {
    loadInfo();
  }, [loadInfo, refreshKey]);

  async function handleConnectAndSync() {
    setSyncing(true);
    try {
      if (!hcState.available) {
        Alert.alert(
          "Health Connect",
          hcState.reason || "Fitur ini membutuhkan build APK native."
        );
        return;
      }

      if (!hcState.connected) {
        const granted = await connectHealthConnect();
        if (!granted) {
          Alert.alert(
            "Izin Diperlukan",
            "Berikan izin baca Langkah, Tidur, Workout, dan Heart Rate agar data Huawei Health terbaca."
          );
          await loadInfo();
          return;
        }
      }

      const res = await syncHealthConnectNow({ requestIfMissing: true });
      setSummary(res);
      await loadInfo();
      await onSynced?.();

      const extraMsg =
        res.workoutsInserted > 0
          ? ` (${res.workoutsInserted} workout baru, +${res.xpEarned} XP!)`
          : "";
      Alert.alert("Sinkronisasi Berhasil", `Data Health Connect diperbarui${extraMsg}`);
    } catch (err) {
      Alert.alert("Gagal Sinkronisasi", err.message || "Coba lagi nanti.");
    } finally {
      setSyncing(false);
    }
  }

  return (
    <SurfaceCard>
      <View style={styles.headerRow}>
        <View style={styles.titleWrap}>
          <Ionicons name="fitness-outline" size={20} color={colors.coral} />
          <View style={{ flex: 1 }}>
            <Text style={[styles.title, { color: colors.text }]}>
              Sinkronisasi Health Connect (Huawei)
            </Text>
            <Text style={[styles.sub, { color: colors.textMuted }]}>
              {hcState.available
                ? formatSyncTime(summary?.syncedAt)
                : hcState.reason}
            </Text>
          </View>
        </View>

        <View
          style={[
            styles.badge,
            {
              backgroundColor: hcState.connected
                ? `${colors.leaf}22`
                : `${colors.amber}22`,
            },
          ]}
        >
          <Text
            style={[
              styles.badgeText,
              { color: hcState.connected ? colors.leaf : colors.amber },
            ]}
          >
            {hcState.connected ? "Terhubung" : "Belum"}
          </Text>
        </View>
      </View>

      <View style={styles.metricsGrid}>
        <MetricPill
          icon="moon-outline"
          label="Tidur"
          value={summary?.sleepHours ? `${summary.sleepHours} j` : "—"}
          colors={colors}
        />
        <MetricPill
          icon="walk-outline"
          label="Langkah"
          value={summary?.steps ? String(summary.steps) : "—"}
          colors={colors}
        />
        <MetricPill
          icon="barbell-outline"
          label="Workout"
          value={summary?.workoutMinutes ? `${summary.workoutMinutes} m` : "—"}
          colors={colors}
        />
        <MetricPill
          icon="heart-outline"
          label="Detak"
          value={summary?.heartRateAvg ? `${summary.heartRateAvg}` : "—"}
          colors={colors}
        />
      </View>

      <View style={styles.actionsRow}>
        <View style={{ flex: 1 }}>
          <GradientButton
            small
            title={
              syncing
                ? "Menyinkronkan..."
                : hcState.connected
                  ? "Sinkronkan Sekarang"
                  : "Hubungkan Health Connect"
            }
            icon={hcState.connected ? "sync-outline" : "link-outline"}
            loading={syncing}
            onPress={handleConnectAndSync}
          />
        </View>

        {hcState.available && (
          <Pressable
            onPress={openHealthSettings}
            style={({ pressed }) => [
              styles.iconBtn,
              {
                backgroundColor: colors.surfaceSoft,
                borderColor: colors.border,
                opacity: pressed ? 0.75 : 1,
              },
            ]}
          >
            <Ionicons name="settings-outline" size={18} color={colors.text} />
          </Pressable>
        )}
      </View>
    </SurfaceCard>
  );
}

function MetricPill({ icon, label, value, colors }) {
  return (
    <View
      style={[
        styles.metricBox,
        { backgroundColor: colors.bg, borderColor: colors.border },
      ]}
    >
      <Ionicons name={icon} size={15} color={colors.brand} />
      <Text style={[styles.metricValue, { color: colors.text }]}>{value}</Text>
      <Text style={[styles.metricLabel, { color: colors.textMuted }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: RADII.lg,
    borderWidth: 1,
    padding: 16,
    gap: 12,
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  titleWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    flex: 1,
  },
  title: { fontFamily: FONTS.bold, fontSize: 15, includeFontPadding: false },
  sub: { fontFamily: FONTS.regular, fontSize: 11, marginTop: 2, includeFontPadding: false },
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
  metricsGrid: { flexDirection: "row", gap: 8 },
  metricBox: {
    flex: 1,
    borderWidth: 1,
    borderRadius: RADII.md,
    paddingVertical: 9,
    paddingHorizontal: 6,
    alignItems: "center",
    justifyContent: "center",
    gap: 2,
  },
  metricValue: { fontFamily: FONTS.extrabold, fontSize: 13, includeFontPadding: false },
  metricLabel: { fontFamily: FONTS.medium, fontSize: 10, includeFontPadding: false },
  actionsRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  iconBtn: {
    width: 38,
    height: 38,
    borderWidth: 1,
    borderRadius: 19,
    alignItems: "center",
    justifyContent: "center",
  },
});
