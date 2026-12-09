import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import JibunLogo from "../components/JibunLogo";
import HealthConnectCard from "../components/HealthConnectCard";
import { autoSyncOnAppOpen } from "../lib/healthSync";
import {
  fetchHabits,
  fetchHomeResets,
  fetchProtocols,
  toggleHabitCheckin,
  toggleHomeReset,
  toggleProtocol,
} from "../lib/api";
import { useAuth } from "../lib/AuthContext";
import { useTheme } from "../lib/ThemeContext";
import { RADII } from "../theme";

function formatTodayIndo() {
  const days = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];
  const months = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
  const d = new Date();
  return `${days[d.getDay()]}, ${d.getDate()} ${months[d.getMonth()]}`;
}

export default function TodayScreen() {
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
  const [syncKey, setSyncKey] = useState(0);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  const loadAll = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setError("");
    try {
      const [pRes, hrRes, hRes] = await Promise.all([
        fetchProtocols(),
        fetchHomeResets(),
        fetchHabits(),
      ]);
      setProtocols(pRes);
      setHomeResets(Array.isArray(hrRes) ? hrRes : []);
      setHabits(Array.isArray(hRes) ? hRes : []);
      if (isRefresh) {
        await autoSyncOnAppOpen();
        setSyncKey((k) => k + 1);
      }
      await refreshUser();
    } catch (err) {
      setError(err.message || "Gagal memuat data hari ini.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [refreshUser]);

  useEffect(() => {
    loadAll(false);
  }, [loadAll]);

  const handleToggleProtocol = async (id) => {
    try {
      await toggleProtocol(id);
      const [pRes] = await Promise.all([fetchProtocols(), refreshUser()]);
      setProtocols(pRes);
    } catch (err) {
      setError(err.message || "Gagal memperbarui protokol.");
    }
  };

  const handleToggleHomeReset = async (id) => {
    try {
      const res = await toggleHomeReset(id);
      setHomeResets((prev) =>
        prev.map((it) => (it.id === id ? { ...it, completed_today: res.completed_today } : it)),
      );
      await refreshUser();
    } catch (err) {
      setError(err.message || "Gagal memperbarui Home Reset.");
    }
  };

  const handleToggleHabit = async (id) => {
    try {
      const res = await toggleHabitCheckin(id);
      setHabits((prev) =>
        prev.map((h) => (h.id === id ? { ...h, completed_today: res.checked_in } : h)),
      );
      await refreshUser();
    } catch (err) {
      setError(err.message || "Gagal check-in habit.");
    }
  };

  const todayProtocols = protocols.items.filter((it) => it.mode === protocols.today_mode);
  const protocolTitle =
    protocols.today_mode === "weekday" ? "After-PKL Protocol" : "Weekend Anchor";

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
        {/* Header Sapaan & XP/Streak */}
        <View style={styles.headerRow}>
          <View style={styles.headerLeft}>
            <JibunLogo size={36} />
            <View>
              <Text style={[styles.greeting, { color: colors.text }]}>
                Halo, {user?.name || "Teman"}
              </Text>
              <Text style={[styles.dateText, { color: colors.textMuted }]}>{formatTodayIndo()}</Text>
            </View>
          </View>
          <View style={styles.badgesRow}>
            <View style={[styles.pill, { backgroundColor: `${colors.amber}26` }]}>
              <Ionicons name="flame" size={14} color={colors.amber} />
              <Text style={[styles.pillText, { color: colors.text }]}>
                {user?.current_streak ?? 0}h
              </Text>
            </View>
            <View style={[styles.pill, { backgroundColor: `${colors.brand}22` }]}>
              <Ionicons name="flash" size={14} color={colors.brand} />
              <Text style={[styles.pillText, { color: colors.brand }]}>
                {user?.total_xp ?? 0} XP
              </Text>
            </View>
          </View>
        </View>

        {!!error && (
          <View style={[styles.errorBox, { backgroundColor: `${colors.danger}18` }]}>
            <Text style={[styles.errorText, { color: colors.danger }]}>{error}</Text>
          </View>
        )}

        {loading && !refreshing ? (
          <ActivityIndicator size="large" color={colors.brand} style={{ marginTop: 40 }} />
        ) : (
          <>
            {/* Daily Protocol + Free Time Unlock */}
            <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <View style={styles.sectionHeader}>
                <View>
                  <Text style={[styles.cardTitle, { color: colors.text }]}>{protocolTitle}</Text>
                  <Text style={[styles.cardSub, { color: colors.textMuted }]}>
                    {protocols.today_mode === "weekday" ? "Mode Senin–Jumat" : "Mode Akhir Pekan"}
                  </Text>
                </View>
                <Text style={[styles.xpBadge, { color: colors.brand }]}>+10 XP</Text>
              </View>

              <View
                style={[
                  styles.unlockBanner,
                  {
                    backgroundColor: protocols.play_unlocked
                      ? `${colors.leaf}1F`
                      : `${colors.amber}22`,
                    borderColor: protocols.play_unlocked ? colors.leaf : colors.amber,
                  },
                ]}
              >
                <Ionicons
                  name={protocols.play_unlocked ? "game-controller" : "lock-closed"}
                  size={16}
                  color={protocols.play_unlocked ? colors.leaf : colors.amber}
                />
                <Text style={[styles.unlockText, { color: colors.text }]}>
                  {protocols.play_unlocked
                    ? "Free Time / Gaming Unlock Terbuka!"
                    : protocols.mandatory_total === 0
                      ? "Belum ada protokol wajib hari ini"
                      : `Selesaikan wajib (${protocols.mandatory_done}/${protocols.mandatory_total}) untuk buka Free Time`}
                </Text>
              </View>

              {todayProtocols.length === 0 ? (
                <Text style={[styles.emptyText, { color: colors.textMuted }]}>
                  Belum ada langkah {protocolTitle}. Tambahkan lewat Jibun Web.
                </Text>
              ) : (
                todayProtocols.map((item) => (
                  <CheckRow
                    key={item.id}
                    label={item.title}
                    tag={item.is_mandatory ? "Wajib" : null}
                    checked={item.completed_today}
                    onPress={() => handleToggleProtocol(item.id)}
                    colors={colors}
                  />
                ))
              )}
            </View>

            {/* Home Reset */}
            <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <View style={styles.sectionHeader}>
                <View>
                  <Text style={[styles.cardTitle, { color: colors.text }]}>Home Reset</Text>
                  <Text style={[styles.cardSub, { color: colors.textMuted }]}>Micro-chores harian</Text>
                </View>
                <Text style={[styles.xpBadge, { color: colors.brand }]}>+10 XP</Text>
              </View>

              {homeResets.length === 0 ? (
                <Text style={[styles.emptyText, { color: colors.textMuted }]}>
                  Belum ada item Home Reset.
                </Text>
              ) : (
                homeResets.map((item) => (
                  <CheckRow
                    key={item.id}
                    label={item.title}
                    tag={item.schedule_label}
                    checked={item.completed_today}
                    onPress={() => handleToggleHomeReset(item.id)}
                    colors={colors}
                  />
                ))
              )}
            </View>

            {/* Habits Hari Ini */}
            <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <View style={styles.sectionHeader}>
                <View>
                  <Text style={[styles.cardTitle, { color: colors.text }]}>Habits Hari Ini</Text>
                  <Text style={[styles.cardSub, { color: colors.textMuted }]}>
                    {habits.filter((h) => h.completed_today).length}/{habits.length} selesai
                  </Text>
                </View>
                <Text style={[styles.xpBadge, { color: colors.brand }]}>+15 XP</Text>
              </View>

              {habits.length === 0 ? (
                <Text style={[styles.emptyText, { color: colors.textMuted }]}>
                  Belum ada habit terdaftar.
                </Text>
              ) : (
                habits.map((h) => (
                  <CheckRow
                    key={h.id}
                    label={h.title}
                    tag={h.category}
                    checked={h.completed_today}
                    onPress={() => handleToggleHabit(h.id)}
                    colors={colors}
                  />
                ))
              )}
            </View>

            <HealthConnectCard onSynced={refreshUser} refreshKey={syncKey} />
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

function CheckRow({ label, tag, checked, onPress, colors }) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.row,
        {
          backgroundColor: checked ? `${colors.leaf}16` : colors.bg,
          borderColor: checked ? `${colors.leaf}66` : colors.border,
          opacity: pressed ? 0.8 : 1,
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
      {tag && (
        <View style={[styles.tagPill, { backgroundColor: `${colors.coral}22` }]}>
          <Text style={[styles.tagText, { color: colors.brand }]}>{tag}</Text>
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  container: { padding: 16, paddingBottom: 32, gap: 14 },
  headerRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 4 },
  headerLeft: { flexDirection: "row", alignItems: "center", gap: 10 },
  greeting: { fontSize: 19, fontWeight: "800" },
  dateText: { fontSize: 12, marginTop: 1 },
  badgesRow: { flexDirection: "row", gap: 6 },
  pill: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 10, paddingVertical: 6, borderRadius: RADII.pill },
  pillText: { fontSize: 12, fontWeight: "800" },
  errorBox: { borderRadius: RADII.sm, padding: 12 },
  errorText: { fontSize: 13, fontWeight: "600" },
  card: { borderRadius: RADII.lg, borderWidth: 1, padding: 16, gap: 10 },
  sectionHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  cardTitle: { fontSize: 17, fontWeight: "700" },
  cardSub: { fontSize: 12, marginTop: 2 },
  xpBadge: { fontSize: 12, fontWeight: "800" },
  unlockBanner: { flexDirection: "row", alignItems: "center", gap: 8, padding: 10, borderRadius: RADII.md, borderWidth: 1 },
  unlockText: { fontSize: 12, fontWeight: "700", flex: 1 },
  emptyText: { fontSize: 13, fontStyle: "italic", paddingVertical: 6 },
  row: { flexDirection: "row", alignItems: "center", gap: 10, borderWidth: 1, borderRadius: RADII.md, padding: 12 },
  checkbox: { width: 22, height: 22, borderRadius: 7, borderWidth: 1.8, alignItems: "center", justifyContent: "center" },
  rowLabel: { flex: 1, fontSize: 14, fontWeight: "600" },
  tagPill: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: RADII.pill },
  tagText: { fontSize: 11, fontWeight: "700" },
});
