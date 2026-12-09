import { useCallback, useEffect, useState } from "react";
import { createHabit, deleteHabit, fetchHabits, syncUserStats, toggleHabitCheckin } from "./api";

export function useHabits() {
  const [habits, setHabits] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const reload = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await fetchHabits();
      setHabits(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(err.message || "Gagal memuat habit dari backend Rust.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    reload();
  }, [reload]);

  const addHabit = async (payload) => {
    setError("");
    const created = await createHabit(payload);
    setHabits((prev) => [created, ...prev]);
    return created;
  };

  const removeHabit = async (id) => {
    setError("");
    await deleteHabit(id);
    setHabits((prev) => prev.filter((h) => h.id !== id));
  };

  const checkinHabit = async (id, note = null) => {
    setError("");
    const res = await toggleHabitCheckin(id, note);
    syncUserStats(res);
    setHabits((prev) =>
      prev.map((h) => (h.id === id ? { ...h, completed_today: res.checked_in } : h)),
    );
    return res;
  };

  return {
    habits,
    loading,
    error,
    reload,
    addHabit,
    removeHabit,
    checkinHabit,
  };
}
