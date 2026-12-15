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
  MediaCategory,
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
import {
  getAdminFirestore,
  getAdminStorageBucket,
  isFirebaseAdminConfigured,
} from './firebase-admin';
import {
  getSupabaseAdminClient,
  getSupabaseBucket,
  getSupabaseServerReadClient,
  isSupabaseAdminConfigured,
  isSupabaseConfigured,
} from './supabase';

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
    supabaseConfigured: isSupabaseConfigured(),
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
      'Di Vercel, perubahan wajib disimpan ke Firebase Firestore (tambahkan FIREBASE_CLIENT_EMAIL & FIREBASE_PRIVATE_KEY / FIREBASE_SERVICE_ACCOUNT_JSON di Vercel → Settings → Environment Variables lalu Redeploy).'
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

/* ==================== SUPABASE READ HELPER (FALLBACK & MIGRASI) ==================== */
function mapMediaRow(row: Record<string, unknown>): MediaAssetRecord {
  return {
    id: String(row.id),
    category: row.category as MediaCategory,
    label: String(row.label || ''),
    title: String(row.title || ''),
    description: String(row.description || ''),
    fileName: String(row.file_name || ''),
    fileUrl: String(row.file_url || ''),
    storagePath: String(row.storage_path || ''),
    mimeType: String(row.mime_type || ''),
    fileSize: Number(row.file_size || 0),
    metadata: (row.metadata as Record<string, unknown>) || {},
    sortOrder: Number(row.sort_order || 0),
    isActive: row.is_active !== false,
    createdAt: row.created_at ? String(row.created_at) : undefined,
    updatedAt: row.updated_at ? String(row.updated_at) : undefined,
  };
}

function mapSlideRow(row: Record<string, unknown>): SlideConfig {
  return {
    id: String(row.id),
    slug: String(row.slug),
    type: row.type as SlideConfig['type'],
    title: String(row.title || ''),
    subtitle: String(row.subtitle || ''),
    enabled: row.enabled !== false,
    sortOrder: Number(row.sort_order || 0),
    durationSec: Number(row.duration_sec || 12),
    content: (row.content as SlideConfig['content']) || {},
    styleOverride: (row.style_override as SlideConfig['styleOverride']) || {},
  };
}

