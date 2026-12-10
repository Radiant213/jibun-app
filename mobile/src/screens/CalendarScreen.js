import React, { useCallback, useEffect, useMemo, useState } from "react";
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
import { LinearGradient } from "expo-linear-gradient";
import * as Haptics from "expo-haptics";
import { Ionicons } from "@expo/vector-icons";
import CustomBottomSheet from "../components/CustomBottomSheet";
import GradientButton from "../components/GradientButton";
import SurfaceCard from "../components/SurfaceCard";
import {
  createSchedule,
  deleteSchedule,
  fetchCalendarEvents,
  updateSchedule,
} from "../lib/api";
import { useAuth } from "../lib/AuthContext";
import {
  addDaysDateStr,
  formatMonthTitle,
  formatShortDate,
  toLocalDateStr,
} from "../lib/format";
import { useTheme } from "../lib/ThemeContext";
import { FONTS, RADII, SUNSET_GRADIENT } from "../theme";

const WEEK_HEADERS = ["Min", "Sen", "Sel", "Rab", "Kam", "Jum", "Sab"];

function buildMonthGrid(year, monthZero) {
  const firstDay = new Date(year, monthZero, 1);
  const startOffset = firstDay.getDay();
  const daysInMonth = new Date(year, monthZero + 1, 0).getDate();

  const cells = [];
  for (let i = 0; i < startOffset; i += 1) {
    cells.push(null);
  }
  for (let day = 1; day <= daysInMonth; day += 1) {
    const mm = String(monthZero + 1).padStart(2, "0");
    const dd = String(day).padStart(2, "0");
    cells.push({ day, dateStr: `${year}-${mm}-${dd}` });
  }
  while (cells.length % 7 !== 0) {
    cells.push(null);
  }
  return cells;
}

