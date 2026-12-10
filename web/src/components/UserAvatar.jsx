import { useEffect, useState } from "react";
import { cn, resolveAvatarUrl } from "../lib/utils";

const SIZES = {
  xs: "h-6 w-6 text-[10px]",
  sm: "h-7 w-7 text-xs",
  md: "h-8 w-8 text-xs",
  lg: "h-10 w-10 text-sm",
  xl: "h-20 w-20 text-2xl",
};

export default function UserAvatar({ name = "J", avatarUrl, size = "md", className = "" }) {
  const [imgError, setImgError] = useState(false);
  const src = resolveAvatarUrl(avatarUrl);

  useEffect(() => {
    setImgError(false);
  }, [src]);

  const initial = (name || "J").trim().slice(0, 1).toUpperCase() || "J";
  const sizeClass = SIZES[size] || SIZES.md;

  if (src && !imgError) {
    return (
      <img
        src={src}
        alt={name}
        onError={() => setImgError(true)}
        className={cn("shrink-0 rounded-full object-cover", sizeClass, className)}
      />
    );
  }

  return (
    <span
      className={cn(
        "flex shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-brand to-gold font-display font-bold text-white",
        sizeClass,
        className,
      )}
    >
      {initial}
    </span>
  );
}
