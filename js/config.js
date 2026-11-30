/* PENGATURAN UTAMA: edit file ini untuk mengganti jadwal, video, musik, dan foto */
/* =====================================================================
   PENGATURAN UTAMA
   ===================================================================== */
const CONFIG = {
  /* --- Spreadsheet MATRIKS KEGIATAN (tetap seperti sebelumnya) --- */
  API_URL: 'https://script.google.com/macros/s/AKfycbxf1XsVjOxuTphbmTSPYBn58FWnAWVsD7_7_9HkD41pufIxjYR4W0dy9KhL9IOFbj-5/exec',
  SYNC_INTERVAL_SEC: 60,

  /* --- Spreadsheet PETUGAS AZAN (isi dengan URL Web App Apps Script azan) --- */
  AZAN_API_URL: 'https://script.google.com/macros/s/AKfycbyf18hpSQMOhskMPAESDrLYU69j0CdQM4tySGu5UMBd8nJP2wPh3xH-fhusuTLUcQJR/exec',              // <-- TEMPEL URL WEB APP AZAN DI SINI (lihat panduan)
  AZAN_SYNC_INTERVAL_SEC: 60,

  /* --- Jadwal sholat otomatis Teluk Kuantan (Kab. Kuantan Singingi) --- */
  LAT: -0.5333,
  LON: 101.55,
  PRAYER_METHOD: 20,             // 20 = Kemenag RI (Aladhan API). Bisa diganti bila perlu.
  KOTA_LABEL: 'Teluk Kuantan, Kab. Kuantan Singingi',

  /* --- Perilaku slide azan --- */
  AZAN_VIEW_SEC: 14,             // Lama tampil slide azan pada putaran normal
  AZAN_ALERT_ENABLED: true,      // true = saat waktu azan Zuhur/Ashar tiba, TV otomatis pindah ke slide azan
  AZAN_ALERT_MIN: 5,             // Lama (menit) status "SEDANG AZAN" ditampilkan setelah waktu azan

  /* --- Suara azan (otomatis diputar saat waktu Zuhur & Ashar) --- */
  AZAN_SOUND_ENABLED: true,
  AZAN_SOUND_ZUHUR: ['AZAN_SOUND_ZUHUR.mp3', 'azan_sound_zuhur.mp3', 'azan.mp3'],  // nama file azan Zuhur (dicoba berurutan)
  AZAN_SOUND_ASHAR: ['AZAN_SOUND_ASHAR.mp3', 'azan_sound_ashar.mp3', 'azan.mp3'],  // nama file azan Ashar (dicoba berurutan)
  AZAN_TEST_KEYS: true,          // T = tes azan Zuhur, Y = tes azan Ashar, U = tes panggil petugas Zuhur, I = tes panggil petugas Ashar, O = tes panggilan pegawai, Esc = berhenti
  AZAN_VOLUME: 0.80,              // 0.0 - 1.0
  AZAN_MAX_MIN: 10,              // Batas aman (menit) slide azan terkunci jika suara azan tidak selesai
  AZAN_NO_AUDIO_MIN: 4,          // Jika file azan tidak ada / diblokir browser: lama musik diam & slide azan tampil
  AZAN_LATE_TOL_SEC: 90,         // Jika halaman baru dibuka lewat dari ini setelah waktu azan, azan tidak diputar

  /* --- PANGGILAN PETUGAS AZAN (audio nama: arif, ikhlas, aldo, zikri, dimas, wahyu) --- */
  PANGGIL_ENABLED: true,                 // true = panggil petugas azan & panggil pegawai setelah azan
  PANGGIL_MENIT: [5, 1],                 // dipanggil 5 menit & 1 menit sebelum azan
  PANGGIL_ULANG: 3,                      // panggilan petugas azan diulang berapa kali (5 mnt & 1 mnt sebelum azan)
  PANGGIL_GAP_SEC: 2,                    // jeda (detik) antar pengulangan panggilan petugas
  PANGGIL_FOLDER: 'assets/audio/panggilan/',   // folder audio nama petugas dan "panggilan pegawai"
  PANGGIL_EXT: ['mp3', 'm4a', 'wav', 'ogg', 'aac', 'mp4'],  // ekstensi yang dicoba berurutan (otomatis mengingat yang berhasil)
  PANGGIL_PEGAWAI_FILE: ['panggilan pegawai', 'panggilan_pegawai'],  // audio panggilan pegawai (tanpa ekstensi)
  PANGGIL_PEGAWAI_DELAY_SEC: 3,          // jeda (detik) setelah azan selesai sebelum panggilan pegawai diputar
  PANGGIL_VOLUME: 1.0,                   // 0.0 - 1.0
  PANGGIL_LATE_TOL_SEC: 60,              // lewat dari ini dari jadwal panggilan -> panggilan dilewati
  PANGGIL_MAX_SEC: 90,                   // batas aman (detik) satu audio panggilan

  /* --- PENGUMUMAN SUARA (pagi & sore), file .m4a --- */
  PENGUMUMAN_ENABLED: true,
  PENGUMUMAN_FOLDER: 'assets/audio/pengumuman/',   // folder audio pagi & sore
  PENGUMUMAN_EXT: ['m4a', 'mp3', 'wav', 'ogg', 'aac', 'mp4'],
  PENGUMUMAN_GAP_SEC: 1.5,        // jeda antar pengulangan (detik)
  PENGUMUMAN_LATE_TOL_SEC: 60,    // halaman baru dibuka lewat dari ini setelah jamnya -> dilewati
  PENGUMUMAN_EXPIRE_SEC: 300,     // bila antre, batal jika lewat dari ini
  PENGUMUMAN_MAX_SEC: 120,        // batas aman satu kali putar
  PENGUMUMAN: [                   // hari: 0=Minggu ... 6=Sabtu (ganti [1,2,3,4,5] bila hanya Senin-Jumat)
    { id: 'pagi', jam: '10:00', ulang: 3, files: ['pagi', 'Pagi', 'PAGI'], hari: [0,1,2,3,4,5,6] },
    { id: 'sore', jam: '15:30', ulang: 4, files: ['sore', 'Sore', 'SORE'], hari: [0,1,2,3,4,5,6] }
  ],

  /* --- Tombol volume --- */
  VOLUME_UI_VISIBLE: false,       // false = disembunyikan (tekan V untuk memunculkan sebentar)
  VOLUME_PANEL_AUTOHIDE_SEC: 10,
  VOLUME_TOAST: true,             // notifikasi kecil saat volume diubah

  /* --- Performa Smart TV --- */
  RAM_MAX_MB: 150,                // Batas total aset yang disimpan di RAM TV (MB). Turunkan bila TV terasa berat.
  FRAME_MS: 33,                  // 33 = ±30 fps (lebih ringan). Ubah ke 16 untuk 60 fps jika TV kuat.

  /* --- Musik latar (SELALU DIULANG / REPEAT, tidak berhenti saat lagu habis) --- */
  MUSIC_BIASA: ['musik.mp3', 'tabola.mp3'],        // Senin-Kamis, Sabtu, Minggu (boleh >1 file, diputar bergantian lalu mengulang dari awal)
  MUSIC_JUMAT: ['musik-jumat.mp3'],  // KHUSUS hari Jumat saja (lagu Arab), diulang terus
  MUSIC_JUMAT_FALLBACK: true,        // true = bila file musik-jumat.mp3 tidak ada, hari Jumat memakai musik.mp3 agar tidak sunyi. false = sunyi.
  MUSIC_WATCHDOG_SEC: 5,             // Cek tiap X detik: bila musik berhenti sendiri (bukan dihentikan pengguna/azan/panggilan/video), nyalakan lagi

  /* --- Teks berjalan di bawah: makin kecil makin lambat --- */
  TICKER_REM_PER_SEC: 5,

  YEAR: 2026,
  FOCUS_CURRENT_MONTH: true,
  AGENDA_VIEW_SEC: 12,
  INFO_VIEW_SEC: 11,
  GALLERY_VIEW_SEC: 15,
  PHOTO_EACH_SEC: 5,
  /* --- Daftar video di slide Tayangan Video (diputar berurutan, masing-masing sampai selesai) --- */
  VIDEO_LIST: [
    { label: 'VIDEO TAYANGAN UTAMA', files: ['video.mp4'] },
    { label: '5 BUDAYA ORGANISASI',          files: ['video salam.mp4', 'video-salam.mp4', 'video_salam.mp4', 'videosalam.mp4', 'video salam.webm'] },  // ±18 detik; nama file dicoba berurutan
    { label: 'PEGAWAI BERPRESTASI', type: 'image', seconds: 10,   // FOTO: tampil 10 detik (ubah angka 'seconds' bila perlu)
      files: ['pegawai_berprestasi.jpg', 'pegawai-berprestasi.png', 'pegawai berprestasi.png', 'pegawai_berprestasi.png', 'pegawai-berprestasi.jpg', 'pegawai berprestasi.jpg', 'pegawai_berprestasi.jpg', 'pegawai-berprestasi.jpeg', 'pegawai berprestasi.jpeg', 'pegawai-berprestasi.webp'] }
  ],
  VIDEO_SAFETY_SEC: 300,         // Batas aman (detik) total slide video bila video macet / tidak selesai
  VIDEO_MISSING_SEC: 6,          // Bila file video tidak ditemukan: lama pesan ditampilkan sebelum lanjut
  VIDEO_WITH_SOUND: true,
  VIDEO_PAUSE_MUSIC: false,      // false = musik TETAP MAIN saat video tayang
  VOLUME_STEP: 0.05,              // langkah tombol volume (0.1 = 10%)
  SCROLL_SPEED: 0.048,
  MUSIC_VOLUME: 0.05,
  KEPALA_PHOTO: 'kepala.png',
  BPS_LOGO_FILE: 'logo-bps.png'
};

