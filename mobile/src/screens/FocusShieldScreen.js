import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Modal,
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
import GradientButton from "../components/GradientButton";
import ScreenHeader from "../components/ScreenHeader";
import SurfaceCard from "../components/SurfaceCard";
import {
  createFocusShield,
  deleteFocusShield,
  fetchFocusShield,
  logFocusUrge,
  resetFocusShield,
} from "../lib/api";
import { useTheme } from "../lib/ThemeContext";
import { FONTS, RADII, SUNSET_GRADIENT } from "../theme";

const CHALLENGES = [
  "Push-up 20x sekarang",
  "Cuci muka & minum segelas air",
  "Bereskan wastafel sekarang",
  "Squat 25x di tempat sekarang",
  "Jalan cepat 3 menit keluar ruangan",
  "Rapikan meja selama 3 menit",
];

const TRIGGERS = ["Bosen", "Capek", "Habis Scroll", "Sendirian"];

function formatClock(sec) {
  const m = String(Math.floor(sec / 60)).padStart(2, "0");
  const s = String(sec % 60).padStart(2, "0");
  return `${m}:${s}`;
}

export default function FocusShieldScreen({ navigation }) {
  const { colors } = useTheme();
  const [data, setData] = useState({ trackers: [], recent_urges: [] });
  const [newLabel, setNewLabel] = useState("");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  // Modal Reset 5 Menit
  const [modalOpen, setModalOpen] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(300);
  const [challenge, setChallenge] = useState(CHALLENGES[0]);
  const [triggerTag, setTriggerTag] = useState(TRIGGERS[0]);
  const [selectedTrackerId, setSelectedTrackerId] = useState("");
  const [savingUrge, setSavingUrge] = useState(false);
  const timerRef = useRef(null);

  const load = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setError("");
    try {
      const res = await fetchFocusShield();
      const trackers = res?.trackers || [];
      setData({ trackers, recent_urges: res?.recent_urges || [] });
      setSelectedTrackerId((prev) => prev || trackers[0]?.id || "");
    } catch (err) {
      setError(err.message || "Gagal memuat Focus Shield.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    load(false);
  }, [load]);

  useEffect(() => {
    if (!modalOpen) return undefined;
    timerRef.current = setInterval(() => {
      setSecondsLeft((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [modalOpen]);

  const openUrgeModal = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    const pick = CHALLENGES[Math.floor(Math.random() * CHALLENGES.length)];
    setChallenge(pick);
    setSecondsLeft(300);
    setModalOpen(true);
  };

  const handleSaveUrge = async (survived) => {
    setSavingUrge(true);
    try {
      await logFocusUrge({
        trigger_tag: triggerTag,
        action_taken: challenge,
        survived,
      });
      if (!survived && selectedTrackerId) {
        await resetFocusShield(selectedTrackerId);
      }
      Haptics.notificationAsync(
        survived ? Haptics.NotificationFeedbackType.Success : Haptics.NotificationFeedbackType.Warning
      ).catch(() => {});
      setModalOpen(false);
      await load(true);
    } catch (err) {
      Alert.alert("Gagal", err.message || "Tidak dapat menyimpan log.");
    } finally {
      setSavingUrge(false);
    }
  };

  const handleAddTracker = async () => {
    if (!newLabel.trim()) return;
    setError("");
    try {
      await createFocusShield(newLabel.trim());
      setNewLabel("");
      await load(true);
    } catch (err) {
      setError(err.message || "Gagal menambah tracker.");
    }
  };

  const confirmResetTracker = (tracker) => {
    Alert.alert(
      "Reset Clean Streak?",
      `Reset "${tracker.label}" ke hari ke-0? Rekor terlama (${tracker.best_days} hari) tetap tersimpan.`,
      [
        { text: "Batal", style: "cancel" },
        {
          text: "Reset",
          style: "destructive",
          onPress: async () => {
            await resetFocusShield(tracker.id);
            await load(true);
          },
        },
      ]
    );
  };

  const confirmDeleteTracker = (tracker) => {
    Alert.alert("Hapus Tracker", `Hapus "${tracker.label}"?`, [
      { text: "Batal", style: "cancel" },
      {
        text: "Hapus",
        style: "destructive",
        onPress: async () => {
          await deleteFocusShield(tracker.id);
          await load(true);
        },
      },
    ]);
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.bg }]} edges={["top"]}>
      <ScreenHeader
        title="Focus Shield"
        subtitle="100% privat • Penjaga clean streak & dorongan"
        onBack={navigation?.canGoBack() ? () => navigation.goBack() : null}
      />

      <ScrollView
        contentContainerStyle={styles.container}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => load(true)}
            tintColor={colors.brand}
          />
        }
      >
        {/* Tombol Besar Reset 5 Menit */}
        <Pressable onPress={openUrgeModal} style={({ pressed }) => [{ opacity: pressed ? 0.9 : 1 }]}>
          <LinearGradient
            colors={SUNSET_GRADIENT}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.urgeBtn}
          >
            <View style={styles.urgeIconCircle}>
              <Ionicons name="timer" size={24} color="#FFFFFF" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.urgeBtnTitle}>Reset 5 Menit (Urge Button)</Text>
              <Text style={styles.urgeBtnSub}>
                Alihkan dorongan impulsif dengan countdown &amp; tantangan fisik
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={20} color="#FFFFFF" />
          </LinearGradient>
        </Pressable>

        {!!error && (
          <View style={[styles.errorBox, { backgroundColor: `${colors.danger}18` }]}>
            <Text style={[styles.errorText, { color: colors.danger }]}>{error}</Text>
          </View>
        )}

        <SurfaceCard>
          <Text style={[styles.cardTitle, { color: colors.text }]}>Clean Streak Trackers</Text>
          <View style={styles.addRow}>
            <TextInput
              style={[styles.input, { backgroundColor: colors.bg, borderColor: colors.border, color: colors.text }]}
              placeholder="Tracker baru (mis. Bebas Scroll)"
              placeholderTextColor={colors.textMuted}
              value={newLabel}
              onChangeText={setNewLabel}
            />
            <Pressable
              onPress={handleAddTracker}
              disabled={!newLabel.trim()}
              style={[styles.addBtn, { backgroundColor: colors.brand, opacity: newLabel.trim() ? 1 : 0.45 }]}
            >
              <Ionicons name="add" size={22} color="#FFFFFF" />
            </Pressable>
          </View>

          {loading && !refreshing ? (
            <ActivityIndicator color={colors.brand} style={{ marginVertical: 20 }} />
          ) : data.trackers.length === 0 ? (
            <Text style={[styles.emptyText, { color: colors.textMuted }]}>
              Belum ada tracker. Tambahkan satu di atas.
            </Text>
          ) : (
            data.trackers.map((t) => (
              <View
                key={t.id}
                style={[styles.trackerBox, { backgroundColor: colors.bg, borderColor: colors.border }]}
              >
                <View style={styles.trackerTop}>
                  <Text style={[styles.trackerLabel, { color: colors.text }]}>{t.label}</Text>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                    <Pressable
                      onPress={() => confirmResetTracker(t)}
                      style={[styles.resetChip, { borderColor: colors.border }]}
                    >
                      <Ionicons name="refresh" size={13} color={colors.textMuted} />
                      <Text style={[styles.resetText, { color: colors.textMuted }]}>Reset</Text>
                    </Pressable>
                    <Pressable onPress={() => confirmDeleteTracker(t)} hitSlop={8}>
                      <Ionicons name="trash-outline" size={16} color={colors.textMuted} />
                    </Pressable>
                  </View>
                </View>
                <View style={styles.trackerStats}>
                  <View>
                    <Text style={[styles.statLabel, { color: colors.textMuted }]}>Berjalan</Text>
                    <Text style={[styles.statVal, { color: colors.text }]}>{t.current_days} hari</Text>
                  </View>
                  <View style={{ alignItems: "flex-end" }}>
                    <Text style={[styles.statLabel, { color: colors.textMuted }]}>Rekor Terlama</Text>
                    <Text style={[styles.statVal, { color: colors.amber }]}>{t.best_days} hari</Text>
                  </View>
                </View>
              </View>
            ))
          )}
        </SurfaceCard>

        <SurfaceCard>
          <Text style={[styles.cardTitle, { color: colors.text }]}>Catatan Pengalihan Terbaru</Text>
          {data.recent_urges.length === 0 ? (
            <Text style={[styles.emptyText, { color: colors.textMuted }]}>
              Belum ada log dorongan. Pertahankan ritme fokusmu!
            </Text>
          ) : (
            data.recent_urges.slice(0, 8).map((u) => (
              <View key={u.id} style={[styles.logRow, { borderBottomColor: colors.border }]}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.logAction, { color: colors.text }]}>{u.action_taken}</Text>
                  <Text style={[styles.logMeta, { color: colors.textMuted }]}>
                    Pemicu: {u.trigger_tag}
                  </Text>
                </View>
                <Text
                  style={[
                    styles.logStatus,
                    { color: u.survived ? colors.leaf : colors.danger },
                  ]}
                >
                  {u.survived ? "Bertahan" : "Reset"}
                </Text>
              </View>
            ))
          )}
        </SurfaceCard>
      </ScrollView>

      <Modal visible={modalOpen} animationType="slide" transparent statusBarTranslucent>
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: colors.text }]}>Mode Alihkan Fokus</Text>
              <Pressable onPress={() => setModalOpen(false)}>
                <Ionicons name="close" size={24} color={colors.textMuted} />
              </Pressable>
            </View>

            <Text style={[styles.timerText, { color: colors.brand }]}>
              {formatClock(secondsLeft)}
            </Text>

            <View
              style={[
                styles.challengeBox,
                { backgroundColor: `${colors.amber}22`, borderColor: colors.amber },
              ]}
            >
              <Text style={[styles.challengeLabel, { color: colors.textMuted }]}>
                TANTANGAN FISIK SEKARANG
              </Text>
              <Text style={[styles.challengeText, { color: colors.text }]}>{challenge}</Text>
            </View>

            <Text style={[styles.label, { color: colors.textMuted }]}>Pemicu saat ini:</Text>
            <View style={styles.triggerWrap}>
              {TRIGGERS.map((tag) => {
                const active = triggerTag === tag;
                return (
                  <Pressable
                    key={tag}
                    onPress={() => setTriggerTag(tag)}
                    style={[
                      styles.triggerChip,
                      {
                        backgroundColor: active ? colors.brand : colors.bg,
                        borderColor: active ? colors.brand : colors.border,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.triggerText,
                        { color: active ? "#FFFFFF" : colors.text },
                      ]}
                    >
                      {tag}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <GradientButton
              title="Berhasil Lewati (Simpan Log)"
              icon="checkmark-circle"
              loading={savingUrge}
              onPress={() => handleSaveUrge(true)}
            />

            <Pressable
              disabled={savingUrge}
              onPress={() => handleSaveUrge(false)}
              style={[styles.failBtn, { borderColor: colors.border }]}
            >
              <Text style={[styles.failBtnText, { color: colors.danger }]}>
                Terlewat &amp; Reset Tracker
              </Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  container: { padding: 16, paddingBottom: 32, gap: 14 },
  urgeBtn: { flexDirection: "row", alignItems: "center", gap: 12, borderRadius: RADII.lg, padding: 18 },
  urgeIconCircle: { width: 42, height: 42, borderRadius: 21, backgroundColor: "rgba(255,255,255,0.2)", alignItems: "center", justifyContent: "center" },
  urgeBtnTitle: { fontFamily: FONTS.extrabold, color: "#FFFFFF", fontSize: 16, includeFontPadding: false },
  urgeBtnSub: { fontFamily: FONTS.regular, color: "rgba(255,255,255,0.9)", fontSize: 12, marginTop: 2, includeFontPadding: false },
  errorBox: { borderRadius: RADII.md, padding: 12 },
  errorText: { fontFamily: FONTS.semibold, fontSize: 13, includeFontPadding: false },
  cardTitle: { fontFamily: FONTS.bold, fontSize: 16, includeFontPadding: false },
  addRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  input: { flex: 1, borderWidth: 1, borderRadius: RADII.md, minHeight: 46, paddingHorizontal: 14, paddingVertical: 11, fontFamily: FONTS.medium, fontSize: 14, includeFontPadding: false },
  addBtn: { width: 46, height: 46, borderRadius: 23, alignItems: "center", justifyContent: "center" },
  trackerBox: { borderWidth: 1, borderRadius: RADII.md, padding: 14, gap: 10 },
  trackerTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 },
  trackerLabel: { fontFamily: FONTS.bold, fontSize: 15, flex: 1, includeFontPadding: false },
  resetChip: { minHeight: 28, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 4, borderWidth: 1, borderRadius: RADII.pill, paddingHorizontal: 10, paddingVertical: 4 },
  resetText: { fontFamily: FONTS.semibold, fontSize: 11, lineHeight: 14, includeFontPadding: false, textAlignVertical: "center" },
  trackerStats: { flexDirection: "row", justifyContent: "space-between" },
  statLabel: { fontFamily: FONTS.regular, fontSize: 11, includeFontPadding: false },
  statVal: { fontFamily: FONTS.extrabold, fontSize: 22, marginTop: 2, includeFontPadding: false },
  emptyText: { fontFamily: FONTS.regular, fontSize: 13, fontStyle: "italic", includeFontPadding: false },
  logRow: { flexDirection: "row", alignItems: "center", paddingVertical: 8, borderBottomWidth: StyleSheet.hairlineWidth },
  logAction: { fontFamily: FONTS.semibold, fontSize: 13, includeFontPadding: false },
  logMeta: { fontFamily: FONTS.regular, fontSize: 11, marginTop: 2, includeFontPadding: false },
  logStatus: { fontFamily: FONTS.bold, fontSize: 12, includeFontPadding: false },
  modalBackdrop: { flex: 1, backgroundColor: "rgba(10,9,11,0.65)", justifyContent: "center", padding: 18 },
  modalCard: { borderRadius: RADII.lg, borderWidth: 1, padding: 20, gap: 12 },
  modalHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  modalTitle: { fontFamily: FONTS.extrabold, fontSize: 18, includeFontPadding: false },
  timerText: { fontFamily: FONTS.extrabold, fontSize: 48, lineHeight: 54, textAlign: "center", textAlignVertical: "center", marginVertical: 4, includeFontPadding: false },
  challengeBox: { borderWidth: 1, borderRadius: RADII.md, padding: 14 },
  challengeLabel: { fontFamily: FONTS.extrabold, fontSize: 10, letterSpacing: 0.7, includeFontPadding: false },
  challengeText: { fontFamily: FONTS.extrabold, fontSize: 17, marginTop: 4, includeFontPadding: false },
  label: { fontFamily: FONTS.semibold, fontSize: 12, includeFontPadding: false },
  triggerWrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  triggerChip: { minHeight: 32, borderWidth: 1, borderRadius: RADII.pill, paddingHorizontal: 12, paddingVertical: 6, alignItems: "center", justifyContent: "center" },
  triggerText: { fontFamily: FONTS.bold, fontSize: 12, lineHeight: 16, includeFontPadding: false, textAlignVertical: "center" },
  failBtn: { minHeight: 42, borderWidth: 1, borderRadius: RADII.md, paddingVertical: 10, alignItems: "center", justifyContent: "center" },
  failBtnText: { fontFamily: FONTS.bold, fontSize: 13, lineHeight: 17, includeFontPadding: false, textAlignVertical: "center" },
});
