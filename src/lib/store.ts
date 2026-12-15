import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { collection, doc, getDoc, getDocs } from 'firebase/firestore';
import type {
  AzanScheduleEntry,
  DashboardBundle,
  DashboardIdentity,
  DashboardIntegrations,
  DashboardPlayback,
  DashboardTheme,
  MediaAssetRecord,
  SlideConfig,
} from '@/types/dashboard';
import {
  createDefaultBundle,
  DEFAULT_IDENTITY,
  DEFAULT_INTEGRATIONS,
  DEFAULT_PLAYBACK,
  DEFAULT_SLIDES,
  DEFAULT_THEME,
} from './defaults';
import {
  getFirebaseClientConfig,
  getFirebaseClientDb,
  isFirebaseConfigured,
} from './firebase';
import { getAdminFirestore, isFirebaseAdminConfigured } from './firebase-admin';
import {
  deleteFirebaseMediaByStoragePath,
  saveBufferToFirebaseMedia,
} from './firebase-media';

const LOCAL_STORE_PATH = path.join(process.cwd(), 'data', 'local-store.json');

function stripUndefined<T>(obj: T): T {
  return JSON.parse(JSON.stringify(obj)) as T;
}

function deepMergeTheme(raw?: Partial<DashboardTheme>): DashboardTheme {
  const base = structuredClone(DEFAULT_THEME);
  if (!raw) return base;
  return {
    ...base,
    ...raw,
    sections: {
      ...base.sections,
      ...(raw.sections || {}),
    },
  };
}

function baseStatusFlags() {
  return {
    firebaseConfigured: isFirebaseConfigured(),
    firebaseAdminConfigured: isFirebaseAdminConfigured(),
    firebaseProjectId: getFirebaseClientConfig().projectId || undefined,
  };
}

function readLocalStore(): DashboardBundle {
  const defaults = createDefaultBundle('local');
  try {
    if (!fs.existsSync(LOCAL_STORE_PATH)) {
      return { ...defaults, ...baseStatusFlags() };
    }
    const raw = JSON.parse(fs.readFileSync(LOCAL_STORE_PATH, 'utf8')) as Partial<DashboardBundle>;
    return {
      storageMode: 'local',
      ...baseStatusFlags(),
      identity: { ...DEFAULT_IDENTITY, ...(raw.identity || {}) },
      theme: deepMergeTheme(raw.theme),
      playback: { ...DEFAULT_PLAYBACK, ...(raw.playback || {}) },
      integrations: { ...DEFAULT_INTEGRATIONS, ...(raw.integrations || {}) },
      slides:
        Array.isArray(raw.slides) && raw.slides.length > 0
          ? raw.slides.sort((a, b) => a.sortOrder - b.sortOrder)
          : defaults.slides,
      mediaAssets:
        Array.isArray(raw.mediaAssets) && raw.mediaAssets.length > 0
          ? raw.mediaAssets
          : defaults.mediaAssets,
      azanSchedules: raw.azanSchedules || defaults.azanSchedules,
      updatedAt: raw.updatedAt || new Date().toISOString(),
    };
  } catch {
    return { ...defaults, ...baseStatusFlags() };
  }
}

function writeLocalStore(bundle: DashboardBundle): DashboardBundle {
  if (process.env.VERCEL === '1') {
    throw new Error(
      'Di Vercel, perubahan wajib disimpan ke Firebase Firestore. Pastikan FIREBASE_SERVICE_ACCOUNT_JSON sudah terpasang di Vercel → Settings → Environment Variables lalu Redeploy.'
    );
  }
  const dir = path.dirname(LOCAL_STORE_PATH);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  const next: DashboardBundle = {
    ...bundle,
    storageMode: 'local',
    ...baseStatusFlags(),
    updatedAt: new Date().toISOString(),
  };
  fs.writeFileSync(LOCAL_STORE_PATH, JSON.stringify(next, null, 2), 'utf8');
  return next;
}

