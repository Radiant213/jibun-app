# Project Rules: Jibun

## Prinsip Anti-Slop
- Tulis kode sesederhana, sebersih, dan selangsung mungkin. Jangan bikin abstraksi, wrapper, atau folder berlebihan kalau belum dibutuhkan.
- Jangan buat fitur, komponen, atau file ekstra di luar yang diminta di tahap saat ini.
- Jangan pakai komentar kode yang mengulang hal sepele; pakai komentar hanya untuk logika Rust yang memang krusial bagi pemula.
- Selalu verifikasi perubahan dengan menjalankan build/check (`cargo check` untuk Rust, `npm run build` untuk web) sebelum menyatakan tugas selesai.

## Tech Stack
- **Web (`web/`):** React + Vite + Tailwind CSS menggunakan **JavaScript biasa (JANGAN pakai TypeScript / `.ts` / `.tsx`)**.
- **Backend (`backend/`):** Rust dengan **Axum**, **Tokio**, **Serde**, **Tower-HTTP (CORS)**, dan **SQLx**.
- **Database:** PostgreSQL (siapkan `docker-compose.yml` untuk lokal). Selalu sertakan kolom `user_id` di tabel utama agar siap multi-user di masa depan.

## Gaya Penjelasan
- Jawab selalu dalam Bahasa Indonesia santai tapi jelas.
- Setiap selesai membuat/mengubah kode Rust, jelaskan secara singkat konsep Rust apa saja yang baru dipakai di kode tersebut agar saya bisa belajar.