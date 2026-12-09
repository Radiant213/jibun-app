"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Eye, EyeOff, Lock, Mail, ShieldCheck, User } from "lucide-react";

const OAUTH_ERRORS: Record<string, string> = {
  google_not_configured: "Google OAuth belum dikonfigurasi.",
  oauth_cancelled: "Login Google dibatalkan.",
  oauth_state: "Sesi OAuth tidak valid atau kadaluarsa. Coba lagi.",
  oauth_token: "Gagal menukar token Google.",
  oauth_user: "Gagal mengambil profil Google.",
  unauthorized_email: "Email Google ini tidak diizinkan mengakses dashboard.",
  verify_invalid: "Link verifikasi tidak valid.",
  verify_expired: "Link verifikasi sudah kadaluarsa. Silakan daftar ulang.",
};

export default function LoginPage() {
  const router = useRouter();
  const [tab, setTab] = useState<"login" | "register">("login");
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [remember, setRemember] = useState(true);
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");
  const [registeredModal, setRegisteredModal] = useState<{ email: string; needsVerification: boolean } | null>(null);
  const [loading, setLoading] = useState(false);
  const [mode, setMode] = useState<"protected" | "oauth" | "local">("protected");
  const [requireUsername, setRequireUsername] = useState(false);
  const [googleEnabled, setGoogleEnabled] = useState(false);
  const [nextPath, setNextPath] = useState("/");

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const errCode = params.get("error_code") || params.get("error");
    if (errCode) setError(OAUTH_ERRORS[errCode] || "Terjadi kesalahan saat autentikasi.");
    if (params.get("verified") === "1") {
      setInfo("Email berhasil diverifikasi! Silakan masuk dengan akunmu.");
      const verifiedEmail = params.get("email");
      if (verifiedEmail) setUsername(verifiedEmail);
    }
    const n = params.get("next");
    if (n && n.startsWith("/")) setNextPath(n);

    fetch("/api/login")
      .then((r) => r.json())
      .then((d: { mode?: "protected" | "oauth" | "local"; requireUsername?: boolean; googleEnabled?: boolean }) => {
        if (d.mode) setMode(d.mode);
        if (d.requireUsername) setRequireUsername(true);
        if (d.googleEnabled) setGoogleEnabled(true);
      })
      .catch(() => {});
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");
    setInfo("");

    const endpoint = tab === "register" ? "/api/register" : "/api/login";
    const payload =
      tab === "register"
        ? { name: username, email, password }
        : { username, password, remember };

    const res = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });

    const data = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      error?: string;
      username?: string;
      needsVerification?: boolean;
      email?: string;
    };

    if (!res.ok) {
      setError(data.error ?? "Gagal memproses. Coba lagi.");
      setLoading(false);
      return;
    }

    if (tab === "register") {
      setRegisteredModal({
        email: data.email || email.trim(),
        needsVerification: Boolean(data.needsVerification),
      });
      setLoading(false);
      return;
    }

    if (data.username) {
      try {
        localStorage.setItem("nadi:profile_name", JSON.stringify(data.username));
      } catch {
        /* ignore */
      }
    }
    router.replace(nextPath);
    router.refresh();
  }

  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-paper p-6">
      <div className="pointer-events-none absolute -left-24 -top-24 h-72 w-72 rounded-full bg-pink-400/20 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-24 -right-24 h-72 w-72 rounded-full bg-amber-300/25 blur-3xl" />
      <div className="relative w-full max-w-sm space-y-5">
        <div className="flex flex-col items-center justify-center gap-2 text-center">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/icon.svg" alt="Logo Nadi" className="h-12 w-12 rounded-2xl shadow-lg shadow-pink-500/25" />
          <span className="bg-gradient-to-r from-pink-600 to-amber-500 bg-clip-text font-display text-3xl font-bold tracking-tight text-transparent">
            Nadi
          </span>
        </div>

        <form onSubmit={submit} className="card space-y-4">
          <div>
            <h1 className="text-xl font-bold tracking-tight">
              {tab === "register" ? "Buat Akun Baru" : "Masuk ke Dashboard"}
            </h1>
            <p className="mt-1 text-sm text-muted">
              {tab === "register"
                ? "Buat akun untuk mulai menggunakan Nadi."
                : "Masukkan akun untuk mengakses dashboard-mu."}
            </p>
          </div>

          {googleEnabled && (
            <>
              <a
                href={`/api/auth/google?next=${encodeURIComponent(nextPath)}`}
                className="btn btn-ghost w-full border-line py-2.5 font-semibold"
              >
                <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
                  <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z" />
                  <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z" />
                  <path fill="#FBBC05" d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z" />
                  <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z" />
                </svg>
                {tab === "register" ? "Daftar dengan Google" : "Masuk dengan Google"}
              </a>
              <div className="relative flex items-center py-1">
                <div className="flex-grow border-t border-line" />
                <span className="mx-3 shrink text-[11px] uppercase tracking-wider text-muted">atau</span>
                <div className="flex-grow border-t border-line" />
              </div>
            </>
          )}

          <div>
            <label htmlFor="user" className="label">
              {tab === "register" ? "Nama" : "Username / Email"}
            </label>
            <div className="relative">
              <User size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
              <input
                id="user"
                className="input pl-9"
                placeholder={tab === "register" ? "Nama lengkap" : "Username atau email"}
                autoComplete="username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                required={tab === "register" || requireUsername}
              />
            </div>
          </div>

          {tab === "register" && (
            <div>
              <label htmlFor="email" className="label">Email</label>
              <div className="relative">
                <Mail size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
                <input
                  id="email"
                  type="email"
                  className="input pl-9"
                  placeholder="Email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </div>
            </div>
          )}

          {(tab === "register" || mode !== "local") && (
            <div>
              <label htmlFor="pw" className="label">
                Password {tab === "register" && <span className="text-[11px] text-muted">(min. 6 karakter)</span>}
              </label>
              <div className="relative">
                <Lock size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
                <input
                  id="pw"
                  type={showPw ? "text" : "password"}
                  className="input pl-9 pr-10"
                  placeholder="Password"
                  autoComplete={tab === "register" ? "new-password" : "current-password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required={tab === "register" || mode === "protected"}
                />
                <button
                  type="button"
                  onClick={() => setShowPw(!showPw)}
                  aria-label={showPw ? "Sembunyikan password" : "Lihat password"}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted hover:text-ink"
                >
                  {showPw ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>
          )}

          {tab === "login" && mode === "protected" && (
            <label className="flex cursor-pointer items-center gap-2 text-xs text-muted">
              <input
                type="checkbox"
                checked={remember}
                onChange={(e) => setRemember(e.target.checked)}
              />
              Ingat perangkat ini selama 30 hari
            </label>
          )}

          {error && (
            <p role="alert" className="rounded-xl bg-danger/10 px-3 py-2 text-xs font-medium text-danger">
              {error}
            </p>
          )}

          {info && (
            <p role="status" className="rounded-xl bg-leaf/15 px-3 py-2 text-xs font-medium text-leaf">
              {info}
            </p>
          )}

          <button
            className="btn btn-primary w-full"
            disabled={
              loading ||
              (tab === "register" && (!username.trim() || !email.trim() || password.length < 6)) ||
              (tab === "login" && mode === "protected" && !password)
            }
          >
            {loading
              ? "Memproses..."
              : tab === "register"
                ? "Daftar Sekarang"
                : mode === "local"
                  ? "Lanjut ke Dashboard"
                  : "Masuk"}
          </button>

          <p className="text-center text-xs text-muted">
            {tab === "login" ? (
              <>
                Belum punya akun?{" "}
                <button
                  type="button"
                  onClick={() => {
                    setTab("register");
                    setUsername("");
                    setPassword("");
                    setError("");
                    setInfo("");
                  }}
                  className="font-semibold text-pink-600 hover:underline dark:text-pink-400"
                >
                  Daftar dulu
                </button>
              </>
            ) : (
              <>
                Sudah punya akun?{" "}
                <button
                  type="button"
                  onClick={() => {
                    setTab("login");
                    setError("");
                    setInfo("");
                  }}
                  className="font-semibold text-pink-600 hover:underline dark:text-pink-400"
                >
                  Masuk di sini
                </button>
              </>
            )}
          </p>

          <div className="flex items-center justify-center gap-1.5 pt-1 text-[11px] text-muted">
            <ShieldCheck size={13} className="text-leaf" />
            <span>Sesi terenkripsi HMAC-SHA256 &amp; Google SMTP</span>
          </div>
        </form>
      </div>

      {registeredModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-sm">
          <div className="card w-full max-w-xs space-y-4 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-leaf/15 text-leaf">
              <CheckCircle2 size={28} />
            </div>
            <div>
              <h2 className="text-lg font-bold">Pendaftaran Berhasil!</h2>
              <p className="mt-1 text-sm text-muted">
                {registeredModal.needsVerification ? (
                  <>
                    Link verifikasi sudah dikirim ke <b className="text-ink">{registeredModal.email}</b>. Cek inbox email kamu sebelum masuk.
                  </>
                ) : (
                  <>
                    Akun <b className="text-ink">{registeredModal.email}</b> sudah siap. Silakan masuk.
                  </>
                )}
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setTab("login");
                setUsername(registeredModal.email);
                setPassword("");
                setError("");
                setInfo("");
                setRegisteredModal(null);
              }}
              className="btn btn-primary w-full"
            >
              Okay
            </button>
          </div>
        </div>
      )}
    </main>
  );
}
