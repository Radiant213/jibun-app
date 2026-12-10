import React from "react";
import { StyleSheet, View } from "react-native";
import { useTheme } from "../lib/ThemeContext";
import { cardShadow, RADII } from "../theme";

export default function SurfaceCard({ children, style, noPadding = false }) {
  const { colors, isDark } = useTheme();

  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: colors.card,
          borderColor: colors.border,
          padding: noPadding ? 0 : 18,
        },
        cardShadow(isDark),
        style,
      ]}
    >
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: RADII.lg,
    borderWidth: 1,
    gap: 12,
  },
});
