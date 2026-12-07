/* =====================================================================
   PENGATURAN UTAMA DASHBOARD BPS KABUPATEN KUANTAN SINGINGI
   Edit file ini untuk mengganti URL API, jadwal, audio, video, & foto.
   ===================================================================== */

const CONFIG = {
  /* --- 1. KONEKSI GOOGLE SPREADSHEET --- */
  API_URL: 'https://script.google.com/macros/s/AKfycbyVY3THSTeOxlCW8zlClyTfN-m21Jp3sl_Vu1FEZibyIsuf25Y1iQvY62GX-Jll8NYi/exec',
  SYNC_INTERVAL_SEC: 60,

  AZAN_API_URL: 'https://script.google.com/macros/s/AKfycbyf18hpSQMOhskMPAESDrLYU69j0CdQM4tySGu5UMBd8nJP2wPh3xH-fhusuTLUcQJR/exec',
  AZAN_SYNC_INTERVAL_SEC: 60,

  /* --- 2. IDENTITAS & TAMPILAN UTAMA --- */
  YEAR: 2026,
  FOCUS_CURRENT_MONTH: true,
  KEPALA_PHOTO: 'kepala.png',
  BPS_LOGO_FILE: 'logo-bps.png',

  /* --- 3. DURASI SLIDE & KECEPATAN --- */
  AGENDA_VIEW_SEC: 12,
  INFO_VIEW_SEC: 11,
  GALLERY_VIEW_SEC: 15,
  PHOTO_EACH_SEC: 5,
  AZAN_VIEW_SEC: 14,
  SCROLL_SPEED: 0.048,
  TICKER_REM_PER_SEC: 5, // Makin kecil makin lambat

  /* --- 4. JADWAL SHOLAT & SLIDE AZAN --- */
  LAT: -0.5333,
  LON: 101.55,
  PRAYER_METHOD: 20, // 20 = Kemenag RI (Aladhan API)
  KOTA_LABEL: 'Teluk Kuantan, Kab. Kuantan Singingi',

  AZAN_ALERT_ENABLED: true,
  AZAN_ALERT_MIN: 5,
  AZAN_SOUND_ENABLED: true,
  AZAN_SOUND_ZUHUR: ['AZAN_SOUND_ZUHUR.mp3', 'azan_sound_zuhur.mp3', 'azan.mp3'],
  AZAN_SOUND_ASHAR: ['AZAN_SOUND_ASHAR.mp3', 'azan_sound_ashar.mp3', 'azan.mp3'],
  AZAN_VOLUME: 0.80,
  AZAN_MAX_MIN: 10,
  AZAN_NO_AUDIO_MIN: 4,
  AZAN_LATE_TOL_SEC: 90,
  AZAN_TEST_KEYS: true, // T=Zuhur, Y=Ashar, U=Petugas Zuhur, I=Petugas Ashar, O=Pegawai, Esc=Stop

  /* --- 5. PANGGILAN PETUGAS AZAN & PEGAWAI --- */
  PANGGIL_ENABLED: true,
  PANGGIL_MENIT: [5, 1],
  PANGGIL_ULANG: 3,
  PANGGIL_GAP_SEC: 2,
  PANGGIL_FOLDER: 'assets/audio/panggilan/',
  PANGGIL_EXT: ['mp3', 'm4a', 'wav', 'ogg', 'aac', 'mp4'],
  PANGGIL_PEGAWAI_FILE: ['panggilan pegawai', 'panggilan_pegawai'],
  PANGGIL_PEGAWAI_DELAY_SEC: 3,
  PANGGIL_VOLUME: 1.0,
  PANGGIL_LATE_TOL_SEC: 60,
  PANGGIL_MAX_SEC: 90,

  /* --- 6. PENGUMUMAN SUARA (PAGI & SORE) --- */
  PENGUMUMAN_ENABLED: true,
  PENGUMUMAN_FOLDER: 'assets/audio/pengumuman/',
  PENGUMUMAN_EXT: ['m4a', 'mp3', 'wav', 'ogg', 'aac', 'mp4'],
  PENGUMUMAN_GAP_SEC: 1.5,
  PENGUMUMAN_LATE_TOL_SEC: 60,
  PENGUMUMAN_EXPIRE_SEC: 300,
  PENGUMUMAN_MAX_SEC: 120,
  PENGUMUMAN: [
    // hari: 0=Minggu ... 6=Sabtu (ubah ke [1,2,3,4,5] jika hanya Senin-Jumat)
    { id: 'pagi', jam: '10:00', ulang: 3, files: ['pagi', 'Pagi', 'PAGI'], hari: [0, 1, 2, 3, 4, 5, 6] },
    { id: 'sore', jam: '15:30', ulang: 4, files: ['sore', 'Sore', 'SORE'], hari: [0, 1, 2, 3, 4, 5, 6] }
  ],

  /* --- 7. MUSIK LATAR & KONTROL VOLUME --- */
  MUSIC_BIASA: ['50-cent-baby-by-me-lyrics-ft-ne-yo-128-ytshorts.savetube.me.mp3', 'Addison Rae - Diet Pepsi (Lyrics).mp3', 'Ahmad Abdul - Almere (Official Lyric Visual).mp3', 'ali-gatie-it-s-you-lyrics-128-ytshorts.savetube.me.mp3', 'all-the-stars-128-ytshorts.savetube.me.mp3', 'anyma-x-lisa-bad-angel-lyrics-128-ytshorts.savetube.me.mp3', 'ariana-grande-into-you-lyrics-128-ytshorts.savetube.me.mp3', 'ariana-grande-thank-u-next-official-lyric-video-128-ytshorts.savetube.me.mp3', 'ashe-stop-the-wedding-lyrics-you-don-t-have-to-waste-your-time-and-wear-your-heart-out-128-ytshorts.savetube.me.mp3', 'back-to-friends-sombr-lyrics-128-ytshorts.savetube.me.mp3', 'bang-bang-jessie-j-ft-ariana-grande-nicki-minaj-lyrics-full-lyric-video-128-ytshorts.savetube.me.mp3', 'beautiful-128-ytshorts.savetube.me.mp3', 'berdasanlah.mp3', 'Bertaut [Xh93FL06JwQ].mp3', 'birds-of-a-feather-128-ytshorts.savetube.me.mp3', 'BLACKPINK AS IF ITS YOUR LAST.mp3', 'BLACKPINK JUMP Easy Lyrics.mp3', 'BLACKPINK Playing With Fire Easy Lyrics.mp3', 'blackpink.mp3', 'blue [MHCsrKA9gh8].mp3', 'bondan-prakoso-fade2black-ya-sudahlah-128-ytshorts.savetube.me.mp3', 'bruno-mars-risk-it-all-128-ytshorts.savetube.me.mp3', 'camila-cabello-havana-official-audio-ft-young-thug-128-ytshorts.savetube.me.mp3', 'Charli xcx - Boom Clap (Lyrics).mp3', 'Charlie Puth ft. Meghan Trainor - Marvin Gaye (Lyrics).mp3', 'charlie-puth-ft-meghan-trainor-marvin-gaye-lyrics-128-ytshorts.savetube.me.mp3', 'cukup-ziva-magnolya-lirik-lagu-128-ytshorts.savetube.me.mp3', 'dan-shay-justin-bieber-10000-hours-lyrics-128-ytshorts.savetube.me.mp3', 'david.mp3', 'despacito.mp3', 'di-akhir-perang-nadin-amizah-lirik-lagu-128-ytshorts.savetube.me.mp3', 'die-on-this-hill-128-ytshorts.savetube.me.mp3', 'die-with-a-smile-lyrics-lady-gaga-bruno-mars-128-ytshorts.savetube.me.mp3', 'Diri - Tulus _ Lirik Lagu [AxfH2Sr-IvI].mp3', 'DJ SEKO MANGAN NGANTI NURUT DOWONE DALAN __ DJ KALAH VIRAL TIKTOK TERBARU 2024 [jDStcGHXY_o].mp3', 'djo-end-of-beginning-lyrics-128-ytshorts.savetube.me.mp3', 'double take [WNNBekiq1Mk].mp3', 'Dua Lipa - Training Season (Lyrics).mp3', 'ellie-goulding-hate-me-lyrics-ft-juice-wrld-128-ytshorts.savetube.me.mp3', 'Espresso - Sabrina Carpenter (Lyrics).mp3', 'faris-adam-stecu-stecu-lyrics-128-ytshorts.savetube.me.mp3', 'fifth-harmony-ft-kid-ink-worth-it-lyrics-128-ytshorts.savetube.me.mp3', 'fifth-harmony-work-from-home-lyrics-ft-ty-dolla-ign-128-ytshorts.savetube.me.mp3', 'Fourtwnty - Kursi Goyang OST Ben & Jody (Lyric Video).mp3', 'Gabriela - KATSEYE (Lyrics) Clean Bandit, Bruno Mars.mp3', 'gabriela-128-ytshorts.savetube.me.mp3', 'ghea-indrawari-1000x-official-visualizer-128-ytshorts.savetube.me.mp3', 'glass-animals-heat-waves-128-ytshorts.savetube.me.mp3', 'Hindia - everything u are _ Lirik Lagu [n8A2Ar_FU5s].mp3', 'hongkong.mp3', 'Idgitaf - Takut (Official Lyric Video) [VJ1wfhlyWBw].mp3', 'jeni.mp3', 'juicy-luicy-lantas-lirik-lagu-128-ytshorts.savetube.me.mp3', 'juicy-luicy-tampar-lirik-lagu-128-ytshorts.savetube.me.mp3', 'Justin Bieber - Love Yourself (Lyrics) Maroon 5, Charlie Puth,... (Mix Lyrics).mp3', 'justin-bieber-company-lyrics-128-ytshorts.savetube.me.mp3', 'justin-bieber-intentions-ft-quavo-lyrics-official-lyric-video-128-ytshorts.savetube.me.mp3', 'justin-bieber-never-say-never-lyrics-ft-jaden-128-ytshorts.savetube.me.mp3', 'justin-bieber-nicki-minaj-beauty-and-a-beat-lyrics-128-ytshorts.savetube.me.mp3', 'keisya-levronka-tak-ingin-usai-official-lyric-video-128-ytshorts.savetube.me.mp3', 'Kiss It Better [np30lwvSoPY].mp3', 'Kota - Dere (Lirik Lagu) [K4NiszF-V-A].mp3', 'lisa-anitta-rema-goals-easy-lyrics-fifa-world-cup-128-ytshorts.savetube.me.mp3', 'lisa-born-again-feat-doja-cat-raye-lyrics-128-ytshorts.savetube.me.mp3', 'lisa-sawadika-easy-lyrics-128-ytshorts.savetube.me.mp3', 'lisa.mp3', 'little-mix-woman-like-me-lyrics-ft-nicki-minaj-128-ytshorts.savetube.me.mp3', 'location.mp3', 'Luke Chiang - Shouldn\'t Be (Lyrics) [jfDu6KZ9O4w].mp3', 'lyodra-tak-dianggap-lirik-lagu-128-ytshorts.savetube.me.mp3', 'madison-beer-reckless-lirik-terjemahan-128-ytshorts.savetube.me.mp3', 'mangu.mp3', 'mati-matian-mahalini-lirik-lagu-128-ytshorts.savetube.me.mp3', 'Monokrom - Tulus _ Lirik Lagu [zCusMWxX-mw].mp3', 'musik-jumat.mp3', 'Nanti Kita Seperti Ini [V697wAtn6cI].mp3', 'naykilla-mmg-my-mine-gueh-lyrics-128-ytshorts.savetube.me.mp3', 'ne-yo-miss-independent-lyrics-128-ytshorts.savetube.me.mp3', 'negoro.mp3', 'ngapain-repot-toton-caribo-lyrics-128-ytshorts.savetube.me.mp3', 'ngga-dulu-akbar-chalay-feat-ciloqciliq-zynakal-lyrics-128-ytshorts.savetube.me.mp3', 'niki-oceans-engines-official-lyric-video-128-ytshorts.savetube.me.mp3', 'olivia-rodrigo-drop-dead-lyrics-128-ytshorts.savetube.me.mp3', 'olivia-rodrigo-traitor-lyrics-128-ytshorts.savetube.me.mp3', 'One Call Away - Charlie Puth (Lyrics).mp3', 'Perunggu - 33x (Lirik Lagu) Ini Hanya Sementara, Bukan Ujung dari Rencana.mp3', 'raim.mp3', 'ravyn-lenae-love-me-not-128-ytshorts.savetube.me.mp3', 'redfoo-new-thang-skezzphonic-remix-lyrics-128-ytshorts.savetube.me.mp3', 'ROSE Bruno Mars APT.mp3', 'Rose number one girl.mp3', 'rose-3am-lyrics-128-ytshorts.savetube.me.mp3', 'rose-drinks-or-coffee-lyrics-128-ytshorts.savetube.me.mp3', 'rose-gameboy-lyrics-128-ytshorts.savetube.me.mp3', 'Rumah ke Rumah - Hindia _ Lirik Lagu [YUrJebGYMEE].mp3', 'Runtuh - Feby Putri feat. Fiersa Besari (Official Visualizer) [YrtS8MESh0I].mp3', 'ruth-b-dandelions-lirik-terjemahan-indonesia-128-ytshorts.savetube.me.mp3', 'sabrina-carpenter-nonsense-lyrics-128-ytshorts.savetube.me.mp3', 'sam-smith-normani-dancing-with-a-stranger-lyrics-128-ytshorts.savetube.me.mp3', 'sedia aku.mp3', 'shakira-burna-boy-dai-dai-terjemahan-indonesia-128-ytshorts.savetube.me.mp3', 'show-me-love-with-tyla-128-ytshorts.savetube.me.mp3', 'Side To Side - Ariana Grande (Lyrics) DJ Snake, Clean Bandit, Charlie Puth.mp3', 'sisa-rasa-rizky-febian-lirik-lagu-128-ytshorts.savetube.me.mp3', 'sunflower-post-malone-x-swai-lee-lyrics-128-ytshorts.savetube.me.mp3', 'tabola-bale-silet-open-up-lyrics-lirik-128-ytshorts.savetube.me.mp3', 'tame.mp3', 'taylor-swift-back-to-december-lyrics-128-ytshorts.savetube.me.mp3', 'tehh.mp3', 'The Lantis - Lampu Merah (Official Lyric Video).mp3', 'The Weeknd, JENNIE & Lily Rose Depp - One Of The Girls (Official Audio) [f1r0XZLNlGQ].mp3', 'the-weeknd-ariana-grande-die-for-you-remix-lyric-video-128-ytshorts.savetube.me.mp3', 'tinashe-2-on-lyrics-ft-schoolboy-q-128-ytshorts.savetube.me.mp3', 'troye-sivan-angel-baby-lyrics-128-ytshorts.savetube.me.mp3', 'troye-sivan-strawberry-cigarettes-lyrics-128-ytshorts.savetube.me.mp3', 'tulus.mp3', 'twint.mp3', 'Until I Found You (Em Beihold Version) [kPlSyYtE63M].mp3', 'Untungnya, Hidup Harus Tetap Berjalan [hc-8aB0Dkkw].mp3', 'when-you-gonna-give-it-up-to-me-radio-version-128-ytshorts.savetube.me.mp3', 'Wiz Khalifa - See You Again ft. Charlie Puth.mp3', 'you-ll-be-in-my-heart-128-ytshorts.savetube.me.mp3'],
  MUSIC_JUMAT: ['50-cent-baby-by-me-lyrics-ft-ne-yo-128-ytshorts.savetube.me.mp3', 'Addison Rae - Diet Pepsi (Lyrics).mp3', 'Ahmad Abdul - Almere (Official Lyric Visual).mp3', 'ali-gatie-it-s-you-lyrics-128-ytshorts.savetube.me.mp3', 'all-the-stars-128-ytshorts.savetube.me.mp3', 'anyma-x-lisa-bad-angel-lyrics-128-ytshorts.savetube.me.mp3', 'ariana-grande-into-you-lyrics-128-ytshorts.savetube.me.mp3', 'ariana-grande-thank-u-next-official-lyric-video-128-ytshorts.savetube.me.mp3', 'ashe-stop-the-wedding-lyrics-you-don-t-have-to-waste-your-time-and-wear-your-heart-out-128-ytshorts.savetube.me.mp3', 'back-to-friends-sombr-lyrics-128-ytshorts.savetube.me.mp3', 'bang-bang-jessie-j-ft-ariana-grande-nicki-minaj-lyrics-full-lyric-video-128-ytshorts.savetube.me.mp3', 'beautiful-128-ytshorts.savetube.me.mp3', 'berdasanlah.mp3', 'Bertaut [Xh93FL06JwQ].mp3', 'birds-of-a-feather-128-ytshorts.savetube.me.mp3', 'BLACKPINK AS IF ITS YOUR LAST.mp3', 'BLACKPINK JUMP Easy Lyrics.mp3', 'BLACKPINK Playing With Fire Easy Lyrics.mp3', 'blackpink.mp3', 'blue [MHCsrKA9gh8].mp3', 'bondan-prakoso-fade2black-ya-sudahlah-128-ytshorts.savetube.me.mp3', 'bruno-mars-risk-it-all-128-ytshorts.savetube.me.mp3', 'camila-cabello-havana-official-audio-ft-young-thug-128-ytshorts.savetube.me.mp3', 'Charli xcx - Boom Clap (Lyrics).mp3', 'Charlie Puth ft. Meghan Trainor - Marvin Gaye (Lyrics).mp3', 'charlie-puth-ft-meghan-trainor-marvin-gaye-lyrics-128-ytshorts.savetube.me.mp3', 'cukup-ziva-magnolya-lirik-lagu-128-ytshorts.savetube.me.mp3', 'dan-shay-justin-bieber-10000-hours-lyrics-128-ytshorts.savetube.me.mp3', 'david.mp3', 'despacito.mp3', 'di-akhir-perang-nadin-amizah-lirik-lagu-128-ytshorts.savetube.me.mp3', 'die-on-this-hill-128-ytshorts.savetube.me.mp3', 'die-with-a-smile-lyrics-lady-gaga-bruno-mars-128-ytshorts.savetube.me.mp3', 'Diri - Tulus _ Lirik Lagu [AxfH2Sr-IvI].mp3', 'DJ SEKO MANGAN NGANTI NURUT DOWONE DALAN __ DJ KALAH VIRAL TIKTOK TERBARU 2024 [jDStcGHXY_o].mp3', 'djo-end-of-beginning-lyrics-128-ytshorts.savetube.me.mp3', 'double take [WNNBekiq1Mk].mp3', 'Dua Lipa - Training Season (Lyrics).mp3', 'ellie-goulding-hate-me-lyrics-ft-juice-wrld-128-ytshorts.savetube.me.mp3', 'Espresso - Sabrina Carpenter (Lyrics).mp3', 'faris-adam-stecu-stecu-lyrics-128-ytshorts.savetube.me.mp3', 'fifth-harmony-ft-kid-ink-worth-it-lyrics-128-ytshorts.savetube.me.mp3', 'fifth-harmony-work-from-home-lyrics-ft-ty-dolla-ign-128-ytshorts.savetube.me.mp3', 'Fourtwnty - Kursi Goyang OST Ben & Jody (Lyric Video).mp3', 'Gabriela - KATSEYE (Lyrics) Clean Bandit, Bruno Mars.mp3', 'gabriela-128-ytshorts.savetube.me.mp3', 'ghea-indrawari-1000x-official-visualizer-128-ytshorts.savetube.me.mp3', 'glass-animals-heat-waves-128-ytshorts.savetube.me.mp3', 'Hindia - everything u are _ Lirik Lagu [n8A2Ar_FU5s].mp3', 'hongkong.mp3', 'Idgitaf - Takut (Official Lyric Video) [VJ1wfhlyWBw].mp3', 'jeni.mp3', 'juicy-luicy-lantas-lirik-lagu-128-ytshorts.savetube.me.mp3', 'juicy-luicy-tampar-lirik-lagu-128-ytshorts.savetube.me.mp3', 'Justin Bieber - Love Yourself (Lyrics) Maroon 5, Charlie Puth,... (Mix Lyrics).mp3', 'justin-bieber-company-lyrics-128-ytshorts.savetube.me.mp3', 'justin-bieber-intentions-ft-quavo-lyrics-official-lyric-video-128-ytshorts.savetube.me.mp3', 'justin-bieber-never-say-never-lyrics-ft-jaden-128-ytshorts.savetube.me.mp3', 'justin-bieber-nicki-minaj-beauty-and-a-beat-lyrics-128-ytshorts.savetube.me.mp3', 'keisya-levronka-tak-ingin-usai-official-lyric-video-128-ytshorts.savetube.me.mp3', 'Kiss It Better [np30lwvSoPY].mp3', 'Kota - Dere (Lirik Lagu) [K4NiszF-V-A].mp3', 'lisa-anitta-rema-goals-easy-lyrics-fifa-world-cup-128-ytshorts.savetube.me.mp3', 'lisa-born-again-feat-doja-cat-raye-lyrics-128-ytshorts.savetube.me.mp3', 'lisa-sawadika-easy-lyrics-128-ytshorts.savetube.me.mp3', 'lisa.mp3', 'little-mix-woman-like-me-lyrics-ft-nicki-minaj-128-ytshorts.savetube.me.mp3', 'location.mp3', 'Luke Chiang - Shouldn\'t Be (Lyrics) [jfDu6KZ9O4w].mp3', 'lyodra-tak-dianggap-lirik-lagu-128-ytshorts.savetube.me.mp3', 'madison-beer-reckless-lirik-terjemahan-128-ytshorts.savetube.me.mp3', 'mangu.mp3', 'mati-matian-mahalini-lirik-lagu-128-ytshorts.savetube.me.mp3', 'Monokrom - Tulus _ Lirik Lagu [zCusMWxX-mw].mp3', 'musik-jumat.mp3', 'Nanti Kita Seperti Ini [V697wAtn6cI].mp3', 'naykilla-mmg-my-mine-gueh-lyrics-128-ytshorts.savetube.me.mp3', 'ne-yo-miss-independent-lyrics-128-ytshorts.savetube.me.mp3', 'negoro.mp3', 'ngapain-repot-toton-caribo-lyrics-128-ytshorts.savetube.me.mp3', 'ngga-dulu-akbar-chalay-feat-ciloqciliq-zynakal-lyrics-128-ytshorts.savetube.me.mp3', 'niki-oceans-engines-official-lyric-video-128-ytshorts.savetube.me.mp3', 'olivia-rodrigo-drop-dead-lyrics-128-ytshorts.savetube.me.mp3', 'olivia-rodrigo-traitor-lyrics-128-ytshorts.savetube.me.mp3', 'One Call Away - Charlie Puth (Lyrics).mp3', 'Perunggu - 33x (Lirik Lagu) Ini Hanya Sementara, Bukan Ujung dari Rencana.mp3', 'raim.mp3', 'ravyn-lenae-love-me-not-128-ytshorts.savetube.me.mp3', 'redfoo-new-thang-skezzphonic-remix-lyrics-128-ytshorts.savetube.me.mp3', 'ROSE Bruno Mars APT.mp3', 'Rose number one girl.mp3', 'rose-3am-lyrics-128-ytshorts.savetube.me.mp3', 'rose-drinks-or-coffee-lyrics-128-ytshorts.savetube.me.mp3', 'rose-gameboy-lyrics-128-ytshorts.savetube.me.mp3', 'Rumah ke Rumah - Hindia _ Lirik Lagu [YUrJebGYMEE].mp3', 'Runtuh - Feby Putri feat. Fiersa Besari (Official Visualizer) [YrtS8MESh0I].mp3', 'ruth-b-dandelions-lirik-terjemahan-indonesia-128-ytshorts.savetube.me.mp3', 'sabrina-carpenter-nonsense-lyrics-128-ytshorts.savetube.me.mp3', 'sam-smith-normani-dancing-with-a-stranger-lyrics-128-ytshorts.savetube.me.mp3', 'sedia aku.mp3', 'shakira-burna-boy-dai-dai-terjemahan-indonesia-128-ytshorts.savetube.me.mp3', 'show-me-love-with-tyla-128-ytshorts.savetube.me.mp3', 'Side To Side - Ariana Grande (Lyrics) DJ Snake, Clean Bandit, Charlie Puth.mp3', 'sisa-rasa-rizky-febian-lirik-lagu-128-ytshorts.savetube.me.mp3', 'sunflower-post-malone-x-swai-lee-lyrics-128-ytshorts.savetube.me.mp3', 'tabola-bale-silet-open-up-lyrics-lirik-128-ytshorts.savetube.me.mp3', 'tame.mp3', 'taylor-swift-back-to-december-lyrics-128-ytshorts.savetube.me.mp3', 'tehh.mp3', 'The Lantis - Lampu Merah (Official Lyric Video).mp3', 'The Weeknd, JENNIE & Lily Rose Depp - One Of The Girls (Official Audio) [f1r0XZLNlGQ].mp3', 'the-weeknd-ariana-grande-die-for-you-remix-lyric-video-128-ytshorts.savetube.me.mp3', 'tinashe-2-on-lyrics-ft-schoolboy-q-128-ytshorts.savetube.me.mp3', 'troye-sivan-angel-baby-lyrics-128-ytshorts.savetube.me.mp3', 'troye-sivan-strawberry-cigarettes-lyrics-128-ytshorts.savetube.me.mp3', 'tulus.mp3', 'twint.mp3', 'Until I Found You (Em Beihold Version) [kPlSyYtE63M].mp3', 'Untungnya, Hidup Harus Tetap Berjalan [hc-8aB0Dkkw].mp3', 'when-you-gonna-give-it-up-to-me-radio-version-128-ytshorts.savetube.me.mp3', 'Wiz Khalifa - See You Again ft. Charlie Puth.mp3', 'you-ll-be-in-my-heart-128-ytshorts.savetube.me.mp3'],
  MUSIC_JUMAT_FALLBACK: true,
  MUSIC_HARI: {},
  MUSIC_VOLUME_HARI: {},   // volume musik latar khusus per hari. Hari lain memakai MUSIC_VOLUME.
  MUSIC_WATCHDOG_SEC: 5,
  MUSIC_VOLUME: 0.10,
  VOLUME_STEP: 0.05,
  VOLUME_UI_VISIBLE: false, // Tekan V untuk memunculkan sementara
  VOLUME_PANEL_AUTOHIDE_SEC: 10,
  VOLUME_TOAST: true,

  /* --- 8. DAFTAR VIDEO & POSTER --- */
  VIDEO_LIST: [
    {
      label: 'VIDEO TAYANGAN UTAMA',
      files: ['video.mp4']
    },
    {
      label: '5 BUDAYA ORGANISASI',
      files: ['video salam.mp4', 'video-salam.mp4', 'video_salam.mp4', 'videosalam.mp4', 'video salam.webm']
    },
    {
      label: 'PEGAWAI BERPRESTASI',
      type: 'image',
      seconds: 10,
      files: [
        'pegawai_berprestasi.jpg', 'pegawai-berprestasi.jpg', 'pegawai berprestasi.jpg',
        'pegawai_berprestasi.png', 'pegawai-berprestasi.png', 'pegawai berprestasi.png',
        'pegawai-berprestasi.jpeg', 'pegawai berprestasi.jpeg', 'pegawai-berprestasi.webp'
      ]
    }
  ],
  VIDEO_SAFETY_SEC: 300,
  VIDEO_MISSING_SEC: 6,
  VIDEO_WITH_SOUND: true,
  VIDEO_PAUSE_MUSIC: false,

  /* --- 9. PERFORMA SMART TV --- */
  RAM_MAX_MB: 150,
  FRAME_MS: 33 // 33 = ±30 fps (ringan), 16 = 60 fps
};

