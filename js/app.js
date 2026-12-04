/* LOGIKA PROGRAM: biasanya tidak perlu diubah */
(function loadCustomBpsLogo() {
  if (!CONFIG.BPS_LOGO_FILE) return;
  const img = new Image();
  img.onload = () => {
    const box = document.getElementById('bpsLogoBox');
    if (box) { box.innerHTML = ''; box.appendChild(img); }
  };
  img.src = CONFIG.BPS_LOGO_FILE;
})();

const $ = id => document.getElementById(id);
const mq = window.matchMedia ? window.matchMedia('(max-width:900px),(max-height:500px)') : { matches: false };
let wasPausedLoop = false, touchT = null;

/* =====================================================================
   SIMPAN SEMUA ASET KE RAM: setelah termuat, TV tidak butuh internet lagi untuk memutar
   (foto, video, musik, azan, panggilan petugas, panggilan pegawai, pengumuman)
   ===================================================================== */
const RAM = {}, RAM_MISS = {};
let ramBytes = 0, ramBusy = false, ramFail = 0, ramSig = '';
const rk = u => { try { return decodeURI(u); } catch (e) { return u; } };
const ram = u => RAM[rk(u)] || u;
async function ramGet(path) {
  const k = rk(path);
  if (RAM[k]) return true;
  if (RAM_MISS[k] || ramBytes > (CONFIG.RAM_MAX_MB || 150) * 1048576) return false;
  try {
    const res = await fetch(encodeURI(k));
    if (!res.ok) { if (res.status === 404) RAM_MISS[k] = 1; return false; }
    if (/text\/html/i.test(res.headers.get('content-type') || '')) { RAM_MISS[k] = 1; return false; }
    const b = await res.blob();
    RAM[k] = URL.createObjectURL(b);
    ramBytes += b.size;
    return true;
  } catch (e) { ramFail++; return false; }
}
function ramNewer(c) {
  const p = c.list[c.idx], u = p && RAM[rk(p)];
  return !!u && azanAudio.getAttribute('src') !== u;
}
/* daftar aset berurutan menurut prioritas: [nama, [alternatif file]] (berhenti di alternatif pertama yang ada) */
function ramPlan() {
  const P = [], add = (label, alts) => P.push([label, alts.filter(Boolean)]);
  add('azan Zuhur', asList(CONFIG.AZAN_SOUND_ZUHUR));
  add('azan Ashar', asList(CONFIG.AZAN_SOUND_ASHAR));
  const names = {};
  Object.keys(AZAN_DATA).forEach(d => ['zuhur', 'ashar'].forEach(k => {
    const nm = AZAN_DATA[d] && AZAN_DATA[d][k];
    if (nm) names[String(nm).trim().toLowerCase()] = String(nm).trim();
  }));
  Object.keys(names).forEach(k => add('suara ' + names[k], buildCands(nameBases(names[k]))));
  add('panggilan pegawai', buildCands(asList(CONFIG.PANGGIL_PEGAWAI_FILE)));
  (CONFIG.PENGUMUMAN || []).forEach(a => add('pengumuman ' + a.id,
    buildCands(asList(a.files && a.files.length ? a.files : a.id), asList(CONFIG.PENGUMUMAN_EXT), CONFIG.PENGUMUMAN_FOLDER)));
  todayTracks().forEach(f => add('', [f]));
  document.querySelectorAll('img[src]').forEach(im => {
    const s = im.getAttribute('src');
    if (s && s.indexOf('assets/') === 0) add('', [s]);
  });
  add('', [CONFIG.KEPALA_PHOTO]); add('', [CONFIG.BPS_LOGO_FILE]);
  CONFIG.VIDEO_LIST.forEach(v => add('', asList(v.files)));
  asList(CONFIG.MUSIC_BIASA).concat(asList(CONFIG.MUSIC_JUMAT)).forEach(f => add('', [f]));
  Object.keys(CONFIG.MUSIC_HARI || {}).forEach(k => asList(CONFIG.MUSIC_HARI[k]).forEach(f => add('', [f])));
  return P;
}
function ramSwapImages() {
  document.querySelectorAll('img[src]').forEach(im => {
    const s = im.getAttribute('src'), u = s && RAM[rk(s)];
    if (u && s !== u) im.src = u;
  });
}
/* musik yang sedang berjalan dipindah ke versi RAM tanpa terputus */
function ramSwapMusic() {
  const cur = bgm.getAttribute('src'), u = trackList[trackIdx] && RAM[rk(trackList[trackIdx])];
  if (!cur || !u || cur === u) return;
  const t = bgm.currentTime, was = !bgm.paused;
  bgm.src = u;
  bgm.addEventListener('loadedmetadata', () => {
    try { bgm.currentTime = t; } catch (e) {}
    if (was) bgm.play().catch(() => {});
  }, { once: true });
}
function ramToast(txt) {
  const t = $('volToast'); if (!t) return;
  t.textContent = txt; t.classList.add('on');
  clearTimeout(volToastTimer);
  volToastTimer = setTimeout(() => t.classList.remove('on'), 7000);
}
async function ramRun() {
  if (ramBusy || !window.fetch || !window.URL || !/^https?:$/.test(location.protocol)) return;
  ramBusy = true; ramFail = 0;
  const plan = ramPlan();
  try {
    for (const item of plan) {
      for (const p of item[1]) {
        if (RAM[rk(p)]) break;
        if (await ramGet(p)) break;
        if (ramFail) throw new Error('net');
      }
    }
  } catch (e) {}
  ramBusy = false;
  ramSwapImages(); ramSwapMusic();
  if (ramFail) return;                                   /* internet putus: diulang otomatis */
  const miss = plan.filter(x => x[0] && !x[1].some(p => RAM[rk(p)])).map(x => x[0]);
  const sig = Math.round(ramBytes / 1048576) + '|' + miss.join(',');
  if (sig === ramSig) return;
  ramSig = sig;
  ramToast(miss.length ? '⚠️ File audio belum ada: ' + miss.join(', ')
                       : '✅ Semua aset tersimpan di RAM · ' + Math.round(ramBytes / 1048576) + ' MB');
}
/* jadwal sholat 1 bulan penuh disimpan di TV, jadi azan & panggilan tetap tepat waktu walau internet mati */
async function prayerMonthPrefetch() {
  if (!window.fetch || !/^https?:$/.test(location.protocol)) return;
  const now = new Date();
  for (let add = 0; add < 2; add++) {
    const d = new Date(now.getFullYear(), now.getMonth() + add, 1);
    const key = 'prayer_cal_' + d.getFullYear() + '-' + pad2(d.getMonth() + 1);
    if (lsGet(key)) continue;
    try {
      const res = await fetch('https://api.aladhan.com/v1/calendar/' + d.getFullYear() + '/' + (d.getMonth() + 1) +
        '?latitude=' + CONFIG.LAT + '&longitude=' + CONFIG.LON + '&method=' + CONFIG.PRAYER_METHOD + '&timezonestring=Asia/Jakarta');
      const j = await res.json(), c = s => String(s).slice(0, 5);
      j.data.forEach(x => {
        const g = String(x.date.gregorian.date).split('-'), t = x.timings;
        lsSet('prayer_' + g[2] + '-' + g[1] + '-' + g[0], { subuh: c(t.Fajr), zuhur: c(t.Dhuhr), ashar: c(t.Asr), maghrib: c(t.Maghrib), isya: c(t.Isha) });
      });
      lsSet(key, 1);
    } catch (e) {}
  }
}
window.addEventListener('load', () => { setTimeout(ramRun, 1500); setTimeout(prayerMonthPrefetch, 4000); });
setInterval(ramRun, 120000);
setInterval(prayerMonthPrefetch, 6 * 3600 * 1000);
const pad2 = n => String(n).padStart(2, '0');
function lsGet(k){ try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : null; } catch(e){ return null; } }
function lsSet(k,v){ try { localStorage.setItem(k, JSON.stringify(v)); } catch(e){} }

/* Progress bar ringan (transform, bukan width) */
const progEl = $('progBar');
let lastProg = -1;
function setProg(p) {
  p = Math.max(0, Math.min(100, p));
  if (p !== 0 && p !== 100 && Math.abs(p - lastProg) < 0.15) return;
  lastProg = p;
  progEl.style.transform = 'scaleX(' + (p / 100) + ')';
}

/* =====================================================================
   PEMUTAR MUSIK MP3 LOKAL (musik.mp3 / musik-jumat.mp3) — SELALU REPEAT
   ===================================================================== */
const bgm = $('bgmAudio');
const azanAudio = $('azanAudio');
const callAudio = $('callAudio');
let wasMusicPlayingBeforeVideo = false;

/* ---- VOLUME: 1) Musik latar  2) Azan + semua panggilan (disimpan di browser) ---- */
const clamp01 = v => Math.max(0, Math.min(1, v));
function loadVol(key, def) { const v = lsGet(key); return (typeof v === 'number' && isFinite(v)) ? clamp01(v) : clamp01(def); }
let volMusic = loadVol('vol3_musik', CONFIG.MUSIC_VOLUME);
let volAzan  = loadVol('vol2_azan',  CONFIG.AZAN_VOLUME);
let volCall  = loadVol('vol2_call',  CONFIG.PANGGIL_VOLUME);
function pauseMusicForVideo() { return !!(CONFIG.VIDEO_WITH_SOUND && CONFIG.VIDEO_PAUSE_MUSIC); }
function applyVolumes() {
  bgm.volume = volMusic;
  azanAudio.volume = volAzan;
  callAudio.volume = volCall;
  const a = $('volMusicVal'), b = $('volAzanVal'), c = $('volCallVal');
  if (a) a.textContent = Math.round(volMusic * 100) + '%';
  if (b) b.textContent = Math.round(volAzan * 100) + '%';
  if (c) c.textContent = Math.round(volCall * 100) + '%';
}
const VOL_LABEL = { music: '🎵 Musik', azan: '🕌 Azan', call: '📢 Panggilan' };
let volToastTimer = null;
function showVolToast(text) {
  if (!CONFIG.VOLUME_TOAST) return;
  const t = $('volToast'); if (!t) return;
  t.textContent = text; t.classList.add('on');
  clearTimeout(volToastTimer);
  volToastTimer = setTimeout(() => t.classList.remove('on'), 1800);
}
function changeVol(which, dir) {
  const step = CONFIG.VOLUME_STEP || 0.1;
  const nx = v => clamp01(Math.round((v + dir * step) * 100) / 100);
  if (which === 'music') { volMusic = nx(volMusic); lsSet('vol3_musik', volMusic); }
  else if (which === 'call') { volCall = nx(volCall); lsSet('vol2_call', volCall); }
  else { volAzan = nx(volAzan); lsSet('vol2_azan', volAzan); }
  applyVolumes();
  const cur = which === 'music' ? volMusic : (which === 'call' ? volCall : volAzan);
  showVolToast((VOL_LABEL[which] || VOL_LABEL.azan) + ' · ' + Math.round(cur * 100) + '%');
}
function resetVolumes() {
  volMusic = musicDefaultVol(); volAzan = clamp01(CONFIG.AZAN_VOLUME); volCall = clamp01(CONFIG.PANGGIL_VOLUME);
  lsSet('vol3_musik', volMusic); lsSet('vol2_azan', volAzan); lsSet('vol2_call', volCall);
  applyVolumes();
  showVolToast('Volume direset · Musik ' + Math.round(volMusic * 100) + '% · Azan ' + Math.round(volAzan * 100) + '%');
}
let volPanelTimer = null;
function setVolPanel(show) {
  const p = $('volPanel'); if (!p) return;
  p.classList.toggle('show', !!show);
  clearTimeout(volPanelTimer);
  if (show && !CONFIG.VOLUME_UI_VISIBLE && CONFIG.VOLUME_PANEL_AUTOHIDE_SEC > 0)
    volPanelTimer = setTimeout(() => p.classList.remove('show'), CONFIG.VOLUME_PANEL_AUTOHIDE_SEC * 1000);
}
function toggleVolPanel() {
  if (CONFIG.VOLUME_UI_VISIBLE) return;
  const p = $('volPanel'); setVolPanel(!(p && p.classList.contains('show')));
}
setVolPanel(CONFIG.VOLUME_UI_VISIBLE);
applyVolumes();

