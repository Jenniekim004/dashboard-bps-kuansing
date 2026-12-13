import fs from 'node:fs';
import path from 'node:path';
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
  getSupabaseAdminClient,
  getSupabaseBucket,
  getSupabaseServerReadClient,
  isSupabaseAdminConfigured,
  isSupabaseConfigured,
} from './supabase';

const LOCAL_STORE_PATH = path.join(process.cwd(), 'data', 'local-store.json');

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

function readLocalStore(): DashboardBundle {
  const defaults = createDefaultBundle(false);
  try {
    if (!fs.existsSync(LOCAL_STORE_PATH)) return defaults;
    const raw = JSON.parse(fs.readFileSync(LOCAL_STORE_PATH, 'utf8')) as Partial<DashboardBundle>;
    return {
      storageMode: 'local',
      supabaseConfigured: isSupabaseConfigured(),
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
    return defaults;
  }
}

function writeLocalStore(bundle: DashboardBundle): DashboardBundle {
  if (process.env.VERCEL === '1') {
    throw new Error(
      'Di Vercel, perubahan wajib disimpan ke Supabase. Tambahkan NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY, dan SUPABASE_SERVICE_ROLE_KEY di Vercel → Settings → Environment Variables lalu Redeploy.'
    );
  }
  const dir = path.dirname(LOCAL_STORE_PATH);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  const next: DashboardBundle = {
    ...bundle,
    storageMode: 'local',
    supabaseConfigured: isSupabaseConfigured(),
    updatedAt: new Date().toISOString(),
  };
  fs.writeFileSync(LOCAL_STORE_PATH, JSON.stringify(next, null, 2), 'utf8');
  return next;
}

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

export async function getDashboardBundle(): Promise<DashboardBundle> {
  const client = getSupabaseServerReadClient();
  if (!client) {
    return readLocalStore();
  }

  try {
    const [settingsRes, slidesRes, mediaRes, azanRes] = await Promise.all([
      client.from('dashboard_settings').select('*').eq('id', 'main').maybeSingle(),
      client.from('slides').select('*').order('sort_order', { ascending: true }),
      client.from('media_assets').select('*').order('sort_order', { ascending: true }),
      client.from('azan_schedules').select('*').order('schedule_date', { ascending: true }),
    ]);

    if (settingsRes.error && slidesRes.error) {
      const fallback = readLocalStore();
      return {
        ...fallback,
        storageMode: 'local',
        supabaseConfigured: true,
        supabaseError: `Supabase menolak koneksi: ${settingsRes.error.message} (Periksa kembali SUPABASE_SERVICE_ROLE_KEY di Vercel — pastikan berisi sb_secret_... yang valid dari Supabase → API Keys → Secret keys).`,
      };
    }

    const defaults = createDefaultBundle(true);
    const settingsRow = settingsRes.data;

    const identity: DashboardIdentity = {
      ...DEFAULT_IDENTITY,
      ...((settingsRow?.identity as Partial<DashboardIdentity>) || {}),
    };
    const theme: DashboardTheme = deepMergeTheme(
      settingsRow?.theme as Partial<DashboardTheme> | undefined
    );
    const playback: DashboardPlayback = {
      ...DEFAULT_PLAYBACK,
      ...((settingsRow?.playback as Partial<DashboardPlayback>) || {}),
    };
    const integrations: DashboardIntegrations = {
      ...DEFAULT_INTEGRATIONS,
      ...((settingsRow?.integrations as Partial<DashboardIntegrations>) || {}),
    };

    const slides: SlideConfig[] =
      slidesRes.data && slidesRes.data.length > 0
        ? slidesRes.data.map((r) => mapSlideRow(r as Record<string, unknown>))
        : defaults.slides;

    const mediaAssets: MediaAssetRecord[] =
      mediaRes.data && mediaRes.data.length > 0
        ? mediaRes.data.map((r) => mapMediaRow(r as Record<string, unknown>))
        : defaults.mediaAssets;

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
      supabaseConfigured: true,
      identity,
      theme,
      playback,
      integrations,
      slides,
      mediaAssets,
      azanSchedules,
      updatedAt: settingsRow?.updated_at
        ? String(settingsRow.updated_at)
        : new Date().toISOString(),
    };
  } catch {
    const fallback = readLocalStore();
    return {
      ...fallback,
      storageMode: 'local',
      supabaseConfigured: isSupabaseConfigured(),
    };
  }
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

  const admin = getSupabaseAdminClient();
  if (!admin) {
    return writeLocalStore({
      ...current,
      identity: nextIdentity,
      theme: nextTheme,
      playback: nextPlayback,
      integrations: nextIntegrations,
    });
  }

  const { error } = await admin.from('dashboard_settings').upsert(
    {
      id: 'main',
      identity: nextIdentity,
      theme: nextTheme,
      playback: nextPlayback,
      integrations: nextIntegrations,
    },
    { onConflict: 'id' }
  );

  if (error) {
    throw new Error(`Gagal menyimpan pengaturan ke Supabase: ${error.message}`);
  }

  return getDashboardBundle();
}