/* =====================================================================
   SLIDE GALERI FOTO PENGHARGAAN
   ===================================================================== */
const PHOTO_SLIDES = [
  {
    src: 'foto1.jpg',
    title: 'BPS Kuansing Berprestasi — Raih 16 Penghargaan dari BPS Provinsi Riau',
    desc: 'Pencapaian terbaik se-Provinsi Riau sebagai wujud komitmen kualitas statistik dan kinerja organisasi.'
  },
  {
    src: 'foto2.jpg',
    title: '7 Penghargaan Kategori Terbaik I Tingkat Provinsi Riau',
    desc: 'Pengelolaan Laporan BMN • SDM & Hukum • Stat. Kesra • Tanaman Pangan & Hortikultura • Neraca Pengeluaran • Manajemen Risiko • Quality Gate'
  },
  {
    src: 'foto3.jpg',
    title: '6 Penghargaan Kategori Terbaik II Tingkat Provinsi Riau',
    desc: 'Penggunaan Aplikasi BOS • Kependudukan & Ketenagakerjaan • Perkebunan, Peternakan, Perikanan & Kehutanan • Industri & ESDM • Distribusi • Neraca Produksi'
  },
  {
    src: 'foto4.jpg',
    title: '3 Penghargaan Kategori Terbaik III Tingkat Provinsi Riau',
    desc: 'Satuan Kerja dengan Capaian IKPA Berpredikat Sangat Baik • Statistik Ketahanan Sosial • Statistik Jasa'
  },
  {
    src: 'foto5.jpg',
    title: 'Apresiasi Sinergi & Kolaborasi Untuk Bumi Pacu Jalur',
    desc: 'Terima kasih kepada seluruh pegawai organik, Mitra BPS, Pemkab Kuantan Singingi, dan masyarakat atas dukungan pelaksanaan tugas BPS.'
  }
];