/* ==================== FIREBASE FIRESTORE READ ==================== */
async function readFromFirebase(): Promise<{ bundle: DashboardBundle | null; error?: string }> {
  const defaults = createDefaultBundle('firebase');

  // 1. Firebase Admin SDK (server-side)
  const adminDb = getAdminFirestore();
  if (adminDb) {
    try {
      const [settingsSnap, slidesSnap, mediaSnap, azanSnap] = await Promise.all([
        adminDb.collection('dashboard_settings').doc('main').get(),
        adminDb.collection('slides').get(),
        adminDb.collection('media_assets').get(),
        adminDb.collection('azan_schedules').get(),
      ]);

      const settingsData = (settingsSnap.data() || {}) as {
        identity?: Partial<DashboardIdentity>;
        theme?: Partial<DashboardTheme>;
        playback?: Partial<DashboardPlayback>;
        integrations?: Partial<DashboardIntegrations>;
        updatedAt?: string;
      };

      const slides: SlideConfig[] = !slidesSnap.empty
        ? slidesSnap.docs
            .map((d) => ({ ...(d.data() as SlideConfig), id: d.id }))
            .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0))
        : defaults.slides;

      const mediaAssets: MediaAssetRecord[] = !mediaSnap.empty
        ? mediaSnap.docs
            .map((d) => ({ ...(d.data() as MediaAssetRecord), id: d.id }))
            .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0))
        : defaults.mediaAssets;

      const azanSchedules: Record<string, AzanScheduleEntry> = !azanSnap.empty
        ? {}
        : { ...defaults.azanSchedules };
      if (!azanSnap.empty) {
        azanSnap.docs.forEach((d) => {
          const val = d.data() as AzanScheduleEntry & { scheduleDate?: string };
          azanSchedules[val.scheduleDate || d.id] = {
            zuhur: String(val.zuhur || ''),
            ashar: String(val.ashar || ''),
            notes: val.notes || '',
          };
        });
      }

      return {
        bundle: {
          storageMode: 'firebase',
          ...baseStatusFlags(),
          identity: { ...DEFAULT_IDENTITY, ...(settingsData.identity || {}) },
          theme: deepMergeTheme(settingsData.theme),
          playback: { ...DEFAULT_PLAYBACK, ...(settingsData.playback || {}) },
          integrations: { ...DEFAULT_INTEGRATIONS, ...(settingsData.integrations || {}) },
          slides,
          mediaAssets,
          azanSchedules,
          updatedAt: settingsData.updatedAt || new Date().toISOString(),
        },
      };
    } catch (err) {
      return {
        bundle: null,
        error: `Firebase Firestore gagal: ${err instanceof Error ? err.message : 'Periksa koneksi Firebase.'}`,
      };
    }
  }

  // 2. Fallback: Firebase Client SDK (READ publik)
  const clientDb = getFirebaseClientDb();
  if (clientDb) {
    try {
      const [settingsSnap, slidesSnap, mediaSnap, azanSnap] = await Promise.all([
        getDoc(doc(clientDb, 'dashboard_settings', 'main')),
        getDocs(collection(clientDb, 'slides')),
        getDocs(collection(clientDb, 'media_assets')),
        getDocs(collection(clientDb, 'azan_schedules')),
      ]);

      const settingsData = (settingsSnap.exists() ? settingsSnap.data() : {}) as {
        identity?: Partial<DashboardIdentity>;
        theme?: Partial<DashboardTheme>;
        playback?: Partial<DashboardPlayback>;
        integrations?: Partial<DashboardIntegrations>;
        updatedAt?: string;
      };

      const slides: SlideConfig[] = !slidesSnap.empty
        ? slidesSnap.docs
            .map((d) => ({ ...(d.data() as SlideConfig), id: d.id }))
            .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0))
        : defaults.slides;

      const mediaAssets: MediaAssetRecord[] = !mediaSnap.empty
        ? mediaSnap.docs
            .map((d) => ({ ...(d.data() as MediaAssetRecord), id: d.id }))
            .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0))
        : defaults.mediaAssets;

      const azanSchedules: Record<string, AzanScheduleEntry> = !azanSnap.empty
        ? {}
        : { ...defaults.azanSchedules };
      if (!azanSnap.empty) {
        azanSnap.docs.forEach((d) => {
          const val = d.data() as AzanScheduleEntry & { scheduleDate?: string };
          azanSchedules[val.scheduleDate || d.id] = {
            zuhur: String(val.zuhur || ''),
            ashar: String(val.ashar || ''),
            notes: val.notes || '',
          };
        });
      }

      return {
        bundle: {
          storageMode: 'firebase',
          ...baseStatusFlags(),
          identity: { ...DEFAULT_IDENTITY, ...(settingsData.identity || {}) },
          theme: deepMergeTheme(settingsData.theme),
          playback: { ...DEFAULT_PLAYBACK, ...(settingsData.playback || {}) },
          integrations: { ...DEFAULT_INTEGRATIONS, ...(settingsData.integrations || {}) },
          slides,
          mediaAssets,
          azanSchedules,
          updatedAt: settingsData.updatedAt || new Date().toISOString(),
        },
      };
    } catch (err) {
      return {
        bundle: null,
        error: `Firebase Firestore belum siap: ${err instanceof Error ? err.message : 'Pastikan Firestore Rules sudah di-Publish.'}`,
      };
    }
  }

  return { bundle: null };
}

