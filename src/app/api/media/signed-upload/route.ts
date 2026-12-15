import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/auth';
import { getAdminFirestore, getAdminStorageBucket } from '@/lib/firebase-admin';
import { FIRESTORE_CHUNK_SIZE } from '@/lib/firebase-media';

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

    // 1. Jika Firebase Storage bucket aktif (Blaze)
    const fbBucket = getAdminStorageBucket();
    if (fbBucket) {
      try {
        const [exists] = await fbBucket.exists();
        if (exists) {
          const file = fbBucket.file(uniquePath);
          const [signedUrl] = await file.getSignedUrl({
            version: 'v4',
            action: 'write',
            expires: Date.now() + 15 * 60 * 1000,
            contentType,
          });
          const encodedPath = encodeURIComponent(uniquePath);
          const publicUrl = `https://firebasestorage.googleapis.com/v0/b/${fbBucket.name}/o/${encodedPath}?alt=media`;

          return NextResponse.json({
            mode: 'firebase-storage',
            bucket: fbBucket.name,
            path: `firebase-storage:${uniquePath}`,
            signedUrl,
            publicUrl,
          });
        }
      } catch {
        // Bucket Blaze belum aktif -> gunakan Firebase Firestore Chunks (100% Gratis!)
      }
    }

    // 2. Firebase Firestore Chunk Upload (100% Murni Firebase & Gratis di Spark!)
    if (getAdminFirestore()) {
      return NextResponse.json({
        mode: 'firebase-chunk',
        uploadId: crypto.randomUUID(),
        chunkSize: FIRESTORE_CHUNK_SIZE,
      });
    }

    return NextResponse.json({ mode: 'local' });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Gagal menyiapkan upload Firebase' },
      { status: 500 }
    );
  }
}
