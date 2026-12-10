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
import {
  createTransaction,
  deleteTransaction,
  fetchTransactions,
  updateTransaction,
} from "../lib/api";
import {
  addDaysDateStr,
  formatMonthKey,
  formatMonthTitle,
  formatRupiah,
  formatShortDate,
  toLocalDateStr,
} from "../lib/format";
import { useTheme } from "../lib/ThemeContext";
import { FONTS, RADII, SUNSET_GRADIENT } from "../theme";

const EXPENSE_CATEGORIES = [
  { label: "Makan & Minum", value: "Makan & Minum", dotColor: "#F0544F" },
  { label: "Transportasi", value: "Transportasi", dotColor: "#38BDF8" },
  { label: "Belanja", value: "Belanja", dotColor: "#FFB703" },
  { label: "Tagihan & Kuota", value: "Tagihan & Kuota", dotColor: "#F4845F" },
  { label: "Hiburan", value: "Hiburan", dotColor: "#A855F7" },
  { label: "Lainnya", value: "Lainnya", dotColor: "#78716C" },
];

const INCOME_CATEGORIES = [
  { label: "Uang Saku / PKL", value: "Uang Saku / PKL", dotColor: "#10B981" },
  { label: "Gaji / Proyek", value: "Gaji / Proyek", dotColor: "#38BDF8" },
  { label: "Bonus", value: "Bonus", dotColor: "#FFB703" },
  { label: "Lainnya", value: "Lainnya", dotColor: "#78716C" },
];

