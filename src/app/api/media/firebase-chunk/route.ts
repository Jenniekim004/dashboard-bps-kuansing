import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/auth';
import { getAdminFirestore } from '@/lib/firebase-admin';
import { FIRESTORE_CHUNK_SIZE, type FirebaseFileManifest } from '@/lib/firebase-media';

export async function POST(req: Request) {
  const auth = await requireAdmin();
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  try {
    const db = getAdminFirestore();
    if (!db) {
      return NextResponse.json(
        { error: 'Firebase Admin belum dikonfigurasi (FIREBASE_SERVICE_ACCOUNT_JSON).' },
        { status: 500 }
      );
    }

    const uploadId = req.headers.get('x-upload-id') || crypto.randomUUID();
    const chunkIndex = parseInt(req.headers.get('x-chunk-index') || '0', 10);
    const totalChunks = parseInt(req.headers.get('x-total-chunks') || '1', 10);
    const fileName = decodeURIComponent(req.headers.get('x-file-name') || 'file.bin');
    const mimeType = req.headers.get('x-file-mime') || 'application/octet-stream';
    const fileSize = parseInt(req.headers.get('x-file-size') || '0', 10);
    const chunkSize = parseInt(req.headers.get('x-chunk-size') || String(FIRESTORE_CHUNK_SIZE), 10);

    const ab = await req.arrayBuffer();
    const buf = Buffer.from(ab);

    await db.collection('media_chunks').doc(`${uploadId}_${chunkIndex}`).set({
      fileId: uploadId,
      idx: chunkIndex,
      data: buf,
    });

    const isLast = chunkIndex >= totalChunks - 1;
    if (isLast) {
      const manifest: FirebaseFileManifest = {
        id: uploadId,
        fileName,
        mimeType,
        fileSize: fileSize || buf.length,
        totalChunks,
        chunkSize,
        createdAt: new Date().toISOString(),
      };
      await db.collection('media_files').doc(uploadId).set(manifest);

      return NextResponse.json({
        ok: true,
        done: true,
        uploadId,
        fileUrl: `/api/media/file/${uploadId}`,
        storagePath: `firebase-fs:${uploadId}`,
      });
    }

    return NextResponse.json({ ok: true, done: false, uploadId, chunkIndex });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Gagal menyimpan potongan file ke Firebase' },
      { status: 500 }
    );
  }
}