/* ---- Pilih lagu otomatis: Jumat = lagu Arab (khusus Jumat), hari lain = lagu biasa ---- */
let musicDay = '', trackList = [], trackIdx = 0;
let trackIsFriday = false, fridayFallback = false, musicIntent = false;
let lastWatchdog = 0;
const asList = l => (Array.isArray(l) ? l : [l]).filter(Boolean);
let musicErrs = 0;
bgm.addEventListener('playing', () => { musicErrs = 0; });
/* volume musik latar per hari: MUSIC_VOLUME_HARI di config.js (hari lain memakai MUSIC_VOLUME) */
function musicDefaultVol(d) {
  const v = (CONFIG.MUSIC_VOLUME_HARI || {})[(d || new Date()).getDay()];
  return clamp01(typeof v === 'number' ? v : CONFIG.MUSIC_VOLUME);
}
function shuffleTracks(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = a[i]; a[i] = a[j]; a[j] = tmp;
  }
  return a;
}
function todayTracks(d) {
  const dd = (d || new Date()).getDay(), khusus = CONFIG.MUSIC_HARI && CONFIG.MUSIC_HARI[dd];
  return asList(khusus && khusus.length ? khusus : (dd === 5 ? CONFIG.MUSIC_JUMAT : CONFIG.MUSIC_BIASA));
}
function trackName() { return String(trackList[trackIdx] || 'musik').split('/').pop(); }
function applyMusicForToday() {
  const now = new Date();
  const k = now.getFullYear() + '-' + pad2(now.getMonth() + 1) + '-' + pad2(now.getDate());
  if (k === musicDay) return;
  const wasPlaying = !bgm.paused || musicIntent;
  musicDay = k;
  trackList = shuffleTracks(todayTracks(now));
  volMusic = musicDefaultVol(now); applyVolumes();
  trackIdx = 0;
  trackIsFriday = now.getDay() === 5;
  fridayFallback = false;
  bgm.loop = trackList.length === 1;          /* 1 lagu = loop terus; >1 lagu = bergantian lalu kembali ke lagu pertama */
  if (!trackList.length) { bgm.pause(); bgm.removeAttribute('src'); updateAudioUI('off'); return; }
  bgm.src = ram(trackList[0]);
  if (wasPlaying) playAudio();
}

function updateAudioUI(state) {
  const btn = $('bgmBtn'), lbl = $('bgmLabel');
  btn.classList.remove('playing', 'err');
  if (state === 'playing') { btn.classList.add('playing'); lbl.textContent = trackIsFriday ? 'Musik Jumat' : 'Musik On'; }
  else if (state === 'azan') { lbl.textContent = 'Jeda · Azan'; }
  else if (state === 'call') { lbl.textContent = 'Jeda · Panggilan'; }
  else if (state === 'err') { btn.classList.add('err'); lbl.textContent = trackName() + ' Tdk Ada'; }
  else { lbl.textContent = 'Musik Off'; }
}
function playAudio() {
  if (azanLock || callBusy) return;   /* jangan menimpa suara azan / panggilan */
  musicIntent = true;
  bgm.volume = volMusic;
  bgm.play().then(() => { if (!azanLock && !callBusy) updateAudioUI('playing'); }).catch(() => {
    if (azanLock || callBusy) return;
    if (bgm.error) updateAudioUI('err'); else updateAudioUI('off');
  });
}
function toggleAudio() {
  if (azanLock || callBusy) return;
  if (bgm.paused) playAudio(); else { musicIntent = false; bgm.pause(); updateAudioUI('off'); }
}
bgm.addEventListener('error', () => {
  /* lagu rusak / tidak bisa diputar: lompat ke lagu berikutnya, jangan berhenti */
  if (bgm.getAttribute('src') && trackList.length > 1 && ++musicErrs < trackList.length) {
    trackIdx = (trackIdx + 1) % trackList.length; bgm.src = ram(trackList[trackIdx]);
    if (musicIntent) playAudio();
    return;
  }
  if (!bgm.getAttribute('src')) return;
  /* file lagu Jumat belum ada -> (opsional) pakai lagu biasa agar hari Jumat tidak sunyi */
  if (trackIsFriday && !fridayFallback && CONFIG.MUSIC_JUMAT_FALLBACK && asList(CONFIG.MUSIC_BIASA).length) {
    fridayFallback = true; trackIsFriday = false;
    trackList = asList(CONFIG.MUSIC_BIASA); trackIdx = 0;
    bgm.loop = trackList.length === 1;
    bgm.src = ram(trackList[0]);
    if (musicIntent) playAudio();
    return;
  }
  updateAudioUI('err');
});
/* Saat lagu habis: SELALU diulang (lagu yang sama bila hanya 1 lagu; bila >1 lagu lanjut ke berikutnya lalu kembali ke awal) */
bgm.addEventListener('ended', () => {
  if (trackList.length > 1) {
    trackIdx++;
    if (trackIdx >= trackList.length) {
      const last = trackList[trackList.length - 1];
      trackList = shuffleTracks(trackList);
      if (trackList[0] === last && trackList.length > 1) {
        const tmp = trackList[0]; trackList[0] = trackList[1]; trackList[1] = tmp;
      }
      trackIdx = 0;
    }
    bgm.src = ram(trackList[trackIdx]);
  } else {
    try { bgm.currentTime = 0; } catch (e) {}
  }
  if (azanLock || callBusy) return;
  if (view === 5 && pauseMusicForVideo()) return;
  playAudio();
});
/* Cadangan untuk TV/browser yang mengabaikan atribut loop: pantau sisa waktu lagu */
bgm.addEventListener('timeupdate', () => {
  if (trackList.length === 1 && bgm.duration > 0 && bgm.currentTime >= bgm.duration - 0.15 && !bgm.paused) {
    try { bgm.currentTime = 0; } catch (e) {}
  }
});
/* Watchdog: bila musik berhenti sendiri padahal tidak sedang dijeda oleh pengguna/azan/panggilan/video, nyalakan lagi */
function musicWatchdog() {
  const nowMs = Date.now();
  if (nowMs - lastWatchdog < CONFIG.MUSIC_WATCHDOG_SEC * 1000) return;
  lastWatchdog = nowMs;
  if (!musicIntent || azanLock || callBusy) return;
  if (view === 5 && pauseMusicForVideo()) return;
  if (wasMusicPlayingBeforeVideo) return;
  if (!trackList.length || !bgm.getAttribute('src') || bgm.error) return;
  if (bgm.paused || bgm.ended) playAudio();
}
window.addEventListener('load', () => playAudio());
function unlockFirstGesture(e) {
  document.removeEventListener('pointerdown', unlockFirstGesture);
  document.removeEventListener('keydown', unlockFirstGesture);
  if (e.type === 'keydown' && String(e.key).toLowerCase() === 'a') return;
  if (e.target && e.target.closest && e.target.closest('#bgmBtn')) return;
  if (bgm.paused && (view !== 5 || !pauseMusicForVideo()) && !azanLock && !callBusy) playAudio();
}
document.addEventListener('pointerdown', unlockFirstGesture);
document.addEventListener('keydown', unlockFirstGesture);

/* =====================================================================
   SLIDE 5: GALERI POSTER PENGHARGAAN
   ===================================================================== */
let photoIdx = 0;
let photoTimer = null;

function buildPhotoGallery() {
  const wrap = $('pSlidesWrap'), thumbs = $('pThumbs'), bars = $('pBars');
  if (!wrap) return;
  bars.innerHTML = PHOTO_SLIDES.map(() => '<div class="p-seg"><i></i></div>').join('');
  wrap.innerHTML = PHOTO_SLIDES.map((item, i) => `
    <div class="p-slide ${i === 0 ? 'active' : ''}" id="pslide-${i}">
      <img class="p-main-img" decoding="async" src="${ram(item.src)}" alt="${item.title}" onerror="if(!this.dataset.altExt){this.dataset.altExt='1';this.src=this.src.replace(/\\.png$/i,'.jpg');}">
      <div class="p-caption">
        <div><h3>${item.title}</h3><p>${item.desc}</p></div>
        <div class="p-counter">SLIDE ${i + 1} / ${PHOTO_SLIDES.length}</div>
      </div>
    </div>`).join('');
  thumbs.innerHTML = PHOTO_SLIDES.map((item, i) => `
    <div class="p-thumb ${i === 0 ? 'active' : ''}" onclick="showPhotoSlide(${i}, true)" title="Poster ${i + 1}">
      <img decoding="async" src="${ram(item.src)}" alt="Thumb ${i + 1}" onerror="if(!this.dataset.altExt){this.dataset.altExt='1';this.src=this.src.replace(/\\.png$/i,'.jpg');}">
    </div>`).join('');
}

function showPhotoSlide(idx, resetTimer = false) {
  const total = PHOTO_SLIDES.length;
  if (!total) return;
  const prevIdx = photoIdx;
  photoIdx = ((idx % total) + total) % total;
  const slides = document.querySelectorAll('.p-slide');
  const thumbs = document.querySelectorAll('.p-thumb');
  const segs = document.querySelectorAll('#pBars .p-seg');
  slides.forEach((el, i) => {
    el.classList.remove('active', 'leave');
    if (i === prevIdx && i !== photoIdx) el.classList.add('leave');
    else if (i === photoIdx) el.classList.add('active');
  });
  thumbs.forEach((el, i) => el.classList.toggle('active', i === photoIdx));
  segs.forEach((seg, i) => {
    seg.classList.remove('done', 'run');
    const bar = seg.querySelector('i');
    if (bar) bar.style.transitionDuration = CONFIG.PHOTO_EACH_SEC + 's';
    void seg.offsetWidth;
    if (i < photoIdx) seg.classList.add('done');
    else if (i === photoIdx) seg.classList.add('run');
  });
  if (resetTimer) startPhotoLoop();
}
function startPhotoLoop() {
  stopPhotoLoop();
  showPhotoSlide(0, false);
  photoTimer = setInterval(() => {
    if (!paused && view === 4) showPhotoSlide(photoIdx + 1, false);
  }, CONFIG.PHOTO_EACH_SEC * 1000);
}
function stopPhotoLoop() {
  if (photoTimer) { clearInterval(photoTimer); photoTimer = null; }
}

