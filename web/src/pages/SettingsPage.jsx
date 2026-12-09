import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useGoogleLogin } from "@react-oauth/google";
import {
  CalendarDays, Download, FileSpreadsheet, LogOut, Moon, Save, Sun, Upload, User,
} from "lucide-react";
import { PageHeader } from "../components/ui";
import { connectGoogleCalendar, updateProfile } from "../lib/api";
import { useAuth } from "../lib/AuthContext";
import {
  exportAllJsonFromApi, exportTasksCsvFromApi, exportTransactionsCsvFromApi, importAllJsonToApi,
} from "../lib/backup";

export default function SettingsPage() {
  const navigate = useNavigate();
  const { user, setUser, refreshUser, logout } = useAuth();
  const fileRef = useRef(null);

  const [name, setName] = useState(user?.name || "");
  const [username, setUsername] = useState(user?.username || "");
  const [showSnbt, setShowSnbt] = useState(Boolean(user?.preferences?.show_snbt));
  const [theme, setTheme] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem("jibun:theme") || '"light"');
    } catch {
      return "light";
    }
  });
  const [saving, setSaving] = useState(false);
  const [busyExport, setBusyExport] = useState(false);
  const [msg, setMsg] = useState(null);

  useEffect(() => {
    if (!user) return;
    setName(user.name || "");
    setUsername(user.username || "");
    setShowSnbt(Boolean(user.preferences?.show_snbt));
  }, [user]);

  useEffect(() => {
    const onTheme = () => {
      try {
        const t = JSON.parse(localStorage.getItem("jibun:theme") || '"light"');
        if (t === "light" || t === "dark") setTheme(t);
      } catch {
        /* ignore */
      }
    };
    window.addEventListener("jibun:theme-change", onTheme);
    return () => window.removeEventListener("jibun:theme-change", onTheme);
  }, []);

  const toggleTheme = (next) => {
    localStorage.setItem("jibun:theme", JSON.stringify(next));
    document.documentElement.classList.toggle("dark", next === "dark");
    setTheme(next);
    window.dispatchEvent(new Event("jibun:theme-change"));
  };

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setSaving(true);
    setMsg(null);
    try {
      const updated = await updateProfile({
        name: name.trim(),
        username: username.trim(),
        preferences: { show_snbt: showSnbt },
      });
      setUser(updated);
      setMsg({ ok: true, text: "Profil & preferensi berhasil disimpan." });
    } catch (err) {
      setMsg({ ok: false, text: err.message || "Gagal menyimpan profil." });
    } finally {
      setSaving(false);
    }
  };

  const handleToggleSnbt = async (checked) => {
    setShowSnbt(checked);
    setMsg(null);
    try {
      const updated = await updateProfile({ preferences: { show_snbt: checked } });
      setUser(updated);
      setMsg({
        ok: true,
        text: checked ? "Mode Belajar SNBT diaktifkan." : "Mode Belajar SNBT dimatikan.",
      });
    } catch (err) {
      setShowSnbt(!checked);
      setMsg({ ok: false, text: err.message || "Gagal mengubah preferensi." });
    }
  };

  const googleReconnect = useGoogleLogin({
    flow: "auth-code",
    scope: "openid email profile https://www.googleapis.com/auth/calendar.readonly",
    onSuccess: async (codeResponse) => {
      setMsg(null);
      try {
        const updated = await connectGoogleCalendar(codeResponse.code);
        setUser(updated);
        await refreshUser();
        setMsg({ ok: true, text: "Google Calendar berhasil dihubungkan!" });
      } catch (err) {
        setMsg({ ok: false, text: err.message || "Gagal menghubungkan Google Calendar." });
      }
    },
    onError: () => setMsg({ ok: false, text: "Otorisasi Google dibatalkan." }),
  });

  const handleExportJson = async () => {
    setBusyExport(true);
    setMsg(null);
    try {
      await exportAllJsonFromApi();
      setMsg({ ok: true, text: "Backup JSON berhasil diunduh dari server." });
    } catch (err) {
      setMsg({ ok: false, text: err.message || "Gagal export JSON." });
    } finally {
      setBusyExport(false);
    }
  };

  const handleImport = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusyExport(true);
    setMsg(null);
    try {
      const text = await file.text();
      const res = await importAllJsonToApi(text);
      if (res.ok) {
        setMsg({ ok: true, text: `Berhasil mengimpor ${res.count} data ke database Jibun.` });
      } else {
        setMsg({ ok: false, text: res.error || "Gagal import file." });
      }
    } catch (err) {
      setMsg({ ok: false, text: err.message || "Gagal memproses file import." });
    } finally {
      setBusyExport(false);
      e.target.value = "";
    }
  };

  return (
    <>
      <PageHeader
        title="Pengaturan & Backup"
        subtitle="Kelola profil, @username unik, preferensi mode belajar, Google Calendar, dan backup data."
      />

      {msg && (
        <div className={`mb-4 rounded-2xl px-4 py-3 text-sm font-medium ${msg.ok ? "bg-leaf/15 text-leaf" : "bg-danger/15 text-danger"}`}>
          {msg.text}
        </div>
      )}

      <div className="grid gap-4 md:grid-cols-2">
        {/* Profil & Preferensi */}
        <form onSubmit={handleSaveProfile} className="card space-y-4">
          <h2 className="flex items-center gap-2 text-lg font-semibold">
            <User size={18} /> Profil &amp; Preferensi
          </h2>

          <div>
            <label htmlFor="p-name" className="label">Display Name</label>
            <input
              id="p-name"
              className="input"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Nama kamu"
              required
            />
          </div>

          <div>
            <label htmlFor="p-uname" className="label">@username Unik (huruf kecil, angka, _)</label>
            <input
              id="p-uname"
              className="input"
              value={username}
              onChange={(e) => setUsername(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ""))}
              placeholder="mis. radit_code"
              minLength={3}
              maxLength={24}
              required
            />
          </div>

          <button type="submit" className="btn btn-primary w-full" disabled={saving || !name.trim() || username.length < 3}>
            <Save size={15} /> {saving ? "Menyimpan..." : "Simpan Profil"}
          </button>

          <div className="border-t border-line pt-3">
            <label className="flex cursor-pointer items-center justify-between gap-3 text-sm">
              <span>
                <span className="block font-medium">Aktifkan Mode Belajar SNBT</span>
                <span className="text-xs text-muted">Tampilkan subtes &amp; label khusus SNBT di menu Fokus</span>
              </span>
              <input
                type="checkbox"
                checked={showSnbt}
                onChange={(e) => handleToggleSnbt(e.target.checked)}
              />
            </label>
          </div>

          <div className="border-t border-line pt-3">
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

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3">
            {user?.email && (
              <span className="text-xs text-muted">Akun: <b className="text-ink">{user.email}</b></span>
            )}
            <button
              type="button"
              onClick={() => {
                logout();
                navigate("/login", { replace: true });
              }}
              className="btn btn-danger text-xs"
            >
              <LogOut size={14} /> Keluar dari Akun
            </button>
          </div>
        </form>

        {/* Google Calendar & Backup */}
        <div className="space-y-4">
          <section className="card space-y-3">
            <h2 className="flex items-center gap-2 text-lg font-semibold">
              <CalendarDays size={18} className="text-sky" /> Integrasi Google Calendar
            </h2>
            <p className="text-sm text-muted">
              {user?.google_connected
                ? `Terhubung dengan akun Google: ${user.google_email || user.email}`
                : "Belum ada akun Google Calendar yang terhubung."}
            </p>
            <button type="button" onClick={() => googleReconnect()} className="btn btn-ghost w-full">
              {user?.google_connected ? "Hubungkan Ulang Google Calendar" : "Hubungkan Google Calendar"}
            </button>
          </section>

          <section className="card space-y-3">
            <h2 className="flex items-center gap-2 text-lg font-semibold">
              <Download size={18} /> Backup &amp; Export Data (Server)
            </h2>
            <p className="text-sm text-muted">
              Export atau pulihkan seluruh data Jibun langsung dari database server PostgreSQL.
            </p>
            <div className="grid gap-2 sm:grid-cols-2">
              <button type="button" onClick={handleExportJson} disabled={busyExport} className="btn btn-primary">
                <Download size={16} /> Export Backup JSON
              </button>
              <button type="button" onClick={() => fileRef.current?.click()} disabled={busyExport} className="btn btn-ghost">
                <Upload size={16} /> Import Backup JSON
              </button>
              <input ref={fileRef} type="file" accept="application/json" className="hidden" onChange={handleImport} />
            </div>

            <div className="grid gap-2 border-t border-line pt-3 sm:grid-cols-2">
              <button type="button" onClick={exportTransactionsCsvFromApi} className="btn btn-ghost text-xs">
                <FileSpreadsheet size={15} /> Export Keuangan (.csv)
              </button>
              <button type="button" onClick={exportTasksCsvFromApi} className="btn btn-ghost text-xs">
                <FileSpreadsheet size={15} /> Export Tugas (.csv)
              </button>
            </div>
          </section>
        </div>
      </div>
    </>
  );
}
