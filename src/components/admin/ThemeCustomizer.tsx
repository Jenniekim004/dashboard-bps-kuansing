'use client';

import { useState } from 'react';
import {
  Palette,
  RotateCcw,
  Save,
  Sliders,
  Sparkles,
  Square,
  Zap,
} from 'lucide-react';
import type { DashboardBundle, DashboardTheme } from '@/types/dashboard';
import { DEFAULT_THEME, THEME_PRESETS } from '@/lib/defaults';

interface ThemeCustomizerProps {
  bundle: DashboardBundle;
  onBundleChange: (next: DashboardBundle) => void;
  onNotify: (msg: string, type?: 'ok' | 'err') => void;
}

export function ThemeCustomizer({ bundle, onBundleChange, onNotify }: ThemeCustomizerProps) {
  const [saving, setSaving] = useState(false);
  const t = bundle.theme;

  const patchTheme = (partial: Partial<DashboardTheme>) => {
    onBundleChange({
      ...bundle,
      theme: {
        ...t,
        ...partial,
        presetId: partial.presetId ?? 'custom',
      },
    });
  };

  const patchSection = (
    key: keyof DashboardTheme['sections'],
    field: 'name' | 'bg' | 'text',
    value: string
  ) => {
    onBundleChange({
      ...bundle,
      theme: {
        ...t,
        sections: {
          ...t.sections,
          [key]: { ...t.sections[key], [field]: value },
        },
      },
    });
  };

  const applyPreset = (presetId: string) => {
    const found = THEME_PRESETS.find((p) => p.id === presetId);
    if (!found) return;
    onBundleChange({
      ...bundle,
      theme: { ...t, ...found.patch, presetId: found.id },
    });
  };

  const resetDefault = () => {
    onBundleChange({
      ...bundle,
      theme: structuredClone(DEFAULT_THEME),
    });
    onNotify('Tema dikembalikan ke bawaan BPS Kuansing (klik Simpan untuk menerapkan).');
  };

  const saveTheme = async () => {
    setSaving(true);
    try {
      const res = await fetch('/api/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ theme: bundle.theme, playback: bundle.playback }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Gagal menyimpan tampilan');
      onBundleChange(json.bundle);
      onNotify('Tampilan, warna, ukuran, & border berhasil disimpan! TV akan langsung terbarui.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Gagal menyimpan tema', 'err');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* LIVE MINI PREVIEW STICKY */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Palette className="h-5 w-5 text-orange-600" />
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Studio Desain TV — Warna, Ukuran, Border & Animasi
              </h2>
              <p className="text-xs text-slate-500">
                Pratinjau langsung di bawah akan menyesuaikan setiap perubahan Anda secara real-time
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={resetDefault}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" /> Reset Default
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={saveTheme}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-emerald-700 cursor-pointer"
            >
              <Save className="h-4 w-4" />
              {saving ? 'Menyimpan...' : 'Simpan Desain ke TV'}
            </button>
          </div>
        </div>

        {/* MINI TV PREVIEW BOX */}
        <div
          className="overflow-hidden rounded-xl border border-slate-300 shadow-inner transition-all"
          style={{
            background: `linear-gradient(135deg, ${t.bgStart} 0%, ${t.bgMid} 50%, ${t.bgEnd} 100%)`,
            color: t.textPrimary,
          }}
        >
          {/* Preview Header */}
          <div
            className="flex items-center justify-between px-4 py-2.5"
            style={{
              background: `linear-gradient(100deg, ${t.headerStart} 0%, ${t.headerMid} 50%, ${t.headerEnd} 100%)`,
              color: t.headerText,
            }}
          >
            <div className="flex items-center gap-3">
              <div
                className="flex items-center justify-center bg-white font-black text-xs text-slate-800 shadow"
                style={{
                  width: `${Math.round(t.logoSizeRem * 12)}px`,
                  height: `${Math.round(t.logoSizeRem * 12)}px`,
                  borderRadius: `${t.badgeBorderRadius}px`,
                }}
              >
                BPS
              </div>
              <div>
                <div className="text-[10px] font-bold tracking-wider opacity-90">
                  {bundle.identity.agencyName}
                </div>
                <div
                  className="font-extrabold leading-tight"
                  style={{ fontSize: `${Math.round(14 * t.headerTitleScale)}px` }}
                >
                  {bundle.identity.dashboardTitle}
                </div>
              </div>
            </div>
            <div
              className="font-mono font-bold"
              style={{ fontSize: `${Math.round(18 * t.clockScale)}px` }}
            >
              10:30:45
            </div>
          </div>

          {/* Preview Body */}
          <div
            className="grid grid-cols-1 gap-3 p-4 md:grid-cols-3"
            style={{ gap: `${t.cardGapRem * 12}px` }}
          >
            {[0, 1, 2].map((i) => (
              <div
                key={i}
                className="p-3 transition-all"
                style={{
                  background: t.liquidGlass
                    ? `linear-gradient(160deg, ${t.panelBg}, ${t.panelBgEnd})`
                    : t.panelBg,
                  opacity: t.panelOpacity,
                  borderWidth: `${t.panelBorderWidth}px`,
                  borderStyle: t.panelBorderStyle,
                  borderColor: t.panelBorderColor,
                  borderRadius: `${t.panelBorderRadius}px`,
                  boxShadow:
                    t.shadowIntensity === 'none'
                      ? 'none'
                      : t.shadowIntensity === 'soft'
                      ? '0 4px 10px rgba(0,0,0,0.08)'
                      : t.shadowIntensity === 'strong'
                      ? '0 14px 28px rgba(0,0,0,0.22)'
                      : '0 8px 18px rgba(0,0,0,0.12)',
                }}
              >
                <div className="text-xs font-extrabold" style={{ color: t.textPrimary }}>
                  {i === 0 ? 'Contoh Kartu Panel' : i === 1 ? 'Pratinjau Border Media' : 'Banner & Seksi'}
                </div>
                <p className="mt-1 text-[11px]" style={{ color: t.textMuted }}>
                  Font scale {t.fontScale}x · Radius {t.panelBorderRadius}px · Border {t.panelBorderWidth}px {t.panelBorderStyle}
                </p>
                {i === 1 && (
                  <div
                    className="mt-2 h-10 w-full flex items-center justify-center text-[11px] font-bold"
                    style={{
                      background: t.bgMid,
                      borderWidth: `${t.mediaBorderWidth}px`,
                      borderStyle: t.panelBorderStyle === 'none' ? 'solid' : t.panelBorderStyle,
                      borderColor: t.mediaBorderColor,
                      borderRadius: `${t.mediaBorderRadius}px`,
                      boxShadow: t.neonBorderEnabled && t.neonShowGlow ? `0 0 14px ${t.accent}` : 'none',
                    }}
                  >
                    Bingkai Foto / Video {t.neonBorderEnabled ? '✨ Neon ON' : ''}
                  </div>
                )}
                {i === 2 && (
                  <div className="mt-2 flex flex-wrap gap-1">
                    {Object.entries(t.sections).map(([k, s]) => (
                      <span
                        key={k}
                        className="rounded px-1.5 py-0.5 text-[10px] font-bold"
                        style={{ background: s.bg, color: s.text }}
                      >
                        {s.name}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* PRESET TEMA CEPAT */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-3">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-orange-600" />
          <h3 className="text-sm font-bold text-slate-900">Preset Tema Instan</h3>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {THEME_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => applyPreset(preset.id)}
              className={`rounded-xl border p-3 text-left transition cursor-pointer ${
                t.presetId === preset.id
                  ? 'border-orange-500 bg-orange-50 ring-2 ring-orange-200'
                  : 'border-slate-200 bg-white hover:border-orange-300'
              }`}
            >
              <div className="flex gap-1.5 mb-2">
                {preset.swatch.map((sw, i) => (
                  <span
                    key={i}
                    className="h-5 w-5 rounded-full border border-black/15"
                    style={{ background: sw }}
                  />
                ))}
              </div>
              <div className="text-xs font-bold text-slate-800">{preset.name}</div>
              <div className="mt-0.5 text-[11px] text-slate-500">{preset.desc}</div>
            </button>
          ))}
        </div>
      </div>

      {/* WARNA UTAMA & SEKSI */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
          <h3 className="text-sm font-bold text-slate-900">🎨 Pengaturan Warna Tampilan</h3>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {(
              [
                ['accent', 'Aksen Utama'],
                ['accentDark', 'Aksen Gelap'],
                ['bgStart', 'BG Gradien 1'],
                ['bgMid', 'BG Gradien 2'],
                ['bgEnd', 'BG Gradien 3'],
                ['headerStart', 'Header 1'],
                ['headerMid', 'Header 2'],
                ['headerEnd', 'Header 3'],
                ['headerText', 'Teks Header'],
                ['panelBg', 'Panel Kartu 1'],
                ['panelBgEnd', 'Panel Kartu 2'],
                ['textPrimary', 'Teks Utama'],
                ['textMuted', 'Teks Sekunder'],
                ['lineColor', 'Garis Tabel'],
                ['bannerStart', 'Banner PST 1'],
                ['bannerEnd', 'Banner PST 2'],
                ['footerBg', 'Latar Footer'],
              ] as Array<[keyof DashboardTheme, string]>
            ).map(([field, label]) => (
              <label key={field} className="flex items-center gap-2 rounded-lg border border-slate-200 p-2 text-xs">
                <input
                  type="color"
                  value={String(t[field])}
                  onChange={(e) => patchTheme({ [field]: e.target.value })}
                  className="h-7 w-9 shrink-0 rounded border cursor-pointer"
                />
                <span className="font-medium text-slate-700 leading-tight">{label}</span>
              </label>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-5 pt-2 text-xs font-semibold text-slate-700">
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={t.liquidGlass}
                onChange={(e) => patchTheme({ liquidGlass: e.target.checked })}
                className="h-4 w-4 accent-orange-600"
              />
              Efek Liquid Glass
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={t.showBgBlobs}
                onChange={(e) => patchTheme({ showBgBlobs: e.target.checked })}
                className="h-4 w-4 accent-orange-600"
              />
              Ornamen Latar Belakang (Blobs)
            </label>
            <div className="flex items-center gap-2 flex-1 min-w-[180px]">
              <span>Opasitas Panel: {Math.round(t.panelOpacity * 100)}%</span>
              <input
                type="range"
                min={0.4}
                max={1}
                step={0.02}
                value={t.panelOpacity}
                onChange={(e) => patchTheme({ panelOpacity: Number(e.target.value) })}
                className="flex-1 accent-orange-600"
              />
            </div>
          </div>
        </div>

        {/* WARNA 6 SEKSI MATRIKS */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
          <h3 className="text-sm font-bold text-slate-900">📊 Warna & Nama 6 Seksi Matriks</h3>
          <div className="space-y-2.5">
            {(Object.keys(t.sections) as Array<keyof DashboardTheme['sections']>).map((key) => {
              const sec = t.sections[key];
              return (
                <div key={key} className="grid grid-cols-12 items-center gap-2 rounded-xl border border-slate-200 bg-slate-50/70 p-2.5">
                  <span className="col-span-1 text-center font-mono text-xs font-bold uppercase text-slate-500">
                    {key}
                  </span>
                  <input
                    type="text"
                    value={sec.name}
                    onChange={(e) => patchSection(key, 'name', e.target.value)}
                    className="col-span-5 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold"
                  />
                  <label className="col-span-3 flex items-center gap-1.5 text-[11px] text-slate-600">
                    BG
                    <input
                      type="color"
                      value={sec.bg}
                      onChange={(e) => patchSection(key, 'bg', e.target.value)}
                      className="h-7 w-full rounded border cursor-pointer"
                    />
                  </label>
                  <label className="col-span-3 flex items-center gap-1.5 text-[11px] text-slate-600">
                    Teks
                    <input
                      type="color"
                      value={sec.text}
                      onChange={(e) => patchSection(key, 'text', e.target.value)}
                      className="h-7 w-full rounded border cursor-pointer"
                    />
                  </label>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* UKURAN & BORDER & ANIMASI */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* UKURAN */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
          <div className="flex items-center gap-2">
            <Sliders className="h-4 w-4 text-orange-600" />
            <h3 className="text-sm font-bold text-slate-900">📐 Ukuran & Tata Letak TV</h3>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {(
              [
                ['fontScale', 'Skala Font Global TV', 0.75, 1.35, 0.05, 'x'],
                ['headerTitleScale', 'Ukuran Judul Header', 0.75, 1.4, 0.05, 'x'],
                ['clockScale', 'Ukuran Jam Digital', 0.75, 1.4, 0.05, 'x'],
                ['logoSizeRem', 'Ukuran Logo BPS', 2.0, 4.5, 0.1, 'rem'],
                ['avatarSizeRem', 'Ukuran Foto Kepala', 2.0, 4.5, 0.1, 'rem'],
                ['matrixRowHeightRem', 'Tinggi Baris Matriks', 1.8, 3.5, 0.06, 'rem'],
                ['matrixNameColRem', 'Lebar Kolom Nama', 11, 22, 0.5, 'rem'],
                ['slidePaddingRem', 'Padding Slide', 0.2, 2.0, 0.05, 'rem'],
                ['cardGapRem', 'Jarak Antar Kartu', 0.4, 2.0, 0.1, 'rem'],
                ['footerHeightRem', 'Tinggi Footer Ticker', 1.8, 3.5, 0.1, 'rem'],
              ] as Array<[keyof DashboardTheme, string, number, number, number, string]>
            ).map(([field, label, min, max, step, unit]) => (
              <div key={field} className="rounded-lg border border-slate-100 bg-slate-50/70 p-2.5">
                <div className="flex justify-between text-xs font-semibold text-slate-700 mb-1">
                  <span>{label}</span>
                  <span className="text-orange-700 font-mono">
                    {Number(t[field]).toFixed(2).replace(/\.00$/, '')}
                    {unit}
                  </span>
                </div>
                <input
                  type="range"
                  min={min}
                  max={max}
                  step={step}
                  value={Number(t[field])}
                  onChange={(e) => patchTheme({ [field]: Number(e.target.value) })}
                  className="w-full accent-orange-600"
                />
              </div>
            ))}
          </div>
        </div>

        {/* BORDER, NEON & ANIMASI */}
        <div className="space-y-6">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
            <div className="flex items-center gap-2">
              <Square className="h-4 w-4 text-orange-600" />
              <h3 className="text-sm font-bold text-slate-900">🖼️ Border, Sudut (Radius) & Bayangan</h3>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Tebal Border Panel ({t.panelBorderWidth}px)
                </label>
                <input
                  type="range"
                  min={0}
                  max={6}
                  step={0.5}
                  value={t.panelBorderWidth}
                  onChange={(e) => patchTheme({ panelBorderWidth: Number(e.target.value) })}
                  className="w-full accent-orange-600"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Radius Sudut Panel ({t.panelBorderRadius}px)
                </label>
                <input
                  type="range"
                  min={0}
                  max={32}
                  step={1}
                  value={t.panelBorderRadius}
                  onChange={(e) => patchTheme({ panelBorderRadius: Number(e.target.value) })}
                  className="w-full accent-orange-600"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Gaya Garis Border</label>
                <select
                  value={t.panelBorderStyle}
                  onChange={(e) =>
                    patchTheme({ panelBorderStyle: e.target.value as DashboardTheme['panelBorderStyle'] })
                  }
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold"
                >
                  <option value="solid">Solid (Lurus)</option>
                  <option value="dashed">Dashed (Putus-putus)</option>
                  <option value="dotted">Dotted (Titik)</option>
                  <option value="double">Double (Garis Ganda)</option>
                  <option value="none">Tanpa Border</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Intensitas Bayangan</label>
                <select
                  value={t.shadowIntensity}
                  onChange={(e) =>
                    patchTheme({ shadowIntensity: e.target.value as DashboardTheme['shadowIntensity'] })
                  }
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold"
                >
                  <option value="none">Tanpa Bayangan</option>
                  <option value="soft">Halus (Soft)</option>
                  <option value="medium">Sedang (Default)</option>
                  <option value="strong">Tegas (Strong)</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Tebal Border Media ({t.mediaBorderWidth}px)
                </label>
                <input
                  type="range"
                  min={0}
                  max={8}
                  step={0.5}
                  value={t.mediaBorderWidth}
                  onChange={(e) => patchTheme({ mediaBorderWidth: Number(e.target.value) })}
                  className="w-full accent-orange-600"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Radius Foto/Video ({t.mediaBorderRadius}px)
                </label>
                <input
                  type="range"
                  min={0}
                  max={32}
                  step={1}
                  value={t.mediaBorderRadius}
                  onChange={(e) => patchTheme({ mediaBorderRadius: Number(e.target.value) })}
                  className="w-full accent-orange-600"
                />
              </div>
              <label className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                <input
                  type="color"
                  value={t.panelBorderColor}
                  onChange={(e) => patchTheme({ panelBorderColor: e.target.value })}
                  className="h-8 w-10 rounded border cursor-pointer"
                />
                Warna Border Panel
              </label>
              <label className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                <input
                  type="color"
                  value={t.mediaBorderColor}
                  onChange={(e) => patchTheme({ mediaBorderColor: e.target.value })}
                  className="h-8 w-10 rounded border cursor-pointer"
                />
                Warna Border Media
              </label>
            </div>

            {/* NEON SVG */}
            <div className="border-t border-slate-200 pt-3 space-y-2.5">
              <div className="text-xs font-bold uppercase text-slate-700">
                ⚡ Border SVG Neon Berjalan (Infografis & Azan)
              </div>
              <div className="flex flex-wrap gap-4 text-xs font-semibold text-slate-700">
                <label className="flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={t.neonBorderEnabled}
                    onChange={(e) => patchTheme({ neonBorderEnabled: e.target.checked })}
                    className="h-4 w-4 accent-orange-600"
                  />
                  Aktifkan Border Neon
                </label>
                <label className="flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={t.neonShowCornerRing}
                    onChange={(e) => patchTheme({ neonShowCornerRing: e.target.checked })}
                    className="h-4 w-4 accent-orange-600"
                  />
                  Cincin Sudut Kanan Atas
                </label>
                <label className="flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={t.neonShowGlow}
                    onChange={(e) => patchTheme({ neonShowGlow: e.target.checked })}
                    className="h-4 w-4 accent-orange-600"
                  />
                  Aura Glow Belakang
                </label>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] font-semibold text-slate-600">
                    Tebal Garis Neon ({t.neonStrokeWidth}px)
                  </label>
                  <input
                    type="range"
                    min={1}
                    max={8}
                    step={0.5}
                    value={t.neonStrokeWidth}
                    onChange={(e) => patchTheme({ neonStrokeWidth: Number(e.target.value) })}
                    className="w-full accent-orange-600"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-semibold text-slate-600">
                    Kecepatan Neon ({t.neonSpeedSec} dtk)
                  </label>
                  <input
                    type="range"
                    min={3}
                    max={15}
                    step={1}
                    value={t.neonSpeedSec}
                    onChange={(e) => patchTheme({ neonSpeedSec: Number(e.target.value) })}
                    className="w-full accent-orange-600"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* ANIMASI & PERFORMA SMART TV */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-3">
            <div className="flex items-center gap-2">
              <Zap className="h-4 w-4 text-orange-600" />
              <h3 className="text-sm font-bold text-slate-900">✨ Animasi & Performa Smart TV</h3>
            </div>
            <div className="flex flex-wrap gap-4 text-xs font-semibold text-slate-700">
              <label className="flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={t.headerFloatAnim}
                  onChange={(e) => patchTheme({ headerFloatAnim: e.target.checked })}
                  className="h-4 w-4 accent-orange-600"
                />
                Animasi Logo Melayang + Kilau
              </label>
              <label className="flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={t.headerLoudAnim}
                  onChange={(e) => patchTheme({ headerLoudAnim: e.target.checked })}
                  className="h-4 w-4 accent-orange-600"
                />
                Animasi Teks Header Bergetar (Loud)
              </label>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Transisi Pindah Slide</label>
                <select
                  value={t.slideTransition}
                  onChange={(e) =>
                    patchTheme({ slideTransition: e.target.value as DashboardTheme['slideTransition'] })
                  }
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold"
                >
                  <option value="slide-up">Naik Halus (Slide Up)</option>
                  <option value="fade">Fade (Pudar)</option>
                  <option value="zoom">Zoom In</option>
                  <option value="slide-left">Geser Samping</option>
                  <option value="none">Tanpa Transisi</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Target FPS Smart TV</label>
                <select
                  value={t.frameMs}
                  onChange={(e) => patchTheme({ frameMs: Number(e.target.value) })}
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold"
                >
                  <option value={33}>30 FPS (Ringan Smart TV 24 Jam)</option>
                  <option value={16}>60 FPS (Sangat Mulus / PC)</option>
                </select>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
