import { useEffect, useRef, useState } from "react";
import { Check, ChevronDown } from "lucide-react";
import { cn } from "../lib/utils";

function normalizeOptions(options) {
  return (options || []).map((opt) =>
    typeof opt === "object" && opt !== null
      ? { value: String(opt.value), label: opt.label }
      : { value: String(opt), label: String(opt) }
  );
}

export default function CustomSelect({
  id,
  value,
  onChange,
  options,
  placeholder = "Pilih opsi",
  ariaLabel,
  className = "",
  buttonClassName = "",
  disabled = false,
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef(null);

  const normalized = normalizeOptions(options);
  const selected = normalized.find((opt) => opt.value === String(value ?? ""));

  useEffect(() => {
    if (!open) return undefined;

    const handleOutside = (e) => {
      if (rootRef.current && !rootRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    const handleKey = (e) => {
      if (e.key === "Escape") setOpen(false);
    };

    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleKey);
    };
  }, [open]);

  return (
    <div ref={rootRef} className={cn("relative", className)}>
      <button
        id={id}
        type="button"
        disabled={disabled}
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => !disabled && setOpen((prev) => !prev)}
        className={cn(
          "input flex w-full cursor-pointer items-center justify-between gap-2 text-left",
          open && "border-[#F4845F] bg-surface ring-2 ring-[#F4845F]/20",
          disabled && "cursor-not-allowed opacity-50",
          buttonClassName
        )}
      >
        <span className={cn("truncate", !selected && "text-muted")}>
          {selected ? selected.label : placeholder}
        </span>
        <ChevronDown
          size={16}
          className={cn(
            "shrink-0 text-brand transition-transform duration-150 dark:text-coral",
            open && "rotate-180"
          )}
        />
      </button>

      {open && (
        <ul
          role="listbox"
          aria-labelledby={id}
          className="thin-scrollbar absolute left-0 right-0 top-[calc(100%+6px)] z-50 max-h-60 overflow-y-auto rounded-2xl border border-line/90 bg-white p-1.5 shadow-xl shadow-brand/10 dark:border-[#2C2830] dark:bg-[#1B191D] dark:shadow-black/60"
        >
          {normalized.map((opt) => {
            const active = opt.value === String(value ?? "");
            return (
              <li key={opt.value} role="option" aria-selected={active}>
                <button
                  type="button"
                  onClick={() => {
                    onChange?.(opt.value);
                    setOpen(false);
                  }}
                  className={cn(
                    "flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-sm transition-colors",
                    active
                      ? "bg-gradient-to-r from-[#F0544F]/15 to-[#FFB703]/20 font-semibold text-[#C23B36] dark:from-[#F0544F]/25 dark:to-[#FFB703]/20 dark:text-amber-200"
                      : "text-ink hover:bg-orange-50/80 dark:hover:bg-white/5"
                  )}
                >
                  <span className="truncate">{opt.label}</span>
                  {active && (
                    <Check size={14} className="shrink-0 text-brand dark:text-gold" />
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