/* =====================================================================
   OTOMATISASI PATH FOLDER ASET (Jangan diubah kecuali struktur folder berubah)
   ===================================================================== */
const ASET = {
  img: 'assets/images/',
  vid: 'assets/video/',
  musik: 'assets/audio/musik/',
  azan: 'assets/audio/azan/'
};

(function () {
  var pre = function (dir) { return function (f) { return dir + f; }; };
  CONFIG.MUSIC_BIASA = CONFIG.MUSIC_BIASA.map(pre(ASET.musik));
  CONFIG.MUSIC_JUMAT = CONFIG.MUSIC_JUMAT.map(pre(ASET.musik));
  Object.keys(CONFIG.MUSIC_HARI || {}).forEach(function (k) { CONFIG.MUSIC_HARI[k] = CONFIG.MUSIC_HARI[k].map(pre(ASET.musik)); });
  CONFIG.AZAN_SOUND_ZUHUR = CONFIG.AZAN_SOUND_ZUHUR.map(pre(ASET.azan));
  CONFIG.AZAN_SOUND_ASHAR = CONFIG.AZAN_SOUND_ASHAR.map(pre(ASET.azan));
  CONFIG.VIDEO_LIST.forEach(function (v) {
    v.files = v.files.map(pre(v.type === 'image' ? ASET.img : ASET.vid));
  });
  PHOTO_SLIDES.forEach(function (s) { s.src = ASET.img + s.src; });
  CONFIG.KEPALA_PHOTO = ASET.img + CONFIG.KEPALA_PHOTO;
  CONFIG.BPS_LOGO_FILE = ASET.img + CONFIG.BPS_LOGO_FILE;
})();