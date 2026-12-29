'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import type {
  AzanScheduleEntry,
  DashboardBundle,
  MatrixRowTuple,
  PosterSlideContent,
  SlideConfig,
  VideoPlaylistItem,
  VideoSlideContent,
} from '@/types/dashboard';
import {
  BULAN_NAMA,
  BULAN_SINGKAT,
  DEFAULT_DATA_BULAN,
  DEFAULT_HOLIDAYS_BULAN,
  HARI,
} from '@/lib/fallback-matrix';
import { buildThemeCssVars } from '@/lib/theme-vars';
import {
  collectUrls,
  getCachedUrl,
  getMediaCacheMap,
  getMediaCacheStats,
  isCacheableUrl,
  priorityForUrl,
  replaceUrls,
  subscribeMediaCache,
  syncMediaCache,
  type MediaCacheJob,
  type MediaCacheStats,
  type MediaPriority,
} from '@/lib/media-cache';
import { getFirebaseClientDb } from '@/lib/firebase';
import { collection, doc, onSnapshot } from 'firebase/firestore';
import {
  AgendaSlideView,
  AzanSlideView,
  CustomSlideView,
  getSlideOverrideStyle,
  InfografisSlideView,
  MatrixSlideView,
  OverlayItemsLayer,
  PosterSlideView,
  ProfilSlideView,
  VideoSlideView,
  type PrayerSnapshot,
} from './SlideRenderers';

const PRAYERS: Array<['subuh' | 'zuhur' | 'ashar' | 'maghrib' | 'isya', string]> = [
  ['subuh', 'Subuh'],
  ['zuhur', 'Zuhur'],
  ['ashar', 'Ashar'],
  ['maghrib', 'Maghrib'],
  ['isya', 'Isya'],
];

const FALLBACK_TIMES = {
  subuh: '04:40',
  zuhur: '12:02',
  ashar: '15:14',
  maghrib: '18:09',
  isya: '19:19',
};

const KEPALA_LABEL: Record<string, string> = { CT: 'Cuti (CT)', WFH: 'WFH' };

const pad2 = (n: number) => String(n).padStart(2, '0');
const ymd = (d: Date) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
const hhmm = (d: Date) => `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

function fmtCd(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${pad2(Math.floor(s / 3600))}:${pad2(Math.floor((s % 3600) / 60))}:${pad2(s % 60)}`;
}

function lsGet<T>(k: string): T | null {
  try {
    const v = localStorage.getItem(k);
    return v ? (JSON.parse(v) as T) : null;
  } catch {
    return null;
  }
}

function lsSet(k: string, v: unknown) {
  try {
    localStorage.setItem(k, JSON.stringify(v));
  } catch {}
}

