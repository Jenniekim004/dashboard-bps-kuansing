import fs from 'node:fs';
import path from 'node:path';
import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/auth';
import { isFirebaseAdminConfigured } from '@/lib/firebase-admin';
import { saveBufferToFirebaseMedia } from '@/lib/firebase-media';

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
    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    // Simpan 100% ke Firebase (Firebase Storage jika Blaze, atau Firestore Chunks jika Spark)
    if (isFirebaseAdminConfigured()) {
      const saved = await saveBufferToFirebaseMedia({
        buffer,
        fileName: file.name,
        mimeType: file.type || 'application/octet-stream',
        folder,
      });
      return NextResponse.json({
        ok: true,
        mode: 'firebase',
        fileUrl: saved.fileUrl,
        storagePath: saved.storagePath,
        fileName: file.name,
        mimeType: file.type,
        fileSize: file.size,
      });
    }

    if (process.env.VERCEL === '1') {
      return NextResponse.json(
        {
          error:
            'Upload file di Vercel membutuhkan FIREBASE_SERVICE_ACCOUNT_JSON di Vercel → Settings → Environment Variables.',
        },
        { status: 400 }
      );
    }

    const cleanName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_').replace(/_+/g, '_');
    const uniqueName = `${Date.now()}-${cleanName}`;
    const relPath = `${folder}/${uniqueName}`;
    const destDir = path.join(process.cwd(), 'public', 'uploads', folder);
    fs.mkdirSync(destDir, { recursive: true });
    fs.writeFileSync(path.join(destDir, uniqueName), buffer);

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
      { error: err instanceof Error ? err.message : 'Gagal mengunggah file ke Firebase' },
      { status: 500 }
    );
  }
}