export async function getDashboardBundle(): Promise<DashboardBundle> {
  let firebaseError: string | undefined;
  if (isFirebaseConfigured() || isFirebaseAdminConfigured()) {
    const fb = await readFromFirebase();
    if (fb.bundle) return fb.bundle;
    firebaseError = fb.error;
  }
  const local = readLocalStore();
  return { ...local, firebaseError };
}

/* ==================== WRITES (100% FIREBASE FIRESTORE) ==================== */
async function ensureFirebaseSlidesSeeded(
  db: NonNullable<ReturnType<typeof getAdminFirestore>>,
  currentSlides: SlideConfig[]
) {
  const existing = await db.collection('slides').limit(1).get();
  if (!existing.empty) return;
  const batch = db.batch();
  currentSlides.forEach((s, idx) => {
    batch.set(
      db.collection('slides').doc(s.id),
      stripUndefined({ ...s, sortOrder: idx, updatedAt: new Date().toISOString() })
    );
  });
  await batch.commit();
}

export async function saveSettings(patch: {
  identity?: Partial<DashboardIdentity>;
  theme?: Partial<DashboardTheme>;
  playback?: Partial<DashboardPlayback>;
  integrations?: Partial<DashboardIntegrations>;
}): Promise<DashboardBundle> {
  const current = await getDashboardBundle();
  const nextIdentity = { ...current.identity, ...(patch.identity || {}) };
  const nextTheme = deepMergeTheme({ ...current.theme, ...(patch.theme || {}) });
  const nextPlayback = { ...current.playback, ...(patch.playback || {}) };
  const nextIntegrations = { ...current.integrations, ...(patch.integrations || {}) };
  const now = new Date().toISOString();

  const fbDb = getAdminFirestore();
  if (fbDb) {
    await fbDb
      .collection('dashboard_settings')
      .doc('main')
      .set(
        stripUndefined({
          identity: nextIdentity,
          theme: nextTheme,
          playback: nextPlayback,
          integrations: nextIntegrations,
          updatedAt: now,
        }),
        { merge: true }
      );
    return getDashboardBundle();
  }

  return writeLocalStore({
    ...current,
    identity: nextIdentity,
    theme: nextTheme,
    playback: nextPlayback,
    integrations: nextIntegrations,
  });
}

export async function createSlide(
  slide: Omit<SlideConfig, 'sortOrder'> & { sortOrder?: number }
): Promise<SlideConfig> {
  const current = await getDashboardBundle();
  const sortOrder = slide.sortOrder ?? current.slides.length;
  const fullSlide: SlideConfig = {
    ...slide,
    sortOrder,
    styleOverride: slide.styleOverride || {},
  };

  const fbDb = getAdminFirestore();
  if (fbDb) {
    await ensureFirebaseSlidesSeeded(fbDb, current.slides);
    await fbDb
      .collection('slides')
      .doc(fullSlide.id)
      .set(stripUndefined({ ...fullSlide, updatedAt: new Date().toISOString() }));
    return fullSlide;
  }

  const updatedSlides = [...current.slides, fullSlide].sort((a, b) => a.sortOrder - b.sortOrder);
  writeLocalStore({ ...current, slides: updatedSlides });
  return fullSlide;
}

