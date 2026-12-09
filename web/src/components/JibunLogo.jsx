import { useId } from "react";

export default function JibunLogo({ className = "h-9 w-9" }) {
  const gradId = useId();

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 64 64"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={gradId} x1="8" y1="8" x2="56" y2="56" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#F0544F" />
          <stop offset="55%" stopColor="#F4845F" />
          <stop offset="100%" stopColor="#FFB703" />
        </linearGradient>
      </defs>
      <path
        d="M 52.28 26.56 A 21 21 0 1 1 40.87 12.97"
        stroke={`url(#${gradId})`}
        strokeWidth="6.5"
        strokeLinecap="round"
      />
      <circle cx="32" cy="32" r="5.5" fill={`url(#${gradId})`} />
    </svg>
  );
}
