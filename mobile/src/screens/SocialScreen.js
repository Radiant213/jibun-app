import React, { useCallback, useEffect, useState } from "react";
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
import { Ionicons } from "@expo/vector-icons";
import {
  acceptFriend,
  deleteFriend,
  fetchSocialOverview,
  nudgeFriend,
  requestFriend,
  searchUsers,
} from "../lib/api";
import { useTheme } from "../lib/ThemeContext";
import { RADII } from "../theme";

export default function SocialScreen() {
  const { colors } = useTheme();
  const [overview, setOverview] = useState({
    friends: [],
    incoming_requests: [],
    outgoing_requests: [],
    nudges: [],
    leaderboard: [],
  });
  const [query, setQuery] = useState("");
  const [results, setResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setError("");
    try {
      const data = await fetchSocialOverview();
      setOverview(data);
    } catch (err) {
      setError(err.message || "Gagal memuat data sosial.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    load(false);
  }, [load]);

  const handleSearch = async () => {
    const clean = query.trim();
    if (clean.length < 2) {
      setResults([]);
      return;
    }
    setSearching(true);
    try {
      const res = await searchUsers(clean);
      setResults(Array.isArray(res) ? res : []);
    } catch (err) {
      Alert.alert("Gagal", err.message || "Tidak dapat mencari pengguna.");
    } finally {
      setSearching(false);
    }
  };

  const handleAddFriend = async (userId) => {
    try {
      await requestFriend({ user_id: userId });
      Alert.alert("Terkirim", "Permintaan pertemanan sudah dikirim.");
      await load(true);
    } catch (err) {
      Alert.alert("Info", err.message || "Gagal menambah teman.");
    }
  };

  const handleAccept = async (id) => {
    try {
      await acceptFriend(id);
      await load(true);
    } catch (err) {
      Alert.alert("Gagal", err.message || "Tidak dapat menerima permintaan.");
    }
  };

  const handleDelete = async (id) => {
    try {
      await deleteFriend(id);
      await load(true);
    } catch (err) {
      Alert.alert("Gagal", err.message || "Tidak dapat menghapus data.");
    }
  };

  const handleNudge = async (friend) => {
    try {
      await nudgeFriend(friend.friend_id);
      Alert.alert("Terkirim!", `Kamu baru saja mencolek ${friend.name}!`);
    } catch (err) {
      Alert.alert("Colek", err.message || "Gagal mengirim colek.");
    }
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
        <Text style={[styles.title, { color: colors.text }]}>Sosial &amp; Teman</Text>
        <Text style={[styles.subtitle, { color: colors.textMuted }]}>
          Leaderboard XP mingguan &amp; saling colek jaga streak
        </Text>

        {!!error && (
          <View style={[styles.errorBox, { backgroundColor: `${colors.danger}18` }]}>
            <Text style={[styles.errorText, { color: colors.danger }]}>{error}</Text>
          </View>
        )}

        {/* Cari Teman */}
        <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Text style={[styles.cardTitle, { color: colors.text }]}>Cari @username</Text>
          <View style={styles.searchRow}>
            <TextInput
              style={[styles.input, { backgroundColor: colors.bg, borderColor: colors.border, color: colors.text }]}
              placeholder="@username (min. 2 huruf)"
              placeholderTextColor={colors.textMuted}
              autoCapitalize="none"
              value={query}
              onChangeText={setQuery}
            />
            <Pressable
              onPress={handleSearch}
              disabled={searching || query.trim().length < 2}
              style={[styles.searchBtn, { backgroundColor: colors.brand, opacity: query.trim().length < 2 ? 0.5 : 1 }]}
            >
              <Ionicons name="search" size={18} color="#FFFFFF" />
            </Pressable>
          </View>

          {results.map((u) => (
            <View key={u.id} style={[styles.rowBox, { borderColor: colors.border, backgroundColor: colors.bg }]}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.rowName, { color: colors.text }]}>{u.name}</Text>
                <Text style={[styles.rowMeta, { color: colors.textMuted }]}>
                  @{u.username} · {u.current_streak}h · {u.total_xp} XP
                </Text>
              </View>
              <Pressable
                onPress={() => handleAddFriend(u.id)}
                style={[styles.smallBtn, { backgroundColor: colors.brand }]}
              >
                <Text style={styles.smallBtnText}>+ Tambah</Text>
              </Pressable>
            </View>
          ))}
        </View>

        {/* Permintaan Masuk */}
        {overview.incoming_requests.length > 0 && (
          <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Text style={[styles.cardTitle, { color: colors.text }]}>
              Permintaan Masuk ({overview.incoming_requests.length})
            </Text>
            {overview.incoming_requests.map((f) => (
              <View key={f.id} style={[styles.rowBox, { borderColor: colors.border, backgroundColor: colors.bg }]}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.rowName, { color: colors.text }]}>{f.name}</Text>
                  <Text style={[styles.rowMeta, { color: colors.textMuted }]}>@{f.username || "—"}</Text>
                </View>
                <Pressable onPress={() => handleAccept(f.id)} style={[styles.smallBtn, { backgroundColor: colors.leaf }]}>
                  <Text style={styles.smallBtnText}>Terima</Text>
                </Pressable>
                <Pressable onPress={() => handleDelete(f.id)} style={[styles.smallBtn, { backgroundColor: colors.border }]}>
                  <Text style={{ fontSize: 12, fontWeight: "700", color: colors.text }}>Tolak</Text>
                </Pressable>
              </View>
            ))}
          </View>
        )}

        {/* Leaderboard 7 Hari */}
        <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <View style={styles.sectionHeader}>
            <Text style={[styles.cardTitle, { color: colors.text }]}>Leaderboard XP (7 Hari)</Text>
            <Ionicons name="trophy" size={18} color={colors.amber} />
          </View>

          {loading && !refreshing ? (
            <ActivityIndicator color={colors.brand} />
          ) : overview.leaderboard.length === 0 ? (
            <Text style={[styles.emptyText, { color: colors.textMuted }]}>Belum ada data leaderboard.</Text>
          ) : (
            overview.leaderboard.map((entry, idx) => (
              <View
                key={entry.user_id}
                style={[
                  styles.rowBox,
                  {
                    backgroundColor: entry.is_me ? `${colors.brand}16` : colors.bg,
                    borderColor: entry.is_me ? colors.brand : colors.border,
                  },
                ]}
              >
                <Text style={[styles.rank, { color: colors.amber }]}>#{idx + 1}</Text>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.rowName, { color: colors.text }]}>
                    {entry.name} {entry.is_me ? "(Kamu)" : ""}
                  </Text>
                  <Text style={[styles.rowMeta, { color: colors.textMuted }]}>@{entry.username || "—"}</Text>
                </View>
                <View style={{ alignItems: "flex-end" }}>
                  <Text style={[styles.xpText, { color: colors.brand }]}>{entry.xp_7d} XP</Text>
                  <Text style={[styles.rowMeta, { color: colors.textMuted }]}>{entry.current_streak}h streak</Text>
                </View>
              </View>
            ))
          )}
        </View>

        {/* Daftar Teman & Colek */}
        <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Text style={[styles.cardTitle, { color: colors.text }]}>
            Daftar Teman ({overview.friends.length})
          </Text>
          {overview.friends.length === 0 ? (
            <Text style={[styles.emptyText, { color: colors.textMuted }]}>
              Belum ada teman. Cari @username di atas!
            </Text>
          ) : (
            overview.friends.map((f) => (
              <View key={f.id} style={[styles.rowBox, { borderColor: colors.border, backgroundColor: colors.bg }]}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.rowName, { color: colors.text }]}>{f.name}</Text>
                  <Text style={[styles.rowMeta, { color: colors.textMuted }]}>
                    @{f.username || "—"} · {f.current_streak}h streak
                  </Text>
                </View>
                <Pressable onPress={() => handleNudge(f)} style={[styles.smallBtn, { backgroundColor: colors.brand }]}>
                  <Text style={styles.smallBtnText}>Colek</Text>
                </Pressable>
              </View>
            ))
          )}
        </View>

        {/* Kotak Masuk Colek */}
        <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Text style={[styles.cardTitle, { color: colors.text }]}>Kotak Colek Terbaru</Text>
          {overview.nudges.length === 0 ? (
            <Text style={[styles.emptyText, { color: colors.textMuted }]}>Belum ada colek masuk.</Text>
          ) : (
            overview.nudges.slice(0, 10).map((n) => (
              <View key={n.id} style={[styles.nudgeBox, { borderBottomColor: colors.border }]}>
                <Text style={[styles.rowName, { color: colors.text }]}>
                  {n.sender_name} {n.sender_username ? `(@${n.sender_username})` : ""}
                </Text>
                <Text style={[styles.rowMeta, { color: colors.textMuted, marginTop: 2 }]}>{n.message}</Text>
              </View>
            ))
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  container: { padding: 16, paddingBottom: 32, gap: 14 },
  title: { fontSize: 24, fontWeight: "800" },
  subtitle: { fontSize: 13, marginTop: -8 },
  errorBox: { borderRadius: RADII.sm, padding: 12 },
  errorText: { fontSize: 13, fontWeight: "600" },
  card: { borderRadius: RADII.lg, borderWidth: 1, padding: 16, gap: 10 },
  sectionHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  cardTitle: { fontSize: 16, fontWeight: "700" },
  searchRow: { flexDirection: "row", gap: 8 },
  input: { flex: 1, borderWidth: 1, borderRadius: RADII.md, paddingHorizontal: 12, paddingVertical: 10, fontSize: 14 },
  searchBtn: { width: 44, borderRadius: RADII.md, alignItems: "center", justifyContent: "center" },
  rowBox: { flexDirection: "row", alignItems: "center", gap: 10, borderWidth: 1, borderRadius: RADII.md, padding: 12 },
  rowName: { fontSize: 14, fontWeight: "700" },
  rowMeta: { fontSize: 12 },
  rank: { fontSize: 15, fontWeight: "800", width: 28 },
  xpText: { fontSize: 13, fontWeight: "800" },
  smallBtn: { borderRadius: RADII.pill, paddingHorizontal: 12, paddingVertical: 7 },
  smallBtnText: { color: "#FFFFFF", fontSize: 12, fontWeight: "700" },
  emptyText: { fontSize: 13, fontStyle: "italic" },
  nudgeBox: { paddingVertical: 8, borderBottomWidth: StyleSheet.hairlineWidth },
});
