import { useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, CheckCircle2, KeyRound, Lock, Mail } from "lucide-react";
import AuthLayout from "../components/AuthLayout";
import { forgotPassword, resetPassword } from "../lib/api";

export default function ForgotPasswordPage() {
  const [step, setStep] = useState("request"); // request | verify | done
  const [email, setEmail] = useState("");
  const [otpCode, setOtpCode] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [info, setInfo] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const sendOtp = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError("");
    setInfo("");
    try {
      const res = await forgotPassword(email);
      setInfo(res.message || "Kode OTP sudah dikirim ke email kamu.");
      setStep("verify");
    } catch (err) {
      setError(err.message || "Gagal mengirim OTP.");
    } finally {
      setLoading(false);
    }
  };

  const handleReset = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError("");
    setInfo("");
    try {
      const res = await resetPassword({
        email,
        otp_code: otpCode,
        new_password: newPassword,
      });
      setInfo(res.message || "Password berhasil diubah.");
      setStep("done");
    } catch (err) {
      setError(err.message || "Gagal mereset password.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout>
      <div className="card space-y-4">
        {step === "request" && (
          <form onSubmit={sendOtp} className="space-y-4">
            <div>
              <h1 className="text-xl font-bold tracking-tight">Lupa Password</h1>
              <p className="mt-1 text-sm text-muted">
                Masukkan email akun Jibun kamu. Kami akan mengirimkan kode OTP 6 digit lewat Gmail.
              </p>
            </div>

            <div>
              <label htmlFor="fp-email" className="label">Email</label>
              <div className="relative">
                <Mail size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
                <input
                  id="fp-email"
                  type="email"
                  className="input pl-9"
                  placeholder="nama@email.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </div>
            </div>

            {error && (
              <p role="alert" className="rounded-xl bg-danger/10 px-3 py-2 text-xs font-medium text-danger">
                {error}
              </p>
            )}

            <button type="submit" className="btn btn-primary w-full" disabled={loading || !email.trim()}>
              {loading ? "Mengirim OTP..." : "Kirim Kode OTP"}
            </button>
          </form>
        )}

        {step === "verify" && (
          <form onSubmit={handleReset} className="space-y-4">
            <div>
              <h1 className="text-xl font-bold tracking-tight">Masukkan Kode OTP</h1>
              <p className="mt-1 text-sm text-muted">
                Cek inbox <b className="text-ink">{email}</b> dan masukkan kode 6 digit beserta password baru.
              </p>
            </div>

            {info && (
              <p role="status" className="rounded-xl bg-leaf/15 px-3 py-2 text-xs font-medium text-leaf">
                {info}
              </p>
            )}

            <div>
              <label htmlFor="fp-otp" className="label">Kode OTP (6 digit)</label>
              <div className="relative">
                <KeyRound size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
                <input
                  id="fp-otp"
                  className="input pl-9 tracking-widest"
                  placeholder="123456"
                  maxLength={6}
                  value={otpCode}
                  onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, ""))}
                  required
                />
              </div>
            </div>

            <div>
              <label htmlFor="fp-pw" className="label">Password Baru (min. 6 karakter)</label>
              <div className="relative">
                <Lock size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
                <input
                  id="fp-pw"
                  type="password"
                  className="input pl-9"
                  placeholder="Password baru"
                  minLength={6}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  required
                />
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
              disabled={loading || otpCode.length !== 6 || newPassword.length < 6}
            >
              {loading ? "Menyimpan..." : "Simpan Password Baru"}
            </button>

            <button
              type="button"
              onClick={() => {
                setStep("request");
                setError("");
                setInfo("");
              }}
              className="btn btn-ghost w-full text-xs"
            >
              Ganti email / minta OTP ulang
            </button>
          </form>
        )}

        {step === "done" && (
          <div className="space-y-4 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-leaf/15 text-leaf">
              <CheckCircle2 size={28} />
            </div>
            <div>
              <h1 className="text-xl font-bold tracking-tight">Password Diperbarui</h1>
              <p className="mt-1 text-sm text-muted">{info}</p>
            </div>
            <Link to="/login" className="btn btn-primary w-full">
              Masuk Sekarang
            </Link>
          </div>
        )}

        <Link
          to="/login"
          className="flex items-center justify-center gap-1.5 text-xs font-medium text-muted hover:text-ink"
        >
          <ArrowLeft size={13} /> Kembali ke halaman masuk
        </Link>
      </div>
    </AuthLayout>
  );
}
