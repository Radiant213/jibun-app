import { useCallback, useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, Trash2 } from "lucide-react";
import CustomSelect from "../components/CustomSelect";
import { Empty, PageHeader } from "../components/ui";
import { createTransaction, deleteTransaction, fetchTransactions } from "../lib/api";
import { MONTHS, cn, rupiah } from "../lib/utils";

const OUT_CATS = ["Makan/Jajan", "Transport", "Tabungan", "Hobi", "Lainnya"];
const IN_CATS = ["Uang saku", "Gaji/Freelance", "Hadiah", "Lainnya"];

export default function FinancePage() {
  const [tx, setTx] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [cursor, setCursor] = useState(null);
  const [form, setForm] = useState({
    amount: "",
    tx_type: "expense",
    category: OUT_CATS[0],
    tx_date: "",
    note: "",
  });

  const now = new Date();
  const { y, m } = cursor ?? { y: now.getFullYear(), m: now.getMonth() };
  const prefix = `${y}-${String(m + 1).padStart(2, "0")}`;

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await fetchTransactions(prefix);
      setTx(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(err.message || "Gagal memuat transaksi.");
    } finally {
      setLoading(false);
    }
  }, [prefix]);

  useEffect(() => {
    load();
  }, [load]);

  const income = tx.filter((t) => t.tx_type === "income").reduce((s, t) => s + t.amount, 0);
  const expense = tx.filter((t) => t.tx_type === "expense").reduce((s, t) => s + t.amount, 0);
  const pct = income > 0 ? Math.min(100, Math.round((expense / income) * 100)) : expense > 0 ? 100 : 0;

  const byCat = OUT_CATS.map((c) => ({
    c,
    v: tx.filter((t) => t.tx_type === "expense" && t.category === c).reduce((s, t) => s + t.amount, 0),
  })).filter((x) => x.v > 0);
  const maxCat = Math.max(1, ...byCat.map((x) => x.v));

  const amountNum = Number(form.amount);
  const add = async (e) => {
    e.preventDefault();
    if (!(amountNum > 0)) return;
    setError("");
    try {
      await createTransaction({
        tx_type: form.tx_type,
        amount: Math.round(amountNum),
        category: form.category,
        note: form.note.trim(),
        tx_date: form.tx_date || null,
      });
      setForm({ ...form, amount: "", note: "" });
      await load();
    } catch (err) {
      setError(err.message || "Gagal menyimpan transaksi.");
    }
  };

  const remove = async (id) => {
    setError("");
    try {
      await deleteTransaction(id);
      setTx((prev) => prev.filter((x) => x.id !== id));
    } catch (err) {
      setError(err.message || "Gagal menghapus transaksi.");
    }
  };

  const move = (d) => {
    const next = new Date(y, m + d, 1);
    setCursor({ y: next.getFullYear(), m: next.getMonth() });
  };

  const cats = form.tx_type === "expense" ? OUT_CATS : IN_CATS;

  return (
    <>
      <PageHeader
        title="Keuangan"
        subtitle="Catat cepat, lihat sisa uang bulan ini."
        action={
          <div className="flex items-center gap-1">
            <button type="button" className="btn btn-ghost px-2" onClick={() => move(-1)} aria-label="Bulan sebelumnya"><ChevronLeft size={18} /></button>
            <span className="w-36 text-center text-sm font-semibold">{MONTHS[m]} {y}</span>
            <button type="button" className="btn btn-ghost px-2" onClick={() => move(1)} aria-label="Bulan berikutnya"><ChevronRight size={18} /></button>
          </div>
        }
      />

      {error && (
        <div className="mb-4 rounded-2xl border border-danger/30 bg-danger/10 px-4 py-3 text-xs text-danger">
          {error}
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-1">
          <form onSubmit={add} className="card space-y-3">
            <h2 className="text-lg font-semibold">Catat transaksi</h2>
            <div className="grid grid-cols-2 gap-1 rounded-xl bg-paper p-1">
              {[
                { key: "expense", label: "Pengeluaran" },
                { key: "income", label: "Pemasukan" },
              ].map((t) => (
                <button
                  type="button"
                  key={t.key}
                  aria-pressed={form.tx_type === t.key}
                  onClick={() => setForm({ ...form, tx_type: t.key, category: (t.key === "expense" ? OUT_CATS : IN_CATS)[0] })}
                  className={cn("rounded-lg py-1.5 text-sm font-medium", form.tx_type === t.key ? "bg-surface text-ink shadow-sm" : "text-muted")}
                >
                  {t.label}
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
                <CustomSelect
                  id="f-cat"
                  value={form.category}
                  options={cats}
                  onChange={(val) => setForm({ ...form, category: val })}
                />
              </div>
              <div>
                <label htmlFor="f-date" className="label">Tanggal</label>
                <input id="f-date" type="date" className="input" value={form.tx_date} onChange={(e) => setForm({ ...form, tx_date: e.target.value })} />
              </div>
            </div>
            <div>
              <label htmlFor="f-note" className="label">Catatan</label>
              <input id="f-note" className="input" value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} placeholder="mis. makan siang" />
            </div>
            <button type="submit" className="btn btn-primary w-full" disabled={!(amountNum > 0)}>Simpan</button>
            <p className="text-xs text-muted">Tanggal kosong = hari ini.</p>
          </form>

          <section className="card">
            <h2 className="mb-3 text-lg font-semibold">Pengeluaran per Kategori</h2>
            {byCat.length === 0 ? (
              <Empty>Belum ada pengeluaran bulan ini.</Empty>
            ) : (
              <ul className="space-y-3">
                {byCat.map(({ c, v }) => {
                  const ratio = Math.round((v / maxCat) * 100);
                  return (
                    <li key={c}>
                      <div className="mb-1 flex justify-between gap-2 text-sm">
                        <span>{c}</span>
                        <span className="tabular-nums text-xs text-muted">{rupiah(v)}</span>
                      </div>
                      <div className="h-2 rounded-full bg-paper">
                        <div className="h-2 rounded-full bg-gradient-to-r from-brand via-coral to-gold" style={{ width: `${ratio}%` }} />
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
            {loading ? (
              <p className="py-4 text-sm text-muted">Memuat transaksi...</p>
            ) : tx.length === 0 ? (
              <Empty>Belum ada transaksi bulan ini. Catat yang pertama di formulir.</Empty>
            ) : (
              <ul className="divide-y divide-line">
                {tx.map((t) => (
                  <li key={t.id} className="flex items-center justify-between gap-3 py-2.5">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">{t.note || t.category}</p>
                      <p className="text-xs text-muted">{t.category} · {t.tx_date}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className={cn("text-sm font-semibold tabular-nums", t.tx_type === "income" ? "text-leaf" : "text-ink")}>
                        {t.tx_type === "income" ? "+" : "−"}{rupiah(t.amount)}
                      </span>
                      <button type="button" className="btn btn-danger px-2 py-1" onClick={() => remove(t.id)} aria-label="Hapus transaksi"><Trash2 size={14} /></button>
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
