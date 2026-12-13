#!/usr/bin/env node
/**
 * Skrip migrasi otomatis semua aset lokal (public/assets/...) ke Supabase Storage
 * dan mengisi data awal tabel dashboard_settings, slides, media_assets, azan_schedules.
 *
 * Cara pakai:
 *   1. Pastikan sudah menjalankan supabase/schema.sql di SQL Editor Supabase
 *   2. Isi NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY di .env.local
 *   3. Jalankan: npm run supabase:upload-assets
 */

import fs from 'node:fs';
import path from 'node:path';
import { createClient } from '@supabase/supabase-js';

function loadEnvLocal() {
  const envPath = path.join(process.cwd(), '.env.local');
  if (!fs.existsSync(envPath)) return;
  const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq < 0) continue;
    const key = trimmed.slice(0, eq).trim();
    const val = trimmed.slice(eq + 1).trim().replace(/^["']|["']$/g, '');
    if (!process.env[key]) process.env[key] = val;
  }
}

loadEnvLocal();

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const BUCKET = process.env.NEXT_PUBLIC_SUPABASE_BUCKET || 'dashboard-media';

if (!SUPABASE_URL || !SERVICE_KEY || SUPABASE_URL.includes('YOUR_PROJECT_REF')) {
  console.error('❌ Isi dulu NEXT_PUBLIC_SUPABASE_URL dan SUPABASE_SERVICE_ROLE_KEY di file .env.local!');
  process.exit(1);
}

const supabase = createClient(SUPABASE_URL, SERVICE_KEY, {
  auth: { persistSession: false },
});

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

function sanitizePath(relPath) {
  return relPath
    .replace(/\\/g, '/')
    .split('/')
    .map((seg) =>
      seg
        .replace(/[^a-zA-Z0-9._-]/g, '_')
        .replace(/_+/g, '_')
    )
    .join('/');
}

function walkFiles(dir, baseDir) {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walkFiles(full, baseDir));
    else out.push({ full, rel: path.relative(baseDir, full).replace(/\\/g, '/') });
  }
  return out;
}

async function main() {
  const assetsRoot = path.join(process.cwd(), 'public', 'assets');
  const files = walkFiles(assetsRoot, assetsRoot);
  console.log(`📦 Ditemukan ${files.length} file lokal di public/assets/. Memulai upload ke bucket "${BUCKET}"...`);

  const uploadedUrls = {};

  for (const file of files) {
    const ext = path.extname(file.full).toLowerCase();
    const contentType = MIME_MAP[ext] || 'application/octet-stream';
    const storagePath = sanitizePath(file.rel);
    const buffer = fs.readFileSync(file.full);
    const sizeMb = (buffer.length / (1024 * 1024)).toFixed(2);

    process.stdout.write(`⬆️  Upload ${file.rel} (${sizeMb} MB) ... `);
    const { error } = await supabase.storage.from(BUCKET).upload(storagePath, buffer, {
      contentType,
      upsert: true,
    });

    if (error) {
      console.log(`❌ GAGAL: ${error.message}`);
    } else {
      const { data } = supabase.storage.from(BUCKET).getPublicUrl(storagePath);
      uploadedUrls['/assets/' + file.rel] = {
        url: data.publicUrl,
        storagePath,
        mimeType: contentType,
        size: buffer.length,
        fileName: path.basename(file.full),
      };
      console.log(`✅ OK`);
    }
  }

  console.log(`\n✨ Selesai mengupload ${Object.keys(uploadedUrls).length} file ke Supabase Storage.`);
  console.log('💡 Sekarang jalankan server Next.js (npm run dev), buka /admin -> Tab Supabase & Backup -> klik "Sinkronkan Aset & Seed ke Database" atau gunakan file langsung dari Media Library!');
}

main().catch((err) => {
  console.error('❌ Error migrasi:', err);
  process.exit(1);
});