/* =====================================================================
   SLIDE 6: VIDEO
   ===================================================================== */
const tvVideo = $('tvVideo'), vidPhoto = $('vidPhoto');
let vidRetry = 0, vidIdx = 0, vidCand = 0, vidActive = false, vidMissTimer = null, vidImgMode = false, vidImgLeft = 0;
const vidItem = i => CONFIG.VIDEO_LIST[i] || {};
const vidSources = i => asList(vidItem(i).files);

/* ===== PRA-UNDUH VIDEO KE MEMORI (anti-macet di jaringan lemah) ===== */
const VIDEO_PREFETCH_MAX_MB = 80;
const VID_BLOB = {}, VID_DONE = {};
let vidStallTimer = null, vidPrefetching = false;
const vidSrc = name => ram(encodeURI(name));
async function prefetchVideos() {
  return;   /* digantikan ramRun */
  if (vidPrefetching || !/^https?:$/.test(location.protocol) || !window.fetch || !window.URL) return;
  vidPrefetching = true;
  try {
    for (const item of CONFIG.VIDEO_LIST) {
      if (item.type === 'image') continue;
      for (const f of asList(item.files)) {
        if (VID_DONE[f]) break;
        const res = await fetch(encodeURI(f));
        if (!res.ok) continue;
        const ct = res.headers.get('content-type') || '';
        if (ct && ct.indexOf('video') !== 0 && ct.indexOf('octet') < 0) continue;
        if ((+res.headers.get('content-length') || 0) > VIDEO_PREFETCH_MAX_MB * 1048576) {
          VID_DONE[f] = 1; try { res.body.cancel(); } catch (e) {} break;
        }
        VID_BLOB[f] = URL.createObjectURL(await res.blob());
        VID_DONE[f] = 1;
        break;
      }
    }
  } catch (e) {}
  vidPrefetching = false;
}
window.addEventListener('load', () => setTimeout(prefetchVideos, 3000));
/* muat poster lebih dulu di latar belakang supaya tidak putih saat slide tampil */
window.addEventListener('load', () => setTimeout(() => {
  CONFIG.VIDEO_LIST.forEach(v => { if (v.type === 'image') new Image().src = encodeURI(asList(v.files)[0]); });
}, 2000));
setInterval(prefetchVideos, 180000);
function armVidStall() {
  clearTimeout(vidStallTimer);
  vidStallTimer = setTimeout(() => { if (vidActive && !vidImgMode) nextVideo(); }, 25000);
}
tvVideo.addEventListener('waiting', armVidStall);
tvVideo.addEventListener('playing', () => clearTimeout(vidStallTimer));

function loadVideo(i) {
  vidIdx = i; vidCand = 0; vidRetry = 0; clearTimeout(vidStallTimer);
  clearTimeout(vidMissTimer);
  const item = vidItem(i), n = CONFIG.VIDEO_LIST.length;
  vidImgMode = item.type === 'image';
  $('vidBadgeText').textContent = item.label + (n > 1 ? ' · ' + (i + 1) + '/' + n : '');
  $('vidFallback').style.display = 'none';
  if (vidImgMode) {
    /* ITEM FOTO: video dihentikan, foto tampil beberapa detik, musik latar menyala lagi */
    tvVideo.pause(); tvVideo.removeAttribute('src');
    try { tvVideo.load(); } catch (e) {}
    tvVideo.style.display = 'none';
    vidPhoto.style.display = 'none';
    vidImgLeft = (item.seconds || 10) * 1000;
    vidPhoto.src = ram(encodeURI(vidSources(i)[0]));
    if (CONFIG.VIDEO_WITH_SOUND && wasMusicPlayingBeforeVideo && !callBusy && !azanLock) playAudio();
  } else {
    /* ITEM VIDEO: foto disembunyikan, musik latar dijeda agar suara video terdengar */
    vidPhoto.style.display = 'none'; vidPhoto.removeAttribute('src');
    tvVideo.style.display = 'block';
    if (CONFIG.VIDEO_WITH_SOUND && wasMusicPlayingBeforeVideo && !bgm.paused) { bgm.pause(); updateAudioUI(callBusy ? 'call' : 'off'); }
    tvVideo.muted = CONFIG.VIDEO_WITH_SOUND ? !!callBusy : true;
    tvVideo.src = vidSrc(vidSources(i)[0]); armVidStall();
    playVideoEl();
  }
}
function playVideoEl() {
  tvVideo.play().catch(err => {
    const nm = err && err.name;
    if (nm === 'AbortError' || nm === 'NotSupportedError') return;   /* ditangani event error / pergantian file */
    tvVideo.muted = true; tvVideo.play().catch(() => {});
  });
}
function nextVideo() {
  if (!vidActive) return;
  if (vidIdx + 1 < CONFIG.VIDEO_LIST.length) loadVideo(vidIdx + 1);
  else finishVideos();
}
function finishVideos() {
  vidActive = false;
  clearTimeout(vidMissTimer);
  if (view === 5 && !azanLock) advanceCycle();
}
function showMissing(list) {
  const isImg = vidImgMode;
  $('vidFbTitle').textContent = (isImg ? 'File Foto Belum Ditemukan (' : 'File Video Belum Ditemukan (') + list[0] + ')';
  $('vidFbName').textContent = list[0];
  $('vidFallback').style.display = 'flex';
  if (isImg) vidImgLeft = 1e9;                    /* jangan lanjut dulu: pesan tampil sebentar */
  clearTimeout(vidMissTimer);
  vidMissTimer = setTimeout(nextVideo, CONFIG.VIDEO_MISSING_SEC * 1000);
}
tvVideo.addEventListener('ended', () => { if (vidActive && !vidImgMode) nextVideo(); });
tvVideo.addEventListener('error', () => {
  if (!vidActive || vidImgMode || !tvVideo.getAttribute('src')) return;
  /* jaringan putus sesaat: muat ulang file yang sama (lanjut dari detik terakhir), jangan langsung menyerah */
  if (tvVideo.error && tvVideo.error.code === 2 && vidRetry < 3) {
    vidRetry++;
    const idx = vidIdx, t0 = tvVideo.currentTime, again = vidSrc(vidSources(vidIdx)[vidCand]);
    setTimeout(() => {
      if (!vidActive || vidImgMode || vidIdx !== idx) return;
      tvVideo.src = again;
      tvVideo.addEventListener('loadedmetadata', () => { try { tvVideo.currentTime = t0; } catch (e) {} }, { once: true });
      playVideoEl();
    }, 2000);
    return;
  }
  const list = vidSources(vidIdx);
  vidCand++;
  if (vidCand < list.length) { tvVideo.src = vidSrc(list[vidCand]); playVideoEl(); return; }
  showMissing(list);                              /* semua nama file gagal */
});
tvVideo.addEventListener('loadeddata', () => { $('vidFallback').style.display = 'none'; });
vidPhoto.addEventListener('error', () => {
  if (!vidActive || !vidImgMode || !vidPhoto.getAttribute('src')) return;
  const list = vidSources(vidIdx);
  vidCand++;
  if (vidCand < list.length) { vidPhoto.src = ram(encodeURI(list[vidCand])); return; }
  showMissing(list);
});
vidPhoto.addEventListener('load', () => {
  if (!vidActive || !vidImgMode) return;
  vidPhoto.style.display = 'block';
  $('vidFallback').style.display = 'none';
  clearTimeout(vidMissTimer);
  vidImgLeft = (vidItem(vidIdx).seconds || 10) * 1000;   /* hitung durasi tayang foto sejak foto tampil */
});

function startSlideVideo() {
  if (!tvVideo) return;
  if (pauseMusicForVideo()) {
    wasMusicPlayingBeforeVideo = !bgm.paused;
    if (callBusy && callMusicWas) { wasMusicPlayingBeforeVideo = true; callMusicWas = false; }
    if (wasMusicPlayingBeforeVideo) { bgm.pause(); updateAudioUI(callBusy ? 'call' : 'off'); }
  }
  vidActive = true;
  loadVideo(0);
}
function stopSlideVideo() {
  clearTimeout(vidStallTimer);
  if (!tvVideo) return;
  vidActive = false;
  clearTimeout(vidMissTimer);
  tvVideo.pause();
  if (wasMusicPlayingBeforeVideo) {
    wasMusicPlayingBeforeVideo = false;
    if (callBusy) callMusicWas = true; else playAudio();
  }
}

/* =====================================================================
   SLIDE 7: PETUGAS AZAN + JADWAL SHOLAT OTOMATIS
   ===================================================================== */
const PRAYERS = [['subuh','Subuh'],['zuhur','Zuhur'],['ashar','Ashar'],['maghrib','Maghrib'],['isya','Isya']];
/* Cadangan (perkiraan) bila internet mati & belum ada cache. Alert otomatis TIDAK dijalankan memakai data ini. */
const FALLBACK_TIMES = { subuh:'04:40', zuhur:'12:02', ashar:'15:14', maghrib:'18:09', isya:'19:19' };
const ALERT_MS = () => CONFIG.AZAN_ALERT_MIN * 60000;

let AZAN_DATA = Object.assign({}, AZAN_FALLBACK, lsGet('azan_data') || {});
let azanSyncMsg = CONFIG.AZAN_API_URL ? 'Petugas: menghubungkan Spreadsheet…' : 'Petugas: data lokal (Spreadsheet belum dihubungkan)';
let prayerToday = null, prayerOK = false, prayerDay = '', prayerLoading = false, prayerRetry = 0;
let azanLock = null, musicBeforeAzan = false;
const azanDone = {};      /* sudah dipicu */
const azanFinished = {};  /* sudah selesai */
let azanAudioState = 'idle';

/* ---------- Variabel panggilan (petugas azan & pegawai) ---------- */
let callBusy = false, callQueue = [], callCands = [], callIdx = 0;
let callMusicWas = false, callTimer = null, callGoodExt = '';
let callRepeatLeft = 0, callGapTimer = null, callGap = 1.5, callTrackExt = true, callMax = 90;
const callDone = {};      /* panggilan terjadwal yang sudah dipicu */

const ymd = d => d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
const hhmm = d => pad2(d.getHours()) + ':' + pad2(d.getMinutes());
function toDates(obj, base) {
  const out = {};
  PRAYERS.forEach(([k]) => {
    const [h, m] = String(obj[k]).split(':').map(Number);
    out[k] = new Date(base.getFullYear(), base.getMonth(), base.getDate(), h, m, 0, 0);
  });
  return out;
}
function fmtCd(ms) {
  const s = Math.max(0, Math.floor(ms / 1000));
  return pad2(Math.floor(s / 3600)) + ':' + pad2(Math.floor((s % 3600) / 60)) + ':' + pad2(s % 60);
}

