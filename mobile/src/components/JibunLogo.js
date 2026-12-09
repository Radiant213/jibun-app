import React, { useId } from "react";
import Svg, { Circle, Defs, LinearGradient, Path, Stop } from "react-native-svg";

export default function JibunLogo({ size = 40 }) {
  const gradId = useId();

  return (
    <Svg width={size} height={size} viewBox="0 0 64 64" fill="none">
      <Defs>
        <LinearGradient id={gradId} x1="8" y1="8" x2="56" y2="56" gradientUnits="userSpaceOnUse">
          <Stop offset="0%" stopColor="#F0544F" />
          <Stop offset="55%" stopColor="#F4845F" />
          <Stop offset="100%" stopColor="#FFB703" />
        </LinearGradient>
      </Defs>
      <Path
        d="M 52.28 26.56 A 21 21 0 1 1 40.87 12.97"
        stroke={`url(#${gradId})`}
        strokeWidth="6.5"
        strokeLinecap="round"
      />
      <Circle cx="32" cy="32" r="5.5" fill={`url(#${gradId})`} />
    </Svg>
  );
}
