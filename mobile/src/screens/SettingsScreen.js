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
import Constants from "expo-constants";
import * as Haptics from "expo-haptics";
import { Ionicons } from "@expo/vector-icons";
import GradientButton from "../components/GradientButton";
import ScreenHeader from "../components/ScreenHeader";
import SurfaceCard from "../components/SurfaceCard";
import UserAvatar from "../components/UserAvatar";
import { updateProfile } from "../lib/api";
import { useAuth } from "../lib/AuthContext";
import {
  DEFAULT_REMINDERS,
  getReminderPrefs,
  sendTestNotification,
  setReminderEnabled,
} from "../lib/notifications";
import { useTheme } from "../lib/ThemeContext";
import { FONTS, RADII } from "../theme";

export default function SettingsScreen({ navigation }) {
  const { colors, isDark, toggleTheme } = useTheme();
  const { user, refreshUser, loginWithGoogle, logout } = useAuth();

  const [nameInput, setNameInput] = useState(user?.name || "");
  const [usernameInput, setUsernameInput] = useState(user?.username || "");
  const [showSnbt, setShowSnbt] = useState(Boolean(user?.preferences?.show_snbt));
  const [savingProfile, setSavingProfile] = useState(false);
  const [connectingGoogle, setConnectingGoogle] = useState(false);

  const [reminderPrefs, setReminderPrefs] = useState({
    after_pkl: false,
    home_reset: false,
    weekend_anchor: false,
  });
  const [busyReminderId, setBusyReminderId] = useState(null);
  const [testingNotif, setTestingNotif] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    setNameInput(user?.name || "");
    setUsernameInput(user?.username || "");
    setShowSnbt(Boolean(user?.preferences?.show_snbt));
  }, [user]);

  const loadPrefs = useCallback(async () => {
    const prefs = await getReminderPrefs();
    setReminderPrefs(prefs);
  }, []);

  useEffect(() => {
    loadPrefs();
  }, [loadPrefs]);

  const onRefresh = async () => {
    setRefreshing(true);
    try {
      await Promise.all([refreshUser(), loadPrefs()]);
    } finally {
      setRefreshing(false);
    }
  };

  const handleSaveProfile = async () => {
    const cleanName = nameInput.trim();
    const cleanUsername = usernameInput.trim().replace(/^@+/, "");
    if (!cleanName) {
      Alert.alert("Nama Kosong", "Nama tampilan tidak boleh kosong.");
      return;
    }

    setSavingProfile(true);
    try {
      const payload = {
        name: cleanName,
        ...(cleanUsername ? { username: cleanUsername } : {}),
        preferences: { show_snbt: showSnbt },
      };
      await updateProfile(payload);
      await refreshUser();
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      Alert.alert("Profil Disimpan", "Perubahan akun dan preferensi sudah tersimpan.");
    } catch (err) {
      Alert.alert("Gagal Menyimpan", err.message || "Periksa format @username.");
    } finally {
      setSavingProfile(false);
    }
  };

  const handleToggleSnbt = async (nextVal) => {
    setShowSnbt(nextVal);
    Haptics.selectionAsync().catch(() => {});
    try {
      await updateProfile({ preferences: { show_snbt: nextVal } });
      await refreshUser();
    } catch (err) {
      setShowSnbt(!nextVal);
      Alert.alert("Gagal", err.message || "Tidak dapat menyimpan preferensi.");
    }
  };

  const handleConnectGoogle = async () => {
    setConnectingGoogle(true);
    try {
      await loginWithGoogle();
      await refreshUser();
      Alert.alert("Google Terhubung", "Sinkronisasi 2 arah Google Calendar siap dipakai.");
    } catch (err) {
      Alert.alert("Google Calendar", err.message || "Gagal menghubungkan Google.");
    } finally {
      setConnectingGoogle(false);
    }
  };

  const handleToggleReminder = async (id, nextVal) => {
    setBusyReminderId(id);
    try {
      const updated = await setReminderEnabled(id, nextVal);
      setReminderPrefs(updated);
    } catch (err) {
      Alert.alert("Gagal", err.message || "Aktifkan izin notifikasi Android.");
    } finally {
      setBusyReminderId(null);
    }
  };

  const handleTestNotification = async () => {
    setTestingNotif(true);
    try {
      await sendTestNotification();
      Alert.alert("Tes Terjadwal", "Notifikasi ringan akan muncul dalam 5 detik.");
    } catch (err) {
      Alert.alert("Gagal", err.message || "Periksa izin notifikasi.");
    } finally {
      setTestingNotif(false);
    }
  };

  const confirmLogout = () => {
    Alert.alert("Keluar Akun", "Yakin ingin keluar dari Jibun di perangkat ini?", [
      { text: "Batal", style: "cancel" },
      { text: "Keluar", style: "destructive", onPress: logout },
    ]);
  };

  return (
    <SafeAreaView edges={["top"]} style={[styles.safe, { backgroundColor: colors.bg }]}>
      <ScreenHeader
        title="Pengaturan"
        subtitle="Profil, preferensi modul & integrasi akun"
        onBack={() => navigation.goBack()}
      />

      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={colors.brand}
          />
        }
      >
        {/* Akses Cepat ke Halaman Profil & Akun Lengkap */}
        <SurfaceCard>
          <Pressable
            onPress={() => navigation.navigate("Profile")}
            style={({ pressed }) => [styles.profileLinkRow, { opacity: pressed ? 0.8 : 1 }]}
          >
            <UserAvatar
              name={user?.name || "J"}
              avatarUrl={user?.avatar_url}
              size={48}
            />
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={[styles.rowTitle, { color: colors.text }]} numberOfLines={1}>
                {user?.name || "Profil Saya"}
              </Text>
              <Text style={[styles.rowSub, { color: colors.brand }]} numberOfLines={1}>
                Foto profil, @username, bio &amp; password →
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
          </Pressable>
        </SurfaceCard>

        {/* Profil & @username */}
        <SurfaceCard>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>
            Profil &amp; @username
          </Text>

          <View style={{ gap: 6 }}>
            <Text style={[styles.label, { color: colors.textMuted }]}>Display Name</Text>
            <TextInput
              value={nameInput}
              onChangeText={setNameInput}
              placeholder="Nama tampilan"
              placeholderTextColor={colors.textMuted}
              style={[styles.input, { backgroundColor: colors.bg, borderColor: colors.border, color: colors.text }]}
            />
          </View>

          <View style={{ gap: 6 }}>
            <Text style={[styles.label, { color: colors.textMuted }]}>
              Username Unik (huruf kecil, angka, underscore, 3–24 karakter)
            </Text>
            <TextInput
              value={usernameInput}
              onChangeText={setUsernameInput}
              autoCapitalize="none"
              placeholder="contoh: galang_dev"
              placeholderTextColor={colors.textMuted}
              style={[styles.input, { backgroundColor: colors.bg, borderColor: colors.border, color: colors.text }]}
            />
          </View>

          <GradientButton
            title="Simpan Profil"
            icon="checkmark"
            loading={savingProfile}
            onPress={handleSaveProfile}
          />
        </SurfaceCard>

        {/* Preferensi SNBT & Tampilan */}
        <SurfaceCard>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>
            Preferensi Aplikasi
          </Text>

          <View style={styles.switchRow}>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={[styles.rowTitle, { color: colors.text }]}>
                Aktifkan Mode Belajar SNBT
              </Text>
              <Text style={[styles.rowSub, { color: colors.textMuted }]}>
                Tampilkan kategori khusus UTBK/SNBT di halaman Fokus &amp; Belajar
              </Text>
            </View>
            <Switch
              value={showSnbt}
              onValueChange={handleToggleSnbt}
              trackColor={{ false: colors.border, true: colors.brand }}
              thumbColor="#FFFFFF"
            />
          </View>

          <View style={[styles.divider, { backgroundColor: colors.border }]} />

          <View style={styles.switchRow}>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={[styles.rowTitle, { color: colors.text }]}>
                Mode Gelap (Dark Mode)
              </Text>
              <Text style={[styles.rowSub, { color: colors.textMuted }]}>
                {isDark ? "Tema malam hangat aktif" : "Tema terang Japanese Sunset aktif"}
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

        {/* Google Calendar 2 Arah */}
        <SurfaceCard>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>
            Google Calendar 2 Arah
          </Text>
          <Text style={[styles.rowSub, { color: colors.textMuted }]}>
            {user?.google_connected
              ? `Tersambung sebagai ${user.google_email || user.email}`
              : "Hubungkan akun Google dengan izin kalender agar jadwal Jibun otomatis tersinkron."}
          </Text>

          <Pressable
            onPress={handleConnectGoogle}
            disabled={connectingGoogle}
            style={[
              styles.outlineBtn,
              { backgroundColor: colors.surfaceSoft, borderColor: colors.border },
            ]}
          >
            {connectingGoogle ? (
              <ActivityIndicator size="small" color={colors.brand} />
            ) : (
              <>
                <Ionicons name="logo-google" size={17} color={colors.brand} />
                <Text style={[styles.outlineBtnText, { color: colors.brand }]}>
                  {user?.google_connected
                    ? "Hubungkan Ulang Google (Izin 2 Arah)"
                    : "Hubungkan Google Calendar"}
                </Text>
              </>
            )}
          </Pressable>
        </SurfaceCard>

        {/* Pengingat Notifikasi Ringan */}
        <SurfaceCard>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>
            Notifikasi Pengingat Ringan
          </Text>
          {DEFAULT_REMINDERS.map((item, idx) => (
            <View
              key={item.id}
              style={[
                styles.reminderRow,
                idx > 0 && { borderTopWidth: 1, borderTopColor: colors.border },
              ]}
            >
              <View style={{ flex: 1 }}>
                <Text style={[styles.rowTitle, { color: colors.text }]}>{item.title}</Text>
                <Text style={[styles.rowSub, { color: colors.textMuted }]}>
                  {item.scheduleLabel}
                </Text>
              </View>
              {busyReminderId === item.id ? (
                <ActivityIndicator size="small" color={colors.brand} />
              ) : (
                <Switch
                  value={Boolean(reminderPrefs[item.id])}
                  onValueChange={(v) => handleToggleReminder(item.id, v)}
                  trackColor={{ false: colors.border, true: colors.brand }}
                  thumbColor="#FFFFFF"
                />
              )}
            </View>
          ))}
          <Pressable
            onPress={handleTestNotification}
            disabled={testingNotif}
            style={[styles.outlineBtn, { backgroundColor: colors.surfaceSoft, borderColor: colors.border }]}
          >
            <Ionicons name="notifications-outline" size={16} color={colors.brand} />
            <Text style={[styles.outlineBtnText, { color: colors.brand }]}>
              {testingNotif ? "Menjadwalkan..." : "Tes Notifikasi (5 detik)"}
            </Text>
          </Pressable>
        </SurfaceCard>

        <Pressable
          onPress={confirmLogout}
          style={[
            styles.logoutBtn,
            { backgroundColor: colors.card, borderColor: colors.danger },
          ]}
        >
          <Ionicons name="log-out-outline" size={19} color={colors.danger} />
          <Text style={[styles.logoutText, { color: colors.danger }]}>Keluar dari Akun</Text>
        </Pressable>

        <Text style={[styles.versionFooter, { color: colors.textMuted }]}>
          Jibun v{Constants.expoConfig?.version || "1.1.0"}
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  content: { padding: 16, paddingBottom: 32, gap: 14 },
  profileLinkRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  sectionTitle: { fontFamily: FONTS.bold, fontSize: 16, includeFontPadding: false },
  label: { fontFamily: FONTS.semibold, fontSize: 12, includeFontPadding: false },
  input: {
    borderWidth: 1,
    borderRadius: RADII.md,
    minHeight: 46,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontFamily: FONTS.medium,
    fontSize: 14,
    includeFontPadding: false,
  },
  switchRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 },
  divider: { height: 1 },
  rowTitle: { fontFamily: FONTS.bold, fontSize: 14, includeFontPadding: false },
  rowSub: { fontFamily: FONTS.regular, fontSize: 12, lineHeight: 17, includeFontPadding: false },
  outlineBtn: {
    minHeight: 44,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    borderWidth: 1,
    borderRadius: RADII.md,
    paddingVertical: 11,
  },
  outlineBtnText: {
    fontFamily: FONTS.bold,
    fontSize: 13,
    lineHeight: 17,
    includeFontPadding: false,
    textAlignVertical: "center",
  },
  reminderRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingTop: 10 },
  logoutBtn: {
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    borderWidth: 1,
    borderRadius: RADII.md,
    paddingVertical: 12,
  },
  logoutText: {
    fontFamily: FONTS.bold,
    fontSize: 15,
    lineHeight: 19,
    includeFontPadding: false,
    textAlignVertical: "center",
  },
  versionFooter: {
    fontFamily: FONTS.medium,
    fontSize: 12,
    textAlign: "center",
    marginTop: 4,
    includeFontPadding: false,
  },
});
