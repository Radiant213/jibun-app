export const LIGHT_COLORS = {
  mode: "light",
  bg: "#FCF9F5",
  card: "#FFFFFF",
  surfaceSoft: "#F6EFE7",
  border: "#EFE6DC",
  text: "#1E1B18",
  textMuted: "#78716C",
  brand: "#F0544F",
  coral: "#F4845F",
  amber: "#FFB703",
  leaf: "#10B981",
  sky: "#0EA5E9",
  danger: "#E11D48",
};

export const DARK_COLORS = {
  mode: "dark",
  bg: "#121113",
  card: "#1B191D",
  surfaceSoft: "#232026",
  border: "#2C2830",
  text: "#F7F3EE",
  textMuted: "#A8A29E",
  brand: "#F0544F",
  coral: "#F4845F",
  amber: "#FFB703",
  leaf: "#10B981",
  sky: "#38BDF8",
  danger: "#FB7185",
};

export const SUNSET_GRADIENT = ["#F0544F", "#F4845F", "#FFB703"];
export const SUNSET_SOFT_GRADIENT = ["rgba(240, 84, 79, 0.14)", "rgba(255, 183, 3, 0.12)"];

export const FONTS = {
  regular: "PlusJakartaSans_400Regular",
  medium: "PlusJakartaSans_500Medium",
  semibold: "PlusJakartaSans_600SemiBold",
  bold: "PlusJakartaSans_700Bold",
  extrabold: "PlusJakartaSans_800ExtraBold",
};

export const TYPE_RESET = {
  includeFontPadding: false,
  textAlignVertical: "center",
};

export function font(weight = "regular") {
  return {
    fontFamily: FONTS[weight] || FONTS.regular,
    includeFontPadding: false,
  };
}

export const RADII = {
  sm: 10,
  md: 14,
  lg: 20,
  xl: 26,
  pill: 999,
};

export const SPACING = {
  xs: 6,
  sm: 10,
  md: 16,
  lg: 22,
};

export function cardShadow(isDark) {
  if (isDark) {
    return {
      shadowColor: "#000000",
      shadowOffset: { width: 0, height: 6 },
      shadowOpacity: 0.25,
      shadowRadius: 12,
      elevation: 2,
    };
  }
  return {
    shadowColor: "#4A2C1D",
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.06,
    shadowRadius: 14,
    elevation: 2,
  };
}