export async function readFromSupabase(): Promise<DashboardBundle | null> {
  const client = getSupabaseServerReadClient();
  if (!client) return null;

  try {
    const [settingsRes, slidesRes, mediaRes, azanRes] = await Promise.all([
      client.from('dashboard_settings').select('*').eq('id', 'main').maybeSingle(),
      client.from('slides').select('*').order('sort_order', { ascending: true }),
      client.from('media_assets').select('*').order('sort_order', { ascending: true }),
      client.from('azan_schedules').select('*').order('schedule_date', { ascending: true }),
    ]);

    if (settingsRes.error && slidesRes.error) {
      return null;
    }

    const defaults = createDefaultBundle('supabase');
    const settingsRow = settingsRes.data;

    const azanSchedules: Record<string, AzanScheduleEntry> = { ...defaults.azanSchedules };
    if (azanRes.data && azanRes.data.length > 0) {
      for (const row of azanRes.data) {
        const dt = String(row.schedule_date).slice(0, 10);
        azanSchedules[dt] = {
          zuhur: String(row.zuhur_officer || ''),
          ashar: String(row.ashar_officer || ''),
          notes: row.notes ? String(row.notes) : undefined,
        };
      }
    }

    return {
      storageMode: 'supabase',
      ...baseStatusFlags(),
      identity: {
        ...DEFAULT_IDENTITY,
        ...((settingsRow?.identity as Partial<DashboardIdentity>) || {}),
      },
      theme: deepMergeTheme(settingsRow?.theme as Partial<DashboardTheme> | undefined),
      playback: {
        ...DEFAULT_PLAYBACK,
        ...((settingsRow?.playback as Partial<DashboardPlayback>) || {}),
      },
      integrations: {
        ...DEFAULT_INTEGRATIONS,
        ...((settingsRow?.integrations as Partial<DashboardIntegrations>) || {}),
      },
      slides:
        slidesRes.data && slidesRes.data.length > 0
          ? slidesRes.data.map((r) => mapSlideRow(r as Record<string, unknown>))
          : defaults.slides,
      mediaAssets:
        mediaRes.data && mediaRes.data.length > 0
          ? mediaRes.data.map((r) => mapMediaRow(r as Record<string, unknown>))
          : defaults.mediaAssets,
      azanSchedules,
      updatedAt: settingsRow?.updated_at
        ? String(settingsRow.updated_at)
        : new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

/* ==================== FIREBASE FIRESTORE READ HELPER ==================== */
async function readFromFirebase(): Promise<{ bundle: DashboardBundle | null; error?: string }> {
  const defaults = createDefaultBundle('firebase');

  // 1. Prioritaskan Firebase Admin SDK (server-side, bypass rules secara aman)
  const adminDb = getAdminFirestore();
  if (adminDb) {
    try {
      const [settingsSnap, slidesSnap, mediaSnap, azanSnap] = await Promise.all([
        adminDb.collection('dashboard_settings').doc('main').get(),
        adminDb.collection('slides').get(),
        adminDb.collection('media_assets').get(),
        adminDb.collection('azan_schedules').get(),
      ]);

      const hasAnyData =
        settingsSnap.exists || !slidesSnap.empty || !mediaSnap.empty || !azanSnap.empty;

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

      if (!hasAnyData) {
        // Firestore sudah aktif tapi masih kosong — tetap tampilkan mode firebase (siap migrasi/seed)
        return {
          bundle: {
            ...defaults,
            ...baseStatusFlags(),
            storageMode: 'firebase',
          },
        };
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
        error: `Firebase Admin Firestore gagal: ${err instanceof Error ? err.message : 'Pastikan Firestore Database sudah dibuat di Firebase Console.'}`,
      };
    }
  }

  // 2. Fallback: Firebase Client SDK (publik READ jika Firestore sudah dibuat & rules allow read)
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
        error: `Firestore belum aktif di Firebase Console (${err instanceof Error ? err.message : 'Enable Firestore Database'}). Buka Firebase Console → Build → Firestore Database → Create database.`,
      };
    }
  }

  return { bundle: null };
}

/* ==================== UNIFIED PUBLIC READ ==================== */
export async function getDashboardBundle(): Promise<DashboardBundle> {
  let firebaseError: string | undefined;

  if (isFirebaseConfigured() || isFirebaseAdminConfigured()) {
    const fb = await readFromFirebase();
    if (fb.bundle) {
      return fb.bundle;
    }
    firebaseError = fb.error;
  }

  const sb = await readFromSupabase();
  if (sb) {
    return {
      ...sb,
      firebaseError,
    };
  }

  const local = readLocalStore();
  return {
    ...local,
    firebaseError,
  };
}

