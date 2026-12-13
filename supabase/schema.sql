-- =====================================================================
-- SKEMA DATABASE & STORAGE SUPABASE — DASHBOARD BPS KUANTAN SINGINGI
-- Jalankan seluruh script ini SEKALI di Supabase Dashboard -> SQL Editor
-- Aman dijalankan ulang (idempotent).
-- =====================================================================

-- 1. Ekstensi UUID
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- =====================================================================
-- TABEL 1: dashboard_settings (Identitas, Tema/Warna/Ukuran/Border, Playback, Integrasi)
-- =====================================================================
CREATE TABLE IF NOT EXISTS public.dashboard_settings (
  id TEXT PRIMARY KEY DEFAULT 'main',
  identity JSONB NOT NULL DEFAULT '{}'::jsonb,
  theme JSONB NOT NULL DEFAULT '{}'::jsonb,
  playback JSONB NOT NULL DEFAULT '{}'::jsonb,
  integrations JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- =====================================================================
-- TABEL 2: slides (Semua slide bawaan 1-7 + slide custom tambahan)
-- =====================================================================
CREATE TABLE IF NOT EXISTS public.slides (
  id TEXT PRIMARY KEY,
  slug TEXT UNIQUE NOT NULL,
  type TEXT NOT NULL CHECK (
    type IN ('matrix', 'agenda', 'profil', 'infografis', 'poster', 'video', 'azan', 'custom')
  ),
  title TEXT NOT NULL,
  subtitle TEXT NOT NULL DEFAULT '',
  enabled BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order INTEGER NOT NULL DEFAULT 0,
  duration_sec INTEGER NOT NULL DEFAULT 12,
  content JSONB NOT NULL DEFAULT '{}'::jsonb,
  style_override JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_slides_order ON public.slides (sort_order ASC);

-- =====================================================================
-- TABEL 3: media_assets (Lagu/Musik, Azan, Panggilan, Pengumuman, Gambar, Video)
-- =====================================================================
CREATE TABLE IF NOT EXISTS public.media_assets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  category TEXT NOT NULL CHECK (
    category IN (
      'logo', 'kepala', 'image', 'infografis', 'poster', 'video',
      'music_biasa', 'music_jumat', 'music_hari',
      'azan_zuhur', 'azan_ashar', 'panggilan', 'pengumuman', 'custom'
    )
  ),
  label TEXT NOT NULL DEFAULT '',
  title TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  file_name TEXT NOT NULL DEFAULT '',
  file_url TEXT NOT NULL,
  storage_path TEXT NOT NULL DEFAULT '',
  mime_type TEXT NOT NULL DEFAULT '',
  file_size BIGINT NOT NULL DEFAULT 0,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_media_category ON public.media_assets (category, sort_order ASC);

-- =====================================================================
-- TABEL 4: azan_schedules (Jadwal petugas azan per tanggal / override manual)
-- =====================================================================
CREATE TABLE IF NOT EXISTS public.azan_schedules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  schedule_date DATE UNIQUE NOT NULL,
  zuhur_officer TEXT NOT NULL DEFAULT '',
  ashar_officer TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_azan_date ON public.azan_schedules (schedule_date ASC);

-- =====================================================================
-- TRIGGER AUTO-UPDATE updated_at
-- =====================================================================
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_dashboard_settings_updated ON public.dashboard_settings;
CREATE TRIGGER trg_dashboard_settings_updated
BEFORE UPDATE ON public.dashboard_settings
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_slides_updated ON public.slides;
CREATE TRIGGER trg_slides_updated
BEFORE UPDATE ON public.slides
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_media_assets_updated ON public.media_assets;
CREATE TRIGGER trg_media_assets_updated
BEFORE UPDATE ON public.media_assets
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_azan_schedules_updated ON public.azan_schedules;
CREATE TRIGGER trg_azan_schedules_updated
BEFORE UPDATE ON public.azan_schedules
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- =====================================================================
-- ROW LEVEL SECURITY (RLS) & EXPLICIT GRANTS
-- Smart TV (anon) hanya bisa READ; Admin (authenticated / service_role) full CRUD
-- =====================================================================
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
GRANT SELECT ON public.dashboard_settings, public.slides, public.media_assets, public.azan_schedules TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.dashboard_settings, public.slides, public.media_assets, public.azan_schedules TO authenticated, service_role;
GRANT ALL ON public.dashboard_settings, public.slides, public.media_assets, public.azan_schedules TO service_role;

ALTER TABLE public.dashboard_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.slides ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.media_assets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.azan_schedules ENABLE ROW LEVEL SECURITY;

-- Public Read Policies (untuk Smart TV & halaman publik)
DROP POLICY IF EXISTS "Public read dashboard_settings" ON public.dashboard_settings;
CREATE POLICY "Public read dashboard_settings"
  ON public.dashboard_settings FOR SELECT USING (true);

DROP POLICY IF EXISTS "Public read slides" ON public.slides;
CREATE POLICY "Public read slides"
  ON public.slides FOR SELECT USING (true);

DROP POLICY IF EXISTS "Public read media_assets" ON public.media_assets;
CREATE POLICY "Public read media_assets"
  ON public.media_assets FOR SELECT USING (true);

DROP POLICY IF EXISTS "Public read azan_schedules" ON public.azan_schedules;
CREATE POLICY "Public read azan_schedules"
  ON public.azan_schedules FOR SELECT USING (true);

-- Authenticated Write Policies (jika memakai Supabase Auth di Admin)
-- Catatan: API server Next.js memakai SUPABASE_SERVICE_ROLE_KEY yang otomatis bypass RLS
DROP POLICY IF EXISTS "Auth manage dashboard_settings" ON public.dashboard_settings;
CREATE POLICY "Auth manage dashboard_settings"
  ON public.dashboard_settings FOR ALL TO authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Auth manage slides" ON public.slides;
CREATE POLICY "Auth manage slides"
  ON public.slides FOR ALL TO authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Auth manage media_assets" ON public.media_assets;
CREATE POLICY "Auth manage media_assets"
  ON public.media_assets FOR ALL TO authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Auth manage azan_schedules" ON public.azan_schedules;
CREATE POLICY "Auth manage azan_schedules"
  ON public.azan_schedules FOR ALL TO authenticated USING (true) WITH CHECK (true);

-- =====================================================================
-- SUPABASE STORAGE BUCKET: dashboard-media
-- Menyimpan Gambar, Infografis, Poster, Video, Lagu Musik, Suara Azan, Panggilan, Pengumuman
-- =====================================================================
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'dashboard-media',
  'dashboard-media',
  true,
  524288000, -- 500 MB per file (aman untuk video MP4 & musik panjang; Free tier Supabase mengikuti batas paket)
  ARRAY[
    'image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/svg+xml', 'image/avif',
    'video/mp4', 'video/webm', 'video/ogg', 'video/quicktime',
    'audio/mpeg', 'audio/mp3', 'audio/mp4', 'audio/x-m4a', 'audio/m4a', 'audio/wav', 'audio/ogg', 'audio/aac', 'audio/webm'
  ]
)
ON CONFLICT (id) DO UPDATE SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

-- Storage Policies untuk bucket dashboard-media
DROP POLICY IF EXISTS "Public read dashboard-media" ON storage.objects;
CREATE POLICY "Public read dashboard-media"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'dashboard-media');

DROP POLICY IF EXISTS "Auth upload dashboard-media" ON storage.objects;
CREATE POLICY "Auth upload dashboard-media"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'dashboard-media');

DROP POLICY IF EXISTS "Auth update dashboard-media" ON storage.objects;
CREATE POLICY "Auth update dashboard-media"
  ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'dashboard-media');

DROP POLICY IF EXISTS "Auth delete dashboard-media" ON storage.objects;
CREATE POLICY "Auth delete dashboard-media"
  ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'dashboard-media');

-- =====================================================================
-- REALTIME SUBSCRIPTION (agar TV langsung berubah saat Admin menyimpan)
-- =====================================================================
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND tablename = 'dashboard_settings'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.dashboard_settings;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND tablename = 'slides'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.slides;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND tablename = 'media_assets'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.media_assets;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND tablename = 'azan_schedules'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.azan_schedules;
  END IF;
END $$;
