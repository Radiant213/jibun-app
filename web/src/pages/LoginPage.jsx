import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Eye, EyeOff, Lock, Mail, ShieldCheck } from "lucide-react";
import AuthLayout from "../components/AuthLayout";
import GoogleButton from "../components/GoogleButton";
import { loginUser } from "../lib/api";
import { useAuth } from "../lib/AuthContext";

export default function LoginPage() {
  const navigate = useNavigate();
  const { applySession } = useAuth();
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
      const data = await loginUser({ email, password });
      applySession(data.token, data.user);
      navigate("/", { replace: true });
    } catch (err) {
      setError(err.message || "Gagal masuk. Periksa email dan password.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout>
      <form onSubmit={submit} className="card space-y-4">
        <div>
          <h1 className="text-xl font-bold tracking-tight">Masuk ke Dashboard</h1>
          <p className="mt-1 text-sm text-muted">Masukkan akun untuk mengakses habit dan targetmu.</p>
        </div>

        <GoogleButton label="Lanjutkan dengan Google" onError={setError} />

        <div className="relative flex items-center py-0.5">
          <div className="flex-grow border-t border-line" />
          <span className="mx-3 shrink text-[11px] uppercase tracking-wider text-muted">atau</span>
          <div className="flex-grow border-t border-line" />
        </div>

        <div>
          <label htmlFor="login-email" className="label">Email</label>
          <div className="relative">
            <Mail size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
            <input
              id="login-email"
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
          <div className="mb-1 flex items-center justify-between">
            <label htmlFor="login-pw" className="label mb-0">Password</label>
            <Link to="/forgot-password" className="text-xs font-medium text-brand hover:underline dark:text-coral">
              Lupa password?
            </Link>
          </div>
          <div className="relative">
            <Lock size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
            <input
              id="login-pw"
              type={showPw ? "text" : "password"}
              className="input pl-9 pr-10"
              placeholder="Password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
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
          disabled={loading || !email.trim() || !password}
        >
          {loading ? "Memproses..." : "Masuk"}
        </button>

        <p className="text-center text-xs text-muted">
          Belum punya akun?{" "}
          <Link to="/register" className="font-semibold text-brand hover:underline dark:text-coral">
            Daftar dulu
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
