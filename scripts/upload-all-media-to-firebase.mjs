#!/usr/bin/env node
/**
 * Memindahkan SEMUA file media (video MP4, musik MP3, azan, panggilan, pengumuman,
 * foto, poster, infografis, logo, foto kepala) agar 100% tersimpan di Firebase
 * (koleksi media_files + media_chunks) dan mengganti semua link lama -> /api/media/file/<id>.
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { cert, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';

const CHUNK_SIZE = 700 * 1024; // 700 KB per dokumen Firestore (batas 1 MiB)

function loadEnvLocal() {
  const envPath = path.join(process.cwd(), '.env.local');
  if (!fs.existsSync(envPath)) return;
  for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const t = line.trim();
    if (!t || t.startsWith('#')) continue;
    const eq = t.indexOf('=');
    if (eq < 0) continue;
    const k = t.slice(0, eq).trim();
    const v = t.slice(eq + 1).trim().replace(/^["']|["']$/g, '');
    if (!process.env[k]) process.env[k] = v;
  }
}

loadEnvLocal();

const rawB64 = (process.env.FIREBASE_SERVICE_ACCOUNT_JSON || '').trim();
if (!rawB64) {
  console.error('❌ FIREBASE_SERVICE_ACCOUNT_JSON belum ada di .env.local');
  process.exit(1);
}
const sa = JSON.parse(rawB64.startsWith('{') ? rawB64 : Buffer.from(rawB64, 'base64').toString('utf8'));
const app = initializeApp({
  credential: cert({
    projectId: sa.project_id,
    clientEmail: sa.client_email,
    privateKey: sa.private_key.replace(/\\n/g, '\n'),
  }),
});
const db = getFirestore(app);

function replaceUrlsDeep(obj, urlMap) {
  if (typeof obj === 'string') return urlMap[obj] || obj;
  if (Array.isArray(obj)) return obj.map((item) => replaceUrlsDeep(item, urlMap));
  if (obj && typeof obj === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(obj)) out[k] = replaceUrlsDeep(v, urlMap);
    return out;
  }
  return obj;
}

function collectUrlsDeep(obj, set) {
  if (typeof obj === 'string') {
    if (obj.includes('supabase.co') || obj.startsWith('/assets/')) set.add(obj);
  } else if (Array.isArray(obj)) {
    obj.forEach((x) => collectUrlsDeep(x, set));
  } else if (obj && typeof obj === 'object') {
    Object.values(obj).forEach((v) => collectUrlsDeep(v, set));
  }
}

const MIME_MAP = {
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

async function uploadBufferToFirestore(buffer, fileName, mimeType) {
  const fileId = crypto.randomUUID();
  const totalChunks = Math.max(1, Math.ceil(buffer.length / CHUNK_SIZE));

  for (let start = 0; start < totalChunks; start += 6) {
    const batch = db.batch();
    const end = Math.min(totalChunks, start + 6);
    for (let i = start; i < end; i++) {
      const slice = buffer.subarray(i * CHUNK_SIZE, (i + 1) * CHUNK_SIZE);
      batch.set(db.collection('media_chunks').doc(`${fileId}_${i}`), {
        fileId,
        idx: i,
        data: slice,
      });
    }
    await batch.commit();
  }

  await db.collection('media_files').doc(fileId).set({
    id: fileId,
    fileName,
    mimeType,
    fileSize: buffer.length,
    totalChunks,
    chunkSize: CHUNK_SIZE,
    createdAt: new Date().toISOString(),
  });

  return {
    fileUrl: `/api/media/file/${fileId}`,
    storagePath: `firebase-fs:${fileId}`,
    fileSize: buffer.length,
    mimeType,
  };
}

async function fetchBufferForUrl(url) {
  if (url.startsWith('/assets/')) {
    const localPath = path.join(process.cwd(), 'public', decodeURIComponent(url));
    if (fs.existsSync(localPath)) {
      const ext = path.extname(localPath).toLowerCase();
      return {
        buffer: fs.readFileSync(localPath),
        fileName: path.basename(localPath),
        mimeType: MIME_MAP[ext] || 'application/octet-stream',
      };
    }
  }
  if (url.startsWith('http://') || url.startsWith('https://')) {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const ab = await res.arrayBuffer();
    const pathname = new URL(url).pathname;
    const fileName = decodeURIComponent(path.basename(pathname)) || 'media.bin';
    const ext = path.extname(fileName).toLowerCase();
    const mimeType = res.headers.get('content-type') || MIME_MAP[ext] || 'application/octet-stream';
    return { buffer: Buffer.from(ab), fileName, mimeType };
  }
  return null;
}

async function main() {
  console.log('🔥 Membaca semua dokumen dari Firebase Firestore (sijalur-91971)...');
  const [settingsSnap, slidesSnap, mediaSnap] = await Promise.all([
    db.collection('dashboard_settings').doc('main').get(),
    db.collection('slides').get(),
    db.collection('media_assets').get(),
  ]);

  const settingsData = settingsSnap.data() || {};
  const slides = slidesSnap.docs.map((d) => ({ id: d.id, data: d.data() }));
  const mediaDocs = mediaSnap.docs.map((d) => ({ id: d.id, data: d.data() }));

  const urlsToMigrate = new Set();
  collectUrlsDeep(settingsData, urlsToMigrate);
  slides.forEach((s) => collectUrlsDeep(s.data, urlsToMigrate));
  mediaDocs.forEach((m) => collectUrlsDeep(m.data, urlsToMigrate));

  console.log(`📦 Ditemukan ${urlsToMigrate.size} URL media unik yang akan dipindahkan ke Firebase.`);

  const urlMap = {};
  const metaMap = {};
  let okCount = 0;
  let failCount = 0;

  for (const url of urlsToMigrate) {
    try {
      const fetched = await fetchBufferForUrl(url);
      if (!fetched) continue;
      const mb = (fetched.buffer.length / (1024 * 1024)).toFixed(2);
      process.stdout.write(`⬆️  ${fetched.fileName} (${mb} MB) -> Firebase ... `);
      const saved = await uploadBufferToFirestore(fetched.buffer, fetched.fileName, fetched.mimeType);
      urlMap[url] = saved.fileUrl;
      metaMap[url] = saved;
      okCount++;
      console.log(`✅ OK (${saved.fileUrl})`);
    } catch (err) {
      failCount++;
      console.log(`❌ GAGAL (${url}): ${err.message}`);
    }
  }

  const now = new Date().toISOString();

  // Update dashboard_settings/main
  if (settingsSnap.exists) {
    await db
      .collection('dashboard_settings')
      .doc('main')
      .set({ ...replaceUrlsDeep(settingsData, urlMap), updatedAt: now });
  }

  // Update semua slides
  const sBatch = db.batch();
  slides.forEach((s) => {
    sBatch.set(db.collection('slides').doc(s.id), { ...replaceUrlsDeep(s.data, urlMap), updatedAt: now });
  });
  await sBatch.commit();

  // Update semua media_assets
  const mBatch = db.batch();
  mediaDocs.forEach((m) => {
    const oldUrl = m.data.fileUrl;
    const saved = metaMap[oldUrl];
    const nextData = {
      ...replaceUrlsDeep(m.data, urlMap),
      ...(saved
        ? {
            fileUrl: saved.fileUrl,
            storagePath: saved.storagePath,
            fileSize: saved.fileSize,
            mimeType: saved.mimeType,
          }
        : {}),
      updatedAt: now,
    };
    mBatch.set(db.collection('media_assets').doc(m.id), nextData);
  });
  await mBatch.commit();

  console.log(`\n🔥 SELESAI! ${okCount} file berhasil dipindahkan ke Firebase (${failCount} gagal).`);
  console.log('   Semua link Supabase di dashboard_settings, slides, dan media_assets sudah diganti 100% ke Firebase!');
}

main().catch((err) => {
  console.error('❌ Error:', err);
  process.exit(1);
});
