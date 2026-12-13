'use client';

import { useState } from 'react';
import {
  Bell,
  Clock,
  Music,
  Play,
  Save,
  Trash2,
  Volume2,
  Mic,
  CheckCircle2,
  XCircle,
} from 'lucide-react';
import type { DashboardBundle, MediaAssetRecord, MediaCategory } from '@/types/dashboard';
import { FileUploader } from './FileUploader';

interface AudioManagerProps {
  bundle: DashboardBundle;
  onBundleChange: (next: DashboardBundle) => void;
  onNotify: (msg: string, type?: 'ok' | 'err') => void;
}

const HARI_LABELS = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];

export function AudioManager({ bundle, onBundleChange, onNotify }: AudioManagerProps) {
  const [saving, setSaving] = useState(false);
  const [selectedDay, setSelectedDay] = useState<number>(1);
  const [newOfficerName, setNewOfficerName] = useState('');
  const [newAnnTitle, setNewAnnTitle] = useState('Pengumuman Baru');
  const [newAnnJam, setNewAnnJam] = useState('12:00');
  const [newAnnUlang, setNewAnnUlang] = useState(2);
  const [newAnnHari, setNewAnnHari] = useState<number[]>([1, 2, 3, 4, 5]);

  const byCat = (cat: MediaCategory) =>
    bundle.mediaAssets.filter((m) => m.category === cat);

  const appendAsset = (asset?: MediaAssetRecord) => {
    if (!asset) return;
    onBundleChange({
      ...bundle,
      mediaAssets: [...bundle.mediaAssets, asset],
    });
    onNotify(`Audio "${asset.title}" berhasil diunggah & disimpan!`);
  };

  const toggleAssetActive = async (asset: MediaAssetRecord) => {
    try {
      const res = await fetch(`/api/media/${encodeURIComponent(asset.id)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isActive: !asset.isActive }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Gagal memperbarui');
      const updated = json.asset as MediaAssetRecord;
      onBundleChange({
        ...bundle,
        mediaAssets: bundle.mediaAssets.map((m) => (m.id === asset.id ? updated : m)),
      });
      onNotify(`Status "${asset.title}" diperbarui.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Gagal memperbarui status', 'err');
    }
  };

  const updateAnnouncementMeta = async (
    asset: MediaAssetRecord,
    metaPatch: Record<string, unknown>
  ) => {
    try {
      const nextMeta = { ...(asset.metadata || {}), ...metaPatch };
      const res = await fetch(`/api/media/${encodeURIComponent(asset.id)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ metadata: nextMeta }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Gagal memperbarui jadwal');
      const updated = json.asset as MediaAssetRecord;
      onBundleChange({
        ...bundle,
        mediaAssets: bundle.mediaAssets.map((m) => (m.id === asset.id ? updated : m)),
      });
      onNotify(`Jadwal "${asset.title}" disimpan.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Gagal menyimpan jadwal', 'err');
    }
  };

  const deleteAsset = async (asset: MediaAssetRecord) => {
    if (!confirm(`Hapus file audio "${asset.title}" dari database & storage?`)) return;
    try {
      const res = await fetch(`/api/media/${encodeURIComponent(asset.id)}`, {
        method: 'DELETE',
      });
      if (!res.ok) throw new Error('Gagal menghapus audio');
      onBundleChange({
        ...bundle,
        mediaAssets: bundle.mediaAssets.filter((m) => m.id !== asset.id),
      });
      onNotify(`Audio "${asset.title}" dihapus.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Gagal menghapus', 'err');
    }
  };

  const savePlayback = async () => {
    setSaving(true);
    try {
      const res = await fetch('/api/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ playback: bundle.playback }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Gagal menyimpan pengaturan audio');
      onBundleChange(json.bundle);
      onNotify('Pengaturan volume & pemutar audio berhasil disimpan!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Gagal menyimpan', 'err');
    } finally {
      setSaving(false);
    }
  };

  const patchPlayback = (patch: Partial<DashboardBundle['playback']>) => {
    onBundleChange({
      ...bundle,
      playback: { ...bundle.playback, ...patch },
    });
  };

  const renderTrackList = (items: MediaAssetRecord[], emptyText: string) => (
    <div className="space-y-2">
      {items.length === 0 && (
        <div className="rounded-lg border border-dashed border-slate-200 p-4 text-center text-xs text-slate-400">
          {emptyText}
        </div>
      )}
      {items.map((item) => (
        <div
          key={item.id}
          className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border p-3 ${
            item.isActive ? 'border-slate-200 bg-white' : 'border-slate-200 bg-slate-50 opacity-65'
          }`}
        >
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <span className="truncate text-sm font-semibold text-slate-800">{item.title}</span>
              {item.label && (
                <span className="rounded bg-orange-100 px-2 py-0.5 text-[10px] font-bold text-orange-700">
                  {item.label}
                </span>
              )}
              {item.storagePath && (
                <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700">
                  Supabase
                </span>
              )}
            </div>
            <div className="mt-1">
              <audio controls preload="none" src={item.fileUrl} className="h-8 w-full max-w-md" />
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => toggleAssetActive(item)}
              className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold cursor-pointer ${
                item.isActive
                  ? 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                  : 'bg-slate-200 text-slate-600 hover:bg-slate-300'
              }`}
            >
              {item.isActive ? (
                <>
                  <CheckCircle2 className="h-3.5 w-3.5" /> Aktif
                </>
              ) : (
                <>
                  <XCircle className="h-3.5 w-3.5" /> Nonaktif
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => deleteAsset(item)}
              className="rounded-lg p-2 text-red-500 hover:bg-red-50 cursor-pointer"
              title="Hapus audio"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          </div>
        </div>
      ))}
    </div>
  );

  return (
    <div className="space-y-6">
      {/* VOLUME & KONTROL PLAYBACK */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Volume2 className="h-5 w-5 text-orange-600" />
            <div>
              <h2 className="text-base font-bold text-slate-900">Kontrol Volume Default & Pemutaran</h2>
              <p className="text-xs text-slate-500">Atur volume awal TV untuk musik, suara azan, dan panggilan</p>
            </div>
          </div>
          <button
            type="button"
            disabled={saving}
            onClick={savePlayback}
            className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-700 cursor-pointer"
          >
            <Save className="h-4 w-4" />
            {saving ? 'Menyimpan...' : 'Simpan Pengaturan Audio'}
          </button>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <div className="rounded-xl bg-orange-50/70 p-3.5 border border-orange-100">
            <div className="flex justify-between text-xs font-bold text-slate-700 mb-1.5">
              <span>🎵 Volume Musik Latar</span>
              <span className="text-orange-700">{Math.round(bundle.playback.musicVolume * 100)}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={bundle.playback.musicVolume}
              onChange={(e) => patchPlayback({ musicVolume: Number(e.target.value) })}
              className="w-full accent-orange-600"
            />
          </div>

          <div className="rounded-xl bg-emerald-50/70 p-3.5 border border-emerald-100">
            <div className="flex justify-between text-xs font-bold text-slate-700 mb-1.5">
              <span>🕌 Volume Suara Azan</span>
              <span className="text-emerald-700">{Math.round(bundle.playback.azanVolume * 100)}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={bundle.playback.azanVolume}
              onChange={(e) => patchPlayback({ azanVolume: Number(e.target.value) })}
              className="w-full accent-emerald-600"
            />
          </div>

          <div className="rounded-xl bg-blue-50/70 p-3.5 border border-blue-100">
            <div className="flex justify-between text-xs font-bold text-slate-700 mb-1.5">
              <span>📢 Volume Panggilan & Pengumuman</span>
              <span className="text-blue-700">{Math.round(bundle.playback.callVolume * 100)}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={bundle.playback.callVolume}
              onChange={(e) => patchPlayback({ callVolume: Number(e.target.value) })}
              className="w-full accent-blue-600"
            />
          </div>
        </div>

        <div className="flex flex-wrap gap-5 pt-1 text-xs font-medium text-slate-700">
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={bundle.playback.videoWithSound}
              onChange={(e) => patchPlayback({ videoWithSound: e.target.checked })}
              className="h-4 w-4 accent-orange-600"
            />
            Video diputar dengan suara
          </label>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={bundle.playback.videoPauseMusic}
              onChange={(e) => patchPlayback({ videoPauseMusic: e.target.checked })}
              className="h-4 w-4 accent-orange-600"
            />
            Jeda musik latar saat video tampil
          </label>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={bundle.playback.musicJumatFallback}
              onChange={(e) => patchPlayback({ musicJumatFallback: e.target.checked })}
              className="h-4 w-4 accent-orange-600"
            />
            Gunakan musik biasa jika lagu Jumat kosong
          </label>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={bundle.playback.volumeUiVisible}
              onChange={(e) => patchPlayback({ volumeUiVisible: e.target.checked })}
              className="h-4 w-4 accent-orange-600"
            />
            Tampilkan panel volume permanen di footer TV
          </label>
        </div>
      </div>

      {/* MUSIK LATAR BIASA & JUMAT */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
          <div className="flex items-center gap-2">
            <Music className="h-5 w-5 text-orange-600" />
            <div>
              <h3 className="text-sm font-bold text-slate-900">🎵 Musik Latar Hari Biasa</h3>
              <p className="text-xs text-slate-500">Diputar acak & berulang di latar belakang TV</p>
            </div>
          </div>
          <FileUploader
            category="music_biasa"
            accept="audio/*"
            showUrlInput={false}
            buttonText="Upload Lagu MP3/M4A ke Supabase"
            onUploaded={(res) => appendAsset(res.asset)}
          />
          {renderTrackList(byCat('music_biasa'), 'Belum ada lagu latar hari biasa.')}
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
          <div className="flex items-center gap-2">
            <Music className="h-5 w-5 text-emerald-600" />
            <div>
              <h3 className="text-sm font-bold text-slate-900">🕌 Musik Latar Khusus Hari Jumat</h3>
              <p className="text-xs text-slate-500">Otomatis mengganti playlist setiap hari Jumat</p>
            </div>
          </div>
          <FileUploader
            category="music_jumat"
            accept="audio/*"
            showUrlInput={false}
            buttonText="Upload Lagu Jumat ke Supabase"
            onUploaded={(res) => appendAsset(res.asset)}
          />
          {renderTrackList(byCat('music_jumat'), 'Belum ada lagu khusus Jumat.')}
        </div>
      </div>

      {/* MUSIK KHUSUS PER HARI */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-slate-900">📅 Musik Latar Khusus Per Hari (Opsional)</h3>
            <p className="text-xs text-slate-500">Jika diisi, hari terpilih akan memutar lagu ini menggantikan playlist utama</p>
          </div>
          <div className="flex flex-wrap gap-1">
            {HARI_LABELS.map((h, idx) => (
              <button
                key={h}
                type="button"
                onClick={() => setSelectedDay(idx)}
                className={`rounded-lg px-3 py-1.5 text-xs font-bold cursor-pointer ${
                  selectedDay === idx
                    ? 'bg-orange-600 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {h}
              </button>
            ))}
          </div>
        </div>
        <FileUploader
          category="music_hari"
          accept="audio/*"
          label={`Musik Hari ${HARI_LABELS[selectedDay]}`}
          metadata={{ dayOfWeek: selectedDay }}
          showUrlInput={false}
          buttonText={`Upload Lagu Khusus Hari ${HARI_LABELS[selectedDay]}`}
          onUploaded={(res) => appendAsset(res.asset)}
        />
        {renderTrackList(
          byCat('music_hari').filter((m) => Number(m.metadata?.dayOfWeek) === selectedDay),
          `Belum ada lagu khusus untuk hari ${HARI_LABELS[selectedDay]}.`
        )}
      </div>

      {/* SUARA AZAN ZUHUR & ASHAR */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
          <div className="flex items-center gap-2">
            <Bell className="h-5 w-5 text-emerald-600" />
            <h3 className="text-sm font-bold text-slate-900">☀️ Audio Suara Azan Zuhur</h3>
          </div>
          <FileUploader
            category="azan_zuhur"
            accept="audio/*"
            label="Azan Zuhur"
            showUrlInput={false}
            buttonText="Upload Audio Azan Zuhur"
            onUploaded={(res) => appendAsset(res.asset)}
          />
          {renderTrackList(byCat('azan_zuhur'), 'Belum ada audio Azan Zuhur.')}
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
          <div className="flex items-center gap-2">
            <Bell className="h-5 w-5 text-orange-600" />
            <h3 className="text-sm font-bold text-slate-900">🌤️ Audio Suara Azan Ashar</h3>
          </div>
          <FileUploader
            category="azan_ashar"
            accept="audio/*"
            label="Azan Ashar"
            showUrlInput={false}
            buttonText="Upload Audio Azan Ashar"
            onUploaded={(res) => appendAsset(res.asset)}
          />
          {renderTrackList(byCat('azan_ashar'), 'Belum ada audio Azan Ashar.')}
        </div>
      </div>

      {/* PANGGILAN PETUGAS AZAN & PEGAWAI */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
        <div className="flex items-center gap-2">
          <Mic className="h-5 w-5 text-blue-600" />
          <div>
            <h3 className="text-sm font-bold text-slate-900">📢 Audio Panggilan Petugas Azan & Pegawai</h3>
            <p className="text-xs text-slate-500">
              Label harus cocok dengan nama petugas di jadwal (mis. <code>dimas</code>, <code>aldo</code>, <code>arif</code>, <code>ikhlas</code>, <code>wahyu</code>, <code>zikri</code>) atau <code>panggilan pegawai</code>.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 rounded-xl bg-slate-50 p-3.5 border border-slate-200">
          <input
            type="text"
            value={newOfficerName}
            onChange={(e) => setNewOfficerName(e.target.value)}
            placeholder="Nama petugas / label (mis. dimas atau panggilan pegawai)"
            className="flex-1 min-w-[240px] rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold"
          />
          <FileUploader
            category="panggilan"
            accept="audio/*"
            label={newOfficerName.trim().toLowerCase() || 'petugas'}
            metadata={{
              role: newOfficerName.toLowerCase().includes('pegawai') ? 'pegawai' : 'petugas',
              officerName: newOfficerName.trim().toLowerCase(),
            }}
            showUrlInput={false}
            buttonText="Upload Audio Panggilan"
            onUploaded={(res) => {
              appendAsset(res.asset);
              setNewOfficerName('');
            }}
          />
        </div>

        {renderTrackList(byCat('panggilan'), 'Belum ada audio panggilan.')}
      </div>

      {/* PENGUMUMAN SUARA TERJADWAL */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
        <div className="flex items-center gap-2">
          <Clock className="h-5 w-5 text-purple-600" />
          <div>
            <h3 className="text-sm font-bold text-slate-900">⏰ Pengumuman Suara Terjadwal (Pagi, Sore, Custom)</h3>
            <p className="text-xs text-slate-500">Diputar otomatis pada jam dan hari yang ditentukan</p>
          </div>
        </div>

        <div className="rounded-xl border border-purple-200 bg-purple-50/40 p-4 space-y-3">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            <input
              type="text"
              value={newAnnTitle}
              onChange={(e) => setNewAnnTitle(e.target.value)}
              placeholder="Nama Pengumuman (mis. Apel Pagi)"
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold"
            />
            <input
              type="time"
              value={newAnnJam}
              onChange={(e) => setNewAnnJam(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-bold"
            />
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-slate-600">Ulang:</span>
              <input
                type="number"
                min={1}
                max={10}
                value={newAnnUlang}
                onChange={(e) => setNewAnnUlang(Number(e.target.value) || 1)}
                className="w-20 rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-bold"
              />
              <span className="text-xs text-slate-500">kali</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-slate-600">Hari aktif:</span>
            {HARI_LABELS.map((h, idx) => {
              const on = newAnnHari.includes(idx);
              return (
                <button
                  key={h}
                  type="button"
                  onClick={() =>
                    setNewAnnHari(
                      on ? newAnnHari.filter((d) => d !== idx) : [...newAnnHari, idx].sort()
                    )
                  }
                  className={`rounded-md px-2.5 py-1 text-xs font-bold cursor-pointer ${
                    on ? 'bg-purple-600 text-white' : 'bg-white border border-slate-300 text-slate-600'
                  }`}
                >
                  {h}
                </button>
              );
            })}
          </div>

          <FileUploader
            category="pengumuman"
            accept="audio/*"
            label={newAnnTitle.toLowerCase().replace(/\s+/g, '_')}
            metadata={{ jam: newAnnJam, ulang: newAnnUlang, hari: newAnnHari }}
            showUrlInput={false}
            buttonText="Upload & Tambah Pengumuman Terjadwal"
            onUploaded={(res) => appendAsset(res.asset)}
          />
        </div>

        <div className="space-y-3">
          {byCat('pengumuman').map((ann) => {
            const jam = String(ann.metadata?.jam || '10:00');
            const ulang = Number(ann.metadata?.ulang || 1);
            const hari = Array.isArray(ann.metadata?.hari)
              ? (ann.metadata.hari as number[])
              : [0, 1, 2, 3, 4, 5, 6];
            return (
              <div
                key={ann.id}
                className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-2.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Play className="h-4 w-4 text-purple-600" />
                    <b className="text-sm text-slate-800">{ann.title}</b>
                    <span className="rounded bg-purple-100 px-2 py-0.5 text-xs font-bold text-purple-800">
                      {jam} WIB · {ulang}x
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="time"
                      defaultValue={jam}
                      onBlur={(e) => updateAnnouncementMeta(ann, { jam: e.target.value })}
                      className="rounded border border-slate-300 bg-white px-2 py-1 text-xs font-bold"
                    />
                    <input
                      type="number"
                      min={1}
                      max={10}
                      defaultValue={ulang}
                      onBlur={(e) => updateAnnouncementMeta(ann, { ulang: Number(e.target.value) || 1 })}
                      className="w-16 rounded border border-slate-300 bg-white px-2 py-1 text-xs"
                      title="Jumlah ulang"
                    />
                    <button
                      type="button"
                      onClick={() => toggleAssetActive(ann)}
                      className={`rounded-lg px-2.5 py-1 text-xs font-bold cursor-pointer ${
                        ann.isActive ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-200 text-slate-600'
                      }`}
                    >
                      {ann.isActive ? 'Aktif' : 'Off'}
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteAsset(ann)}
                      className="rounded-lg p-1.5 text-red-500 hover:bg-red-100 cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <audio controls preload="none" src={ann.fileUrl} className="h-8 w-full max-w-md" />
                  <div className="flex gap-1">
                    {HARI_LABELS.map((h, idx) => {
                      const active = hari.includes(idx);
                      return (
                        <button
                          key={h}
                          type="button"
                          onClick={() => {
                            const nextHari = active
                              ? hari.filter((d) => d !== idx)
                              : [...hari, idx].sort();
                            updateAnnouncementMeta(ann, { hari: nextHari });
                          }}
                          className={`rounded px-2 py-0.5 text-[11px] font-bold cursor-pointer ${
                            active ? 'bg-purple-600 text-white' : 'bg-white border border-slate-300 text-slate-400'
                          }`}
                        >
                          {h}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
