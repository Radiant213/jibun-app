"use client";

import { useState } from "react";
import { ChevronLeft, ChevronRight, Trash2 } from "lucide-react";
import { Empty, PageHeader } from "@/components/ui";
import { useStore } from "@/lib/useStore";
import type { Transaction } from "@/lib/types";
import { MONTHS, cn, dateKey, rupiah, uid } from "@/lib/utils";

const OUT_CATS = ["Makan/Jajan", "Transport", "Tabungan", "Hobi", "Lainnya"];
const IN_CATS = ["Uang saku", "Gaji/Freelance", "Hadiah", "Lainnya"];

export default function FinancePage() {
  const [tx, setTx, ready] = useStore<Transaction[]>("tx", []);
  const [budgets, setBudgets, bReady] = useStore<Record<string, number>>("budgets", {});
  const [editBudget, setEditBudget] = useState(false);
  const [cursor, setCursor] = useState<{ y: number; m: number } | null>(null);
  const [form, setForm] = useState({
    amount: "",
    type: "out" as "in" | "out",
    category: OUT_CATS[0],
    date: "",
    note: "",
  });

  if (!ready || !bReady) return <div className="h-64" />;

  const now = new Date();
  const { y, m } = cursor ?? { y: now.getFullYear(), m: now.getMonth() };
  const prefix = `${y}-${String(m + 1).padStart(2, "0")}`;
  const monthTx = tx.filter((t) => t.date.startsWith(prefix)).sort((a, b) => b.date.localeCompare(a.date));

  const income = monthTx.filter((t) => t.type === "in").reduce((s, t) => s + t.amount, 0);
  const expense = monthTx.filter((t) => t.type === "out").reduce((s, t) => s + t.amount, 0);
  const pct = income > 0 ? Math.min(100, Math.round((expense / income) * 100)) : expense > 0 ? 100 : 0;

  const byCat = OUT_CATS.map((c) => ({
    c,
    v: monthTx.filter((t) => t.type === "out" && t.category === c).reduce((s, t) => s + t.amount, 0),
  })).filter((x) => x.v > 0);
  const maxCat = Math.max(1, ...byCat.map((x) => x.v));

  const amountNum = Number(form.amount);
  const add = (e: React.FormEvent) => {
    e.preventDefault();
    if (!(amountNum > 0)) return;
    setTx([
      { id: uid(), date: form.date || dateKey(), amount: amountNum, type: form.type, category: form.category, note: form.note.trim() },
      ...tx,
    ]);
    setForm({ ...form, amount: "", note: "" });
  };

  const move = (d: number) => {
    const next = new Date(y, m + d, 1);
    setCursor({ y: next.getFullYear(), m: next.getMonth() });
  };

  const cats = form.type === "out" ? OUT_CATS : IN_CATS;

  return (
    <>
      <PageHeader
        title="Keuangan"
        subtitle="Catat cepat, lihat sisa uang bulan ini."
        action={
          <div className="flex items-center gap-1">
            <button className="btn btn-ghost px-2" onClick={() => move(-1)} aria-label="Bulan sebelumnya"><ChevronLeft size={18} /></button>
            <span className="w-36 text-center text-sm font-semibold">{MONTHS[m]} {y}</span>
            <button className="btn btn-ghost px-2" onClick={() => move(1)} aria-label="Bulan berikutnya"><ChevronRight size={18} /></button>
          </div>
        }
      />

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-1">
          <form onSubmit={add} className="card space-y-3">
            <h2 className="text-lg font-semibold">Catat transaksi</h2>
            <div className="grid grid-cols-2 gap-1 rounded-xl bg-paper p-1">
              {(["out", "in"] as const).map((t) => (
                <button
                  type="button"
                  key={t}
                  aria-pressed={form.type === t}
                  onClick={() => setForm({ ...form, type: t, category: (t === "out" ? OUT_CATS : IN_CATS)[0] })}
                  className={cn("rounded-lg py-1.5 text-sm font-medium", form.type === t ? "bg-surface text-ink shadow-sm" : "text-muted")}
                >
                  {t === "out" ? "Pengeluaran" : "Pemasukan"}
                </button>
              ))}
            </div>
            <div>
              <label htmlFor="f-amt" className="label">Nominal (Rp)</label>
              <input id="f-amt" type="number" inputMode="numeric" min="0" className="input" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} placeholder="25000" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="f-cat" className="label">Kategori</label>
                <select id="f-cat" className="input" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
                  {cats.map((c) => <option key={c}>{c}</option>)}
                </select>
              </div>
              <div>
                <label htmlFor="f-date" className="label">Tanggal</label>
                <input id="f-date" type="date" className="input" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} />
              </div>
            </div>
            <div>
              <label htmlFor="f-note" className="label">Catatan</label>
              <input id="f-note" className="input" value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} placeholder="mis. makan siang" />
            </div>
            <button className="btn btn-primary w-full" disabled={!(amountNum > 0)}>Simpan</button>
            <p className="text-xs text-muted">Tanggal kosong = hari ini.</p>
          </form>

          <section className="card">
            <div className="mb-3 flex items-center justify-between gap-2">
              <h2 className="text-lg font-semibold">Budget &amp; Pengeluaran</h2>
              <button
                type="button"
                onClick={() => setEditBudget(!editBudget)}
                className="text-xs font-medium text-muted underline underline-offset-4 hover:text-ink"
              >
                {editBudget ? "Selesai" : "Atur limit"}
              </button>
            </div>

            {editBudget ? (
              <div className="space-y-2.5">
                {OUT_CATS.map((c) => (
                  <div key={c} className="flex items-center justify-between gap-2">
                    <label htmlFor={`b-${c}`} className="text-xs font-medium">{c}</label>
                    <input
                      id={`b-${c}`}
                      type="number"
                      min="0"
                      step="10000"
                      className="input w-32 py-1 text-right text-xs"
                      placeholder="Tanpa limit"
                      value={budgets[c] || ""}
                      onChange={(e) => {
                        const v = Number(e.target.value);
                        const next = { ...budgets };
                        if (v > 0) next[c] = v;
                        else delete next[c];
                        setBudgets(next);
                      }}
                    />
                  </div>
                ))}
              </div>
            ) : byCat.length === 0 ? (
              <Empty>Belum ada pengeluaran bulan ini.</Empty>
            ) : (
              <ul className="space-y-3">
                {byCat.map(({ c, v }) => {
                  const limit = budgets[c] || 0;
                  const ratio = limit > 0 ? Math.min(100, Math.round((v / limit) * 100)) : Math.round((v / maxCat) * 100);
                  const over = limit > 0 && v > limit;
                  const warn = limit > 0 && !over && ratio >= 75;
                  return (
                    <li key={c}>
                      <div className="mb-1 flex justify-between gap-2 text-sm">
                        <span className="flex items-center gap-1.5">
                          {c}
                          {over && <span className="rounded bg-danger/15 px-1.5 py-0.5 text-[10px] font-bold text-danger">Over</span>}
                        </span>
                        <span className="tabular-nums text-xs text-muted">
                          {rupiah(v)}
                          {limit > 0 && ` / ${rupiah(limit)}`}
                        </span>
                      </div>
                      <div className="h-2 rounded-full bg-paper">
                        <div
                          className={cn("h-2 rounded-full", over ? "bg-danger" : warn ? "bg-gold" : limit > 0 ? "bg-leaf" : "bg-ink")}
                          style={{ width: `${ratio}%` }}
                        />
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </div>

        <div className="space-y-4 lg:col-span-2">
          <section className="card">
            <div className="grid gap-4 sm:grid-cols-3">
              <div><p className="text-xs text-muted">Pemasukan</p><p className="font-display text-xl font-bold text-leaf">{rupiah(income)}</p></div>
              <div><p className="text-xs text-muted">Pengeluaran</p><p className="font-display text-xl font-bold text-danger">{rupiah(expense)}</p></div>
              <div><p className="text-xs text-muted">Sisa saldo</p><p className={cn("font-display text-xl font-bold", income - expense < 0 && "text-danger")}>{rupiah(income - expense)}</p></div>
            </div>
            <div className="mt-5">
              <div className="mb-1 flex justify-between text-xs text-muted">
                <span>Pengeluaran vs pemasukan</span><span>{pct}%</span>
              </div>
              <div className="h-3 rounded-full bg-paper">
                <div
                  className={cn("h-3 rounded-full", pct >= 90 ? "bg-danger" : pct >= 70 ? "bg-gold" : "bg-leaf")}
                  style={{ width: `${pct}%` }}
                />
              </div>
            </div>
          </section>

          <section className="card">
            <h2 className="mb-3 text-lg font-semibold">Transaksi</h2>
            {monthTx.length === 0 ? (
              <Empty>Belum ada transaksi bulan ini. Catat yang pertama di formulir.</Empty>
            ) : (
              <ul className="divide-y divide-line">
                {monthTx.map((t) => (
                  <li key={t.id} className="flex items-center justify-between gap-3 py-2.5">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">{t.note || t.category}</p>
                      <p className="text-xs text-muted">{t.category} · {t.date}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className={cn("text-sm font-semibold tabular-nums", t.type === "in" ? "text-leaf" : "text-ink")}>
                        {t.type === "in" ? "+" : "−"}{rupiah(t.amount)}
                      </span>
                      <button className="btn btn-danger px-2 py-1" onClick={() => setTx(tx.filter((x) => x.id !== t.id))} aria-label="Hapus transaksi"><Trash2 size={14} /></button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </>
  );
}