export default function CalendarScreen() {
  const { colors } = useTheme();
  const { user, loginWithGoogle, refreshUser } = useAuth();

  const now = useMemo(() => new Date(), []);
  const todayStr = useMemo(() => toLocalDateStr(now), [now]);

  const [cursorYear, setCursorYear] = useState(now.getFullYear());
  const [cursorMonth, setCursorMonth] = useState(now.getMonth());
  const [selectedDate, setSelectedDate] = useState(todayStr);

  const [events, setEvents] = useState([]);
  const [googleConnected, setGoogleConnected] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [connectingGoogle, setConnectingGoogle] = useState(false);
  const [error, setError] = useState("");

  // Bottom sheet state untuk tambah / ubah jadwal
  const [sheetOpen, setSheetOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [titleInput, setTitleInput] = useState("");
  const [eventDateInput, setEventDateInput] = useState(todayStr);
  const [startTimeInput, setStartTimeInput] = useState("");
  const [endTimeInput, setEndTimeInput] = useState("");
  const [noteInput, setNoteInput] = useState("");
  const [saving, setSaving] = useState(false);

  const monthRange = useMemo(() => {
    const mm = String(cursorMonth + 1).padStart(2, "0");
    const lastDay = new Date(cursorYear, cursorMonth + 1, 0).getDate();
    return {
      start: `${cursorYear}-${mm}-01`,
      end: `${cursorYear}-${mm}-${String(lastDay).padStart(2, "0")}`,
    };
  }, [cursorYear, cursorMonth]);

  const loadEvents = useCallback(
    async (isRefresh = false) => {
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      setError("");
      try {
        const res = await fetchCalendarEvents(monthRange.start, monthRange.end);
        setEvents(Array.isArray(res?.events) ? res.events : []);
        setGoogleConnected(Boolean(res?.google_connected));
      } catch (err) {
        setError(err.message || "Gagal memuat kalender.");
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [monthRange]
  );

  useEffect(() => {
    loadEvents(false);
  }, [loadEvents]);

  const changeMonth = (delta) => {
    const d = new Date(cursorYear, cursorMonth + delta, 1);
    setCursorYear(d.getFullYear());
    setCursorMonth(d.getMonth());
  };

  const jumpToday = () => {
    const t = new Date();
    setCursorYear(t.getFullYear());
    setCursorMonth(t.getMonth());
    setSelectedDate(toLocalDateStr(t));
  };

  const handleConnectGoogle = async () => {
    setConnectingGoogle(true);
    try {
      await loginWithGoogle();
      await Promise.all([refreshUser(), loadEvents(true)]);
    } catch (err) {
      Alert.alert("Google Calendar", err.message || "Tidak dapat menghubungkan Google.");
    } finally {
      setConnectingGoogle(false);
    }
  };

  const openCreateSheet = () => {
    setEditingId(null);
    setTitleInput("");
    setEventDateInput(selectedDate);
    setStartTimeInput("");
    setEndTimeInput("");
    setNoteInput("");
    setSheetOpen(true);
  };

  const openEditSheet = (ev) => {
    if (ev.source !== "local") return;
    setEditingId(ev.id);
    setTitleInput(ev.title || "");
    setEventDateInput(ev.date || selectedDate);
    setStartTimeInput(ev.start_time || "");
    setEndTimeInput(ev.end_time || "");
    setNoteInput(ev.location_or_note || "");
    setSheetOpen(true);
  };

  const handleSaveSchedule = async () => {
    const cleanTitle = titleInput.trim();
    const cleanDate = eventDateInput.trim();
    if (!cleanTitle || !/^\d{4}-\d{2}-\d{2}$/.test(cleanDate)) {
      Alert.alert("Input Kurang Lengkap", "Isi judul jadwal dan tanggal format YYYY-MM-DD.");
      return;
    }

    const payload = {
      title: cleanTitle,
      event_date: cleanDate,
      start_time: startTimeInput.trim() || null,
      end_time: endTimeInput.trim() || null,
      location_or_note: noteInput.trim(),
    };

    setSaving(true);
    try {
      if (editingId) {
        await updateSchedule(editingId, payload);
      } else {
        await createSchedule(payload);
      }
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      setSheetOpen(false);
      setSelectedDate(cleanDate);
      await loadEvents(false);
    } catch (err) {
      Alert.alert("Gagal Menyimpan", err.message || "Coba lagi.");
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteSchedule = (ev) => {
    Alert.alert("Hapus Jadwal", `Hapus "${ev.title}"?`, [
      { text: "Batal", style: "cancel" },
      {
        text: "Hapus",
        style: "destructive",
        onPress: async () => {
          try {
            await deleteSchedule(ev.id);
            await loadEvents(false);
          } catch (err) {
            Alert.alert("Gagal Menghapus", err.message || "Coba lagi.");
          }
        },
      },
    ]);
  };

  const cells = useMemo(
    () => buildMonthGrid(cursorYear, cursorMonth),
    [cursorYear, cursorMonth]
  );

  const eventsByDate = useMemo(() => {
    const map = {};
    for (const ev of events) {
      const key = String(ev.date || "").slice(0, 10);
      if (!key) continue;
      if (!map[key]) map[key] = [];
      map[key].push(ev);
    }
    return map;
  }, [events]);

  const dayEvents = eventsByDate[selectedDate] || [];

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.bg }]} edges={["top"]}>
      <ScrollView
        contentContainerStyle={styles.container}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => loadEvents(true)}
            tintColor={colors.brand}
          />
        }
      >
        <View style={styles.headerRow}>
          <View>
            <Text style={[styles.title, { color: colors.text }]}>Kalender & Jadwal</Text>
            <Text style={[styles.subtitle, { color: colors.textMuted }]}>
              Sinkronisasi 2 arah Jibun ↔ Google Calendar
            </Text>
          </View>
          <GradientButton small title="Jadwal" icon="add" onPress={openCreateSheet} />
        </View>

        {/* Status Koneksi Google Calendar */}
        <SurfaceCard style={{ padding: 14 }}>
          <View style={styles.gcalRow}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 10, flex: 1 }}>
              <View
                style={[
                  styles.gcalIcon,
                  {
                    backgroundColor: googleConnected
                      ? `${colors.leaf}22`
                      : `${colors.amber}22`,
                  },
                ]}
              >
                <Ionicons
                  name={googleConnected ? "logo-google" : "calendar-outline"}
                  size={18}
                  color={googleConnected ? colors.leaf : colors.amber}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.gcalTitle, { color: colors.text }]}>
                  {googleConnected ? "Google Calendar Aktif" : "Google Calendar Belum Tersambung"}
                </Text>
                <Text style={[styles.gcalSub, { color: colors.textMuted }]} numberOfLines={1}>
                  {googleConnected
                    ? user?.google_email || "Terhubung 2 arah (baca & tulis)"
                    : "Hubungkan agar jadwal Jibun otomatis masuk ke Google"}
                </Text>
              </View>
            </View>

            <Pressable
              onPress={googleConnected ? () => loadEvents(true) : handleConnectGoogle}
              disabled={connectingGoogle}
              style={[
                styles.gcalBtn,
                {
                  backgroundColor: colors.surfaceSoft,
                  borderColor: colors.border,
                },
              ]}
            >
              {connectingGoogle ? (
                <ActivityIndicator size="small" color={colors.brand} />
              ) : (
                <Text style={[styles.gcalBtnText, { color: colors.brand }]}>
                  {googleConnected ? "Sinkron" : "Hubungkan"}
                </Text>
              )}
            </Pressable>
          </View>
        </SurfaceCard>

        {!!error && (
          <View style={[styles.errorBox, { backgroundColor: `${colors.danger}18` }]}>
            <Text style={[styles.errorText, { color: colors.danger }]}>{error}</Text>
          </View>
        )}

        {/* Grid Kalender Bulanan */}
        <SurfaceCard>
          <View style={styles.monthBar}>
            <Pressable
              onPress={() => changeMonth(-1)}
              style={[styles.navArrow, { backgroundColor: colors.surfaceSoft }]}
            >
              <Ionicons name="chevron-back" size={18} color={colors.text} />
            </Pressable>

            <Pressable onPress={jumpToday} style={styles.monthCenter}>
              <Text style={[styles.monthLabel, { color: colors.text }]}>
                {formatMonthTitle(cursorYear, cursorMonth)}
              </Text>
              <Text style={[styles.todayJump, { color: colors.brand }]}>Ke Hari Ini</Text>
            </Pressable>

            <Pressable
              onPress={() => changeMonth(1)}
              style={[styles.navArrow, { backgroundColor: colors.surfaceSoft }]}
            >
              <Ionicons name="chevron-forward" size={18} color={colors.text} />
            </Pressable>
          </View>

          <View style={styles.weekRow}>
            {WEEK_HEADERS.map((d) => (
              <Text key={d} style={[styles.weekCell, { color: colors.textMuted }]}>
                {d}
              </Text>
            ))}
          </View>

          <View style={styles.gridWrap}>
            {cells.map((cell, idx) => {
              if (!cell) {
                return <View key={`empty_${idx}`} style={styles.dayCell} />;
              }
              const isSelected = cell.dateStr === selectedDate;
              const isToday = cell.dateStr === todayStr;
              const list = eventsByDate[cell.dateStr] || [];
              const hasGoogle = list.some((e) => e.source === "google" || e.google_synced);
              const hasLocal = list.some((e) => e.source === "local");

              return (
                <Pressable
                  key={cell.dateStr}
                  onPress={() => {
                    Haptics.selectionAsync().catch(() => {});
                    setSelectedDate(cell.dateStr);
                  }}
                  style={styles.dayCell}
                >
                  {isSelected ? (
                    <LinearGradient colors={SUNSET_GRADIENT} style={styles.daySelectedBg}>
                      <Text style={styles.daySelectedText}>{cell.day}</Text>
                    </LinearGradient>
                  ) : (
                    <View
                      style={[
                        styles.dayInner,
                        isToday && {
                          borderWidth: 1.5,
                          borderColor: colors.brand,
                          backgroundColor: `${colors.brand}12`,
                        },
                      ]}
                    >
                      <Text style={[styles.dayText, { color: colors.text }]}>{cell.day}</Text>
                    </View>
                  )}

                  <View style={styles.dotRow}>
                    {hasLocal && (
                      <View style={[styles.dot, { backgroundColor: colors.brand }]} />
                    )}
                    {hasGoogle && (
                      <View style={[styles.dot, { backgroundColor: colors.sky }]} />
                    )}
                  </View>
                </Pressable>
              );
            })}
          </View>
        </SurfaceCard>

        {/* Daftar Agenda Tanggal Terpilih */}
        <SurfaceCard>
          <View style={styles.agendaHeader}>
            <View>
              <Text style={[styles.cardTitle, { color: colors.text }]}>
                Agenda • {formatShortDate(selectedDate)}
              </Text>
              <Text style={[styles.subtitle, { color: colors.textMuted }]}>
                {selectedDate}
              </Text>
            </View>
            {loading && <ActivityIndicator size="small" color={colors.brand} />}
          </View>

          {dayEvents.length === 0 ? (
            <Text style={[styles.emptyText, { color: colors.textMuted }]}>
              Tidak ada jadwal pada tanggal ini.
            </Text>
          ) : (
            dayEvents.map((ev) => {
              const isGoogle = ev.source === "google";
              return (
                <Pressable
                  key={`${ev.source}_${ev.id}`}
                  onPress={() => openEditSheet(ev)}
                  style={[
                    styles.eventCard,
                    { backgroundColor: colors.bg, borderColor: colors.border },
                  ]}
                >
                  <View
                    style={[
                      styles.eventBar,
                      { backgroundColor: isGoogle ? colors.sky : colors.brand },
                    ]}
                  />
                  <View style={{ flex: 1, gap: 4 }}>
                    <View style={styles.eventTop}>
                      <Text style={[styles.eventTitle, { color: colors.text }]} numberOfLines={2}>
                        {ev.title}
                      </Text>
                      <View
                        style={[
                          styles.sourceBadge,
                          {
                            backgroundColor: isGoogle
                              ? `${colors.sky}22`
                              : ev.google_synced
                                ? `${colors.leaf}22`
                                : `${colors.coral}22`,
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.sourceBadgeText,
                            {
                              color: isGoogle
                                ? colors.sky
                                : ev.google_synced
                                  ? colors.leaf
                                  : colors.brand,
                            },
                          ]}
                        >
                          {isGoogle ? "Google" : ev.google_synced ? "Lokal ↔ Google" : "Lokal"}
                        </Text>
                      </View>
                    </View>

                    <Text style={[styles.eventTime, { color: colors.textMuted }]}>
                      {ev.start_time
                        ? `${ev.start_time}${ev.end_time ? ` – ${ev.end_time}` : ""}`
                        : "Sepanjang hari"}
                      {ev.location_or_note ? ` • ${ev.location_or_note}` : ""}
                    </Text>
                  </View>

                  {!isGoogle && (
                    <Pressable
                      onPress={() => handleDeleteSchedule(ev)}
                      hitSlop={8}
                      style={{ padding: 4 }}
                    >
                      <Ionicons name="trash-outline" size={17} color={colors.textMuted} />
                    </Pressable>
                  )}
                </Pressable>
              );
            })
          )}
        </SurfaceCard>
      </ScrollView>

      {/* Bottom Sheet Tambah / Edit Jadwal */}
      <CustomBottomSheet
        visible={sheetOpen}
        onClose={() => setSheetOpen(false)}
        title={editingId ? "Edit Jadwal" : "Tambah Jadwal Baru"}
        subtitle={googleConnected ? "Otomatis tersinkron ke Google Calendar" : "Tersimpan lokal di Jibun"}
      >
        <View style={{ gap: 6 }}>
          <Text style={[styles.inputLabel, { color: colors.textMuted }]}>Judul Jadwal</Text>
          <TextInput
            value={titleInput}
            onChangeText={setTitleInput}
            placeholder="Contoh: Bimbingan PKL / Ngedit Video"
            placeholderTextColor={colors.textMuted}
            style={[styles.input, { backgroundColor: colors.bg, borderColor: colors.border, color: colors.text }]}
          />
        </View>

        <View style={{ gap: 6 }}>
          <Text style={[styles.inputLabel, { color: colors.textMuted }]}>Tanggal (YYYY-MM-DD)</Text>
          <View style={styles.chipRow}>
            {[
              { label: "Hari Ini", val: todayStr },
              { label: "Besok", val: addDaysDateStr(new Date(), 1) },
              { label: "+3 Hari", val: addDaysDateStr(new Date(), 3) },
            ].map((chip) => (
              <Pressable
                key={chip.label}
                onPress={() => setEventDateInput(chip.val)}
                style={[
                  styles.quickChip,
                  {
                    backgroundColor:
                      eventDateInput === chip.val ? `${colors.brand}20` : colors.surfaceSoft,
                    borderColor: eventDateInput === chip.val ? colors.brand : colors.border,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.quickChipText,
                    { color: eventDateInput === chip.val ? colors.brand : colors.textMuted },
                  ]}
                >
                  {chip.label}
                </Text>
              </Pressable>
            ))}
          </View>
          <TextInput
            value={eventDateInput}
            onChangeText={setEventDateInput}
            placeholder="YYYY-MM-DD"
            placeholderTextColor={colors.textMuted}
            style={[styles.input, { backgroundColor: colors.bg, borderColor: colors.border, color: colors.text }]}
          />
        </View>

        <View style={styles.twoCols}>
          <View style={{ flex: 1, gap: 6 }}>
            <Text style={[styles.inputLabel, { color: colors.textMuted }]}>Mulai (HH:mm)</Text>
            <TextInput
              value={startTimeInput}
              onChangeText={setStartTimeInput}
              placeholder="09:00"
              placeholderTextColor={colors.textMuted}
              style={[styles.input, { backgroundColor: colors.bg, borderColor: colors.border, color: colors.text }]}
            />
          </View>
          <View style={{ flex: 1, gap: 6 }}>
            <Text style={[styles.inputLabel, { color: colors.textMuted }]}>Selesai (HH:mm)</Text>
            <TextInput
              value={endTimeInput}
              onChangeText={setEndTimeInput}
              placeholder="10:30"
              placeholderTextColor={colors.textMuted}
              style={[styles.input, { backgroundColor: colors.bg, borderColor: colors.border, color: colors.text }]}
            />
          </View>
        </View>

        <View style={{ gap: 6 }}>
          <Text style={[styles.inputLabel, { color: colors.textMuted }]}>Lokasi / Catatan</Text>
          <TextInput
            value={noteInput}
            onChangeText={setNoteInput}
            placeholder="Opsional..."
            placeholderTextColor={colors.textMuted}
            style={[styles.input, { backgroundColor: colors.bg, borderColor: colors.border, color: colors.text }]}
          />
        </View>

        <GradientButton
          title={editingId ? "Simpan Perubahan" : "Tambah Jadwal"}
          icon="calendar"
          loading={saving}
          onPress={handleSaveSchedule}
        />
      </CustomBottomSheet>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  container: { padding: 16, paddingBottom: 32, gap: 14 },
  headerRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 10 },
  title: { fontFamily: FONTS.extrabold, fontSize: 22, includeFontPadding: false },
  subtitle: { fontFamily: FONTS.regular, fontSize: 12, marginTop: 2, includeFontPadding: false },
  gcalRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 },
  gcalIcon: { width: 38, height: 38, borderRadius: 19, alignItems: "center", justifyContent: "center" },
  gcalTitle: { fontFamily: FONTS.bold, fontSize: 13, includeFontPadding: false },
  gcalSub: { fontFamily: FONTS.regular, fontSize: 11, marginTop: 1, includeFontPadding: false },
  gcalBtn: {
    minHeight: 34,
    borderWidth: 1,
    borderRadius: RADII.sm,
    paddingHorizontal: 12,
    paddingVertical: 7,
    alignItems: "center",
    justifyContent: "center",
  },
  gcalBtnText: { fontFamily: FONTS.bold, fontSize: 12, lineHeight: 16, includeFontPadding: false, textAlignVertical: "center" },
  errorBox: { borderRadius: RADII.md, padding: 12 },
  errorText: { fontFamily: FONTS.semibold, fontSize: 13, includeFontPadding: false },
  monthBar: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  navArrow: { width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center" },
  monthCenter: { alignItems: "center", justifyContent: "center" },
  monthLabel: { fontFamily: FONTS.bold, fontSize: 16, includeFontPadding: false },
  todayJump: { fontFamily: FONTS.semibold, fontSize: 11, marginTop: 1, includeFontPadding: false },
  weekRow: { flexDirection: "row", marginTop: 4 },
  weekCell: { width: "14.28%", textAlign: "center", fontFamily: FONTS.bold, fontSize: 11, includeFontPadding: false },
  gridWrap: { flexDirection: "row", flexWrap: "wrap" },
  dayCell: { width: "14.28%", alignItems: "center", paddingVertical: 4, gap: 3 },
  dayInner: { width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center" },
  daySelectedBg: { width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center" },
  daySelectedText: { fontFamily: FONTS.extrabold, fontSize: 13, color: "#FFFFFF", lineHeight: 16, includeFontPadding: false, textAlignVertical: "center" },
  dayText: { fontFamily: FONTS.semibold, fontSize: 13, lineHeight: 16, includeFontPadding: false, textAlignVertical: "center" },
  dotRow: { flexDirection: "row", gap: 3, height: 5 },
  dot: { width: 5, height: 5, borderRadius: 3 },
  agendaHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  cardTitle: { fontFamily: FONTS.bold, fontSize: 16, includeFontPadding: false },
  emptyText: { fontFamily: FONTS.regular, fontSize: 13, fontStyle: "italic", includeFontPadding: false },
  eventCard: { flexDirection: "row", alignItems: "center", gap: 10, borderWidth: 1, borderRadius: RADII.md, padding: 12 },
  eventBar: { width: 4, alignSelf: "stretch", borderRadius: 4 },
  eventTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  eventTitle: { fontFamily: FONTS.bold, fontSize: 14, flex: 1, includeFontPadding: false },
  sourceBadge: {
    minHeight: 22,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADII.pill,
    alignItems: "center",
    justifyContent: "center",
  },
  sourceBadgeText: { fontFamily: FONTS.bold, fontSize: 10, lineHeight: 13, includeFontPadding: false, textAlignVertical: "center" },
  eventTime: { fontFamily: FONTS.medium, fontSize: 12, includeFontPadding: false },
  inputLabel: { fontFamily: FONTS.semibold, fontSize: 12, includeFontPadding: false },
  input: { borderWidth: 1, borderRadius: RADII.md, minHeight: 46, paddingHorizontal: 14, paddingVertical: 11, fontFamily: FONTS.medium, fontSize: 14, includeFontPadding: false },
  chipRow: { flexDirection: "row", gap: 8 },
  quickChip: {
    minHeight: 30,
    borderWidth: 1,
    borderRadius: RADII.pill,
    paddingHorizontal: 12,
    paddingVertical: 6,
    alignItems: "center",
    justifyContent: "center",
  },
  quickChipText: { fontFamily: FONTS.bold, fontSize: 11, lineHeight: 15, includeFontPadding: false, textAlignVertical: "center" },
  twoCols: { flexDirection: "row", gap: 10 },
});
