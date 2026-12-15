'use client';

import { useState } from 'react';
import {
  CheckCircle2,
  CloudUpload,
  Copy,
  Database,
  Download,
  FolderOpen,
  Globe,
  RefreshCw,
  Save,
  Trash2,
  Upload,
} from 'lucide-react';
import type { DashboardBundle, MediaAssetRecord } from '@/types/dashboard';
import { FileUploader } from './FileUploader';

interface SettingsAndSupabaseProps {
  bundle: DashboardBundle;
  onBundleChange: (next: DashboardBundle) => void;
  onNotify: (msg: string, type?: 'ok' | 'err') => void;
}

export function SettingsAndSupabase({
  bundle,
  onBundleChange,
  onNotify,
}: SettingsAndSupabaseProps) {
  const [saving, setSaving] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [migratingFb, setMigratingFb] = useState(false);
  const [mediaFilter, setMediaFilter] = useState<string>('all');

  const patchIdentity = (patch: Partial<DashboardBundle['identity']>) => {
    onBundleChange({ ...bundle, identity: { ...bundle.identity, ...patch } });
  };

  const patchIntegrations = (patch: Partial<DashboardBundle['integrations']>) => {
    onBundleChange({ ...bundle, integrations: { ...bundle.integrations, ...patch } });
  };

  const patchPlayback = (patch: Partial<DashboardBundle['playback']>) => {
    onBundleChange({ ...bundle, playback: { ...bundle.playback, ...patch } });
  };

  const saveAll = async () => {
    setSaving(true);
    try {
      const res = await fetch('/api/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          identity: bundle.identity,
          integrations: bundle.integrations,
          playback: bundle.playback,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Gagal menyimpan');
      onBundleChange(json.bundle);
      onNotify('Identitas, integrasi Spreadsheet, & pengaturan jadwal berhasil disimpan!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Gagal menyimpan', 'err');
    } finally {
      setSaving(false);
    }
  };

  const handleMigrateToFirebase = async (copyFilesToFirebaseStorage: boolean) => {
    setMigratingFb(true);
    try {
      const res = await fetch('/api/admin/migrate-to-firebase', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ source: 'supabase', copyFilesToFirebaseStorage }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Gagal migrasi ke Firebase');
      if (json.bundle) onBundleChange(json.bundle);
      onNotify(
        `🔥 Migrasi ke Firebase Firestore sukses! (${json.slidesCount} slide, ${json.mediaCount} media, ${json.azanCount} jadwal azan${json.storageCopied ? `, ${json.storageCopied} file disalin ke Firebase Storage` : ''})`
      );
      if (json.storageSkippedNote) {
        alert(json.storageSkippedNote);
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Gagal migrasi ke Firebase', 'err');
    } finally {
      setMigratingFb(false);
    }
  };

  const handleSeedSupabase = async (uploadLocalAssets: boolean) => {
    if (
      uploadLocalAssets &&
      !confirm(
        'Ini akan mengunggah seluruh file media lokal di public/assets/ (gambar, video, musik, azan, panggilan) ke Supabase Storage dan memperbarui URL di database. Lanjutkan?'
      )
    ) {
      return;
    }
    setSeeding(true);
    try {
      const res = await fetch('/api/admin/seed-supabase', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ uploadLocalAssets }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Gagal sinkronisasi ke Supabase');
      if (json.bundle) onBundleChange(json.bundle);
      onNotify(
        uploadLocalAssets
          ? `Sinkronisasi berhasil! ${json.uploadedCount} file lokal diunggah ke Supabase Storage.`
          : 'Semua tabel konfigurasi berhasil disinkronkan ke Supabase!'
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Gagal sinkronisasi Supabase', 'err');
    } finally {
      setSeeding(false);
    }
  };

  const handleExportJson = () => {
    const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `backup-dashboard-bps-kuansing-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    onNotify('Backup JSON berhasil diunduh.');
  };

  const handleImportJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const res = await fetch('/api/admin/import-bundle', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(parsed),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Gagal mengimpor backup');
      onBundleChange(json.bundle);
      onNotify('Backup konfigurasi berhasil dipulihkan!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'File backup tidak valid', 'err');
    } finally {
      e.target.value = '';
    }
  };

  const handleDeleteMedia = async (item: MediaAssetRecord) => {
    if (!confirm(`Hapus media "${item.title}"?`)) return;
    try {
      const res = await fetch(`/api/media/${encodeURIComponent(item.id)}`, { method: 'DELETE' });
      if (!res.ok) throw new Error('Gagal menghapus media');
      onBundleChange({
        ...bundle,
        mediaAssets: bundle.mediaAssets.filter((m) => m.id !== item.id),
      });
      onNotify(`Media "${item.title}" dihapus.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Gagal menghapus', 'err');
    }
  };

  const filteredMedia =
    mediaFilter === 'all'
      ? bundle.mediaAssets
      : bundle.mediaAssets.filter((m) => m.category === mediaFilter);

  return (
    <div className="space-y-6">
      {/* STATUS FIREBASE FIRESTORE (PRIMARY) & MIGRASI 1-KLIK */}
      <div className="rounded-2xl border-2 border-orange-300 bg-gradient-to-br from-orange-50/80 via-white to-amber-50/70 p-5 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Database
              className={`h-6 w-6 ${
                bundle.storageMode === 'firebase' ? 'text-emerald-600' : 'text-orange-600'
              }`}
            />
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-black text-slate-900">
                  🔥 Database Utama: Firebase Firestore ({bundle.firebaseProjectId || 'sijalur-91971'})
                </h2>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                    bundle.storageMode === 'firebase'
                      ? 'bg-emerald-100 text-emerald-800'
                      : 'bg-amber-100 text-amber-800'
                  }`}
                >
                  {bundle.storageMode === 'firebase'
                    ? '✅ Aktif (Firebase Firestore)'
                    : '⏳ Menunggu Aktivasi Firestore'}
                </span>
              </div>
              <p className="text-xs text-slate-600">
                Memindahkan seluruh isi database (Pengaturan, 7+ Slide, 27 Media & Jadwal Azan) ke Cloud Firestore proyek Firebase Anda.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={migratingFb}
              onClick={() => handleMigrateToFirebase(false)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-orange-600 px-4 py-2 text-xs font-extrabold text-white shadow-sm hover:bg-orange-700 disabled:opacity-50 cursor-pointer"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${migratingFb ? 'animate-spin' : ''}`} />
              {migratingFb ? 'Memindahkan...' : '🔥 Migrasi Database Supabase → Firebase'}
            </button>
            <button
              type="button"
              disabled={migratingFb}
              onClick={() => handleMigrateToFirebase(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-orange-600 bg-white px-3.5 py-2 text-xs font-bold text-orange-700 hover:bg-orange-50 disabled:opacity-50 cursor-pointer"
            >
              <CloudUpload className="h-3.5 w-3.5" />
              Migrasi + Salin File ke Firebase Storage
            </button>
          </div>
        </div>

        <div className="rounded-xl bg-slate-900 p-4 text-xs text-slate-200 font-mono space-y-1 overflow-x-auto">
          <div className="text-orange-400 font-bold mb-1">
            # Env Variables Firebase untuk .env.local & Vercel:
          </div>
          <div>NEXT_PUBLIC_FIREBASE_API_KEY=AIzaSyD_tkE9sgaQQ-1OUMH9RhwRxra6ohcJnUU</div>
          <div>NEXT_PUBLIC_FIREBASE_PROJECT_ID=sijalur-91971</div>
          <div>FIREBASE_CLIENT_EMAIL=&lt;client_email dari Service Account JSON&gt;</div>
          <div>FIREBASE_PRIVATE_KEY=&lt;private_key dari Service Account JSON&gt;</div>
          <div className="pt-1.5 text-emerald-300">
            → Aktifkan Firestore di Firebase Console → Build → Firestore Database → Create database (Gratis paket Spark!).
          </div>
        </div>
      </div>

      {/* STATUS SUPABASE (HYBRID STORAGE & BACKUP) */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Database
              className={`h-6 w-6 ${
                bundle.storageMode === 'supabase' ? 'text-emerald-600' : 'text-amber-500'
              }`}
            />
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-bold text-slate-900">
                  Koneksi Database & Storage Supabase
                </h2>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                    bundle.storageMode === 'supabase'
                      ? 'bg-emerald-100 text-emerald-800'
                      : 'bg-amber-100 text-amber-800'
                  }`}
                >
                  {bundle.storageMode === 'supabase'
                    ? '✅ Terhubung Supabase'
                    : '⚠️ Mode Penyimpanan Lokal'}
                </span>
              </div>
              <p className="text-xs text-slate-500">
                Semua lagu/musik, gambar, infografis, poster, video, pengaturan warna/border & jadwal azan tersimpan otomatis di Supabase.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={seeding}
              onClick={() => handleSeedSupabase(false)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-600 bg-emerald-50 px-3.5 py-2 text-xs font-bold text-emerald-800 hover:bg-emerald-100 disabled:opacity-50 cursor-pointer"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${seeding ? 'animate-spin' : ''}`} />
              Sinkronkan Tabel ke Supabase
            </button>
            <button
              type="button"
              disabled={seeding}
              onClick={() => handleSeedSupabase(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
            >
              <CloudUpload className="h-3.5 w-3.5" />
              {seeding ? 'Mengunggah...' : 'Migrasi Semua Aset Lokal ke Supabase Storage'}
            </button>
          </div>
        </div>

        <div className="rounded-xl bg-slate-900 p-4 text-xs text-slate-200 font-mono space-y-1 overflow-x-auto">
          <div className="text-emerald-400 font-bold mb-1">
            # Variabel yang wajib diisi di .env.local (dan Vercel Environment Variables):
          </div>
          <div>NEXT_PUBLIC_SUPABASE_URL=https://&lt;project-ref&gt;.supabase.co</div>
          <div>NEXT_PUBLIC_SUPABASE_ANON_KEY=&lt;anon_or_publishable_key&gt;</div>
          <div>SUPABASE_SERVICE_ROLE_KEY=&lt;service_role_or_secret_key&gt;</div>
          <div>NEXT_PUBLIC_SUPABASE_BUCKET=dashboard-media</div>
          <div>ADMIN_PASSWORD=&lt;password_login_admin&gt;</div>
          <div className="pt-2 text-amber-300">
            → Jalankan file <b>supabase/schema.sql</b> di Supabase SQL Editor untuk membuat 4 tabel + bucket Storage otomatis!
          </div>
        </div>

        {/* BACKUP & RESTORE JSON */}
        <div className="flex flex-wrap items-center gap-3 pt-1">
          <button
            type="button"
            onClick={handleExportJson}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" /> Export Backup JSON
          </button>
          <label className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer">
            <Upload className="h-3.5 w-3.5" /> Import / Restore JSON
            <input type="file" accept="application/json" onChange={handleImportJson} className="hidden" />
          </label>
        </div>
      </div>

      {/* IDENTITAS INSTANSI & BRANDING */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Globe className="h-5 w-5 text-orange-600" />
            <h3 className="text-base font-bold text-slate-900">Identitas Instansi, Logo, Kepala BPS & Ticker</h3>
          </div>
          <button
            type="button"
            disabled={saving}
            onClick={saveAll}
            className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-700 cursor-pointer"
          >
            <Save className="h-4 w-4" />
            {saving ? 'Menyimpan...' : 'Simpan Identitas & Integrasi'}
          </button>
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Nama Instansi</label>
            <input
              type="text"
              value={bundle.identity.agencyName}
              onChange={(e) => patchIdentity({ agencyName: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Judul Dashboard</label>
            <input
              type="text"
              value={bundle.identity.dashboardTitle}
              onChange={(e) => patchIdentity({ dashboardTitle: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Tahun Kalender</label>
            <input
              type="number"
              value={bundle.identity.year}
              onChange={(e) => patchIdentity({ year: Number(e.target.value) || 2026 })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-2.5">
            <div className="flex items-center gap-3">
              <img
                src={bundle.identity.logoUrl || '/assets/images/logo-bps.png'}
                alt="Logo"
                className="h-12 w-12 rounded-lg border bg-white object-contain p-1"
              />
              <div>
                <div className="text-xs font-bold text-slate-800">Logo Instansi (Header Kiri)</div>
                <div className="text-[11px] text-slate-500">PNG/SVG transparan disarankan</div>
              </div>
            </div>
            <FileUploader
              category="logo"
              accept="image/*"
              value={bundle.identity.logoUrl}
              label="Logo BPS"
              buttonText="Upload Logo Baru"
              onUrlChange={(url) => patchIdentity({ logoUrl: url })}
              onUploaded={(res) => patchIdentity({ logoUrl: res.fileUrl })}
            />
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-2.5">
            <div className="flex items-center gap-3">
              <img
                src={bundle.identity.kepalaPhotoUrl || '/assets/images/kepala.png'}
                alt="Kepala"
                className="h-12 w-12 rounded-full border-2 border-orange-400 bg-white object-cover"
              />
              <div>
                <div className="text-xs font-bold text-slate-800">Foto Kepala BPS</div>
                <input
                  type="text"
                  value={bundle.identity.kepalaTitle}
                  onChange={(e) => patchIdentity({ kepalaTitle: e.target.value })}
                  className="mt-1 rounded border border-slate-300 bg-white px-2 py-0.5 text-[11px]"
                />
              </div>
            </div>
            <FileUploader
              category="kepala"
              accept="image/*"
              value={bundle.identity.kepalaPhotoUrl}
              label="Foto Kepala BPS"
              buttonText="Upload Foto Kepala"
              onUrlChange={(url) => patchIdentity({ kepalaPhotoUrl: url })}
              onUploaded={(res) => patchIdentity({ kepalaPhotoUrl: res.fileUrl })}
            />
          </div>
        </div>

        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-700">
            Running Text / Moto Footer (Ticker)
          </label>
          <textarea
            rows={2}
            value={bundle.identity.tickerMoto}
            onChange={(e) => patchIdentity({ tickerMoto: e.target.value })}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
        </div>
      </div>

      {/* GOOGLE SPREADSHEET & JADWAL SHOLAT */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
        <h3 className="text-base font-bold text-slate-900">🔗 Integrasi Google Sheets, Scroll & Jadwal Sholat</h3>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              URL Apps Script Matriks Pegawai (Google Sheets)
            </label>
            <input
              type="text"
              value={bundle.integrations.apiUrl}
              onChange={(e) => patchIntegrations({ apiUrl: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-mono"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              URL Apps Script Petugas Azan (Google Sheets)
            </label>
            <input
              type="text"
              value={bundle.integrations.azanApiUrl}
              onChange={(e) => patchIntegrations({ azanApiUrl: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-mono"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Sync Interval (dtk)</label>
            <input
              type="number"
              min={15}
              value={bundle.integrations.syncIntervalSec}
              onChange={(e) => patchIntegrations({ syncIntervalSec: Number(e.target.value) || 60 })}
              className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Latitude</label>
            <input
              type="number"
              step="0.0001"
              value={bundle.integrations.lat}
              onChange={(e) => patchIntegrations({ lat: Number(e.target.value) })}
              className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Longitude</label>
            <input
              type="number"
              step="0.0001"
              value={bundle.integrations.lon}
              onChange={(e) => patchIntegrations({ lon: Number(e.target.value) })}
              className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Kecepatan Scroll</label>
            <input
              type="number"
              step="0.005"
              value={bundle.playback.scrollSpeed}
              onChange={(e) => patchPlayback({ scrollSpeed: Number(e.target.value) || 0.048 })}
              className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Kecepatan Ticker</label>
            <input
              type="number"
              min={1}
              max={15}
              value={bundle.playback.tickerRemPerSec}
              onChange={(e) => patchPlayback({ tickerRemPerSec: Number(e.target.value) || 5 })}
              className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
            />
          </div>
        </div>

        <div className="flex flex-wrap gap-5 text-xs font-semibold text-slate-700">
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={bundle.playback.focusCurrentMonth}
              onChange={(e) => patchPlayback({ focusCurrentMonth: e.target.checked })}
              className="h-4 w-4 accent-orange-600"
            />
            Fokus Bulan Berjalan
          </label>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={bundle.integrations.azanAlertEnabled}
              onChange={(e) => patchIntegrations({ azanAlertEnabled: e.target.checked })}
              className="h-4 w-4 accent-orange-600"
            />
            Alert & Kunci Slide Otomatis Saat Azan
          </label>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={bundle.integrations.panggilEnabled}
              onChange={(e) => patchIntegrations({ panggilEnabled: e.target.checked })}
              className="h-4 w-4 accent-orange-600"
            />
            Panggilan Petugas & Pegawai Otomatis
          </label>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={bundle.integrations.pengumumanEnabled}
              onChange={(e) => patchIntegrations({ pengumumanEnabled: e.target.checked })}
              className="h-4 w-4 accent-orange-600"
            />
            Pengumuman Suara Terjadwal
          </label>
        </div>
      </div>

      {/* MEDIA LIBRARY EXPLORER */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <FolderOpen className="h-5 w-5 text-orange-600" />
            <div>
              <h3 className="text-base font-bold text-slate-900">
                Pustaka Media Supabase ({bundle.mediaAssets.length} file)
              </h3>
              <p className="text-xs text-slate-500">Daftar seluruh file gambar, video, musik & audio yang tercatat</p>
            </div>
          </div>
          <select
            value={mediaFilter}
            onChange={(e) => setMediaFilter(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold"
          >
            <option value="all">Semua Kategori</option>
            <option value="infografis">Infografis</option>
            <option value="poster">Poster</option>
            <option value="video">Video</option>
            <option value="image">Gambar</option>
            <option value="music_biasa">Musik Biasa</option>
            <option value="music_jumat">Musik Jumat</option>
            <option value="azan_zuhur">Azan Zuhur</option>
            <option value="azan_ashar">Azan Ashar</option>
            <option value="panggilan">Panggilan</option>
            <option value="pengumuman">Pengumuman</option>
            <option value="custom">Custom</option>
          </select>
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
          {filteredMedia.map((m) => (
            <div key={m.id} className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 flex flex-col justify-between gap-2">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="rounded bg-orange-100 px-2 py-0.5 text-[10px] font-bold uppercase text-orange-800">
                    {m.category}
                  </span>
                  {m.storagePath ? (
                    <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-700">
                      <CheckCircle2 className="h-3 w-3" /> Supabase
                    </span>
                  ) : (
                    <span className="text-[10px] font-semibold text-slate-400">Lokal</span>
                  )}
                </div>
                <div className="mt-1.5 truncate text-xs font-bold text-slate-800">{m.title || m.fileName}</div>
                <div className="truncate text-[11px] text-slate-500">{m.fileUrl}</div>
              </div>
              <div className="flex items-center justify-end gap-1.5 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(m.fileUrl);
                    onNotify('URL file disalin ke clipboard!');
                  }}
                  className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                >
                  <Copy className="h-3 w-3" /> Salin URL
                </button>
                <button
                  type="button"
                  onClick={() => handleDeleteMedia(m)}
                  className="rounded-md p-1.5 text-red-500 hover:bg-red-100 cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
