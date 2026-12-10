import React from "react";
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { LinearGradient } from "expo-linear-gradient";
import * as Haptics from "expo-haptics";
import { Ionicons } from "@expo/vector-icons";
import SurfaceCard from "../components/SurfaceCard";
import { useAuth } from "../lib/AuthContext";
import { useTheme } from "../lib/ThemeContext";
import { FONTS, RADII, SUNSET_GRADIENT } from "../theme";

const MENU_TILES = [
  {
    route: "YoutubeShield",
    title: "YouTube & Alarm",
    subtitle: "Blokir Shorts, kuota, & alarm misi kamera",
    icon: "shield-half",
    accent: "#F0544F",
  },
  {
    route: "HealthWorkout",
    title: "Health & Workout",
    subtitle: "Grafik 7 hari, Health Connect & latihan",
    icon: "fitness",
    accent: "#10B981",
  },
  {
    route: "FocusShield",
    title: "Focus Shield",
    subtitle: "Clean streak privat & tombol Urge 5 mnt",
    icon: "eye-off",
    accent: "#F4845F",
  },
  {
    route: "FocusStudy",
    title: "Fokus & Belajar",
    subtitle: "Timer Pomodoro & riwayat sesi fokus",
    icon: "timer",
    accent: "#FFB703",
  },
  {
    route: "Goals",
    title: "Target",
    subtitle: "Lacak progres target pribadi & deadline",
    icon: "flag",
    accent: "#0EA5E9",
  },
  {
    route: "Notes",
    title: "Catatan",
    subtitle: "Catatan cepat, pin & filter tag",
    icon: "document-text",
    accent: "#A855F7",
  },
  {
    route: "Social",
    title: "Sosial",
    subtitle: "Leaderboard XP 7 hari & colek teman",
    icon: "people",
    accent: "#EC4899",
  },
  {
    route: "Settings",
    title: "Pengaturan",
    subtitle: "Profil @username, SNBT, Google & Akun",
    icon: "settings",
    accent: "#78716C",
  },
];

export default function MenuScreen({ navigation }) {
  const { colors, isDark, toggleTheme } = useTheme();
  const { user } = useAuth();

  const displayName = user?.name || "Pengguna Jibun";
  const initial = displayName.trim().charAt(0).toUpperCase() || "J";

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.bg }]} edges={["top"]}>
      <ScrollView contentContainerStyle={styles.container}>
        <Text style={[styles.pageTitle, { color: colors.text }]}>Menu & Modul</Text>

        {/* Kartu Profil Ringkas */}
        <SurfaceCard>
          <View style={styles.profileRow}>
            <LinearGradient
              colors={SUNSET_GRADIENT}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.avatar}
            >
              <Text style={styles.avatarText}>{initial}</Text>
            </LinearGradient>

            <View style={{ flex: 1, gap: 2 }}>
              <Text style={[styles.name, { color: colors.text }]} numberOfLines={1}>
                {displayName}
              </Text>
              <Text style={[styles.username, { color: colors.brand }]} numberOfLines={1}>
                {user?.username ? `@${user.username}` : "Ketuk Pengaturan untuk atur @username"}
              </Text>
              <View style={styles.statPills}>
                <View style={[styles.miniPill, { backgroundColor: `${colors.amber}20` }]}>
                  <Ionicons name="flame" size={12} color={colors.amber} />
                  <Text style={[styles.miniPillText, { color: colors.text }]}>
                    {user?.current_streak ?? 0} hari
                  </Text>
                </View>
                <View style={[styles.miniPill, { backgroundColor: `${colors.brand}1D` }]}>
                  <Ionicons name="flash" size={12} color={colors.brand} />
                  <Text style={[styles.miniPillText, { color: colors.brand }]}>
                    {user?.total_xp ?? 0} XP
                  </Text>
                </View>
              </View>
            </View>
          </View>

          <View style={[styles.themeRow, { borderTopColor: colors.border }]}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
              <Ionicons
                name={isDark ? "moon" : "sunny"}
                size={18}
                color={isDark ? colors.amber : colors.coral}
              />
              <Text style={[styles.themeLabel, { color: colors.text }]}>
                {isDark ? "Mode Gelap Hangat" : "Mode Terang Sunset"}
              </Text>
            </View>
            <Switch
              value={isDark}
              onValueChange={() => {
                Haptics.selectionAsync().catch(() => {});
                toggleTheme();
              }}
              trackColor={{ false: colors.border, true: colors.brand }}
              thumbColor="#FFFFFF"
            />
          </View>
        </SurfaceCard>

        {/* Bento Grid 2 Kolom Menuju Seluruh Modul */}
        <View style={styles.grid}>
          {MENU_TILES.map((item) => (
            <Pressable
              key={item.route}
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
                navigation.navigate(item.route);
              }}
              style={({ pressed }) => [
                styles.bentoTile,
                {
                  backgroundColor: colors.card,
                  borderColor: colors.border,
                  opacity: pressed ? 0.85 : 1,
                  transform: [{ scale: pressed ? 0.98 : 1 }],
                },
              ]}
            >
              <View style={[styles.bentoIcon, { backgroundColor: `${item.accent}1E` }]}>
                <Ionicons name={item.icon} size={22} color={item.accent} />
              </View>
              <Text style={[styles.bentoTitle, { color: colors.text }]} numberOfLines={1}>
                {item.title}
              </Text>
              <Text style={[styles.bentoSub, { color: colors.textMuted }]} numberOfLines={2}>
                {item.subtitle}
              </Text>
            </Pressable>
          ))}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  container: { padding: 16, paddingBottom: 32, gap: 14 },
  pageTitle: { fontFamily: FONTS.extrabold, fontSize: 22 },
  profileRow: { flexDirection: "row", alignItems: "center", gap: 14 },
  avatar: { width: 54, height: 54, borderRadius: 20, alignItems: "center", justifyContent: "center" },
  avatarText: { fontFamily: FONTS.extrabold, fontSize: 22, color: "#FFFFFF" },
  name: { fontFamily: FONTS.bold, fontSize: 17 },
  username: { fontFamily: FONTS.semibold, fontSize: 12 },
  statPills: { flexDirection: "row", gap: 6, marginTop: 4 },
  miniPill: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 8, paddingVertical: 3, borderRadius: RADII.pill },
  miniPillText: { fontFamily: FONTS.bold, fontSize: 11 },
  themeRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", borderTopWidth: 1, paddingTop: 12 },
  themeLabel: { fontFamily: FONTS.semibold, fontSize: 14 },
  grid: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", gap: 12 },
  bentoTile: {
    width: "48.2%",
    borderRadius: RADII.lg,
    borderWidth: 1,
    padding: 15,
    gap: 8,
  },
  bentoIcon: { width: 42, height: 42, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  bentoTitle: { fontFamily: FONTS.bold, fontSize: 15 },
  bentoSub: { fontFamily: FONTS.regular, fontSize: 12, lineHeight: 17 },
});