async function fetchPrayerFor(date) {
  const key = 'prayer_' + ymd(date);
  const cached = lsGet(key);
  if (cached) return cached;
  const url = `https://api.aladhan.com/v1/timings/${pad2(date.getDate())}-${pad2(date.getMonth() + 1)}-${date.getFullYear()}` +
              `?latitude=${CONFIG.LAT}&longitude=${CONFIG.LON}&method=${CONFIG.PRAYER_METHOD}&timezonestring=Asia/Jakarta`;
  const res = await fetch(url);
  const j = await res.json();
  const t = j.data.timings;
  const c = s => String(s).slice(0, 5);
  const obj = { subuh: c(t.Fajr), zuhur: c(t.Dhuhr), ashar: c(t.Asr), maghrib: c(t.Maghrib), isya: c(t.Isha) };
  lsSet(key, obj);
  return obj;
}

async function loadPrayer() {
  if (prayerLoading) return;
  prayerLoading = true;
  const now = new Date();
  const dayKey = ymd(now);
  try {
    const s = await fetchPrayerFor(now);
    prayerToday = toDates(s, now);
    prayerOK = true;
  } catch (e) {
    if (!prayerToday || prayerDay !== dayKey) prayerToday = toDates(FALLBACK_TIMES, now);
    prayerOK = false;
    prayerRetry = Date.now() + 300000;
  }
  prayerDay = dayKey;
  prayerLoading = false;
  if (view === 6) renderAzan(new Date());
}

/* ---------- DOM slide azan ---------- */
function buildAzanDOM() {
  const meta = { zuhur: ['☀️', 'AZAN ZUHUR'], ashar: ['🌤️', 'AZAN ASHAR'] };
  $('azGrid').innerHTML = ['zuhur', 'ashar'].map(p => `
    <div class="az-card st-before" id="az-${p}">
      ${p === 'zuhur' ? "<svg class=\"neon-frame-svg\" preserveAspectRatio=\"none\" stroke=\"#3F9F47\" stroke-width=\"4\" stroke-linejoin=\"round\" stroke-linecap=\"round\" viewBox=\"0 0 108 108\" fill=\"none\" xmlns=\"http://www.w3.org/2000/svg\" aria-hidden=\"true\"><path vector-effect=\"non-scaling-stroke\" d=\"M7.84999 4.52304C10.4167 4.87174 12.9833 4.7961 15.55 4.29611C18.1167 3.79612 20.6833 3.77393 23.25 4.22954C25.8167 4.68515 28.3833 4.63313 30.95 4.07349C33.5167 3.51385 36.0833 3.30905 38.65 3.45907C41.2167 3.6091 43.7833 3.64025 46.35 3.55252C48.9167 3.46479 51.4833 3.72872 54.05 4.34432C56.6167 4.95992 59.1833 5.05995 61.75 4.64441C64.3167 4.22888 66.8833 3.95074 69.45 3.81001C72.0167 3.66928 74.5833 3.51867 77.15 3.35817C79.7167 3.19768 82.2833 3.08289 84.85 3.0138C87.4166 2.94472 89.9833 3.10282 92.55 3.48811C95.1167 3.8734 97.5238 4.0717 99.7714 4.08301C102.019 4.09432 103.173 5.38331 103.232 7.94997C103.292 10.5166 103.67 13.0833 104.365 15.65C105.06 18.2166 105.138 20.7833 104.597 23.35C104.057 25.9166 103.853 28.4833 103.984 31.05C104.115 33.6166 103.921 36.1833 103.402 38.75C102.883 41.3166 102.633 43.8833 102.652 46.45C102.671 49.0166 102.93 51.5833 103.427 54.15C103.924 56.7166 104.256 59.2833 104.424 61.85C104.592 64.4166 104.434 66.9833 103.95 69.5499C103.466 72.1166 103.173 74.6833 103.071 77.2499C102.968 79.8166 103.161 82.3833 103.649 84.9499C104.137 87.5166 104.182 90.0833 103.785 92.6499C103.388 95.2166 103.291 97.854 103.494 100.562C103.698 103.27 102.517 104.445 99.95 104.088C97.3834 103.73 94.8167 103.807 92.25 104.318C89.6834 104.83 87.1167 104.777 84.55 104.159C81.9834 103.541 79.4167 103.494 76.8501 104.017C74.2834 104.54 71.7167 104.474 69.1501 103.82C66.5834 103.165 64.0167 102.893 61.4501 103.003C58.8834 103.114 56.3167 103.442 53.7501 103.989C51.1834 104.536 48.6167 104.517 46.0501 103.933C43.4834 103.348 40.9167 103.085 38.3501 103.144C35.7834 103.202 33.2167 103.585 30.65 104.292C28.0834 104.999 25.5167 104.974 22.95 104.217C20.3834 103.46 17.8167 103.267 15.25 103.638C12.6834 104.009 10.049 104.112 7.3471 103.947C4.64516 103.782 3.21816 102.417 3.06612 99.85C2.91407 97.2833 3.27189 94.7166 4.13956 92.15C5.00724 89.5833 5.22889 87.0166 4.80451 84.45C4.38014 81.8833 4.37256 79.3166 4.78179 76.75C5.19101 74.1833 5.23802 71.6166 4.92281 69.0499C4.60759 66.4833 4.31893 63.9166 4.05682 61.3499C3.7947 58.7833 3.76382 56.2166 3.96416 53.6499C4.1645 51.0832 4.12396 48.5166 3.84252 45.9499C3.56109 43.3832 3.70993 40.8166 4.28905 38.2499C4.86817 35.6832 5.17886 33.1165 5.22111 30.5499C5.26336 27.9832 4.95095 25.4165 4.28387 22.8499C3.61679 20.2832 3.15862 17.7165 2.90935 15.1499C2.66007 12.5832 2.77953 10.0832 3.26771 7.64992C3.7559 5.21663 5.28332 4.17434 7.84999 4.52304Z\"/></svg>" : "<svg class=\"neon-frame-svg\" preserveAspectRatio=\"none\" stroke=\"#FF3636\" stroke-width=\"4\" stroke-linejoin=\"round\" stroke-linecap=\"round\" viewBox=\"0 0 112 113\" fill=\"none\" xmlns=\"http://www.w3.org/2000/svg\" aria-hidden=\"true\"><path vector-effect=\"non-scaling-stroke\" d=\"M5.99995 7.0001H6.09995L10.75 4.97102L15.5 7.11381L20.25 7.65424L25 6.38528L29.75 5.07185L34.5 4.37598L39.25 7.4074L44 7.71973L48.75 9.00461L53.5 7.51571L58.2499 5.1471L63 4.93949L67.75 4.5446L72.5 7.10172L77.2499 5.61113L81.9999 9.29682L86.75 5.8137L91.5 7.16559L96.2499 7.20386L101 7.98377L105.75 5.04723L106.697 11.5001L108.122 16.2501L105.081 21.0001L103.973 25.7501L103.867 30.5001L103.895 35.2501L103.822 40.0001L103.304 44.7501L103.708 49.5001L108.454 54.2501L105.779 59.0001L106.911 63.7501L105.035 68.5001L105.647 73.2501L107.383 78.0001L108.242 82.7501L105.152 87.5001L108.615 92.2501L104.166 97.0001L106.903 101.75L105.494 106.5L101.75 105.427L96.9999 109.341L92.2499 105.701L87.4999 104.923L82.7499 105.233L78 107.709L73.25 107.43L68.5 104.508L63.75 106.291L59 108.664L54.25 105.196L49.5 109.575L44.75 107.241L39.9999 108.489L35.25 106.15L30.5 106.605L25.75 104.843L20.9999 108.664L16.25 106.547L11.5 106.779L6.74995 108.331L4.42624 103L8.16474 98.2501L8.15011 93.5001L5.73984 88.7501L4.98589 84.0001L6.8467 79.2501L5.48534 74.5001L8.23187 69.7501L6.24534 65.0001L4.77584 60.2501L6.44667 55.5001L8.31979 50.7501L5.89976 46.0001L4.09119 41.2501L3.98213 36.5001L3.31506 31.7501L5.71742 27.0001L4.85499 22.2501L5.21783 17.5001L8.43265 12.7501L6.15278 8.00009L5.99995 7.0001Z\"/></svg>"}
      <div class="az-top">
        <div class="az-ico">${meta[p][0]}</div>
        <div><div class="az-pn">${meta[p][1]}</div><div class="az-pt" id="az-${p}-time">--:--<small>WIB</small></div></div>
        <div class="az-chip" id="az-${p}-chip">Menunggu</div>
      </div>
      <div class="az-body">
        <div class="az-rip"><i></i><i></i><i></i></div>
        <div class="az-lock">
          <div class="lock-ico">🔒</div>
          <div>Nama petugas tampil saat waktu azan tiba</div>
          <div class="az-cd" id="az-${p}-cd">--:--:--</div>
        </div>
        <div class="az-reveal">
          <small>PETUGAS ${meta[p][1]}</small>
          <div class="az-name" id="az-${p}-name"></div>
          <div class="az-role" id="az-${p}-role">Muazin hari ini</div>
          <div class="az-wave">${Array.from({length: 22}, (_, i) => `<i style="--d:${i % 11}"></i>`).join('')}</div>
        </div>
      </div>
    </div>`).join('');

  $('azTimes').innerHTML = PRAYERS.map(([k, n]) =>
    `<div class="az-t" id="azt-${k}"><span class="az-t-n">${n}</span><b>--:--</b></div>`).join('');
}

function setAzName(p, text, hasData) {
  const el = $('az-' + p + '-name');
  el.classList.toggle('nodata', !hasData);
  el.innerHTML = hasData
    ? Array.from(text).map((ch, i) => `<span style="--i:${i}">${ch === ' ' ? '&nbsp;' : ch.replace(/&/g,'&amp;').replace(/</g,'&lt;')}</span>`).join('')
    : text;
  $('az-' + p + '-role').style.display = hasData ? '' : 'none';
}

function resetAzanAnim() {
  ['zuhur', 'ashar'].forEach(p => { const c = $('az-' + p); if (c) { c.dataset.nm = ''; c.dataset.st = ''; } });
}

