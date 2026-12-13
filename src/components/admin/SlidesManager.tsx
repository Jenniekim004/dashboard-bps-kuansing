'use client';

import { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Eye,
  EyeOff,
  Film,
  Image as ImageIcon,
  Layers,
  Plus,
  Save,
  Sparkles,
  Trash2,
  Calendar,
  Palette,
} from 'lucide-react';
import type {
  AgendaSlideContent,
  AzanScheduleEntry,
  AzanSlideContent,
  CustomSlideContent,
  DashboardBundle,
  InfografisCardItem,
  InfografisSlideContent,
  MatrixSlideContent,
  PosterCardItem,
  PosterSlideContent,
  ProfilSlideContent,
  SlideConfig,
  VideoPlaylistItem,
  VideoSlideContent,
} from '@/types/dashboard';
import { FileUploader } from './FileUploader';

interface SlidesManagerProps {
  bundle: DashboardBundle;
  onBundleChange: (next: DashboardBundle) => void;
  onNotify: (msg: string, type?: 'ok' | 'err') => void;
}

const SLIDE_TYPE_BADGE: Record<string, string> = {
  matrix: 'Matriks',
  agenda: 'Agenda',
  profil: 'Profil',
  infografis: 'Infografis',
  poster: 'Poster',
  video: 'Video',
  azan: 'Azan',
  custom: 'Custom',
};