const PHOTO_SLIDES = [
  { src: 'foto1.jpg', title: 'BPS Kuansing Berprestasi — Raih 16 Penghargaan dari BPS Provinsi Riau', desc: 'Pencapaian terbaik se-Provinsi Riau sebagai wujud komitmen kualitas statistik dan kinerja organisasi.' },
  { src: 'foto2.jpg', title: '7 Penghargaan Kategori Terbaik I Tingkat Provinsi Riau', desc: 'Pengelolaan Laporan BMN • SDM & Hukum • Stat. Kesra • Tanaman Pangan & Hortikultura • Neraca Pengeluaran • Manajemen Risiko • Quality Gate' },
  { src: 'foto3.jpg', title: '6 Penghargaan Kategori Terbaik II Tingkat Provinsi Riau', desc: 'Penggunaan Aplikasi BOS • Kependudukan & Ketenagakerjaan • Perkebunan, Peternakan, Perikanan & Kehutanan • Industri & ESDM • Distribusi • Neraca Produksi' },
  { src: 'foto4.jpg', title: '3 Penghargaan Kategori Terbaik III Tingkat Provinsi Riau', desc: 'Satuan Kerja dengan Capaian IKPA Berpredikat Sangat Baik • Statistik Ketahanan Sosial • Statistik Jasa' },
  { src: 'foto5.jpg', title: 'Apresiasi Sinergi & Kolaborasi Untuk Bumi Pacu Jalur', desc: 'Terima kasih kepada seluruh pegawai organik, Mitra BPS, Pemkab Kuantan Singingi, dan masyarakat atas dukungan pelaksanaan tugas BPS.' }
];


