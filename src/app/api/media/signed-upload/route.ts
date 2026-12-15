import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/auth';
import { getAdminStorageBucket } from '@/lib/firebase-admin';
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

    const folder = FOLDER_MAP[body.category || 'image'] || 'uploads';
    const cleanName = String(body.fileName || 'file')
      .replace(/[^a-zA-Z0-9._-]/g, '_')
      .replace(/_+/g, '_');
    const uniquePath = `${folder}/${Date.now()}-${cleanName}`;
    const contentType = body.contentType || 'application/octet-stream';

    // 1. Coba Firebase Storage Signed Upload URL jika bucket aktif
    const fbBucket = getAdminStorageBucket();
    if (fbBucket) {
      try {
        const [exists] = await fbBucket.exists();
        if (exists) {
          const downloadToken = crypto.randomUUID();
          const file = fbBucket.file(uniquePath);
          const [signedUrl] = await file.getSignedUrl({
            version: 'v4',
            action: 'write',
            expires: Date.now() + 15 * 60 * 1000,
            contentType,
          });
          // Catatan: file akan dibuat publik setelah upload atau menggunakan endpoint Firebase Storage
          const encodedPath = encodeURIComponent(uniquePath);
          const publicUrl = `https://firebasestorage.googleapis.com/v0/b/${fbBucket.name}/o/${encodedPath}?alt=media`;

          return NextResponse.json({
            mode: 'firebase',
            bucket: fbBucket.name,
            path: `firebase:${uniquePath}`,
            token: downloadToken,
            signedUrl,
            publicUrl,
          });
        }
      } catch {
        // Bucket Firebase belum aktif (mis. Spark plan) -> lanjut ke Supabase Storage hybrid / lokal
      }
    }

    // 2. Hybrid Fallback: Supabase Storage Signed Upload URL (Gratis untuk file besar video/musik!)
    const sbAdmin = getSupabaseAdminClient();
    if (sbAdmin) {
      const bucket = getSupabaseBucket();
      const { data, error } = await sbAdmin.storage
        .from(bucket)
        .createSignedUploadUrl(uniquePath);

      if (!error && data) {
        const { data: pub } = sbAdmin.storage.from(bucket).getPublicUrl(uniquePath);
        return NextResponse.json({
          mode: 'supabase',
          bucket,
          path: uniquePath,
          token: data.token,
          signedUrl: data.signedUrl,
          publicUrl: pub.publicUrl,
        });
      }
    }

    return NextResponse.json({ mode: 'local' });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Gagal menyiapkan upload' },
      { status: 500 }
    );
  }
}
