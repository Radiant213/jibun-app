import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  AppState,
  Image,
  Modal,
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
import { CameraView, useCameraPermissions } from "expo-camera";
import * as Haptics from "expo-haptics";
import { Ionicons } from "@expo/vector-icons";
import GradientButton from "../components/GradientButton";
import ScreenHeader from "../components/ScreenHeader";
import SurfaceCard from "../components/SurfaceCard";
import {
  formatTimeHHMM,
  getAlarmProofLogs,
  getBrutalAlarms,
  triggerTestBrutalAlarm,
  updateBrutalAlarm,
} from "../lib/brutalAlarm";
import {
  canScheduleExactAlarms,
  canUseFullScreenIntent,
  isShieldNativeAvailable,
  openExactAlarmSettings,
  openFullScreenIntentSettings,
} from "../lib/jibunShield";
import { useTheme } from "../lib/ThemeContext";
import { FONTS, RADII } from "../theme";

const BARCODE_TYPES = ["ean13", "ean8", "qr", "code128", "code39", "upc_a", "upc_e"];

export function BrutalAlarmPanel({ navigation }) {
  const { colors } = useTheme();
  const [cameraPermission, requestCameraPermission] = useCameraPermissions();

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [alarms, setAlarms] = useState([]);
  const [proofLogs, setProofLogs] = useState([]);

  const [nativeAvailable, setNativeAvailable] = useState(false);
  const [exactAlarmOk, setExactAlarmOk] = useState(false);
  const [fullScreenOk, setFullScreenOk] = useState(false);
  const [testing, setTesting] = useState(false);

  // Modal daftarkan barcode
  const [scanModalAlarmId, setScanModalAlarmId] = useState(null);
  const [barcodeLabelInput, setBarcodeLabelInput] = useState("Sabun / Alat Reset");
  const scanLockRef = useRef(false);

  // Modal ubah jam alarm
  const [timeModalAlarm, setTimeModalAlarm] = useState(null);
  const [hourText, setHourText] = useState("20");
  const [minuteText, setMinuteText] = useState("30");

  // Modal preview galeri foto bukti
  const [previewProof, setPreviewProof] = useState(null);

  const loadData = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    try {
      const [alarmList, logs, exactOk, fullOk] = await Promise.all([
        getBrutalAlarms(),
        getAlarmProofLogs(),
        canScheduleExactAlarms(),
        canUseFullScreenIntent(),
      ]);
      setNativeAvailable(isShieldNativeAvailable());
      setAlarms(alarmList);
      setProofLogs(logs);
      setExactAlarmOk(exactOk);
      setFullScreenOk(fullOk);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadData(false);
    const unsub = navigation?.addListener("focus", () => loadData(false));
    const appSub = AppState.addEventListener("change", (next) => {
      if (next === "active") loadData(false);
    });
    return () => {
      unsub?.();
      appSub.remove();
    };
  }, [navigation, loadData]);

  async function handlePatchAlarm(alarmId, patch) {
    Haptics.selectionAsync().catch(() => {});
    const res = await updateBrutalAlarm(alarmId, patch);
    setAlarms(res.alarms);
  }

  async function handleTestAlarm() {
    setTesting(true);
    try {
      const res = await triggerTestBrutalAlarm(5);
      if (res?.nativeUnavailable) {
        Alert.alert(
          "Butuh Build APK Native",
          "Alarm Brutal membutuhkan modul native di build APK (.apk), tidak berjalan penuh di Expo Go."
        );
      } else {
        Alert.alert(
          "Tes Alarm Dijadwalkan",
          "Tutup layar atau buka aplikasi lain — alarm akan berbunyi tembus Silent dalam 5 detik."
        );
      }
    } catch (err) {
      Alert.alert("Gagal Mengetes Alarm", err.message || "Periksa izin Exact Alarm.");
    } finally {
      setTesting(false);
    }
  }

  async function openBarcodeRegisterModal(alarm) {
    if (!cameraPermission?.granted) {
      const res = await requestCameraPermission();
      if (!res.granted) {
        Alert.alert("Izin Kamera Ditolak", "Aktifkan kamera untuk mendaftarkan barcode.");
        return;
      }
    }
    scanLockRef.current = false;
    setBarcodeLabelInput(alarm.barcodeLabel || "Sabun / Alat Reset");
    setScanModalAlarmId(alarm.id);
  }

  async function handleRegisterBarcode(result) {
    if (!scanModalAlarmId || scanLockRef.current) return;
    const value = String(result?.data || "").trim();
    if (!value) return;

    scanLockRef.current = true;
    await handlePatchAlarm(scanModalAlarmId, {
      missionType: "barcode",
      barcodeValue: value,
      barcodeLabel: barcodeLabelInput.trim() || value,
    });
    setScanModalAlarmId(null);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    Alert.alert("Barcode Terdaftar", `Kode ${value} tersimpan sebagai misi alarm.`);
  }

  function openEditTime(alarm) {
    setTimeModalAlarm(alarm);
    setHourText(String(alarm.hour).padStart(2, "0"));
    setMinuteText(String(alarm.minute).padStart(2, "0"));
  }

  async function handleSaveTime() {
    if (!timeModalAlarm) return;
    const h = parseInt(hourText, 10);
    const m = parseInt(minuteText, 10);
    if (Number.isNaN(h) || Number.isNaN(m) || h < 0 || h > 23 || m < 0 || m > 59) {
      Alert.alert("Jam Tidak Valid", "Masukkan jam 00–23 dan menit 00–59.");
      return;
    }
    await handlePatchAlarm(timeModalAlarm.id, { hour: h, minute: m });
    setTimeModalAlarm(null);
  }

  if (loading) {
    return (
      <View style={styles.centerBox}>
        <ActivityIndicator size="large" color={colors.brand} />
      </View>
    );
  }

  return (
    <>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => loadData(true)}
            tintColor={colors.brand}
          />
        }
      >
        {!nativeAvailable && (
          <View
            style={[
              styles.noticeBox,
              { backgroundColor: `${colors.amber}22`, borderColor: colors.amber },
            ]}
          >
            <Ionicons name="information-circle" size={18} color={colors.amber} />
            <Text style={[styles.noticeText, { color: colors.text }]}>
              Mesin Alarm Brutal berjalan di build APK native Android (.apk).
            </Text>
          </View>
        )}

        <SurfaceCard>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>
            Izin Sistem Alarm Android
          </Text>

          <PermStatusRow
            title="Alarm Akurat (Exact Alarm)"
            desc="Agar alarm tembus mode Doze & hemat baterai"
            granted={exactAlarmOk}
            onPress={openExactAlarmSettings}
            colors={colors}
          />
          <View style={[styles.divider, { backgroundColor: colors.border }]} />
          <PermStatusRow
            title="Layar Penuh (Full-Screen Alert)"
            desc="Agar misi kamera langsung muncul saat layar terkunci"
            granted={fullScreenOk}
            onPress={openFullScreenIntentSettings}
            colors={colors}
          />

          <GradientButton
            title={testing ? "Menjadwalkan..." : "Tes Alarm Brutal (5 Detik)"}
            icon="volume-high"
            loading={testing}
            onPress={handleTestAlarm}
          />
        </SurfaceCard>

        <View
          style={[
            styles.infoBox,
            { backgroundColor: `${colors.leaf}16`, borderColor: `${colors.leaf}55` },
          ]}
        >
          <Ionicons name="checkmark-done-circle" size={18} color={colors.leaf} />
          <Text style={[styles.infoText, { color: colors.text }]}>
            Auto-skip cerdas: jika After-PKL, Home Reset, atau Weekend Anchor sudah tuntas
            sebelum jamnya, alarm hari itu dilewati otomatis!
          </Text>
        </View>

        {alarms.map((alarm) => (
          <SurfaceCard key={alarm.id}>
            <View style={styles.rowBetween}>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={[styles.alarmTitle, { color: colors.text }]}>{alarm.title}</Text>
                <Text style={[styles.subText, { color: colors.textMuted }]}>
                  {alarm.scheduleLabel}
                </Text>
              </View>

              <Pressable
                onPress={() => openEditTime(alarm)}
                style={[
                  styles.timeBadge,
                  { backgroundColor: colors.surfaceSoft, borderColor: colors.border },
                ]}
              >
                <Text style={[styles.timeText, { color: colors.brand }]}>
                  {formatTimeHHMM(alarm.hour, alarm.minute)}
                </Text>
              </Pressable>

              <Switch
                value={Boolean(alarm.enabled)}
                onValueChange={(val) => handlePatchAlarm(alarm.id, { enabled: val })}
                trackColor={{ false: colors.border, true: colors.brand }}
                thumbColor="#FFFFFF"
              />
            </View>

            <View style={styles.missionPickRow}>
              <Pressable
                onPress={() => handlePatchAlarm(alarm.id, { missionType: "photo" })}
                style={[
                  styles.missionChip,
                  {
                    backgroundColor:
                      alarm.missionType === "photo" ? `${colors.brand}22` : colors.bg,
                    borderColor: alarm.missionType === "photo" ? colors.brand : colors.border,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.missionChipText,
                    { color: alarm.missionType === "photo" ? colors.brand : colors.textMuted },
                  ]}
                >
                  Live Photo Proof
                </Text>
              </Pressable>

              <Pressable
                onPress={() => handlePatchAlarm(alarm.id, { missionType: "barcode" })}
                style={[
                  styles.missionChip,
                  {
                    backgroundColor:
                      alarm.missionType === "barcode" ? `${colors.brand}22` : colors.bg,
                    borderColor: alarm.missionType === "barcode" ? colors.brand : colors.border,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.missionChipText,
                    { color: alarm.missionType === "barcode" ? colors.brand : colors.textMuted },
                  ]}
                >
                  Scan Barcode / QR
                </Text>
              </Pressable>
            </View>

            {alarm.missionType === "barcode" && (
              <View
                style={[
                  styles.barcodeBox,
                  { backgroundColor: colors.bg, borderColor: colors.border },
                ]}
              >
                <View style={{ flex: 1 }}>
                  <Text style={[styles.barcodeInfo, { color: colors.text }]}>
                    {alarm.barcodeValue
                      ? `${alarm.barcodeLabel || "Barcode"} (${alarm.barcodeValue})`
                      : "Belum ada barcode (fallback sementara ke Foto)"}
                  </Text>
                </View>
                <Pressable
                  onPress={() => openBarcodeRegisterModal(alarm)}
                  style={[styles.scanBtn, { backgroundColor: colors.surfaceSoft }]}
                >
                  <Ionicons name="barcode-outline" size={16} color={colors.brand} />
                  <Text style={[styles.scanBtnText, { color: colors.brand }]}>
                    {alarm.barcodeValue ? "Ganti" : "Scan"}
                  </Text>
                </Pressable>
              </View>
            )}

            <View style={[styles.followUpRow, { borderTopColor: colors.border }]}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.followUpTitle, { color: colors.text }]}>
                  Cek Susulan 5 Menit
                </Text>
                <Text style={[styles.subText, { color: colors.textMuted }]}>
                  Setelah scan barcode, alarm minta 1 foto bukti selesai 5 mnt lagi
                </Text>
              </View>
              <Switch
                value={Boolean(alarm.requireFollowUpPhoto)}
                onValueChange={(val) =>
                  handlePatchAlarm(alarm.id, { requireFollowUpPhoto: val })
                }
                trackColor={{ false: colors.border, true: colors.brand }}
                thumbColor="#FFFFFF"
              />
            </View>
          </SurfaceCard>
        ))}

        {/* Galeri Bukti 7 Hari */}
        <SurfaceCard>
          <View style={styles.rowBetween}>
            <Text style={[styles.sectionTitle, { color: colors.text }]}>
              Galeri Bukti Alarm (7 Hari)
            </Text>
            <Text style={[styles.subText, { color: colors.brand }]}>
              {proofLogs.length} bukti
            </Text>
          </View>
          {proofLogs.length === 0 ? (
            <Text style={[styles.subText, { color: colors.textMuted }]}>
              Belum ada bukti foto/barcode tersimpan dalam 7 hari terakhir.
            </Text>
          ) : (
            <View style={styles.galleryGrid}>
              {proofLogs.slice(0, 12).map((log) => (
                <Pressable
                  key={log.id}
                  onPress={() => setPreviewProof(log)}
                  style={[
                    styles.galleryTile,
                    { backgroundColor: colors.bg, borderColor: colors.border },
                  ]}
                >
                  {log.uri ? (
                    <Image source={{ uri: log.uri }} style={styles.galleryImage} />
                  ) : (
                    <View style={[styles.galleryBarcode, { backgroundColor: colors.surfaceSoft }]}>
                      <Ionicons name="qr-code" size={24} color={colors.brand} />
                    </View>
                  )}
                  <Text style={[styles.galleryTitle, { color: colors.text }]} numberOfLines={1}>
                    {log.title}
                  </Text>
                  <Text style={[styles.galleryMeta, { color: colors.textMuted }]} numberOfLines={1}>
                    {log.method === "barcode" ? log.barcodeValue : "Foto Live"}
                  </Text>
                </Pressable>
              ))}
            </View>
          )}
        </SurfaceCard>
      </ScrollView>

      {/* Modal Preview Foto Bukti */}
      <Modal
        visible={Boolean(previewProof)}
        transparent
        statusBarTranslucent
        animationType="fade"
        onRequestClose={() => setPreviewProof(null)}
      >
        <View style={styles.modalBackdrop}>
          <SurfaceCard style={{ gap: 12 }}>
            <View style={styles.rowBetween}>
              <Text style={[styles.sectionTitle, { color: colors.text }]}>
                {previewProof?.title}
              </Text>
              <Pressable onPress={() => setPreviewProof(null)}>
                <Ionicons name="close" size={22} color={colors.textMuted} />
              </Pressable>
            </View>
            {previewProof?.uri ? (
              <Image source={{ uri: previewProof.uri }} style={styles.previewImg} />
            ) : (
              <View style={[styles.previewBarcodeBox, { backgroundColor: colors.surfaceSoft }]}>
                <Ionicons name="barcode" size={44} color={colors.brand} />
                <Text style={[styles.alarmTitle, { color: colors.text }]}>
                  {previewProof?.barcodeValue}
                </Text>
              </View>
            )}
            <Text style={[styles.subText, { color: colors.textMuted }]}>
              Diambil: {previewProof ? new Date(previewProof.capturedAt).toLocaleString("id-ID") : ""}
            </Text>
          </SurfaceCard>
        </View>
      </Modal>

      {/* Modal Daftarkan Barcode */}
      <Modal
        visible={Boolean(scanModalAlarmId)}
        animationType="slide"
        onRequestClose={() => setScanModalAlarmId(null)}
      >
        <SafeAreaView style={[styles.modalFull, { backgroundColor: "#121113" }]}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitleLight}>Scan Barcode Benda Nyata</Text>
            <Pressable onPress={() => setScanModalAlarmId(null)}>
              <Text style={{ fontFamily: FONTS.bold, color: "#FFB703" }}>Batal</Text>
            </Pressable>
          </View>
          <TextInput
            value={barcodeLabelInput}
            onChangeText={setBarcodeLabelInput}
            placeholder="Nama benda (mis. Sabun Cuci Piring)"
            placeholderTextColor="#8B837D"
            style={styles.barcodeLabelInput}
          />
          <View style={styles.modalCameraWrap}>
            <CameraView
              style={StyleSheet.absoluteFill}
              facing="back"
              onBarcodeScanned={handleRegisterBarcode}
              barcodeScannerSettings={{ barcodeTypes: BARCODE_TYPES }}
            />
            <View pointerEvents="none" style={styles.scanTargetBox} />
          </View>
          <Text style={styles.modalHintLight}>
            Arahkan kamera ke barcode botol sabun, deterjen, atau buku di kamar.
          </Text>
        </SafeAreaView>
      </Modal>

      {/* Modal Ubah Jam */}
      <Modal
        visible={Boolean(timeModalAlarm)}
        transparent
        statusBarTranslucent
        animationType="fade"
        onRequestClose={() => setTimeModalAlarm(null)}
      >
        <View style={styles.modalBackdrop}>
          <SurfaceCard style={{ gap: 14 }}>
            <Text style={[styles.sectionTitle, { color: colors.text }]}>
              Atur Jam {timeModalAlarm?.title}
            </Text>
            <View style={styles.timeInputRow}>
              <TextInput
                value={hourText}
                onChangeText={setHourText}
                keyboardType="number-pad"
                maxLength={2}
                style={[
                  styles.timeInput,
                  { color: colors.text, borderColor: colors.border, backgroundColor: colors.bg },
                ]}
              />
              <Text style={[styles.timeColon, { color: colors.text }]}>:</Text>
              <TextInput
                value={minuteText}
                onChangeText={setMinuteText}
                keyboardType="number-pad"
                maxLength={2}
                style={[
                  styles.timeInput,
                  { color: colors.text, borderColor: colors.border, backgroundColor: colors.bg },
                ]}
              />
            </View>
            <View style={styles.modalActions}>
              <Pressable
                onPress={() => setTimeModalAlarm(null)}
                style={[styles.modalBtn, { backgroundColor: colors.surfaceSoft }]}
              >
                <Text style={{ fontFamily: FONTS.bold, color: colors.text }}>Batal</Text>
              </Pressable>
              <Pressable
                onPress={handleSaveTime}
                style={[styles.modalBtn, { backgroundColor: colors.brand }]}
              >
                <Text style={{ fontFamily: FONTS.bold, color: "#FFFFFF" }}>Simpan</Text>
              </Pressable>
            </View>
          </SurfaceCard>
        </View>
      </Modal>
    </>
  );
}

