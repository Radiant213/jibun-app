import React, { useEffect, useState } from "react";
import { Image, StyleSheet, Text } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { resolveAvatarUrl } from "../lib/api";
import { FONTS, SUNSET_GRADIENT } from "../theme";

export default function UserAvatar({
  name = "J",
  avatarUrl,
  size = 40,
  borderRadius,
  style,
}) {
  const [imgError, setImgError] = useState(false);
  const src = resolveAvatarUrl(avatarUrl);
  const radius = typeof borderRadius === "number" ? borderRadius : size / 2;

  useEffect(() => {
    setImgError(false);
  }, [src]);

  const initial = (name || "J").trim().slice(0, 1).toUpperCase() || "J";
  const fontSize = Math.max(12, Math.round(size * 0.4));

  if (src && !imgError) {
    return (
      <Image
        source={{ uri: src }}
        onError={() => setImgError(true)}
        style={[
          styles.image,
          { width: size, height: size, borderRadius: radius },
          style,
        ]}
      />
    );
  }

  return (
    <LinearGradient
      colors={SUNSET_GRADIENT}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={[
        styles.fallback,
        { width: size, height: size, borderRadius: radius },
        style,
      ]}
    >
      <Text style={[styles.initial, { fontSize, lineHeight: Math.round(fontSize * 1.15) }]}>
        {initial}
      </Text>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  image: {
    resizeMode: "cover",
  },
  fallback: {
    alignItems: "center",
    justifyContent: "center",
  },
  initial: {
    fontFamily: FONTS.extrabold,
    color: "#FFFFFF",
    textAlign: "center",
    textAlignVertical: "center",
    includeFontPadding: false,
  },
});