export function SlidesManager({ bundle, onBundleChange, onNotify }: SlidesManagerProps) {
  const slides = [...bundle.slides].sort((a, b) => a.sortOrder - b.sortOrder);
  const [selectedId, setSelectedId] = useState<string>(slides[0]?.id || '');
  const [saving, setSaving] = useState(false);
  const [showAddModal, setShowAddModal] = useState(false);
  const [newSlideTitle, setNewSlideTitle] = useState('Slide Informasi Baru');
  const [newSlideLayout, setNewSlideLayout] = useState<CustomSlideContent['layout']>('hero-image');

  // Azan schedule quick form
  const [azanDate, setAzanDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [azanZuhur, setAzanZuhur] = useState('');
  const [azanAshar, setAzanAshar] = useState('');

  const selectedSlide = slides.find((s) => s.id === selectedId) || slides[0];

  const updateLocalSlide = (updated: SlideConfig) => {
    onBundleChange({
      ...bundle,
      slides: bundle.slides.map((s) => (s.id === updated.id ? updated : s)),
    });
  };

  const saveSlideToServer = async (slide: SlideConfig) => {
    setSaving(true);
    try {
      const res = await fetch(`/api/slides/${encodeURIComponent(slide.id)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(slide),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Gagal menyimpan slide');
      updateLocalSlide(json.slide || slide);
      onNotify(`Slide "${slide.title}" berhasil disimpan!`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Gagal menyimpan slide', 'err');
    } finally {
      setSaving(false);
    }
  };

  const toggleSlideEnabled = async (slide: SlideConfig) => {
    const next = { ...slide, enabled: !slide.enabled };
    updateLocalSlide(next);
    await saveSlideToServer(next);
  };

  const moveSlide = async (idx: number, dir: -1 | 1) => {
    const targetIdx = idx + dir;
    if (targetIdx < 0 || targetIdx >= slides.length) return;
    const copy = [...slides];
    const [moved] = copy.splice(idx, 1);
    copy.splice(targetIdx, 0, moved);
    const reordered = copy.map((s, i) => ({ ...s, sortOrder: i }));
    onBundleChange({ ...bundle, slides: reordered });

    try {
      const res = await fetch('/api/slides/reorder', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orderedIds: reordered.map((s) => s.id) }),
      });
      if (!res.ok) throw new Error('Gagal menyimpan urutan');
      onNotify('Urutan slide diperbarui!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Gagal mengubah urutan', 'err');
    }
  };

  const handleAddCustomSlide = async () => {
    setSaving(true);
    try {
      const content: CustomSlideContent = {
        layout: newSlideLayout,
        badge: '📢 INFORMASI BPS KABUPATEN KUANTAN SINGINGI',
        heading: newSlideTitle || 'Slide Informasi Baru',
        highlight: 'BPS Kuansing',
        body: 'Tulis deskripsi, pengumuman, atau informasi statistik unggulan di sini.',
        mediaUrl: '',
        mediaFit: 'contain',
        ctaText: 'Info Selengkapnya',
        ctaUrl: 'kuansingkab.bps.go.id',
        cards:
          newSlideLayout === 'cards-grid'
            ? [
                {
                  id: `card-${Date.now()}-1`,
                  icon: '📊',
                  title: 'Indikator Pertama',
                  value: '100%',
                  description: 'Keterangan singkat indikator atau capaian.',
                  badgeColor: '#dd6b1d',
                },
                {
                  id: `card-${Date.now()}-2`,
                  icon: '🏆',
                  title: 'Indikator Kedua',
                  value: '15 Kec',
                  description: 'Cakupan seluruh wilayah Kuantan Singingi.',
                  badgeColor: '#16a34a',
                },
                {
                  id: `card-${Date.now()}-3`,
                  icon: '⚡',
                  title: 'Indikator Ketiga',
                  value: '24 Jam',
                  description: 'Akses publikasi data daring setiap saat.',
                  badgeColor: '#0284c7',
                },
              ]
            : [],
      };

      const res = await fetch('/api/slides', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: 'custom',
          title: newSlideTitle || 'Slide Custom Baru',
          subtitle: 'Slide tambahan dari Admin Panel',
          enabled: true,
          durationSec: 12,
          content,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Gagal membuat slide');
      onBundleChange({
        ...bundle,
        slides: [...bundle.slides, json.slide],
      });
      setSelectedId(json.slide.id);
      setShowAddModal(false);
      onNotify(`Slide baru "${json.slide.title}" berhasil ditambahkan!`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Gagal menambah slide', 'err');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteSlide = async (slide: SlideConfig) => {
    if (!confirm(`Hapus slide "${slide.title}" secara permanen?`)) return;
    try {
      const res = await fetch(`/api/slides/${encodeURIComponent(slide.id)}`, {
        method: 'DELETE',
      });
      if (!res.ok) throw new Error('Gagal menghapus slide');
      const remaining = bundle.slides
        .filter((s) => s.id !== slide.id)
        .map((s, i) => ({ ...s, sortOrder: i }));
      onBundleChange({ ...bundle, slides: remaining });
      if (selectedId === slide.id) setSelectedId(remaining[0]?.id || '');
      onNotify(`Slide "${slide.title}" dihapus.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Gagal menghapus slide', 'err');
    }
  };

  const handleSaveAzanSchedule = async () => {
    if (!azanDate) return;
    try {
      const res = await fetch('/api/azan-schedules', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ date: azanDate, zuhur: azanZuhur, ashar: azanAshar }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Gagal menyimpan jadwal azan');
      onBundleChange({ ...bundle, azanSchedules: json.azanSchedules });
      setAzanZuhur('');
      setAzanAshar('');
      onNotify(`Jadwal petugas azan tanggal ${azanDate} disimpan!`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Gagal menyimpan jadwal', 'err');
    }
  };

  const handleDeleteAzanSchedule = async (dt: string) => {
    try {
      const res = await fetch(`/api/azan-schedules?date=${encodeURIComponent(dt)}`, {
        method: 'DELETE',
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Gagal menghapus jadwal');
      onBundleChange({ ...bundle, azanSchedules: json.azanSchedules });
      onNotify(`Jadwal tanggal ${dt} dihapus.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Gagal menghapus jadwal', 'err');
    }
  };

  const patchContent = (partial: Record<string, unknown>) => {
    if (!selectedSlide) return;
    updateLocalSlide({
      ...selectedSlide,
      content: { ...(selectedSlide.content as Record<string, unknown>), ...partial },
    });
  };

  const patchOverride = (partial: Record<string, unknown>) => {
    if (!selectedSlide) return;
    updateLocalSlide({
      ...selectedSlide,
      styleOverride: { ...(selectedSlide.styleOverride || {}), ...partial },
    });
  };

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      {/* LEFT: DAFTAR SLIDE */}
      <div className="lg:col-span-4 space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-slate-900">Daftar Slide TV ({slides.length})</h2>
            <p className="text-xs text-slate-500">Klik slide untuk mengedit konten & tampilannya</p>
          </div>
          <button
            type="button"
            onClick={() => setShowAddModal(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-orange-600 px-3 py-2 text-xs font-semibold text-white shadow-sm hover:bg-orange-700 cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            Tambah Slide
          </button>
        </div>

        <div className="space-y-2">
          {slides.map((slide, idx) => {
            const active = slide.id === selectedSlide?.id;
            return (
              <div
                key={slide.id}
                onClick={() => setSelectedId(slide.id)}
                className={`group rounded-xl border p-3 transition cursor-pointer ${
                  active
                    ? 'border-orange-500 bg-orange-50/70 shadow-sm ring-1 ring-orange-200'
                    : 'border-slate-200 bg-white hover:border-orange-300'
                } ${!slide.enabled ? 'opacity-60' : ''}`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="inline-flex h-5 w-5 items-center justify-center rounded-md bg-orange-100 text-[11px] font-bold text-orange-700">
                        {idx + 1}
                      </span>
                      <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-slate-600">
                        {SLIDE_TYPE_BADGE[slide.type] || slide.type}
                      </span>
                      <span className="text-[11px] text-slate-400">{slide.durationSec} dtk</span>
                    </div>
                    <h3 className="mt-1 truncate text-sm font-semibold text-slate-800">
                      {slide.title}
                    </h3>
                    {slide.subtitle && (
                      <p className="truncate text-xs text-slate-500">{slide.subtitle}</p>
                    )}
                  </div>

                  <div
                    className="flex flex-col items-end gap-1"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => moveSlide(idx, -1)}
                        className="rounded p-1 text-slate-500 hover:bg-slate-200 disabled:opacity-30 cursor-pointer"
                        title="Naikkan urutan"
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === slides.length - 1}
                        onClick={() => moveSlide(idx, 1)}
                        className="rounded p-1 text-slate-500 hover:bg-slate-200 disabled:opacity-30 cursor-pointer"
                        title="Turunkan urutan"
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleSlideEnabled(slide)}
                        className={`rounded p-1 cursor-pointer ${
                          slide.enabled
                            ? 'text-emerald-600 hover:bg-emerald-100'
                            : 'text-slate-400 hover:bg-slate-200'
                        }`}
                        title={slide.enabled ? 'Aktif (klik untuk sembunyikan)' : 'Disembunyikan'}
                      >
                        {slide.enabled ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteSlide(slide)}
                        className="rounded p-1 text-red-500 hover:bg-red-100 cursor-pointer"
                        title="Hapus slide"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* RIGHT: EDITOR KONTEN SLIDE TERPILIH */}
      <div className="lg:col-span-8">
        {selectedSlide ? (
          <div className="rounded-2xl border border-slate-200 bg-white shadow-sm">
            {/* Sticky Header */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50/80 px-5 py-4 rounded-t-2xl">
              <div>
                <div className="flex items-center gap-2">
                  <span className="rounded-md bg-orange-600 px-2 py-0.5 text-[11px] font-bold uppercase text-white">
                    {SLIDE_TYPE_BADGE[selectedSlide.type]}
                  </span>
                  <h2 className="text-lg font-bold text-slate-900">{selectedSlide.title}</h2>
                </div>
                <p className="text-xs text-slate-500">
                  Edit konten, upload gambar/video ke Supabase, lalu klik Simpan Slide
                </p>
              </div>
              <button
                type="button"
                disabled={saving}
                onClick={() => saveSlideToServer(selectedSlide)}
                className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-emerald-700 disabled:opacity-60 cursor-pointer"
              >
                <Save className="h-4 w-4" />
                {saving ? 'Menyimpan...' : 'Simpan Slide'}
              </button>
            </div>

            <div className="space-y-6 p-5">
              {/* Pengaturan Umum Slide */}
              <div className="grid grid-cols-1 gap-4 rounded-xl border border-slate-200 bg-slate-50/50 p-4 md:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Nama Slide (Admin)
                  </label>
                  <input
                    type="text"
                    value={selectedSlide.title}
                    onChange={(e) => updateLocalSlide({ ...selectedSlide, title: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Keterangan Singkat
                  </label>
                  <input
                    type="text"
                    value={selectedSlide.subtitle}
                    onChange={(e) => updateLocalSlide({ ...selectedSlide, subtitle: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Durasi Tayang (detik)
                  </label>
                  <input
                    type="number"
                    min={4}
                    max={600}
                    value={selectedSlide.durationSec}
                    onChange={(e) =>
                      updateLocalSlide({ ...selectedSlide, durationSec: Number(e.target.value) || 10 })
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  />
                </div>
              </div>

              {/* ====== EDITOR SPESIFIK TIPE SLIDE ====== */}

              {/* 1. MATRIX */}
              {selectedSlide.type === 'matrix' && (() => {
                const c = (selectedSlide.content || {}) as Partial<MatrixSlideContent>;
                return (
                  <div className="space-y-4 rounded-xl border border-orange-200 bg-orange-50/40 p-4">
                    <h3 className="text-sm font-bold text-orange-900">Pengaturan Slide Matriks Kegiatan</h3>
                    <p className="text-xs text-slate-600">
                      Data pegawai & kegiatan disinkronkan otomatis dari Google Spreadsheet (URL dapat diubah di tab <b>Identitas & Integrasi</b>). Warna 6 seksi dan tinggi baris matriks dapat disesuaikan di tab <b>Desain, Warna & Border</b>.
                    </p>
                    <div className="flex flex-wrap gap-5">
                      <label className="flex items-center gap-2 text-sm font-medium text-slate-700">
                        <input
                          type="checkbox"
                          checked={c.showLegend !== false}
                          onChange={(e) => patchContent({ showLegend: e.target.checked })}
                          className="h-4 w-4 accent-orange-600"
                        />
                        Tampilkan Legenda Warna Seksi
                      </label>
                      <label className="flex items-center gap-2 text-sm font-medium text-slate-700">
                        <input
                          type="checkbox"
                          checked={c.showSyncBadge !== false}
                          onChange={(e) => patchContent({ showSyncBadge: e.target.checked })}
                          className="h-4 w-4 accent-orange-600"
                        />
                        Tampilkan Status Sinkronisasi Spreadsheet
                      </label>
                    </div>
                  </div>
                );
              })()}

              {/* 2. AGENDA */}
              {selectedSlide.type === 'agenda' && (() => {
                const c = (selectedSlide.content || {}) as Partial<AgendaSlideContent>;
                return (
                  <div className="space-y-4 rounded-xl border border-slate-200 p-4">
                    <h3 className="text-sm font-bold text-slate-800">Pengaturan Slide Agenda Hari Ini</h3>
                    <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                      <label className="flex items-center gap-2 text-sm font-medium text-slate-700">
                        <input
                          type="checkbox"
                          checked={c.showStats !== false}
                          onChange={(e) => patchContent({ showStats: e.target.checked })}
                          className="h-4 w-4 accent-orange-600"
                        />
                        Tampilkan 4 Kartu Ringkasan
                      </label>
                      <div>
                        <label className="mb-1 block text-xs font-semibold text-slate-600">
                          Maks. Item Hari Ini
                        </label>
                        <input
                          type="number"
                          min={3}
                          max={30}
                          value={c.maxItemsToday || 12}
                          onChange={(e) => patchContent({ maxItemsToday: Number(e.target.value) || 12 })}
                          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-semibold text-slate-600">
                          Maks. Item Hari Berikutnya
                        </label>
                        <input
                          type="number"
                          min={3}
                          max={30}
                          value={c.maxItemsUpcoming || 10}
                          onChange={(e) => patchContent({ maxItemsUpcoming: Number(e.target.value) || 10 })}
                          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                        />
                      </div>
                    </div>
                  </div>
                );
              })()}

              {/* 3. PROFIL BPS */}
              {selectedSlide.type === 'profil' && (() => {
                const c = (selectedSlide.content || {}) as Partial<ProfilSlideContent>;
                const metrics = c.metrics || [];
                const services = c.services || [];
                const kecamatan = c.kecamatan || [];
                return (
                  <div className="space-y-5">
                    <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                      <div>
                        <label className="mb-1 block text-xs font-semibold text-slate-700">Badge Tag Atas</label>
                        <input
                          type="text"
                          value={c.tag || ''}
                          onChange={(e) => patchContent({ tag: e.target.value })}
                          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-semibold text-slate-700">Watermark Latar</label>
                        <input
                          type="text"
                          value={c.watermarkText || ''}
                          onChange={(e) => patchContent({ watermarkText: e.target.value })}
                          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-semibold text-slate-700">Judul Hero</label>
                        <input
                          type="text"
                          value={c.heroTitle || ''}
                          onChange={(e) => patchContent({ heroTitle: e.target.value })}
                          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-semibold text-slate-700">Kata Sorotan (Highlight)</label>
                        <input
                          type="text"
                          value={c.heroHighlight || ''}
                          onChange={(e) => patchContent({ heroHighlight: e.target.value })}
                          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-700">Deskripsi Profil</label>
                      <textarea
                        rows={3}
                        value={c.heroDesc || ''}
                        onChange={(e) => patchContent({ heroDesc: e.target.value })}
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                      />
                    </div>

                    {/* Metrik */}
                    <div className="rounded-xl border border-slate-200 p-4 space-y-3">
                      <div className="flex items-center justify-between">
                        <h4 className="text-xs font-bold uppercase text-slate-700">Kartu Metrik</h4>
                        <button
                          type="button"
                          onClick={() =>
                            patchContent({ metrics: [...metrics, { value: 'Baru', label: 'Keterangan' }] })
                          }
                          className="inline-flex items-center gap-1 rounded-md bg-orange-100 px-2.5 py-1 text-xs font-semibold text-orange-700 hover:bg-orange-200 cursor-pointer"
                        >
                          <Plus className="h-3.5 w-3.5" /> Tambah Metrik
                        </button>
                      </div>
                      <div className="space-y-2">
                        {metrics.map((m, idx) => (
                          <div key={idx} className="flex gap-2">
                            <input
                              type="text"
                              value={m.value}
                              placeholder="Angka/Nilai"
                              onChange={(e) => {
                                const next = [...metrics];
                                next[idx] = { ...m, value: e.target.value };
                                patchContent({ metrics: next });
                              }}
                              className="w-36 rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm font-bold"
                            />
                            <input
                              type="text"
                              value={m.label}
                              placeholder="Label"
                              onChange={(e) => {
                                const next = [...metrics];
                                next[idx] = { ...m, label: e.target.value };
                                patchContent({ metrics: next });
                              }}
                              className="flex-1 rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
                            />
                            <button
                              type="button"
                              onClick={() => patchContent({ metrics: metrics.filter((_, i) => i !== idx) })}
                              className="rounded-lg p-2 text-red-500 hover:bg-red-50 cursor-pointer"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Kecamatan */}
                    <div className="rounded-xl border border-slate-200 p-4 space-y-2">
                      <label className="block text-xs font-bold uppercase text-slate-700">
                        Judul & Daftar Kecamatan (pisahkan dengan koma)
                      </label>
                      <input
                        type="text"
                        value={c.kecTitle || ''}
                        onChange={(e) => patchContent({ kecTitle: e.target.value })}
                        className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                      />
                      <textarea
                        rows={2}
                        value={kecamatan.join(', ')}
                        onChange={(e) =>
                          patchContent({
                            kecamatan: e.target.value
                              .split(',')
                              .map((s) => s.trim())
                              .filter(Boolean),
                          })
                        }
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                      />
                    </div>

                    {/* Layanan Publik */}
                    <div className="rounded-xl border border-slate-200 p-4 space-y-3">
                      <div className="flex items-center justify-between">
                        <h4 className="text-xs font-bold uppercase text-slate-700">Daftar Layanan Publik</h4>
                        <button
                          type="button"
                          onClick={() =>
                            patchContent({
                              services: [
                                ...services,
                                { num: String(services.length + 1).padStart(2, '0'), bold: 'Layanan Baru:', text: 'Deskripsi layanan.' },
                              ],
                            })
                          }
                          className="inline-flex items-center gap-1 rounded-md bg-orange-100 px-2.5 py-1 text-xs font-semibold text-orange-700 hover:bg-orange-200 cursor-pointer"
                        >
                          <Plus className="h-3.5 w-3.5" /> Tambah Layanan
                        </button>
                      </div>
                      <input
                        type="text"
                        value={c.serviceTitle || ''}
                        onChange={(e) => patchContent({ serviceTitle: e.target.value })}
                        className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-semibold"
                      />
                      {services.map((sv, idx) => (
                        <div key={idx} className="grid grid-cols-1 gap-2 rounded-lg bg-slate-50 p-2.5 md:grid-cols-12">
                          <input
                            type="text"
                            value={sv.num}
                            onChange={(e) => {
                              const next = [...services];
                              next[idx] = { ...sv, num: e.target.value };
                              patchContent({ services: next });
                            }}
                            className="md:col-span-2 rounded border border-slate-300 bg-white px-2 py-1.5 text-sm font-bold"
                          />
                          <input
                            type="text"
                            value={sv.bold}
                            onChange={(e) => {
                              const next = [...services];
                              next[idx] = { ...sv, bold: e.target.value };
                              patchContent({ services: next });
                            }}
                            className="md:col-span-4 rounded border border-slate-300 bg-white px-2 py-1.5 text-sm font-semibold"
                          />
                          <input
                            type="text"
                            value={sv.text}
                            onChange={(e) => {
                              const next = [...services];
                              next[idx] = { ...sv, text: e.target.value };
                              patchContent({ services: next });
                            }}
                            className="md:col-span-5 rounded border border-slate-300 bg-white px-2 py-1.5 text-sm"
                          />
                          <button
                            type="button"
                            onClick={() => patchContent({ services: services.filter((_, i) => i !== idx) })}
                            className="md:col-span-1 flex items-center justify-center rounded text-red-500 hover:bg-red-100 cursor-pointer"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      ))}
                    </div>

                    {/* Banner PST */}
                    <div className="grid grid-cols-1 gap-3 rounded-xl border border-orange-200 bg-orange-50/40 p-4 md:grid-cols-3">
                      <div>
                        <label className="mb-1 block text-xs font-semibold text-slate-700">Judul Banner PST</label>
                        <input
                          type="text"
                          value={c.pstTitle || ''}
                          onChange={(e) => patchContent({ pstTitle: e.target.value })}
                          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-semibold text-slate-700">Subjudul Banner</label>
                        <input
                          type="text"
                          value={c.pstDesc || ''}
                          onChange={(e) => patchContent({ pstDesc: e.target.value })}
                          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-semibold text-slate-700">URL / Website Badge</label>
                        <input
                          type="text"
                          value={c.pstUrl || ''}
                          onChange={(e) => patchContent({ pstUrl: e.target.value })}
                          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
                        />
                      </div>
                    </div>
                  </div>
                );
              })()}

              {/* 4. INFOGRAFIS */}
              {selectedSlide.type === 'infografis' && (() => {
                const c = (selectedSlide.content || {}) as Partial<InfografisSlideContent>;
                const cards = c.cards || [];
                const updateCard = (idx: number, patch: Partial<InfografisCardItem>) => {
                  const next = cards.map((card, i) => (i === idx ? { ...card, ...patch } : card));
                  patchContent({ cards: next });
                };
                return (
                  <div className="space-y-4">
                    <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
                      <div>
                        <label className="mb-1 block text-xs font-semibold text-slate-700">Judul Header</label>
                        <input
                          type="text"
                          value={c.headTitle || ''}
                          onChange={(e) => patchContent({ headTitle: e.target.value })}
                          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-semibold text-slate-700">Sorotan Header</label>
                        <input
                          type="text"
                          value={c.headHighlight || ''}
                          onChange={(e) => patchContent({ headHighlight: e.target.value })}
                          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-semibold text-slate-700">Sumber / Subjudul</label>
                        <input
                          type="text"
                          value={c.headSub || ''}
                          onChange={(e) => patchContent({ headSub: e.target.value })}
                          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-semibold text-slate-700">Kolom Grid</label>
                        <select
                          value={c.gridCols || 3}
                          onChange={(e) => patchContent({ gridCols: Number(e.target.value) })}
                          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
                        >
                          <option value={1}>1 Kolom</option>
                          <option value={2}>2 Kolom</option>
                          <option value={3}>3 Kolom (Default)</option>
                          <option value={4}>4 Kolom</option>
                        </select>
                      </div>
                    </div>

                    <div className="flex items-center justify-between pt-2">
                      <h4 className="text-sm font-bold text-slate-800">
                        Kartu Infografis ({cards.length})
                      </h4>
                      <button
                        type="button"
                        onClick={() =>
                          patchContent({
                            cards: [
                              ...cards,
                              {
                                id: `info-${Date.now()}`,
                                title: 'Infografis Baru',
                                pillText: 'Data Terbaru',
                                imageUrl: '',
                                accentColor: '#dd6b1d',
                                neonVariant: ((cards.length % 3) + 1) as 1 | 2 | 3,
                              },
                            ],
                          })
                        }
                        className="inline-flex items-center gap-1.5 rounded-lg bg-orange-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-orange-700 cursor-pointer"
                      >
                        <Plus className="h-3.5 w-3.5" /> Tambah Kartu Infografis
                      </button>
                    </div>

                    <div className="space-y-3">
                      {cards.map((card, idx) => (
                        <div
                          key={card.id || idx}
                          className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3"
                        >
                          <div className="flex items-start gap-4">
                            <div className="h-24 w-24 shrink-0 overflow-hidden rounded-lg border border-slate-200 bg-white flex items-center justify-center">
                              {card.imageUrl ? (
                                <img
                                  src={card.imageUrl}
                                  alt={card.title}
                                  className="h-full w-full object-contain"
                                />
                              ) : (
                                <ImageIcon className="h-7 w-7 text-slate-300" />
                              )}
                            </div>
                            <div className="flex-1 space-y-2.5">
                              <div className="grid grid-cols-1 gap-2 md:grid-cols-3">
                                <input
                                  type="text"
                                  value={card.title}
                                  placeholder="Judul Infografis"
                                  onChange={(e) => updateCard(idx, { title: e.target.value })}
                                  className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-semibold"
                                />
                                <input
                                  type="text"
                                  value={card.pillText}
                                  placeholder="Teks Pill Badge (mis. 5,31%)"
                                  onChange={(e) => updateCard(idx, { pillText: e.target.value })}
                                  className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
                                />
                                <div className="flex items-center gap-2">
                                  <input
                                    type="color"
                                    value={card.accentColor || '#3f9f47'}
                                    onChange={(e) => updateCard(idx, { accentColor: e.target.value })}
                                    className="h-9 w-12 rounded border border-slate-300 cursor-pointer"
                                    title="Warna Aksen Neon"
                                  />
                                  <select
                                    value={card.neonVariant || 1}
                                    onChange={(e) =>
                                      updateCard(idx, { neonVariant: Number(e.target.value) as 1 | 2 | 3 })
                                    }
                                    className="flex-1 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs"
                                  >
                                    <option value={1}>Neon Gaya 1</option>
                                    <option value={2}>Neon Gaya 2</option>
                                    <option value={3}>Neon Gaya 3</option>
                                  </select>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      patchContent({ cards: cards.filter((_, i) => i !== idx) })
                                    }
                                    className="rounded-lg p-2 text-red-500 hover:bg-red-100 cursor-pointer"
                                  >
                                    <Trash2 className="h-4 w-4" />
                                  </button>
                                </div>
                              </div>
                              <FileUploader
                                category="infografis"
                                accept="image/*"
                                value={card.imageUrl}
                                label={card.title}
                                buttonText="Upload Gambar Infografis"
                                onUrlChange={(url) => updateCard(idx, { imageUrl: url })}
                                onUploaded={(res) => updateCard(idx, { imageUrl: res.fileUrl })}
                              />
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })()}

              {/* 5. POSTER PENGHARGAAN */}
              {selectedSlide.type === 'poster' && (() => {
                const c = (selectedSlide.content || {}) as Partial<PosterSlideContent>;
                const items = c.slides || [];
                const updateItem = (idx: number, patch: Partial<PosterCardItem>) => {
                  const next = items.map((it, i) => (i === idx ? { ...it, ...patch } : it));
                  patchContent({ slides: next });
                };
                return (
                  <div className="space-y-4">
                    <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                      <div>
                        <label className="mb-1 block text-xs font-semibold text-slate-700">Judul Header</label>
                        <input
                          type="text"
                          value={c.headTitle || ''}
                          onChange={(e) => patchContent({ headTitle: e.target.value })}
                          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-semibold text-slate-700">Sorotan Header</label>
                        <input
                          type="text"
                          value={c.headHighlight || ''}
                          onChange={(e) => patchContent({ headHighlight: e.target.value })}
                          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-semibold text-slate-700">Detik Per Poster</label>
                        <input
                          type="number"
                          min={2}
                          max={60}
                          value={c.photoEachSec || 5}
                          onChange={(e) => patchContent({ photoEachSec: Number(e.target.value) || 5 })}
                          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                        />
                      </div>
                    </div>

                    <div className="flex items-center justify-between pt-1">
                      <h4 className="text-sm font-bold text-slate-800">Daftar Poster ({items.length})</h4>
                      <button
                        type="button"
                        onClick={() =>
                          patchContent({
                            slides: [
                              ...items,
                              { id: `poster-${Date.now()}`, src: '', title: 'Poster Baru', desc: 'Keterangan poster' },
                            ],
                          })
                        }
                        className="inline-flex items-center gap-1.5 rounded-lg bg-orange-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-orange-700 cursor-pointer"
                      >
                        <Plus className="h-3.5 w-3.5" /> Tambah Poster
                      </button>
                    </div>

                    <div className="space-y-3">
                      {items.map((item, idx) => (
                        <div
                          key={item.id || idx}
                          className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 flex items-start gap-4"
                        >
                          <div className="h-24 w-24 shrink-0 overflow-hidden rounded-lg border border-slate-200 bg-white flex items-center justify-center">
                            {item.src ? (
                              <img src={item.src} alt={item.title} className="h-full w-full object-cover" />
                            ) : (
                              <ImageIcon className="h-7 w-7 text-slate-300" />
                            )}
                          </div>
                          <div className="flex-1 space-y-2">
                            <div className="flex items-center gap-2">
                              <input
                                type="text"
                                value={item.title}
                                placeholder="Judul Poster"
                                onChange={(e) => updateItem(idx, { title: e.target.value })}
                                className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-semibold"
                              />
                              <button
                                type="button"
                                onClick={() => patchContent({ slides: items.filter((_, i) => i !== idx) })}
                                className="rounded-lg p-2 text-red-500 hover:bg-red-100 cursor-pointer"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </div>
                            <textarea
                              rows={2}
                              value={item.desc}
                              placeholder="Deskripsi caption"
                              onChange={(e) => updateItem(idx, { desc: e.target.value })}
                              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                            />
                            <FileUploader
                              category="poster"
                              accept="image/*"
                              value={item.src}
                              label={item.title}
                              buttonText="Upload Foto Poster"
                              onUrlChange={(url) => updateItem(idx, { src: url })}
                              onUploaded={(res) => updateItem(idx, { src: res.fileUrl })}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })()}

              {/* 6. VIDEO & POSTER */}
              {selectedSlide.type === 'video' && (() => {
                const c = (selectedSlide.content || {}) as Partial<VideoSlideContent>;
                const items = c.items || [];
                const updateItem = (idx: number, patch: Partial<VideoPlaylistItem>) => {
                  const next = items.map((it, i) => (i === idx ? { ...it, ...patch } : it));
                  patchContent({ items: next });
                };
                return (
                  <div className="space-y-4">
                    <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                      <input
                        type="text"
                        value={c.headTitle || ''}
                        placeholder="Judul Header"
                        onChange={(e) => patchContent({ headTitle: e.target.value })}
                        className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                      />
                      <input
                        type="text"
                        value={c.headHighlight || ''}
                        placeholder="Sorotan Header"
                        onChange={(e) => patchContent({ headHighlight: e.target.value })}
                        className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                      />
                      <input
                        type="text"
                        value={c.headSub || ''}
                        placeholder="Subjudul"
                        onChange={(e) => patchContent({ headSub: e.target.value })}
                        className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                      />
                    </div>

                    <div className="flex items-center justify-between pt-1">
                      <h4 className="text-sm font-bold text-slate-800">
                        Playlist Video & Foto ({items.length})
                      </h4>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            patchContent({
                              items: [
                                ...items,
                                { id: `vid-${Date.now()}`, label: 'VIDEO BARU', type: 'video', url: '' },
                              ],
                            })
                          }
                          className="inline-flex items-center gap-1 rounded-lg bg-orange-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-orange-700 cursor-pointer"
                        >
                          <Film className="h-3.5 w-3.5" /> + Video
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            patchContent({
                              items: [
                                ...items,
                                { id: `img-${Date.now()}`, label: 'POSTER BARU', type: 'image', url: '', seconds: 10 },
                              ],
                            })
                          }
                          className="inline-flex items-center gap-1 rounded-lg bg-slate-800 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-900 cursor-pointer"
                        >
                          <ImageIcon className="h-3.5 w-3.5" /> + Foto/Poster
                        </button>
                      </div>
                    </div>

                    <div className="space-y-3">
                      {items.map((item, idx) => (
                        <div
                          key={item.id || idx}
                          className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3"
                        >
                          <div className="grid grid-cols-1 gap-2 md:grid-cols-12 items-center">
                            <input
                              type="text"
                              value={item.label}
                              placeholder="Label Badge Tayangan"
                              onChange={(e) => updateItem(idx, { label: e.target.value })}
                              className="md:col-span-5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-semibold"
                            />
                            <select
                              value={item.type}
                              onChange={(e) =>
                                updateItem(idx, { type: e.target.value as 'video' | 'image' })
                              }
                              className="md:col-span-3 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
                            >
                              <option value="video">🎬 Video (MP4/WebM)</option>
                              <option value="image">🖼️ Foto / Poster</option>
                            </select>
                            {item.type === 'image' ? (
                              <input
                                type="number"
                                min={3}
                                max={120}
                                value={item.seconds || 10}
                                onChange={(e) => updateItem(idx, { seconds: Number(e.target.value) || 10 })}
                                className="md:col-span-3 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
                                title="Durasi tampil foto (detik)"
                              />
                            ) : (
                              <div className="md:col-span-3 text-xs text-slate-500">Diputar sampai selesai</div>
                            )}
                            <button
                              type="button"
                              onClick={() => patchContent({ items: items.filter((_, i) => i !== idx) })}
                              className="md:col-span-1 flex justify-center rounded-lg p-2 text-red-500 hover:bg-red-100 cursor-pointer"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>

                          <FileUploader
                            category={item.type === 'video' ? 'video' : 'image'}
                            accept={item.type === 'video' ? 'video/mp4,video/webm,video/quicktime' : 'image/*'}
                            value={item.url}
                            label={item.label}
                            buttonText={item.type === 'video' ? 'Upload Video ke Supabase' : 'Upload Foto ke Supabase'}
                            onUrlChange={(url) => updateItem(idx, { url })}
                            onUploaded={(res) => updateItem(idx, { url: res.fileUrl })}
                          />

                          {item.url && (
                            <div className="max-h-44 overflow-hidden rounded-lg border border-slate-200 bg-black">
                              {item.type === 'video' ? (
                                <video src={item.url} controls className="max-h-44 w-full" />
                              ) : (
                                <img src={item.url} alt={item.label} className="max-h-44 w-full object-contain bg-white" />
                              )}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })()}

              {/* 7. AZAN */}
              {selectedSlide.type === 'azan' && (() => {
                const c = (selectedSlide.content || {}) as Partial<AzanSlideContent>;
                const entries = Object.entries(bundle.azanSchedules).sort(([a], [b]) => a.localeCompare(b));
                return (
                  <div className="space-y-5">
                    <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                      <input
                        type="text"
                        value={c.headTitle || ''}
                        placeholder="Judul Header"
                        onChange={(e) => patchContent({ headTitle: e.target.value })}
                        className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                      />
                      <input
                        type="text"
                        value={c.headHighlight || ''}
                        placeholder="Sorotan Header"
                        onChange={(e) => patchContent({ headHighlight: e.target.value })}
                        className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                      />
                      <input
                        type="text"
                        value={c.headSub || ''}
                        placeholder="Subjudul"
                        onChange={(e) => patchContent({ headSub: e.target.value })}
                        className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-4 rounded-xl border border-slate-200 p-4 md:grid-cols-4">
                      <div>
                        <label className="mb-1 block text-xs font-semibold text-slate-600">Warna Neon Zuhur</label>
                        <input
                          type="color"
                          value={c.zuhurColor || '#3f9f47'}
                          onChange={(e) => patchContent({ zuhurColor: e.target.value })}
                          className="h-9 w-full rounded border cursor-pointer"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-semibold text-slate-600">Warna Neon Ashar</label>
                        <input
                          type="color"
                          value={c.asharColor || '#ff3636'}
                          onChange={(e) => patchContent({ asharColor: e.target.value })}
                          className="h-9 w-full rounded border cursor-pointer"
                        />
                      </div>
                      <label className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                        <input
                          type="checkbox"
                          checked={c.showFivePrayers !== false}
                          onChange={(e) => patchContent({ showFivePrayers: e.target.checked })}
                          className="h-4 w-4 accent-orange-600"
                        />
                        Tampil 5 Waktu Sholat
                      </label>
                      <label className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                        <input
                          type="checkbox"
                          checked={c.showFooterStatus !== false}
                          onChange={(e) => patchContent({ showFooterStatus: e.target.checked })}
                          className="h-4 w-4 accent-orange-600"
                        />
                        Tampil Baris Status
                      </label>
                    </div>

                    {/* Jadwal Petugas Azan Database Supabase */}
                    <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-4 space-y-3">
                      <div className="flex items-center gap-2">
                        <Calendar className="h-4 w-4 text-emerald-700" />
                        <h4 className="text-sm font-bold text-emerald-900">
                          Jadwal Petugas Azan (Tersimpan di Supabase)
                        </h4>
                      </div>
                      <div className="grid grid-cols-1 gap-2 md:grid-cols-4">
                        <input
                          type="date"
                          value={azanDate}
                          onChange={(e) => setAzanDate(e.target.value)}
                          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                        />
                        <input
                          type="text"
                          value={azanZuhur}
                          placeholder="Petugas Zuhur (mis. Dimas)"
                          onChange={(e) => setAzanZuhur(e.target.value)}
                          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                        />
                        <input
                          type="text"
                          value={azanAshar}
                          placeholder="Petugas Ashar (mis. Aldo)"
                          onChange={(e) => setAzanAshar(e.target.value)}
                          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                        />
                        <button
                          type="button"
                          onClick={handleSaveAzanSchedule}
                          className="rounded-lg bg-emerald-600 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-700 cursor-pointer"
                        >
                          + Simpan Jadwal
                        </button>
                      </div>
                      <div className="max-h-52 overflow-y-auto rounded-lg border border-slate-200 bg-white divide-y divide-slate-100">
                        {entries.map(([dt, val]: [string, AzanScheduleEntry]) => (
                          <div key={dt} className="flex items-center justify-between px-3 py-2 text-xs">
                            <span className="font-mono font-bold text-slate-700">{dt}</span>
                            <span className="text-slate-600">
                              Zuhur: <b>{val.zuhur || '-'}</b> · Ashar: <b>{val.ashar || '-'}</b>
                            </span>
                            <button
                              type="button"
                              onClick={() => handleDeleteAzanSchedule(dt)}
                              className="text-red-500 hover:underline cursor-pointer"
                            >
                              Hapus
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                );
              })()}

              {/* 8. CUSTOM SLIDE */}
              {selectedSlide.type === 'custom' && (() => {
                const c = (selectedSlide.content || {}) as Partial<CustomSlideContent>;
                const cards = c.cards || [];
                return (
                  <div className="space-y-4">
                    <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                      <div>
                        <label className="mb-1 block text-xs font-semibold text-slate-700">Layout Slide</label>
                        <select
                          value={c.layout || 'hero-image'}
                          onChange={(e) => patchContent({ layout: e.target.value })}
                          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                        >
                          <option value="hero-image">🖼️ Gambar / Poster Utama + Banner</option>
                          <option value="video-full">🎬 Video Full Screen</option>
                          <option value="split-media">⚡ Split: Teks Kiri + Media Kanan</option>
                          <option value="cards-grid">📊 Grid Kartu Informasi / Statistik</option>
                          <option value="announcement-banner">📢 Pengumuman Teks Besar</option>
                        </select>
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-semibold text-slate-700">Badge / Label</label>
                        <input
                          type="text"
                          value={c.badge || ''}
                          onChange={(e) => patchContent({ badge: e.target.value })}
                          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-semibold text-slate-700">Judul Utama</label>
                        <input
                          type="text"
                          value={c.heading || ''}
                          onChange={(e) => patchContent({ heading: e.target.value })}
                          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-semibold text-slate-700">Sorotan (Highlight)</label>
                        <input
                          type="text"
                          value={c.highlight || ''}
                          onChange={(e) => patchContent({ highlight: e.target.value })}
                          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-700">Isi Teks / Deskripsi</label>
                      <textarea
                        rows={3}
                        value={c.body || ''}
                        onChange={(e) => patchContent({ body: e.target.value })}
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                      />
                    </div>

                    {(c.layout === 'hero-image' || c.layout === 'video-full' || c.layout === 'split-media') && (
                      <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
                        <div className="flex items-center justify-between">
                          <label className="text-xs font-bold uppercase text-slate-700">
                            Media Slide (Gambar atau Video)
                          </label>
                          <select
                            value={c.mediaFit || 'contain'}
                            onChange={(e) => patchContent({ mediaFit: e.target.value })}
                            className="rounded border border-slate-300 bg-white px-2 py-1 text-xs"
                          >
                            <option value="contain">Fit Utuh (Contain)</option>
                            <option value="cover">Penuh Penampang (Cover)</option>
                          </select>
                        </div>
                        <FileUploader
                          category={c.layout === 'video-full' ? 'video' : 'custom'}
                          accept={c.layout === 'video-full' ? 'video/*' : 'image/*,video/*'}
                          value={c.mediaUrl || ''}
                          label={c.heading || selectedSlide.title}
                          buttonText="Upload Media ke Supabase"
                          onUrlChange={(url) => patchContent({ mediaUrl: url })}
                          onUploaded={(res) => patchContent({ mediaUrl: res.fileUrl })}
                        />
                      </div>
                    )}

                    {c.layout === 'cards-grid' && (
                      <div className="rounded-xl border border-slate-200 p-4 space-y-3">
                        <div className="flex items-center justify-between">
                          <h4 className="text-xs font-bold uppercase text-slate-700">
                            Kartu Informasi ({cards.length})
                          </h4>
                          <button
                            type="button"
                            onClick={() =>
                              patchContent({
                                cards: [
                                  ...cards,
                                  {
                                    id: `cc-${Date.now()}`,
                                    icon: '✨',
                                    title: 'Judul Kartu',
                                    value: '100',
                                    description: 'Keterangan singkat',
                                    badgeColor: '#dd6b1d',
                                  },
                                ],
                              })
                            }
                            className="inline-flex items-center gap-1 rounded bg-orange-600 px-2.5 py-1 text-xs font-semibold text-white cursor-pointer"
                          >
                            <Plus className="h-3.5 w-3.5" /> Tambah Kartu
                          </button>
                        </div>
                        {cards.map((card, idx) => (
                          <div key={card.id || idx} className="rounded-lg border border-slate-200 bg-slate-50 p-3 space-y-2">
                            <div className="grid grid-cols-1 gap-2 md:grid-cols-12">
                              <input
                                type="text"
                                value={card.icon}
                                placeholder="Emoji"
                                onChange={(e) => {
                                  const next = [...cards];
                                  next[idx] = { ...card, icon: e.target.value };
                                  patchContent({ cards: next });
                                }}
                                className="md:col-span-2 rounded border border-slate-300 bg-white px-2 py-1.5 text-sm text-center"
                              />
                              <input
                                type="text"
                                value={card.title}
                                placeholder="Judul"
                                onChange={(e) => {
                                  const next = [...cards];
                                  next[idx] = { ...card, title: e.target.value };
                                  patchContent({ cards: next });
                                }}
                                className="md:col-span-4 rounded border border-slate-300 bg-white px-2.5 py-1.5 text-sm font-semibold"
                              />
                              <input
                                type="text"
                                value={card.value}
                                placeholder="Nilai Besar"
                                onChange={(e) => {
                                  const next = [...cards];
                                  next[idx] = { ...card, value: e.target.value };
                                  patchContent({ cards: next });
                                }}
                                className="md:col-span-3 rounded border border-slate-300 bg-white px-2.5 py-1.5 text-sm font-bold"
                              />
                              <input
                                type="color"
                                value={card.badgeColor || '#dd6b1d'}
                                onChange={(e) => {
                                  const next = [...cards];
                                  next[idx] = { ...card, badgeColor: e.target.value };
                                  patchContent({ cards: next });
                                }}
                                className="md:col-span-2 h-9 w-full rounded border cursor-pointer"
                              />
                              <button
                                type="button"
                                onClick={() => patchContent({ cards: cards.filter((_, i) => i !== idx) })}
                                className="md:col-span-1 flex items-center justify-center rounded text-red-500 hover:bg-red-100 cursor-pointer"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </div>
                            <input
                              type="text"
                              value={card.description}
                              placeholder="Deskripsi kartu"
                              onChange={(e) => {
                                const next = [...cards];
                                next[idx] = { ...card, description: e.target.value };
                                patchContent({ cards: next });
                              }}
                              className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                            />
                            <FileUploader
                              category="custom"
                              accept="image/*"
                              value={card.imageUrl || ''}
                              label={card.title}
                              buttonText="Opsional: Upload Gambar Kartu"
                              onUrlChange={(url) => {
                                const next = [...cards];
                                next[idx] = { ...card, imageUrl: url };
                                patchContent({ cards: next });
                              }}
                              onUploaded={(res) => {
                                const next = [...cards];
                                next[idx] = { ...card, imageUrl: res.fileUrl };
                                patchContent({ cards: next });
                              }}
                            />
                          </div>
                        ))}
                      </div>
                    )}

                    <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                      <input
                        type="text"
                        value={c.ctaText || ''}
                        placeholder="Label CTA / Tombol Info"
                        onChange={(e) => patchContent({ ctaText: e.target.value })}
                        className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                      />
                      <input
                        type="text"
                        value={c.ctaUrl || ''}
                        placeholder="URL / Teks Badge Kanan"
                        onChange={(e) => patchContent({ ctaUrl: e.target.value })}
                        className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                      />
                    </div>
                  </div>
                );
              })()}

              {/* OVERRIDE STYLE KHUSUS SLIDE INI */}
              <details className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                <summary className="flex cursor-pointer items-center gap-2 text-xs font-bold uppercase text-slate-700">
                  <Palette className="h-4 w-4 text-orange-600" />
                  Kustomisasi Warna, Border & Ukuran Khusus Slide Ini (Opsional)
                </summary>
                <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-4">
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-slate-600">Warna Aksen</label>
                    <input
                      type="color"
                      value={selectedSlide.styleOverride?.accentColor || bundle.theme.accent}
                      onChange={(e) => patchOverride({ accentColor: e.target.value })}
                      className="h-8 w-full rounded border cursor-pointer"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-slate-600">Warna Border</label>
                    <input
                      type="color"
                      value={selectedSlide.styleOverride?.borderColor || bundle.theme.panelBorderColor}
                      onChange={(e) => patchOverride({ borderColor: e.target.value })}
                      className="h-8 w-full rounded border cursor-pointer"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-slate-600">Tebal Border (px)</label>
                    <input
                      type="number"
                      min={0}
                      max={10}
                      value={selectedSlide.styleOverride?.borderWidth ?? ''}
                      placeholder="Ikuti global"
                      onChange={(e) =>
                        patchOverride({
                          borderWidth: e.target.value === '' ? undefined : Number(e.target.value),
                        })
                      }
                      className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-slate-600">Radius Sudut (px)</label>
                    <input
                      type="number"
                      min={0}
                      max={40}
                      value={selectedSlide.styleOverride?.borderRadius ?? ''}
                      placeholder="Ikuti global"
                      onChange={(e) =>
                        patchOverride({
                          borderRadius: e.target.value === '' ? undefined : Number(e.target.value),
                        })
                      }
                      className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                    />
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => updateLocalSlide({ ...selectedSlide, styleOverride: {} })}
                  className="mt-3 text-xs font-semibold text-orange-700 hover:underline cursor-pointer"
                >
                  Reset override khusus slide ini (gunakan tema global)
                </button>
              </details>
            </div>
          </div>
        ) : (
          <div className="flex h-64 items-center justify-center rounded-2xl border border-dashed border-slate-300 text-slate-500">
            <Layers className="mr-2 h-5 w-5" /> Pilih slide di sebelah kiri
          </div>
        )}
      </div>

      {/* MODAL TAMBAH SLIDE BARU */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl space-y-4">
            <div className="flex items-center gap-2">
              <Sparkles className="h-5 w-5 text-orange-600" />
              <h3 className="text-lg font-bold text-slate-900">Tambah Slide TV Baru</h3>
            </div>
            <div className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Judul Slide</label>
                <input
                  type="text"
                  value={newSlideTitle}
                  onChange={(e) => setNewSlideTitle(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Pilih Template Layout</label>
                <select
                  value={newSlideLayout}
                  onChange={(e) => setNewSlideLayout(e.target.value as CustomSlideContent['layout'])}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="hero-image">🖼️ Gambar / Poster Utama + Banner</option>
                  <option value="video-full">🎬 Video Full Screen</option>
                  <option value="split-media">⚡ Split Teks + Gambar/Video</option>
                  <option value="cards-grid">📊 Grid Kartu Statistik / Informasi</option>
                  <option value="announcement-banner">📢 Pengumuman Teks Besar</option>
                </select>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={handleAddCustomSlide}
                className="rounded-lg bg-orange-600 px-4 py-2 text-xs font-bold text-white hover:bg-orange-700 cursor-pointer"
              >
                {saving ? 'Membuat...' : 'Buat Slide'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
