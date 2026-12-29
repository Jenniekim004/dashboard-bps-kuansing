# Dashboard TV & Admin CMS — BPS Kabupaten Kuantan Singingi (Next.js + Firebase)

Versi terbaru berbasis **Next.js 16 (App Router + TypeScript + Tailwind CSS v4)** dan **100% Firebase (Cloud Firestore + Realtime `onSnapshot` + Firebase Media Engine)**.

## Fitur Utama

### 1. Layar TV Dashboard (`/`)
- **7 Slide Bawaan + Slide Custom Tanpa Batas**: Matriks Kegiatan Pegawai, Ringkasan & Agenda Hari Ini, Sekilas BPS Kuansing, Galeri Infografis Neon, Galeri Poster Penghargaan, Tayangan Video & Foto Berprestasi, Petugas Azan Zuhur & Ashar, ditambah slide custom buatan Admin.
- **Realtime Update dari Firebase**: Setiap perubahan konten, warna, border, ukuran, video, atau musik dari Admin langsung tampil di TV secara otomatis via Firestore `onSnapshot`.
- **Sinkronisasi Google Sheets & Kemenag RI**: Matriks pegawai & petugas azan sinkron otomatis dari Google Spreadsheet, jadwal sholat otomatis Teluk Kuantan (Kemenag RI), suara azan, panggilan petugas 5 & 1 menit sebelum azan, panggilan pegawai setelah azan, pengumuman pagi/sore, serta musik latar.

### 2. Panel Admin CMS (`/admin`)
- **✨ Studio Visual (Klik Langsung)**: Klik langsung Header, Logo BPS, Jam, Foto Kepala, Kartu, Poster, Video, atau Footer di kanvas TV 16:9 untuk ubah ukuran (`−` / `+`), geser posisi, ganti foto 1 klik, ubah warna/border, sembunyikan/hapus, hingga **drag & drop Foto/Teks Melayang**!
- **Manajemen Slide & Konten**: Tambah slide baru (5 template layout), edit, ubah urutan, atur durasi tayang, dan hapus slide.
- **Manajemen Musik, Azan & Pengumuman**: Upload lagu MP3/M4A, suara azan, panggilan petugas, serta pengumuman terjadwal langsung ke **Firebase** (mendukung upload chunked untuk file besar & HTTP Range streaming untuk video/audio — gratis di paket Firebase Spark!).
- **Studio Desain (Warna, Ukuran, Border & Animasi)**: 5 preset tema instan, color picker lengkap, 6 warna seksi matriks, slider ukuran/border/radius, border SVG neon, dan FPS Smart TV.
- **Identitas, Pustaka Media & Backup JSON**: Upload Logo & Foto Kepala, integrasi Google Sheets, Pustaka Media Firebase, serta Export/Import JSON.

---

## Panduan Setup Firebase & Vercel

1. Aktifkan **Firestore Database** di Firebase Console → **Publish** isi [firestore.rules](firestore.rules).
2. Buat kunci Service Account di **Project settings → Service accounts → Generate new private key**, lalu encode ke Base64 untuk `FIREBASE_SERVICE_ACCOUNT_JSON`.
3. Isi variabel berikut di `.env.local` (dan **Vercel → Settings → Environment Variables**):

```env
NEXT_PUBLIC_FIREBASE_API_KEY=...
NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=...
NEXT_PUBLIC_FIREBASE_PROJECT_ID=...
NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET=...
NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID=...
NEXT_PUBLIC_FIREBASE_APP_ID=...
NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID=...
FIREBASE_SERVICE_ACCOUNT_JSON=<base64-service-account-json>
ADMIN_PASSWORD=<isi-password-admin>
ADMIN_SESSION_SECRET=ganti-string-acak-minimal-32-karakter
```

4. Jalankan aplikasi:
```bash
npm install
npm run dev
```
- **Layar TV:** `http://localhost:3000`
- **Panel Admin:** `http://localhost:3000/admin`
