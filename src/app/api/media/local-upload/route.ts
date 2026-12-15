import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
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
    const formData = await req.formData();
    const file = formData.get('file') as File | null;
    const category = String(formData.get('category') || 'image');

    if (!file) {
      return NextResponse.json({ error: 'File tidak ditemukan.' }, { status: 400 });
    }

    const folder = FOLDER_MAP[category] || 'uploads';
    const cleanName = file.name
      .replace(/[^a-zA-Z0-9._-]/g, '_')
      .replace(/_+/g, '_');
    const uniqueName = `${Date.now()}-${cleanName}`;
    const relPath = `${folder}/${uniqueName}`;
    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    // 1. Coba Firebase Storage
    const fbBucket = getAdminStorageBucket();
    if (fbBucket) {
      try {
        const [exists] = await fbBucket.exists();
        if (exists) {
          const token = crypto.randomUUID();
          await fbBucket.file(relPath).save(buffer, {
            metadata: {
              contentType: file.type || 'application/octet-stream',
              metadata: { firebaseStorageDownloadTokens: token },
            },
          });
          const encoded = encodeURIComponent(relPath);
          const publicUrl = `https://firebasestorage.googleapis.com/v0/b/${fbBucket.name}/o/${encoded}?alt=media&token=${token}`;
          return NextResponse.json({
            ok: true,
            mode: 'firebase',
            fileUrl: publicUrl,
            storagePath: `firebase:${relPath}`,
            fileName: file.name,
            mimeType: file.type,
            fileSize: file.size,
          });
        }
      } catch {
        // Fallback ke Supabase Storage / Lokal
      }
    }

    // 2. Hybrid Fallback: Supabase Storage
    const sbAdmin = getSupabaseAdminClient();
    if (sbAdmin) {
      const bucket = getSupabaseBucket();
      const { error } = await sbAdmin.storage.from(bucket).upload(relPath, buffer, {
        contentType: file.type || 'application/octet-stream',
        upsert: true,
      });
      if (!error) {
        const { data } = sbAdmin.storage.from(bucket).getPublicUrl(relPath);
        return NextResponse.json({
          ok: true,
          mode: 'supabase',
          fileUrl: data.publicUrl,
          storagePath: relPath,
          fileName: file.name,
          mimeType: file.type,
          fileSize: file.size,
        });
      }
    }

    if (process.env.VERCEL === '1') {
      return NextResponse.json(
        {
          error:
            'Upload file di Vercel membutuhkan Firebase Storage (Blaze) atau Supabase Storage (SUPABASE_SERVICE_ROLE_KEY) di Vercel Environment Variables.',
        },
        { status: 400 }
      );
    }

    // 3. Fallback penyimpanan lokal (public/uploads/...)
    const destDir = path.join(process.cwd(), 'public', 'uploads', folder);
    fs.mkdirSync(destDir, { recursive: true });
    const destPath = path.join(destDir, uniqueName);
    fs.writeFileSync(destPath, buffer);

    return NextResponse.json({
      ok: true,
      mode: 'local',
      fileUrl: `/uploads/${relPath}`,
      storagePath: '',
      fileName: file.name,
      mimeType: file.type,
      fileSize: file.size,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Gagal mengunggah file' },
      { status: 500 }
    );
  }
}
