import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/auth';
import { getSupabaseAdminClient, getSupabaseBucket } from '@/lib/supabase';

const FOLDER_MAP: Record<string, string> = {
  logo: 'branding',
  kepala: 'branding',
  image: 'images',
  infografis: 'infografis',
  poster: 'posters',
  video: 'videos',
  music_biasa: 'audio/musik',
  music_jumat: 'audio/musik',
  music_hari: 'audio/musik',
  azan_zuhur: 'audio/azan',
  azan_ashar: 'audio/azan',
  panggilan: 'audio/panggilan',
  pengumuman: 'audio/pengumuman',
  custom: 'custom',
};

export async function POST(req: Request) {
  const auth = await requireAdmin();
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  try {
    const body = (await req.json()) as {
      fileName: string;
      category?: string;
      contentType?: string;
    };

    const admin = getSupabaseAdminClient();
    if (!admin) {
      return NextResponse.json({ mode: 'local' });
    }

    const folder = FOLDER_MAP[body.category || 'image'] || 'uploads';
    const cleanName = String(body.fileName || 'file')
      .replace(/[^a-zA-Z0-9._-]/g, '_')
      .replace(/_+/g, '_');
    const uniquePath = `${folder}/${Date.now()}-${cleanName}`;
    const bucket = getSupabaseBucket();

    const { data, error } = await admin.storage
      .from(bucket)
      .createSignedUploadUrl(uniquePath);

    if (error || !data) {
      return NextResponse.json(
        {
          error: `Gagal membuat Signed Upload URL Supabase: ${error?.message || 'Unknown error'}. Pastikan bucket "${bucket}" sudah dibuat (jalankan supabase/schema.sql).`,
        },
        { status: 500 }
      );
    }

    const { data: pub } = admin.storage.from(bucket).getPublicUrl(uniquePath);

    return NextResponse.json({
      mode: 'supabase',
      bucket,
      path: uniquePath,
      token: data.token,
      signedUrl: data.signedUrl,
      publicUrl: pub.publicUrl,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Gagal menyiapkan upload' },
      { status: 500 }
    );
  }
}