function shuffle<T>(arr: T[]): T[] {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

type PrayerDates = Record<'subuh' | 'zuhur' | 'ashar' | 'maghrib' | 'isya', Date>;

function toPrayerDates(
  obj: Record<'subuh' | 'zuhur' | 'ashar' | 'maghrib' | 'isya', string>,
  base: Date
): PrayerDates {
  const out = {} as PrayerDates;
  for (const [k] of PRAYERS) {
    const [h, m] = String(obj[k] || '12:00').split(':').map(Number);
    out[k] = new Date(base.getFullYear(), base.getMonth(), base.getDate(), h || 0, m || 0, 0, 0);
  }
  return out;
}

interface CallQueueItem {
  urls: string[];
  repeat: number;
  gapSec: number;
  maxSec: number;
  at?: number;
  exp: number;
  isAnn?: boolean;
}

const EMPTY_ROWS: MatrixRowTuple[] = [];
const EMPTY_DAYS: number[] = [];
const VIDEO_EXT = /\.(mp4|m4v|webm|ogv|mov)(\?|$)/i;

/** Jatah RAM minimum untuk menyimpan seluruh aset (MB). Nilai admin `ramMaxMb` dipakai bila lebih besar. */
const MIN_RAM_BUDGET_MB = 400;

export function TvDashboard({ initialBundle }: { initialBundle: DashboardBundle }) {
  // `rawBundle` = data apa adanya dari server. `bundle` = data yang URL medianya sudah
  // diganti dengan blob: URL dari RAM begitu aset selesai diunduh.
  const [rawBundle, setRawBundle] = useState<DashboardBundle>(initialBundle);
  const rawBundleRef = useRef<DashboardBundle>(initialBundle);
  const lastBundleSigRef = useRef('');
  const [cacheVer, setCacheVer] = useState(0);
  const [cacheStats, setCacheStats] = useState<MediaCacheStats>(() => getMediaCacheStats());

  useEffect(() => {
    rawBundleRef.current = rawBundle;
  }, [rawBundle]);

  const bundle = useMemo<DashboardBundle>(() => {
    void cacheVer;
    const map = getMediaCacheMap();
    if (map.size === 0) return rawBundle;
    return {
      ...rawBundle,
      identity: replaceUrls(rawBundle.identity, map),
      theme: replaceUrls(rawBundle.theme, map),
      slides: rawBundle.slides.map((s) => {
        // Slide video: URL di-resolve saat dimuat (lihat loadVideoItem), jadi isinya tidak diubah.
        if (s.type === 'video') {
          return { ...s, styleOverride: replaceUrls(s.styleOverride, map) };
        }
        const next = replaceUrls(s, map);
        if (next !== s && s.type === 'custom') {
          const orig = (s.content || {}) as { mediaUrl?: string };
          if (orig.mediaUrl && map.has(orig.mediaUrl) && VIDEO_EXT.test(orig.mediaUrl)) {
            return { ...next, content: { ...next.content, mediaIsVideo: true } };
          }
        }
        return next;
      }),
    };
  }, [rawBundle, cacheVer]);

  const bundleRef = useRef<DashboardBundle>(initialBundle);
  useEffect(() => {
    bundleRef.current = bundle;
  }, [bundle]);

  const enabledSlides = useMemo(
    () =>
      [...bundle.slides]
        .filter((s) => s.enabled)
        .sort((a, b) => a.sortOrder - b.sortOrder),
    [bundle.slides]
  );
  const enabledSlidesRef = useRef<SlideConfig[]>(enabledSlides);
  useEffect(() => {
    enabledSlidesRef.current = enabledSlides;
  }, [enabledSlides]);

  const [dataBulan, setDataBulan] = useState<Record<number, MatrixRowTuple[]>>(DEFAULT_DATA_BULAN);
  const [holidaysBulan, setHolidaysBulan] = useState<Record<number, number[]>>(DEFAULT_HOLIDAYS_BULAN);
  const [sheetAzanData, setSheetAzanData] = useState<Record<string, AzanScheduleEntry>>({});
  const [syncState, setSyncState] = useState<'idle' | 'ok' | 'err'>('idle');
  const [syncText, setSyncText] = useState(initialBundle.identity.footerSyncLabel);

  const mergedAzanData = useMemo(() => {
    return {
      ...bundle.azanSchedules,
      ...sheetAzanData,
    };
  }, [bundle.azanSchedules, sheetAzanData]);
  const mergedAzanRef = useRef(mergedAzanData);
  useEffect(() => {
    mergedAzanRef.current = mergedAzanData;
  }, [mergedAzanData]);

  const getRealNow = useCallback(() => {
    const now = new Date();
    if (now.getFullYear() === bundleRef.current.identity.year) {
      return { m: now.getMonth(), d: now.getDate() };
    }
    return { m: 10, d: 18 };
  }, []);

  const [activeMonth, setActiveMonth] = useState<number>(() => {
    const now = new Date();
    return now.getFullYear() === initialBundle.identity.year ? now.getMonth() : 10;
  });
  const [activeDay, setActiveDay] = useState<number>(() => {
    const now = new Date();
    return now.getFullYear() === initialBundle.identity.year ? now.getDate() : 18;
  });
  const activeMonthRef = useRef(activeMonth);
  useEffect(() => {
    activeMonthRef.current = activeMonth;
  }, [activeMonth]);

  const [viewIndex, setViewIndex] = useState(0);
  const viewIndexRef = useRef(0);
  useEffect(() => {
    viewIndexRef.current = viewIndex;
  }, [viewIndex]);

  const [clockText, setClockText] = useState('--:--:--');
  const [dateText, setDateText] = useState('');
  const [idleCursor, setIdleCursor] = useState(false);

  // Audio UI state
  const [bgmState, setBgmState] = useState<'off' | 'playing' | 'azan' | 'call' | 'err'>('off');
  const [bgmLabel, setBgmLabel] = useState('Musik Off');
  const [volMusic, setVolMusic] = useState(initialBundle.playback.musicVolume);
  const [volAzan, setVolAzan] = useState(initialBundle.playback.azanVolume);
  const [volCall, setVolCall] = useState(initialBundle.playback.callVolume);
  const [volPanelShow, setVolPanelShow] = useState(initialBundle.playback.volumeUiVisible);
  const [toastMsg, setToastMsg] = useState('');
  const [toastOn, setToastOn] = useState(false);

  // Poster sub-slide state
  const [photoIdx, setPhotoIdx] = useState(0);
  const [prevPhotoIdx, setPrevPhotoIdx] = useState(-1);

  // Video sub-item state
  const [vidIdx, setVidIdx] = useState(0);
  const [vidIsImg, setVidIsImg] = useState(false);
  const [vidImgSrc, setVidImgSrc] = useState('');
  const [vidBadgeText, setVidBadgeText] = useState('VIDEO TAYANGAN UTAMA');
  const [vidMissing, setVidMissing] = useState<string | null>(null);

  // Prayer snapshot state
  const [prayerSnapshot, setPrayerSnapshot] = useState<PrayerSnapshot>({
    times: FALLBACK_TIMES,
    states: { subuh: 'after', zuhur: 'before', ashar: 'before', maghrib: 'before', isya: 'before' },
    nextKey: 'zuhur',
    bannerLive: false,
    bannerLabel: 'MENUJU WAKTU SHOLAT',
    bannerTitle: 'Memuat jadwal…',
    bannerCountdown: '--:--:--',
    officerToday: null,
    statusLine: 'Memuat jadwal sholat Kemenag RI…',
  });

  // DOM Refs
  const bgmRef = useRef<HTMLAudioElement | null>(null);
  const azanAudioRef = useRef<HTMLAudioElement | null>(null);
  const callAudioRef = useRef<HTMLAudioElement | null>(null);
  const tvVideoRef = useRef<HTMLVideoElement | null>(null);
  const progBarRef = useRef<HTMLDivElement | null>(null);
  const mxWrapRef = useRef<HTMLDivElement | null>(null);
  const scRef = useRef<HTMLDivElement | null>(null);
  const rowsRef = useRef<HTMLDivElement | null>(null);
  const tickerRef = useRef<HTMLDivElement | null>(null);

  // Engine Mutable Refs
  const pausedRef = useRef(false);
  const scrollPosRef = useRef(0);
  const pauseTimerRef = useRef(2200);
  const holdTimerRef = useRef(12000);
  const holdTotalRef = useRef(12000);
  const lastFrameRef = useRef(0);
  const lastProgRef = useRef(-1);
  const volToastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const volPanelTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const focusCurrentMonthRef = useRef(initialBundle.playback.focusCurrentMonth);

  // Audio Refs
  const trackListRef = useRef<string[]>([]);
  const trackIdxRef = useRef(0);
  const trackDayRef = useRef('');
  const trackIsFridayRef = useRef(false);
  const musicIntentRef = useRef(false);
  const wasMusicBeforeVideoRef = useRef(false);
  const musicBeforeAzanRef = useRef(false);

  // Video Refs
  const vidActiveRef = useRef(false);
  const vidIdxRef = useRef(0);
  const vidImgModeRef = useRef(false);
  const vidImgLeftRef = useRef(0);
  const vidItemsRef = useRef<VideoPlaylistItem[]>([]);
  const vidMissTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Prayer / Azan / Call Refs
  const prayerTodayRef = useRef<PrayerDates>(toPrayerDates(FALLBACK_TIMES, new Date()));
  const prayerOkRef = useRef(false);
  const prayerDayRef = useRef('');
  const prayerRetryRef = useRef(0);
  const azanLockRef = useRef<{ key: string; p: 'zuhur' | 'ashar'; startedAt: number; until: number } | null>(null);
  const azanDoneRef = useRef<Record<string, boolean>>({});
  const azanFinishedRef = useRef<Record<string, boolean>>({});
  const azanAudioStateRef = useRef<string>('siap');
  const azanSyncMsgRef = useRef('Petugas: memuat jadwal…');

  const callBusyRef = useRef(false);
  const callQueueRef = useRef<CallQueueItem[]>([]);
  const callUrlsRef = useRef<string[]>([]);
  const callUrlIdxRef = useRef(0);
  const callRepeatLeftRef = useRef(0);
  const callGapSecRef = useRef(1.5);
  const callMaxSecRef = useRef(90);
  const callMusicWasRef = useRef(false);
  const callTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const callGapTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const callDoneRef = useRef<Record<string, boolean>>({});
  const annDoneRef = useRef<Record<string, boolean>>({});

  /* ========== 1. APPLY TV MODE CLASSES TO HTML/BODY ========== */
  useEffect(() => {
    document.documentElement.classList.add('tv-mode');
    document.body.classList.add('tv-body');
    document.documentElement.style.setProperty(
      '--tv-font-scale',
      String(bundle.theme.fontScale ?? 1)
    );
    return () => {
      document.documentElement.classList.remove('tv-mode');
      document.body.classList.remove('tv-body');
      document.documentElement.style.removeProperty('--tv-font-scale');
    };
  }, [bundle.theme.fontScale]);

  /* ========== 2. REALTIME SUPABASE + POLLING REFRESH ========== */
  const refreshBundle = useCallback(async () => {
    try {
      const res = await fetch('/api/dashboard', { cache: 'no-store' });
      if (!res.ok) return;
      const next = (await res.json()) as DashboardBundle;
      if (next && next.slides) {
        // Abaikan bila isi tidak berubah -> tidak ada re-render / reset animasi tiap 45 detik.
        const sig = JSON.stringify({ ...next, updatedAt: '' });
        if (sig === lastBundleSigRef.current) return;
        lastBundleSigRef.current = sig;
        setRawBundle(next);
        focusCurrentMonthRef.current = next.playback.focusCurrentMonth;
      }
    } catch {}
  }, []);

  useEffect(() => {
    const cleanups: Array<() => void> = [];

    // Firebase Firestore Realtime (onSnapshot) — hemat bandwidth server karena tidak perlu polling 45 detik
    const fbDb = getFirebaseClientDb();
    let snapDebounce: ReturnType<typeof setTimeout> | null = null;
    if (fbDb) {
      let skipFirst = 4;
      const onSnap = () => {
        if (skipFirst > 0) {
          skipFirst--;
          return;
        }
        if (snapDebounce) clearTimeout(snapDebounce);
        snapDebounce = setTimeout(() => {
          refreshBundle();
        }, 500);
      };
      try {
        cleanups.push(onSnapshot(doc(fbDb, 'dashboard_settings', 'main'), onSnap, () => {}));
        cleanups.push(onSnapshot(collection(fbDb, 'slides'), onSnap, () => {}));
        cleanups.push(onSnapshot(collection(fbDb, 'media_assets'), onSnap, () => {}));
        cleanups.push(onSnapshot(collection(fbDb, 'azan_schedules'), onSnap, () => {}));
      } catch {}
    }

    // Jika Firebase Realtime aktif, fallback polling cukup 15 menit sekali (hemat >95% Fast Origin Transfer!)
    const pollMs = fbDb ? 15 * 60 * 1000 : 60 * 1000;
    const timer = setInterval(refreshBundle, pollMs);

    return () => {
      clearInterval(timer);
      if (snapDebounce) clearTimeout(snapDebounce);
      cleanups.forEach((fn) => fn());
    };
  }, [refreshBundle]);

  /* ========== 3. TOAST & PROGRESS HELPERS ========== */
  const showToast = useCallback((msg: string, ms = 2200) => {
    if (!bundleRef.current.playback.volumeToast) return;
    setToastMsg(msg);
    setToastOn(true);
    if (volToastTimerRef.current) clearTimeout(volToastTimerRef.current);
    volToastTimerRef.current = setTimeout(() => setToastOn(false), ms);
  }, []);

  const setProg = useCallback((p: number) => {
    const clamped = Math.max(0, Math.min(100, p));
    if (clamped !== 0 && clamped !== 100 && Math.abs(clamped - lastProgRef.current) < 0.15) return;
    lastProgRef.current = clamped;
    if (progBarRef.current) {
      progBarRef.current.style.transform = `scaleX(${clamped / 100})`;
    }
  }, []);

  /* ========== 4. VOLUME MANAGEMENT ========== */
  useEffect(() => {
    const vm = lsGet<number>('vol3_musik');
    const va = lsGet<number>('vol2_azan');
    const vc = lsGet<number>('vol2_call');
    if (typeof vm === 'number') setVolMusic(clamp01(vm));
    if (typeof va === 'number') setVolAzan(clamp01(va));
    if (typeof vc === 'number') setVolCall(clamp01(vc));
  }, []);

  useEffect(() => {
    if (bgmRef.current) bgmRef.current.volume = volMusic;
    if (azanAudioRef.current) azanAudioRef.current.volume = volAzan;
    if (callAudioRef.current) callAudioRef.current.volume = volCall;
  }, [volMusic, volAzan, volCall]);

  const changeVol = useCallback(
    (which: 'music' | 'azan' | 'call', dir: number) => {
      const step = bundleRef.current.playback.volumeStep || 0.05;
      const nx = (v: number) => clamp01(Math.round((v + dir * step) * 100) / 100);
      if (which === 'music') {
        setVolMusic((prev) => {
          const v = nx(prev);
          lsSet('vol3_musik', v);
          showToast(`🎵 Musik · ${Math.round(v * 100)}%`);
          return v;
        });
      } else if (which === 'call') {
        setVolCall((prev) => {
          const v = nx(prev);
          lsSet('vol2_call', v);
          showToast(`📢 Panggilan · ${Math.round(v * 100)}%`);
          return v;
        });
      } else {
        setVolAzan((prev) => {
          const v = nx(prev);
          lsSet('vol2_azan', v);
          showToast(`🕌 Azan · ${Math.round(v * 100)}%`);
          return v;
        });
      }
    },
    [showToast]
  );

  const resetVolumes = useCallback(() => {
    const pb = bundleRef.current.playback;
    setVolMusic(clamp01(pb.musicVolume));
    setVolAzan(clamp01(pb.azanVolume));
    setVolCall(clamp01(pb.callVolume));
    lsSet('vol3_musik', pb.musicVolume);
    lsSet('vol2_azan', pb.azanVolume);
    lsSet('vol2_call', pb.callVolume);
    showToast(`Volume direset · Musik ${Math.round(pb.musicVolume * 100)}%`);
  }, [showToast]);

  const toggleVolPanel = useCallback(() => {
    setVolPanelShow((prev) => {
      const next = !prev;
      if (volPanelTimerRef.current) clearTimeout(volPanelTimerRef.current);
      if (next && !bundleRef.current.playback.volumeUiVisible) {
        const sec = bundleRef.current.playback.volumePanelAutohideSec || 10;
        volPanelTimerRef.current = setTimeout(() => setVolPanelShow(false), sec * 1000);
      }
      return next;
    });
  }, []);

  /* ========== 5. AUDIO ENGINE (MUSIK, AZAN, PANGGILAN, PENGUMUMAN) ========== */
  const updateBgmStatus = useCallback((st: 'off' | 'playing' | 'azan' | 'call' | 'err') => {
    setBgmState(st);
    if (st === 'playing') setBgmLabel(trackIsFridayRef.current ? 'Musik Jumat' : 'Musik On');
    else if (st === 'azan') setBgmLabel('Jeda · Azan');
    else if (st === 'call') setBgmLabel('Jeda · Panggilan');
    else if (st === 'err') setBgmLabel('Musik Tdk Ada');
    else setBgmLabel('Musik Off');
  }, []);

  const getTracksForToday = useCallback((d = new Date()): string[] => {
    const assets = bundleRef.current.mediaAssets.filter((m) => m.isActive);
    const dow = d.getDay();
    const daySpecific = assets
      .filter((m) => m.category === 'music_hari' && Number(m.metadata?.dayOfWeek) === dow)
      .map((m) => m.fileUrl);
    if (daySpecific.length > 0) return daySpecific;

    if (dow === 5) {
      const jumat = assets.filter((m) => m.category === 'music_jumat').map((m) => m.fileUrl);
      if (jumat.length > 0) return jumat;
      if (!bundleRef.current.playback.musicJumatFallback) return [];
    }

    return assets.filter((m) => m.category === 'music_biasa').map((m) => m.fileUrl);
  }, []);

  /* ---- PRELOAD SEMUA ASET KE RAM ---- */
  const syncCache = useCallback(() => {
    const raw = rawBundleRef.current;
    const jobs: MediaCacheJob[] = [];
    const add = (node: unknown, pr: MediaPriority) => {
      const set = new Set<string>();
      collectUrls(node, set);
      set.forEach((u) => jobs.push({ url: u, priority: priorityForUrl(u, pr) }));
    };

    add(raw.identity, 0);
    add(raw.theme, 0);
    raw.slides
      .filter((s) => s.enabled)
      .forEach((s) => {
        add(s.content, 0);
        add(s.styleOverride, 0);
      });

    const todayTracks = new Set(getTracksForToday());
    for (const a of raw.mediaAssets) {
      if (!a.isActive || !isCacheableUrl(a.fileUrl)) continue;
      const cat = a.category;
      if (cat === 'music_biasa' || cat === 'music_jumat' || cat === 'music_hari') {
        jobs.push({ url: a.fileUrl, priority: todayTracks.has(a.fileUrl) ? 3 : 4 });
      } else if (cat === 'azan_zuhur' || cat === 'azan_ashar' || cat === 'panggilan' || cat === 'pengumuman') {
        jobs.push({ url: a.fileUrl, priority: 2 });
      } else if (cat === 'video') {
        jobs.push({ url: a.fileUrl, priority: 1 });
      } else {
        jobs.push({ url: a.fileUrl, priority: priorityForUrl(a.fileUrl, 0) });
      }
    }

    // Berkas bawaan (fallback) yang dipakai bila belum ada aset khusus
    const hasAzan = (c: string) => raw.mediaAssets.some((m) => m.category === c && m.isActive);
    if (!hasAzan('azan_zuhur')) jobs.push({ url: '/assets/audio/azan/AZAN_SOUND_ZUHUR.mp3', priority: 2 });
    if (!hasAzan('azan_ashar')) jobs.push({ url: '/assets/audio/azan/AZAN_SOUND_ASHAR.mp3', priority: 2 });
    if (!raw.mediaAssets.some((m) => m.category === 'panggilan' && m.isActive)) {
      jobs.push({ url: '/assets/audio/panggilan/panggilan%20pegawai.mp3', priority: 2 });
    }

    const budget = Math.max(raw.playback.ramMaxMb || 0, MIN_RAM_BUDGET_MB);
    syncMediaCache(jobs, budget);
  }, [getTracksForToday]);

  useEffect(() => {
    syncCache();
  }, [rawBundle, syncCache]);

  useEffect(() => {
    let raf = 0;
    const unsub = subscribeMediaCache(() => {
      // gabungkan beberapa selesai-unduh dalam satu render
      if (raf) return;
      raf = window.setTimeout(() => {
        raf = 0;
        setCacheVer((v) => v + 1);
        setCacheStats(getMediaCacheStats());
      }, 400);
    });
    return () => {
      unsub();
      if (raf) clearTimeout(raf);
    };
  }, []);

  const playBgm = useCallback(() => {
    const bgm = bgmRef.current;
    if (!bgm || azanLockRef.current || callBusyRef.current) return;
    if (!bgm.getAttribute('src') && trackListRef.current.length > 0) {
      bgm.src = getCachedUrl(trackListRef.current[trackIdxRef.current] || trackListRef.current[0]);
    }
    if (!bgm.getAttribute('src')) return;
    musicIntentRef.current = true;
    bgm.play()
      .then(() => {
        if (!azanLockRef.current && !callBusyRef.current) updateBgmStatus('playing');
      })
      .catch(() => {
        if (!azanLockRef.current && !callBusyRef.current) {
          updateBgmStatus(bgm.error ? 'err' : 'off');
        }
      });
  }, [updateBgmStatus]);

  const toggleBgm = useCallback(() => {
    const bgm = bgmRef.current;
    if (!bgm || azanLockRef.current || callBusyRef.current) return;
    if (bgm.paused) {
      playBgm();
    } else {
      musicIntentRef.current = false;
      bgm.pause();
      updateBgmStatus('off');
    }
  }, [playBgm, updateBgmStatus]);

  const applyMusicForToday = useCallback(
    (force = false) => {
      const bgm = bgmRef.current;
      if (!bgm) return;
      const now = new Date();
      const key = ymd(now);
      const tracks = getTracksForToday(now);
      const sig = `${key}|${tracks.join('|')}`;
      if (!force && trackDayRef.current === sig) return;

      const wasPlaying = !bgm.paused || musicIntentRef.current;
      trackDayRef.current = sig;
      trackListRef.current = shuffle(tracks);
      trackIdxRef.current = 0;
      trackIsFridayRef.current = now.getDay() === 5;
      bgm.loop = trackListRef.current.length === 1;

      if (trackListRef.current.length === 0) {
        bgm.pause();
        bgm.removeAttribute('src');
        updateBgmStatus('off');
        return;
      }

      bgm.src = getCachedUrl(trackListRef.current[0]);
      syncCache();
      if (wasPlaying) playBgm();
    },
    [getTracksForToday, playBgm, syncCache, updateBgmStatus]
  );

  // Sync tracks whenever bundle.mediaAssets updates
  useEffect(() => {
    applyMusicForToday(false);
  }, [bundle.mediaAssets, applyMusicForToday]);

  /* ---- CALL & ANNOUNCEMENT QUEUE ---- */
  const finishCall = useCallback(
    (resume: boolean) => {
      if (!callBusyRef.current) return;
      callBusyRef.current = false;
      if (callTimerRef.current) clearTimeout(callTimerRef.current);
      if (callGapTimerRef.current) clearTimeout(callGapTimerRef.current);
      callRepeatLeftRef.current = 0;
      const callEl = callAudioRef.current;
      if (callEl) {
        try {
          callEl.pause();
          callEl.removeAttribute('src');
          callEl.load();
        } catch {}
      }
      if (tvVideoRef.current) {
        tvVideoRef.current.muted = !bundleRef.current.playback.videoWithSound;
      }
      const hadMusic = callMusicWasRef.current;
      callMusicWasRef.current = false;
      if (!resume) return;
      if (hadMusic && !azanLockRef.current) playBgm();
      else if (!azanLockRef.current) {
        updateBgmStatus(bgmRef.current?.paused ? 'off' : 'playing');
      }
    },
    [playBgm, updateBgmStatus]
  );

  const pumpCall = useCallback(() => {
    if (callBusyRef.current || azanLockRef.current) return;
    const now = Date.now();
    callQueueRef.current = callQueueRef.current.filter((x) => x.exp > now);
    const idx = callQueueRef.current.findIndex((x) => !x.at || x.at <= now);
    if (idx < 0) return;

    const item = callQueueRef.current.splice(idx, 1)[0];
    const callEl = callAudioRef.current;
    if (!callEl || item.urls.length === 0) return;

    callBusyRef.current = true;
    const bgm = bgmRef.current;
    callMusicWasRef.current = callMusicWasRef.current || Boolean(bgm && !bgm.paused);
    if (bgm && !bgm.paused) bgm.pause();
    updateBgmStatus('call');
    if (tvVideoRef.current) tvVideoRef.current.muted = true;

    callUrlsRef.current = item.urls;
    callUrlIdxRef.current = 0;
    callRepeatLeftRef.current = Math.max(1, item.repeat || 1);
    callGapSecRef.current = item.gapSec ?? 1.5;
    callMaxSecRef.current = item.maxSec || 90;

    callEl.src = getCachedUrl(item.urls[0]);
    callEl.play().catch(() => finishCall(true));
    if (callTimerRef.current) clearTimeout(callTimerRef.current);
    callTimerRef.current = setTimeout(() => {
      if (callBusyRef.current) finishCall(true);
    }, callMaxSecRef.current * 1000);
  }, [finishCall, updateBgmStatus]);

  const enqueueCall = useCallback(
    (item: CallQueueItem) => {
      if (!bundleRef.current.integrations.panggilEnabled && !item.isAnn) return;
      callQueueRef.current.push(item);
      pumpCall();
    },
    [pumpCall]
  );

  const findCallUrlsForName = useCallback((officerName: string): string[] => {
    const clean = officerName.trim().toLowerCase();
    const first = clean.split(/\s+/)[0];
    const noSp = clean.replace(/\s+/g, '');
    const assets = bundleRef.current.mediaAssets.filter(
      (m) => m.category === 'panggilan' && m.isActive
    );
    const matched = assets
      .filter((m) => {
        const lbl = (m.label || '').trim().toLowerCase();
        const metaNm = String(m.metadata?.officerName || '').trim().toLowerCase();
        const fn = (m.fileName || '').toLowerCase();
        return (
          lbl === clean ||
          lbl === first ||
          lbl === noSp ||
          metaNm === clean ||
          metaNm === first ||
          fn.startsWith(first + '.')
        );
      })
      .map((m) => m.fileUrl);

    if (matched.length > 0) return matched;
    return [`/assets/audio/panggilan/${encodeURIComponent(first)}.mp3`];
  }, []);

  const findPegawaiCallUrls = useCallback((): string[] => {
    const assets = bundleRef.current.mediaAssets.filter(
      (m) =>
        m.category === 'panggilan' &&
        m.isActive &&
        (m.metadata?.role === 'pegawai' || m.label.toLowerCase().includes('pegawai'))
    );
    if (assets.length > 0) return assets.map((a) => a.fileUrl);
    return ['/assets/audio/panggilan/panggilan%20pegawai.mp3'];
  }, []);

  /* ========== 6. VIDEO SLIDE PLAYBACK ========== */
  const advanceCycleRef = useRef<() => void>(() => {});

  const loadVideoItem = useCallback((idx: number) => {
    const items = vidItemsRef.current;
    const item = items[idx];
    if (!item) {
      vidActiveRef.current = false;
      advanceCycleRef.current();
      return;
    }

    vidIdxRef.current = idx;
    setVidIdx(idx);
    if (vidMissTimerRef.current) clearTimeout(vidMissTimerRef.current);
    setVidMissing(null);

    const n = items.length;
    setVidBadgeText(`${item.label}${n > 1 ? ` · ${idx + 1}/${n}` : ''}`);
    const isImg = item.type === 'image';
    vidImgModeRef.current = isImg;
    setVidIsImg(isImg);

    const videoEl = tvVideoRef.current;
    if (isImg) {
      if (videoEl) {
        videoEl.pause();
        videoEl.removeAttribute('src');
        try {
          videoEl.load();
        } catch {}
      }
      vidImgLeftRef.current = (item.seconds || 10) * 1000;
      setVidImgSrc(getCachedUrl(item.url));
    } else if (videoEl) {
      setVidImgSrc('');
      videoEl.muted = bundleRef.current.playback.videoWithSound ? callBusyRef.current : true;
      videoEl.src = getCachedUrl(item.url);
      videoEl.play().catch(() => {
        videoEl.muted = true;
        videoEl.play().catch(() => {});
      });
    }
  }, []);

  const nextVideoItem = useCallback(() => {
    if (!vidActiveRef.current) return;
    if (vidIdxRef.current + 1 < vidItemsRef.current.length) {
      loadVideoItem(vidIdxRef.current + 1);
    } else {
      vidActiveRef.current = false;
      if (!azanLockRef.current) advanceCycleRef.current();
    }
  }, [loadVideoItem]);

  const stopSlideVideo = useCallback(() => {
    vidActiveRef.current = false;
    if (vidMissTimerRef.current) clearTimeout(vidMissTimerRef.current);
    const videoEl = tvVideoRef.current;
    if (videoEl) {
      videoEl.pause();
    }
    if (wasMusicBeforeVideoRef.current) {
      wasMusicBeforeVideoRef.current = false;
      if (callBusyRef.current) callMusicWasRef.current = true;
      else playBgm();
    }
  }, [playBgm]);

  const startSlideVideo = useCallback(
    (slide: SlideConfig) => {
      const content = (slide.content || {}) as Partial<VideoSlideContent>;
      const items = content.items || [];
      vidItemsRef.current = items;
      if (items.length === 0) {
        setVidMissing('Belum ada video atau poster di slide ini. Tambahkan melalui Panel Admin.');
        return;
      }

      const pb = bundleRef.current.playback;
      if (pb.videoWithSound && pb.videoPauseMusic && bgmRef.current) {
        wasMusicBeforeVideoRef.current = !bgmRef.current.paused;
        if (wasMusicBeforeVideoRef.current) {
          bgmRef.current.pause();
          updateBgmStatus(callBusyRef.current ? 'call' : 'off');
        }
      }
      vidActiveRef.current = true;
      loadVideoItem(0);
    },
    [loadVideoItem, updateBgmStatus]
  );

  /* ========== 7. SHOW SLIDE & AZAN LOCK ========== */
  const releaseAzanLock = useCallback(
    (holdMusic = false) => {
      if (azanLockRef.current) {
        azanFinishedRef.current[azanLockRef.current.key] = true;
      }
      azanLockRef.current = null;
      const azEl = azanAudioRef.current;
      if (azEl) {
        try {
          azEl.pause();
          azEl.currentTime = 0;
        } catch {}
      }
      if (azanAudioStateRef.current === '🔊 sedang diputar') {
        azanAudioStateRef.current = 'siap';
      }
      if (musicBeforeAzanRef.current) {
        musicBeforeAzanRef.current = false;
        if (holdMusic) callMusicWasRef.current = true;
        else playBgm();
      } else {
        updateBgmStatus(bgmRef.current?.paused ? 'off' : 'playing');
      }
    },
    [playBgm, updateBgmStatus]
  );

  const showSlideByIndex = useCallback(
    (nextIdx: number) => {
      const list = enabledSlidesRef.current;
      if (list.length === 0) return;
      const safeIdx = ((nextIdx % list.length) + list.length) % list.length;
      const prevSlide = list[viewIndexRef.current];
      const nextSlide = list[safeIdx];

      if (azanLockRef.current && nextSlide.type !== 'azan') {
        releaseAzanLock(false);
      }

      if (prevSlide?.type === 'video' && nextSlide.type !== 'video') {
        stopSlideVideo();
      }

      viewIndexRef.current = safeIdx;
      setViewIndex(safeIdx);

      if (nextSlide.type === 'matrix') {
        scrollPosRef.current = 0;
        pauseTimerRef.current = 2200;
        if (rowsRef.current) rowsRef.current.style.transform = 'translate3d(0,0,0)';
        if (mxWrapRef.current) mxWrapRef.current.scrollTop = 0;
        setProg(0);
      } else if (nextSlide.type === 'poster') {
        const pc = (nextSlide.content || {}) as Partial<PosterSlideContent>;
        const count = Math.max(1, pc.slides?.length || 1);
        const each = pc.photoEachSec || bundleRef.current.playback.photoEachSec || 5;
        holdTotalRef.current = count * each * 1000;
        holdTimerRef.current = holdTotalRef.current;
        setPrevPhotoIdx(-1);
        setPhotoIdx(0);
      } else if (nextSlide.type === 'video') {
        holdTotalRef.current = (bundleRef.current.playback.videoSafetySec || 300) * 1000;
        holdTimerRef.current = holdTotalRef.current;
        startSlideVideo(nextSlide);
      } else {
        holdTotalRef.current = Math.max(4, nextSlide.durationSec || 12) * 1000;
        holdTimerRef.current = holdTotalRef.current;
      }
    },
    [releaseAzanLock, setProg, startSlideVideo, stopSlideVideo]
  );

  const endAzanLock = useCallback(() => {
    const willCall = bundleRef.current.integrations.panggilEnabled;
    releaseAzanLock(willCall);
    showSlideByIndex(0);
    if (willCall) {
      const now = Date.now();
      enqueueCall({
        urls: findPegawaiCallUrls(),
        repeat: 1,
        gapSec: 1.5,
        maxSec: bundleRef.current.integrations.panggilMaxSec || 90,
        at: now + (bundleRef.current.integrations.panggilPegawaiDelaySec || 3) * 1000,
        exp: now + 300000,
      });
    }
  }, [enqueueCall, findPegawaiCallUrls, releaseAzanLock, showSlideByIndex]);

  const startAzanLock = useCallback(
    (key: string, p: 'zuhur' | 'ashar', now: Date) => {
      azanDoneRef.current[key] = true;
      const musicFromCall = callBusyRef.current && callMusicWasRef.current;
      if (callBusyRef.current) finishCall(false);
      musicBeforeAzanRef.current =
        wasMusicBeforeVideoRef.current || Boolean(bgmRef.current && !bgmRef.current.paused) || musicFromCall;
      wasMusicBeforeVideoRef.current = false;
      pausedRef.current = false;

      const maxMin = bundleRef.current.integrations.azanMaxMin || 10;
      azanLockRef.current = {
        key,
        p,
        startedAt: now.getTime(),
        until: now.getTime() + maxMin * 60000,
      };
      bgmRef.current?.pause();
      updateBgmStatus('azan');

      const azanIdx = enabledSlidesRef.current.findIndex((s) => s.type === 'azan');
      if (azanIdx >= 0) showSlideByIndex(azanIdx);

      holdTotalRef.current = maxMin * 60000;
      holdTimerRef.current = holdTotalRef.current;

      const azEl = azanAudioRef.current;
      if (azEl && bundleRef.current.integrations.azanSoundEnabled) {
        const cat = p === 'zuhur' ? 'azan_zuhur' : 'azan_ashar';
        const candidates = bundleRef.current.mediaAssets
          .filter((m) => m.category === cat && m.isActive)
          .map((m) => m.fileUrl);
        const src =
          candidates[0] ||
          (p === 'zuhur'
            ? '/assets/audio/azan/AZAN_SOUND_ZUHUR.mp3'
            : '/assets/audio/azan/AZAN_SOUND_ASHAR.mp3');
        azEl.src = getCachedUrl(src);
        azEl.currentTime = 0;
        azEl
          .play()
          .then(() => {
            azanAudioStateRef.current = '🔊 sedang diputar';
          })
          .catch(() => {
            azanAudioStateRef.current = '⚠️ diblokir browser (klik layar sekali)';
            if (azanLockRef.current) {
              const noAud = (bundleRef.current.integrations.azanNoAudioMin || 4) * 60000;
              azanLockRef.current.until = Math.min(
                azanLockRef.current.until,
                azanLockRef.current.startedAt + noAud
              );
            }
          });
      }
    },
    [finishCall, showSlideByIndex, updateBgmStatus]
  );

  /* ========== 8. POSTER SUB-SLIDE TIMER ========== */
  const currentSlide = enabledSlides[viewIndex];

  const posterSlideId = currentSlide?.type === 'poster' ? currentSlide.id : null;
  const posterCount =
    currentSlide?.type === 'poster'
      ? ((currentSlide.content || {}) as Partial<PosterSlideContent>).slides?.length || 0
      : 0;
  const posterEachSec =
    currentSlide?.type === 'poster'
      ? ((currentSlide.content || {}) as Partial<PosterSlideContent>).photoEachSec || 0
      : 0;

  useEffect(() => {
    if (!posterSlideId || posterCount <= 1) return;
    const eachSec = posterEachSec || bundle.playback.photoEachSec || 5;
    const list = { length: posterCount };

    const iv = setInterval(() => {
      if (pausedRef.current) return;
      setPhotoIdx((prev) => {
        setPrevPhotoIdx(prev);
        return (prev + 1) % list.length;
      });
    }, eachSec * 1000);

    return () => clearInterval(iv);
  }, [posterSlideId, posterCount, posterEachSec, bundle.playback.photoEachSec]);

  /* ========== 9. CYCLE & ANIMATION LOOP ========== */
  const availableMonths = useMemo(() => {
    const keys = Object.keys(dataBulan)
      .map((k) => parseInt(k, 10))
      .filter((m) => !Number.isNaN(m) && Array.isArray(dataBulan[m]) && dataBulan[m].length > 0)
      .sort((a, b) => a - b);
    return keys.length ? keys : [getRealNow().m];
  }, [dataBulan, getRealNow]);

  const jumpToMonth = useCallback(
    (m: number) => {
      const real = getRealNow();
      setActiveMonth(m);
      setActiveDay(m === real.m ? real.d : 1);
      showSlideByIndex(0);
    },
    [getRealNow, showSlideByIndex]
  );

  useEffect(() => {
    advanceCycleRef.current = () => {
      const list = enabledSlidesRef.current;
      if (list.length === 0) return;
      const real = getRealNow();
      if (focusCurrentMonthRef.current) {
        if (activeMonthRef.current !== real.m) {
          setActiveMonth(real.m);
          setActiveDay(real.d);
          showSlideByIndex(0);
          return;
        }
        if (viewIndexRef.current < list.length - 1) {
          showSlideByIndex(viewIndexRef.current + 1);
        } else {
          setActiveMonth(real.m);
          setActiveDay(real.d);
          showSlideByIndex(0);
        }
        return;
      }
      if (viewIndexRef.current < list.length - 1) {
        showSlideByIndex(viewIndexRef.current + 1);
      } else {
        const idx = availableMonths.indexOf(activeMonthRef.current);
        const nextM = availableMonths[(idx + 1) % availableMonths.length];
        jumpToMonth(nextM);
      }
    };
  }, [availableMonths, getRealNow, jumpToMonth, showSlideByIndex]);

  useEffect(() => {
    let rafId = 0;
    const loop = (t: number) => {
      rafId = requestAnimationFrame(loop);
      const frameMs = bundleRef.current.theme.frameMs || 33;
      const elapsed = t - lastFrameRef.current;
      if (elapsed < frameMs) return;
      const dt = Math.min(elapsed, 100);
      lastFrameRef.current = t;

      if (pausedRef.current) return;

      const list = enabledSlidesRef.current;
      const slide = list[viewIndexRef.current];
      if (!slide) return;

      if (slide.type === 'matrix') {
        const sc = scRef.current;
        const rowsEl = rowsRef.current;
        if (!sc || !rowsEl) return;
        const maxScroll = Math.max(0, rowsEl.offsetHeight - sc.clientHeight);
        if (pauseTimerRef.current > 0) {
          pauseTimerRef.current -= dt;
          if (scrollPosRef.current === -1 && pauseTimerRef.current <= 0) {
            scrollPosRef.current = 0;
            advanceCycleRef.current();
          }
        } else {
          scrollPosRef.current += dt * (bundleRef.current.playback.scrollSpeed || 0.048);
          const pos = Math.min(scrollPosRef.current, maxScroll);
          rowsEl.style.transform = `translate3d(0,${(-pos).toFixed(1)}px,0)`;
          setProg(maxScroll > 0 ? (pos / maxScroll) * 100 : 100);
          if (pos >= maxScroll - 2) {
            pauseTimerRef.current = 1800;
            scrollPosRef.current = -1;
          }
        }
      } else {
        holdTimerRef.current -= dt;
        setProg(((holdTotalRef.current - holdTimerRef.current) / Math.max(1, holdTotalRef.current)) * 100);

        if (slide.type === 'video' && vidActiveRef.current) {
          let frac = 0;
          const totalItems = Math.max(1, vidItemsRef.current.length);
          if (vidImgModeRef.current) {
            const tot = (vidItemsRef.current[vidIdxRef.current]?.seconds || 10) * 1000;
            vidImgLeftRef.current -= dt;
            frac = Math.max(0, Math.min(1, 1 - vidImgLeftRef.current / tot));
            if (vidImgLeftRef.current <= 0) nextVideoItem();
          } else if (tvVideoRef.current && tvVideoRef.current.duration > 0) {
            frac = tvVideoRef.current.currentTime / tvVideoRef.current.duration;
          }
          setProg(((vidIdxRef.current + frac) / totalItems) * 100);
        }

        if (azanLockRef.current && azanAudioRef.current && azanAudioRef.current.duration > 0 && !azanAudioRef.current.paused) {
          setProg((azanAudioRef.current.currentTime / azanAudioRef.current.duration) * 100);
        }

        if (holdTimerRef.current <= 0 && !azanLockRef.current) {
          advanceCycleRef.current();
        }
      }
    };

    rafId = requestAnimationFrame((t) => {
      lastFrameRef.current = t;
      loop(t);
    });
    return () => cancelAnimationFrame(rafId);
  }, [nextVideoItem, setProg]);

  /* ========== 10. PRAYER TIMES, CLOCK & SCHEDULER TICK ========== */
  const loadPrayer = useCallback(async () => {
    const now = new Date();
    const dayKey = ymd(now);
    const cacheKey = `prayer_${dayKey}`;
    const cached = lsGet<typeof FALLBACK_TIMES>(cacheKey);
    if (cached) {
      prayerTodayRef.current = toPrayerDates(cached, now);
      prayerOkRef.current = true;
      prayerDayRef.current = dayKey;
      return;
    }
    try {
      const integ = bundleRef.current.integrations;
      const url = `https://api.aladhan.com/v1/timings/${pad2(now.getDate())}-${pad2(now.getMonth() + 1)}-${now.getFullYear()}?latitude=${integ.lat}&longitude=${integ.lon}&method=${integ.prayerMethod}&timezonestring=Asia/Jakarta`;
      const res = await fetch(url);
      const j = await res.json();
      const t = j.data.timings;
      const cut = (s: string) => String(s).slice(0, 5);
      const obj = {
        subuh: cut(t.Fajr),
        zuhur: cut(t.Dhuhr),
        ashar: cut(t.Asr),
        maghrib: cut(t.Maghrib),
        isya: cut(t.Isha),
      };
      lsSet(cacheKey, obj);
      prayerTodayRef.current = toPrayerDates(obj, now);
      prayerOkRef.current = true;
    } catch {
      prayerTodayRef.current = toPrayerDates(FALLBACK_TIMES, now);
      prayerOkRef.current = false;
      prayerRetryRef.current = Date.now() + 300000;
    }
    prayerDayRef.current = dayKey;
  }, []);

  useEffect(() => {
    loadPrayer();

    const tick = () => {
      const now = new Date();
      setClockText(
        now
          .toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false })
          .replace(/\./g, ':')
      );
      setDateText(
        now.toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
      );

      applyMusicForToday(false);

      // Watchdog musik
      if (
        musicIntentRef.current &&
        !azanLockRef.current &&
        !callBusyRef.current &&
        !wasMusicBeforeVideoRef.current &&
        bgmRef.current &&
        bgmRef.current.getAttribute('src') &&
        !bgmRef.current.error &&
        (bgmRef.current.paused || bgmRef.current.ended)
      ) {
        playBgm();
      }

      const dayKey = ymd(now);
      if (prayerDayRef.current !== dayKey || (!prayerOkRef.current && Date.now() >= prayerRetryRef.current)) {
        loadPrayer();
      }

      const pt = prayerTodayRef.current;
      const integ = bundleRef.current.integrations;

      // Check Azan Alert
      if (integ.azanAlertEnabled && prayerOkRef.current) {
        if (azanLockRef.current) {
          if (now.getTime() >= azanLockRef.current.until) endAzanLock();
        } else {
          for (const p of ['zuhur', 'ashar'] as const) {
            const t = pt[p].getTime();
            const key = dayKey + p;
            if (azanDoneRef.current[key] || now.getTime() < t) continue;
            if (now.getTime() - t <= (integ.azanLateTolSec || 90) * 1000) {
              startAzanLock(key, p, now);
              break;
            }
            azanDoneRef.current[key] = true;
            azanFinishedRef.current[key] = true;
          }
        }
      }

      // Check Officer Calls
      if (integ.panggilEnabled && prayerOkRef.current) {
        const entry = mergedAzanRef.current[dayKey];
        if (entry) {
          for (const p of ['zuhur', 'ashar'] as const) {
            const nm = entry[p];
            if (!nm) continue;
            const t = pt[p].getTime();
            for (const mnt of integ.panggilMenit || [5, 1]) {
              const trg = t - mnt * 60000;
              const key = `${dayKey}${p}call${mnt}`;
              if (callDoneRef.current[key] || now.getTime() < trg) continue;
              callDoneRef.current[key] = true;
              if (now.getTime() - trg <= (integ.panggilLateTolSec || 60) * 1000 && now.getTime() < t) {
                enqueueCall({
                  urls: findCallUrlsForName(nm),
                  repeat: Math.max(1, integ.panggilUlang || 3),
                  gapSec: integ.panggilGapSec || 2,
                  maxSec: integ.panggilMaxSec || 90,
                  exp: t,
                });
              }
            }
          }
        }
      }

      // Check Pengumuman Terjadwal (from Supabase mediaAssets category='pengumuman')
      if (integ.pengumumanEnabled) {
        const anns = bundleRef.current.mediaAssets.filter(
          (m) => m.category === 'pengumuman' && m.isActive
        );
        for (const a of anns) {
          const jam = String(a.metadata?.jam || '');
          if (!jam) continue;
          const hari = Array.isArray(a.metadata?.hari) ? (a.metadata.hari as number[]) : [0, 1, 2, 3, 4, 5, 6];
          if (hari.length && !hari.includes(now.getDay())) continue;
          const [h, m] = jam.split(':').map(Number);
          if (!Number.isFinite(h) || !Number.isFinite(m)) continue;
          const t = new Date(now.getFullYear(), now.getMonth(), now.getDate(), h, m, 0, 0).getTime();
          const key = `${dayKey}ann${a.id}`;
          if (annDoneRef.current[key] || now.getTime() < t) continue;
          annDoneRef.current[key] = true;
          if (now.getTime() - t <= (integ.pengumumanLateTolSec || 60) * 1000) {
            enqueueCall({
              isAnn: true,
              urls: [a.fileUrl],
              repeat: Math.max(1, Number(a.metadata?.ulang || 1)),
              gapSec: integ.pengumumanGapSec || 1.5,
              maxSec: integ.pengumumanMaxSec || 120,
              exp: t + (integ.pengumumanExpireSec || 300) * 1000,
            });
          }
        }
      }

      pumpCall();

      // Compute Prayer Snapshot for UI
      const alertMs = (integ.azanAlertMin || 5) * 60000;
      const states = {} as PrayerSnapshot['states'];
      const times = {} as PrayerSnapshot['times'];
      for (const [k] of PRAYERS) {
        times[k] = hhmm(pt[k]);
        const t = pt[k].getTime();
        const key = dayKey + k;
        if (now.getTime() < t) states[k] = 'before';
        else if (azanLockRef.current?.p === k) states[k] = 'live';
        else if (azanFinishedRef.current[key]) states[k] = 'after';
        else states[k] = now.getTime() < t + alertMs ? 'live' : 'after';
      }

      const liveKey = PRAYERS.map((x) => x[0]).find((k) => states[k] === 'live') || null;
      const firstBefore = PRAYERS.find(([k]) => states[k] === 'before') || null;
      let bannerLabel = 'MENUJU WAKTU SHOLAT BERIKUTNYA';
      let bannerTitle = '';
      let bannerCountdown = '--:--:--';
      if (liveKey) {
        const nm = PRAYERS.find((x) => x[0] === liveKey)![1];
        bannerLabel = 'WAKTU SHOLAT TELAH TIBA';
        bannerTitle = `🔔 Waktu ${nm} · ${hhmm(pt[liveKey])} WIB`;
        bannerCountdown = 'SEKARANG';
      } else if (firstBefore) {
        bannerTitle = `${firstBefore[1]} · ${hhmm(pt[firstBefore[0]])} WIB`;
        bannerCountdown = fmtCd(pt[firstBefore[0]].getTime() - now.getTime());
      } else {
        const tmrw = new Date(pt.subuh.getTime() + 86400000);
        bannerTitle = `Subuh (besok) · ${hhmm(tmrw)} WIB`;
        bannerCountdown = fmtCd(tmrw.getTime() - now.getTime());
      }

      setPrayerSnapshot({
        times,
        states,
        nextKey: firstBefore ? firstBefore[0] : null,
        bannerLive: Boolean(liveKey),
        bannerLabel,
        bannerTitle,
        bannerCountdown,
        officerToday: mergedAzanRef.current[dayKey] || null,
        statusLine: `${azanSyncMsgRef.current} · Jadwal: ${prayerOkRef.current ? `Kemenag RI (${integ.kotaLabel})` : 'perkiraan offline'} · Suara azan: ${azanAudioStateRef.current}`,
      });
    };

    tick();
    const iv = setInterval(tick, 1000);
    return () => clearInterval(iv);
  }, [applyMusicForToday, endAzanLock, enqueueCall, findCallUrlsForName, loadPrayer, playBgm, pumpCall, startAzanLock]);

  /* ========== 11. GOOGLE SHEETS SYNC (MATRIKS & PETUGAS AZAN) ========== */
  useEffect(() => {
    const syncMatrix = async () => {
      const apiUrl = bundleRef.current.integrations.apiUrl;
      if (!apiUrl) return;
      try {
        const res = await fetch(apiUrl);
        const payload = await res.json();
        if (payload && typeof payload === 'object') {
          const monthsData = payload.months || payload;
          const nextMonths: Record<number, MatrixRowTuple[]> = { ...DEFAULT_DATA_BULAN };
          Object.entries(monthsData).forEach(([mKey, rows]) => {
            const mIdx = parseInt(mKey, 10);
            if (!Number.isNaN(mIdx) && mIdx >= 0 && mIdx <= 11 && Array.isArray(rows) && rows.length) {
              nextMonths[mIdx] = rows as MatrixRowTuple[];
            }
          });
          setDataBulan(nextMonths);
          if (payload.holidays && typeof payload.holidays === 'object') {
            setHolidaysBulan(payload.holidays);
          }
        }
        const jam = new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
        setSyncState('ok');
        setSyncText(`Terhubung Spreadsheet · Update ${jam}`);
      } catch {
        setSyncState('err');
        setSyncText('Gagal Sinkronisasi (Menampilkan Data Terakhir)');
      }
    };

    const syncAzan = async () => {
      const azUrl = bundleRef.current.integrations.azanApiUrl;
      if (!azUrl) {
        azanSyncMsgRef.current = 'Petugas: data Firebase / lokal';
        return;
      }
      try {
        const res = await fetch(azUrl);
        const p = await res.json();
        if (p && p.azan && typeof p.azan === 'object') {
          setSheetAzanData(p.azan);
          lsSet('azan_data', p.azan);
          const jam = new Date()
            .toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })
            .replace('.', ':');
          azanSyncMsgRef.current = `Petugas: terhubung Spreadsheet · update ${jam}`;
        }
      } catch {
        azanSyncMsgRef.current = 'Petugas: data Firebase / cadangan lokal';
      }
    };

    syncMatrix();
    syncAzan();
    const iv1 = setInterval(syncMatrix, Math.max(15, bundle.integrations.syncIntervalSec || 60) * 1000);
    const iv2 = setInterval(syncAzan, Math.max(15, bundle.integrations.azanSyncIntervalSec || 60) * 1000);
    return () => {
      clearInterval(iv1);
      clearInterval(iv2);
    };
  }, [bundle.integrations.apiUrl, bundle.integrations.azanApiUrl, bundle.integrations.syncIntervalSec, bundle.integrations.azanSyncIntervalSec]);

  /* ========== 12. AUDIO & VIDEO ELEMENT EVENTS ========== */
  useEffect(() => {
    const bgm = bgmRef.current;
    const azanEl = azanAudioRef.current;
    const callEl = callAudioRef.current;
    const vidEl = tvVideoRef.current;

    const onBgmEnded = () => {
      if (!bgm) return;
      if (trackListRef.current.length > 1) {
        trackIdxRef.current = (trackIdxRef.current + 1) % trackListRef.current.length;
        bgm.src = getCachedUrl(trackListRef.current[trackIdxRef.current]);
      } else {
        try {
          bgm.currentTime = 0;
        } catch {}
      }
      if (!azanLockRef.current && !callBusyRef.current) playBgm();
    };

    const onAzanEnded = () => {
      azanAudioStateRef.current = 'selesai';
      if (azanLockRef.current) endAzanLock();
    };

    const onCallEnded = () => {
      if (!callBusyRef.current || !callEl) return;
      callRepeatLeftRef.current--;
      if (callRepeatLeftRef.current > 0) {
        callGapTimerRef.current = setTimeout(() => {
          if (!callBusyRef.current) return;
          callEl.currentTime = 0;
          callEl.play().catch(() => finishCall(true));
        }, Math.max(0, callGapSecRef.current) * 1000);
      } else {
        finishCall(true);
      }
    };

    const onCallError = () => {
      if (!callBusyRef.current || !callEl) return;
      callUrlIdxRef.current++;
      if (callUrlIdxRef.current < callUrlsRef.current.length) {
        callEl.src = getCachedUrl(callUrlsRef.current[callUrlIdxRef.current]);
        callEl.play().catch(() => finishCall(true));
      } else {
        finishCall(true);
      }
    };

    const onVidEnded = () => {
      if (vidActiveRef.current && !vidImgModeRef.current) nextVideoItem();
    };

    const onVidError = () => {
      if (!vidActiveRef.current || vidImgModeRef.current) return;
      setVidMissing(vidItemsRef.current[vidIdxRef.current]?.url || 'File video tidak dapat diputar');
      vidMissTimerRef.current = setTimeout(
        nextVideoItem,
        (bundleRef.current.playback.videoMissingSec || 6) * 1000
      );
    };

    bgm?.addEventListener('ended', onBgmEnded);
    azanEl?.addEventListener('ended', onAzanEnded);
    callEl?.addEventListener('ended', onCallEnded);
    callEl?.addEventListener('error', onCallError);
    vidEl?.addEventListener('ended', onVidEnded);
    vidEl?.addEventListener('error', onVidError);

    return () => {
      bgm?.removeEventListener('ended', onBgmEnded);
      azanEl?.removeEventListener('ended', onAzanEnded);
      callEl?.removeEventListener('ended', onCallEnded);
      callEl?.removeEventListener('error', onCallError);
      vidEl?.removeEventListener('ended', onVidEnded);
      vidEl?.removeEventListener('error', onVidError);
    };
  }, [endAzanLock, finishCall, nextVideoItem, playBgm]);

  /* ========== 13. KEYBOARD / TV REMOTE, WAKE LOCK, AUTO-HIDE CURSOR ========== */
  useEffect(() => {
    const unlock = (e: Event) => {
      document.removeEventListener('pointerdown', unlock);
      document.removeEventListener('keydown', unlock);
      if ((e.target as HTMLElement | null)?.closest?.('#bgmBtn')) return;
      if (bgmRef.current?.paused && !azanLockRef.current && !callBusyRef.current) {
        playBgm();
      }
    };
    document.addEventListener('pointerdown', unlock);
    document.addEventListener('keydown', unlock);

    let curTimer: ReturnType<typeof setTimeout> | null = null;
    const onMove = () => {
      setIdleCursor(false);
      if (curTimer) clearTimeout(curTimer);
      curTimer = setTimeout(() => setIdleCursor(true), 4000);
    };
    document.addEventListener('mousemove', onMove);
    onMove();

    const keepAwake = () => {
      try {
        if ('wakeLock' in navigator && navigator.wakeLock) {
          navigator.wakeLock.request('screen').catch(() => {});
        }
      } catch {}
    };
    keepAwake();
    const onVis = () => {
      if (!document.hidden) keepAwake();
    };
    document.addEventListener('visibilitychange', onVis);

    const onKey = (e: KeyboardEvent) => {
      const k = e.key;
      const kl = k.toLowerCase();
      if (k === ' ' || k === 'Enter' || k === 'MediaPlayPause') {
        e.preventDefault();
        pausedRef.current = !pausedRef.current;
        if (tvVideoRef.current && enabledSlidesRef.current[viewIndexRef.current]?.type === 'video') {
          if (pausedRef.current) tvVideoRef.current.pause();
          else tvVideoRef.current.play().catch(() => {});
        }
        showToast(pausedRef.current ? '⏸ Tayangan Dijeda' : '▶️ Tayangan Dilanjutkan');
      } else if (k === 'ArrowRight') {
        const idx = availableMonths.indexOf(activeMonthRef.current);
        jumpToMonth(availableMonths[(idx + 1) % availableMonths.length]);
      } else if (k === 'ArrowLeft') {
        const idx = availableMonths.indexOf(activeMonthRef.current);
        jumpToMonth(availableMonths[(idx - 1 + availableMonths.length) % availableMonths.length]);
      } else if (k === 'ArrowUp') {
        e.preventDefault();
        changeVol('music', 1);
      } else if (k === 'ArrowDown') {
        e.preventDefault();
        changeVol('music', -1);
      } else if (k === '+' || k === '=') {
        changeVol('azan', 1);
      } else if (k === '-' || k === '_') {
        changeVol('azan', -1);
      } else if (k === ']' || k === 'PageUp') {
        e.preventDefault();
        changeVol('call', 1);
      } else if (k === '[' || k === 'PageDown') {
        e.preventDefault();
        changeVol('call', -1);
      } else if (kl === 'v') {
        toggleVolPanel();
      } else if (kl === 'r') {
        resetVolumes();
      } else if (kl === 'a') {
        toggleBgm();
      } else if (kl === 's') {
        showSlideByIndex(viewIndexRef.current + 1);
      } else if (bundleRef.current.integrations.azanTestKeys && (kl === 't' || kl === 'y')) {
        if (!azanLockRef.current) {
          startAzanLock(`tes${Date.now()}`, kl === 't' ? 'zuhur' : 'ashar', new Date());
        }
      } else if (bundleRef.current.integrations.azanTestKeys && (kl === 'u' || kl === 'i')) {
        const en = mergedAzanRef.current[ymd(new Date())];
        const nm = en?.[kl === 'u' ? 'zuhur' : 'ashar'];
        if (nm) {
          enqueueCall({
            urls: findCallUrlsForName(nm),
            repeat: 1,
            gapSec: 1.5,
            maxSec: 60,
            exp: Date.now() + 300000,
          });
        }
      } else if (bundleRef.current.integrations.azanTestKeys && kl === 'o') {
        enqueueCall({
          urls: findPegawaiCallUrls(),
          repeat: 1,
          gapSec: 1.5,
          maxSec: 60,
          exp: Date.now() + 300000,
        });
      } else if (bundleRef.current.integrations.azanTestKeys && (kl === 'p' || kl === 'l')) {
        const targetLbl = kl === 'p' ? 'pagi' : 'sore';
        const ann = bundleRef.current.mediaAssets.find(
          (m) => m.category === 'pengumuman' && m.label.toLowerCase().includes(targetLbl)
        );
        if (ann) {
          enqueueCall({
            isAnn: true,
            urls: [ann.fileUrl],
            repeat: 1,
            gapSec: 1.5,
            maxSec: 90,
            exp: Date.now() + 300000,
          });
        }
      } else if (kl === 'm') {
        focusCurrentMonthRef.current = !focusCurrentMonthRef.current;
        showToast(focusCurrentMonthRef.current ? '📌 Fokus Bulan Berjalan' : '🔄 Putar Semua Bulan');
      } else if (k === 'Escape') {
        pausedRef.current = false;
        focusCurrentMonthRef.current = true;
        callQueueRef.current = [];
        if (callBusyRef.current) finishCall(true);
        if (azanLockRef.current) releaseAzanLock(false);
        const r = getRealNow();
        jumpToMonth(r.m);
      }
    };
    document.addEventListener('keydown', onKey);

    return () => {
      document.removeEventListener('pointerdown', unlock);
      document.removeEventListener('keydown', unlock);
      document.removeEventListener('mousemove', onMove);
      document.removeEventListener('visibilitychange', onVis);
      document.removeEventListener('keydown', onKey);
      if (curTimer) clearTimeout(curTimer);
    };
  }, [
    availableMonths,
    changeVol,
    enqueueCall,
    findCallUrlsForName,
    findPegawaiCallUrls,
    finishCall,
    getRealNow,
    jumpToMonth,
    playBgm,
    releaseAzanLock,
    resetVolumes,
    showSlideByIndex,
    showToast,
    startAzanLock,
    toggleBgm,
    toggleVolPanel,
  ]);

  /* ========== 14. COMPUTED VALUES FOR HEADER, KEPALA & TICKER ========== */
  const realNow = getRealNow();
  const isCurrentMonth = activeMonth === realNow.m;
  const rowsData = dataBulan[activeMonth] || EMPTY_ROWS;
  const holidays = holidaysBulan[activeMonth] || EMPTY_DAYS;
  const totalDays = new Date(bundle.identity.year, activeMonth + 1, 0).getDate();

  const kepalaInfo = useMemo(() => {
    if (!rowsData.length) return null;
    const [nm, ev] = rowsData[0];
    if (isCurrentMonth) {
      const todayEv = ev.filter(([s, e]) => activeDay >= s && activeDay <= e);
      const nextEv = ev.find(([s]) => s > activeDay);
      const dow = new Date(bundle.identity.year, activeMonth, activeDay).getDay();
      const isRed = dow === 0 || dow === 6 || holidays.includes(activeDay);
      let cls = 'rd';
      let txt = 'Ada di Kantor · Siap';
      if (todayEv.length) {
        cls = todayEv[0][3];
        txt = todayEv.map((x) => KEPALA_LABEL[x[2]] || x[2]).join(' + ');
      } else if (isRed) {
        cls = 'lb';
        txt = 'Libur Akhir Pekan';
      }
      return {
        nm,
        subTitle: bundle.identity.kepalaTitle,
        cls,
        txt,
        nextLabel: nextEv ? KEPALA_LABEL[nextEv[2]] || nextEv[2] : null,
        nextDates: nextEv
          ? `${nextEv[0] === nextEv[1] ? nextEv[0] : `${nextEv[0]}–${nextEv[1]}`} ${BULAN_SINGKAT[activeMonth]}`
          : null,
        previewSummary: null,
      };
    }
    const summary = ev.length
      ? ev.map(([s, e, l]) => `${s === e ? s : `${s}–${e}`} ${BULAN_SINGKAT[activeMonth]}: ${l}`).join(' • ')
      : 'Ada di Kantor (Belum ada agenda luar)';
    return {
      nm,
      subTitle: `${bundle.identity.kepalaTitle} · PRATINJAU ${BULAN_NAMA[activeMonth].toUpperCase()}`,
      cls: ev.length ? ev[0][3] : 'rd',
      txt: ev.length ? `${ev.length} Agenda Terjadwal` : 'Ada di Kantor',
      nextLabel: null,
      nextDates: null,
      previewSummary: summary,
    };
  }, [rowsData, isCurrentMonth, activeDay, activeMonth, bundle.identity.year, bundle.identity.kepalaTitle, holidays]);

  const tickerText = useMemo(() => {
    const startD = isCurrentMonth ? activeDay : 1;
    const up: string[] = [];
    for (let d = startD; d <= totalDays; d++) {
      const g: Record<string, number> = {};
      rowsData.forEach(([, ev]) => {
        ev.forEach(([s, e, l]) => {
          if (d >= s && d <= e) g[l] = (g[l] || 0) + 1;
        });
      });
      Object.entries(g).forEach(([l, n]) => up.push(`${d} ${BULAN_SINGKAT[activeMonth]}: ${l} (${n} org)`));
    }
    const agendaTxt = up.length
      ? `📌 ${up.join('   •   ')}`
      : `📌 Tidak ada agenda kegiatan tersisa untuk ${BULAN_NAMA[activeMonth]} ${bundle.identity.year}`;
    return `${agendaTxt}      |      ${bundle.identity.tickerMoto}`;
  }, [activeDay, activeMonth, bundle.identity.tickerMoto, bundle.identity.year, isCurrentMonth, rowsData, totalDays]);

  useEffect(() => {
    const tk = tickerRef.current;
    if (!tk) return;
    requestAnimationFrame(() => {
      const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
      const speed = Math.max(1, bundle.playback.tickerRemPerSec || 5);
      const dur = Math.max(35, Math.round(tk.scrollWidth / (rem * speed)));
      tk.style.animationDuration = `${dur}s`;
    });
  }, [tickerText, bundle.playback.tickerRemPerSec]);

  /* ========== 15. SHELL CLASSES & CSS VARS ========== */
  const selectPhoto = useCallback((i: number) => {
    setPhotoIdx((prev) => {
      setPrevPhotoIdx(prev);
      return i;
    });
  }, []);

  const themeStyle = useMemo(() => buildThemeCssVars(bundle.theme), [bundle.theme]);
  const shellClasses = [
    'tv-shell',
    idleCursor ? 'idle' : '',
    bundle.theme.headerFloatAnim ? 'anim-header-float' : '',
    bundle.theme.headerLoudAnim ? 'anim-header-loud' : '',
    bundle.theme.neonBorderEnabled ? 'neon-on' : '',
    bundle.theme.neonShowCornerRing ? 'neon-ring' : '',
    bundle.theme.neonShowGlow ? 'neon-glow' : '',
    currentSlide?.type === 'video' ? 'video-on' : '',
    `tr-${bundle.theme.slideTransition || 'slide-up'}`,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div className={shellClasses} style={themeStyle}>
      {bundle.theme.showBgBlobs && (
        <div className="bg-blobs">
          <i />
          <i />
          <i />
        </div>
      )}

      <div className={`vol-toast ${toastOn ? 'on' : ''}`}>{toastMsg}</div>

      {cacheStats.loading && cacheStats.total > 0 && (
        <div className="tv-preload" aria-hidden>
          ⬇ Menyimpan aset ke RAM {cacheStats.done}/{cacheStats.total} · {Math.round(cacheStats.bytes / 1048576)} MB
        </div>
      )}

      <audio ref={bgmRef} preload="auto" />
      <audio ref={azanAudioRef} preload="auto" />
      <audio ref={callAudioRef} preload="none" />

      {/* HEADER */}
      {bundle.theme.showHeader !== false && (
        <header className="tv-header">
          {(bundle.theme.headerOrder || ['brand', 'months', 'clock']).map((block) => {
            if (block === 'brand') {
              return (
                <div className="brand-wrap" key="brand">
                  {bundle.theme.showLogo !== false && (
                    <div className="bps-badge" title={bundle.identity.agencyName}>
                      {bundle.identity.logoUrl ? (
                        <img src={bundle.identity.logoUrl} alt="Logo BPS" />
                      ) : (
                        <svg viewBox="0 0 120 100" fill="none" xmlns="http://www.w3.org/2000/svg">
                          <path d="M16 74C22 38 48 16 86 14C62 24 44 43 38 74H16Z" fill="#0072BC" />
                          <path d="M42 74C47 46 67 28 99 26C79 35 64 51 59 74H42Z" fill="#7AC143" />
                          <path d="M64 74C68 54 83 41 108 40C93 47 82 59 78 74H64Z" fill="#F7941D" />
                          <text x="60" y="93" textAnchor="middle" fill="#0F294A" fontFamily="Arial,sans-serif" fontWeight="900" fontSize="18" letterSpacing="2">
                            BPS
                          </text>
                        </svg>
                      )}
                    </div>
                  )}
                  <div className="brand">
                    <div className="agency">{bundle.identity.agencyName}</div>
                    <h1>
                      {bundle.identity.dashboardTitle}{' '}
                      <span id="monthTitle">
                        {BULAN_NAMA[activeMonth].toUpperCase()} {bundle.identity.year}
                      </span>
                    </h1>
                    <small>
                      <span>
                        {isCurrentMonth
                          ? `Bulan Berjalan · ${HARI[new Date(bundle.identity.year, activeMonth, activeDay).getDay()]}, ${activeDay} ${BULAN_NAMA[activeMonth]} ${bundle.identity.year}`
                          : `Pratinjau ${BULAN_NAMA[activeMonth]} ${bundle.identity.year} (Bulan Aktif: ${BULAN_NAMA[realNow.m]})`}
                      </span>
                    </small>
                  </div>
                </div>
              );
            }
            if (block === 'months') {
              if (bundle.theme.showMonthsBar === false) return null;
              return (
                <div className="months-bar" key="months" title="Klik bulan untuk melihat jadwal bulan tersebut">
                  {availableMonths.map((idx) => {
                    const cls = [
                      'm-pill',
                      idx === activeMonth ? 'active' : '',
                      idx === realNow.m ? 'now' : '',
                    ]
                      .filter(Boolean)
                      .join(' ');
                    return (
                      <div key={idx} className={cls} onClick={() => jumpToMonth(idx)}>
                        {BULAN_NAMA[idx].toUpperCase()}
                      </div>
                    );
                  })}
                </div>
              );
            }
            if (block === 'clock') {
              if (bundle.theme.showClock === false) return null;
              return (
                <div className="tv-clock" key="clock">
                  {clockText}
                  <small>{dateText}</small>
                </div>
              );
            }
            return null;
          })}
        </header>
      )}

      <div className="prog-wrap">
        <div className="prog-bar" ref={progBarRef} />
      </div>

      {/* KEPALA BPS BAR */}
      {bundle.theme.showKepalaBar !== false && kepalaInfo && (
        <div className="kp">
          <div className="av">
            {bundle.identity.kepalaPhotoUrl ? (
              <img src={bundle.identity.kepalaPhotoUrl} alt={kepalaInfo.nm} />
            ) : (
              kepalaInfo.nm[0]
            )}
          </div>
          <div>
            <small>{kepalaInfo.subTitle}</small>
            <b>{kepalaInfo.nm}</b>
          </div>
          <div className={`st ${kepalaInfo.cls}`}>
            {isCurrentMonth && <span className="pulse-dot" />}
            {kepalaInfo.txt}
          </div>
          <div
            className="nx"
            style={
              kepalaInfo.previewSummary
                ? { maxWidth: '42%', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }
                : undefined
            }
            title={kepalaInfo.previewSummary || undefined}
          >
            {kepalaInfo.previewSummary ? (
              kepalaInfo.previewSummary
            ) : kepalaInfo.nextLabel ? (
              <>
                Berikutnya:{' '}
                <b style={{ fontSize: '.98rem', color: 'var(--accent-d)' }}>{kepalaInfo.nextLabel}</b>
                <br />
                {kepalaInfo.nextDates}
              </>
            ) : (
              'Tidak ada agenda berikutnya bulan ini'
            )}
          </div>
        </div>
      )}

      {/* SLIDES MAIN AREA */}
      <main className="tv-main">
        {enabledSlides.map((slide, idx) => {
          const isOn = idx === viewIndex;
          return (
            <section
              key={slide.id}
              className={`view ${isOn ? 'on' : ''}`}
              style={getSlideOverrideStyle(slide)}
            >
              {slide.type === 'matrix' && (
                <MatrixSlideView
                  slide={slide}
                  year={bundle.identity.year}
                  activeMonth={activeMonth}
                  activeDay={activeDay}
                  isCurrentMonth={isCurrentMonth}
                  rowsData={rowsData}
                  holidays={holidays}
                  theme={bundle.theme}
                  syncState={syncState}
                  syncText={syncText}
                  mxWrapRef={mxWrapRef}
                  scRef={scRef}
                  rowsRef={rowsRef}
                />
              )}
              {slide.type === 'agenda' && (
                <AgendaSlideView
                  slide={slide}
                  year={bundle.identity.year}
                  activeMonth={activeMonth}
                  activeDay={activeDay}
                  isCurrentMonth={isCurrentMonth}
                  rowsData={rowsData}
                  theme={bundle.theme}
                />
              )}
              {slide.type === 'profil' && <ProfilSlideView slide={slide} />}
              {slide.type === 'infografis' && (
                <InfografisSlideView slide={slide} theme={bundle.theme} />
              )}
              {slide.type === 'poster' && (
                <PosterSlideView
                  slide={slide}
                  photoIdx={photoIdx}
                  prevPhotoIdx={prevPhotoIdx}
                  onSelectPhoto={selectPhoto}
                  defaultPhotoSec={bundle.playback.photoEachSec}
                />
              )}
              {slide.type === 'video' && (
                <VideoSlideView
                  slide={slide}
                  videoRef={tvVideoRef}
                  activeItemIndex={vidIdx}
                  isImageMode={vidIsImg}
                  imageSrc={vidImgSrc}
                  badgeText={vidBadgeText}
                  missingMessage={vidMissing}
                />
              )}
              {slide.type === 'azan' && (
                <AzanSlideView
                  slide={slide}
                  theme={bundle.theme}
                  snapshot={prayerSnapshot}
                />
              )}
              {slide.type === 'custom' && <CustomSlideView slide={slide} />}
              <OverlayItemsLayer items={slide.styleOverride?.overlays} />
            </section>
          );
        })}
      </main>

      <OverlayItemsLayer items={bundle.theme.globalOverlays} />

      {/* FOOTER */}
      {bundle.theme.showFooter !== false && (
      <footer className="tv-footer">
        <button
          id="bgmBtn"
          className={`bgm-btn ${bgmState === 'playing' ? 'playing' : bgmState === 'err' ? 'err' : ''}`}
          onClick={toggleBgm}
          title="Klik atau tekan A untuk Play/Pause musik"
        >
          <span className="eq-bars">
            <i />
            <i />
            <i />
          </span>
          <span>{bgmLabel}</span>
        </button>

        <div className={`vol-panel ${volPanelShow ? 'show' : ''}`}>
          <div className="vol-grp" title="Volume musik latar (↑ / ↓)">
            <span>🎵 Musik</span>
            <button className="vol-b" onClick={() => changeVol('music', -1)}>
              −
            </button>
            <b>{Math.round(volMusic * 100)}%</b>
            <button className="vol-b" onClick={() => changeVol('music', 1)}>
              +
            </button>
          </div>
          <div className="vol-grp" title="Volume AZAN (+ / -)">
            <span>🕌 Azan</span>
            <button className="vol-b" onClick={() => changeVol('azan', -1)}>
              −
            </button>
            <b>{Math.round(volAzan * 100)}%</b>
            <button className="vol-b" onClick={() => changeVol('azan', 1)}>
              +
            </button>
          </div>
          <div className="vol-grp" title="Volume panggilan ([ / ])">
            <span>📢 Panggilan</span>
            <button className="vol-b" onClick={() => changeVol('call', -1)}>
              −
            </button>
            <b>{Math.round(volCall * 100)}%</b>
            <button className="vol-b" onClick={() => changeVol('call', 1)}>
              +
            </button>
          </div>
        </div>

        <div className="tk-wrap">
          <div className="tk-track" ref={tickerRef}>
            {tickerText}
          </div>
        </div>

        <Link
          href="/admin"
          className="admin-pill"
          title="Buka Panel Admin Dashboard"
        >
          ⚙️ Admin ({viewIndex + 1}/{enabledSlides.length})
        </Link>
      </footer>
      )}
    </div>
  );
}