/* =====================================================================
   LOKASI FOLDER ASET: di daftar di atas cukup tulis NAMA FILE saja,
   folder ditambahkan otomatis oleh blok ini.
   ===================================================================== */
const ASET = { img: 'assets/images/', vid: 'assets/video/', musik: 'assets/audio/musik/', azan: 'assets/audio/azan/' };
(function () {
  var pre = function (dir) { return function (f) { return dir + f; }; };
  CONFIG.MUSIC_BIASA = CONFIG.MUSIC_BIASA.map(pre(ASET.musik));
  CONFIG.MUSIC_JUMAT = CONFIG.MUSIC_JUMAT.map(pre(ASET.musik));
  CONFIG.AZAN_SOUND_ZUHUR = CONFIG.AZAN_SOUND_ZUHUR.map(pre(ASET.azan));
  CONFIG.AZAN_SOUND_ASHAR = CONFIG.AZAN_SOUND_ASHAR.map(pre(ASET.azan));
  CONFIG.VIDEO_LIST.forEach(function (v) { v.files = v.files.map(pre(v.type === 'image' ? ASET.img : ASET.vid)); });
  PHOTO_SLIDES.forEach(function (s) { s.src = ASET.img + s.src; });
  CONFIG.KEPALA_PHOTO = ASET.img + CONFIG.KEPALA_PHOTO;
  CONFIG.BPS_LOGO_FILE = ASET.img + CONFIG.BPS_LOGO_FILE;
})();
