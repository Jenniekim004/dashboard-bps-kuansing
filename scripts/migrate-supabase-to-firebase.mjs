#!/usr/bin/env node
/**
 * Skrip migrasi 1-perintah: Memindahkan SEMUA data dari Supabase -> Firebase Cloud Firestore
 * (dashboard_settings, slides, media_assets, azan_schedules)
 *
 * Cara pakai:
 *   1. Aktifkan Firestore Database di Firebase Console -> Build -> Firestore Database -> Create database
 *   2. Download Service Account JSON dari Firebase Console -> Project settings -> Service accounts -> Generate new private key
 *      Simpan file JSON tersebut di root folder ini (d:\DASHBOARD BPS\v9\firebase-service-account.json)
 *      ATAU isi FIREBASE_CLIENT_EMAIL & FIREBASE_PRIVATE_KEY di .env.local
 *   3. Jalankan: npm run firebase:migrate
 */

import fs from 'node:fs';
import path from 'node:path';
import { createClient } from '@supabase/supabase-js';
import { cert, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';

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

function loadFirebaseServiceAccount() {
  const rawJson = (process.env.FIREBASE_SERVICE_ACCOUNT_JSON || '').trim();
  if (rawJson && !rawJson.includes('ISI_')) {
    const decoded = rawJson.startsWith('{')
      ? rawJson
      : Buffer.from(rawJson, 'base64').toString('utf8');
    const p = JSON.parse(decoded);
    return {
      projectId: p.project_id || p.projectId,
      clientEmail: p.client_email || p.clientEmail,
      privateKey: (p.private_key || p.privateKey || '').replace(/\\n/g, '\n'),
    };
  }

  const email = (process.env.FIREBASE_CLIENT_EMAIL || '').trim();
  const key = (process.env.FIREBASE_PRIVATE_KEY || '').trim().replace(/\\n/g, '\n');
  const projectId = (
    process.env.FIREBASE_PROJECT_ID ||
    process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID ||
    'sijalur-91971'
  ).trim();
  if (email && key && key.includes('BEGIN PRIVATE KEY')) {
    return { projectId, clientEmail: email, privateKey: key };
  }

  const files = fs
    .readdirSync(process.cwd())
    .filter((f) => f.endsWith('.json') && (f.includes('firebase-adminsdk') || f === 'firebase-service-account.json'));
  for (const f of files) {
    const p = JSON.parse(fs.readFileSync(path.join(process.cwd(), f), 'utf8'));
    if (p.project_id && p.client_email && p.private_key) {
      console.log(`🔑 Menggunakan Service Account file: ${f}`);
      return {
        projectId: p.project_id,
        clientEmail: p.client_email,
        privateKey: p.private_key.replace(/\\n/g, '\n'),
      };
    }
  }

  return null;
}

loadEnvLocal();

const sa = loadFirebaseServiceAccount();
if (!sa) {
  console.error('❌ Firebase Service Account belum ditemukan!');
  console.error('   Unduh dari Firebase Console -> Project settings -> Service accounts -> Generate new private key');
  console.error('   lalu taruh file .json di folder proyek ini, atau isi FIREBASE_CLIENT_EMAIL & FIREBASE_PRIVATE_KEY di .env.local.');
  process.exit(1);
}

const sbUrl = (process.env.NEXT_PUBLIC_SUPABASE_URL || '').trim();
const sbKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '').trim();
if (!sbUrl || !sbKey) {
  console.error('❌ Konfigurasi Supabase sumber tidak ditemukan di .env.local');
  process.exit(1);
}

const supabase = createClient(sbUrl, sbKey, { auth: { persistSession: false } });
const fbApp = initializeApp({ credential: cert(sa) });
const db = getFirestore(fbApp);

const strip = (o) => JSON.parse(JSON.stringify(o));

async function main() {
  console.log(`🔄 Membaca semua data dari Supabase (${sbUrl})...`);
  const [settingsRes, slidesRes, mediaRes, azanRes] = await Promise.all([
    supabase.from('dashboard_settings').select('*').eq('id', 'main').maybeSingle(),
    supabase.from('slides').select('*').order('sort_order', { ascending: true }),
    supabase.from('media_assets').select('*').order('sort_order', { ascending: true }),
    supabase.from('azan_schedules').select('*').order('schedule_date', { ascending: true }),
  ]);

  const now = new Date().toISOString();

  // 1. dashboard_settings
  if (settingsRes.data) {
    await db.collection('dashboard_settings').doc('main').set(
      strip({
        identity: settingsRes.data.identity || {},
        theme: settingsRes.data.theme || {},
        playback: settingsRes.data.playback || {},
        integrations: settingsRes.data.integrations || {},
        updatedAt: now,
      })
    );
    console.log('✅ dashboard_settings/main -> berhasil dipindahkan ke Firestore');
  }

  // 2. slides
  const slides = slidesRes.data || [];
  if (slides.length > 0) {
    const batch = db.batch();
    slides.forEach((r, idx) => {
      batch.set(
        db.collection('slides').doc(String(r.id)),
        strip({
          id: String(r.id),
          slug: String(r.slug),
          type: r.type,
          title: String(r.title || ''),
          subtitle: String(r.subtitle || ''),
          enabled: r.enabled !== false,
          sortOrder: Number(r.sort_order ?? idx),
          durationSec: Number(r.duration_sec || 12),
          content: r.content || {},
          styleOverride: r.style_override || {},
          updatedAt: now,
        })
      );
    });
    await batch.commit();
    console.log(`✅ slides (${slides.length} slide) -> berhasil dipindahkan ke Firestore`);
  }

  // 3. media_assets
  const media = mediaRes.data || [];
  if (media.length > 0) {
    const batch = db.batch();
    media.forEach((r, idx) => {
      const id = String(r.id);
      batch.set(
        db.collection('media_assets').doc(id),
        strip({
          id,
          category: r.category,
          label: String(r.label || ''),
          title: String(r.title || ''),
          description: String(r.description || ''),
          fileName: String(r.file_name || ''),
          fileUrl: String(r.file_url || ''),
          storagePath: String(r.storage_path || ''),
          mimeType: String(r.mime_type || ''),
          fileSize: Number(r.file_size || 0),
          metadata: r.metadata || {},
          sortOrder: Number(r.sort_order ?? idx),
          isActive: r.is_active !== false,
          createdAt: r.created_at || now,
          updatedAt: now,
        })
      );
    });
    await batch.commit();
    console.log(`✅ media_assets (${media.length} file media) -> berhasil dipindahkan ke Firestore`);
  }

  // 4. azan_schedules
  const azan = azanRes.data || [];
  if (azan.length > 0) {
    const batch = db.batch();
    azan.forEach((r) => {
      const dt = String(r.schedule_date).slice(0, 10);
      batch.set(
        db.collection('azan_schedules').doc(dt),
        strip({
          scheduleDate: dt,
          zuhur: String(r.zuhur_officer || ''),
          ashar: String(r.ashar_officer || ''),
          notes: String(r.notes || ''),
          updatedAt: now,
        })
      );
    });
    await batch.commit();
    console.log(`✅ azan_schedules (${azan.length} tanggal) -> berhasil dipindahkan ke Firestore`);
  }

  console.log(`\n🔥 SELESAI! Seluruh database berhasil dipindahkan ke Firebase Firestore (${sa.projectId}).`);
}

main().catch((err) => {
  console.error('❌ Migrasi gagal:', err.message || err);
  process.exit(1);
});
