"use client";

import { useEffect, useState } from "react";

/**
 * State yang otomatis tersimpan di localStorage.
 * `ready` bernilai true setelah data dibaca dari browser — pakai untuk
 * menunda render yang bergantung tanggal/data supaya tidak hydration mismatch.
 */
export function useStore<T>(key: string, initial: T) {
  const [value, setValue] = useState<T>(initial);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(`nadi:${key}`);
      if (raw) setValue(JSON.parse(raw) as T);
    } catch {
      /* abaikan data rusak */
    }
    setReady(true);
  }, [key]);

  useEffect(() => {
    if (!ready) return;
    try {
      localStorage.setItem(`nadi:${key}`, JSON.stringify(value));
    } catch {
      /* storage penuh / diblokir */
    }
  }, [key, value, ready]);

  return [value, setValue, ready] as const;
}
