import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Eye, EyeOff, Lock, Mail, ShieldCheck, User } from "lucide-react";
import AuthLayout from "../components/AuthLayout";
import GoogleButton from "../components/GoogleButton";
import { registerUser } from "../lib/api";
import { useAuth } from "../lib/AuthContext";

export default function RegisterPage() {
  const navigate = useNavigate();
  const { applySession } = useAuth();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      const data = await registerUser({ name, email, password });
      applySession(data.token, data.user);
      navigate("/", { replace: true });
    } catch (err) {
      setError(err.message || "Gagal mendaftar. Coba lagi.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout>
      <form onSubmit={submit} className="card space-y-4">
        <div>
          <h1 className="text-xl font-bold tracking-tight">Buat Akun Baru</h1>
          <p className="mt-1 text-sm text-muted">Buat akun untuk mulai melacak habitmu di Jibun.</p>
        </div>

        <GoogleButton label="Lanjutkan dengan Google" onError={setError} />

        <div className="relative flex items-center py-0.5">
          <div className="flex-grow border-t border-line" />
          <span className="mx-3 shrink text-[11px] uppercase tracking-wider text-muted">atau</span>
          <div className="flex-grow border-t border-line" />
        </div>

        <div>
          <label htmlFor="reg-name" className="label">Nama</label>
          <div className="relative">
            <User size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
            <input
              id="reg-name"
              className="input pl-9"
              placeholder="Nama lengkap"
              autoComplete="name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
          </div>
        </div>

        <div>
          <label htmlFor="reg-email" className="label">Email</label>
          <div className="relative">
            <Mail size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
            <input
              id="reg-email"
              type="email"
              className="input pl-9"
              placeholder="nama@email.com"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </div>
        </div>

        <div>
          <label htmlFor="reg-pw" className="label">
            Password <span className="text-[11px] text-muted">(min. 6 karakter)</span>
          </label>
          <div className="relative">
            <Lock size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
            <input
              id="reg-pw"
              type={showPw ? "text" : "password"}
              className="input pl-9 pr-10"
              placeholder="Password"
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              minLength={6}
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

        {error && (
          <p role="alert" className="rounded-xl bg-danger/10 px-3 py-2 text-xs font-medium text-danger">
            {error}
          </p>
        )}

        <button
          type="submit"
          className="btn btn-primary w-full"
          disabled={loading || !name.trim() || !email.trim() || password.length < 6}
        >
          {loading ? "Memproses..." : "Daftar Sekarang"}
        </button>

        <p className="text-center text-xs text-muted">
          Sudah punya akun?{" "}
          <Link to="/login" className="font-semibold text-brand hover:underline dark:text-coral">
            Masuk di sini
          </Link>
        </p>

        <div className="flex items-center justify-center gap-1.5 pt-1 text-[11px] text-muted">
          <ShieldCheck size={13} className="text-leaf" />
          <span>Dilindungi JWT &amp; Argon2</span>
        </div>
      </form>
    </AuthLayout>
  );
}
