import React, { useCallback, useEffect, useMemo, useState } from "react";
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
import * as Haptics from "expo-haptics";
import { Ionicons } from "@expo/vector-icons";
import CustomBottomSheet from "../components/CustomBottomSheet";
import CustomPickerModal, { PickerField } from "../components/CustomPickerModal";
import GradientButton from "../components/GradientButton";
import ScreenHeader from "../components/ScreenHeader";
import SurfaceCard from "../components/SurfaceCard";
import { createNote, deleteNote, fetchNotes, updateNote } from "../lib/api";
import { formatShortDate } from "../lib/format";
import { useTheme } from "../lib/ThemeContext";
import { FONTS, RADII } from "../theme";

const NOTE_TAGS = [
  { label: "Umum", value: "Umum", dotColor: "#78716C" },
  { label: "Ide", value: "Ide", dotColor: "#FFB703" },
  { label: "Refleksi", value: "Refleksi", dotColor: "#F0544F" },
  { label: "Belajar", value: "Belajar", dotColor: "#38BDF8" },
  { label: "PKL", value: "PKL", dotColor: "#10B981" },
];

export default function NotesScreen({ navigation }) {
  const { colors } = useTheme();
  const [notes, setNotes] = useState([]);
  const [search, setSearch] = useState("");
  const [activeTag, setActiveTag] = useState("Semua");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [sheetOpen, setSheetOpen] = useState(false);
  const [editingNote, setEditingNote] = useState(null);
  const [titleInput, setTitleInput] = useState("");
  const [contentInput, setContentInput] = useState("");
  const [tagInput, setTagInput] = useState("Umum");
  const [isPinned, setIsPinned] = useState(false);
  const [pickerVisible, setPickerVisible] = useState(false);
  const [saving, setSaving] = useState(false);

  const loadNotes = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    try {
      const list = await fetchNotes();
      setNotes(Array.isArray(list) ? list : []);
    } catch (err) {
      Alert.alert("Gagal Memuat", err.message || "Coba lagi.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadNotes(false);
  }, [loadNotes]);

  const openCreate = () => {
    setEditingNote(null);
    setTitleInput("");
    setContentInput("");
    setTagInput("Umum");
    setIsPinned(false);
    setSheetOpen(true);
  };

  const openEdit = (n) => {
    setEditingNote(n);
    setTitleInput(n.title || "");
    setContentInput(n.content || "");
    setTagInput(n.tag || "Umum");
    setIsPinned(Boolean(n.is_pinned));
    setSheetOpen(true);
  };

  const handleSave = async () => {
    const cleanTitle = titleInput.trim();
    if (!cleanTitle) {
      Alert.alert("Judul Kosong", "Masukkan judul catatan.");
      return;
    }

    const payload = {
      title: cleanTitle,
      content: contentInput,
      tag: tagInput,
      is_pinned: isPinned,
    };

    setSaving(true);
    try {
      if (editingNote) {
        const updated = await updateNote(editingNote.id, payload);
        setNotes((prev) => prev.map((n) => (n.id === updated.id ? updated : n)));
      } else {
        const created = await createNote(payload);
        setNotes((prev) => [created, ...prev]);
      }
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      setSheetOpen(false);
    } catch (err) {
      Alert.alert("Gagal Menyimpan", err.message || "Coba lagi.");
    } finally {
      setSaving(false);
    }
  };

  const togglePin = async (note) => {
    Haptics.selectionAsync().catch(() => {});
    const updated = await updateNote(note.id, { is_pinned: !note.is_pinned });
    setNotes((prev) => prev.map((n) => (n.id === updated.id ? updated : n)));
  };

  const handleDelete = (n) => {
    Alert.alert("Hapus Catatan", `Hapus "${n.title}"?`, [
      { text: "Batal", style: "cancel" },
      {
        text: "Hapus",
        style: "destructive",
        onPress: async () => {
          await deleteNote(n.id);
          setNotes((prev) => prev.filter((item) => item.id !== n.id));
        },
      },
    ]);
  };

  const filteredNotes = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...notes]
      .filter((n) => (activeTag === "Semua" ? true : n.tag === activeTag))
      .filter((n) =>
        !q
          ? true
          : (n.title || "").toLowerCase().includes(q) ||
            (n.content || "").toLowerCase().includes(q)
      )
      .sort((a, b) => Number(b.is_pinned) - Number(a.is_pinned));
  }, [notes, activeTag, search]);

  return (
    <SafeAreaView edges={["top"]} style={[styles.safe, { backgroundColor: colors.bg }]}>
      <ScreenHeader
        title="Catatan & Jurnal"
        subtitle="Simpan ide, refleksi & catatan penting"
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

      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => loadNotes(true)}
            tintColor={colors.brand}
          />
        }
      >
        <TextInput
          value={search}
          onChangeText={setSearch}
          placeholder="Cari judul atau isi catatan..."
          placeholderTextColor={colors.textMuted}
          style={[styles.searchInput, { backgroundColor: colors.card, borderColor: colors.border, color: colors.text }]}
        />

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tagScroll}>
          {["Semua", ...NOTE_TAGS.map((t) => t.value)].map((tag) => {
            const active = activeTag === tag;
            return (
              <Pressable
                key={tag}
                onPress={() => setActiveTag(tag)}
                style={[
                  styles.tagChip,
                  {
                    backgroundColor: active ? `${colors.brand}22` : colors.card,
                    borderColor: active ? colors.brand : colors.border,
                  },
                ]}
              >
                <Text style={[styles.tagChipText, { color: active ? colors.brand : colors.textMuted }]}>
                  {tag}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {loading && !refreshing ? (
          <ActivityIndicator size="large" color={colors.brand} style={{ marginTop: 40 }} />
        ) : filteredNotes.length === 0 ? (
          <SurfaceCard style={{ alignItems: "center", paddingVertical: 28 }}>
            <Ionicons name="document-text-outline" size={38} color={colors.textMuted} />
            <Text style={[styles.emptyTitle, { color: colors.text }]}>Belum ada catatan</Text>
            <GradientButton small title="Buat Catatan" icon="add" onPress={openCreate} />
          </SurfaceCard>
        ) : (
          filteredNotes.map((n) => (
            <SurfaceCard key={n.id} style={{ padding: 15, gap: 8 }}>
              <Pressable onPress={() => openEdit(n)} style={{ gap: 6 }}>
                <View style={styles.rowBetween}>
                  <View style={[styles.pill, { backgroundColor: colors.surfaceSoft }]}>
                    <Text style={[styles.pillText, { color: colors.brand }]}>{n.tag}</Text>
                  </View>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                    <Pressable onPress={() => togglePin(n)} hitSlop={8}>
                      <Ionicons
                        name={n.is_pinned ? "pin" : "pin-outline"}
                        size={17}
                        color={n.is_pinned ? colors.amber : colors.textMuted}
                      />
                    </Pressable>
                    <Pressable onPress={() => handleDelete(n)} hitSlop={8}>
                      <Ionicons name="trash-outline" size={17} color={colors.textMuted} />
                    </Pressable>
                  </View>
                </View>

                <Text style={[styles.noteTitle, { color: colors.text }]}>{n.title}</Text>
                {n.content ? (
                  <Text style={[styles.noteBody, { color: colors.textMuted }]} numberOfLines={3}>
                    {n.content}
                  </Text>
                ) : null}
                <Text style={[styles.noteDate, { color: colors.textMuted }]}>
                  Diperbarui {formatShortDate(String(n.updated_at).slice(0, 10))}
                </Text>
              </Pressable>
            </SurfaceCard>
          ))
        )}
      </ScrollView>

      <CustomBottomSheet
        visible={sheetOpen}
        onClose={() => setSheetOpen(false)}
        title={editingNote ? "Edit Catatan" : "Catatan Baru"}
      >
        <View style={{ gap: 6 }}>
          <Text style={[styles.inputLabel, { color: colors.textMuted }]}>Judul</Text>
          <TextInput
            value={titleInput}
            onChangeText={setTitleInput}
            placeholder="Judul catatan..."
            placeholderTextColor={colors.textMuted}
            style={[styles.input, { backgroundColor: colors.bg, borderColor: colors.border, color: colors.text }]}
          />
        </View>

        <PickerField label="Tag" value={tagInput} onPress={() => setPickerVisible(true)} />

        <View style={styles.switchRow}>
          <Text style={[styles.switchLabel, { color: colors.text }]}>Sematkan di paling atas (Pin)</Text>
          <Switch
            value={isPinned}
            onValueChange={setIsPinned}
            trackColor={{ false: colors.border, true: colors.brand }}
            thumbColor="#FFFFFF"
          />
        </View>

        <View style={{ gap: 6 }}>
          <Text style={[styles.inputLabel, { color: colors.textMuted }]}>Isi Catatan</Text>
          <TextInput
            value={contentInput}
            onChangeText={setContentInput}
            placeholder="Tulis isi catatanmu di sini..."
            placeholderTextColor={colors.textMuted}
            multiline
            style={[
              styles.input,
              { minHeight: 130, textAlignVertical: "top", backgroundColor: colors.bg, borderColor: colors.border, color: colors.text },
            ]}
          />
        </View>

        <GradientButton title="Simpan Catatan" icon="checkmark" loading={saving} onPress={handleSave} />
      </CustomBottomSheet>

      <CustomPickerModal
        visible={pickerVisible}
        onClose={() => setPickerVisible(false)}
        title="Pilih Tag Catatan"
        options={NOTE_TAGS}
        selectedValue={tagInput}
        onSelect={setTagInput}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  headerBtn: { width: 38, height: 38, borderRadius: 19, alignItems: "center", justifyContent: "center" },
  content: { padding: 16, paddingBottom: 32, gap: 12 },
  searchInput: { borderWidth: 1, borderRadius: RADII.md, minHeight: 46, paddingHorizontal: 14, paddingVertical: 11, fontFamily: FONTS.medium, fontSize: 14, includeFontPadding: false },
  tagScroll: { gap: 8, paddingVertical: 2 },
  tagChip: { minHeight: 32, borderWidth: 1, borderRadius: RADII.pill, paddingHorizontal: 13, paddingVertical: 6, alignItems: "center", justifyContent: "center" },
  tagChipText: { fontFamily: FONTS.bold, fontSize: 12, lineHeight: 16, includeFontPadding: false, textAlignVertical: "center" },
  emptyTitle: { fontFamily: FONTS.bold, fontSize: 16, includeFontPadding: false },
  rowBetween: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  pill: { minHeight: 22, paddingHorizontal: 9, paddingVertical: 3, borderRadius: RADII.pill, alignItems: "center", justifyContent: "center" },
  pillText: { fontFamily: FONTS.bold, fontSize: 11, lineHeight: 14, includeFontPadding: false, textAlignVertical: "center" },
  noteTitle: { fontFamily: FONTS.bold, fontSize: 16, includeFontPadding: false },
  noteBody: { fontFamily: FONTS.regular, fontSize: 13, lineHeight: 19, includeFontPadding: false },
  noteDate: { fontFamily: FONTS.medium, fontSize: 11, includeFontPadding: false },
  inputLabel: { fontFamily: FONTS.semibold, fontSize: 12, includeFontPadding: false },
  input: { borderWidth: 1, borderRadius: RADII.md, minHeight: 46, paddingHorizontal: 14, paddingVertical: 11, fontFamily: FONTS.medium, fontSize: 14, includeFontPadding: false },
  switchRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  switchLabel: { fontFamily: FONTS.semibold, fontSize: 13 },
});
