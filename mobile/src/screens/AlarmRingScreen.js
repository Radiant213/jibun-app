import { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  BackHandler,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { CameraView, useCameraPermissions } from "expo-camera";
import * as Haptics from "expo-haptics";
import { Ionicons } from "@expo/vector-icons";
import {
  addAlarmProofLog,
  getEffectiveMissionType,
  scheduleFollowUpAlarm,
  snoozeOutsideAlarm,
  validateLivePhotoProof,
} from "../lib/brutalAlarm";
import { markAlarmCompletedToday, stopActiveAlarm } from "../lib/jibunShield";
import { useTheme } from "../lib/ThemeContext";
import { FONTS, RADII } from "../theme";

const HOLD_DURATION_MS = 10_000;
const HOLD_TICK_MS = 50;
const BARCODE_TYPES = ["ean13", "ean8", "qr", "code128", "code39", "upc_a", "upc_e"];

export default function AlarmRingScreen({ alarm, onResolved }) {
  const { colors } = useTheme();
  const [permission, requestPermission] = useCameraPermissions();

  const cameraRef = useRef(null);
  const scanLockRef = useRef(false);
  const holdTimerRef = useRef(null);

  const [cameraReady, setCameraReady] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState("");
  const [isErrorMsg, setIsErrorMsg] = useState(false);
  const [holdMs, setHoldMs] = useState(0);

  const effectiveMission = getEffectiveMissionType(alarm);

  // Kunci tombol Back Android selama alarm masih berbunyi.
  useEffect(() => {
    const sub = BackHandler.addEventListener("hardwareBackPress", () => true);
    return () => sub.remove();
  }, []);

  useEffect(() => {
    return () => {
      if (holdTimerRef.current) {
        clearInterval(holdTimerRef.current);
      }
    };
  }, []);

  async function finishAlarmSuccessfully({ method, uri = "", barcodeValue = "" }) {
    setBusy(true);
    try {
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(
        () => {}
      );
      await stopActiveAlarm();

      await addAlarmProofLog({
        alarmId: alarm?.id || "alarm",
        title: alarm?.title || "Alarm Jibun",
        method,
        uri,
        barcodeValue,
      });

      if (!alarm?.isTest) {
        const doneKey = alarm?.linkedTaskKey || alarm?.id;
        if (doneKey && !(method === "barcode" && alarm?.requireFollowUpPhoto)) {
          await markAlarmCompletedToday(doneKey);
        }
      }

      if (
        method === "barcode" &&
        alarm?.requireFollowUpPhoto &&
        !alarm?.isFollowUp
      ) {
        await scheduleFollowUpAlarm(alarm, 5);
        Alert.alert(
          "Barcode Cocok — Alarm Mati",
          "Cek Susulan 5 Menit sudah dijadwalkan untuk meminta foto bukti tugas selesai."
        );
      }

      onResolved?.();
    } catch (err) {
      setIsErrorMsg(true);
      setStatusMsg(err.message || "Gagal menghentikan alarm.");
      setBusy(false);
    }
  }

  async function handleBarcodeScanned(result) {
    if (effectiveMission !== "barcode" || busy || scanLockRef.current) return;
    const scanned = String(result?.data || "").trim();
    if (!scanned) return;

    scanLockRef.current = true;
    const expected = String(alarm?.barcodeValue || "").trim();

    if (scanned === expected) {
      setIsErrorMsg(false);
      setStatusMsg(`Barcode cocok: ${scanned}`);
      await finishAlarmSuccessfully({ method: "barcode", barcodeValue: scanned });
      return;
    }

    setIsErrorMsg(true);
    setStatusMsg(
      `Barcode tidak cocok (${scanned}). Scan: ${alarm?.barcodeLabel || expected}`
    );
    await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(
      () => {}
    );
    setTimeout(() => {
      scanLockRef.current = false;
    }, 1500);
  }

  async function handleTakeProofPhoto() {
    if (busy || !cameraRef.current || !cameraReady) return;
    setBusy(true);
    setStatusMsg("");
    setIsErrorMsg(false);

    try {
      const captured = await cameraRef.current.takePictureAsync({
        quality: 0.45,
        base64: true,
        skipProcessing: false,
      });

      const validation = validateLivePhotoProof(captured);
      if (!validation.ok) {
        setIsErrorMsg(true);
        setStatusMsg(validation.reason);
        await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(
          () => {}
        );
        setBusy(false);
        return;
      }

      await finishAlarmSuccessfully({ method: "photo", uri: captured.uri });
    } catch (err) {
      setIsErrorMsg(true);
      setStatusMsg(err.message || "Gagal mengambil foto bukti.");
      setBusy(false);
    }
  }

  function startHoldSnooze() {
    if (busy || holdTimerRef.current) return;
    setHoldMs(0);
    const startedAt = Date.now();
    let lastPulseStep = 0;

    holdTimerRef.current = setInterval(async () => {
      const elapsed = Date.now() - startedAt;
      if (elapsed >= HOLD_DURATION_MS) {
        clearInterval(holdTimerRef.current);
        holdTimerRef.current = null;
        setHoldMs(HOLD_DURATION_MS);
        setBusy(true);
        try {
          await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(
            () => {}
          );
          await snoozeOutsideAlarm(alarm, 30);
          Alert.alert("Alarm Ditunda 30 Menit", "Pastikan tetap selesaikan saat tiba.");
          onResolved?.();
        } catch (err) {
          setIsErrorMsg(true);
          setStatusMsg(err.message || "Gagal menunda alarm.");
          setBusy(false);
        }
        return;
      }

      const step = Math.floor(elapsed / 2000);
      if (step > lastPulseStep) {
        lastPulseStep = step;
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
      }
      setHoldMs(elapsed);
    }, HOLD_TICK_MS);
  }

  function cancelHoldSnooze() {
    if (holdTimerRef.current) {
      clearInterval(holdTimerRef.current);
      holdTimerRef.current = null;
    }
    setHoldMs(0);
  }

  const holdPct = Math.min(100, Math.round((holdMs / HOLD_DURATION_MS) * 100));
  const holdRemainSec = Math.max(0, Math.ceil((HOLD_DURATION_MS - holdMs) / 1000));

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: "#121113" }]}>
      <View style={styles.container}>
        {/* Header Status Alarm */}
        <View style={styles.header}>
          <View style={styles.badge}>
            <Ionicons name="alarm" size={14} color="#FFB703" />
            <Text style={styles.badgeText}>
              {alarm?.isFollowUp ? "CEK SUSULAN 5 MENIT" : "ALARM BRUTAL AKTIF"}
            </Text>
          </View>
          <Text style={styles.title}>{alarm?.title || "Waktunya Eksekusi!"}</Text>
          <Text style={styles.subtitle}>
            {effectiveMission === "barcode"
              ? `Misi Scan Barcode: ${alarm?.barcodeLabel || alarm?.barcodeValue}`
              : alarm?.isFollowUp
                ? "Ambil 1 foto bukti langsung tugas sudah selesai."
                : "Ambil foto bukti langsung untuk mematikan alarm."}
          </Text>
        </View>

        {/* Area Kamera Misi */}
        <View style={[styles.cameraFrame, { borderColor: colors.brand }]}>
          {!permission?.granted ? (
            <View style={styles.permBox}>
              <Ionicons name="camera-outline" size={44} color="#FFB703" />
              <Text style={styles.permTitle}>Izin Kamera Diperlukan</Text>
              <Text style={styles.permDesc}>
                Alarm hanya bisa dimatikan lewat verifikasi kamera langsung.
              </Text>
              <Pressable
                onPress={requestPermission}
                style={({ pressed }) => [
                  styles.permBtn,
                  { backgroundColor: colors.brand, opacity: pressed ? 0.85 : 1 },
                ]}
              >
                <Text style={styles.permBtnText}>Izinkan Kamera</Text>
              </Pressable>
            </View>
          ) : (
            <>
              <CameraView
                ref={cameraRef}
                style={StyleSheet.absoluteFill}
                facing="back"
                enableTorch={torchOn}
                onCameraReady={() => setCameraReady(true)}
                onBarcodeScanned={
                  effectiveMission === "barcode" ? handleBarcodeScanned : undefined
                }
                barcodeScannerSettings={
                  effectiveMission === "barcode"
                    ? { barcodeTypes: BARCODE_TYPES }
                    : undefined
                }
              />

              <Pressable
                onPress={() => setTorchOn((v) => !v)}
                style={styles.torchBtn}
              >
                <Ionicons
                  name={torchOn ? "flashlight" : "flashlight-outline"}
                  size={20}
                  color={torchOn ? "#FFB703" : "#FFFFFF"}
                />
                <Text style={styles.torchText}>{torchOn ? "Senter ON" : "Senter"}</Text>
              </Pressable>

              {effectiveMission === "barcode" && (
                <View pointerEvents="none" style={styles.scanOverlay}>
                  <View style={styles.scanTarget} />
                  <Text style={styles.scanHint}>
                    Arahkan ke barcode: {alarm?.barcodeLabel || alarm?.barcodeValue}
                  </Text>
                </View>
              )}
            </>
          )}
        </View>

        {!!statusMsg && (
          <View
            style={[
              styles.msgBox,
              {
                backgroundColor: isErrorMsg ? "rgba(240,84,79,0.2)" : "rgba(56,176,0,0.2)",
                borderColor: isErrorMsg ? "#F0544F" : "#38B000",
              },
            ]}
          >
            <Text style={styles.msgText}>{statusMsg}</Text>
          </View>
        )}

        {/* Tombol Eksekusi Misi */}
        {effectiveMission === "photo" && permission?.granted && (
          <Pressable
            onPress={handleTakeProofPhoto}
            disabled={busy || !cameraReady}
            style={({ pressed }) => [
              styles.captureBtn,
              {
                backgroundColor: colors.brand,
                opacity: pressed || busy || !cameraReady ? 0.75 : 1,
              },
            ]}
          >
            {busy ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <>
                <Ionicons name="camera" size={20} color="#FFFFFF" />
                <Text style={styles.captureText}>Ambil Foto Bukti & Matikan Alarm</Text>
              </>
            )}
          </Pressable>
        )}

        {/* Pintu Tunda 30 mnt — Harus Tahan 10 Detik Penuh */}
        <Pressable
          onPressIn={startHoldSnooze}
          onPressOut={cancelHoldSnooze}
          disabled={busy}
          style={styles.holdWrap}
        >
          <View style={[styles.holdProgress, { width: `${holdPct}%` }]} />
          <View style={styles.holdContent}>
            <Ionicons name="time-outline" size={18} color="#F7F3EE" />
            <Text style={styles.holdText}>
              {holdMs > 0
                ? `Terus tahan ${holdRemainSec} detik lagi...`
                : "Lagi di Luar (Tunda 30 mnt) • Tahan 10 detik"}
            </Text>
          </View>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  container: { flex: 1, padding: 16, gap: 14, justifyContent: "space-between" },
  header: { alignItems: "center", gap: 6, paddingTop: 4 },
  badge: {
    minHeight: 26,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    backgroundColor: "rgba(240,84,79,0.18)",
    borderColor: "rgba(240,84,79,0.5)",
    borderWidth: 1,
    paddingHorizontal: 13,
    paddingVertical: 4,
    borderRadius: RADII.pill,
  },
  badgeText: {
    fontFamily: FONTS.extrabold,
    color: "#FFB703",
    fontSize: 11,
    lineHeight: 14,
    letterSpacing: 0.7,
    includeFontPadding: false,
    textAlignVertical: "center",
  },
  title: { fontFamily: FONTS.extrabold, color: "#F7F3EE", fontSize: 22, textAlign: "center", includeFontPadding: false },
  subtitle: { fontFamily: FONTS.regular, color: "#C2B8AE", fontSize: 13, textAlign: "center", lineHeight: 19, includeFontPadding: false },
  cameraFrame: {
    flex: 1,
    borderRadius: RADII.lg,
    borderWidth: 2,
    overflow: "hidden",
    backgroundColor: "#1B191D",
    justifyContent: "center",
  },
  permBox: { padding: 24, alignItems: "center", gap: 10 },
  permTitle: { fontFamily: FONTS.bold, color: "#F7F3EE", fontSize: 17 },
  permDesc: { fontFamily: FONTS.regular, color: "#C2B8AE", fontSize: 13, textAlign: "center", lineHeight: 19 },
  permBtn: { paddingHorizontal: 18, paddingVertical: 12, borderRadius: RADII.md, marginTop: 4 },
  permBtnText: { fontFamily: FONTS.bold, color: "#FFFFFF", fontSize: 14 },
  torchBtn: {
    position: "absolute",
    top: 12,
    right: 12,
    minHeight: 34,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
    backgroundColor: "rgba(18,17,19,0.75)",
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: RADII.pill,
  },
  torchText: { fontFamily: FONTS.bold, color: "#FFFFFF", fontSize: 12, lineHeight: 16, includeFontPadding: false, textAlignVertical: "center" },
  scanOverlay: {
    ...StyleSheet.absoluteFillObject,
    alignItems: "center",
    justifyContent: "center",
    gap: 14,
  },
  scanTarget: {
    width: 220,
    height: 135,
    borderWidth: 2,
    borderColor: "#FFB703",
    borderRadius: 16,
    backgroundColor: "rgba(255,183,3,0.06)",
  },
  scanHint: {
    fontFamily: FONTS.bold,
    color: "#FFFFFF",
    backgroundColor: "rgba(18,17,19,0.78)",
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: RADII.pill,
    fontSize: 12,
    lineHeight: 16,
    includeFontPadding: false,
    textAlignVertical: "center",
  },
  msgBox: {
    borderWidth: 1,
    borderRadius: RADII.md,
    padding: 11,
  },
  msgText: { fontFamily: FONTS.semibold, color: "#F7F3EE", fontSize: 13, textAlign: "center", includeFontPadding: false },
  captureBtn: {
    minHeight: 50,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 14,
    borderRadius: RADII.md,
  },
  captureText: { fontFamily: FONTS.extrabold, color: "#FFFFFF", fontSize: 15, lineHeight: 19, includeFontPadding: false, textAlignVertical: "center" },
  holdWrap: {
    position: "relative",
    overflow: "hidden",
    backgroundColor: "#242128",
    borderColor: "#3B3540",
    borderWidth: 1,
    borderRadius: RADII.md,
    minHeight: 48,
    paddingVertical: 13,
    justifyContent: "center",
  },
  holdProgress: {
    position: "absolute",
    left: 0,
    top: 0,
    bottom: 0,
    backgroundColor: "rgba(240,84,79,0.55)",
  },
  holdContent: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  holdText: { fontFamily: FONTS.bold, color: "#F7F3EE", fontSize: 13, lineHeight: 17, includeFontPadding: false, textAlignVertical: "center" },
});