export default function BrutalAlarmScreen({ navigation }) {
  const { colors } = useTheme();
  return (
    <SafeAreaView edges={["top"]} style={[styles.safe, { backgroundColor: colors.bg }]}>
      <ScreenHeader
        title="Jibun Brutal Alarm"
        subtitle="Alarm keras ber-misi kamera & bukti 7 hari"
        onBack={() => navigation.goBack()}
      />
      <BrutalAlarmPanel navigation={navigation} />
    </SafeAreaView>
  );
}

function PermStatusRow({ title, desc, granted, onPress, colors }) {
  return (
    <View style={styles.permRow}>
      <View style={{ flex: 1, gap: 2 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          <Text style={[styles.followUpTitle, { color: colors.text }]}>{title}</Text>
          <View
            style={[
              styles.pill,
              { backgroundColor: granted ? `${colors.leaf}22` : `${colors.amber}25` },
            ]}
          >
            <Text
              style={{
                fontFamily: FONTS.bold,
                fontSize: 11,
                lineHeight: 14,
                includeFontPadding: false,
                textAlignVertical: "center",
                color: granted ? colors.leaf : colors.amber,
              }}
            >
              {granted ? "Aktif" : "Belum"}
            </Text>
          </View>
        </View>
        <Text style={[styles.subText, { color: colors.textMuted }]}>{desc}</Text>
      </View>
      <Pressable
        onPress={onPress}
        style={[
          styles.smallBtn,
          { backgroundColor: granted ? colors.surfaceSoft : colors.brand },
        ]}
      >
        <Text
          style={{
            fontFamily: FONTS.bold,
            fontSize: 12,
            lineHeight: 16,
            includeFontPadding: false,
            textAlignVertical: "center",
            color: granted ? colors.text : "#FFFFFF",
          }}
        >
          {granted ? "Cek" : "Izinkan"}
        </Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  centerBox: { flex: 1, alignItems: "center", justifyContent: "center" },
  content: { padding: 16, paddingBottom: 32, gap: 14 },
  noticeBox: { flexDirection: "row", alignItems: "center", gap: 10, borderWidth: 1, borderRadius: RADII.md, padding: 12 },
  noticeText: { flex: 1, fontFamily: FONTS.semibold, fontSize: 12, lineHeight: 17, includeFontPadding: false },
  sectionTitle: { fontFamily: FONTS.bold, fontSize: 16, includeFontPadding: false },
  divider: { height: 1 },
  permRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  pill: { minHeight: 22, paddingHorizontal: 8, paddingVertical: 3, borderRadius: RADII.pill, alignItems: "center", justifyContent: "center" },
  smallBtn: { minHeight: 34, paddingHorizontal: 12, paddingVertical: 7, borderRadius: RADII.sm, alignItems: "center", justifyContent: "center" },
  infoBox: { flexDirection: "row", alignItems: "center", gap: 10, borderWidth: 1, borderRadius: RADII.md, padding: 12 },
  infoText: { flex: 1, fontFamily: FONTS.semibold, fontSize: 12, lineHeight: 17, includeFontPadding: false },
  rowBetween: { flexDirection: "row", alignItems: "center", gap: 8, justifyContent: "space-between" },
  alarmTitle: { fontFamily: FONTS.bold, fontSize: 15, includeFontPadding: false },
  subText: { fontFamily: FONTS.regular, fontSize: 12, lineHeight: 17, includeFontPadding: false },
  timeBadge: { minHeight: 34, borderWidth: 1, borderRadius: RADII.sm, paddingHorizontal: 10, paddingVertical: 6, alignItems: "center", justifyContent: "center" },
  timeText: { fontFamily: FONTS.extrabold, fontSize: 14, lineHeight: 18, includeFontPadding: false, textAlignVertical: "center" },
  missionPickRow: { flexDirection: "row", gap: 8 },
  missionChip: { flex: 1, minHeight: 36, borderWidth: 1, borderRadius: RADII.md, paddingVertical: 8, alignItems: "center", justifyContent: "center" },
  missionChipText: { fontFamily: FONTS.bold, fontSize: 12, lineHeight: 16, includeFontPadding: false, textAlignVertical: "center" },
  barcodeBox: { flexDirection: "row", alignItems: "center", gap: 8, borderWidth: 1, borderRadius: RADII.sm, padding: 10 },
  barcodeInfo: { fontFamily: FONTS.semibold, fontSize: 12, includeFontPadding: false },
  scanBtn: { minHeight: 32, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 4, paddingHorizontal: 10, paddingVertical: 6, borderRadius: RADII.sm },
  scanBtnText: { fontFamily: FONTS.bold, fontSize: 12, lineHeight: 16, includeFontPadding: false, textAlignVertical: "center" },
  followUpRow: { flexDirection: "row", alignItems: "center", gap: 10, borderTopWidth: 1, paddingTop: 10 },
  followUpTitle: { fontFamily: FONTS.bold, fontSize: 13, includeFontPadding: false },
  galleryGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  galleryTile: { width: "31.5%", borderWidth: 1, borderRadius: RADII.md, padding: 6, gap: 4 },
  galleryImage: { width: "100%", height: 74, borderRadius: RADII.sm },
  galleryBarcode: { width: "100%", height: 74, borderRadius: RADII.sm, alignItems: "center", justifyContent: "center" },
  galleryTitle: { fontFamily: FONTS.bold, fontSize: 11, includeFontPadding: false },
  galleryMeta: { fontFamily: FONTS.regular, fontSize: 10, includeFontPadding: false },
  previewImg: { width: "100%", height: 280, borderRadius: RADII.md },
  previewBarcodeBox: { height: 150, borderRadius: RADII.md, alignItems: "center", justifyContent: "center", gap: 8 },
  modalFull: { flex: 1, padding: 16, gap: 12 },
  modalHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  modalTitleLight: { fontFamily: FONTS.extrabold, color: "#F7F3EE", fontSize: 17, includeFontPadding: false },
  barcodeLabelInput: { backgroundColor: "#1B191D", borderColor: "#2C2830", borderWidth: 1, borderRadius: RADII.md, minHeight: 44, color: "#F7F3EE", paddingHorizontal: 12, paddingVertical: 10, fontFamily: FONTS.medium, fontSize: 14, includeFontPadding: false },
  modalCameraWrap: { flex: 1, borderRadius: RADII.lg, overflow: "hidden", justifyContent: "center", alignItems: "center" },
  scanTargetBox: { width: 220, height: 140, borderWidth: 2, borderColor: "#FFB703", borderRadius: 16 },
  modalHintLight: { fontFamily: FONTS.regular, color: "#C2B8AE", fontSize: 12, textAlign: "center", includeFontPadding: false },
  modalBackdrop: { flex: 1, backgroundColor: "rgba(10,9,11,0.65)", justifyContent: "center", padding: 24 },
  timeInputRow: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 10 },
  timeInput: { width: 72, minHeight: 54, borderWidth: 1, borderRadius: RADII.md, textAlign: "center", textAlignVertical: "center", fontFamily: FONTS.extrabold, fontSize: 24, paddingVertical: 10, includeFontPadding: false },
  timeColon: { fontFamily: FONTS.extrabold, fontSize: 24, includeFontPadding: false },
  modalActions: { flexDirection: "row", gap: 10 },
  modalBtn: { flex: 1, minHeight: 44, borderRadius: RADII.md, paddingVertical: 10, alignItems: "center", justifyContent: "center" },
});
