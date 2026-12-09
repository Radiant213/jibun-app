import JibunLogo from "./JibunLogo";

export default function AuthLayout({ children }) {
  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-paper p-6">
      <div className="pointer-events-none absolute -left-24 -top-24 h-72 w-72 rounded-full bg-brand/20 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-24 -right-24 h-72 w-72 rounded-full bg-gold/25 blur-3xl" />
      <div className="relative w-full max-w-sm space-y-5">
        <div className="flex flex-col items-center justify-center gap-2 text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-line/80 bg-surface/90 shadow-lg shadow-brand/15">
            <JibunLogo className="h-10 w-10" />
          </div>
          <span className="bg-gradient-to-r from-brand via-coral to-gold bg-clip-text font-display text-3xl font-bold tracking-tight text-transparent">
            Jibun
          </span>
        </div>
        {children}
      </div>
    </main>
  );
}
