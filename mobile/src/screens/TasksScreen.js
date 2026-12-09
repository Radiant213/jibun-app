import React, { useCallback, useEffect, useState } from "react";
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
import { createTask, deleteTask, fetchTasks, updateTask } from "../lib/api";
import { useAuth } from "../lib/AuthContext";
import { useTheme } from "../lib/ThemeContext";
import { RADII } from "../theme";

const PRIORITIES = [
  { key: "high", label: "Tinggi" },
  { key: "medium", label: "Sedang" },
  { key: "low", label: "Rendah" },
];

export default function TasksScreen() {
  const { colors } = useTheme();
  const { refreshUser } = useAuth();
  const [tasks, setTasks] = useState([]);
  const [filter, setFilter] = useState("active"); // all | active | done
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  const [modalOpen, setModalOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [priority, setPriority] = useState("medium");
  const [saving, setSaving] = useState(false);

  const load = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setError("");
    try {
      const data = await fetchTasks();
      setTasks(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(err.message || "Gagal memuat tugas.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    load(false);
  }, [load]);

  const handleToggle = async (task) => {
    try {
      const updated = await updateTask(task.id, { is_completed: !task.is_completed });
      setTasks((prev) => prev.map((t) => (t.id === task.id ? updated : t)));
      await refreshUser();
    } catch (err) {
      setError(err.message || "Gagal memperbarui tugas.");
    }
  };

  const handleCreate = async () => {
    if (!title.trim()) return;
    setSaving(true);
    try {
      await createTask({
        title: title.trim(),
        description: description.trim(),
        due_date: dueDate.trim() || null,
        priority,
      });
      setTitle("");
      setDescription("");
      setDueDate("");
      setPriority("medium");
      setModalOpen(false);
      await load(true);
    } catch (err) {
      Alert.alert("Gagal", err.message || "Format tanggal deadline harus YYYY-MM-DD.");
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = (task) => {
    Alert.alert("Hapus Tugas?", `Hapus "${task.title}"?`, [
      { text: "Batal", style: "cancel" },
      {
        text: "Hapus",
        style: "destructive",
        onPress: async () => {
          try {
            await deleteTask(task.id);
            setTasks((prev) => prev.filter((t) => t.id !== task.id));
          } catch (err) {
            Alert.alert("Error", err.message || "Gagal menghapus tugas.");
          }
        },
      },
    ]);
  };

  const filtered = tasks.filter((t) => {
    if (filter === "active") return !t.is_completed;
    if (filter === "done") return t.is_completed;
    return true;
  });

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.bg }]} edges={["top"]}>
      <View style={styles.header}>
        <View>
          <Text style={[styles.title, { color: colors.text }]}>Tugas</Text>
          <Text style={[styles.subtitle, { color: colors.textMuted }]}>Selesaikan tugas (+10 XP)</Text>
        </View>
        <Pressable
          onPress={() => setModalOpen(true)}
          style={[styles.addBtn, { backgroundColor: colors.brand }]}
        >
          <Ionicons name="add" size={18} color="#FFFFFF" />
          <Text style={styles.addBtnText}>Tugas</Text>
        </Pressable>
      </View>

      <View style={styles.filterRow}>
        {[
          { key: "active", label: "Aktif" },
          { key: "done", label: "Selesai" },
          { key: "all", label: "Semua" },
        ].map((f) => {
          const active = filter === f.key;
          return (
            <Pressable
              key={f.key}
              onPress={() => setFilter(f.key)}
              style={[
                styles.filterChip,
                {
                  backgroundColor: active ? colors.brand : colors.card,
                  borderColor: active ? colors.brand : colors.border,
                },
              ]}
            >
              <Text style={{ fontSize: 12, fontWeight: "700", color: active ? "#FFFFFF" : colors.text }}>
                {f.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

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
        {!!error && (
          <View style={[styles.errorBox, { backgroundColor: `${colors.danger}18` }]}>
            <Text style={[styles.errorText, { color: colors.danger }]}>{error}</Text>
          </View>
        )}

        {loading && !refreshing ? (
          <ActivityIndicator size="large" color={colors.brand} style={{ marginTop: 32 }} />
        ) : filtered.length === 0 ? (
          <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Text style={[styles.emptyText, { color: colors.textMuted }]}>
              Belum ada tugas di filter ini.
            </Text>
          </View>
        ) : (
          filtered.map((t) => (
            <Pressable
              key={t.id}
              onPress={() => handleToggle(t)}
              style={[
                styles.taskCard,
                {
                  backgroundColor: colors.card,
                  borderColor: t.is_completed ? `${colors.leaf}55` : colors.border,
                },
              ]}
            >
              <View
                style={[
                  styles.checkbox,
                  {
                    backgroundColor: t.is_completed ? colors.leaf : "transparent",
                    borderColor: t.is_completed ? colors.leaf : colors.textMuted,
                  },
                ]}
              >
                {t.is_completed && <Ionicons name="checkmark" size={14} color="#FFFFFF" />}
              </View>
              <View style={{ flex: 1 }}>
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
                <Text style={[styles.taskMeta, { color: colors.textMuted }]}>
                  Prioritas: {t.priority}
                  {t.due_date ? ` · ${t.due_date}` : ""}
                </Text>
                {!!t.description && (
                  <Text style={[styles.taskDesc, { color: colors.textMuted }]}>{t.description}</Text>
                )}
              </View>
              <Pressable onPress={() => confirmDelete(t)} hitSlop={8}>
                <Ionicons name="trash-outline" size={18} color={colors.danger} />
              </Pressable>
            </Pressable>
          ))
        )}
      </ScrollView>

      <Modal visible={modalOpen} animationType="slide" transparent>
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: colors.text }]}>Tambah Tugas Baru</Text>
              <Pressable onPress={() => setModalOpen(false)}>
                <Ionicons name="close" size={24} color={colors.textMuted} />
              </Pressable>
            </View>

            <Text style={[styles.label, { color: colors.textMuted }]}>Judul Tugas</Text>
            <TextInput
              style={[styles.input, { backgroundColor: colors.bg, borderColor: colors.border, color: colors.text }]}
              placeholder="mis. Kumpulkan laporan PKL"
              placeholderTextColor={colors.textMuted}
              value={title}
              onChangeText={setTitle}
            />

            <Text style={[styles.label, { color: colors.textMuted }]}>Prioritas</Text>
            <View style={styles.prioRow}>
              {PRIORITIES.map((p) => {
                const active = priority === p.key;
                return (
                  <Pressable
                    key={p.key}
                    onPress={() => setPriority(p.key)}
                    style={[
                      styles.prioChip,
                      {
                        backgroundColor: active ? colors.brand : colors.bg,
                        borderColor: active ? colors.brand : colors.border,
                      },
                    ]}
                  >
                    <Text style={{ fontSize: 12, fontWeight: "700", color: active ? "#FFFFFF" : colors.text }}>
                      {p.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <Text style={[styles.label, { color: colors.textMuted }]}>Deadline (opsional, YYYY-MM-DD)</Text>
            <TextInput
              style={[styles.input, { backgroundColor: colors.bg, borderColor: colors.border, color: colors.text }]}
              placeholder="2026-12-15"
              placeholderTextColor={colors.textMuted}
              value={dueDate}
              onChangeText={setDueDate}
            />

            <Text style={[styles.label, { color: colors.textMuted }]}>Catatan (opsional)</Text>
            <TextInput
              style={[styles.input, { backgroundColor: colors.bg, borderColor: colors.border, color: colors.text }]}
              placeholder="Detail tugas"
              placeholderTextColor={colors.textMuted}
              value={description}
              onChangeText={setDescription}
            />

            <Pressable
              disabled={saving || !title.trim()}
              onPress={handleCreate}
              style={[styles.saveBtn, { backgroundColor: colors.brand, opacity: saving || !title.trim() ? 0.5 : 1 }]}
            >
              <Text style={styles.saveBtnText}>{saving ? "Menyimpan..." : "Simpan Tugas"}</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  header: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingHorizontal: 16, paddingTop: 12 },
  title: { fontSize: 24, fontWeight: "800" },
  subtitle: { fontSize: 12, marginTop: 2 },
  addBtn: { flexDirection: "row", alignItems: "center", gap: 4, borderRadius: RADII.pill, paddingHorizontal: 14, paddingVertical: 9 },
  addBtnText: { color: "#FFFFFF", fontSize: 13, fontWeight: "800" },
  filterRow: { flexDirection: "row", gap: 8, paddingHorizontal: 16, paddingVertical: 12 },
  filterChip: { borderWidth: 1, borderRadius: RADII.pill, paddingHorizontal: 14, paddingVertical: 6 },
  container: { paddingHorizontal: 16, paddingBottom: 32, gap: 10 },
  errorBox: { borderRadius: RADII.sm, padding: 12 },
  errorText: { fontSize: 13, fontWeight: "600" },
  card: { borderRadius: RADII.lg, borderWidth: 1, padding: 18, alignItems: "center" },
  emptyText: { fontSize: 13, fontStyle: "italic" },
  taskCard: { flexDirection: "row", alignItems: "flex-start", gap: 12, borderWidth: 1, borderRadius: RADII.md, padding: 14 },
  checkbox: { width: 22, height: 22, borderRadius: 7, borderWidth: 1.8, alignItems: "center", justifyContent: "center", marginTop: 2 },
  taskTitle: { fontSize: 15, fontWeight: "700" },
  taskMeta: { fontSize: 12, marginTop: 3, textTransform: "capitalize" },
  taskDesc: { fontSize: 12, marginTop: 4 },
  modalBackdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.55)", justifyContent: "center", padding: 18 },
  modalCard: { borderRadius: RADII.lg, borderWidth: 1, padding: 20, gap: 10 },
  modalHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 4 },
  modalTitle: { fontSize: 18, fontWeight: "800" },
  label: { fontSize: 12, fontWeight: "600", marginTop: 4 },
  input: { borderWidth: 1, borderRadius: RADII.md, paddingHorizontal: 12, paddingVertical: 10, fontSize: 14 },
  prioRow: { flexDirection: "row", gap: 8 },
  prioChip: { flex: 1, borderWidth: 1, borderRadius: RADII.pill, paddingVertical: 8, alignItems: "center" },
  saveBtn: { borderRadius: RADII.md, paddingVertical: 14, alignItems: "center", marginTop: 8 },
  saveBtnText: { color: "#FFFFFF", fontSize: 15, fontWeight: "800" },
});