function renderAzan(n) {
  if (!prayerToday) return;
  const entry = AZAN_DATA[ymd(n)] || null;

  /* status tiap waktu sholat */
  const info = {};
  PRAYERS.forEach(([k]) => { info[k] = prayerState(k, n); });

  /* banner */
  const liveKey = PRAYERS.map(x => x[0]).find(k => info[k] === 'live');
  const banner = $('azBanner');
  if (liveKey) {
    const nm = PRAYERS.find(x => x[0] === liveKey)[1];
    banner.classList.add('live');
    $('azBnLabel').textContent = 'WAKTU SHOLAT TELAH TIBA';
    $('azBnTitle').textContent = '🔔 Waktu ' + nm + ' · ' + hhmm(prayerToday[liveKey]) + ' WIB';
    $('azBnCd').textContent = 'SEKARANG';
  } else {
    banner.classList.remove('live');
    let nk = PRAYERS.find(([k]) => info[k] === 'before');
    let target, label;
    if (nk) { target = prayerToday[nk[0]]; label = nk[1]; }
    else { target = new Date(prayerToday.subuh.getTime() + 86400000); label = 'Subuh (besok)'; }
    $('azBnLabel').textContent = 'MENUJU WAKTU SHOLAT BERIKUTNYA';
    $('azBnTitle').textContent = label + ' · ' + hhmm(target) + ' WIB';
    $('azBnCd').textContent = fmtCd(target - n);
  }

  /* kartu Zuhur & Ashar — NAMA PETUGAS SELALU TAMPIL (tidak terkunci) */
  ['zuhur', 'ashar'].forEach(p => {
    const card = $('az-' + p);
    const st = info[p];
    const t = prayerToday[p];
    $('az-' + p + '-time').innerHTML = hhmm(t) + '<small>WIB</small>';
    if (card.dataset.st !== st) {
      card.dataset.st = st;
      card.classList.remove('st-before', 'st-live', 'st-after');
      card.classList.add('st-' + st);
      $('az-' + p + '-chip').textContent = st === 'before' ? 'Menunggu' : (st === 'live' ? '🔔 SEDANG AZAN' : 'Selesai');
    }
    if (st === 'before') {
      $('az-' + p + '-cd').textContent = fmtCd(t - n);
    }
    const nm = entry && entry[p] ? String(entry[p]) : '';
    const sig = nm || '__none__';
    if (card.dataset.nm !== sig) {
      card.dataset.nm = sig;
      if (nm) setAzName(p, nm, true);
      else setAzName(p, 'Belum ada jadwal petugas', false);
    }
  });

  /* deretan waktu sholat */
  PRAYERS.forEach(([k]) => {
    const el = $('azt-' + k);
    el.querySelector('b').textContent = hhmm(prayerToday[k]);
    el.classList.remove('past', 'next', 'live');
    if (info[k] === 'live') el.classList.add('live');
    else if (info[k] === 'after') el.classList.add('past');
  });
  const firstBefore = PRAYERS.find(([k]) => info[k] === 'before');
  if (firstBefore && !liveKey) $('azt-' + firstBefore[0]).classList.add('next');

  $('azStatus').textContent = azanSyncMsg + ' · Jadwal sholat: ' +
    (prayerOK ? 'otomatis (Kemenag RI · Teluk Kuantan)' : 'perkiraan (offline, menunggu internet)') +
    ' · Suara azan: ' + azanSoundText() +
    ' · Panggilan: ' + (CONFIG.PANGGIL_ENABLED ? asList(CONFIG.PANGGIL_MENIT).join(' & ') + ' mnt sebelum azan + pegawai setelah azan' : 'dimatikan');
}

/* ---------- Status tiap waktu sholat ---------- */
function prayerState(k, n) {
  const t = prayerToday[k].getTime();
  const key = ymd(n) + k;
  if (n.getTime() < t) return 'before';
  if (azanLock && azanLock.p === k) return 'live';
  if (azanFinished[key]) return 'after';
  return n.getTime() < t + ALERT_MS() ? 'live' : 'after';
}

/* ---------- Suara azan ---------- */
const AZAN_SOUND_LABEL = {
  idle: 'siap', ready: 'siap', playing: '🔊 sedang diputar', done: 'selesai',
  off: 'dimatikan', missing: '⚠️ file tidak ditemukan', blocked: '⚠️ diblokir browser (klik layar sekali)'
};
let azanCand = { p: '', list: [], idx: 0, ok: false };
function azanSoundList(p) { return asList(p === 'zuhur' ? CONFIG.AZAN_SOUND_ZUHUR : CONFIG.AZAN_SOUND_ASHAR); }
function azanSoundText() {
  if (azanAudioState === 'missing') return '⚠️ file tidak ditemukan (dicari: ' + azanCand.list.join(' / ') + ')';
  return AZAN_SOUND_LABEL[azanAudioState] || azanAudioState;
}
/* Pasang sumber suara; bila nama file pertama tidak ada, otomatis dicoba nama berikutnya */
function setAzanSource(p) {
  if (azanCand.p === p && azanCand.ok && !ramNewer(azanCand)) return true;
  const list = azanSoundList(p);
  azanCand = { p, list, idx: 0, ok: false };
  if (!list.length) return false;
  azanAudio.src = ram(list[0]);
  return true;
}
function tryPlayAzan() {
  azanAudio.play().then(() => { azanAudioState = 'playing'; }).catch(err => {
    if (!azanLock) return;
    const nm = err && err.name;
    if (nm === 'AbortError' || nm === 'NotSupportedError') return;   /* ditangani event error / pergantian nama file */
    azanAudioState = 'blocked';
    azanSilentFallback();
  });
}
azanAudio.addEventListener('loadeddata', () => {
  azanCand.ok = true;
  if (azanAudioState === 'idle' || azanAudioState === 'missing') azanAudioState = 'ready';
});
azanAudio.addEventListener('error', () => {
  if (azanCand.idx + 1 < azanCand.list.length) {       /* coba nama file cadangan */
    azanCand.idx++;
    azanAudio.src = ram(azanCand.list[azanCand.idx]);
    if (azanLock) tryPlayAzan();
    return;
  }
  azanAudioState = 'missing';
  azanSilentFallback();
});
azanAudio.addEventListener('ended', () => { azanAudioState = 'done'; if (azanLock) endAzanLock(); });

function initAzanAudio() {
  azanAudio.volume = volAzan;
  if (!CONFIG.AZAN_SOUND_ENABLED) { azanAudioState = 'off'; return; }
  setAzanSource('zuhur');             /* pra-muat + deteksi file hilang lebih awal */
}
/* Bila suara azan tidak bisa diputar: musik tetap diam sebentar, lalu kembali normal */
function azanSilentFallback() {
  if (!azanLock) return;
  azanLock.until = Math.min(azanLock.until, azanLock.startedAt + CONFIG.AZAN_NO_AUDIO_MIN * 60000);
}
function playAzanSound(p) {
  if (!CONFIG.AZAN_SOUND_ENABLED || !azanSoundList(p).length) { azanAudioState = 'off'; azanSilentFallback(); return; }
  azanAudio.volume = volAzan;
  setAzanSource(p);
  try { azanAudio.currentTime = 0; } catch (e) {}
  tryPlayAzan();
}
function stopAzanSound() {
  try { azanAudio.pause(); azanAudio.currentTime = 0; } catch (e) {}
  if (azanAudioState === 'playing') azanAudioState = 'ready';
}

/* =====================================================================
   PANGGILAN: PETUGAS AZAN (5 & 1 MENIT SEBELUM AZAN) + PANGGILAN PEGAWAI (SETELAH AZAN)
   File audio nama: arif / ikhlas / aldo / zikri / dimas / wahyu  (+ "panggilan pegawai")
   Nama diambil dari Spreadsheet petugas azan, lalu dicocokkan dengan nama file.
   ===================================================================== */
function nameBases(nm) {
  const s = String(nm).trim().toLowerCase();
  const out = [s];
  const noSp = s.replace(/\s+/g, '');
  if (noSp && !out.includes(noSp)) out.push(noSp);
  const f = s.split(/\s+/)[0];
  if (f && !out.includes(f)) out.push(f);
  return out;
}
function buildCands(bases, extsOverride, dir) {
  const exts = asList(extsOverride || CONFIG.PANGGIL_EXT).slice();
  if (!extsOverride && callGoodExt) exts.sort((a, b) => (b === callGoodExt) - (a === callGoodExt));
  const out = [];
  bases.forEach(b => exts.forEach(e => out.push(encodeURI((dir != null ? dir : CONFIG.PANGGIL_FOLDER) + b + '.' + e))));
  return out;
}
function enqueueCall(item) {
  if (!CONFIG.PANGGIL_ENABLED && !item.ann) return;
  callQueue.push(item);
  pumpCall();
}
function pumpCall() {
  if (callBusy || azanLock) return;
  const now = Date.now();
  callQueue = callQueue.filter(x => x.exp > now);
  const i = callQueue.findIndex(x => !x.at || x.at <= now);
  if (i < 0) return;
  startCall(callQueue.splice(i, 1)[0]);
}
function tryPlayCall() {
  callAudio.play().then(() => {
    if (!callTrackExt) return;
    const e = (callCands[callIdx] || '').split('.').pop();
    if (e) callGoodExt = e.toLowerCase();
  }).catch(err => {
    if (!callBusy) return;
    const nm = err && err.name;
    if (nm === 'AbortError' || nm === 'NotSupportedError') return;
    finishCall(true);
  });
}
function armCallTimer() {
  clearTimeout(callTimer);
  callTimer = setTimeout(() => { if (callBusy) finishCall(true); }, callMax * 1000);
}
function startCall(it) {
  callBusy = true;
  callMusicWas = callMusicWas || !bgm.paused;
  if (!bgm.paused) bgm.pause();
  updateAudioUI('call');
  if (view === 5 && tvVideo) tvVideo.muted = true;
  callTrackExt = !it.exts;
  callCands = buildCands(it.bases, it.exts, it.dir);
  callIdx = 0;
  callRepeatLeft = Math.max(1, it.repeat || 1);
  callGap = (it.gap != null ? it.gap : 1.5);
  callMax = it.max || CONFIG.PANGGIL_MAX_SEC;
  if (!callCands.length) { finishCall(true); return; }
  callAudio.volume = volCall;
  callAudio.src = ram(callCands[0]);
  tryPlayCall();
  armCallTimer();
}
function finishCall(resume) {
  if (!callBusy) return;
  callBusy = false;
  clearTimeout(callTimer); clearTimeout(callGapTimer);
  callRepeatLeft = 0;
  try { callAudio.pause(); } catch (e) {}
  callAudio.removeAttribute('src');
  try { callAudio.load(); } catch (e) {}
  if (view === 5 && tvVideo) tvVideo.muted = !CONFIG.VIDEO_WITH_SOUND;
  const m = callMusicWas;
  callMusicWas = false;
  if (!resume) return;
  if (m && (view !== 5 || !pauseMusicForVideo()) && !azanLock) playAudio();
  else if (!azanLock) updateAudioUI(bgm.paused ? 'off' : 'playing');
  setTimeout(pumpCall, 400);
}
callAudio.addEventListener('ended', () => {
  if (!callBusy) return;
  callRepeatLeft--;
  if (callRepeatLeft > 0) {
    clearTimeout(callTimer); clearTimeout(callGapTimer);
    callGapTimer = setTimeout(() => {
      if (!callBusy) return;
      try { callAudio.currentTime = 0; } catch (e) {}
      tryPlayCall();
      armCallTimer();
    }, Math.max(0, callGap) * 1000);
  } else finishCall(true);
});
callAudio.addEventListener('error', () => {
  if (!callBusy || !callAudio.getAttribute('src')) return;
  callIdx++;
  if (callIdx < callCands.length) { callAudio.src = ram(callCands[callIdx]); tryPlayCall(); }
  else finishCall(true);                       /* file tidak ditemukan: lewati diam-diam */
});

