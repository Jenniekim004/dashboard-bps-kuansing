/**
 * Media cache di RAM (Blob + object URL) untuk TV Dashboard.
 *
 * Semua aset (gambar, video, audio) diunduh SEKALI lalu disimpan sebagai Blob di memori
 * browser. Pemutaran memakai `blob:` URL sehingga tidak ada lagi buffering/range-request
 * ke server saat video diputar (penyebab video patah-patah) dan tidak ada download ulang
 * setiap slide berganti.
 */

export type MediaPriority = 0 | 1 | 2 | 3 | 4;
/** 0 = gambar, 1 = video, 2 = audio pendek (azan/panggilan/pengumuman), 3 = musik */

export interface MediaCacheJob {
  url: string;
  priority: MediaPriority;
}

export interface MediaCacheStats {
  total: number;
  done: number;
  failed: number;
  bytes: number;
  loading: boolean;
}

const RANGE_STEP = 2 * 1024 * 1024; // 2 MB per permintaan (aman untuk route Firestore)
const MAX_RETRY = 3;
const DISK_CACHE_NAME = 'lentera-media-v1';

async function openDiskCache(): Promise<Cache | null> {
  try {
    if (typeof caches !== 'undefined') {
      return await caches.open(DISK_CACHE_NAME);
    }
  } catch {}
  return null;
}

async function readDiskCache(url: string): Promise<Blob | null> {
  try {
    const cache = await openDiskCache();
    if (!cache) return null;
    const hit = await cache.match(url);
    if (!hit) return null;
    const blob = await hit.blob();
    return blob.size > 0 ? blob : null;
  } catch {
    return null;
  }
}

async function writeDiskCache(url: string, blob: Blob): Promise<void> {
  try {
    const cache = await openDiskCache();
    if (!cache) return;
    await cache.put(
      url,
      new Response(blob, {
        headers: {
          'Content-Type': blob.type || 'application/octet-stream',
          'Content-Length': String(blob.size),
        },
      })
    );
  } catch {
    // Abaikan jika kuota penyimpanan TV penuh; RAM cache tetap berjalan normal
  }
}

const store = new Map<string, string>(); // url asli -> blob url
const sizes = new Map<string, number>();
const inflight = new Map<string, Promise<void>>();
const failCount = new Map<string, number>();
const listeners = new Set<() => void>();

let usedBytes = 0;
let totalJobs = 0;
let failedJobs = 0;
let running = 0;
let queue: MediaCacheJob[] = [];
let budgetBytes = Infinity;
let epoch = 0;

function emit() {
  listeners.forEach((fn) => fn());
}

