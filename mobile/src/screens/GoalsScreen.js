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
import { LinearGradient } from "expo-linear-gradient";
import * as Haptics from "expo-haptics";
import { Ionicons } from "@expo/vector-icons";
import CustomBottomSheet from "../components/CustomBottomSheet";
import CustomPickerModal, { PickerField } from "../components/CustomPickerModal";
import GradientButton from "../components/GradientButton";
import ScreenHeader from "../components/ScreenHeader";
import SurfaceCard from "../components/SurfaceCard";
import { createGoal, deleteGoal, fetchGoals, updateGoal } from "../lib/api";
import { formatShortDate } from "../lib/format";
import { useTheme } from "../lib/ThemeContext";
import { FONTS, RADII, SUNSET_GRADIENT } from "../theme";

const GOAL_CATEGORIES = [
  { label: "Kesehatan & Fisik", value: "Kesehatan", dotColor: "#10B981" },
  { label: "Karier / PKL", value: "Karier", dotColor: "#F0544F" },
  { label: "Belajar & Skill", value: "Belajar", dotColor: "#FFB703" },
  { label: "Keuangan", value: "Keuangan", dotColor: "#38BDF8" },
  { label: "Personal", value: "Personal", dotColor: "#A855F7" },
];

export default function GoalsScreen({ navigation }) {
  const { colors } = useTheme();
  const [goals, setGoals] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [sheetOpen, setSheetOpen] = useState(false);
  const [editingGoal, setEditingGoal] = useState(null);
  const [titleInput, setTitleInput] = useState("");
  const [category, setCategory] = useState("Personal");
  const [targetInput, setTargetInput] = useState("100");
  const [currentInput, setCurrentInput] = useState("0");
  const [unitInput, setUnitInput] = useState("%");
  const [deadlineInput, setDeadlineInput] = useState("");
  const [pickerVisible, setPickerVisible] = useState(false);
  const [saving, setSaving] = useState(false);

  const loadGoals = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    try {
      const list = await fetchGoals();
      setGoals(Array.isArray(list) ? list : []);
    } catch (err) {
      Alert.alert("Gagal Memuat", err.message || "Coba lagi.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadGoals(false);
  }, [loadGoals]);

  const openCreate = () => {
    setEditingGoal(null);
    setTitleInput("");
    setCategory("Personal");
    setTargetInput("100");
    setCurrentInput("0");
    setUnitInput("%");
    setDeadlineInput("");
    setSheetOpen(true);
  };

  const openEdit = (g) => {
    setEditingGoal(g);
    setTitleInput(g.title || "");
    setCategory(g.category || "Personal");
    setTargetInput(String(g.target_value ?? 100));
    setCurrentInput(String(g.current_value ?? 0));
    setUnitInput(g.unit || "%");
    setDeadlineInput(g.deadline || "");
    setSheetOpen(true);
  };

  const handleSave = async () => {
    const cleanTitle = titleInput.trim();
    const cleanDeadline = deadlineInput.trim();
    if (!cleanTitle) {
      Alert.alert("Judul Kosong", "Masukkan judul target terlebih dahulu.");
      return;
    }
    if (cleanDeadline && !/^\d{4}-\d{2}-\d{2}$/.test(cleanDeadline)) {
      Alert.alert("Tanggal Salah", "Format deadline YYYY-MM-DD.");
      return;
    }

    const payload = {
      title: cleanTitle,
      category,
      target_value: Math.max(1, parseInt(targetInput, 10) || 100),
      current_value: Math.max(0, parseInt(currentInput, 10) || 0),
      unit: unitInput.trim() || "%",
      deadline: cleanDeadline || null,
    };

    setSaving(true);
    try {
      if (editingGoal) {
        const updated = await updateGoal(editingGoal.id, payload);
        setGoals((prev) => prev.map((g) => (g.id === updated.id ? updated : g)));
      } else {
        const created = await createGoal(payload);
        setGoals((prev) => [created, ...prev]);
      }
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      setSheetOpen(false);
    } catch (err) {
      Alert.alert("Gagal Menyimpan", err.message || "Coba lagi.");
    } finally {
      setSaving(false);
    }
  };

  const bumpGoal = async (goal, delta) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    const nextVal = Math.max(
      0,
      Math.min(goal.target_value, (Number(goal.current_value) || 0) + delta)
    );
    try {
      const updated = await updateGoal(goal.id, { current_value: nextVal });
      setGoals((prev) => prev.map((g) => (g.id === updated.id ? updated : g)));
    } catch (err) {
      Alert.alert("Gagal", err.message || "Tidak dapat memperbarui progres.");
    }
  };

  const handleDelete = (g) => {
    Alert.alert("Hapus Target", `Hapus "${g.title}"?`, [
      { text: "Batal", style: "cancel" },
      {
        text: "Hapus",
        style: "destructive",
        onPress: async () => {
          await deleteGoal(g.id);
          setGoals((prev) => prev.filter((item) => item.id !== g.id));
        },
      },
    ]);
  };

  return (
    <SafeAreaView edges={["top"]} style={[styles.safe, { backgroundColor: colors.bg }]}>
      <ScreenHeader
        title="Target Pribadi"
        subtitle="Pantau progres jangka pendek & panjang"
        onBack={() => navigation.goBack()}
        rightAction={
          <Pressable
            onPress={openCreate}
            style={[styles.headerBtn, { backgroundColor: colors.surfaceSoft }]}
          >
            <Ionicons name="add" size={20} color={colors.brand} />
          </Pressable>
        }
      />

      {loading && !refreshing ? (
        <ActivityIndicator size="large" color={colors.brand} style={{ marginTop: 40 }} />
      ) : (
        <ScrollView
          contentContainerStyle={styles.content}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => loadGoals(true)}
              tintColor={colors.brand}
            />
          }
        >
          {goals.length === 0 ? (
            <SurfaceCard style={{ alignItems: "center", paddingVertical: 28 }}>
              <Ionicons name="flag-outline" size={38} color={colors.textMuted} />
              <Text style={[styles.emptyTitle, { color: colors.text }]}>Belum ada target</Text>
              <GradientButton small title="Tambah Target" icon="add" onPress={openCreate} />
            </SurfaceCard>
          ) : (
            goals.map((g) => {
              const target = Math.max(1, Number(g.target_value) || 100);
              const current = Number(g.current_value) || 0;
              const pct = Math.min(100, Math.round((current / target) * 100));
              const step = target <= 20 ? 1 : target <= 100 ? 5 : Math.ceil(target / 20);

              return (
                <SurfaceCard key={g.id}>
                  <Pressable onPress={() => openEdit(g)} style={styles.rowBetween}>
                    <View style={{ flex: 1, gap: 2 }}>
                      <Text style={[styles.goalTitle, { color: colors.text }]}>{g.title}</Text>
                      <Text style={[styles.goalMeta, { color: colors.textMuted }]}>
                        {g.category}
                        {g.deadline ? ` • Target ${formatShortDate(g.deadline)}` : ""}
                      </Text>
                    </View>
                    <Pressable onPress={() => handleDelete(g)} hitSlop={8}>
                      <Ionicons name="trash-outline" size={17} color={colors.textMuted} />
                    </Pressable>
                  </Pressable>

                  <View style={[styles.track, { backgroundColor: colors.surfaceSoft }]}>
                    <LinearGradient
                      colors={SUNSET_GRADIENT}
                      start={{ x: 0, y: 0 }}
                      end={{ x: 1, y: 0 }}
                      style={[styles.fill, { width: `${pct}%` }]}
                    />
                  </View>

                  <View style={styles.rowBetween}>
                    <Text style={[styles.progressText, { color: colors.text }]}>
                      {current} / {target} {g.unit} ({pct}%)
                    </Text>
                    <View style={{ flexDirection: "row", gap: 6 }}>
                      <Pressable
                        onPress={() => bumpGoal(g, -step)}
                        style={[styles.stepBtn, { backgroundColor: colors.surfaceSoft }]}
                      >
                        <Text style={[styles.stepText, { color: colors.text }]}>-{step}</Text>
                      </Pressable>
                      <Pressable
                        onPress={() => bumpGoal(g, step)}
                        style={[styles.stepBtn, { backgroundColor: `${colors.brand}20` }]}
                      >
                        <Text style={[styles.stepText, { color: colors.brand }]}>+{step}</Text>
                      </Pressable>
                    </View>
                  </View>
                </SurfaceCard>
              );
            })
          )}
        </ScrollView>
      )}

      <CustomBottomSheet
        visible={sheetOpen}
        onClose={() => setSheetOpen(false)}
        title={editingGoal ? "Edit Target" : "Tambah Target Baru"}
      >
        <View style={{ gap: 6 }}>
          <Text style={[styles.inputLabel, { color: colors.textMuted }]}>Judul Target</Text>
          <TextInput
            value={titleInput}
            onChangeText={setTitleInput}
            placeholder="Contoh: Baca 12 Buku Tahun Ini"
            placeholderTextColor={colors.textMuted}
            style={[styles.input, { backgroundColor: colors.bg, borderColor: colors.border, color: colors.text }]}
          />
        </View>

        <PickerField label="Kategori" value={category} onPress={() => setPickerVisible(true)} />

        <View style={styles.threeCols}>
          <View style={{ flex: 1, gap: 6 }}>
            <Text style={[styles.inputLabel, { color: colors.textMuted }]}>Saat Ini</Text>
            <TextInput
              value={currentInput}
              onChangeText={setCurrentInput}
              keyboardType="number-pad"
              style={[styles.input, { backgroundColor: colors.bg, borderColor: colors.border, color: colors.text }]}
            />
          </View>
          <View style={{ flex: 1, gap: 6 }}>
            <Text style={[styles.inputLabel, { color: colors.textMuted }]}>Target</Text>
            <TextInput
              value={targetInput}
              onChangeText={setTargetInput}
              keyboardType="number-pad"
              style={[styles.input, { backgroundColor: colors.bg, borderColor: colors.border, color: colors.text }]}
            />
          </View>
          <View style={{ flex: 1, gap: 6 }}>
            <Text style={[styles.inputLabel, { color: colors.textMuted }]}>Satuan</Text>
            <TextInput
              value={unitInput}
              onChangeText={setUnitInput}
              placeholder="%"
              placeholderTextColor={colors.textMuted}
              style={[styles.input, { backgroundColor: colors.bg, borderColor: colors.border, color: colors.text }]}
            />
          </View>
        </View>

        <View style={{ gap: 6 }}>
          <Text style={[styles.inputLabel, { color: colors.textMuted }]}>
            Deadline (Opsional • YYYY-MM-DD)
          </Text>
          <TextInput
            value={deadlineInput}
            onChangeText={setDeadlineInput}
            placeholder="YYYY-MM-DD"
            placeholderTextColor={colors.textMuted}
            style={[styles.input, { backgroundColor: colors.bg, borderColor: colors.border, color: colors.text }]}
          />
        </View>

        <GradientButton title="Simpan Target" icon="flag" loading={saving} onPress={handleSave} />
      </CustomBottomSheet>

      <CustomPickerModal
        visible={pickerVisible}
        onClose={() => setPickerVisible(false)}
        title="Pilih Kategori Target"
        options={GOAL_CATEGORIES}
        selectedValue={category}
        onSelect={setCategory}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  headerBtn: { width: 38, height: 38, borderRadius: 19, alignItems: "center", justifyContent: "center" },
  content: { padding: 16, paddingBottom: 32, gap: 14 },
  emptyTitle: { fontFamily: FONTS.bold, fontSize: 16, includeFontPadding: false },
  rowBetween: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 },
  goalTitle: { fontFamily: FONTS.bold, fontSize: 16, includeFontPadding: false },
  goalMeta: { fontFamily: FONTS.regular, fontSize: 12, includeFontPadding: false },
  track: { height: 10, borderRadius: RADII.pill, overflow: "hidden" },
  fill: { height: "100%", borderRadius: RADII.pill },
  progressText: { fontFamily: FONTS.bold, fontSize: 12, includeFontPadding: false },
  stepBtn: { minHeight: 30, minWidth: 42, paddingHorizontal: 10, paddingVertical: 5, borderRadius: RADII.sm, alignItems: "center", justifyContent: "center" },
  stepText: { fontFamily: FONTS.bold, fontSize: 12, lineHeight: 16, includeFontPadding: false, textAlignVertical: "center" },
  inputLabel: { fontFamily: FONTS.semibold, fontSize: 12, includeFontPadding: false },
  input: { borderWidth: 1, borderRadius: RADII.md, minHeight: 46, paddingHorizontal: 14, paddingVertical: 11, fontFamily: FONTS.medium, fontSize: 14, includeFontPadding: false },
  threeCols: { flexDirection: "row", gap: 8 },
});