/* Jadwalkan panggilan nama petugas: X menit sebelum azan Zuhur & Ashar */
function petugasCallItem(nm, exp) {
  return { bases: nameBases(nm), exp, repeat: Math.max(1, CONFIG.PANGGIL_ULANG || 1), gap: CONFIG.PANGGIL_GAP_SEC };
}
function checkCallAlerts(n) {
  if (!CONFIG.PANGGIL_ENABLED || !prayerOK || !prayerToday) return;
  const entry = AZAN_DATA[ymd(n)];
  if (!entry) return;
  for (const p of ['zuhur', 'ashar']) {
    const nm = entry[p];
    if (!nm) continue;
    const t = prayerToday[p].getTime();
    for (const mnt of asList(CONFIG.PANGGIL_MENIT)) {
      const trg = t - mnt * 60000;
      const key = ymd(n) + p + 'call' + mnt;
      if (callDone[key] || n.getTime() < trg) continue;
      callDone[key] = true;
      if (n.getTime() - trg <= CONFIG.PANGGIL_LATE_TOL_SEC * 1000 && n.getTime() < t) {
        enqueueCall(petugasCallItem(nm, t));
      }
    }
  }
}

/* ---------- PENGUMUMAN SUARA: pagi (10:00, 3x) & sore (15:30, 4x) ---------- */
const annDone = {};
function buildPengumumanItem(a, exp) {
  return {
    ann: true,
    bases: asList(a.files && a.files.length ? a.files : a.id),
    exts: asList(CONFIG.PENGUMUMAN_EXT),
    dir: CONFIG.PENGUMUMAN_FOLDER,
    repeat: Math.max(1, a.ulang || 1),
    gap: CONFIG.PENGUMUMAN_GAP_SEC,
    max: CONFIG.PENGUMUMAN_MAX_SEC,
    exp
  };
}
function checkPengumuman(n) {
  if (!CONFIG.PENGUMUMAN_ENABLED) return;
  for (const a of (CONFIG.PENGUMUMAN || [])) {
    if (!a || !a.jam) continue;
    if (Array.isArray(a.hari) && a.hari.length && !a.hari.includes(n.getDay())) continue;
    const [h, m] = String(a.jam).split(':').map(Number);
    if (!isFinite(h) || !isFinite(m)) continue;
    const t = new Date(n.getFullYear(), n.getMonth(), n.getDate(), h, m, 0, 0).getTime();
    const key = ymd(n) + 'ann' + a.id;
    if (annDone[key] || n.getTime() < t) continue;
    annDone[key] = true;
    if (n.getTime() - t <= CONFIG.PENGUMUMAN_LATE_TOL_SEC * 1000)
      enqueueCall(buildPengumumanItem(a, t + CONFIG.PENGUMUMAN_EXPIRE_SEC * 1000));
  }
}
/* ---------- Alert otomatis saat waktu azan ---------- */
function checkAzanAlert(n) {
  if (!CONFIG.AZAN_ALERT_ENABLED || !prayerOK || !prayerToday) return;
  if (azanLock) {
    if (n.getTime() >= azanLock.until) endAzanLock();
    return;
  }
  for (const p of ['zuhur', 'ashar']) {
    const t = prayerToday[p].getTime();
    const key = ymd(n) + p;
    if (azanDone[key] || n.getTime() < t) continue;
    if (n.getTime() - t <= CONFIG.AZAN_LATE_TOL_SEC * 1000) { startAzanLock(key, p, n); break; }
    azanDone[key] = true; azanFinished[key] = true;   /* terlambat (mis. halaman baru dibuka): lewati */
  }
}
function startAzanLock(key, p, n) {
  azanDone[key] = true;
  /* bila panggilan sedang diputar, hentikan (azan lebih utama) */
  const musicFromCall = callBusy && callMusicWas;
  if (callBusy) finishCall(false);
  /* cegah tabrakan: simpan status musik, hentikan video/galeri via showView */
  musicBeforeAzan = wasMusicPlayingBeforeVideo || !bgm.paused || musicFromCall;
  wasMusicPlayingBeforeVideo = false;
  paused = false;
  azanLock = { key, p, startedAt: n.getTime(), until: n.getTime() + CONFIG.AZAN_MAX_MIN * 60000 };
  bgm.pause(); updateAudioUI('azan');       /* lagu diam selama azan */
  showView(6);
  holdTotal = CONFIG.AZAN_MAX_MIN * 60000;
  holdTimer = holdTotal;
  playAzanSound(p);
}
function releaseAzanLock(holdMusic) {
  if (azanLock) azanFinished[azanLock.key] = true;
  azanLock = null;
  stopAzanSound();
  if (musicBeforeAzan) {
    musicBeforeAzan = false;
    if (holdMusic) callMusicWas = true;       /* musik menunggu sampai panggilan pegawai selesai */
    else playAudio();                         /* azan selesai: lagu hidup lagi */
  } else updateAudioUI(bgm.paused ? 'off' : 'playing');
}
function endAzanLock() {
  const willCall = CONFIG.PANGGIL_ENABLED;
  releaseAzanLock(willCall);
  showView(0);
  /* setelah azan selesai: putar audio "panggilan pegawai" */
  if (willCall) {
    const now = Date.now();
    enqueueCall({
      bases: asList(CONFIG.PANGGIL_PEGAWAI_FILE),
      at: now + CONFIG.PANGGIL_PEGAWAI_DELAY_SEC * 1000,
      exp: now + 300000
    });
  }
}

function azanTick() {
  applyMusicForToday();               /* ganti lagu otomatis saat pergantian hari (mis. Jumat) */
  musicWatchdog();                    /* pastikan musik tetap berulang & tidak berhenti sendiri */
  const n = new Date();
  const k = ymd(n);
  if (prayerDay !== k || (!prayerOK && Date.now() >= prayerRetry && !prayerLoading)) loadPrayer();
  if (!prayerToday) return;
  checkAzanAlert(n);
  checkCallAlerts(n);
  checkPengumuman(n);
  pumpCall();
  if (view === 6) renderAzan(n);
}

async function syncAzan() {
  if (!CONFIG.AZAN_API_URL) return;
  try {
    const res = await fetch(CONFIG.AZAN_API_URL);
    const p = await res.json();
    if (p && p.azan && typeof p.azan === 'object') {
      AZAN_DATA = p.azan;
      lsSet('azan_data', p.azan);
      azanSyncMsg = 'Petugas: terhubung Spreadsheet · update ' +
        new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }).replace('.', ':');
    } else {
      azanSyncMsg = 'Petugas: format data Spreadsheet tidak dikenali';
    }
  } catch (err) {
    console.warn('Gagal sinkronisasi azan:', err);
    azanSyncMsg = 'Petugas: gagal sinkron (menampilkan data terakhir)';
  }
  if (view === 6) renderAzan(new Date());
}

/* =====================================================================
   HELPER KALENDER & DATA MATRIKS
   ===================================================================== */
function daysInMonth(year, m) { return new Date(year, m + 1, 0).getDate(); }
function isRedDay(year, m, d) {
  const w = new Date(year, m, d).getDay();
  const extraLibur = HOLIDAYS_BULAN[m] || [];
  return w === 0 || w === 6 || extraLibur.includes(d);
}
function dow(year, m, d) { return HARI[new Date(year, m, d).getDay()]; }
function getRealNow() {
  const now = new Date();
  if (now.getFullYear() === CONFIG.YEAR) return { m: now.getMonth(), d: now.getDate() };
  return { m: 10, d: 18 };
}
function getAvailableMonths() {
  const keys = Object.keys(DATA_BULAN).map(k => parseInt(k, 10))
    .filter(m => !isNaN(m) && Array.isArray(DATA_BULAN[m]) && DATA_BULAN[m].length > 0)
    .sort((a, b) => a - b);
  return keys.length ? keys : [getRealNow().m];
}

let activeMonth = getRealNow().m;
let activeDay = getRealNow().d;
let paused = false;

function getD(m = activeMonth) { return DATA_BULAN[m] || []; }
function monthHasEvents(m) { return getD(m).some(([, ev]) => ev && ev.length > 0); }
function at(m, d) {
  const r = [];
  getD(m).forEach(([nm, ev]) => {
    ev.forEach(([s, e, l, c]) => { if (d >= s && d <= e) r.push({ nm, l, c }); });
  });
  return r;
}

function buildMonthPills() {
  const real = getRealNow();
  const avail = getAvailableMonths();
  $('monthsBar').innerHTML = avail.map(idx => {
    const cls = ['m-pill', idx === activeMonth ? 'active' : '', idx === real.m ? 'now' : ''].filter(Boolean).join(' ');
    return `<div class="${cls}" onclick="jumpToMonth(${idx})">${BULAN_NAMA[idx].toUpperCase()}</div>`;
  }).join('');
}

function buildMatrix() {
  const real = getRealNow();
  const isCurrentMonth = (activeMonth === real.m);
  const totalDays = daysInMonth(CONFIG.YEAR, activeMonth);
  document.documentElement.style.setProperty('--days', totalDays);

  $('hd').innerHTML =
    '<div style="text-align:left;padding:.34rem .6rem">Nama Pegawai</div>' +
    Array.from({ length: totalDays }, (_, i) => {
      const d = i + 1;
      const we = isRedDay(CONFIG.YEAR, activeMonth, d) ? 'we' : '';
      const td = (isCurrentMonth && d === activeDay) ? 'td' : '';
      return `<div class="${we} ${td}">${d}</div>`;
    }).join('');

  const rowsData = getD(activeMonth);
  $('rows').innerHTML = rowsData.map(([nm, ev], i) => {
    let h = `<div class="row"><div class="nm" style="grid-row:1"><b>${i + 1}</b>${nm}</div>`;
    for (let d = 1; d <= totalDays; d++) {
      const we = isRedDay(CONFIG.YEAR, activeMonth, d) ? 'we' : '';
      const td = (isCurrentMonth && d === activeDay) ? 'td' : '';
      h += `<div class="c ${we} ${td}" style="grid-column:${d + 1}"></div>`;
    }
    ev.forEach(([s, e, l, c], k) => {
      const sClamped = Math.max(1, Math.min(totalDays, s));
      const eClamped = Math.max(sClamped, Math.min(totalDays, e));
      h += `<div class="e ${c}" style="grid-column:${sClamped + 1}/${eClamped + 2};animation-delay:${Math.min(i * 0.03 + k * 0.05, 1.2)}s" title="${l}">${l}</div>`;
    });
    return h + '</div>';
  }).join('');

  $('legend').innerHTML = Object.values(SEK)
    .map(([n, c]) => `<span><i style="background:${c}"></i>${n}</span>`).join('');
}

