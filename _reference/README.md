# Nadi

Dashboard manajemen diri: tugas & deadline, kalender habit berwarna, keuangan, jadwal harian, target tahunan, dan workout log — dalam satu web app yang ringan dan responsif.

> Screenshot: taruh gambar di `docs/` lalu tampilkan di sini, mis. `![Dashboard](docs/dashboard.png)`

## Fitur

- **Dashboard (bento grid)** — check-in sekali klik (workout & SNBT), jadwal hari ini, 3 tugas paling mepet, ringkasan dompet, progres target.
- **Kalender progres** — 🟢 workout, 🔵 belajar SNBT, 🟡 kombo (keduanya), ⚪ istirahat/kosong. Ada heatmap 20 minggu, statistik bulanan, dan streak.
- **Tugas** — judul, kategori (Sekolah/SNBT/Proyek), deadline + hitung mundur H-n, deskripsi, status To-Do → In Progress → Done.
- **Keuangan** — catat pemasukan/pengeluaran, kategori, sisa saldo, progress bar pengeluaran vs pemasukan, rincian per kategori.
- **Jadwal harian** — rutinitas berulang per hari dalam seminggu.
- **Target tahunan** — target besar dengan progres 0–100%.
- **Workout** — program & target, log set/repetisi/beban. Mencatat latihan otomatis mewarnai kalender.
- **Login single-user** — password dari environment variable.

## Tech stack

Next.js 14 (App Router) · TypeScript · Tailwind CSS · lucide-react. Data tersimpan di `localStorage` browser (lihat bagian *Roadmap* untuk pindah ke Supabase).

## Menjalankan lokal

```bash
npm install
cp .env.example .env.local   # lalu ganti APP_PASSWORD
npm run dev
```

Buka http://localhost:3000.

- Hapus/kosongkan `APP_PASSWORD` untuk jalan tanpa login.
- Dashboard kosong menampilkan tombol **Isi data contoh** — berguna untuk mengambil screenshot README.

## Deploy ke Vercel

1. Push repo ke GitHub, import di Vercel.
2. Tambahkan environment variable `APP_PASSWORD`.
3. Deploy, lalu pasang link Live Demo di bagian atas README ini.

> Catatan: dengan `localStorage`, data tersimpan per browser/perangkat dan tidak tersinkron antar perangkat. Untuk sinkron, lanjut ke Fase 4 di bawah.

## Struktur

```
app/
  (app)/            halaman di balik navigasi: dashboard, calendar, tasks, finance, schedule, goals, workout
  api/login|logout  auth sederhana (cookie httpOnly)
  login/            halaman login
components/         Nav, komponen UI kecil
lib/                types, utils (tanggal, rupiah, status warna), useStore (penyimpanan), seed, auth
middleware.ts       proteksi halaman dengan password
supabase/schema.sql skema opsional untuk Fase 4
```

## Roadmap

- [x] Fase 1 — Tugas + kalender warna
- [x] Fase 2 — Keuangan + jadwal harian
- [x] Fase 3 — Dashboard bento, target tahunan, workout
- [ ] Fase 4 — Pindah ke Supabase (Postgres + Auth) supaya data sinkron antar perangkat. Skema ada di `supabase/schema.sql`; cukup ganti isi `lib/useStore.ts` dengan query Supabase.
- [ ] Export/import data (JSON), PWA, mode gelap
