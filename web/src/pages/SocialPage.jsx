import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  AtSign, Bell, Check, Flame, Hand, Search, Trophy, UserPlus, Users, X, Zap,
} from "lucide-react";
import { Empty, PageHeader } from "../components/ui";
import UserAvatar from "../components/UserAvatar";
import {
  acceptFriend, deleteFriend, fetchSocialOverview, nudgeFriend, requestFriend, searchUsers,
} from "../lib/api";
import { useAuth } from "../lib/AuthContext";
import { cn } from "../lib/utils";

export default function SocialPage() {
  const { user } = useAuth();
  const [overview, setOverview] = useState({
    friends: [],
    incoming_requests: [],
    outgoing_requests: [],
    nudges: [],
    leaderboard: [],
  });
  const [query, setQuery] = useState("");
  const [results, setResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await fetchSocialOverview();
      setOverview(data);
    } catch (err) {
      setError(err.message || "Gagal memuat data sosial.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleSearch = async (e) => {
    e.preventDefault();
    const clean = query.trim();
    if (clean.length < 2) {
      setResults([]);
      return;
    }
    setSearching(true);
    setError("");
    try {
      const list = await searchUsers(clean);
      setResults(Array.isArray(list) ? list : []);
    } catch (err) {
      setError(err.message || "Gagal mencari pengguna.");
    } finally {
      setSearching(false);
    }
  };

  const handleAddFriend = async (payload) => {
    setError("");
    setMsg("");
    try {
      await requestFriend(payload);
      setMsg("Permintaan pertemanan terkirim.");
      await load();
    } catch (err) {
      setError(err.message || "Gagal mengirim permintaan pertemanan.");
    }
  };

  const handleAccept = async (id) => {
    setError("");
    setMsg("");
    try {
      await acceptFriend(id);
      setMsg("Permintaan pertemanan diterima!");
      await load();
    } catch (err) {
      setError(err.message || "Gagal menerima permintaan.");
    }
  };

  const handleDeleteFriend = async (id) => {
    setError("");
    try {
      await deleteFriend(id);
      await load();
    } catch (err) {
      setError(err.message || "Gagal menghapus pertemanan.");
    }
  };

  const handleNudge = async (friend) => {
    setError("");
    setMsg("");
    try {
      await nudgeFriend(friend.friend_id);
      setMsg(`Berhasil mencolek ${friend.name} (@${friend.username || "user"})!`);
    } catch (err) {
      setError(err.message || "Gagal mengirim colek.");
    }
  };

  const needsCustomUsername =
    !user?.username || /_[0-9a-f]{4}$/.test(user.username);

  return (
    <>
      <PageHeader
        title="Sosial & Leaderboard"
        subtitle="Cari teman lewat @username, adu XP mingguan, dan saling colek untuk jaga streak!"
      />

      {needsCustomUsername && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-300/70 bg-amber-400/15 px-4 py-3 text-sm">
          <div className="flex items-center gap-2.5">
            <AtSign size={18} className="shrink-0 text-amber-600 dark:text-amber-300" />
            <span>
              {user?.username
                ? <>Username kamu masih otomatis (<b>@{user.username}</b>). Atur <b>@username</b> unikmu biar teman gampang menemukanmu!</>
                : "Kamu belum punya @username. Atur sekarang biar teman gampang mencarimu!"}
            </span>
          </div>
          <Link to="/settings" className="btn btn-primary px-3 py-1.5 text-xs">
            Atur @username
          </Link>
        </div>
      )}

      {error && (
        <div className="mb-4 rounded-2xl border border-danger/30 bg-danger/10 px-4 py-3 text-xs text-danger">
          {error}
        </div>
      )}
      {msg && (
        <div className="mb-4 rounded-2xl border border-leaf/30 bg-leaf/15 px-4 py-3 text-xs font-medium text-leaf">
          {msg}
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-3">
        {/* Kiri: Leaderboard XP 7 Hari & Inbox Colek */}
        <div className="space-y-4">
          <section className="card space-y-3">
            <h2 className="flex items-center gap-2 text-lg font-semibold">
              <Trophy size={18} className="text-amber-500" /> Leaderboard XP (7 Hari)
            </h2>
            {loading ? (
              <p className="text-sm text-muted">Memuat leaderboard...</p>
            ) : overview.leaderboard.length === 0 ? (
              <Empty>Belum ada data leaderboard.</Empty>
            ) : (
              <ol className="space-y-2">
                {overview.leaderboard.map((entry, idx) => (
                  <li
                    key={entry.user_id}
                    className={cn(
                      "flex items-center justify-between gap-2 rounded-2xl border px-3 py-2.5 text-sm",
                      entry.is_me
                        ? "border-brand/50 bg-gradient-to-r from-brand/10 to-gold/15"
                        : "border-line bg-paper/70",
                    )}
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-surface text-xs font-bold">
                        {idx + 1}
                      </span>
                      <UserAvatar name={entry.name} avatarUrl={entry.avatar_url} size="md" />
                      <div className="min-w-0">
                        <p className="truncate font-semibold">
                          {entry.name} {entry.is_me && <span className="text-[11px] text-brand dark:text-coral">(Kamu)</span>}
                        </p>
                        <p className="truncate text-xs text-muted">
                          @{entry.username || "—"}{entry.bio ? ` • ${entry.bio}` : ""}
                        </p>
                      </div>
                    </div>
                    <div className="shrink-0 text-right text-xs">
                      <p className="flex items-center justify-end gap-1 font-bold text-brand dark:text-coral">
                        <Zap size={12} /> {entry.xp_7d} XP
                      </p>
                      <p className="flex items-center justify-end gap-1 text-muted">
                        <Flame size={11} className="text-amber-500" /> {entry.current_streak}h
                      </p>
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </section>

          <section className="card space-y-3">
            <h2 className="flex items-center gap-2 text-lg font-semibold">
              <Bell size={18} className="text-brand" /> Kotak Notifikasi Colek
            </h2>
            {overview.nudges.length === 0 ? (
              <Empty>Belum ada colek masuk dari teman.</Empty>
            ) : (
              <ul className="space-y-2">
                {overview.nudges.map((n) => (
                  <li key={n.id} className="rounded-xl border border-line bg-paper/70 px-3 py-2.5 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex min-w-0 items-center gap-2 font-semibold text-ink">
                        <UserAvatar name={n.sender_name} avatarUrl={n.sender_avatar} size="xs" />
                        <span className="truncate">
                          {n.sender_name} {n.sender_username ? `(@${n.sender_username})` : ""}
                        </span>
                      </span>
                      <span className="text-[10px] text-muted">
                        {new Date(n.created_at).toLocaleString("id-ID", {
                          day: "2-digit",
                          month: "short",
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </span>
                    </div>
                    <p className="mt-1 text-muted">{n.message}</p>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        {/* Kanan: Cari Teman, Permintaan, Daftar Teman */}
        <div className="space-y-4 lg:col-span-2">
          <section className="card space-y-3">
            <h2 className="text-base font-semibold">Cari Teman dengan @username</h2>
            <form onSubmit={handleSearch} className="flex flex-wrap gap-2">
              <div className="relative min-w-[200px] flex-1">
                <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
                <input
                  className="input pl-9"
                  placeholder="Ketik @username teman (min. 2 huruf)"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
              </div>
              <button type="submit" className="btn btn-primary" disabled={searching || query.trim().length < 2}>
                <Search size={15} /> {searching ? "Mencari..." : "Cari"}
              </button>
            </form>

            {results.length > 0 && (
              <ul className="space-y-2 pt-2">
                {results.map((u) => (
                  <li key={u.id} className="flex items-center justify-between gap-3 rounded-2xl border border-line bg-paper/70 px-3.5 py-2.5 text-sm">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <UserAvatar name={u.name} avatarUrl={u.avatar_url} size="md" />
                      <div className="min-w-0">
                        <p className="truncate font-semibold">{u.name}</p>
                        <p className="truncate text-xs text-muted">
                          @{u.username} · {u.current_streak}h streak · {u.total_xp} XP
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleAddFriend({ user_id: u.id })}
                      className="btn btn-primary px-3 py-1.5 text-xs"
                    >
                      <UserPlus size={14} /> Tambah
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {overview.incoming_requests.length > 0 && (
            <section className="card space-y-2">
              <h2 className="text-sm font-semibold text-muted">
                Permintaan Pertemanan Masuk ({overview.incoming_requests.length})
              </h2>
              {overview.incoming_requests.map((f) => (
                <div key={f.id} className="flex items-center justify-between gap-3 rounded-2xl bg-paper/80 px-4 py-3">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <UserAvatar name={f.name} avatarUrl={f.avatar_url} size="md" />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold">{f.name}</p>
                      <p className="truncate text-xs text-muted">@{f.username || "—"}</p>
                    </div>
                  </div>
                  <div className="flex gap-1.5">
                    <button type="button" onClick={() => handleAccept(f.id)} className="btn btn-primary px-3 py-1.5 text-xs">
                      <Check size={14} /> Terima
                    </button>
                    <button type="button" onClick={() => handleDeleteFriend(f.id)} className="btn btn-ghost px-2.5 py-1.5 text-xs">
                      <X size={14} /> Tolak
                    </button>
                  </div>
                </div>
              ))}
            </section>
          )}

          {overview.outgoing_requests.length > 0 && (
            <section className="card space-y-2">
              <h2 className="text-sm font-semibold text-muted">
                Menunggu Konfirmasi ({overview.outgoing_requests.length})
              </h2>
              <div className="flex flex-wrap gap-2">
                {overview.outgoing_requests.map((f) => (
                  <span key={f.id} className="chip inline-flex items-center gap-2">
                    @{f.username || f.name}
                    <button type="button" onClick={() => handleDeleteFriend(f.id)} aria-label="Batalkan">
                      <X size={12} />
                    </button>
                  </span>
                ))}
              </div>
            </section>
          )}

          <section className="card space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="flex items-center gap-2 text-lg font-semibold">
                <Users size={18} className="text-amber-500" /> Daftar Teman
              </h2>
              <span className="chip">{overview.friends.length} teman</span>
            </div>

            {overview.friends.length === 0 ? (
              <Empty>Belum ada teman. Cari @username temanmu di atas untuk mulai saling dukung!</Empty>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2">
                {overview.friends.map((f) => (
                  <article key={f.id} className="rounded-2xl border border-line bg-paper/60 p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <UserAvatar name={f.name} avatarUrl={f.avatar_url} size="lg" />
                        <div className="min-w-0">
                          <h3 className="truncate text-sm font-bold">{f.name}</h3>
                          <p className="truncate text-xs text-muted">@{f.username || "—"}</p>
                        </div>
                      </div>
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-800 dark:bg-amber-500/20 dark:text-amber-300">
                        <Flame size={12} /> {f.current_streak}h
                      </span>
                    </div>
                    {f.bio && <p className="mt-2 line-clamp-2 text-xs text-muted">{f.bio}</p>}

                    <div className="mt-3 flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => handleNudge(f)}
                        className="btn btn-primary px-3 py-1.5 text-xs"
                      >
                        <Hand size={13} /> Colek (Nudge)
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteFriend(f.id)}
                        className="text-xs text-danger hover:underline"
                      >
                        Hapus teman
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </>
  );
}