function renderEventList(m, d, limit = 12) {
  const a = at(m, d);
  if (!a.length) return '<div class="none">Tidak ada kegiatan tercatat</div>';
  return a.slice(0, limit).map((x, i) =>
    `<div class="it" style="animation-delay:${i * 0.06}s"><span>${x.nm}</span><span class="tag ${x.c}" style="flex:none;max-width:54%;overflow:hidden;text-overflow:ellipsis">${x.l}</span></div>`
  ).join('');
}

function buildAgenda() {
  const real = getRealNow();
  const isCurrentMonth = (activeMonth === real.m);
  const totalDays = daysInMonth(CONFIG.YEAR, activeMonth);
  const targetDay = isCurrentMonth ? activeDay : 1;

  const a = at(activeMonth, targetDay);
  const cntActiveToday = getD(activeMonth).filter(([, ev]) => ev.some(([s, e]) => targetDay >= s && targetDay <= e)).length;
  const totalKegiatanBulan = getD(activeMonth).reduce((acc, [, ev]) => acc + ev.length, 0);

  $('stat').innerHTML = `
    <div><b>${cntActiveToday}</b>pegawai berkegiatan ${isCurrentMonth ? 'hari ini' : 'tgl ' + targetDay}</div>
    <div><b>${getD(activeMonth).length - cntActiveToday}</b>di kantor / tanpa jadwal luar</div>
    <div><b>${totalKegiatanBulan}</b>total agenda bulan ${BULAN_NAMA[activeMonth]}</div>
    <div><b>${totalDays - targetDay}</b>hari tersisa di bulan ini</div>`;

  const nx = [];
  for (let d = targetDay + 1; d <= totalDays && nx.length < 2; d++) {
    if (at(activeMonth, d).length) nx.push(d);
  }
  const sec = Object.entries(SEK).map(([k, [n, c]]) => ({ n, c, v: a.filter(x => x.c === k).length })).filter(x => x.v);

  $('cols').innerHTML =
    `<div class="card big"><h2>${isCurrentMonth ? 'Hari Ini · ' : ''}${dow(CONFIG.YEAR, activeMonth, targetDay)}, ${targetDay} ${BULAN_NAMA[activeMonth]}</h2><div class="sub">${a.length} kegiatan pegawai</div>${renderEventList(activeMonth, targetDay, 12)}</div>` +
    nx.map(d =>
      `<div class="card"><h2>${dow(CONFIG.YEAR, activeMonth, d)}, ${d} ${BULAN_SINGKAT[activeMonth]}</h2><div class="sub">${at(activeMonth, d).length} kegiatan · ${d - targetDay} hari lagi</div>${renderEventList(activeMonth, d, 10)}</div>`
    ).join('') +
    (nx.length < 2
      ? `<div class="card"><h2>Rekap Per Seksi (${targetDay} ${BULAN_SINGKAT[activeMonth]})</h2><div class="sub">Distribusi kegiatan pegawai</div>${sec.map(s => `<div class="it"><span>${s.n}</span><b>${s.v} orang</b></div>`).join('') || '<div class="none">Belum ada kegiatan</div>'}</div>`
      : '');

  updateTicker();
}

function updateTicker() {
  const real = getRealNow();
  const totalDays = daysInMonth(CONFIG.YEAR, activeMonth);
  const startD = (activeMonth === real.m) ? activeDay : 1;
  const up = [];
  for (let d = startD; d <= totalDays; d++) {
    const g = {};
    at(activeMonth, d).forEach(x => { g[x.l] = (g[x.l] || 0) + 1; });
    Object.entries(g).forEach(([l, n]) => up.push(`${d} ${BULAN_SINGKAT[activeMonth]}: ${l} (${n} org)`));
  }
  const motoKuansing = '🏆 BPS Kab. Kuantan Singingi Raih 16 Penghargaan Terbaik dari BPS Provinsi Riau • Pertumbuhan Ekonomi 2025: 5,31% • Kemiskinan Turun ke 6,99% • IPG: 91,08 • Layanan Data Gratis: kuansingkab.bps.go.id';
  const agendaTxt = up.length ? '📌 ' + up.join('   •   ') : `📌 Tidak ada agenda kegiatan tersisa untuk ${BULAN_NAMA[activeMonth]} ${CONFIG.YEAR}`;
  const tk = $('tk');
  tk.textContent = `${agendaTxt}      |      ${motoKuansing}`;
  /* Kecepatan tetap (tidak tergantung panjang teks): TICKER_REM_PER_SEC x ukuran huruf dasar */
  requestAnimationFrame(() => {
    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
    const dur = Math.max(40, Math.round(tk.scrollWidth / (rem * CONFIG.TICKER_REM_PER_SEC)));
    if (tk.style.animationDuration !== dur + 's') tk.style.animationDuration = dur + 's';
  });
}

/* Status Kepala + Avatar Foto */
const KEPALA_LABEL = { CT: 'Cuti (CT)', WFH: 'WFH' };
function renderAvatar(nm) {
  if (CONFIG.KEPALA_PHOTO) {
    return `<div class="av"><img decoding="async" src="${ram(CONFIG.KEPALA_PHOTO)}" alt="${nm}" onerror="if(!this.dataset.triedJpg){this.dataset.triedJpg='1';this.src='assets/images/kepala.jpg';}else{this.parentElement.textContent='${nm[0]}';}"></div>`;
  }
  return `<div class="av">${nm[0]}</div>`;
}

function buildKepala() {
  const rows = getD(activeMonth);
  if (!rows.length) return;
  const [nm, ev] = rows[0];
  const real = getRealNow();
  const isCurrentMonth = (activeMonth === real.m);

  if (isCurrentMonth) {
    const a = ev.filter(([s, e]) => activeDay >= s && activeDay <= e);
    const nx = ev.find(([s]) => s > activeDay);
    let cls, txt;
    if (a.length) { cls = a[0][3]; txt = a.map(x => KEPALA_LABEL[x[2]] || x[2]).join(' + '); }
    else if (isRedDay(CONFIG.YEAR, activeMonth, activeDay)) { cls = 'lb'; txt = 'Libur Akhir Pekan'; }
    else { cls = 'rd'; txt = 'Ada di Kantor · Siap'; }
    $('kp').innerHTML = `
      ${renderAvatar(nm)}
      <div><small>KEPALA BPS KAB. KUANTAN SINGINGI</small><b>${nm}</b></div>
      <div class="st ${cls}"><span class="pulse-dot"></span>${txt}</div>
      <div class="nx">${nx ? 'Berikutnya: <b style="font-size:.98rem;color:#c2410c">' + (KEPALA_LABEL[nx[2]] || nx[2]) + '</b><br>' + (nx[0] === nx[1] ? nx[0] : nx[0] + '–' + nx[1]) + ' ' + BULAN_SINGKAT[activeMonth] : 'Tidak ada agenda berikutnya bulan ini'}</div>`;
  } else {
    const summary = ev.length
      ? ev.map(([s, e, l]) => `${s === e ? s : s + '–' + e} ${BULAN_SINGKAT[activeMonth]}: ${l}`).join(' • ')
      : 'Ada di Kantor (Belum ada agenda luar)';
    $('kp').innerHTML = `
      ${renderAvatar(nm)}
      <div><small>KEPALA BPS KAB. KUANTAN SINGINGI · PRATINJAU ${BULAN_NAMA[activeMonth].toUpperCase()}</small><b>${nm}</b></div>
      <div class="st ${ev.length ? ev[0][3] : 'rd'}">${ev.length ? ev.length + ' Agenda Terjadwal' : 'Ada di Kantor'}</div>
      <div class="nx" style="max-width:42%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap" title="${summary}">${summary}</div>`;
  }
}

function setMonthAndDay(m, d) {
  activeMonth = ((m % 12) + 12) % 12;
  const maxD = daysInMonth(CONFIG.YEAR, activeMonth);
  activeDay = Math.max(1, Math.min(maxD, d));
  const real = getRealNow();
  const isCurrentMonth = (activeMonth === real.m);

  $('monthTitle').textContent = `${BULAN_NAMA[activeMonth].toUpperCase()} ${CONFIG.YEAR}`;
  $('subInfo').textContent = isCurrentMonth
    ? `Bulan Berjalan · ${dow(CONFIG.YEAR, activeMonth, activeDay)}, ${activeDay} ${BULAN_NAMA[activeMonth]} ${CONFIG.YEAR}`
    : `Pratinjau ${BULAN_NAMA[activeMonth]} ${CONFIG.YEAR} (Bulan Aktif: ${BULAN_NAMA[real.m]})`;

  buildMonthPills();
  buildKepala();
  buildMatrix();
  buildAgenda();
}

function jumpToMonth(m) {
  const real = getRealNow();
  const d = (m === real.m) ? real.d : 1;
  setMonthAndDay(m, d);
  showView(0);
}
function getNextAvailableMonth(curr) {
  const avail = getAvailableMonths();
  const idx = avail.indexOf(curr);
  if (idx === -1) return avail[0];
  return avail[(idx + 1) % avail.length];
}
function updateClock() {
  const d = new Date();
  $('clock').innerHTML =
    d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false }).replace(/\./g, ':') +
    '<small>' + d.toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) + '</small>';
}

/* =====================================================================
   ENGINE ANIMASI 7 SLIDE TV
   0: Matriks · 1: Agenda · 2: Profil · 3: Infografis · 4: Poster · 5: Video · 6: Petugas Azan
   ===================================================================== */
const TOTAL_VIEWS = 7;
let view = 0;
let scrollPos = 0;
let pauseTimer = 0;
let holdTimer = 0;
let holdTotal = 1;
let lastTime = 0;

function showView(v) {
  /* jika pengguna pindah slide manual saat azan terkunci, lepas kuncinya */
  if (azanLock && v !== 6) releaseAzanLock();

  const prevView = view;
  view = v;

  for (let i = 0; i < TOTAL_VIEWS; i++) {
    const el = $('v' + i);
    if (el) el.classList.toggle('on', v === i);
  }

  if (prevView === 4 && v !== 4) stopPhotoLoop();
  if (prevView === 5 && v !== 5) stopSlideVideo();

  if (v === 0) {
    scrollPos = 0; pauseTimer = 2200; $('rows').style.transform = 'translate3d(0,0,0)'; $('mxWrap').scrollTop = 0; setProg(0);
  } else if (v === 1) {
    buildAgenda(); holdTotal = CONFIG.AGENDA_VIEW_SEC * 1000; holdTimer = holdTotal;
  } else if (v === 2) {
    holdTotal = CONFIG.INFO_VIEW_SEC * 1000; holdTimer = holdTotal;
  } else if (v === 3) {
    holdTotal = CONFIG.GALLERY_VIEW_SEC * 1000; holdTimer = holdTotal;
  } else if (v === 4) {
    holdTotal = PHOTO_SLIDES.length * CONFIG.PHOTO_EACH_SEC * 1000; holdTimer = holdTotal; startPhotoLoop();
  } else if (v === 5) {
    holdTotal = CONFIG.VIDEO_SAFETY_SEC * 1000; holdTimer = holdTotal; startSlideVideo();
  } else if (v === 6) {
    holdTotal = CONFIG.AZAN_VIEW_SEC * 1000; holdTimer = holdTotal;
    resetAzanAnim();
    renderAzan(new Date());
  }
}

