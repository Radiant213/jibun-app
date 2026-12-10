import React, { useEffect, useState } from "react";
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
import * as Haptics from "expo-haptics";
import * as ImagePicker from "expo-image-picker";
import { Ionicons } from "@expo/vector-icons";
import GradientButton from "../components/GradientButton";
import ScreenHeader from "../components/ScreenHeader";
import SurfaceCard from "../components/SurfaceCard";
import UserAvatar from "../components/UserAvatar";
import { changePassword, updateProfile, uploadAvatar } from "../lib/api";
import { useAuth } from "../lib/AuthContext";
import { useTheme } from "../lib/ThemeContext";
import { FONTS, RADII } from "../theme";

export default function ProfileScreen({ navigation }) {
  const { colors } = useTheme();
  const { user, setUser, refreshUser } = useAuth();

  const [nameInput, setNameInput] = useState(user?.name || "");
  const [usernameInput, setUsernameInput] = useState(user?.username || "");
  const [bioInput, setBioInput] = useState(user?.bio || "");

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    setNameInput(user?.name || "");
    setUsernameInput(user?.username || "");
    setBioInput(user?.bio || "");
  }, [user]);

  const onRefresh = async () => {
    setRefreshing(true);
    try {
      await refreshUser();
    } finally {
      setRefreshing(false);
    }
  };

  const handlePickAvatar = async () => {
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        Alert.alert(
          "Izin Galeri Diperlukan",
          "Izinkan Jibun mengakses foto agar kamu bisa memilih foto profil."
        );
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.7,
      });

      if (result.canceled || !result.assets?.[0]) {
        return;
      }

      setUploadingAvatar(true);
      const res = await uploadAvatar(result.assets[0]);
      if (res?.avatar_url) {
        setUser((prev) => (prev ? { ...prev, avatar_url: res.avatar_url } : prev));
      }
      await refreshUser();
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      Alert.alert("Foto Diperbarui", "Foto profil kamu sudah tersinkron dengan Web.");
    } catch (err) {
      Alert.alert("Gagal Upload Foto", err.message || "Pastikan ukuran foto di bawah 3 MB.");
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleSaveProfile = async () => {
    const cleanName = nameInput.trim();
    const cleanUsername = usernameInput.trim().replace(/^@+/, "");
    const cleanBio = bioInput.trim();

    if (!cleanName) {
      Alert.alert("Nama Kosong", "Display name tidak boleh kosong.");
      return;
    }
    if (cleanBio.length > 160) {
      Alert.alert("Bio Terlalu Panjang", "Bio maksimal 160 karakter.");
      return;
    }

    setSavingProfile(true);
    try {
      const updated = await updateProfile({
        name: cleanName,
        ...(cleanUsername ? { username: cleanUsername } : {}),
        bio: cleanBio,
      });
      if (updated) {
        setUser(updated);
      }
      await refreshUser();
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      Alert.alert("Profil Disimpan", "Identitas profil dan bio sudah diperbarui.");
    } catch (err) {
      Alert.alert("Gagal Menyimpan", err.message || "Periksa format @username.");
    } finally {
      setSavingProfile(false);
    }
  };

  const handleSavePassword = async () => {
    if (user?.has_password && !currentPassword) {
      Alert.alert("Password Lama Kosong", "Masukkan password saat ini.");
      return;
    }
    if (newPassword.length < 8) {
      Alert.alert("Password Terlalu Pendek", "Password baru minimal 8 karakter.");
      return;
    }
    if (newPassword !== confirmPassword) {
      Alert.alert("Konfirmasi Tidak Cocok", "Password baru dan konfirmasi harus sama.");
      return;
    }

    setSavingPassword(true);
    try {
      await changePassword({
        current_password: user?.has_password ? currentPassword : undefined,
        new_password: newPassword,
      });
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      await refreshUser();
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      Alert.alert("Password Disimpan", "Password akun Jibun berhasil diperbarui.");
    } catch (err) {
      Alert.alert("Gagal Mengubah Password", err.message || "Periksa password saat ini.");
    } finally {
      setSavingPassword(false);
    }
  };

  const displayName = user?.name || "Pengguna Jibun";

  return (
    <SafeAreaView edges={["top"]} style={[styles.safe, { backgroundColor: colors.bg }]}>
      <ScreenHeader
        title="Profil & Akun"
        subtitle="Foto profil, @username, bio & keamanan"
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
        {/* Kartu Foto Profil */}
        <SurfaceCard style={{ alignItems: "center" }}>
          <View style={styles.avatarWrap}>
            <UserAvatar name={displayName} avatarUrl={user?.avatar_url} size={92} />
            {uploadingAvatar && (
              <View style={styles.avatarLoader}>
                <ActivityIndicator size="small" color="#FFFFFF" />
              </View>
            )}
          </View>

          <View style={{ alignItems: "center", gap: 3 }}>
            <Text style={[styles.heroName, { color: colors.text }]}>{displayName}</Text>
            <Text style={[styles.heroUsername, { color: colors.brand }]}>
              {user?.username ? `@${user.username}` : user?.email || "Atur @username di bawah"}
            </Text>
          </View>

          <View style={styles.statsRow}>
            <View style={[styles.statPill, { backgroundColor: `${colors.amber}20` }]}>
              <Ionicons name="flame" size={13} color={colors.amber} />
              <Text style={[styles.statPillText, { color: colors.text }]}>
                {user?.current_streak ?? 0} hari streak
              </Text>
            </View>
            <View style={[styles.statPill, { backgroundColor: `${colors.brand}1D` }]}>
              <Ionicons name="flash" size={13} color={colors.brand} />
              <Text style={[styles.statPillText, { color: colors.brand }]}>
                {user?.total_xp ?? 0} XP
              </Text>
            </View>
          </View>

          <Pressable
            onPress={handlePickAvatar}
            disabled={uploadingAvatar}
            style={({ pressed }) => [
              styles.changePhotoBtn,
              {
                backgroundColor: colors.surfaceSoft,
                borderColor: colors.border,
                opacity: uploadingAvatar || pressed ? 0.8 : 1,
              },
            ]}
          >
            <Ionicons name="camera-outline" size={16} color={colors.brand} />
            <Text style={[styles.changePhotoText, { color: colors.brand }]}>
              {uploadingAvatar ? "Mengunggah Foto..." : "Ganti Foto"}
            </Text>
          </Pressable>
        </SurfaceCard>

        {/* Form Edit Identitas & Bio */}
        <SurfaceCard>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>Identitas &amp; Bio</Text>

          <View style={{ gap: 6 }}>
            <Text style={[styles.label, { color: colors.textMuted }]}>Display Name</Text>
            <TextInput
              value={nameInput}
              onChangeText={setNameInput}
              placeholder="Nama tampilan"
              placeholderTextColor={colors.textMuted}
              style={[
                styles.input,
                { backgroundColor: colors.bg, borderColor: colors.border, color: colors.text },
              ]}
            />
          </View>

          <View style={{ gap: 6 }}>
            <Text style={[styles.label, { color: colors.textMuted }]}>
              @username Unik (a–z, 0–9, _, 3–24 karakter)
            </Text>
            <TextInput
              value={usernameInput}
              onChangeText={setUsernameInput}
              autoCapitalize="none"
              autoCorrect={false}
              placeholder="contoh: galang_dev"
              placeholderTextColor={colors.textMuted}
              style={[
                styles.input,
                { backgroundColor: colors.bg, borderColor: colors.border, color: colors.text },
              ]}
            />
          </View>

          <View style={{ gap: 6 }}>
            <View style={styles.labelRow}>
              <Text style={[styles.label, { color: colors.textMuted }]}>Bio Singkat</Text>
              <Text style={[styles.counterText, { color: colors.textMuted }]}>
                {bioInput.length}/160
              </Text>
            </View>
            <TextInput
              value={bioInput}
              onChangeText={(txt) => setBioInput(txt.slice(0, 160))}
              placeholder="Tulis fokus atau motto harianmu..."
              placeholderTextColor={colors.textMuted}
              multiline
              style={[
                styles.input,
                styles.bioInput,
                { backgroundColor: colors.bg, borderColor: colors.border, color: colors.text },
              ]}
            />
          </View>

          <GradientButton
            title="Simpan Profil"
            icon="checkmark"
            loading={savingProfile}
            onPress={handleSaveProfile}
          />
        </SurfaceCard>

        {/* Form Ubah / Atur Password */}
        <SurfaceCard>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>
            {user?.has_password ? "Ubah Password" : "Atur Password Akun"}
          </Text>
          {!user?.has_password && (
            <Text style={[styles.helperText, { color: colors.textMuted }]}>
              Akun ini masuk dengan Google. Tambahkan password agar bisa login dengan email juga.
            </Text>
          )}

          {user?.has_password && (
            <View style={{ gap: 6 }}>
              <Text style={[styles.label, { color: colors.textMuted }]}>Password Saat Ini</Text>
              <TextInput
                value={currentPassword}
                onChangeText={setCurrentPassword}
                secureTextEntry
                placeholder="Masukkan password saat ini"
                placeholderTextColor={colors.textMuted}
                style={[
                  styles.input,
                  { backgroundColor: colors.bg, borderColor: colors.border, color: colors.text },
                ]}
              />
            </View>
          )}

          <View style={{ gap: 6 }}>
            <Text style={[styles.label, { color: colors.textMuted }]}>
              Password Baru (min. 8 karakter)
            </Text>
            <TextInput
              value={newPassword}
              onChangeText={setNewPassword}
              secureTextEntry
              placeholder="Minimal 8 karakter"
              placeholderTextColor={colors.textMuted}
              style={[
                styles.input,
                { backgroundColor: colors.bg, borderColor: colors.border, color: colors.text },
              ]}
            />
          </View>

          <View style={{ gap: 6 }}>
            <Text style={[styles.label, { color: colors.textMuted }]}>
              Konfirmasi Password Baru
            </Text>
            <TextInput
              value={confirmPassword}
              onChangeText={setConfirmPassword}
              secureTextEntry
              placeholder="Ulangi password baru"
              placeholderTextColor={colors.textMuted}
              style={[
                styles.input,
                { backgroundColor: colors.bg, borderColor: colors.border, color: colors.text },
              ]}
            />
          </View>

          <GradientButton
            title={user?.has_password ? "Perbarui Password" : "Simpan Password Baru"}
            icon="key-outline"
            loading={savingPassword}
            onPress={handleSavePassword}
          />
        </SurfaceCard>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  content: { padding: 16, paddingBottom: 32, gap: 14 },
  avatarWrap: { position: "relative" },
  avatarLoader: {
    ...StyleSheet.absoluteFillObject,
    borderRadius: 46,
    backgroundColor: "rgba(18,17,19,0.55)",
    alignItems: "center",
    justifyContent: "center",
  },
  heroName: { fontFamily: FONTS.extrabold, fontSize: 19, includeFontPadding: false },
  heroUsername: { fontFamily: FONTS.semibold, fontSize: 13, includeFontPadding: false },
  statsRow: { flexDirection: "row", gap: 8 },
  statPill: {
    minHeight: 28,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: RADII.pill,
  },
  statPillText: {
    fontFamily: FONTS.bold,
    fontSize: 12,
    lineHeight: 15,
    includeFontPadding: false,
    textAlignVertical: "center",
  },
  changePhotoBtn: {
    minHeight: 40,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
    borderWidth: 1,
    borderRadius: RADII.pill,
    paddingHorizontal: 18,
    paddingVertical: 8,
  },
  changePhotoText: {
    fontFamily: FONTS.bold,
    fontSize: 13,
    lineHeight: 17,
    includeFontPadding: false,
    textAlignVertical: "center",
  },
  sectionTitle: { fontFamily: FONTS.bold, fontSize: 16, includeFontPadding: false },
  helperText: { fontFamily: FONTS.regular, fontSize: 12, lineHeight: 17, includeFontPadding: false },
  labelRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  label: { fontFamily: FONTS.semibold, fontSize: 12, includeFontPadding: false },
  counterText: { fontFamily: FONTS.medium, fontSize: 11, includeFontPadding: false },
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
  bioInput: {
    minHeight: 84,
    textAlignVertical: "top",
  },
});
