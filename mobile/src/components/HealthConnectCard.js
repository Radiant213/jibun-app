import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Alert, Pressable, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import {
  checkHealthConnectState,
  connectHealthConnect,
  getLastHealthSync,
  openHealthSettings,
  syncHealthConnectNow,
} from "../lib/healthSync";
import { useTheme } from "../lib/ThemeContext";
import { RADII } from "../theme";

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
    <View
      style={[
        styles.card,
        { backgroundColor: colors.card, borderColor: colors.border },
      ]}
    >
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
        <Pressable
          onPress={handleConnectAndSync}
          disabled={syncing}
          style={({ pressed }) => [
            styles.primaryBtn,
            {
              backgroundColor: colors.brand,
              opacity: pressed || syncing ? 0.8 : 1,
            },
          ]}
        >
          {syncing ? (
            <ActivityIndicator size="small" color="#FFFFFF" />
          ) : (
            <Ionicons
              name={hcState.connected ? "sync-outline" : "link-outline"}
              size={16}
              color="#FFFFFF"
            />
          )}
          <Text style={styles.primaryBtnText}>
            {syncing
              ? "Menyinkronkan..."
              : hcState.connected
                ? "Sinkronkan Sekarang"
                : "Hubungkan Health Connect"}
          </Text>
        </Pressable>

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
    </View>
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
  title: { fontSize: 15, fontWeight: "700" },
  sub: { fontSize: 11, marginTop: 2 },
  badge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: RADII.pill },
  badgeText: { fontSize: 11, fontWeight: "700" },
  metricsGrid: { flexDirection: "row", gap: 8 },
  metricBox: {
    flex: 1,
    borderWidth: 1,
    borderRadius: RADII.md,
    paddingVertical: 9,
    paddingHorizontal: 6,
    alignItems: "center",
    gap: 2,
  },
  metricValue: { fontSize: 13, fontWeight: "800" },
  metricLabel: { fontSize: 10 },
  actionsRow: { flexDirection: "row", gap: 8 },
  primaryBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
    borderRadius: RADII.md,
    paddingVertical: 11,
  },
  primaryBtnText: { color: "#FFFFFF", fontSize: 13, fontWeight: "700" },
  iconBtn: {
    width: 42,
    borderWidth: 1,
    borderRadius: RADII.md,
    alignItems: "center",
    justifyContent: "center",
  },
});