function advanceCycle() {
  const real = getRealNow();
  if (CONFIG.FOCUS_CURRENT_MONTH) {
    if (activeMonth !== real.m) { setMonthAndDay(real.m, real.d); showView(0); return; }
    if (view < TOTAL_VIEWS - 1) {
      showView(view + 1);
    } else {
      const latest = getRealNow();
      if (latest.m !== activeMonth || latest.d !== activeDay) setMonthAndDay(latest.m, latest.d);
      showView(0);
    }
    return;
  }
  if (view === 0) {
    if (activeMonth === real.m && monthHasEvents(activeMonth)) showView(1); else showView(2);
  } else if (view < TOTAL_VIEWS - 1) {
    showView(view + 1);
  } else {
    jumpToMonth(getNextAvailableMonth(activeMonth));
  }
}

function loop(t) {
  requestAnimationFrame(loop);
  const el = t - lastTime;
  if (el < CONFIG.FRAME_MS) return;      /* batasi FPS agar TV tidak berat */
  const dt = Math.min(el, 100);
  if (paused) wasPausedLoop = true;
  lastTime = t;

  if (!paused) {
    if (view === 0) {
      const sc = $('sc'), rowsEl = $('rows'), mw = $('mxWrap'), mob = mq.matches;
      const maxScroll = mob ? Math.max(0, mw.scrollHeight - mw.clientHeight) : Math.max(0, rowsEl.offsetHeight - sc.clientHeight);
      if (wasPausedLoop) { if (mob && scrollPos >= 0) scrollPos = mw.scrollTop; wasPausedLoop = false; }
      if (pauseTimer > 0) {
        pauseTimer -= dt;
        if (scrollPos === -1 && pauseTimer <= 0) { scrollPos = 0; advanceCycle(); }
      } else {
        scrollPos += dt * CONFIG.SCROLL_SPEED;
        const pos = Math.min(scrollPos, maxScroll);
        if (mob) mw.scrollTop = pos; else rowsEl.style.transform = 'translate3d(0,' + (-pos).toFixed(1) + 'px,0)';
        setProg(maxScroll > 0 ? (pos / maxScroll) * 100 : 100);
        if (pos >= maxScroll - 2) { pauseTimer = 1800; scrollPos = -1; }
      }
    } else {
      holdTimer -= dt;
      setProg(((holdTotal - holdTimer) / holdTotal) * 100);
      if (view === 5 && vidActive) {
        let frac = 0;
        if (vidImgMode) {
          const tot = (vidItem(vidIdx).seconds || 10) * 1000;
          vidImgLeft -= dt;                                   /* hitung mundur tayang foto */
          frac = Math.max(0, Math.min(1, 1 - vidImgLeft / tot));
          if (vidImgLeft <= 0) nextVideo();
        } else if (tvVideo.duration > 0) {
          frac = tvVideo.currentTime / tvVideo.duration;
        }
        if (view === 5) setProg(((vidIdx + frac) / CONFIG.VIDEO_LIST.length) * 100);
      }
      if (azanLock && azanAudio.duration > 0 && !azanAudio.paused) setProg(azanAudio.currentTime / azanAudio.duration * 100);
      /* saat azan terkunci, perpindahan slide diatur oleh azanTick (endAzanLock) */
      if (holdTimer <= 0 && !azanLock) advanceCycle();
    }
  }
}

let lastSyncSig = '';
async function syncSpreadsheet() {
  if (!CONFIG.API_URL) return;
  try {
    const res = await fetch(CONFIG.API_URL);
    const text = await res.text();
    /* Hanya bangun ulang tampilan bila data benar-benar berubah (lebih ringan) */
    if (text !== lastSyncSig) {
      const payload = JSON.parse(text);
      if (payload && typeof payload === 'object') {
        const monthsData = payload.months || payload;
        Object.entries(monthsData).forEach(([mKey, rows]) => {
          const mIdx = parseInt(mKey, 10);
          if (!isNaN(mIdx) && mIdx >= 0 && mIdx <= 11 && Array.isArray(rows) && rows.length) DATA_BULAN[mIdx] = rows;
        });
        if (payload.holidays && typeof payload.holidays === 'object') HOLIDAYS_BULAN = payload.holidays;
      }
      lastSyncSig = text;
      buildMonthPills(); buildKepala(); buildMatrix();
      if (view === 1) buildAgenda(); else updateTicker();
    }
    const jamSync = new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
    $('syncDot').className = 'dot-sync ok';
    $('syncText').textContent = `Terhubung Spreadsheet · Update ${jamSync}`;
  } catch (err) {
    console.warn('Gagal sinkronisasi Spreadsheet:', err);
    $('syncDot').className = 'dot-sync err';
    $('syncText').textContent = 'Gagal Sinkronisasi (Menampilkan Data Terakhir)';
  }
}

document.addEventListener('keydown', e => {
  if (e.key === ' ' || e.key === 'Enter' || e.key === 'MediaPlayPause') {
    e.preventDefault();
    paused = !paused;
    if (view === 5 && tvVideo) paused ? tvVideo.pause() : tvVideo.play().catch(() => {});
  } else if (e.key === 'ArrowRight') {
    jumpToMonth(getNextAvailableMonth(activeMonth));
  } else if (e.key === 'ArrowLeft') {
    const avail = getAvailableMonths();
    const idx = avail.indexOf(activeMonth);
    jumpToMonth(avail[(idx - 1 + avail.length) % avail.length]);
  } else if (e.key === 'ArrowUp') {
    e.preventDefault(); changeVol('music', 1);
  } else if (e.key === 'ArrowDown') {
    e.preventDefault(); changeVol('music', -1);
  } else if (e.key === '+' || e.key === '=') {
    changeVol('azan', 1);
  } else if (e.key === '-' || e.key === '_') {
    changeVol('azan', -1);
  } else if (e.key === ']' || e.key === 'PageUp') {
    e.preventDefault(); changeVol('call', 1);
  } else if (e.key === '[' || e.key === 'PageDown') {
    e.preventDefault(); changeVol('call', -1);
  } else if (e.key.toLowerCase() === 'v') {
    toggleVolPanel();
  } else if (e.key.toLowerCase() === 'r') {
    resetVolumes();
  } else if (e.key.toLowerCase() === 'a') {
    toggleAudio();
  } else if (e.key.toLowerCase() === 's') {
    showView((view + 1) % TOTAL_VIEWS);
  } else if (CONFIG.AZAN_TEST_KEYS && (e.key.toLowerCase() === 't' || e.key.toLowerCase() === 'y')) {
    if (!azanLock) startAzanLock('tes' + Date.now(), e.key.toLowerCase() === 't' ? 'zuhur' : 'ashar', new Date());
  } else if (CONFIG.AZAN_TEST_KEYS && (e.key.toLowerCase() === 'u' || e.key.toLowerCase() === 'i')) {
    /* tes panggilan nama petugas azan hari ini (U = Zuhur, I = Ashar) */
    const en = AZAN_DATA[ymd(new Date())] || {};
    const nm = en[e.key.toLowerCase() === 'u' ? 'zuhur' : 'ashar'];
    if (nm) enqueueCall(petugasCallItem(nm, Date.now() + 300000));
  } else if (CONFIG.AZAN_TEST_KEYS && e.key.toLowerCase() === 'o') {
    /* tes panggilan pegawai */
    enqueueCall({ bases: asList(CONFIG.PANGGIL_PEGAWAI_FILE), exp: Date.now() + 300000 });
  } else if (CONFIG.AZAN_TEST_KEYS && (e.key.toLowerCase() === 'p' || e.key.toLowerCase() === 'l')) {
    const a = (CONFIG.PENGUMUMAN || []).find(x => x.id === (e.key.toLowerCase() === 'p' ? 'pagi' : 'sore'));
    if (a) enqueueCall(buildPengumumanItem(a, Date.now() + 300000));
  } else if (e.key.toLowerCase() === 'm') {
    CONFIG.FOCUS_CURRENT_MONTH = !CONFIG.FOCUS_CURRENT_MONTH;
  } else if (e.key === 'Escape') {
    paused = false;
    CONFIG.FOCUS_CURRENT_MONTH = true;
    callQueue = [];
    if (callBusy) finishCall(true);
    const r = getRealNow();
    jumpToMonth(r.m);
  }
});

/* ---------- HP & SMART TV: sentuhan, geser, kursor, layar tetap menyala ---------- */
var tX = 0, tY = 0, tOK = false, curT = null;
document.addEventListener('touchstart', function (e) {
  if (!mq.matches) return;
  var tg = e.target;
  if (tg.closest && tg.closest('header,footer')) return;
  paused = true; clearTimeout(touchT);
  touchT = setTimeout(function () { paused = false; }, 20000);
  tOK = !(tg.closest && tg.closest('#mxWrap'));
  tX = e.touches[0].clientX; tY = e.touches[0].clientY;
}, { passive: true });
document.addEventListener('touchend', function (e) {
  if (!mq.matches || !tOK || azanLock) return;
  tOK = false;
  var dx = e.changedTouches[0].clientX - tX, dy = e.changedTouches[0].clientY - tY;
  if (Math.abs(dx) > 70 && Math.abs(dy) < 45) showView((view + (dx < 0 ? 1 : TOTAL_VIEWS - 1)) % TOTAL_VIEWS);
}, { passive: true });
function showCur() {
  document.body.classList.remove('idle'); clearTimeout(curT);
  curT = setTimeout(function () { document.body.classList.add('idle'); }, 4000);
}
document.addEventListener('mousemove', showCur); showCur();
function keepAwake() { try { if (navigator.wakeLock) navigator.wakeLock.request('screen').catch(function () {}); } catch (e) {} }
keepAwake();
document.addEventListener('visibilitychange', function () { if (!document.hidden) keepAwake(); });

/* ---------- INISIALISASI ---------- */
buildPhotoGallery();
buildAzanDOM();
const initNow = getRealNow();
setMonthAndDay(initNow.m, initNow.d);
updateClock();
setInterval(updateClock, 1000);

applyMusicForToday();
playAudio();                        /* coba langsung menyalakan musik (jika browser mengizinkan) */
initAzanAudio();

prayerToday = toDates(FALLBACK_TIMES, new Date());
loadPrayer();
setInterval(azanTick, 1000);

if (CONFIG.API_URL) {
  syncSpreadsheet();
  setInterval(syncSpreadsheet, CONFIG.SYNC_INTERVAL_SEC * 1000);
}
if (CONFIG.AZAN_API_URL) {
  syncAzan();
  setInterval(syncAzan, CONFIG.AZAN_SYNC_INTERVAL_SEC * 1000);
}

pauseTimer = 2200;
requestAnimationFrame(t => { lastTime = t; loop(t); });
