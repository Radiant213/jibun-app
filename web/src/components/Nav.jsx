import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import {
  BookOpen, CalendarDays, Clock, Dumbbell, Flame, HeartPulse, LayoutDashboard, ListChecks,
  LogOut, Moon, Search, Settings, Shield, StickyNote, Sun, Target, Users, Wallet, Zap,
} from "lucide-react";
import { clearAuthSession, getStoredUser } from "../lib/api";
import { cn } from "../lib/utils";

const items = [
  { href: "/", label: "Dashboard", icon: LayoutDashboard },
  { href: "/health", label: "Health", icon: HeartPulse },
  { href: "/focus-shield", label: "Focus Shield", icon: Shield },
  { href: "/calendar", label: "Kalender", icon: CalendarDays },
  { href: "/tasks", label: "Tugas", icon: ListChecks },
  { href: "/snbt", label: "Fokus & SNBT", icon: BookOpen },
  { href: "/finance", label: "Keuangan", icon: Wallet },
  { href: "/schedule", label: "Jadwal", icon: Clock },
  { href: "/goals", label: "Target", icon: Target },
  { href: "/workout", label: "Workout", icon: Dumbbell },
  { href: "/notes", label: "Catatan", icon: StickyNote },
  { href: "/social", label: "Sosial", icon: Users },
  { href: "/settings", label: "Pengaturan", icon: Settings },
];

export default function Nav() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const [dark, setDark] = useState(false);
  const [profile, setProfile] = useState("Pengguna");
  const [email, setEmail] = useState("");
  const [avatar, setAvatar] = useState("");
  const [stats, setStats] = useState({ xp: 0, streak: 0 });

  useEffect(() => {
    const sync = () => {
      try {
        const t = JSON.parse(localStorage.getItem("jibun:theme") || '"light"');
        const isDark = t === "dark";
        document.documentElement.classList.toggle("dark", isDark);
        setDark(isDark);

        const user = getStoredUser();
        const p = JSON.parse(localStorage.getItem("jibun:profile_name") || '""');
        if (typeof p === "string" && p.trim()) {
          setProfile(p.trim());
        } else if (user?.name) {
          setProfile(user.name);
        } else {
          setProfile("Pengguna");
        }
        setEmail(user?.email || "");
        setAvatar(user?.avatar_url || "");
        setStats({
          xp: user?.total_xp ?? 0,
          streak: user?.current_streak ?? 0,
        });
      } catch {
        /* ignore */
      }
    };
    sync();
    window.addEventListener("jibun:theme-change", sync);
    window.addEventListener("jibun:profile-change", sync);
    return () => {
      window.removeEventListener("jibun:theme-change", sync);
      window.removeEventListener("jibun:profile-change", sync);
    };
  }, []);

  const toggleTheme = () => {
    const next = !dark;
    setDark(next);
    document.documentElement.classList.toggle("dark", next);
    localStorage.setItem("jibun:theme", JSON.stringify(next ? "dark" : "light"));
    window.dispatchEvent(new Event("jibun:theme-change"));
  };

  const handleLogout = () => {
    clearAuthSession();
    navigate("/login", { replace: true });
  };

  const active = (href) => (href === "/" ? pathname === "/" : pathname.startsWith(href));

  return (
    <>
      <aside className="fixed inset-y-3 left-3 hidden w-60 flex-col rounded-3xl border border-white/80 bg-surface/85 p-4 shadow-[0_18px_40px_-15px_rgba(236,72,153,0.18)] backdrop-blur-xl dark:border-white/10 dark:shadow-[0_18px_40px_-15px_rgba(0,0,0,0.6)] md:flex">
        <div className="mb-5 flex items-center justify-between px-2 pt-2">
          <Link to="/" className="flex items-center gap-2.5">
            <img src="/icon.svg" alt="Jibun" className="h-9 w-9 rounded-xl shadow-sm shadow-pink-500/25" />
            <div>
              <span className="block font-display text-2xl font-bold leading-none tracking-tight">Jibun</span>
              <span className="text-[10px] font-medium text-muted">Personal Hub</span>
            </div>
          </Link>
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={dark ? "Aktifkan mode terang" : "Aktifkan mode gelap"}
            className="rounded-xl border border-line bg-paper/70 p-2 text-muted transition-colors hover:border-pink-300 hover:text-ink"
          >
            {dark ? <Sun size={15} className="text-amber-400" /> : <Moon size={15} />}
          </button>
        </div>

        <button
          type="button"
          onClick={() => window.dispatchEvent(new Event("jibun:open-palette"))}
          className="mb-4 flex items-center justify-between rounded-xl border border-line bg-paper/70 px-3 py-2 text-xs text-muted transition-colors hover:border-pink-300 hover:text-ink"
        >
          <span className="flex items-center gap-2"><Search size={13} /> Cari cepat...</span>
          <kbd className="rounded-md border border-line bg-surface px-1.5 py-0.5 text-[10px] font-semibold">Ctrl K</kbd>
        </button>

        <nav className="thin-scrollbar flex flex-1 flex-col gap-0.5 overflow-y-auto pr-1">
          {items.map(({ href, label, icon: Icon }) => (
            <Link
              key={href}
              to={href}
              className={cn(
                "flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition-all",
                active(href)
                  ? "bg-gradient-to-r from-pink-500 to-amber-400 text-white shadow-md shadow-pink-500/20"
                  : "text-muted hover:bg-pink-50/70 hover:text-ink dark:hover:bg-pink-950/30",
              )}
            >
              <Icon size={17} />
              {label}
            </Link>
          ))}
        </nav>

        <div className="mt-3 border-t border-line pt-3">
          <div className="mb-2 flex items-center justify-between gap-2 rounded-xl bg-paper/80 px-3 py-1.5 text-xs">
            <span className="inline-flex items-center gap-1 font-semibold text-amber-600 dark:text-amber-300">
              <Flame size={13} /> {stats.streak}h
            </span>
            <span className="inline-flex items-center gap-1 font-semibold text-pink-600 dark:text-pink-300">
              <Zap size={13} /> {stats.xp} XP
            </span>
          </div>
          <div className="mb-1 flex items-center gap-2.5 px-3 py-1.5">
            {avatar ? (
              <img src={avatar} alt={profile} className="h-7 w-7 shrink-0 rounded-full object-cover ring-2 ring-pink-300" />
            ) : (
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-pink-500 to-amber-400 text-xs font-bold text-white">
                {profile.slice(0, 1).toUpperCase()}
              </span>
            )}
            <div className="min-w-0">
              <p className="truncate text-xs font-semibold text-ink">{profile}</p>
              <p className="truncate text-[10px] text-muted">{email || "Mode Aktif"}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium text-muted transition-colors hover:bg-pink-50/70 hover:text-danger dark:hover:bg-pink-950/30"
          >
            <LogOut size={17} />
            Keluar
          </button>
        </div>
      </aside>

      <nav className="fixed inset-x-0 bottom-0 z-20 flex overflow-x-auto border-t border-line bg-surface/95 px-2 py-1.5 backdrop-blur-md md:hidden">
        {items.map(({ href, label, icon: Icon }) => (
          <Link
            key={href}
            to={href}
            aria-label={label}
            className={cn(
              "flex shrink-0 flex-col items-center gap-0.5 rounded-xl px-2.5 py-1 text-[10px] font-medium",
              active(href) ? "bg-pink-50 text-pink-600 dark:bg-pink-500/15 dark:text-pink-300" : "text-muted",
            )}
          >
            <Icon size={19} strokeWidth={active(href) ? 2.5 : 2} />
            {label}
          </Link>
        ))}
      </nav>
    </>
  );
}
