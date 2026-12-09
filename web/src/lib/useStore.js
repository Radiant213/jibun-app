import { useEffect, useState } from "react";

// TODO: connect to Rust API — hook sementara untuk fitur yang belum punya endpoint di backend Rust.
export function useStore(key, initial) {
  const [value, setValue] = useState(initial);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(`jibun:${key}`);
      if (raw) setValue(JSON.parse(raw));
    } catch {
      /* abaikan data rusak */
    }
    setReady(true);
  }, [key]);

  useEffect(() => {
    if (!ready) return;
    try {
      localStorage.setItem(`jibun:${key}`, JSON.stringify(value));
    } catch {
      /* storage penuh / diblokir */
    }
  }, [key, value, ready]);

  return [value, setValue, ready];
}