export default function FinanceScreen() {
  const { colors } = useTheme();
  const now = useMemo(() => new Date(), []);
  const todayStr = useMemo(() => toLocalDateStr(now), [now]);

  const [cursorYear, setCursorYear] = useState(now.getFullYear());
  const [cursorMonth, setCursorMonth] = useState(now.getMonth());
  const [filterType, setFilterType] = useState("all");

  const [transactions, setTransactions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  // Bottom sheet state
  const [sheetOpen, setSheetOpen] = useState(false);
  const [editingTx, setEditingTx] = useState(null);
  const [txType, setTxType] = useState("expense");
  const [amountInput, setAmountInput] = useState("");
  const [category, setCategory] = useState("Makan & Minum");
  const [txDateInput, setTxDateInput] = useState(todayStr);
  const [noteInput, setNoteInput] = useState("");
  const [pickerVisible, setPickerVisible] = useState(false);
  const [saving, setSaving] = useState(false);

  const monthKey = useMemo(
    () => formatMonthKey(new Date(cursorYear, cursorMonth, 1)),
    [cursorYear, cursorMonth]
  );

  const loadTransactions = useCallback(
    async (isRefresh = false) => {
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      setError("");
      try {
        const list = await fetchTransactions(monthKey);
        setTransactions(Array.isArray(list) ? list : []);
      } catch (err) {
        setError(err.message || "Gagal memuat transaksi.");
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [monthKey]
  );

  useEffect(() => {
    loadTransactions(false);
  }, [loadTransactions]);

  const changeMonth = (delta) => {
    const d = new Date(cursorYear, cursorMonth + delta, 1);
    setCursorYear(d.getFullYear());
    setCursorMonth(d.getMonth());
  };

  const summary = useMemo(() => {
    let income = 0;
    let expense = 0;
    for (const tx of transactions) {
      if (tx.tx_type === "income") income += Number(tx.amount) || 0;
      else expense += Number(tx.amount) || 0;
    }
    return { income, expense, balance: income - expense };
  }, [transactions]);

  const groupedByDate = useMemo(() => {
    const filtered =
      filterType === "all"
        ? transactions
        : transactions.filter((t) => t.tx_type === filterType);

    const groups = [];
    const byDate = {};
    for (const tx of filtered) {
      const key = String(tx.tx_date || "").slice(0, 10) || todayStr;
      if (!byDate[key]) {
        byDate[key] = { date: key, items: [] };
        groups.push(byDate[key]);
      }
      byDate[key].items.push(tx);
    }
    return groups;
  }, [transactions, filterType, todayStr]);

  const openCreateSheet = () => {
    setEditingTx(null);
    setTxType("expense");
    setAmountInput("");
    setCategory(EXPENSE_CATEGORIES[0].value);
    setTxDateInput(todayStr);
    setNoteInput("");
    setSheetOpen(true);
  };

  const openEditSheet = (tx) => {
    setEditingTx(tx);
    setTxType(tx.tx_type || "expense");
    setAmountInput(String(tx.amount || ""));
    setCategory(tx.category || "Lainnya");
    setTxDateInput(tx.tx_date || todayStr);
    setNoteInput(tx.note || "");
    setSheetOpen(true);
  };

  const handleSave = async () => {
    const parsedAmount = parseInt(amountInput.replace(/[^0-9]/g, ""), 10);
    const cleanDate = txDateInput.trim();
    if (!parsedAmount || parsedAmount <= 0) {
      Alert.alert("Nominal Tidak Valid", "Masukkan nominal lebih dari 0.");
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(cleanDate)) {
      Alert.alert("Tanggal Tidak Valid", "Gunakan format YYYY-MM-DD.");
      return;
    }

    const payload = {
      tx_type: txType,
      amount: parsedAmount,
      category,
      note: noteInput.trim(),
      tx_date: cleanDate,
    };

    setSaving(true);
    try {
      if (editingTx) {
        await updateTransaction(editingTx.id, payload);
      } else {
        await createTransaction(payload);
      }
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      setSheetOpen(false);
      await loadTransactions(false);
    } catch (err) {
      Alert.alert("Gagal Menyimpan", err.message || "Coba lagi.");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = (tx) => {
    Alert.alert("Hapus Transaksi", `Hapus catatan ${formatRupiah(tx.amount)}?`, [
      { text: "Batal", style: "cancel" },
      {
        text: "Hapus",
        style: "destructive",
        onPress: async () => {
          try {
            await deleteTransaction(tx.id);
            setTransactions((prev) => prev.filter((item) => item.id !== tx.id));
          } catch (err) {
            Alert.alert("Gagal", err.message || "Tidak dapat menghapus transaksi.");
          }
        },
      },
    ]);
  };

  const categoryOptions = txType === "income" ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.bg }]} edges={["top"]}>
      <ScrollView
        contentContainerStyle={styles.container}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => loadTransactions(true)}
            tintColor={colors.brand}
          />
        }
      >
        <View style={styles.headerRow}>
          <View>
            <Text style={[styles.title, { color: colors.text }]}>Keuangan</Text>
            <Text style={[styles.subtitle, { color: colors.textMuted }]}>
              Pantau arus kas harian & bulanan
            </Text>
          </View>
          <GradientButton small title="Catat" icon="add" onPress={openCreateSheet} />
        </View>

        {/* Hero Card Gradien Japanese Sunset */}
        <LinearGradient
          colors={SUNSET_GRADIENT}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.heroCard}
        >
          <View style={styles.heroTopBar}>
            <Pressable onPress={() => changeMonth(-1)} style={styles.monthArrow}>
              <Ionicons name="chevron-back" size={18} color="#FFFFFF" />
            </Pressable>
            <Text style={styles.heroMonth}>{formatMonthTitle(cursorYear, cursorMonth)}</Text>
            <Pressable onPress={() => changeMonth(1)} style={styles.monthArrow}>
              <Ionicons name="chevron-forward" size={18} color="#FFFFFF" />
            </Pressable>
          </View>

          <Text style={styles.heroLabel}>Saldo Bulan Ini</Text>
          <Text style={styles.heroBalance}>{formatRupiah(summary.balance)}</Text>

          <View style={styles.heroMetricsRow}>
            <View style={styles.heroGlassBox}>
              <View style={styles.heroMetricTitleRow}>
                <Ionicons name="arrow-down-circle" size={15} color="#A7F3D0" />
                <Text style={styles.heroMetricLabel}>Pemasukan</Text>
              </View>
              <Text style={styles.heroMetricValue}>{formatRupiah(summary.income)}</Text>
            </View>
            <View style={styles.heroGlassBox}>
              <View style={styles.heroMetricTitleRow}>
                <Ionicons name="arrow-up-circle" size={15} color="#FECDD3" />
                <Text style={styles.heroMetricLabel}>Pengeluaran</Text>
              </View>
              <Text style={styles.heroMetricValue}>{formatRupiah(summary.expense)}</Text>
            </View>
          </View>
        </LinearGradient>

        {/* Filter Transaksi */}
        <View style={styles.filterRow}>
          {[
            { key: "all", label: "Semua" },
            { key: "expense", label: "Pengeluaran" },
            { key: "income", label: "Pemasukan" },
          ].map((f) => {
            const active = filterType === f.key;
            return (
              <Pressable
                key={f.key}
                onPress={() => {
                  Haptics.selectionAsync().catch(() => {});
                  setFilterType(f.key);
                }}
                style={[
                  styles.filterChip,
                  {
                    backgroundColor: active ? `${colors.brand}20` : colors.card,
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
                  {f.label}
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
        ) : groupedByDate.length === 0 ? (
          <SurfaceCard style={{ alignItems: "center", paddingVertical: 28 }}>
            <Ionicons name="wallet-outline" size={38} color={colors.textMuted} />
            <Text style={[styles.emptyTitle, { color: colors.text }]}>
              Belum ada transaksi bulan ini
            </Text>
            <Text style={[styles.subtitle, { color: colors.textMuted }]}>
              Tap "+ Catat" untuk mencatat pemasukan atau pengeluaran.
            </Text>
          </SurfaceCard>
        ) : (
          groupedByDate.map((group) => (
            <View key={group.date} style={{ gap: 8 }}>
              <Text style={[styles.dateGroupHeader, { color: colors.textMuted }]}>
                {formatShortDate(group.date)} • {group.date}
              </Text>
              <SurfaceCard noPadding style={{ overflow: "hidden" }}>
                {group.items.map((tx, idx) => {
                  const isIncome = tx.tx_type === "income";
                  return (
                    <Pressable
                      key={tx.id}
                      onPress={() => openEditSheet(tx)}
                      style={[
                        styles.txRow,
                        idx > 0 && { borderTopWidth: 1, borderTopColor: colors.border },
                      ]}
                    >
                      <View
                        style={[
                          styles.txIcon,
                          {
                            backgroundColor: isIncome
                              ? `${colors.leaf}1D`
                              : `${colors.brand}1D`,
                          },
                        ]}
                      >
                        <Ionicons
                          name={isIncome ? "trending-up" : "trending-down"}
                          size={18}
                          color={isIncome ? colors.leaf : colors.brand}
                        />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.txCategory, { color: colors.text }]}>
                          {tx.category}
                        </Text>
                        {tx.note ? (
                          <Text
                            style={[styles.txNote, { color: colors.textMuted }]}
                            numberOfLines={1}
                          >
                            {tx.note}
                          </Text>
                        ) : null}
                      </View>
                      <Text
                        style={[
                          styles.txAmount,
                          { color: isIncome ? colors.leaf : colors.text },
                        ]}
                      >
                        {isIncome ? `+${formatRupiah(tx.amount)}` : `-${formatRupiah(tx.amount)}`}
                      </Text>
                      <Pressable
                        onPress={() => handleDelete(tx)}
                        hitSlop={8}
                        style={{ paddingLeft: 6 }}
                      >
                        <Ionicons name="trash-outline" size={16} color={colors.textMuted} />
                      </Pressable>
                    </Pressable>
                  );
                })}
              </SurfaceCard>
            </View>
          ))
        )}
      </ScrollView>

      {/* Bottom Sheet Catat / Edit Transaksi */}
      <CustomBottomSheet
        visible={sheetOpen}
        onClose={() => setSheetOpen(false)}
        title={editingTx ? "Edit Transaksi" : "Catat Transaksi"}
      >
        <View style={styles.typeSwitchRow}>
          {[
            { key: "expense", label: "Pengeluaran", color: colors.brand },
            { key: "income", label: "Pemasukan", color: colors.leaf },
          ].map((opt) => {
            const active = txType === opt.key;
            return (
              <Pressable
                key={opt.key}
                onPress={() => {
                  setTxType(opt.key);
                  setCategory(
                    opt.key === "income"
                      ? INCOME_CATEGORIES[0].value
                      : EXPENSE_CATEGORIES[0].value
                  );
                }}
                style={[
                  styles.typeChip,
                  {
                    backgroundColor: active ? `${opt.color}20` : colors.bg,
                    borderColor: active ? opt.color : colors.border,
                  },
                ]}
              >
                <Text style={[styles.typeChipText, { color: active ? opt.color : colors.textMuted }]}>
                  {opt.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <View style={{ gap: 6 }}>
          <Text style={[styles.inputLabel, { color: colors.textMuted }]}>Nominal (Rp)</Text>
          <TextInput
            value={amountInput}
            onChangeText={setAmountInput}
            keyboardType="number-pad"
            placeholder="25000"
            placeholderTextColor={colors.textMuted}
            style={[styles.amountInput, { backgroundColor: colors.bg, borderColor: colors.border, color: colors.text }]}
          />
        </View>

        <PickerField
          label="Kategori"
          value={category}
          onPress={() => setPickerVisible(true)}
        />

        <View style={{ gap: 6 }}>
          <Text style={[styles.inputLabel, { color: colors.textMuted }]}>Tanggal (YYYY-MM-DD)</Text>
          <View style={styles.chipRow}>
            {[
              { label: "Hari Ini", val: todayStr },
              { label: "Kemarin", val: addDaysDateStr(new Date(), -1) },
            ].map((chip) => (
              <Pressable
                key={chip.label}
                onPress={() => setTxDateInput(chip.val)}
                style={[
                  styles.quickChip,
                  {
                    backgroundColor:
                      txDateInput === chip.val ? `${colors.brand}20` : colors.surfaceSoft,
                    borderColor: txDateInput === chip.val ? colors.brand : colors.border,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.quickChipText,
                    { color: txDateInput === chip.val ? colors.brand : colors.textMuted },
                  ]}
                >
                  {chip.label}
                </Text>
              </Pressable>
            ))}
          </View>
          <TextInput
            value={txDateInput}
            onChangeText={setTxDateInput}
            placeholder="YYYY-MM-DD"
            placeholderTextColor={colors.textMuted}
            style={[styles.input, { backgroundColor: colors.bg, borderColor: colors.border, color: colors.text }]}
          />
        </View>

        <View style={{ gap: 6 }}>
          <Text style={[styles.inputLabel, { color: colors.textMuted }]}>Catatan (Opsional)</Text>
          <TextInput
            value={noteInput}
            onChangeText={setNoteInput}
            placeholder="Contoh: Nasi padang + es teh"
            placeholderTextColor={colors.textMuted}
            style={[styles.input, { backgroundColor: colors.bg, borderColor: colors.border, color: colors.text }]}
          />
        </View>

        <GradientButton
          title={editingTx ? "Simpan Perubahan" : "Simpan Transaksi"}
          icon="checkmark"
          loading={saving}
          onPress={handleSave}
        />
      </CustomBottomSheet>

      <CustomPickerModal
        visible={pickerVisible}
        onClose={() => setPickerVisible(false)}
        title="Pilih Kategori"
        options={categoryOptions}
        selectedValue={category}
        onSelect={setCategory}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  container: { padding: 16, paddingBottom: 32, gap: 14 },
  headerRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 10 },
  title: { fontFamily: FONTS.extrabold, fontSize: 22 },
  subtitle: { fontFamily: FONTS.regular, fontSize: 12, marginTop: 2 },
  heroCard: {
    borderRadius: RADII.lg,
    padding: 18,
    gap: 8,
    shadowColor: "#F0544F",
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.28,
    shadowRadius: 16,
    elevation: 5,
  },
  heroTopBar: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 4 },
  monthArrow: { width: 32, height: 32, borderRadius: 10, backgroundColor: "rgba(255,255,255,0.2)", alignItems: "center", justifyContent: "center" },
  heroMonth: { fontFamily: FONTS.bold, fontSize: 14, color: "#FFFFFF" },
  heroLabel: { fontFamily: FONTS.medium, fontSize: 12, color: "rgba(255,255,255,0.88)" },
  heroBalance: { fontFamily: FONTS.extrabold, fontSize: 28, color: "#FFFFFF" },
  heroMetricsRow: { flexDirection: "row", gap: 10, marginTop: 6 },
  heroGlassBox: { flex: 1, backgroundColor: "rgba(18,17,19,0.24)", borderRadius: RADII.md, padding: 11, gap: 3 },
  heroMetricTitleRow: { flexDirection: "row", alignItems: "center", gap: 5 },
  heroMetricLabel: { fontFamily: FONTS.medium, fontSize: 11, color: "rgba(255,255,255,0.86)" },
  heroMetricValue: { fontFamily: FONTS.bold, fontSize: 14, color: "#FFFFFF" },
  filterRow: { flexDirection: "row", gap: 8 },
  filterChip: { borderWidth: 1, borderRadius: RADII.pill, paddingHorizontal: 14, paddingVertical: 7 },
  filterLabel: { fontFamily: FONTS.bold, fontSize: 12 },
  errorBox: { borderRadius: RADII.md, padding: 12 },
  errorText: { fontFamily: FONTS.semibold, fontSize: 13 },
  emptyTitle: { fontFamily: FONTS.bold, fontSize: 16 },
  dateGroupHeader: { fontFamily: FONTS.bold, fontSize: 12, marginLeft: 4 },
  txRow: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingVertical: 13 },
  txIcon: { width: 38, height: 38, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  txCategory: { fontFamily: FONTS.bold, fontSize: 14 },
  txNote: { fontFamily: FONTS.regular, fontSize: 12, marginTop: 1 },
  txAmount: { fontFamily: FONTS.extrabold, fontSize: 14 },
  typeSwitchRow: { flexDirection: "row", gap: 10 },
  typeChip: { flex: 1, borderWidth: 1, borderRadius: RADII.md, paddingVertical: 11, alignItems: "center" },
  typeChipText: { fontFamily: FONTS.bold, fontSize: 13 },
  inputLabel: { fontFamily: FONTS.semibold, fontSize: 12 },
  amountInput: { borderWidth: 1, borderRadius: RADII.md, paddingHorizontal: 14, paddingVertical: 12, fontFamily: FONTS.extrabold, fontSize: 20 },
  input: { borderWidth: 1, borderRadius: RADII.md, paddingHorizontal: 14, paddingVertical: 11, fontFamily: FONTS.medium, fontSize: 14 },
  chipRow: { flexDirection: "row", gap: 8 },
  quickChip: { borderWidth: 1, borderRadius: RADII.pill, paddingHorizontal: 12, paddingVertical: 6 },
  quickChipText: { fontFamily: FONTS.bold, fontSize: 11 },
});
