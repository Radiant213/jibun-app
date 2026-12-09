"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BookOpen, CalendarDays, Clock, Dumbbell, LayoutDashboard, ListChecks, LogOut,
  Moon, Search, Settings, StickyNote, Sun, Target, Users, Wallet,
} from "lucide-react";
import { cn, getCookieUser } from "@/lib/utils";

const items = [
  { href: "/", label: "Dashboard", icon: LayoutDashboard },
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
  const pathname = usePathname();
  const [dark, setDark] = useState(false);
  const [profile, setProfile] = useState("Pengguna");
  const [avatar, setAvatar] = useState("");

  useEffect(() => {
    const sync = () => {
      try {
        const t = JSON.parse(localStorage.getItem("nadi:theme") || '"light"');
        const isDark = t === "dark";
        document.documentElement.classList.toggle("dark", isDark);
        setDark(isDark);

        const u = getCookieUser();
        if (u?.picture) setAvatar(u.picture);

        const p = JSON.parse(localStorage.getItem("nadi:profile_name") || '""');
        if (typeof p === "string" && p.trim() && p.trim() !== "Pengguna") {
          setProfile(p.trim());
        } else if (u?.name) {
          setProfile(u.name);
          localStorage.setItem("nadi:profile_name", JSON.stringify(u.name));
        }
      } catch {
        /* ignore */
      }
    };
    sync();
    window.addEventListener("nadi:theme-change", sync);
    window.addEventListener("nadi:profile-change", sync);
    return () => {
      window.removeEventListener("nadi:theme-change", sync);
      window.removeEventListener("nadi:profile-change", sync);
    };
  }, []);

  const toggleTheme = () => {
    const next = !dark;
    setDark(next);
    document.documentElement.classList.toggle("dark", next);
    localStorage.setItem("nadi:theme", JSON.stringify(next ? "dark" : "light"));
    window.dispatchEvent(new Event("nadi:theme-change"));
  };

  const active = (href: string) => (href === "/" ? pathname === "/" : pathname.startsWith(href));

  return (
    <>
      <aside className="fixed inset-y-3 left-3 hidden w-60 flex-col rounded-3xl border border-white/80 bg-surface/85 p-4 shadow-[0_18px_40px_-15px_rgba(236,72,153,0.18)] backdrop-blur-xl dark:border-white/10 dark:shadow-[0_18px_40px_-15px_rgba(0,0,0,0.6)] md:flex">
        <div className="mb-5 flex items-center justify-between px-2 pt-2">
          <Link href="/" className="flex items-center gap-2.5">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/icon.svg" alt="" className="h-9 w-9 rounded-xl shadow-sm shadow-pink-500/25" />
            <div>
              <span className="block font-display text-2xl font-bold leading-none tracking-tight">Nadi</span>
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
          onClick={() => window.dispatchEvent(new Event("nadi:open-palette"))}
          className="mb-4 flex items-center justify-between rounded-xl border border-line bg-paper/70 px-3 py-2 text-xs text-muted transition-colors hover:border-pink-300 hover:text-ink"
        >
          <span className="flex items-center gap-2"><Search size={13} /> Cari cepat...</span>
          <kbd className="rounded-md border border-line bg-surface px-1.5 py-0.5 text-[10px] font-semibold">Ctrl K</kbd>
        </button>

        <nav className="thin-scrollbar flex flex-1 flex-col gap-0.5 overflow-y-auto pr-1">
          {items.map(({ href, label, icon: Icon }) => (
            <Link
              key={href}
              href={href}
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
          <div className="mb-1 flex items-center gap-2.5 px-3 py-1.5">
            {avatar ? (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img src={avatar} alt="" className="h-7 w-7 shrink-0 rounded-full object-cover ring-2 ring-pink-300" />
            ) : (
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-pink-500 to-amber-400 text-xs font-bold text-white">
                {profile.slice(0, 1).toUpperCase()}
              </span>
            )}
            <div className="min-w-0">
              <p className="truncate text-xs font-semibold text-ink">{profile}</p>
              <p className="text-[10px] text-muted">Mode Aktif</p>
            </div>
          </div>
          <form action="/api/logout" method="post">
            <button className="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium text-muted transition-colors hover:bg-pink-50/70 hover:text-danger dark:hover:bg-pink-950/30">
              <LogOut size={17} />
              Keluar
            </button>
          </form>
        </div>
      </aside>

      <nav className="fixed inset-x-0 bottom-0 z-20 flex overflow-x-auto border-t border-line bg-surface/95 px-2 py-1.5 backdrop-blur-md md:hidden">
        {items.map(({ href, label, icon: Icon }) => (
          <Link
            key={href}
            href={href}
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
