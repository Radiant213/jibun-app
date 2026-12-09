export default function AuthLayout({ children }) {
  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-paper p-6">
      <div className="pointer-events-none absolute -left-24 -top-24 h-72 w-72 rounded-full bg-pink-400/20 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-24 -right-24 h-72 w-72 rounded-full bg-amber-300/25 blur-3xl" />
      <div className="relative w-full max-w-sm space-y-5">
        <div className="flex flex-col items-center justify-center gap-2 text-center">
          <img src="/icon.svg" alt="Logo Jibun" className="h-12 w-12 rounded-2xl shadow-lg shadow-pink-500/25" />
          <span className="bg-gradient-to-r from-pink-600 to-amber-500 bg-clip-text font-display text-3xl font-bold tracking-tight text-transparent">
            Jibun
          </span>
        </div>
        {children}
      </div>
    </main>
  );
}
