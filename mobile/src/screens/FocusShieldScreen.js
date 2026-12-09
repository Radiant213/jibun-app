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
import { Ionicons } from "@expo/vector-icons";
import {
  createFocusShield,
  fetchFocusShield,
  logFocusUrge,
  resetFocusShield,
} from "../lib/api";
import { useTheme } from "../lib/ThemeContext";
import { RADII } from "../theme";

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

export default function FocusShieldScreen() {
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
            try {
              await resetFocusShield(tracker.id);
              await load(true);
            } catch (err) {
              Alert.alert("Error", err.message || "Gagal reset tracker.");
            }
          },
        },
      ],
    );
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.bg }]} edges={["top"]}>
      <ScrollView
        contentContainerStyle={styles.container}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => load(true)}
            tintColor={colors.brand}
            colors={[colors.brand]}
          />
        }
      >
        <Text style={[styles.title, { color: colors.text }]}>Focus Shield</Text>
        <Text style={[styles.subtitle, { color: colors.textMuted }]}>
          Penjaga stabilitas fokus harian. 100% privat untukmu.
        </Text>

        {/* Tombol Besar Reset 5 Menit */}
        <Pressable
          onPress={openUrgeModal}
          style={({ pressed }) => [
            styles.urgeBtn,
            { backgroundColor: colors.brand, opacity: pressed ? 0.9 : 1 },
          ]}
        >
          <Ionicons name="timer" size={24} color="#FFFFFF" />
          <View style={{ flex: 1 }}>
            <Text style={styles.urgeBtnTitle}>Reset 5 Menit (Urge Button)</Text>
            <Text style={styles.urgeBtnSub}>
              Alihkan dorongan impulsif dengan timer &amp; tantangan fisik
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={20} color="#FFFFFF" />
        </Pressable>

        {!!error && (
          <View style={[styles.errorBox, { backgroundColor: `${colors.danger}18` }]}>
            <Text style={[styles.errorText, { color: colors.danger }]}>{error}</Text>
          </View>
        )}

        {/* Tambah Tracker */}
        <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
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
              style={[styles.addBtn, { backgroundColor: colors.amber, opacity: newLabel.trim() ? 1 : 0.5 }]}
            >
              <Ionicons name="add" size={20} color="#1E1B18" />
            </Pressable>
          </View>

          {loading && !refreshing ? (
            <ActivityIndicator color={colors.brand} style={{ marginVertical: 20 }} />
          ) : (
            data.trackers.map((t) => (
              <View
                key={t.id}
                style={[styles.trackerBox, { backgroundColor: colors.bg, borderColor: colors.border }]}
              >
                <View style={styles.trackerTop}>
                  <Text style={[styles.trackerLabel, { color: colors.text }]}>{t.label}</Text>
                  <Pressable
                    onPress={() => confirmResetTracker(t)}
                    style={[styles.resetChip, { borderColor: colors.border }]}
                  >
                    <Ionicons name="refresh" size={13} color={colors.textMuted} />
                    <Text style={[styles.resetText, { color: colors.textMuted }]}>Reset</Text>
                  </Pressable>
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
        </View>

        {/* Riwayat Log Pengalihan */}
        <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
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
                  <Text style={[styles.logMeta, { color: colors.textMuted }]}>Pemicu: {u.trigger_tag}</Text>
                </View>
                <Text style={{ fontSize: 12, fontWeight: "700", color: u.survived ? colors.leaf : colors.danger }}>
                  {u.survived ? "Bertahan" : "Reset"}
                </Text>
              </View>
            ))
          )}
        </View>
      </ScrollView>

      {/* Modal Countdown 5 Menit */}
      <Modal visible={modalOpen} animationType="slide" transparent>
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: colors.text }]}>Mode Alihkan Fokus</Text>
              <Pressable onPress={() => setModalOpen(false)}>
                <Ionicons name="close" size={24} color={colors.textMuted} />
              </Pressable>
            </View>

            <Text style={[styles.timerText, { color: colors.brand }]}>{formatClock(secondsLeft)}</Text>

            <View style={[styles.challengeBox, { backgroundColor: `${colors.amber}22`, borderColor: colors.amber }]}>
              <Text style={[styles.challengeLabel, { color: colors.textMuted }]}>TANTANGAN FISIK SEKARANG</Text>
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
                    <Text style={{ fontSize: 12, fontWeight: "700", color: active ? "#FFFFFF" : colors.text }}>
                      {tag}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <Pressable
              disabled={savingUrge}
              onPress={() => handleSaveUrge(true)}
              style={[styles.saveBtn, { backgroundColor: colors.leaf }]}
            >
              <Text style={styles.saveBtnText}>Berhasil Lewati (Simpan Log)</Text>
            </Pressable>

            <Pressable
              disabled={savingUrge}
              onPress={() => handleSaveUrge(false)}
              style={[styles.failBtn, { borderColor: colors.border }]}
            >
              <Text style={{ fontSize: 13, fontWeight: "700", color: colors.danger }}>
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
  title: { fontSize: 24, fontWeight: "800" },
  subtitle: { fontSize: 13, marginTop: -8 },
  urgeBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderRadius: RADII.lg,
    padding: 18,
  },
  urgeBtnTitle: { color: "#FFFFFF", fontSize: 16, fontWeight: "800" },
  urgeBtnSub: { color: "rgba(255,255,255,0.88)", fontSize: 12, marginTop: 2 },
  errorBox: { borderRadius: RADII.sm, padding: 12 },
  errorText: { fontSize: 13, fontWeight: "600" },
  card: { borderRadius: RADII.lg, borderWidth: 1, padding: 16, gap: 12 },
  cardTitle: { fontSize: 17, fontWeight: "700" },
  addRow: { flexDirection: "row", gap: 8 },
  input: { flex: 1, borderWidth: 1, borderRadius: RADII.md, paddingHorizontal: 12, paddingVertical: 10, fontSize: 14 },
  addBtn: { width: 44, borderRadius: RADII.md, alignItems: "center", justifyContent: "center" },
  trackerBox: { borderWidth: 1, borderRadius: RADII.md, padding: 14, gap: 10 },
  trackerTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  trackerLabel: { fontSize: 15, fontWeight: "700", flex: 1 },
  resetChip: { flexDirection: "row", alignItems: "center", gap: 4, borderWidth: 1, borderRadius: RADII.pill, paddingHorizontal: 10, paddingVertical: 4 },
  resetText: { fontSize: 11, fontWeight: "600" },
  trackerStats: { flexDirection: "row", justifyContent: "space-between" },
  statLabel: { fontSize: 11 },
  statVal: { fontSize: 22, fontWeight: "800", marginTop: 2 },
  emptyText: { fontSize: 13, fontStyle: "italic" },
  logRow: { flexDirection: "row", alignItems: "center", paddingVertical: 8, borderBottomWidth: StyleSheet.hairlineWidth },
  logAction: { fontSize: 13, fontWeight: "600" },
  logMeta: { fontSize: 11, marginTop: 2 },
  modalBackdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.55)", justifyContent: "center", padding: 18 },
  modalCard: { borderRadius: RADII.lg, borderWidth: 1, padding: 20, gap: 12 },
  modalHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  modalTitle: { fontSize: 18, fontWeight: "800" },
  timerText: { fontSize: 48, fontWeight: "800", textAlign: "center", marginVertical: 4 },
  challengeBox: { borderWidth: 1, borderRadius: RADII.md, padding: 14 },
  challengeLabel: { fontSize: 10, fontWeight: "800", letterSpacing: 0.7 },
  challengeText: { fontSize: 17, fontWeight: "800", marginTop: 4 },
  label: { fontSize: 12, fontWeight: "600" },
  triggerWrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  triggerChip: { borderWidth: 1, borderRadius: RADII.pill, paddingHorizontal: 12, paddingVertical: 7 },
  saveBtn: { borderRadius: RADII.md, paddingVertical: 14, alignItems: "center", marginTop: 4 },
  saveBtnText: { color: "#FFFFFF", fontSize: 14, fontWeight: "800" },
  failBtn: { borderWidth: 1, borderRadius: RADII.md, paddingVertical: 11, alignItems: "center" },
});
