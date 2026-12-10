import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  AppState,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useIsFocused } from "@react-navigation/native";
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
import {
  clearPendingTransactions,
  getPendingTransactions,
  isNotificationListenerEnabled,
  isShieldNativeAvailable,
  openNotificationListenerSettings,
  removePendingTransaction,
} from "../lib/jibunShield";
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
  const isFocused = useIsFocused();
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

  // Antrean auto-deteksi notifikasi keuangan
  const [nativeShieldReady] = useState(() => isShieldNativeAvailable());
  const [notifListenerEnabled, setNotifListenerEnabled] = useState(false);
  const [pendingTxs, setPendingTxs] = useState([]);
  const [confirmingPendingId, setConfirmingPendingId] = useState(null);
  const [busyPendingId, setBusyPendingId] = useState(null);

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

  const loadPendingStatus = useCallback(async () => {
    const [enabled, list] = await Promise.all([
      isNotificationListenerEnabled(),
      getPendingTransactions(),
    ]);
    setNotifListenerEnabled(enabled);
    setPendingTxs(list);
  }, []);

  const loadTransactions = useCallback(
    async (isRefresh = false) => {
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      setError("");
      try {
        const [list] = await Promise.all([
          fetchTransactions(monthKey),
          loadPendingStatus(),
        ]);
        setTransactions(Array.isArray(list) ? list : []);
      } catch (err) {
        setError(err.message || "Gagal memuat transaksi.");
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [monthKey, loadPendingStatus]
  );

  useEffect(() => {
    loadTransactions(false);
  }, [loadTransactions]);

  useEffect(() => {
    if (isFocused) {
      loadPendingStatus();
    }
  }, [isFocused, loadPendingStatus]);

  useEffect(() => {
    const sub = AppState.addEventListener("change", (nextState) => {
      if (nextState === "active") {
        loadPendingStatus();
      }
    });
    return () => sub.remove();
  }, [loadPendingStatus]);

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
    setConfirmingPendingId(null);
    setTxType("expense");
    setAmountInput("");
    setCategory(EXPENSE_CATEGORIES[0].value);
    setTxDateInput(todayStr);
    setNoteInput("");
    setSheetOpen(true);
  };

  const openEditSheet = (tx) => {
    setEditingTx(tx);
    setConfirmingPendingId(null);
    setTxType(tx.tx_type || "expense");
    setAmountInput(String(tx.amount || ""));
    setCategory(tx.category || "Lainnya");
    setTxDateInput(tx.tx_date || todayStr);
    setNoteInput(tx.note || "");
    setSheetOpen(true);
  };

  const openPendingEditSheet = (item) => {
    const nextType = item.txType === "income" ? "income" : "expense";
    const allowedCats = nextType === "income" ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;
    const validCategory = allowedCats.some((c) => c.value === item.suggestedCategory)
      ? item.suggestedCategory
      : "Lainnya";
    const detectedDate = item.detectedAt ? toLocalDateStr(new Date(item.detectedAt)) : todayStr;

    setEditingTx(null);
    setConfirmingPendingId(item.id);
    setTxType(nextType);
    setAmountInput(String(Math.round(Number(item.amount) || 0)));
    setCategory(validCategory);
    setTxDateInput(detectedDate);
    setNoteInput(item.note || item.sourceApp || "");
    setSheetOpen(true);
  };

  const handleQuickConfirmPending = async (item) => {
    setBusyPendingId(item.id);
    try {
      const nextType = item.txType === "income" ? "income" : "expense";
      const detectedDate = item.detectedAt ? toLocalDateStr(new Date(item.detectedAt)) : todayStr;
      await createTransaction({
        tx_type: nextType,
        amount: Math.round(Number(item.amount) || 0),
        category: item.suggestedCategory || "Lainnya",
        note: item.note || item.sourceApp || "",
        tx_date: detectedDate,
      });
      await removePendingTransaction(item.id);
      setPendingTxs((prev) => prev.filter((p) => p.id !== item.id));
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      await loadTransactions(false);
    } catch (err) {
      Alert.alert("Gagal Mencatat", err.message || "Coba lagi.");
    } finally {
      setBusyPendingId(null);
    }
  };

  const handleDismissPending = async (item) => {
    Haptics.selectionAsync().catch(() => {});
    await removePendingTransaction(item.id);
    setPendingTxs((prev) => prev.filter((p) => p.id !== item.id));
  };

  const handleClearAllPending = () => {
    Alert.alert("Bersihkan Antrean", "Abaikan semua transaksi pending di kotak konfirmasi?", [
      { text: "Batal", style: "cancel" },
      {
        text: "Bersihkan",
        style: "destructive",
        onPress: async () => {
          await clearPendingTransactions();
          setPendingTxs([]);
        },
      },
    ]);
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
        if (confirmingPendingId) {
          await removePendingTransaction(confirmingPendingId);
          setPendingTxs((prev) => prev.filter((p) => p.id !== confirmingPendingId));
          setConfirmingPendingId(null);
        }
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

        {/* Status Akses Notifikasi Keuangan */}
        <SurfaceCard style={styles.notifCard}>
          <View style={styles.notifTopRow}>
            <View
              style={[
                styles.notifIconBox,
                {
                  backgroundColor: notifListenerEnabled
                    ? `${colors.leaf}1F`
                    : `${colors.amber}1F`,
                },
              ]}
            >
              <Ionicons
                name={notifListenerEnabled ? "notifications" : "notifications-outline"}
                size={18}
                color={notifListenerEnabled ? colors.leaf : colors.amber}
              />
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <View style={styles.notifTitleRow}>
                <Text style={[styles.notifTitle, { color: colors.text }]}>
                  Akses Notifikasi Keuangan
                </Text>
                <View
                  style={[
                    styles.statusPill,
                    {
                      backgroundColor: notifListenerEnabled
                        ? `${colors.leaf}22`
                        : `${colors.amber}22`,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.statusPillText,
                      { color: notifListenerEnabled ? colors.leaf : colors.amber },
                    ]}
                  >
                    {notifListenerEnabled ? "Aktif" : nativeShieldReady ? "Belum Aktif" : "APK"}
                  </Text>
                </View>
              </View>
              <Text style={[styles.notifSub, { color: colors.textMuted }]}>
                {notifListenerEnabled
                  ? "Deteksi SeaBank, myBCA, ShopeePay, GoPay, OVO & DANA aktif (anti-promo)"
                  : "Aktifkan agar mutasi & QRIS otomatis masuk ke kotak konfirmasi 1-tap"}
              </Text>
            </View>
            <Pressable
              onPress={openNotificationListenerSettings}
              style={({ pressed }) => [
                styles.notifActionBtn,
                {
                  backgroundColor: notifListenerEnabled ? colors.surfaceSoft : colors.brand,
                  opacity: pressed ? 0.8 : 1,
                },
              ]}
            >
              <Text
                style={[
                  styles.notifActionText,
                  { color: notifListenerEnabled ? colors.text : "#FFFFFF" },
                ]}
              >
                {notifListenerEnabled ? "Cek" : "Izinkan"}
              </Text>
            </Pressable>
          </View>
        </SurfaceCard>

        {/* Kotak Konfirmasi 1-Tap */}
        {pendingTxs.length > 0 && (
          <SurfaceCard style={{ borderColor: `${colors.amber}88` }}>
            <View style={styles.pendingHeader}>
              <View style={styles.pendingHeaderLeft}>
                <View style={[styles.pendingBadge, { backgroundColor: `${colors.amber}25` }]}>
                  <Ionicons name="sparkles" size={14} color={colors.amber} />
                </View>
                <Text style={[styles.pendingTitle, { color: colors.text }]}>
                  Perlu Konfirmasi ({pendingTxs.length})
                </Text>
              </View>
              {pendingTxs.length > 1 && (
                <Pressable onPress={handleClearAllPending} hitSlop={8}>
                  <Text style={[styles.clearAllText, { color: colors.textMuted }]}>
                    Bersihkan
                  </Text>
                </Pressable>
              )}
            </View>

            <View style={{ gap: 10 }}>
              {pendingTxs.map((item) => {
                const isIncome = item.txType === "income";
                const isBusy = busyPendingId === item.id;
                const timeStr = item.detectedAt
                  ? new Date(item.detectedAt).toLocaleTimeString("id-ID", {
                      hour: "2-digit",
                      minute: "2-digit",
                    })
                  : "";

                return (
                  <View
                    key={item.id}
                    style={[
                      styles.pendingItem,
                      { backgroundColor: colors.bg, borderColor: colors.border },
                    ]}
                  >
                    <View style={styles.pendingItemTop}>
                      <View style={styles.pendingBadgesWrap}>
                        <View style={[styles.sourceTag, { backgroundColor: `${colors.coral}22` }]}>
                          <Text style={[styles.sourceTagText, { color: colors.brand }]}>
                            {item.sourceApp || "Notifikasi"}
                          </Text>
                        </View>
                        <View
                          style={[
                            styles.sourceTag,
                            {
                              backgroundColor: isIncome
                                ? `${colors.leaf}22`
                                : `${colors.danger}1F`,
                            },
                          ]}
                        >
                          <Text
                            style={[
                              styles.sourceTagText,
                              { color: isIncome ? colors.leaf : colors.danger },
                            ]}
                          >
                            {isIncome ? "Pemasukan" : "Pengeluaran"}
                          </Text>
                        </View>
                      </View>
                      <Text
                        style={[
                          styles.pendingAmount,
                          { color: isIncome ? colors.leaf : colors.text },
                        ]}
                      >
                        {isIncome
                          ? `+${formatRupiah(item.amount)}`
                          : `-${formatRupiah(item.amount)}`}
                      </Text>
                    </View>

                    <Text style={[styles.pendingMeta, { color: colors.textMuted }]}>
                      Kategori saran: {item.suggestedCategory || "Lainnya"}
                      {timeStr ? ` • ${timeStr}` : ""}
                    </Text>

                    {item.note ? (
                      <Text
                        style={[styles.pendingNote, { color: colors.text }]}
                        numberOfLines={2}
                      >
                        {item.note}
                      </Text>
                    ) : null}

                    <View style={styles.pendingActions}>
                      <Pressable
                        onPress={() => handleQuickConfirmPending(item)}
                        disabled={isBusy}
                        style={({ pressed }) => [
                          styles.pendingBtnPrimary,
                          {
                            backgroundColor: colors.brand,
                            opacity: isBusy || pressed ? 0.8 : 1,
                          },
                        ]}
                      >
                        {isBusy ? (
                          <ActivityIndicator size="small" color="#FFFFFF" />
                        ) : (
                          <>
                            <Ionicons name="checkmark" size={14} color="#FFFFFF" />
                            <Text style={styles.pendingBtnPrimaryText}>Catat</Text>
                          </>
                        )}
                      </Pressable>

                      <Pressable
                        onPress={() => openPendingEditSheet(item)}
                        disabled={isBusy}
                        style={({ pressed }) => [
                          styles.pendingBtnSecondary,
                          {
                            backgroundColor: colors.surfaceSoft,
                            borderColor: colors.border,
                            opacity: pressed ? 0.8 : 1,
                          },
                        ]}
                      >
                        <Ionicons name="create-outline" size={14} color={colors.text} />
                        <Text style={[styles.pendingBtnSecondaryText, { color: colors.text }]}>
                          Edit
                        </Text>
                      </Pressable>

                      <Pressable
                        onPress={() => handleDismissPending(item)}
                        disabled={isBusy}
                        style={({ pressed }) => [
                          styles.pendingBtnSecondary,
                          {
                            backgroundColor: "transparent",
                            borderColor: colors.border,
                            opacity: pressed ? 0.75 : 1,
                          },
                        ]}
                      >
                        <Text
                          style={[styles.pendingBtnSecondaryText, { color: colors.textMuted }]}
                        >
                          Abaikan
                        </Text>
                      </Pressable>
                    </View>
                  </View>
                );
              })}
            </View>
          </SurfaceCard>
        )}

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
  title: { fontFamily: FONTS.extrabold, fontSize: 22, includeFontPadding: false },
  subtitle: { fontFamily: FONTS.regular, fontSize: 12, marginTop: 2, includeFontPadding: false },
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
  monthArrow: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: "rgba(255,255,255,0.2)",
    alignItems: "center",
    justifyContent: "center",
  },
  heroMonth: { fontFamily: FONTS.bold, fontSize: 14, color: "#FFFFFF", includeFontPadding: false, textAlignVertical: "center" },
  heroLabel: { fontFamily: FONTS.medium, fontSize: 12, color: "rgba(255,255,255,0.88)", includeFontPadding: false },
  heroBalance: { fontFamily: FONTS.extrabold, fontSize: 28, color: "#FFFFFF", includeFontPadding: false },
  heroMetricsRow: { flexDirection: "row", gap: 10, marginTop: 6 },
  heroGlassBox: { flex: 1, backgroundColor: "rgba(18,17,19,0.24)", borderRadius: RADII.md, padding: 11, gap: 3 },
  heroMetricTitleRow: { flexDirection: "row", alignItems: "center", gap: 5 },
  heroMetricLabel: { fontFamily: FONTS.medium, fontSize: 11, color: "rgba(255,255,255,0.86)", includeFontPadding: false },
  heroMetricValue: { fontFamily: FONTS.bold, fontSize: 14, color: "#FFFFFF", includeFontPadding: false },
  notifCard: { padding: 14 },
  notifTopRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  notifIconBox: { width: 38, height: 38, borderRadius: 19, alignItems: "center", justifyContent: "center" },
  notifTitleRow: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 6 },
  notifTitle: { fontFamily: FONTS.bold, fontSize: 14, includeFontPadding: false },
  notifSub: { fontFamily: FONTS.regular, fontSize: 11, lineHeight: 15, includeFontPadding: false },
  statusPill: {
    minHeight: 20,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: RADII.pill,
    alignItems: "center",
    justifyContent: "center",
  },
  statusPillText: { fontFamily: FONTS.bold, fontSize: 10, lineHeight: 13, includeFontPadding: false, textAlignVertical: "center" },
  notifActionBtn: {
    minHeight: 34,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: RADII.sm,
    alignItems: "center",
    justifyContent: "center",
  },
  notifActionText: { fontFamily: FONTS.bold, fontSize: 12, lineHeight: 16, includeFontPadding: false, textAlignVertical: "center" },
  pendingHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  pendingHeaderLeft: { flexDirection: "row", alignItems: "center", gap: 8 },
  pendingBadge: { width: 28, height: 28, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  pendingTitle: { fontFamily: FONTS.bold, fontSize: 16, includeFontPadding: false },
  clearAllText: { fontFamily: FONTS.semibold, fontSize: 12, includeFontPadding: false },
  pendingItem: { borderWidth: 1, borderRadius: RADII.md, padding: 12, gap: 6 },
  pendingItemTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  pendingBadgesWrap: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 6, flex: 1 },
  sourceTag: {
    minHeight: 22,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADII.pill,
    alignItems: "center",
    justifyContent: "center",
  },
  sourceTagText: { fontFamily: FONTS.bold, fontSize: 10, lineHeight: 13, includeFontPadding: false, textAlignVertical: "center" },
  pendingAmount: { fontFamily: FONTS.extrabold, fontSize: 15, includeFontPadding: false },
  pendingMeta: { fontFamily: FONTS.medium, fontSize: 11, includeFontPadding: false },
  pendingNote: { fontFamily: FONTS.regular, fontSize: 12, lineHeight: 17, includeFontPadding: false },
  pendingActions: { flexDirection: "row", gap: 8, marginTop: 4 },
  pendingBtnPrimary: {
    flex: 1.15,
    minHeight: 36,
    borderRadius: RADII.sm,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
    paddingHorizontal: 10,
  },
  pendingBtnPrimaryText: {
    fontFamily: FONTS.bold,
    fontSize: 12,
    lineHeight: 16,
    color: "#FFFFFF",
    includeFontPadding: false,
    textAlignVertical: "center",
  },
  pendingBtnSecondary: {
    flex: 1,
    minHeight: 36,
    borderRadius: RADII.sm,
    borderWidth: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
    paddingHorizontal: 8,
  },
  pendingBtnSecondaryText: {
    fontFamily: FONTS.bold,
    fontSize: 12,
    lineHeight: 16,
    includeFontPadding: false,
    textAlignVertical: "center",
  },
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
  dateGroupHeader: { fontFamily: FONTS.bold, fontSize: 12, marginLeft: 4, includeFontPadding: false },
  txRow: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingVertical: 13 },
  txIcon: { width: 38, height: 38, borderRadius: 19, alignItems: "center", justifyContent: "center" },
  txCategory: { fontFamily: FONTS.bold, fontSize: 14, includeFontPadding: false },
  txNote: { fontFamily: FONTS.regular, fontSize: 12, marginTop: 1, includeFontPadding: false },
  txAmount: { fontFamily: FONTS.extrabold, fontSize: 14, includeFontPadding: false },
  typeSwitchRow: { flexDirection: "row", gap: 10 },
  typeChip: {
    flex: 1,
    minHeight: 42,
    borderWidth: 1,
    borderRadius: RADII.md,
    paddingVertical: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  typeChipText: { fontFamily: FONTS.bold, fontSize: 13, lineHeight: 17, includeFontPadding: false, textAlignVertical: "center" },
  inputLabel: { fontFamily: FONTS.semibold, fontSize: 12, includeFontPadding: false },
  amountInput: { borderWidth: 1, borderRadius: RADII.md, paddingHorizontal: 14, paddingVertical: 12, fontFamily: FONTS.extrabold, fontSize: 20, includeFontPadding: false },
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
});
