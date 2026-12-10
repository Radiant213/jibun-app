import React, { useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import JibunLogo from "../components/JibunLogo";
import { registerUser } from "../lib/api";
import { useAuth } from "../lib/AuthContext";
import { useTheme } from "../lib/ThemeContext";
import { RADII } from "../theme";

export default function RegisterScreen({ navigation }) {
  const { colors } = useTheme();
  const { applySession, loginWithGoogle } = useAuth();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);

  const handleRegister = async () => {
    if (!name.trim() || !email.trim() || password.length < 6) return;
    setLoading(true);
    setError("");
    try {
      const res = await registerUser({ name: name.trim(), email: email.trim(), password });
      await applySession(res.token, res.user);
    } catch (err) {
      setError(err.message || "Gagal membuat akun. Coba lagi.");
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleLogin = async () => {
    setGoogleLoading(true);
    setError("");
    try {
      await loginWithGoogle();
    } catch (err) {
      setError(err.message || "Gagal daftar dengan Google.");
    } finally {
      setGoogleLoading(false);
    }
  };

  const busy = loading || googleLoading;

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.bg }]}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
      >
        <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
          <View style={styles.logoWrap}>
            <View style={[styles.logoBox, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <JibunLogo size={52} />
            </View>
            <Text style={[styles.brandTitle, { color: colors.text }]}>Jibun</Text>
          </View>

          <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Text style={[styles.heading, { color: colors.text }]}>Buat Akun Baru</Text>

            <Text style={[styles.label, { color: colors.textMuted }]}>Nama</Text>
            <TextInput
              style={[styles.input, { backgroundColor: colors.bg, borderColor: colors.border, color: colors.text }]}
              placeholder="Nama lengkap"
              placeholderTextColor={colors.textMuted}
              value={name}
              onChangeText={setName}
            />

            <Text style={[styles.label, { color: colors.textMuted }]}>Email</Text>
            <TextInput
              style={[styles.input, { backgroundColor: colors.bg, borderColor: colors.border, color: colors.text }]}
              placeholder="nama@email.com"
              placeholderTextColor={colors.textMuted}
              autoCapitalize="none"
              keyboardType="email-address"
              value={email}
              onChangeText={setEmail}
            />

            <Text style={[styles.label, { color: colors.textMuted }]}>Password (min. 6 karakter)</Text>
            <TextInput
              style={[styles.input, { backgroundColor: colors.bg, borderColor: colors.border, color: colors.text }]}
              placeholder="Password"
              placeholderTextColor={colors.textMuted}
              secureTextEntry
              value={password}
              onChangeText={setPassword}
            />

            {!!error && (
              <View style={[styles.errorBox, { backgroundColor: `${colors.danger}18` }]}>
                <Text style={[styles.errorText, { color: colors.danger }]}>{error}</Text>
              </View>
            )}

            <Pressable
              onPress={handleRegister}
              disabled={busy || !name.trim() || !email.trim() || password.length < 6}
              style={({ pressed }) => [
                styles.primaryBtn,
                {
                  backgroundColor: colors.brand,
                  opacity:
                    busy || !name.trim() || !email.trim() || password.length < 6
                      ? 0.55
                      : pressed
                        ? 0.88
                        : 1,
                },
              ]}
            >
              {loading ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={styles.primaryBtnText}>Daftar Sekarang</Text>
              )}
            </Pressable>

            <View style={styles.dividerRow}>
              <View style={[styles.dividerLine, { backgroundColor: colors.border }]} />
              <Text style={[styles.dividerText, { color: colors.textMuted }]}>atau</Text>
              <View style={[styles.dividerLine, { backgroundColor: colors.border }]} />
            </View>

            <Pressable
              onPress={handleGoogleLogin}
              disabled={busy}
              style={({ pressed }) => [
                styles.googleBtn,
                {
                  backgroundColor: colors.bg,
                  borderColor: colors.border,
                  opacity: busy ? 0.55 : pressed ? 0.82 : 1,
                },
              ]}
            >
              {googleLoading ? (
                <ActivityIndicator size="small" color={colors.brand} />
              ) : (
                <>
                  <Ionicons name="logo-google" size={18} color={colors.brand} />
                  <Text style={[styles.googleBtnText, { color: colors.text }]}>
                    Lanjutkan dengan Google
                  </Text>
                </>
              )}
            </Pressable>

            <Pressable onPress={() => navigation.goBack()} style={styles.linkBtn}>
              <Text style={[styles.linkText, { color: colors.textMuted }]}>
                Sudah punya akun? <Text style={{ color: colors.brand, fontWeight: "700" }}>Masuk di sini</Text>
              </Text>
            </Pressable>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  flex: { flex: 1 },
  container: { flexGrow: 1, justifyContent: "center", padding: 22 },
  logoWrap: { alignItems: "center", marginBottom: 20 },
  logoBox: {
    width: 72,
    height: 72,
    borderRadius: 22,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 10,
  },
  brandTitle: { fontSize: 28, fontWeight: "800" },
  card: { borderRadius: RADII.lg, borderWidth: 1, padding: 20 },
  heading: { fontSize: 20, fontWeight: "700", marginBottom: 12 },
  label: { fontSize: 12, fontWeight: "600", marginBottom: 6, marginTop: 10 },
  input: { borderWidth: 1, borderRadius: RADII.md, paddingHorizontal: 14, paddingVertical: 12, fontSize: 15 },
  errorBox: { borderRadius: RADII.sm, padding: 10, marginTop: 14 },
  errorText: { fontSize: 13, fontWeight: "600" },
  primaryBtn: {
    borderRadius: RADII.md,
    paddingVertical: 14,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 18,
  },
  primaryBtnText: { color: "#FFFFFF", fontSize: 15, fontWeight: "700" },
  dividerRow: { flexDirection: "row", alignItems: "center", gap: 10, marginVertical: 14 },
  dividerLine: { flex: 1, height: 1 },
  dividerText: { fontSize: 12, fontWeight: "600" },
  googleBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    borderWidth: 1,
    borderRadius: RADII.md,
    paddingVertical: 13,
  },
  googleBtnText: { fontSize: 14, fontWeight: "700" },
  linkBtn: { marginTop: 16, alignItems: "center" },
  linkText: { fontSize: 13 },
});
