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
import CustomPickerModal, { PickerField } from "../components/CustomPickerModal";
import GradientButton from "../components/GradientButton";
import SurfaceCard from "../components/SurfaceCard";
import { createTask, deleteTask, fetchTasks, updateTask } from "../lib/api";
import { useAuth } from "../lib/AuthContext";
import { addDaysDateStr, formatShortDate, toLocalDateStr } from "../lib/format";
import { useTheme } from "../lib/ThemeContext";
import { FONTS, RADII, SUNSET_GRADIENT } from "../theme";

const PRIORITY_OPTIONS = [
  { label: "Tinggi", value: "high", subtitle: "Prioritas mendesak", dotColor: "#F0544F" },
  { label: "Sedang", value: "medium", subtitle: "Tugas reguler", dotColor: "#FFB703" },
  { label: "Rendah", value: "low", subtitle: "Bisa menyusul", dotColor: "#10B981" },
];

const FILTERS = [
  { key: "active", label: "Aktif" },
  { key: "completed", label: "Selesai" },
  { key: "all", label: "Semua" },
];

export default function TasksScreen() {
  const { colors } = useTheme();
  const { refreshUser } = useAuth();

  const [tasks, setTasks] = useState([]);
  const [filter, setFilter] = useState("active");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [xpBanner, setXpBanner] = useState("");
  const [error, setError] = useState("");

  // Bottom sheet state tambah / ubah tugas
  const [sheetOpen, setSheetOpen] = useState(false);
  const [editingTask, setEditingTask] = useState(null);
  const [titleInput, setTitleInput] = useState("");
  const [descInput, setDescInput] = useState("");
  const [priority, setPriority] = useState("medium");
  const [dueDateInput, setDueDateInput] = useState("");
  const [pickerVisible, setPickerVisible] = useState(false);
  const [saving, setSaving] = useState(false);

  const todayStr = useMemo(() => toLocalDateStr(), []);

  const loadTasks = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setError("");
    try {
      const list = await fetchTasks();
      setTasks(Array.isArray(list) ? list : []);
    } catch (err) {
      setError(err.message || "Gagal memuat daftar tugas.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadTasks(false);
  }, [loadTasks]);

  const openCreateSheet = () => {
    setEditingTask(null);
    setTitleInput("");
    setDescInput("");
    setPriority("medium");
    setDueDateInput("");
    setSheetOpen(true);
  };

  const openEditSheet = (task) => {
    setEditingTask(task);
    setTitleInput(task.title || "");
    setDescInput(task.description || "");
    setPriority(task.priority || "medium");
    setDueDateInput(task.due_date || "");
    setSheetOpen(true);
  };

  const handleSaveTask = async () => {
    const cleanTitle = titleInput.trim();
    const cleanDue = dueDateInput.trim();
    if (!cleanTitle) {
      Alert.alert("Judul Kosong", "Masukkan judul tugas terlebih dahulu.");
      return;
    }
    if (cleanDue && !/^\d{4}-\d{2}-\d{2}$/.test(cleanDue)) {
      Alert.alert("Tanggal Tidak Valid", "Gunakan format YYYY-MM-DD atau kosongkan.");
      return;
    }

    setSaving(true);
    try {
      if (editingTask) {
        const updated = await updateTask(editingTask.id, {
          title: cleanTitle,
          description: descInput.trim(),
          priority,
          due_date: cleanDue || null,
          clear_due_date: !cleanDue,
        });
        setTasks((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
      } else {
        const created = await createTask({
          title: cleanTitle,
          description: descInput.trim(),
          priority,
          due_date: cleanDue || null,
        });
        setTasks((prev) => [created, ...prev]);
      }
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      setSheetOpen(false);
    } catch (err) {
      Alert.alert("Gagal Menyimpan", err.message || "Coba lagi.");
    } finally {
      setSaving(false);
    }
  };

  const handleToggle = async (item) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    try {
      const updated = await updateTask(item.id, { is_completed: !item.is_completed });
      setTasks((prev) => prev.map((t) => (t.id === item.id ? updated : t)));
      if (updated.is_completed) {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
        setXpBanner("+10 XP • Tugas selesai!");
        setTimeout(() => setXpBanner(""), 2200);
      }
      await refreshUser();
    } catch (err) {
      Alert.alert("Gagal", err.message || "Tidak dapat memperbarui tugas.");
    }
  };

  const handleDelete = (item) => {
    Alert.alert("Hapus Tugas", `Yakin ingin menghapus "${item.title}"?`, [
      { text: "Batal", style: "cancel" },
      {
        text: "Hapus",
        style: "destructive",
        onPress: async () => {
          try {
            await deleteTask(item.id);
            setTasks((prev) => prev.filter((t) => t.id !== item.id));
          } catch (err) {
            Alert.alert("Gagal", err.message || "Tidak dapat menghapus tugas.");
          }
        },
      },
    ]);
  };

  const filteredTasks = useMemo(() => {
    if (filter === "active") return tasks.filter((t) => !t.is_completed);
    if (filter === "completed") return tasks.filter((t) => t.is_completed);
    return tasks;
  }, [tasks, filter]);

  const counts = useMemo(
    () => ({
      active: tasks.filter((t) => !t.is_completed).length,
      completed: tasks.filter((t) => t.is_completed).length,
      all: tasks.length,
    }),
    [tasks]
  );

  const priorityMeta = (p) =>
    PRIORITY_OPTIONS.find((opt) => opt.value === p) || PRIORITY_OPTIONS[1];

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.bg }]} edges={["top"]}>
      <ScrollView
        contentContainerStyle={styles.container}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => loadTasks(true)}
            tintColor={colors.brand}
          />
        }
      >
        <View style={styles.headerRow}>
          <View>
            <Text style={[styles.title, { color: colors.text }]}>Daftar Tugas</Text>
            <Text style={[styles.subtitle, { color: colors.textMuted }]}>
              Selesaikan tugas untuk +10 XP per item
            </Text>
          </View>
          <GradientButton small title="Tambah" icon="add" onPress={openCreateSheet} />
        </View>

        {!!xpBanner && (
          <LinearGradient
            colors={SUNSET_GRADIENT}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={styles.xpToast}
          >
            <Ionicons name="sparkles" size={16} color="#FFFFFF" />
            <Text style={styles.xpToastText}>{xpBanner}</Text>
          </LinearGradient>
        )}

        {/* Filter Chips */}
        <View style={styles.filterRow}>
          {FILTERS.map((f) => {
            const active = filter === f.key;
            return (
              <Pressable
                key={f.key}
                onPress={() => {
                  Haptics.selectionAsync().catch(() => {});
                  setFilter(f.key);
                }}
                style={[
                  styles.filterChip,
                  {
                    backgroundColor: active ? `${colors.brand}22` : colors.card,
                    borderColor: active ? colors.brand : colors.border,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.filterLabel,
                    { color: active ? colors.brand : colors.textMuted },
                  ]}
                >
                  {f.label} ({counts[f.key]})
                </Text>
              </Pressable>
            );
          })}
        </View>

        {!!error && (
          <View style={[styles.errorBox, { backgroundColor: `${colors.danger}18` }]}>
            <Text style={[styles.errorText, { color: colors.danger }]}>{error}</Text>
          </View>
        )}

        {loading && !refreshing ? (
          <ActivityIndicator size="large" color={colors.brand} style={{ marginTop: 40 }} />
        ) : filteredTasks.length === 0 ? (
          <SurfaceCard style={{ alignItems: "center", paddingVertical: 28 }}>
            <Ionicons name="checkmark-done-circle-outline" size={38} color={colors.textMuted} />
            <Text style={[styles.emptyTitle, { color: colors.text }]}>
              {filter === "active" ? "Semua tugas aktif tuntas!" : "Belum ada tugas"}
            </Text>
            <Text style={[styles.subtitle, { color: colors.textMuted }]}>
              Tap tombol "+ Tambah" untuk mencatat tugas baru.
            </Text>
          </SurfaceCard>
        ) : (
          <View style={{ gap: 10 }}>
            {filteredTasks.map((t) => {
              const meta = priorityMeta(t.priority);
              const overdue = !t.is_completed && t.due_date && t.due_date < todayStr;
              return (
                <SurfaceCard key={t.id} style={{ padding: 14, gap: 8 }}>
                  <View style={styles.taskRow}>
                    <Pressable onPress={() => handleToggle(t)} hitSlop={8}>
                      <View
                        style={[
                          styles.checkbox,
                          {
                            backgroundColor: t.is_completed ? colors.leaf : "transparent",
                            borderColor: t.is_completed ? colors.leaf : meta.dotColor,
                          },
                        ]}
                      >
                        {t.is_completed && <Ionicons name="checkmark" size={14} color="#FFFFFF" />}
                      </View>
                    </Pressable>

                    <Pressable onPress={() => openEditSheet(t)} style={{ flex: 1, gap: 4 }}>
                      <Text
                        style={[
                          styles.taskTitle,
                          {
                            color: t.is_completed ? colors.textMuted : colors.text,
                            textDecorationLine: t.is_completed ? "line-through" : "none",
                          },
                        ]}
                      >
                        {t.title}
                      </Text>

                      {t.description ? (
                        <Text
                          style={[styles.taskDesc, { color: colors.textMuted }]}
                          numberOfLines={2}
                        >
                          {t.description}
                        </Text>
                      ) : null}

                      <View style={styles.metaRow}>
                        <View
                          style={[
                            styles.badge,
                            { backgroundColor: `${meta.dotColor}1E` },
                          ]}
                        >
                          <Text style={[styles.badgeText, { color: meta.dotColor }]}>
                            {meta.label}
                          </Text>
                        </View>

                        {t.due_date ? (
                          <View
                            style={[
                              styles.badge,
                              {
                                backgroundColor: overdue
                                  ? `${colors.danger}1F`
                                  : colors.surfaceSoft,
                              },
                            ]}
                          >
                            <Text
                              style={[
                                styles.badgeText,
                                { color: overdue ? colors.danger : colors.textMuted },
                              ]}
                            >
                              {overdue ? "Terlambat • " : ""}
                              {formatShortDate(t.due_date)}
                            </Text>
                          </View>
                        ) : null}
                      </View>
                    </Pressable>

                    <Pressable onPress={() => handleDelete(t)} hitSlop={8} style={{ padding: 4 }}>
                      <Ionicons name="trash-outline" size={18} color={colors.textMuted} />
                    </Pressable>
                  </View>
                </SurfaceCard>
              );
            })}
          </View>
        )}
      </ScrollView>

      {/* Bottom Sheet Tambah / Edit Tugas */}
      <CustomBottomSheet
        visible={sheetOpen}
        onClose={() => setSheetOpen(false)}
        title={editingTask ? "Edit Tugas" : "Tambah Tugas Baru"}
      >
        <View style={{ gap: 6 }}>
          <Text style={[styles.inputLabel, { color: colors.textMuted }]}>Judul Tugas</Text>
          <TextInput
            value={titleInput}
            onChangeText={setTitleInput}
            placeholder="Contoh: Rapikan laporan harian PKL"
            placeholderTextColor={colors.textMuted}
            style={[styles.input, { backgroundColor: colors.bg, borderColor: colors.border, color: colors.text }]}
          />
        </View>

        <View style={{ gap: 6 }}>
          <Text style={[styles.inputLabel, { color: colors.textMuted }]}>Deskripsi (Opsional)</Text>
          <TextInput
            value={descInput}
            onChangeText={setDescInput}
            placeholder="Catatan detail tugas..."
            placeholderTextColor={colors.textMuted}
            multiline
            style={[
              styles.input,
              { minHeight: 72, textAlignVertical: "top", backgroundColor: colors.bg, borderColor: colors.border, color: colors.text },
            ]}
          />
        </View>

        <PickerField
          label="Prioritas"
          value={priorityMeta(priority).label}
          onPress={() => setPickerVisible(true)}
        />

        <View style={{ gap: 6 }}>
          <Text style={[styles.inputLabel, { color: colors.textMuted }]}>
            Deadline (Opsional • YYYY-MM-DD)
          </Text>
          <View style={styles.chipRow}>
            {[
              { label: "Tanpa", val: "" },
              { label: "Hari Ini", val: todayStr },
              { label: "Besok", val: addDaysDateStr(new Date(), 1) },
              { label: "+7 Hari", val: addDaysDateStr(new Date(), 7) },
            ].map((chip) => (
              <Pressable
                key={chip.label}
                onPress={() => setDueDateInput(chip.val)}
                style={[
                  styles.quickChip,
                  {
                    backgroundColor:
                      dueDateInput === chip.val ? `${colors.brand}20` : colors.surfaceSoft,
                    borderColor: dueDateInput === chip.val ? colors.brand : colors.border,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.quickChipText,
                    { color: dueDateInput === chip.val ? colors.brand : colors.textMuted },
                  ]}
                >
                  {chip.label}
                </Text>
              </Pressable>
            ))}
          </View>
          <TextInput
            value={dueDateInput}
            onChangeText={setDueDateInput}
            placeholder="YYYY-MM-DD"
            placeholderTextColor={colors.textMuted}
            style={[styles.input, { backgroundColor: colors.bg, borderColor: colors.border, color: colors.text }]}
          />
        </View>

        <GradientButton
          title={editingTask ? "Simpan Perubahan" : "Simpan Tugas"}
          icon="checkmark"
          loading={saving}
          onPress={handleSaveTask}
        />
      </CustomBottomSheet>

      <CustomPickerModal
        visible={pickerVisible}
        onClose={() => setPickerVisible(false)}
        title="Pilih Prioritas Tugas"
        options={PRIORITY_OPTIONS}
        selectedValue={priority}
        onSelect={setPriority}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  container: { padding: 16, paddingBottom: 32, gap: 14 },
  headerRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 10 },
  title: { fontFamily: FONTS.extrabold, fontSize: 22, includeFontPadding: false },
  subtitle: { fontFamily: FONTS.regular, fontSize: 12, marginTop: 2, includeFontPadding: false },
  xpToast: { minHeight: 40, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, paddingVertical: 9, borderRadius: RADII.md },
  xpToastText: { fontFamily: FONTS.bold, color: "#FFFFFF", fontSize: 13, lineHeight: 17, includeFontPadding: false, textAlignVertical: "center" },
  filterRow: { flexDirection: "row", gap: 8 },
  filterChip: {
    minHeight: 34,
    borderWidth: 1,
    borderRadius: RADII.pill,
    paddingHorizontal: 14,
    paddingVertical: 7,
    alignItems: "center",
    justifyContent: "center",
  },
  filterLabel: { fontFamily: FONTS.bold, fontSize: 12, lineHeight: 16, includeFontPadding: false, textAlignVertical: "center" },
  errorBox: { borderRadius: RADII.md, padding: 12 },
  errorText: { fontFamily: FONTS.semibold, fontSize: 13, includeFontPadding: false },
  emptyTitle: { fontFamily: FONTS.bold, fontSize: 16, includeFontPadding: false },
  taskRow: { flexDirection: "row", alignItems: "flex-start", gap: 12 },
  checkbox: { width: 22, height: 22, borderRadius: 7, borderWidth: 2, alignItems: "center", justifyContent: "center", marginTop: 2 },
  taskTitle: { fontFamily: FONTS.bold, fontSize: 15, includeFontPadding: false },
  taskDesc: { fontFamily: FONTS.regular, fontSize: 12, lineHeight: 17, includeFontPadding: false },
  metaRow: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 2 },
  badge: {
    minHeight: 22,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADII.pill,
    alignItems: "center",
    justifyContent: "center",
  },
  badgeText: { fontFamily: FONTS.bold, fontSize: 10, lineHeight: 13, includeFontPadding: false, textAlignVertical: "center" },
  inputLabel: { fontFamily: FONTS.semibold, fontSize: 12, includeFontPadding: false },
  input: { borderWidth: 1, borderRadius: RADII.md, minHeight: 46, paddingHorizontal: 14, paddingVertical: 11, fontFamily: FONTS.medium, fontSize: 14, includeFontPadding: false },
  chipRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  quickChip: {
    minHeight: 30,
    borderWidth: 1,
    borderRadius: RADII.pill,
    paddingHorizontal: 11,
    paddingVertical: 6,
    alignItems: "center",
    justifyContent: "center",
  },
  quickChipText: { fontFamily: FONTS.bold, fontSize: 11, lineHeight: 15, includeFontPadding: false, textAlignVertical: "center" },
});