export async function updateSlide(id: string, patch: Partial<SlideConfig>): Promise<SlideConfig> {
  const current = await getDashboardBundle();
  const existing = current.slides.find((s) => s.id === id);
  if (!existing) throw new Error('Slide tidak ditemukan');

  const merged: SlideConfig = {
    ...existing,
    ...patch,
    id: existing.id,
    content: patch.content !== undefined ? patch.content : existing.content,
    styleOverride: patch.styleOverride !== undefined ? patch.styleOverride : existing.styleOverride,
  };

  const fbDb = getAdminFirestore();
  if (fbDb) {
    await ensureFirebaseSlidesSeeded(fbDb, current.slides);
    await fbDb
      .collection('slides')
      .doc(merged.id)
      .set(stripUndefined({ ...merged, updatedAt: new Date().toISOString() }));
    return merged;
  }

  const updatedSlides = current.slides.map((s) => (s.id === id ? merged : s));
  writeLocalStore({ ...current, slides: updatedSlides });
  return merged;
}

export async function deleteSlide(id: string): Promise<void> {
  const current = await getDashboardBundle();

  const fbDb = getAdminFirestore();
  if (fbDb) {
    await ensureFirebaseSlidesSeeded(fbDb, current.slides);
    await fbDb.collection('slides').doc(id).delete();
    return;
  }

  const remaining = current.slides
    .filter((s) => s.id !== id)
    .map((s, idx) => ({ ...s, sortOrder: idx }));
  writeLocalStore({ ...current, slides: remaining });
}

export async function reorderSlides(orderedIds: string[]): Promise<SlideConfig[]> {
  const current = await getDashboardBundle();
  const map = new Map(current.slides.map((s) => [s.id, s]));
  const ordered: SlideConfig[] = [];

  orderedIds.forEach((id) => {
    const s = map.get(id);
    if (s) {
      ordered.push({ ...s, sortOrder: ordered.length });
      map.delete(id);
    }
  });
  map.forEach((s) => ordered.push({ ...s, sortOrder: ordered.length }));

  const fbDb = getAdminFirestore();
  if (fbDb) {
    const batch = fbDb.batch();
    const now = new Date().toISOString();
    ordered.forEach((s) => {
      batch.set(fbDb.collection('slides').doc(s.id), stripUndefined({ ...s, updatedAt: now }));
    });
    await batch.commit();
    return ordered;
  }

  writeLocalStore({ ...current, slides: ordered });
  return ordered;
}