export function subscribeMediaCache(fn: () => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

export function getCachedUrl(url: string): string {
  return store.get(url) || url;
}

export function hasCached(url: string): boolean {
  return store.has(url);
}

export function getMediaCacheMap(): ReadonlyMap<string, string> {
  return store;
}

export function getMediaCacheStats(): MediaCacheStats {
  return {
    total: totalJobs,
    done: store.size,
    failed: failedJobs,
    bytes: usedBytes,
    loading: running > 0 || queue.length > 0,
  };
}

const MIME_BY_EXT: Record<string, string> = {
  mp4: 'video/mp4',
  m4v: 'video/mp4',
  webm: 'video/webm',
  ogv: 'video/ogg',
  mov: 'video/mp4',
  mp3: 'audio/mpeg',
  m4a: 'audio/mp4',
  aac: 'audio/aac',
  wav: 'audio/wav',
  ogg: 'audio/ogg',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  gif: 'image/gif',
  svg: 'image/svg+xml',
};

function fixMime(blob: Blob, url: string): Blob {
  if (blob.type && blob.type !== 'application/octet-stream') return blob;
  const clean = decodeURIComponent(url.split('?')[0]);
  const ext = clean.split('.').pop()?.toLowerCase() || '';
  const mime = MIME_BY_EXT[ext];
  return mime ? new Blob([blob], { type: mime }) : blob;
}

/** Unduh bertahap pakai Range (cadangan jika unduh penuh gagal / terpotong). */
async function fetchRanged(url: string, signal: AbortSignal): Promise<Blob | null> {
  const parts: Blob[] = [];
  let start = 0;
  let total = Infinity;
  let type = '';
  while (start < total) {
    const res = await fetch(url, {
      headers: { Range: `bytes=${start}-${start + RANGE_STEP - 1}` },
      signal,
    });
    if (res.status === 200) {
      // Server mengabaikan Range dan mengirim seluruh file
      const b = await res.blob();
      return b;
    }
    if (res.status !== 206) return null;
    const cr = res.headers.get('Content-Range') || '';
    const m = /\/(\d+)$/.exec(cr);
    if (m) total = parseInt(m[1], 10);
    type = res.headers.get('Content-Type') || type;
    const b = await res.blob();
    if (b.size === 0) return null;
    parts.push(b);
    start += b.size;
    if (!m) break;
  }
  return new Blob(parts, type ? { type } : undefined);
}

async function downloadBlob(url: string): Promise<Blob | null | 'over'> {
  const ctrl = new AbortController();
  const timeout = setTimeout(() => ctrl.abort(), 10 * 60 * 1000);
  try {
    try {
      const res = await fetch(url, { signal: ctrl.signal });
      if (res.ok) {
        const len = Number(res.headers.get('Content-Length') || 0);
        if (len > 0 && usedBytes + len > budgetBytes) {
          res.body?.cancel().catch(() => {});
          return 'over'; // melebihi jatah RAM
        }
        const b = await res.blob();
        if (b.size > 0 && (len === 0 || b.size === len)) return b;
      }
    } catch {
      // lanjut ke mode Range
    }
    return await fetchRanged(url, ctrl.signal);
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

async function loadOne(job: MediaCacheJob, myEpoch: number): Promise<void> {
  const { url } = job;
  if (store.has(url)) return;

  // 1. Cek Disk Cache browser (Cache Storage) dulu -> 0 byte ke server saat TV di-refresh!
  const cachedBlob = await readDiskCache(url);
  if (myEpoch !== epoch) return;

  let blob: Blob | null = null;
  let fromDisk = false;
  if (cachedBlob && cachedBlob.size > 0) {
    if (usedBytes + cachedBlob.size > budgetBytes) {
      failedJobs++;
      return;
    }
    blob = cachedBlob;
    fromDisk = true;
  } else {
    const got = await downloadBlob(url);
    if (myEpoch !== epoch) return;
    if (got === 'over') {
      failedJobs++;
      return;
    }
    blob = got;
  }

  if (!blob || blob.size === 0) {
    const n = (failCount.get(url) || 0) + 1;
    failCount.set(url, n);
    if (n < MAX_RETRY) {
      // coba lagi nanti (jaringan TV kadang putus-nyambung)
      setTimeout(() => {
        if (myEpoch === epoch && !store.has(url)) enqueue([job], myEpoch);
      }, 15000 * n);
    } else {
      failedJobs++;
    }
    return;
  }
  if (usedBytes + blob.size > budgetBytes) {
    failedJobs++;
    return;
  }
  blob = fixMime(blob, url);
  if (!fromDisk) {
    // Simpan ke Cache Storage secara asynchronous agar refresh berikutnya tidak unduh dari server lagi
    void writeDiskCache(url, blob);
  }
  store.set(url, URL.createObjectURL(blob));
  sizes.set(url, blob.size);
  usedBytes += blob.size;
  emit();
}

function enqueue(jobs: MediaCacheJob[], myEpoch: number) {
  for (const j of jobs) {
    if (!store.has(j.url) && !queue.some((q) => q.url === j.url) && !inflight.has(j.url)) {
      queue.push(j);
    }
  }
  queue.sort((a, b) => a.priority - b.priority);
  pump(myEpoch);
}

function pump(myEpoch: number) {
  // Gambar/audio kecil boleh paralel; video & musik besar diunduh satu-satu agar tidak berebut bandwidth.
  const maxParallel = 3;
  while (running < maxParallel && queue.length > 0) {
    const job = queue[0];
    const heavy = job.priority >= 1 && job.priority !== 2;
    if (heavy && running > 0) break;
    queue.shift();
    running++;
    const p = loadOne(job, myEpoch)
      .catch(() => {})
      .finally(() => {
        inflight.delete(job.url);
        running--;
        emit();
        pump(myEpoch);
      });
    inflight.set(job.url, p);
  }
  emit();
}

/**
 * Daftarkan daftar aset yang harus ada di RAM. Aset yang sudah tersimpan tidak diunduh ulang;
 * aset yang tidak lagi dipakai dilepas dari memori.
 */
export function syncMediaCache(jobs: MediaCacheJob[], maxMb: number) {
  const unique = new Map<string, MediaCacheJob>();
  for (const j of jobs) {
    if (!j.url || j.url.startsWith('blob:') || j.url.startsWith('data:')) continue;
    const prev = unique.get(j.url);
    if (!prev || j.priority < prev.priority) unique.set(j.url, j);
  }

  budgetBytes = maxMb > 0 ? maxMb * 1024 * 1024 : Infinity;
  totalJobs = unique.size;

  // lepas aset yang sudah tidak dipakai (dari RAM & Disk Cache)
  for (const [url, blobUrl] of Array.from(store.entries())) {
    if (!unique.has(url)) {
      URL.revokeObjectURL(blobUrl);
      store.delete(url);
      usedBytes -= sizes.get(url) || 0;
      sizes.delete(url);
      void openDiskCache().then((c) => c?.delete(url)).catch(() => {});
    }
  }
  queue = queue.filter((q) => unique.has(q.url));

  enqueue(Array.from(unique.values()), epoch);
}

/* ---------- Helper: kumpulkan & ganti URL pada data bundle ---------- */

const MEDIA_EXT = /\.(mp4|m4v|webm|ogv|mov|mp3|m4a|aac|wav|ogg|jpe?g|png|webp|gif|svg)(\?|$)/i;

export function isCacheableUrl(u: unknown): u is string {
  if (typeof u !== 'string' || !u) return false;
  if (u.startsWith('blob:') || u.startsWith('data:')) return false;
  if (u.startsWith('/api/media/file/')) return true;
  if (u.startsWith('/assets/') || u.startsWith('/uploads/')) return MEDIA_EXT.test(u);
  if (/^https?:\/\//i.test(u)) {
    return MEDIA_EXT.test(u) || u.includes('firebasestorage.googleapis.com');
  }
  return false;
}

export function priorityForUrl(url: string, fallback: MediaPriority): MediaPriority {
  const clean = url.split('?')[0].toLowerCase();
  if (/\.(mp4|m4v|webm|ogv|mov)$/.test(clean)) return 1;
  return fallback;
}

/** Telusuri objek apa pun & kumpulkan semua string URL media di dalamnya. */
export function collectUrls(node: unknown, out: Set<string>, depth = 0) {
  if (depth > 8 || node == null) return;
  if (typeof node === 'string') {
    if (isCacheableUrl(node)) out.add(node);
    return;
  }
  if (Array.isArray(node)) {
    for (const v of node) collectUrls(v, out, depth + 1);
    return;
  }
  if (typeof node === 'object') {
    for (const v of Object.values(node as Record<string, unknown>)) collectUrls(v, out, depth + 1);
  }
}

/** Salin struktur & ganti URL yang sudah ada di RAM dengan blob: URL. */
export function replaceUrls<T>(node: T, map: ReadonlyMap<string, string>, depth = 0): T {
  if (depth > 8 || node == null) return node;
  if (typeof node === 'string') {
    return (map.get(node) ?? node) as unknown as T;
  }
  if (Array.isArray(node)) {
    let changed = false;
    const arr = node.map((v) => {
      const r = replaceUrls(v, map, depth + 1);
      if (r !== v) changed = true;
      return r;
    });
    return (changed ? arr : node) as unknown as T;
  }
  if (typeof node === 'object') {
    let changed = false;
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(node as Record<string, unknown>)) {
      const r = replaceUrls(v, map, depth + 1);
      if (r !== v) changed = true;
      out[k] = r;
    }
    return (changed ? out : node) as T;
  }
  return node;
}
