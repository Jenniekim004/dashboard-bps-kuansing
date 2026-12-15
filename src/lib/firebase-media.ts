import crypto from 'node:crypto';
import { getAdminFirestore, getAdminStorageBucket } from './firebase-admin';

export const FIRESTORE_CHUNK_SIZE = 700 * 1024; // 700 KB binary per Firestore doc (limit 1 MiB)

export interface FirebaseFileManifest {
  id: string;
  fileName: string;
  mimeType: string;
  fileSize: number;
  totalChunks: number;
  chunkSize: number;
  createdAt: string;
}

export async function saveBufferToFirebaseMedia(options: {
  buffer: Buffer;
  fileName: string;
  mimeType: string;
  folder: string;
}): Promise<{ fileUrl: string; storagePath: string; mode: 'firebase-storage' | 'firebase-firestore' }> {
  const { buffer, fileName, mimeType, folder } = options;
  const cleanName = fileName.replace(/[^a-zA-Z0-9._-]/g, '_').replace(/_+/g, '_');

  // 1. Jika Firebase Storage bucket sudah aktif (Blaze), simpan langsung ke Firebase Storage
  const bucket = getAdminStorageBucket();
  if (bucket) {
    try {
      const [exists] = await bucket.exists();
      if (exists) {
        const destPath = `${folder}/${Date.now()}-${cleanName}`;
        const token = crypto.randomUUID();
        await bucket.file(destPath).save(buffer, {
          metadata: {
            contentType: mimeType || 'application/octet-stream',
            metadata: { firebaseStorageDownloadTokens: token },
          },
        });
        const encoded = encodeURIComponent(destPath);
        const fileUrl = `https://firebasestorage.googleapis.com/v0/b/${bucket.name}/o/${encoded}?alt=media&token=${token}`;
        return {
          fileUrl,
          storagePath: `firebase-storage:${destPath}`,
          mode: 'firebase-storage',
        };
      }
    } catch {
      // Bucket belum aktif (Spark plan) -> lanjut ke Firestore Binary Chunks
    }
  }

  // 2. Simpan langsung ke Firebase Cloud Firestore (100% Gratis di Spark Plan!)
  const db = getAdminFirestore();
  if (!db) {
    throw new Error(
      'Firebase Admin belum dikonfigurasi. Pastikan FIREBASE_SERVICE_ACCOUNT_JSON terpasang di .env.local / Vercel.'
    );
  }

  const fileId = crypto.randomUUID();
  const totalChunks = Math.max(1, Math.ceil(buffer.length / FIRESTORE_CHUNK_SIZE));

  // Tulis chunk per batch (maksimal 8 chunk per batch agar hemat memori & cepat)
  for (let start = 0; start < totalChunks; start += 8) {
    const batch = db.batch();
    const end = Math.min(totalChunks, start + 8);
    for (let i = start; i < end; i++) {
      const slice = buffer.subarray(i * FIRESTORE_CHUNK_SIZE, (i + 1) * FIRESTORE_CHUNK_SIZE);
      batch.set(db.collection('media_chunks').doc(`${fileId}_${i}`), {
        fileId,
        idx: i,
        data: slice,
      });
    }
    await batch.commit();
  }

  const manifest: FirebaseFileManifest = {
    id: fileId,
    fileName,
    mimeType: mimeType || 'application/octet-stream',
    fileSize: buffer.length,
    totalChunks,
    chunkSize: FIRESTORE_CHUNK_SIZE,
    createdAt: new Date().toISOString(),
  };

  await db.collection('media_files').doc(fileId).set(manifest);

  return {
    fileUrl: `/api/media/file/${fileId}`,
    storagePath: `firebase-fs:${fileId}`,
    mode: 'firebase-firestore',
  };
}

export async function deleteFirebaseMediaByStoragePath(storagePath: string): Promise<void> {
  if (!storagePath) return;

  if (storagePath.startsWith('firebase-storage:') || storagePath.startsWith('firebase:')) {
    const bucket = getAdminStorageBucket();
    if (bucket) {
      const cleanPath = storagePath.replace(/^firebase(-storage)?:/, '');
      await bucket.file(cleanPath).delete({ ignoreNotFound: true }).catch(() => {});
    }
    return;
  }

  if (storagePath.startsWith('firebase-fs:')) {
    const db = getAdminFirestore();
    if (!db) return;
    const fileId = storagePath.replace(/^firebase-fs:/, '');
    const manifestSnap = await db.collection('media_files').doc(fileId).get();
    const totalChunks = Number(manifestSnap.data()?.totalChunks || 0);

    for (let start = 0; start < totalChunks; start += 250) {
      const batch = db.batch();
      const end = Math.min(totalChunks, start + 250);
      for (let i = start; i < end; i++) {
        batch.delete(db.collection('media_chunks').doc(`${fileId}_${i}`));
      }
      await batch.commit();
    }
    await db.collection('media_files').doc(fileId).delete().catch(() => {});
  }
}
