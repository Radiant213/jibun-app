"use client";

import { useEffect, useRef, useState } from "react";
import { Download, FileSpreadsheet, Moon, RotateCcw, Sun, Upload, User } from "lucide-react";
import { PageHeader } from "@/components/ui";
import { useStore } from "@/lib/useStore";
import { BACKUP_KEYS, exportAllJson, exportTasksCsv, exportTransactionsCsv, importAllJson } from "@/lib/backup";
import { getCookieUser } from "@/lib/utils";

export default function SettingsPage() {
  const [profileName, setProfileName, r1] = useStore<string>("profile_name", "");
  const [theme, setTheme, r2] = useStore<"light" | "dark">("theme", "light");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const onTheme = () => {
      try {
        const t = JSON.parse(localStorage.getItem("nadi:theme") || '"light"');
        if (t === "light" || t === "dark") setTheme(t);
      } catch {
        /* ignore */
      }
    };
    window.addEventListener("nadi:theme-change", onTheme);
    return () => window.removeEventListener("nadi:theme-change", onTheme);
  }, [setTheme]);

  useEffect(() => {
    if (!r1) return;
    if (!profileName.trim() || profileName === "Pengguna") {
      const u = getCookieUser();
      if (u?.name) {
        setProfileName(u.name);
        try {
          localStorage.setItem("nadi:profile_name", JSON.stringify(u.name));
        } catch {
          /* ignore */
        }
      }
    }
  }, [r1, profileName, setProfileName]);

  if (!r1 || !r2) return <div className="h-64" />;

  const toggleTheme = (next: "light" | "dark") => {
    localStorage.setItem("nadi:theme", JSON.stringify(next));
    document.documentElement.classList.toggle("dark", next === "dark");
    setTheme(next);
    window.dispatchEvent(new Event("nadi:theme-change"));
  };

  const updateProfileName = (nextName: string) => {
    setProfileName(nextName);
    try {
      localStorage.setItem("nadi:profile_name", JSON.stringify(nextName));
    } catch {
      /* ignore */
    }
    window.dispatchEvent(new Event("nadi:profile-change"));
  };

  const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const res = importAllJson(text);
    if (res.ok) {
      setMsg({ ok: true, text: `Berhasil memulihkan ${res.count} kategori data. Memuat ulang...` });
      setTimeout(() => location.reload(), 900);
    } else {
      setMsg({ ok: false, text: res.error || "Gagal import file." });
    }
    e.target.value = "";
  };

  const resetAll = () => {
    if (!confirm("Yakin hapus semua data lokal Nadi? Pastikan kamu sudah Export Backup terlebih dahulu.")) return;
    for (const k of BACKUP_KEYS) localStorage.removeItem(`nadi:${k}`);
    location.reload();
  };

  const cookieUser = getCookieUser();

  return (
    <>
      <PageHeader
        title="Pengaturan & Backup"
        subtitle="Atur profil akun, tema tampilan, dan export/import seluruh data."
      />

      {msg && (
        <div className={`mb-4 rounded-2xl px-4 py-3 text-sm font-medium ${msg.ok ? "bg-leaf/15 text-leaf" : "bg-danger/15 text-danger"}`}>
          {msg.text}
        </div>
      )}

      <div className="grid gap-4 md:grid-cols-2">
        <section className="card space-y-4">
          <h2 className="flex items-center gap-2 text-lg font-semibold">
            <User size={18} /> Profil &amp; Tampilan
          </h2>

          {cookieUser?.email && (
            <div className="flex items-center gap-3 rounded-2xl bg-paper/70 px-3.5 py-2.5">
              {cookieUser.picture ? (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img src={cookieUser.picture} alt="" className="h-9 w-9 rounded-full object-cover ring-2 ring-pink-300" />
              ) : (
                <span className="flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-br from-pink-500 to-amber-400 text-sm font-bold text-white">
                  {(profileName || cookieUser.name || "U").slice(0, 1).toUpperCase()}
                </span>
              )}
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold">{profileName || cookieUser.name}</p>
                <p className="truncate text-xs text-muted">{cookieUser.email}</p>
              </div>
            </div>
          )}

          <div>
            <label htmlFor="p-name" className="label">Nama tampilan</label>
            <input
              id="p-name"
              className="input"
              value={profileName}
              onChange={(e) => updateProfileName(e.target.value)}
              placeholder="Nama kamu"
            />
          </div>
          <div>
            <span className="label">Tema aplikasi</span>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => toggleTheme("light")}
                className={`btn ${theme === "light" ? "btn-primary" : "btn-ghost"}`}
              >
                <Sun size={16} /> Terang
              </button>
              <button
                type="button"
                onClick={() => toggleTheme("dark")}
                className={`btn ${theme === "dark" ? "btn-primary" : "btn-ghost"}`}
              >
                <Moon size={16} /> Gelap
              </button>
            </div>
          </div>
          <p className="text-xs text-muted">
            Tips: Tekan <kbd className="rounded border border-line px-1.5 py-0.5 font-mono text-[10px]">Ctrl + K</kbd> kapan saja untuk membuka navigasi cepat.
          </p>
        </section>

        <section className="card space-y-3">
          <h2 className="flex items-center gap-2 text-lg font-semibold">
            <Download size={18} /> Backup &amp; Export Data
          </h2>
          <p className="text-sm text-muted">
            Simpan backup JSON secara berkala agar aman saat pindah perangkat.
          </p>
          <div className="grid gap-2 sm:grid-cols-2">
            <button type="button" onClick={exportAllJson} className="btn btn-primary">
              <Download size={16} /> Export Backup JSON
            </button>
            <button type="button" onClick={() => fileRef.current?.click()} className="btn btn-ghost">
              <Upload size={16} /> Import Backup JSON
            </button>
            <input ref={fileRef} type="file" accept="application/json" className="hidden" onChange={handleImport} />
          </div>

          <div className="grid gap-2 border-t border-line pt-3 sm:grid-cols-2">
            <button type="button" onClick={exportTransactionsCsv} className="btn btn-ghost text-xs">
              <FileSpreadsheet size={15} /> Export Keuangan (.csv)
            </button>
            <button type="button" onClick={exportTasksCsv} className="btn btn-ghost text-xs">
              <FileSpreadsheet size={15} /> Export Tugas (.csv)
            </button>
          </div>

          <div className="border-t border-line pt-3">
            <button type="button" onClick={resetAll} className="btn btn-danger text-xs">
              <RotateCcw size={14} /> Reset Semua Data
            </button>
          </div>
        </section>
      </div>
    </>
  );
}
