# Dashboard TV & Admin CMS — BPS Kabupaten Kuantan Singingi (Next.js + Supabase)

Versi terbaru berbasis **Next.js 16 (App Router + TypeScript + Tailwind CSS v4)** dan **Supabase (PostgreSQL + Storage + Realtime)**.

## Fitur Utama

### 1. Layar TV Dashboard (`/`)
- **7 Slide Bawaan + Slide Custom Tanpa Batas**: Matriks Kegiatan Pegawai, Ringkasan & Agenda Hari Ini, Sekilas BPS Kuansing, Galeri Infografis Neon, Galeri Poster Penghargaan, Tayangan Video & Foto Berprestasi, Petugas Azan Zuhur & Ashar, ditambah slide baru buatan Admin.
- **Realtime Update dari Admin**: Perubahan konten, warna, border, ukuran, video, atau musik otomatis tampil di TV tanpa menyentuh TV (via Supabase Realtime & auto-refresh).
- **Sinkronisasi Google Sheets & Kemenag RI**: Matriks pegawai & petugas azan sinkron otomatis dari Google Spreadsheet, jadwal sholat otomatis Teluk Kuantan (metode Kemenag RI), suara azan, panggilan petugas 5 & 1 menit sebelum azan, panggilan pegawai setelah azan, pengumuman pagi/sore, serta musik latar (termasuk playlist khusus Jumat & per hari).

### 2. Panel Admin CMS (`/admin`)
- **Login Aman**: Mendukung Password Admin (`ADMIN_PASSWORD`) atau akun Supabase Auth.
- **Manajemen Slide & Konten**: Upload/edit konten tiap slide, tambah slide custom baru (5 template layout), ubah urutan slide, sembunyikan/tampilkan, atur durasi tayang, dan hapus slide.
- **Manajemen Musik, Azan, Panggilan & Pengumuman**: Upload lagu MP3/M4A, suara azan, panggilan petugas, serta jadwal pengumuman otomatis langsung ke **Supabase Storage** (Signed Upload URL untuk file besar).
- **Studio Desain (Warna, Ukuran, Border & Animasi)**: 5 preset tema instan + kustomisasi penuh warna gradien, warna 6 seksi matriks, ukuran font/logo/avatar/baris matriks, ketebalan/gaya/warna/radius border panel & media, border SVG neon berjalan, animasi header, dan live mini-preview.
- **Migrasi 1-Klik & Backup JSON**: Migrasi aset lokal ke Supabase Storage, Media Library explorer, serta Export/Import backup konfigurasi JSON.

---

## Panduan Setup Supabase & Environment Keys

1. Buat proyek di [Supabase](https://supabase.com) (atau buka proyek yang sudah ada).
2. Buka **SQL Editor** di Supabase Dashboard, lalu salin dan jalankan seluruh isi file [`supabase/schema.sql`](supabase/schema.sql).
   - Script ini otomatis membuat 4 tabel (`dashboard_settings`, `slides`, `media_assets`, `azan_schedules`), RLS policies, publikasi Realtime, dan Storage bucket publik `dashboard-media`.
3. Buka **Project Settings → API** (atau **Connect → App Frameworks → Next.js**) lalu salin kunci ke file `.env.local` (dan ke **Vercel → Settings → Environment Variables** saat deploy):

```env
NEXT_PUBLIC_SUPABASE_URL=https://xxxxxxxxxxxx.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=eyJhbGciOi... (atau sb_publishable_...)
SUPABASE_SERVICE_ROLE_KEY=eyJhbGciOi... (atau sb_secret_...)
NEXT_PUBLIC_SUPABASE_BUCKET=dashboard-media
ADMIN_PASSWORD=bpskuansing2026
ADMIN_SESSION_SECRET=ganti-dengan-string-acak-minimal-32-karakter
```

4. Jalankan aplikasi:

```bash
npm install
npm run dev
```

- Buka **Layar TV**: `http://localhost:3000`
- Buka **Panel Admin**: `http://localhost:3000/admin` (password bawaan: `bpskuansing2026`, ubah via `ADMIN_PASSWORD` di `.env.local`)
- Setelah `.env.local` terisi, masuk ke `/admin` → tab **Identitas & Supabase** → klik **"Migrasi Semua Aset Lokal ke Supabase Storage"** (atau jalankan `npm run supabase:upload-assets`) agar seluruh gambar, video, musik, dan audio tersimpan di Supabase Storage!

---

## Tombol Pintas TV / Keyboard

| Tombol | Fungsi |
| :---: | :--- |
| `Spasi` / `Enter` | Jeda / lanjut tayangan |
| `←` `→` | Ganti bulan |
| `S` | Pindah ke slide berikutnya |
| `A` | Putar / hentikan musik latar |
| `↑` `↓` | Volume musik latar |
| `+` `-` | Volume azan |
| `[` `]` | Volume panggilan & pengumuman |
| `V` / `R` | Tampilkan panel volume / reset volume |
| `T` / `Y` | Tes azan Zuhur / Ashar |
| `U` / `I` | Tes panggil petugas Zuhur / Ashar |
| `O` | Tes panggilan pegawai |
| `P` / `L` | Tes pengumuman pagi / sore |
| `Esc` | Kembali ke bulan berjalan & hentikan panggilan/azan |
