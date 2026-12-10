import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import {
  BookOpen, CalendarDays, Flame, HeartPulse, LayoutDashboard, ListChecks,
  LogOut, Moon, Search, Settings, Shield, StickyNote, Sun, Target, Users, Wallet, Zap,
} from "lucide-react";
import { useAuth } from "../lib/AuthContext";
import { cn } from "../lib/utils";
import JibunLogo from "./JibunLogo";
import UserAvatar from "./UserAvatar";

export default function Nav() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { user, logout } = useAuth();
  const [dark, setDark] = useState(false);

  const showSnbt = Boolean(user?.preferences?.show_snbt);

  const items = [
    { href: "/", label: "Dashboard", icon: LayoutDashboard },
    { href: "/calendar", label: "Kalender & Jadwal", icon: CalendarDays },
    { href: "/tasks", label: "Tugas", icon: ListChecks },
    { href: "/focus", label: showSnbt ? "Fokus & SNBT" : "Fokus & Belajar", icon: BookOpen },
    { href: "/finance", label: "Keuangan", icon: Wallet },
    { href: "/goals", label: "Target", icon: Target },
    { href: "/health", label: "Health & Workout", icon: HeartPulse },
    { href: "/notes", label: "Catatan", icon: StickyNote },
    { href: "/focus-shield", label: "Focus Shield", icon: Shield },
    { href: "/social", label: "Sosial", icon: Users },
    { href: "/settings", label: "Pengaturan", icon: Settings },
  ];

  useEffect(() => {
    const sync = () => {
      try {
        const t = JSON.parse(localStorage.getItem("jibun:theme") || '"light"');
        const isDark = t === "dark";
        document.documentElement.classList.toggle("dark", isDark);
        setDark(isDark);
      } catch {
        /* ignore */
      }
    };
    sync();
    window.addEventListener("jibun:theme-change", sync);
    return () => window.removeEventListener("jibun:theme-change", sync);
  }, []);

  const toggleTheme = () => {
    const next = !dark;
    setDark(next);
    document.documentElement.classList.toggle("dark", next);
    localStorage.setItem("jibun:theme", JSON.stringify(next ? "dark" : "light"));
    window.dispatchEvent(new Event("jibun:theme-change"));
  };

  const handleLogout = () => {
    logout();
    navigate("/login", { replace: true });
  };

  const active = (href) => (href === "/" ? pathname === "/" : pathname.startsWith(href));
  const profile = user?.name || "Pengguna";

  return (
    <>
      <aside className="fixed inset-y-3 left-3 hidden w-60 flex-col rounded-3xl border border-line/70 bg-surface/90 p-4 shadow-[0_18px_40px_-15px_rgba(240,84,79,0.14)] backdrop-blur-xl dark:border-white/10 dark:shadow-[0_18px_40px_-15px_rgba(0,0,0,0.6)] md:flex">
        <div className="mb-5 flex items-center justify-between px-2 pt-2">
          <Link to="/" className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-line/70 bg-paper shadow-sm">
              <JibunLogo className="h-7 w-7" />
            </div>
            <div>
              <span className="block font-display text-2xl font-bold leading-none tracking-tight">Jibun</span>
              <span className="text-[10px] font-medium text-muted">Personal Hub</span>
            </div>
          </Link>
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={dark ? "Aktifkan mode terang" : "Aktifkan mode gelap"}
            className="rounded-xl border border-line bg-paper/70 p-2 text-muted transition-colors hover:border-coral hover:text-ink"
          >
            {dark ? <Sun size={15} className="text-gold" /> : <Moon size={15} />}
          </button>
        </div>

        <button
          type="button"
          onClick={() => window.dispatchEvent(new Event("jibun:open-palette"))}
          className="mb-4 flex items-center justify-between rounded-xl border border-line bg-paper/70 px-3 py-2 text-xs text-muted transition-colors hover:border-coral hover:text-ink"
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
                  ? "bg-gradient-to-r from-brand via-coral to-gold text-white shadow-md shadow-brand/20"
                  : "text-muted hover:bg-orange-50/70 hover:text-ink dark:hover:bg-orange-950/25",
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
              <Flame size={13} /> {user?.current_streak ?? 0}h
            </span>
            <span className="inline-flex items-center gap-1 font-semibold text-brand dark:text-coral">
              <Zap size={13} /> {user?.total_xp ?? 0} XP
            </span>
          </div>
          <Link
            to="/settings"
            className="mb-1 flex items-center gap-2.5 rounded-xl px-3 py-1.5 transition-colors hover:bg-orange-50/70 dark:hover:bg-orange-950/25"
          >
            <UserAvatar name={profile} avatarUrl={user?.avatar_url} size="sm" className="ring-2 ring-coral/60" />
            <div className="min-w-0">
              <p className="truncate text-xs font-semibold text-ink">{profile}</p>
              <p className="truncate text-[10px] text-muted">
                {user?.username ? `@${user.username}` : user?.email || "Mode Aktif"}
              </p>
            </div>
          </Link>
          <button
            type="button"
            onClick={handleLogout}
            className="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium text-muted transition-colors hover:bg-orange-50/70 hover:text-danger dark:hover:bg-orange-950/25"
          >
            <LogOut size={17} />
            Keluar
          </button>
        </div>
      </aside>

      <header className="sticky top-0 z-20 flex items-center justify-between border-b border-line/70 bg-surface/90 px-4 py-2.5 backdrop-blur-md md:hidden">
        <Link to="/" className="flex items-center gap-2">
          <JibunLogo className="h-7 w-7" />
          <span className="font-display text-lg font-bold tracking-tight">Jibun</span>
        </Link>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={dark ? "Aktifkan mode terang" : "Aktifkan mode gelap"}
            className="rounded-xl border border-line bg-paper/70 p-2 text-muted"
          >
            {dark ? <Sun size={15} className="text-gold" /> : <Moon size={15} />}
          </button>
          <Link to="/settings" className="flex items-center gap-1.5 rounded-full border border-line bg-paper/80 py-0.5 pl-0.5 pr-2.5 text-xs font-medium">
            <UserAvatar name={profile} avatarUrl={user?.avatar_url} size="xs" />
            <span className="max-w-[90px] truncate">{profile}</span>
          </Link>
        </div>
      </header>

      <nav className="fixed inset-x-0 bottom-0 z-20 flex overflow-x-auto border-t border-line bg-surface/95 px-2 py-1.5 backdrop-blur-md md:hidden">
        {items.map(({ href, label, icon: Icon }) => (
          <Link
            key={href}
            to={href}
            aria-label={label}
            className={cn(
              "flex shrink-0 flex-col items-center gap-0.5 rounded-xl px-2.5 py-1 text-[10px] font-medium",
              active(href) ? "bg-orange-50 text-brand dark:bg-brand/15 dark:text-coral" : "text-muted",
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