/* ==================== UNIFIED WRITES (FIREBASE FIRST -> SUPABASE -> LOCAL) ==================== */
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

  const sbAdmin = getSupabaseAdminClient();
  if (sbAdmin) {
    const { error } = await sbAdmin.from('dashboard_settings').upsert(
      {
        id: 'main',
        identity: nextIdentity,
        theme: nextTheme,
        playback: nextPlayback,
        integrations: nextIntegrations,
      },
      { onConflict: 'id' }
    );
    if (error) throw new Error(`Gagal menyimpan pengaturan ke Supabase: ${error.message}`);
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

  const sbAdmin = getSupabaseAdminClient();
  if (sbAdmin) {
    const { count } = await sbAdmin.from('slides').select('id', { count: 'exact', head: true });
    if (!count || count === 0) {
      await seedSlidesToSupabase(sbAdmin, current.slides);
    }
    const { data, error } = await sbAdmin
      .from('slides')
      .insert({
        id: fullSlide.id,
        slug: fullSlide.slug,
        type: fullSlide.type,
        title: fullSlide.title,
        subtitle: fullSlide.subtitle,
        enabled: fullSlide.enabled,
        sort_order: fullSlide.sortOrder,
        duration_sec: fullSlide.durationSec,
        content: fullSlide.content,
        style_override: fullSlide.styleOverride || {},
      })
      .select('*')
      .single();
    if (error) throw new Error(`Gagal membuat slide: ${error.message}`);
    return mapSlideRow(data as Record<string, unknown>);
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

  const sbAdmin = getSupabaseAdminClient();
  if (sbAdmin) {
    const { count } = await sbAdmin.from('slides').select('id', { count: 'exact', head: true });
    if (!count || count === 0) {
      await seedSlidesToSupabase(sbAdmin, current.slides);
    }
    const { data, error } = await sbAdmin
      .from('slides')
      .upsert(
        {
          id: merged.id,
          slug: merged.slug,
          type: merged.type,
          title: merged.title,
          subtitle: merged.subtitle,
          enabled: merged.enabled,
          sort_order: merged.sortOrder,
          duration_sec: merged.durationSec,
          content: merged.content,
          style_override: merged.styleOverride || {},
        },
        { onConflict: 'id' }
      )
      .select('*')
      .single();
    if (error) throw new Error(`Gagal memperbarui slide: ${error.message}`);
    return mapSlideRow(data as Record<string, unknown>);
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

  const sbAdmin = getSupabaseAdminClient();
  if (sbAdmin) {
    const { count } = await sbAdmin.from('slides').select('id', { count: 'exact', head: true });
    if (!count || count === 0) {
      await seedSlidesToSupabase(
        sbAdmin,
        current.slides.filter((s) => s.id !== id)
      );
      return;
    }
    const { error } = await sbAdmin.from('slides').delete().eq('id', id);
    if (error) throw new Error(`Gagal menghapus slide: ${error.message}`);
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

  const sbAdmin = getSupabaseAdminClient();
  if (sbAdmin) {
    const { error } = await sbAdmin.from('slides').upsert(
      ordered.map((s) => ({
        id: s.id,
        slug: s.slug,
        type: s.type,
        title: s.title,
        subtitle: s.subtitle,
        enabled: s.enabled,
        sort_order: s.sortOrder,
        duration_sec: s.durationSec,
        content: s.content,
        style_override: s.styleOverride || {},
      })),
      { onConflict: 'id' }
    );
    if (error) throw new Error(`Gagal menyimpan urutan slide: ${error.message}`);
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

  const sbAdmin = getSupabaseAdminClient();
  if (sbAdmin) {
    const { data, error } = await sbAdmin
      .from('media_assets')
      .insert({
        category: input.category,
        label: input.label,
        title: input.title,
        description: input.description,
        file_name: input.fileName,
        file_url: input.fileUrl,
        storage_path: input.storagePath,
        mime_type: input.mimeType,
        file_size: input.fileSize,
        metadata: input.metadata || {},
        sort_order: input.sortOrder ?? 0,
        is_active: input.isActive !== false,
      })
      .select('*')
      .single();
    if (error) throw new Error(`Gagal menyimpan metadata media: ${error.message}`);
    return mapMediaRow(data as Record<string, unknown>);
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

  const sbAdmin = getSupabaseAdminClient();
  if (sbAdmin) {
    if (id.startsWith('default-')) {
      return createMediaAsset({
        category: merged.category,
        label: merged.label,
        title: merged.title,
        description: merged.description,
        fileName: merged.fileName,
        fileUrl: merged.fileUrl,
        storagePath: merged.storagePath,
        mimeType: merged.mimeType,
        fileSize: merged.fileSize,
        metadata: merged.metadata,
        sortOrder: merged.sortOrder,
        isActive: merged.isActive,
      });
    }
    const { data, error } = await sbAdmin
      .from('media_assets')
      .update({
        category: merged.category,
        label: merged.label,
        title: merged.title,
        description: merged.description,
        file_name: merged.fileName,
        file_url: merged.fileUrl,
        storage_path: merged.storagePath,
        mime_type: merged.mimeType,
        file_size: merged.fileSize,
        metadata: merged.metadata,
        sort_order: merged.sortOrder,
        is_active: merged.isActive,
      })
      .eq('id', id)
      .select('*')
      .single();
    if (error) throw new Error(`Gagal memperbarui aset media: ${error.message}`);
    return mapMediaRow(data as Record<string, unknown>);
  }

  const next = current.mediaAssets.map((m) => (m.id === id ? merged : m));
  writeLocalStore({ ...current, mediaAssets: next });
  return merged;
}

export async function deleteMediaAsset(id: string): Promise<void> {
  const current = await getDashboardBundle();
  const target = current.mediaAssets.find((m) => m.id === id);

  // Hapus file di storage jika ada
  if (target?.storagePath?.startsWith('firebase:')) {
    const fbBucket = getAdminStorageBucket();
    if (fbBucket) {
      const cleanPath = target.storagePath.replace(/^firebase:/, '');
      await fbBucket.file(cleanPath).delete({ ignoreNotFound: true }).catch(() => {});
    }
  } else if (target?.storagePath) {
    const sbAdmin = getSupabaseAdminClient();
    if (sbAdmin) {
      await sbAdmin.storage.from(getSupabaseBucket()).remove([target.storagePath]).catch(() => {});
    }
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

  const sbAdmin = getSupabaseAdminClient();
  if (sbAdmin) {
    if (!id.startsWith('default-')) {
      const { error } = await sbAdmin.from('media_assets').delete().eq('id', id);
      if (error) throw new Error(`Gagal menghapus aset media: ${error.message}`);
    }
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

  const sbAdmin = getSupabaseAdminClient();
  if (sbAdmin) {
    const { error } = await sbAdmin.from('azan_schedules').upsert(
      {
        schedule_date: scheduleDate,
        zuhur_officer: entry.zuhur,
        ashar_officer: entry.ashar,
        notes: entry.notes || '',
      },
      { onConflict: 'schedule_date' }
    );
    if (error) throw new Error(`Gagal menyimpan jadwal petugas azan: ${error.message}`);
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

  const sbAdmin = getSupabaseAdminClient();
  if (sbAdmin) {
    const { error } = await sbAdmin
      .from('azan_schedules')
      .delete()
      .eq('schedule_date', scheduleDate);
    if (error) throw new Error(`Gagal menghapus jadwal petugas azan: ${error.message}`);
    const bundle = await getDashboardBundle();
    return bundle.azanSchedules;
  }

  const next = { ...current.azanSchedules };
  delete next[scheduleDate];
  writeLocalStore({ ...current, azanSchedules: next });
  return next;
}

/* ==================== MIGRASI PENUH: SUPABASE / LOKAL -> FIREBASE FIRESTORE ==================== */
export async function migrateAllToFirebase(options?: {
  source?: 'supabase' | 'current';
  copyFilesToFirebaseStorage?: boolean;
}): Promise<{
  slidesCount: number;
  mediaCount: number;
  azanCount: number;
  storageCopied: number;
  storageSkippedNote?: string;
  bundle: DashboardBundle;
}> {
  const fbDb = getAdminFirestore();
  if (!fbDb) {
    throw new Error(
      'Firebase Admin Service Account belum diisi (FIREBASE_SERVICE_ACCOUNT_JSON atau FIREBASE_CLIENT_EMAIL + FIREBASE_PRIVATE_KEY di .env.local / Vercel).'
    );
  }

  // Ambil data sumber: utamakan dari Supabase jika masih terhubung agar semua editan terbaru ikut pindah!
  const sbBundle = options?.source !== 'current' ? await readFromSupabase() : null;
  const source = sbBundle || (await getDashboardBundle());

  let identity = structuredClone(source.identity);
  let slides = structuredClone(source.slides.length ? source.slides : DEFAULT_SLIDES);
  let mediaAssets = structuredClone(source.mediaAssets);
  const azanSchedules = structuredClone(source.azanSchedules);

  let storageCopied = 0;
  let storageSkippedNote: string | undefined;

  if (options?.copyFilesToFirebaseStorage) {
    const fbBucket = getAdminStorageBucket();
    if (fbBucket) {
      try {
        const [exists] = await fbBucket.exists();
        if (!exists) {
          storageSkippedNote =
            'Bucket Firebase Storage belum aktif (paket Spark memerlukan upgrade Blaze untuk Firebase Storage). File media tetap aman memakai URL Supabase Storage yang sudah aktif!';
        } else {
          const urlMap: Record<string, string> = {};
          for (const asset of mediaAssets) {
            if (!asset.fileUrl || asset.storagePath?.startsWith('firebase:')) continue;
            try {
              let buf: Buffer | null = null;
              let contentType = asset.mimeType || 'application/octet-stream';
              if (asset.fileUrl.startsWith('http://') || asset.fileUrl.startsWith('https://')) {
                const res = await fetch(asset.fileUrl);
                if (res.ok) {
                  buf = Buffer.from(await res.arrayBuffer());
                  contentType = res.headers.get('content-type') || contentType;
                }
              } else if (asset.fileUrl.startsWith('/assets/')) {
                const localPath = path.join(process.cwd(), 'public', asset.fileUrl);
                if (fs.existsSync(localPath)) buf = fs.readFileSync(localPath);
              }
              if (buf) {
                const cleanName = (asset.fileName || `${asset.id}.bin`).replace(/[^a-zA-Z0-9._-]/g, '_');
                const destPath = `${asset.category}/${cleanName}`;
                const token = crypto.randomUUID();
                await fbBucket.file(destPath).save(buf, {
                  metadata: {
                    contentType,
                    metadata: { firebaseStorageDownloadTokens: token },
                  },
                });
                const encoded = encodeURIComponent(destPath);
                const publicUrl = `https://firebasestorage.googleapis.com/v0/b/${fbBucket.name}/o/${encoded}?alt=media&token=${token}`;
                urlMap[asset.fileUrl] = publicUrl;
                asset.fileUrl = publicUrl;
                asset.storagePath = `firebase:${destPath}`;
                storageCopied++;
              }
            } catch {}
          }
          if (Object.keys(urlMap).length > 0) {
            identity = replaceUrlsDeep(identity, urlMap);
            slides = replaceUrlsDeep(slides, urlMap);
          }
        }
      } catch {
        storageSkippedNote =
          'Firebase Storage belum diaktifkan. Database Firestore tetap berhasil dimigrasikan, dan media tetap memakai URL aktif yang ada.';
      }
    }
  }

  const now = new Date().toISOString();

  // 1. Tulis dashboard_settings/main
  await fbDb.collection('dashboard_settings').doc('main').set(
    stripUndefined({
      identity,
      theme: source.theme,
      playback: source.playback,
      integrations: source.integrations,
      updatedAt: now,
    })
  );

  // 2. Tulis semua slides dalam batch
  const slidesBatch = fbDb.batch();
  slides.forEach((s, idx) => {
    slidesBatch.set(
      fbDb.collection('slides').doc(s.id),
      stripUndefined({ ...s, sortOrder: idx, updatedAt: now })
    );
  });
  await slidesBatch.commit();

  // 3. Tulis semua media_assets dalam batch
  const mediaBatch = fbDb.batch();
  mediaAssets.forEach((m, idx) => {
    const docId = m.id || crypto.randomUUID();
    mediaBatch.set(
      fbDb.collection('media_assets').doc(docId),
      stripUndefined({ ...m, id: docId, sortOrder: m.sortOrder ?? idx, updatedAt: now })
    );
  });
  await mediaBatch.commit();

  // 4. Tulis semua azan_schedules dalam batch
  const azanBatch = fbDb.batch();
  const azanEntries = Object.entries(azanSchedules);
  azanEntries.forEach(([dt, val]) => {
    azanBatch.set(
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
  await azanBatch.commit();

  return {
    slidesCount: slides.length,
    mediaCount: mediaAssets.length,
    azanCount: azanEntries.length,
    storageCopied,
    storageSkippedNote,
    bundle: await getDashboardBundle(),
  };
}

/* ==================== SUPABASE SEED HELPER (LEGACY / HYBRID) ==================== */
async function seedSlidesToSupabase(
  admin: NonNullable<ReturnType<typeof getSupabaseAdminClient>>,
  slides: SlideConfig[]
) {
  await admin.from('slides').upsert(
    slides.map((s, idx) => ({
      id: s.id,
      slug: s.slug,
      type: s.type,
      title: s.title,
      subtitle: s.subtitle,
      enabled: s.enabled,
      sort_order: idx,
      duration_sec: s.durationSec,
      content: s.content,
      style_override: s.styleOverride || {},
    })),
    { onConflict: 'id' }
  );
}

const MIME_MAP: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.mp3': 'audio/mpeg',
  '.m4a': 'audio/mp4',
  '.wav': 'audio/wav',
  '.ogg': 'audio/ogg',
  '.aac': 'audio/aac',
};

function sanitizeStoragePath(relPath: string): string {
  return relPath
    .replace(/\\/g, '/')
    .split('/')
    .map((seg) => seg.replace(/[^a-zA-Z0-9._-]/g, '_').replace(/_+/g, '_'))
    .join('/');
}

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

export async function seedToSupabase(options?: {
  uploadLocalAssets?: boolean;
}): Promise<{
  uploadedCount: number;
  failedFiles: string[];
  bundle: DashboardBundle;
}> {
  const admin = getSupabaseAdminClient();
  if (!admin || !isSupabaseAdminConfigured()) {
    throw new Error('Supabase Service Role Key belum diisi.');
  }

  const current = await getDashboardBundle();
  const bucket = getSupabaseBucket();
  const urlMap: Record<string, string> = {};
  const pathMap: Record<string, { storagePath: string; mimeType: string; size: number }> = {};
  let uploadedCount = 0;
  const failedFiles: string[] = [];

  if (options?.uploadLocalAssets) {
    const assetsRoot = path.join(process.cwd(), 'public', 'assets');
    const walk = (dir: string): string[] => {
      if (!fs.existsSync(dir)) return [];
      const res: string[] = [];
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) res.push(...walk(full));
        else res.push(full);
      }
      return res;
    };
    for (const fullPath of walk(assetsRoot)) {
      const rel = path.relative(assetsRoot, fullPath).replace(/\\/g, '/');
      const localUrl = `/assets/${rel}`;
      const ext = path.extname(fullPath).toLowerCase();
      const mimeType = MIME_MAP[ext] || 'application/octet-stream';
      const storagePath = sanitizeStoragePath(rel);
      try {
        const buf = fs.readFileSync(fullPath);
        const { error } = await admin.storage.from(bucket).upload(storagePath, buf, {
          contentType: mimeType,
          upsert: true,
        });
        if (error) failedFiles.push(`${rel}: ${error.message}`);
        else {
          const { data } = admin.storage.from(bucket).getPublicUrl(storagePath);
          urlMap[localUrl] = data.publicUrl;
          pathMap[localUrl] = { storagePath, mimeType, size: buf.length };
          uploadedCount++;
        }
      } catch (err) {
        failedFiles.push(`${rel}: ${err instanceof Error ? err.message : 'Gagal baca file'}`);
      }
    }
  }

  const identity = replaceUrlsDeep(current.identity, urlMap);
  const slides = replaceUrlsDeep(current.slides.length ? current.slides : DEFAULT_SLIDES, urlMap);

  await admin.from('dashboard_settings').upsert(
    {
      id: 'main',
      identity,
      theme: current.theme,
      playback: current.playback,
      integrations: current.integrations,
    },
    { onConflict: 'id' }
  );
  await seedSlidesToSupabase(admin, slides);

  return { uploadedCount, failedFiles, bundle: await getDashboardBundle() };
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
        stripUndefined({ scheduleDate: dt, zuhur: val.zuhur || '', ashar: val.ashar || '', notes: val.notes || '', updatedAt: now })
      );
    });
    await batch.commit();
    return getDashboardBundle();
  }

  const sbAdmin = getSupabaseAdminClient();
  if (sbAdmin) {
    await sbAdmin.from('dashboard_settings').upsert(
      {
        id: 'main',
        identity: next.identity,
        theme: next.theme,
        playback: next.playback,
        integrations: next.integrations,
      },
      { onConflict: 'id' }
    );
    await seedSlidesToSupabase(sbAdmin, next.slides);
    return getDashboardBundle();
  }

  return writeLocalStore(next);
}
