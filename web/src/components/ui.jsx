export function PageHeader({ title, subtitle, action }) {
  return (
    <header className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="bg-gradient-to-r from-ink via-[#F0544F] to-[#FFB703] bg-clip-text text-3xl font-bold tracking-tight text-transparent dark:from-amber-50 dark:via-[#F4845F] dark:to-[#FFB703] md:text-4xl">
          {title}
        </h1>
        {subtitle && <p className="mt-1 text-sm text-muted">{subtitle}</p>}
      </div>
      {action}
    </header>
  );
}

export function Empty({ children }) {
  return (
    <p className="rounded-2xl border border-dashed border-line bg-paper/50 px-4 py-6 text-center text-sm text-muted">
      {children}
    </p>
  );
}
