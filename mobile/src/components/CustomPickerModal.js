import React from "react";
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import * as Haptics from "expo-haptics";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "../lib/ThemeContext";
import { FONTS, RADII } from "../theme";

export function PickerField({ label, value, placeholder = "Pilih...", onPress, icon = "chevron-down" }) {
  const { colors } = useTheme();

  return (
    <View style={styles.fieldWrap}>
      {label ? <Text style={[styles.fieldLabel, { color: colors.textMuted }]}>{label}</Text> : null}
      <Pressable
        onPress={onPress}
        style={({ pressed }) => [
          styles.fieldBox,
          {
            backgroundColor: colors.bg,
            borderColor: colors.border,
            opacity: pressed ? 0.8 : 1,
          },
        ]}
      >
        <Text
          style={[
            styles.fieldValue,
            { color: value ? colors.text : colors.textMuted },
          ]}
          numberOfLines={1}
        >
          {value || placeholder}
        </Text>
        <Ionicons name={icon} size={18} color={colors.textMuted} />
      </Pressable>
    </View>
  );
}

export default function CustomPickerModal({
  visible,
  onClose,
  title = "Pilih Opsi",
  options = [],
  selectedValue,
  onSelect,
}) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();

  const handleSelect = (val) => {
    Haptics.selectionAsync().catch(() => {});
    onSelect?.(val);
    onClose?.();
  };

  return (
    <Modal
      visible={visible}
      transparent
      statusBarTranslucent
      animationType="fade"
      onRequestClose={onClose}
    >
      <View style={styles.overlay}>
        <Pressable style={styles.backdrop} onPress={onClose} />
        <View
          style={[
            styles.sheet,
            {
              backgroundColor: colors.card,
              borderColor: colors.border,
              paddingBottom: Math.max(insets.bottom, 16),
            },
          ]}
        >
          <View style={styles.header}>
            <Text style={[styles.title, { color: colors.text }]}>{title}</Text>
            <Pressable
              onPress={onClose}
              style={[styles.closeBtn, { backgroundColor: colors.surfaceSoft }]}
            >
              <Ionicons name="close" size={18} color={colors.textMuted} />
            </Pressable>
          </View>

          <ScrollView style={styles.list} contentContainerStyle={{ gap: 8 }}>
            {options.map((opt) => {
              const active = opt.value === selectedValue;
              return (
                <Pressable
                  key={String(opt.value)}
                  onPress={() => handleSelect(opt.value)}
                  style={({ pressed }) => [
                    styles.optionRow,
                    {
                      backgroundColor: active ? `${colors.brand}18` : colors.bg,
                      borderColor: active ? colors.brand : colors.border,
                      opacity: pressed ? 0.85 : 1,
                    },
                  ]}
                >
                  <View style={styles.optionLeft}>
                    {opt.dotColor ? (
                      <View style={[styles.dot, { backgroundColor: opt.dotColor }]} />
                    ) : null}
                    <View style={{ flex: 1 }}>
                      <Text
                        style={[
                          styles.optionLabel,
                          { color: active ? colors.brand : colors.text },
                        ]}
                      >
                        {opt.label}
                      </Text>
                      {opt.subtitle ? (
                        <Text style={[styles.optionSub, { color: colors.textMuted }]}>
                          {opt.subtitle}
                        </Text>
                      ) : null}
                    </View>
                  </View>

                  {active ? (
                    <Ionicons name="checkmark-circle" size={20} color={colors.brand} />
                  ) : null}
                </Pressable>
              );
            })}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fieldWrap: {
    gap: 6,
  },
  fieldLabel: {
    fontFamily: FONTS.semibold,
    fontSize: 12,
    includeFontPadding: false,
  },
  fieldBox: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderWidth: 1,
    borderRadius: RADII.md,
    minHeight: 46,
    paddingHorizontal: 14,
    paddingVertical: 11,
    gap: 8,
  },
  fieldValue: {
    flex: 1,
    fontFamily: FONTS.medium,
    fontSize: 14,
    includeFontPadding: false,
    textAlignVertical: "center",
  },
  overlay: {
    flex: 1,
    justifyContent: "flex-end",
  },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(10, 9, 11, 0.62)",
  },
  sheet: {
    maxHeight: "72%",
    borderTopLeftRadius: RADII.xl,
    borderTopRightRadius: RADII.xl,
    borderTopWidth: 1,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    paddingHorizontal: 20,
    paddingTop: 18,
    gap: 12,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  title: {
    fontFamily: FONTS.bold,
    fontSize: 17,
    includeFontPadding: false,
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: "center",
    justifyContent: "center",
  },
  list: {
    maxHeight: 380,
  },
  optionRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderWidth: 1,
    borderRadius: RADII.md,
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 10,
  },
  optionLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    flex: 1,
  },
  dot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  optionLabel: {
    fontFamily: FONTS.semibold,
    fontSize: 14,
    includeFontPadding: false,
  },
  optionSub: {
    fontFamily: FONTS.regular,
    fontSize: 12,
    marginTop: 1,
    includeFontPadding: false,
  },
});