export async function createMediaAsset(
  input: Omit<MediaAssetRecord, 'id' | 'createdAt' | 'updatedAt'>
): Promise<MediaAssetRecord> {
  const current = await getDashboardBundle();
  const now = new Date().toISOString();

  const fbDb = getAdminFirestore();
  if (fbDb) {
    const id = crypto.randomUUID();
    const record: MediaAssetRecord = {
      ...input,
      id,
      createdAt: now,
      updatedAt: now,
    };
    await fbDb.collection('media_assets').doc(id).set(stripUndefined(record));
    return record;
  }

  const created: MediaAssetRecord = {
    ...input,
    id: `local-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    createdAt: now,
    updatedAt: now,
  };
  writeLocalStore({ ...current, mediaAssets: [...current.mediaAssets, created] });
  return created;
}

export async function updateMediaAsset(
  id: string,
  patch: Partial<MediaAssetRecord>
): Promise<MediaAssetRecord> {
  const current = await getDashboardBundle();
  const existing = current.mediaAssets.find((m) => m.id === id);
  if (!existing) throw new Error('Aset media tidak ditemukan');

  const merged: MediaAssetRecord = {
    ...existing,
    ...patch,
    id: existing.id,
    metadata: patch.metadata !== undefined ? patch.metadata : existing.metadata,
    updatedAt: new Date().toISOString(),
  };

  const fbDb = getAdminFirestore();
  if (fbDb) {
    await fbDb.collection('media_assets').doc(merged.id).set(stripUndefined(merged), { merge: true });
    return merged;
  }

  const next = current.mediaAssets.map((m) => (m.id === id ? merged : m));
  writeLocalStore({ ...current, mediaAssets: next });
  return merged;
}

export async function deleteMediaAsset(id: string): Promise<void> {
  const current = await getDashboardBundle();
  const target = current.mediaAssets.find((m) => m.id === id);

  if (target?.storagePath) {
    await deleteFirebaseMediaByStoragePath(target.storagePath);
  } else if (target?.fileUrl.startsWith('/uploads/') && process.env.VERCEL !== '1') {
    const localFile = path.join(process.cwd(), 'public', target.fileUrl);
    if (fs.existsSync(localFile)) {
      try {
        fs.unlinkSync(localFile);
      } catch {}
    }
  }

  const fbDb = getAdminFirestore();
  if (fbDb) {
    await fbDb.collection('media_assets').doc(id).delete();
    return;
  }

  writeLocalStore({
    ...current,
    mediaAssets: current.mediaAssets.filter((m) => m.id !== id),
  });
}

export async function upsertAzanSchedule(
  scheduleDate: string,
  entry: AzanScheduleEntry
): Promise<Record<string, AzanScheduleEntry>> {
  const current = await getDashboardBundle();

  const fbDb = getAdminFirestore();
  if (fbDb) {
    await fbDb
      .collection('azan_schedules')
      .doc(scheduleDate)
      .set(
        stripUndefined({
          scheduleDate,
          zuhur: entry.zuhur || '',
          ashar: entry.ashar || '',
          notes: entry.notes || '',
          updatedAt: new Date().toISOString(),
        })
      );
    const bundle = await getDashboardBundle();
    return bundle.azanSchedules;
  }

  const next = { ...current.azanSchedules, [scheduleDate]: entry };
  writeLocalStore({ ...current, azanSchedules: next });
  return next;
}

export async function deleteAzanSchedule(
  scheduleDate: string
): Promise<Record<string, AzanScheduleEntry>> {
  const current = await getDashboardBundle();

  const fbDb = getAdminFirestore();
  if (fbDb) {
    await fbDb.collection('azan_schedules').doc(scheduleDate).delete();
    const bundle = await getDashboardBundle();
    return bundle.azanSchedules;
  }

  const next = { ...current.azanSchedules };
  delete next[scheduleDate];
  writeLocalStore({ ...current, azanSchedules: next });
  return next;
}

/* ==================== SEED / SINKRONISASI ASET KE FIREBASE ==================== */
function replaceUrlsDeep<T>(obj: T, urlMap: Record<string, string>): T {
  if (typeof obj === 'string') return (urlMap[obj] || obj) as T;
  if (Array.isArray(obj)) return obj.map((item) => replaceUrlsDeep(item, urlMap)) as T;
  if (obj && typeof obj === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(obj as Record<string, unknown>)) {
      out[k] = replaceUrlsDeep(v, urlMap);
    }
    return out as T;
  }
  return obj;
}

export async function syncAllMediaToFirebase(): Promise<{
  migratedCount: number;
  bundle: DashboardBundle;
}> {
  const fbDb = getAdminFirestore();
  if (!fbDb) {
    throw new Error('Firebase Admin belum dikonfigurasi (FIREBASE_SERVICE_ACCOUNT_JSON).');
  }

  const current = await getDashboardBundle();
  const urlMap: Record<string, string> = {};
  let migratedCount = 0;

  const updatedAssets = structuredClone(current.mediaAssets);
  for (const asset of updatedAssets) {
    if (
      asset.fileUrl.startsWith('/api/media/file/') ||
      asset.fileUrl.includes('firebasestorage.googleapis.com')
    ) {
      continue;
    }
    try {
      let buf: Buffer | null = null;
      let mimeType = asset.mimeType || 'application/octet-stream';
      if (asset.fileUrl.startsWith('http://') || asset.fileUrl.startsWith('https://')) {
        const res = await fetch(asset.fileUrl);
        if (res.ok) {
          buf = Buffer.from(await res.arrayBuffer());
          mimeType = res.headers.get('content-type') || mimeType;
        }
      } else if (asset.fileUrl.startsWith('/assets/')) {
        const localPath = path.join(process.cwd(), 'public', asset.fileUrl);
        if (fs.existsSync(localPath)) buf = fs.readFileSync(localPath);
      }

      if (buf && buf.length > 0) {
        const saved = await saveBufferToFirebaseMedia({
          buffer: buf,
          fileName: asset.fileName || `${asset.id}.bin`,
          mimeType,
          folder: asset.category || 'media',
        });
        urlMap[asset.fileUrl] = saved.fileUrl;
        asset.fileUrl = saved.fileUrl;
        asset.storagePath = saved.storagePath;
        asset.fileSize = buf.length;
        asset.mimeType = mimeType;
        migratedCount++;
      }
    } catch {}
  }

  const identity = replaceUrlsDeep(current.identity, urlMap);
  const slides = replaceUrlsDeep(current.slides.length ? current.slides : DEFAULT_SLIDES, urlMap);
  const now = new Date().toISOString();

  await fbDb.collection('dashboard_settings').doc('main').set(
    stripUndefined({
      identity,
      theme: current.theme,
      playback: current.playback,
      integrations: current.integrations,
      updatedAt: now,
    }),
    { merge: true }
  );

  const batch = fbDb.batch();
  slides.forEach((s, idx) => {
    batch.set(fbDb.collection('slides').doc(s.id), stripUndefined({ ...s, sortOrder: idx, updatedAt: now }));
  });
  updatedAssets.forEach((m, idx) => {
    batch.set(
      fbDb.collection('media_assets').doc(m.id),
      stripUndefined({ ...m, sortOrder: m.sortOrder ?? idx, updatedAt: now })
    );
  });
  await batch.commit();

  return {
    migratedCount,
    bundle: await getDashboardBundle(),
  };
}

export async function importDashboardBundle(
  payload: Partial<DashboardBundle>
): Promise<DashboardBundle> {
  const current = await getDashboardBundle();
  const next: DashboardBundle = {
    ...current,
    identity: { ...current.identity, ...(payload.identity || {}) },
    theme: deepMergeTheme({ ...current.theme, ...(payload.theme || {}) }),
    playback: { ...current.playback, ...(payload.playback || {}) },
    integrations: { ...current.integrations, ...(payload.integrations || {}) },
    slides: Array.isArray(payload.slides) && payload.slides.length ? payload.slides : current.slides,
    mediaAssets:
      Array.isArray(payload.mediaAssets) && payload.mediaAssets.length
        ? payload.mediaAssets
        : current.mediaAssets,
    azanSchedules: payload.azanSchedules || current.azanSchedules,
  };

  const fbDb = getAdminFirestore();
  if (fbDb) {
    const now = new Date().toISOString();
    await fbDb.collection('dashboard_settings').doc('main').set(
      stripUndefined({
        identity: next.identity,
        theme: next.theme,
        playback: next.playback,
        integrations: next.integrations,
        updatedAt: now,
      })
    );
    const batch = fbDb.batch();
    next.slides.forEach((s, idx) => {
      batch.set(fbDb.collection('slides').doc(s.id), stripUndefined({ ...s, sortOrder: idx, updatedAt: now }));
    });
    Object.entries(next.azanSchedules).forEach(([dt, val]) => {
      batch.set(
        fbDb.collection('azan_schedules').doc(dt),
        stripUndefined({
          scheduleDate: dt,
          zuhur: val.zuhur || '',
          ashar: val.ashar || '',
          notes: val.notes || '',
          updatedAt: now,
        })
      );
    });
    await batch.commit();
    return getDashboardBundle();
  }

  return writeLocalStore(next);
}