export async function createSlide(slide: Omit<SlideConfig, 'sortOrder'> & { sortOrder?: number }): Promise<SlideConfig> {
  const current = await getDashboardBundle();
  const sortOrder = slide.sortOrder ?? current.slides.length;
  const fullSlide: SlideConfig = {
    ...slide,
    sortOrder,
    styleOverride: slide.styleOverride || {},
  };

  const admin = getSupabaseAdminClient();
  if (!admin) {
    const updatedSlides = [...current.slides, fullSlide].sort((a, b) => a.sortOrder - b.sortOrder);
    writeLocalStore({ ...current, slides: updatedSlides });
    return fullSlide;
  }

  // Pastikan slide bawaan sudah tersimpan juga jika tabel masih kosong
  const { count } = await admin.from('slides').select('id', { count: 'exact', head: true });
  if (!count || count === 0) {
    await seedSlidesToSupabase(admin, current.slides);
  }

  const { data, error } = await admin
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

  if (error) throw new Error(`Gagal membuat slide di Supabase: ${error.message}`);
  return mapSlideRow(data as Record<string, unknown>);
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

  const admin = getSupabaseAdminClient();
  if (!admin) {
    const updatedSlides = current.slides.map((s) => (s.id === id ? merged : s));
    writeLocalStore({ ...current, slides: updatedSlides });
    return merged;
  }

  const { count } = await admin.from('slides').select('id', { count: 'exact', head: true });
  if (!count || count === 0) {
    await seedSlidesToSupabase(admin, current.slides);
  }

  const { data, error } = await admin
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

  if (error) throw new Error(`Gagal memperbarui slide di Supabase: ${error.message}`);
  return mapSlideRow(data as Record<string, unknown>);
}

