import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  BookOpen, CalendarDays, Download, HeartPulse, LayoutDashboard, ListChecks,
  Moon, Search, Settings, Shield, StickyNote, Sun, Target, Users, Wallet,
} from "lucide-react";
import { useAuth } from "../lib/AuthContext";
import { exportAllJsonFromApi } from "../lib/backup";

export default function CommandPalette() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const showSnbt = Boolean(user?.preferences?.show_snbt);

  useEffect(() => {
    const onKey = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((v) => !v);
        setQ("");
      } else if (e.key === "Escape") {
        setOpen(false);
      }
    };
    const onCustom = () => {
      setOpen(true);
      setQ("");
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("jibun:open-palette", onCustom);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("jibun:open-palette", onCustom);
    };
  }, []);

  if (!open) return null;

  const go = (href) => {
    setOpen(false);
    navigate(href);
  };

  const toggleTheme = () => {
    const isDark = document.documentElement.classList.toggle("dark");
    localStorage.setItem("jibun:theme", JSON.stringify(isDark ? "dark" : "light"));
    window.dispatchEvent(new Event("jibun:theme-change"));
    setOpen(false);
  };

  const items = [
    { id: "dash", label: "Buka Dashboard", hint: "Ringkasan hari ini", icon: LayoutDashboard, run: () => go("/") },
    { id: "cal", label: "Buka Kalender & Jadwal", hint: "Habit, jadwal lokal & Google Calendar", icon: CalendarDays, run: () => go("/calendar") },
    { id: "tasks", label: "Buka Tugas", hint: "Catatan tugas & deadline", icon: ListChecks, run: () => go("/tasks") },
    { id: "focus", label: showSnbt ? "Buka Fokus & SNBT" : "Buka Fokus & Belajar", hint: "Timer Pomodoro & sesi fokus", icon: BookOpen, run: () => go("/focus") },
    { id: "fin", label: "Buka Keuangan", hint: "Pemasukan & pengeluaran", icon: Wallet, run: () => go("/finance") },
    { id: "goals", label: "Buka Target", hint: "Progres tujuan utama", icon: Target, run: () => go("/goals") },
    { id: "health", label: "Buka Health & Workout", hint: "Ringkasan kesehatan & riwayat latihan", icon: HeartPulse, run: () => go("/health") },
    { id: "notes", label: "Buka Catatan", hint: "Catatan cepat & ide", icon: StickyNote, run: () => go("/notes") },
    { id: "shield", label: "Buka Focus Shield", hint: "Tracker & timer 5 menit", icon: Shield, run: () => go("/focus-shield") },
    { id: "social", label: "Buka Sosial & Teman", hint: "Leaderboard mingguan & colek", icon: Users, run: () => go("/social") },
    { id: "set", label: "Buka Pengaturan & Backup", hint: "Profil, @username, Google & export", icon: Settings, run: () => go("/settings") },
    {
      id: "theme",
      label: "Ganti Tema (Terang / Gelap)",
      hint: "Aksi cepat",
      icon: document.documentElement.classList.contains("dark") ? Sun : Moon,
      run: toggleTheme,
    },
    {
      id: "exp",
      label: "Export Backup JSON",
      hint: "Unduh seluruh data Jibun dari server",
      icon: Download,
      run: async () => {
        setOpen(false);
        await exportAllJsonFromApi();
      },
    },
  ];

  const filtered = items.filter(
    (it) => it.label.toLowerCase().includes(q.toLowerCase()) || it.hint.toLowerCase().includes(q.toLowerCase()),
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/40 p-4 pt-20 backdrop-blur-sm"
      onClick={() => setOpen(false)}
    >
      <div
        className="w-full max-w-lg overflow-hidden rounded-2xl border border-line bg-surface shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2 border-b border-line px-4 py-3">
          <Search size={18} className="text-muted" />
          <input
            autoFocus
            className="w-full bg-transparent text-sm text-ink outline-none placeholder:text-muted"
            placeholder="Ketik halaman atau aksi... (Esc untuk tutup)"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
          <kbd className="rounded border border-line px-1.5 py-0.5 text-[10px] text-muted">ESC</kbd>
        </div>
        <ul className="max-h-80 overflow-y-auto p-2">
          {filtered.length === 0 ? (
            <li className="px-3 py-6 text-center text-sm text-muted">Tidak ada hasil yang cocok.</li>
          ) : (
            filtered.map((it) => {
              const Icon = it.icon;
              return (
                <li key={it.id}>
                  <button
                    type="button"
                    onClick={it.run}
                    className="flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-left text-sm hover:bg-paper"
                  >
                    <span className="flex items-center gap-3 font-medium">
                      <Icon size={17} className="text-muted" />
                      {it.label}
                    </span>
                    <span className="text-xs text-muted">{it.hint}</span>
                  </button>
                </li>
              );
            })
          )}
        </ul>
      </div>
    </div>
  );
}
