import { NextResponse } from 'next/server';
import { getAdminFirestore } from '@/lib/firebase-admin';
import type { FirebaseFileManifest } from '@/lib/firebase-media';

export const dynamic = 'force-dynamic';

function toBuffer(raw: unknown): Buffer {
  if (Buffer.isBuffer(raw)) return raw;
  if (raw instanceof Uint8Array) return Buffer.from(raw);
  if (typeof raw === 'string') return Buffer.from(raw, 'base64');
  return Buffer.alloc(0);
}

export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const db = getAdminFirestore();
    if (!db) {
      return NextResponse.json({ error: 'Firebase Admin belum aktif' }, { status: 500 });
    }

    const manifestSnap = await db.collection('media_files').doc(id).get();
    if (!manifestSnap.exists) {
      return NextResponse.json({ error: 'File tidak ditemukan di Firebase' }, { status: 404 });
    }

    const manifest = manifestSnap.data() as FirebaseFileManifest;
    const totalSize = manifest.fileSize;
    const chunkSize = manifest.chunkSize;
    const mimeType = manifest.mimeType || 'application/octet-stream';
    const rangeHeader = req.headers.get('range');

    const baseHeaders: Record<string, string> = {
      'Content-Type': mimeType,
      'Accept-Ranges': 'bytes',
      'Cache-Control': 'public, max-age=31536000, s-maxage=31536000, immutable',
      'CDN-Cache-Control': 'public, max-age=31536000, immutable',
      'Vercel-CDN-Cache-Control': 'public, max-age=31536000, immutable',
      'Netlify-CDN-Cache-Control': 'public, max-age=31536000, immutable',
    };

    // HTTP Range Support (wajib untuk streaming & seek <video> / <audio>, sekaligus aman < 4.5MB Vercel!)
    if (rangeHeader && rangeHeader.startsWith('bytes=')) {
      const [startStr, endStr] = rangeHeader.replace('bytes=', '').split('-');
      const start = Math.max(0, parseInt(startStr, 10) || 0);
      // Maksimum ~2.1 MB (3 chunk) per range response agar ringan & selalu di bawah batas Vercel
      const maxSliceEnd = Math.min(totalSize - 1, start + chunkSize * 3 - 1);
      const requestedEnd = endStr ? Math.min(totalSize - 1, parseInt(endStr, 10)) : maxSliceEnd;
      const end = Math.min(requestedEnd, maxSliceEnd);

      if (start >= totalSize || end < start) {
        return new NextResponse(null, {
          status: 416,
          headers: { 'Content-Range': `bytes */${totalSize}` },
        });
      }

      const firstChunk = Math.floor(start / chunkSize);
      const lastChunk = Math.floor(end / chunkSize);
      const refs = [];
      for (let i = firstChunk; i <= lastChunk; i++) {
        refs.push(db.collection('media_chunks').doc(`${id}_${i}`));
      }

      const snaps = await db.getAll(...refs);
      const parts: Buffer[] = [];
      for (let i = firstChunk; i <= lastChunk; i++) {
        const snap = snaps[i - firstChunk];
        const buf = toBuffer(snap?.data()?.data);
        const chunkStartByte = i * chunkSize;
        const sliceStart = Math.max(0, start - chunkStartByte);
        const sliceEnd = Math.min(buf.length, end - chunkStartByte + 1);
        if (sliceEnd > sliceStart) {
          parts.push(buf.subarray(sliceStart, sliceEnd));
        }
      }

      const bodyBuf = Buffer.concat(parts);
      return new NextResponse(new Uint8Array(bodyBuf), {
        status: 206,
        headers: {
          ...baseHeaders,
          'Content-Range': `bytes ${start}-${start + bodyBuf.length - 1}/${totalSize}`,
          'Content-Length': String(bodyBuf.length),
        },
      });
    }

    // Non-Range Request (Gambar / Audio pendek / Download): streaming chunk-by-chunk via ReadableStream
    const stream = new ReadableStream<Uint8Array>({
      async start(controller) {
        try {
          // Baca 4 chunk sekaligus (paralel) dan baca batch berikutnya selagi batch sekarang dikirim.
          const BATCH = 4;
          const readBatch = async (from: number) => {
            const refs = [];
            for (let i = from; i < Math.min(manifest.totalChunks, from + BATCH); i++) {
              refs.push(db.collection('media_chunks').doc(`${id}_${i}`));
            }
            return refs.length ? db.getAll(...refs) : [];
          };
          let pending = readBatch(0);
          for (let from = 0; from < manifest.totalChunks; from += BATCH) {
            const snaps = await pending;
            pending = readBatch(from + BATCH);
            for (const snap of snaps) {
              const buf = toBuffer(snap.data()?.data);
              if (buf.length > 0) controller.enqueue(new Uint8Array(buf));
            }
          }
          controller.close();
        } catch (err) {
          controller.error(err);
        }
      },
    });

    return new NextResponse(stream, {
      status: 200,
      headers: {
        ...baseHeaders,
        'Content-Length': String(totalSize),
      },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Gagal membaca file dari Firebase' },
      { status: 500 }
    );
  }
}