export async function deleteSlide(id: string): Promise<void> {
  const current = await getDashboardBundle();
  const admin = getSupabaseAdminClient();
  if (!admin) {
    const remaining = current.slides
      .filter((s) => s.id !== id)
      .map((s, idx) => ({ ...s, sortOrder: idx }));
    writeLocalStore({ ...current, slides: remaining });
    return;
  }

  const { count } = await admin.from('slides').select('id', { count: 'exact', head: true });
  if (!count || count === 0) {
    await seedSlidesToSupabase(
      admin,
      current.slides.filter((s) => s.id !== id)
    );
    return;
  }

  const { error } = await admin.from('slides').delete().eq('id', id);
  if (error) throw new Error(`Gagal menghapus slide di Supabase: ${error.message}`);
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

  const admin = getSupabaseAdminClient();
  if (!admin) {
    writeLocalStore({ ...current, slides: ordered });
    return ordered;
  }

  const { error } = await admin.from('slides').upsert(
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

export async function createMediaAsset(
  input: Omit<MediaAssetRecord, 'id' | 'createdAt' | 'updatedAt'>
): Promise<MediaAssetRecord> {
  const current = await getDashboardBundle();
  const admin = getSupabaseAdminClient();

  if (!admin) {
    const created: MediaAssetRecord = {
      ...input,
      id: `local-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    writeLocalStore({ ...current, mediaAssets: [...current.mediaAssets, created] });
    return created;
  }

  const { data, error } = await admin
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

  if (error) throw new Error(`Gagal menyimpan metadata media ke Supabase: ${error.message}`);
  return mapMediaRow(data as Record<string, unknown>);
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
  };

  const admin = getSupabaseAdminClient();
  if (!admin) {
    const next = current.mediaAssets.map((m) => (m.id === id ? merged : m));
    writeLocalStore({ ...current, mediaAssets: next });
    return merged;
  }

  // Jika aset masih default-* (belum berupa UUID di Supabase), insert baru ke tabel media_assets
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

  const { data, error } = await admin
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

export async function deleteMediaAsset(id: string): Promise<void> {
  const current = await getDashboardBundle();
  const target = current.mediaAssets.find((m) => m.id === id);
  const admin = getSupabaseAdminClient();

  if (!admin) {
    if (target?.fileUrl.startsWith('/uploads/')) {
      const localFile = path.join(process.cwd(), 'public', target.fileUrl);
      if (fs.existsSync(localFile)) {
        try {
          fs.unlinkSync(localFile);
        } catch {}
      }
    }
    writeLocalStore({
      ...current,
      mediaAssets: current.mediaAssets.filter((m) => m.id !== id),
    });
    return;
  }

  if (target?.storagePath) {
    await admin.storage.from(getSupabaseBucket()).remove([target.storagePath]);
  }

  if (!id.startsWith('default-')) {
    const { error } = await admin.from('media_assets').delete().eq('id', id);
    if (error) throw new Error(`Gagal menghapus aset media: ${error.message}`);
  }
}

export async function upsertAzanSchedule(
  scheduleDate: string,
  entry: AzanScheduleEntry
): Promise<Record<string, AzanScheduleEntry>> {
  const current = await getDashboardBundle();
  const admin = getSupabaseAdminClient();
  if (!admin) {
    const next = { ...current.azanSchedules, [scheduleDate]: entry };
    writeLocalStore({ ...current, azanSchedules: next });
    return next;
  }

  const { error } = await admin.from('azan_schedules').upsert(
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

export async function deleteAzanSchedule(scheduleDate: string): Promise<Record<string, AzanScheduleEntry>> {
  const current = await getDashboardBundle();
  const admin = getSupabaseAdminClient();
  if (!admin) {
    const next = { ...current.azanSchedules };
    delete next[scheduleDate];
    writeLocalStore({ ...current, azanSchedules: next });
    return next;
  }

  const { error } = await admin.from('azan_schedules').delete().eq('schedule_date', scheduleDate);
  if (error) throw new Error(`Gagal menghapus jadwal petugas azan: ${error.message}`);
  const bundle = await getDashboardBundle();
  return bundle.azanSchedules;
}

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
  if (typeof obj === 'string') {
    return (urlMap[obj] || obj) as T;
  }
  if (Array.isArray(obj)) {
    return obj.map((item) => replaceUrlsDeep(item, urlMap)) as T;
  }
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
    throw new Error(
      'Supabase Service Role Key belum diisi di .env.local (NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY).'
    );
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

    const files = walk(assetsRoot);
    for (const fullPath of files) {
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
        if (error) {
          failedFiles.push(`${rel}: ${error.message}`);
        } else {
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

  const { error: settingsErr } = await admin.from('dashboard_settings').upsert(
    {
      id: 'main',
      identity,
      theme: current.theme,
      playback: current.playback,
      integrations: current.integrations,
    },
    { onConflict: 'id' }
  );
  if (settingsErr) throw new Error(`Gagal seed dashboard_settings: ${settingsErr.message}`);

  await seedSlidesToSupabase(admin, slides);

  // Seed media_assets jika tabel masih kosong atau jika baru mengupload aset lokal
  const { count: mediaCount } = await admin
    .from('media_assets')
    .select('id', { count: 'exact', head: true });

  if (!mediaCount || mediaCount === 0 || uploadedCount > 0) {
    if (uploadedCount > 0 && mediaCount && mediaCount > 0) {
      // Update existing local /assets/ URLs
      const { data: existingMedia } = await admin.from('media_assets').select('*');
      if (existingMedia) {
        for (const row of existingMedia) {
          const mapped = urlMap[String(row.file_url)];
          const meta = pathMap[String(row.file_url)];
          if (mapped && meta) {
            await admin
              .from('media_assets')
              .update({
                file_url: mapped,
                storage_path: meta.storagePath,
                mime_type: meta.mimeType,
                file_size: meta.size,
              })
              .eq('id', row.id);
          }
        }
      }
    } else {
      const rowsToInsert = current.mediaAssets.map((m, idx) => {
        const mappedUrl = urlMap[m.fileUrl] || m.fileUrl;
        const meta = pathMap[m.fileUrl];
        return {
          category: m.category,
          label: m.label,
          title: m.title,
          description: m.description,
          file_name: m.fileName,
          file_url: mappedUrl,
          storage_path: meta?.storagePath || m.storagePath || '',
          mime_type: meta?.mimeType || m.mimeType || '',
          file_size: meta?.size || m.fileSize || 0,
          metadata: m.metadata || {},
          sort_order: m.sortOrder ?? idx,
          is_active: m.isActive !== false,
        };
      });

      // Tambahkan juga file gambar/infografis/poster/video yang terupload agar tampil di Media Library
      const registeredUrls = new Set(rowsToInsert.map((r) => r.file_url));
      for (const [localUrl, pubUrl] of Object.entries(urlMap)) {
        if (registeredUrls.has(pubUrl)) continue;
        const meta = pathMap[localUrl];
        const baseName = path.basename(localUrl);
        let category: MediaCategory = 'image';
        if (localUrl.includes('/video/')) category = 'video';
        else if (baseName.startsWith('infografis')) category = 'infografis';
        else if (baseName.startsWith('foto')) category = 'poster';
        else if (baseName.includes('logo')) category = 'logo';
        else if (baseName.includes('kepala')) category = 'kepala';
        rowsToInsert.push({
          category,
          label: baseName.replace(/\.[^.]+$/, ''),
          title: baseName.replace(/\.[^.]+$/, ''),
          description: 'Aset bawaan BPS Kuansing',
          file_name: baseName,
          file_url: pubUrl,
          storage_path: meta?.storagePath || '',
          mime_type: meta?.mimeType || '',
          file_size: meta?.size || 0,
          metadata: {},
          sort_order: rowsToInsert.length,
          is_active: true,
        });
      }

      if (rowsToInsert.length > 0) {
        await admin.from('media_assets').insert(rowsToInsert);
      }
    }
  }

  // Seed azan_schedules
  const azanRows = Object.entries(current.azanSchedules).map(([dt, val]) => ({
    schedule_date: dt,
    zuhur_officer: val.zuhur || '',
    ashar_officer: val.ashar || '',
    notes: val.notes || '',
  }));
  if (azanRows.length > 0) {
    await admin.from('azan_schedules').upsert(azanRows, { onConflict: 'schedule_date' });
  }

  return {
    uploadedCount,
    failedFiles,
    bundle: await getDashboardBundle(),
  };
}

export async function importDashboardBundle(payload: Partial<DashboardBundle>): Promise<DashboardBundle> {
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

  const admin = getSupabaseAdminClient();
  if (!admin) {
    return writeLocalStore(next);
  }

  await admin.from('dashboard_settings').upsert(
    {
      id: 'main',
      identity: next.identity,
      theme: next.theme,
      playback: next.playback,
      integrations: next.integrations,
    },
    { onConflict: 'id' }
  );

  await seedSlidesToSupabase(admin, next.slides);

  const azanRows = Object.entries(next.azanSchedules).map(([dt, val]) => ({
    schedule_date: dt,
    zuhur_officer: val.zuhur || '',
    ashar_officer: val.ashar || '',
    notes: val.notes || '',
  }));
  if (azanRows.length > 0) {
    await admin.from('azan_schedules').upsert(azanRows, { onConflict: 'schedule_date' });
  }

  return getDashboardBundle();
}
