export function PageHeader({
  title,
  subtitle,
  action,
}: {
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
}) {
  return (
    <header className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="bg-gradient-to-r from-ink via-pink-600 to-amber-500 bg-clip-text text-3xl font-bold tracking-tight text-transparent dark:from-pink-100 dark:via-pink-300 dark:to-amber-300 md:text-4xl">
          {title}
        </h1>
        {subtitle && <p className="mt-1 text-sm text-muted">{subtitle}</p>}
      </div>
      {action}
    </header>
  );
}

export function Empty({ children }: { children: React.ReactNode }) {
  return (
    <p className="rounded-2xl border border-dashed border-line bg-paper/50 px-4 py-6 text-center text-sm text-muted">
      {children}
    </p>
  );
}
