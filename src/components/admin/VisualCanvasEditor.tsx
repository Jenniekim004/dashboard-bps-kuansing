'use client';

import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Check,
  Eye,
  EyeOff,
  Image as ImageIcon,
  LayoutGrid,
  Loader2,
  Maximize2,
  Minimize2,
  MousePointerClick,
  Move,
  Plus,
  RotateCcw,
  Save,
  Sparkles,
  Trash2,
  Type,
  Upload,
} from 'lucide-react';
import type {
  CanvasOverlayItem,
  CustomSlideContent,
  DashboardBundle,
  DashboardTheme,
  InfografisCardItem,
  InfografisSlideContent,
  PosterCardItem,
  PosterSlideContent,
  ProfilSlideContent,
  SlideConfig,
  VideoPlaylistItem,
  VideoSlideContent,
} from '@/types/dashboard';
import { DEFAULT_THEME, THEME_PRESETS } from '@/lib/defaults';
import { DEFAULT_DATA_BULAN, BULAN_NAMA } from '@/lib/fallback-matrix';
import { buildThemeCssVars } from '@/lib/theme-vars';
import { uploadMediaFile } from '@/lib/upload-client';
import { NeonFrameSvg } from '@/components/tv/NeonFrameSvg';

interface VisualCanvasEditorProps {
  bundle: DashboardBundle;
  onBundleChange: (next: DashboardBundle) => void;
  onNotify: (msg: string, type?: 'ok' | 'err') => void;
}

type SelectedTarget =
  | { kind: 'canvas' }
  | { kind: 'header' }
  | { kind: 'logo' }
  | { kind: 'header-title' }
  | { kind: 'months' }
  | { kind: 'clock' }
  | { kind: 'kepala-bar' }
  | { kind: 'kepala-photo' }
  | { kind: 'footer' }
  | { kind: 'matrix-table' }
  | { kind: 'matrix-section'; secKey: keyof DashboardTheme['sections'] }
  | { kind: 'agenda-stats' }
  | { kind: 'profil-metric'; index: number }
  | { kind: 'profil-service'; index: number }
  | { kind: 'profil-banner' }
  | { kind: 'infografis-card'; index: number }
  | { kind: 'poster-item'; index: number }
  | { kind: 'video-item'; index: number }
  | { kind: 'azan-card'; prayer: 'zuhur' | 'ashar' }
  | { kind: 'custom-body' }
  | { kind: 'overlay'; scope: 'slide' | 'global'; id: string };

const SWATCH_COLORS = [
  '#f97316',
  '#dd6b1d',
  '#0284c7',
  '#0072bc',
  '#16a34a',
  '#059669',
  '#dc2626',
  '#9333ea',
  '#eab308',
  '#0f172a',
  '#ffffff',
];

const HEADER_GRADIENTS = [
  { name: 'Oranye BPS', start: '#f97316', mid: '#ea580c', end: '#c2410c' },
  { name: 'Biru BPS', start: '#0284c7', mid: '#0072bc', end: '#0f294a' },
  { name: 'Hijau Riau', start: '#10b981', mid: '#059669', end: '#047857' },
  { name: 'Emas Marun', start: '#b45309', mid: '#991b1b', end: '#7f1d1d' },
  { name: 'Ungu Elegan', start: '#8b5cf6', mid: '#7c3aed', end: '#4c1d95' },
  { name: 'Gelap TV', start: '#1e293b', mid: '#0f172a', end: '#020617' },
];

const CANVAS_BASE_W = 1560;
const CANVAS_BASE_H = 877.5;

const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));
const round2 = (v: number) => Math.round(v * 100) / 100;

export function VisualCanvasEditor({
  bundle,
  onBundleChange,
  onNotify,
}: VisualCanvasEditorProps) {
  const slides = useMemo(
    () => [...bundle.slides].sort((a, b) => a.sortOrder - b.sortOrder),
    [bundle.slides]
  );

  const [activeSlideId, setActiveSlideId] = useState<string>(slides[0]?.id || '');
  const [selected, setSelected] = useState<SelectedTarget>({ kind: 'canvas' });
  const [posterPreviewIdx, setPosterPreviewIdx] = useState(0);
  const [videoPreviewIdx, setVideoPreviewIdx] = useState(0);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [dirtySlides, setDirtySlides] = useState<Record<string, boolean>>({});
  const [dirtySettings, setDirtySettings] = useState(false);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const [stageScale, setStageScale] = useState(0.62);

  // Hidden file input for 1-click upload
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const uploadHandlerRef = useRef<((file: File) => Promise<void>) | null>(null);
  const [fileAccept, setFileAccept] = useState('image/*');

  const activeSlide = slides.find((s) => s.id === activeSlideId) || slides[0];
  const theme = bundle.theme;
  const themeVars = useMemo(() => buildThemeCssVars(theme), [theme]);

  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const update = () => {
      const w = el.clientWidth;
      if (w > 0) setStageScale(w / CANVAS_BASE_W);
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  /* ========== STATE MUTATION HELPERS ========== */
  const patchTheme = (partial: Partial<DashboardTheme>) => {
    setDirtySettings(true);
    onBundleChange({
      ...bundle,
      theme: { ...theme, ...partial, presetId: partial.presetId ?? 'custom' },
    });
  };

  const patchIdentity = (partial: Partial<DashboardBundle['identity']>) => {
    setDirtySettings(true);
    onBundleChange({
      ...bundle,
      identity: { ...bundle.identity, ...partial },
    });
  };

  const patchPlayback = (partial: Partial<DashboardBundle['playback']>) => {
    setDirtySettings(true);
    onBundleChange({
      ...bundle,
      playback: { ...bundle.playback, ...partial },
    });
  };

  const updateSlide = (slide: SlideConfig) => {
    setDirtySlides((prev) => ({ ...prev, [slide.id]: true }));
    onBundleChange({
      ...bundle,
      slides: bundle.slides.map((s) => (s.id === slide.id ? slide : s)),
    });
  };

  const patchActiveSlideContent = (partial: Record<string, unknown>) => {
    if (!activeSlide) return;
    updateSlide({
      ...activeSlide,
      content: { ...(activeSlide.content as Record<string, unknown>), ...partial },
    });
  };

  const patchActiveSlideOverride = (partial: Record<string, unknown>) => {
    if (!activeSlide) return;
    updateSlide({
      ...activeSlide,
      styleOverride: { ...(activeSlide.styleOverride || {}), ...partial },
    });
  };

  const triggerFileUpload = (accept: string, handler: (file: File) => Promise<void>) => {
    setFileAccept(accept);
    uploadHandlerRef.current = handler;
    setTimeout(() => fileInputRef.current?.click(), 10);
  };

  const handleFilePicked = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !uploadHandlerRef.current) return;
    setUploading(true);
    try {
      await uploadHandlerRef.current(file);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Gagal mengunggah file', 'err');
    } finally {
      setUploading(false);
    }
  };

  /* ========== OVERLAY HELPERS (DRAG & RESIZE) ========== */
  const getOverlays = (scope: 'slide' | 'global'): CanvasOverlayItem[] => {
    if (scope === 'global') return theme.globalOverlays || [];
    return activeSlide?.styleOverride?.overlays || [];
  };

  const setOverlays = (scope: 'slide' | 'global', items: CanvasOverlayItem[]) => {
    if (scope === 'global') {
      patchTheme({ globalOverlays: items });
    } else if (activeSlide) {
      patchActiveSlideOverride({ overlays: items });
    }
  };

  const updateOverlay = (
    scope: 'slide' | 'global',
    id: string,
    patch: Partial<CanvasOverlayItem>
  ) => {
    const list = getOverlays(scope).map((it) => (it.id === id ? { ...it, ...patch } : it));
    setOverlays(scope, list);
  };

  const deleteOverlay = (scope: 'slide' | 'global', id: string) => {
    setOverlays(
      scope,
      getOverlays(scope).filter((it) => it.id !== id)
    );
    setSelected({ kind: 'canvas' });
    onNotify('Elemen dihapus dari layar (klik Simpan untuk menerapkan ke TV).');
  };

  const addTextOverlay = (scope: 'slide' | 'global') => {
    const item: CanvasOverlayItem = {
      id: `ov-${Date.now()}`,
      kind: 'badge',
      x: 34,
      y: 22,
      w: 32,
      h: 12,
      text: '📢 INFO BPS KUANSING',
      bgColor: theme.accent,
      textColor: '#ffffff',
      borderColor: '#ffffff',
      borderWidth: 2,
      borderRadius: 16,
      fontSizeRem: 1.4,
      opacity: 1,
      shadow: true,
    };
    setOverlays(scope, [...getOverlays(scope), item]);
    setSelected({ kind: 'overlay', scope, id: item.id });
    onNotify('Teks melayang ditambahkan! Tarik untuk geser atau klik − / + untuk ubah ukuran.');
  };

  const addPhotoOverlay = (scope: 'slide' | 'global') => {
    triggerFileUpload('image/*', async (file) => {
      const res = await uploadMediaFile({
        file,
        category: 'custom',
        label: file.name.replace(/\.[^.]+$/, ''),
        title: file.name.replace(/\.[^.]+$/, ''),
      });
      const item: CanvasOverlayItem = {
        id: `ov-${Date.now()}`,
        kind: 'image',
        x: 32,
        y: 20,
        w: 32,
        h: 36,
        src: res.fileUrl,
        bgColor: '#ffffff',
        borderColor: '#ffffff',
        borderWidth: 3,
        borderRadius: 16,
        opacity: 1,
        shadow: true,
        fit: 'contain',
      };
      setOverlays(scope, [...getOverlays(scope), item]);
      setSelected({ kind: 'overlay', scope, id: item.id });
      onNotify('Foto ditambahkan ke layar! Tarik untuk geser & tarik pojok kanan bawah untuk ubah ukuran.');
    });
  };

  const startDragOverlay = (
    e: React.PointerEvent,
    scope: 'slide' | 'global',
    item: CanvasOverlayItem,
    mode: 'move' | 'resize'
  ) => {
    e.stopPropagation();
    e.preventDefault();
    setSelected({ kind: 'overlay', scope, id: item.id });
    const rect = stageRef.current?.getBoundingClientRect();
    if (!rect) return;

    const startClientX = e.clientX;
    const startClientY = e.clientY;
    const origX = item.x;
    const origY = item.y;
    const origW = item.w;
    const origH = item.h;

    const onMove = (ev: PointerEvent) => {
      const dxPct = ((ev.clientX - startClientX) / rect.width) * 100;
      const dyPct = ((ev.clientY - startClientY) / rect.height) * 100;
      if (mode === 'move') {
        const nx = round2(clamp(origX + dxPct, 0, 100 - origW));
        const ny = round2(clamp(origY + dyPct, 0, 100 - origH));
        updateOverlay(scope, item.id, { x: nx, y: ny });
      } else {
        const nw = round2(clamp(origW + dxPct, 6, 100 - origX));
        const nh = round2(clamp(origH + dyPct, 6, 100 - origY));
        updateOverlay(scope, item.id, { w: nw, h: nh });
      }
    };

    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  /* ========== HEADER ORDER SHIFT ========== */
  const moveHeaderBlock = (block: 'brand' | 'months' | 'clock', dir: -1 | 1) => {
    const order = [...(theme.headerOrder || ['brand', 'months', 'clock'])];
    const idx = order.indexOf(block);
    const target = idx + dir;
    if (idx < 0 || target < 0 || target >= order.length) return;
    [order[idx], order[target]] = [order[target], order[idx]];
    patchTheme({ headerOrder: order });
  };

  /* ========== SAVE ALL CHANGES TO SUPABASE ========== */
  const handleSaveAll = async () => {
    setSaving(true);
    try {
      if (dirtySettings || Object.keys(dirtySlides).length === 0) {
        const res = await fetch('/api/settings', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            identity: bundle.identity,
            theme: bundle.theme,
            playback: bundle.playback,
          }),
        });
        const json = await res.json();
        if (!res.ok) throw new Error(json.error || 'Gagal menyimpan tema & tampilan');
      }

      const idsToSave = Object.keys(dirtySlides).filter((k) => dirtySlides[k]);
      for (const sid of idsToSave) {
        const s = bundle.slides.find((x) => x.id === sid);
        if (!s) continue;
        const res = await fetch(`/api/slides/${encodeURIComponent(s.id)}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(s),
        });
        const json = await res.json();
        if (!res.ok) throw new Error(json.error || `Gagal menyimpan slide ${s.title}`);
      }

      setDirtySettings(false);
      setDirtySlides({});
      onNotify('✅ Semua perubahan tampilan & posisi tersimpan ke Firebase! Layar TV langsung berubah.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Gagal menyimpan perubahan', 'err');
    } finally {
      setSaving(false);
    }
  };

  /* ========== RENDER CONTEXTUAL CLICK TOOLBAR ========== */
  const isDirty = dirtySettings || Object.values(dirtySlides).some(Boolean);

  const btnSm =
    'inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-700 hover:bg-orange-50 hover:border-orange-300 active:scale-95 transition cursor-pointer';
  const btnDanger =
    'inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1.5 text-xs font-bold text-red-700 hover:bg-red-100 active:scale-95 transition cursor-pointer';
  const btnPrimary =
    'inline-flex items-center gap-1 rounded-lg bg-orange-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-orange-700 active:scale-95 transition cursor-pointer';

  const renderSelectedToolbar = () => {
    /* 1. HEADER */
    if (selected.kind === 'header') {
      return (
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-lg bg-blue-600 px-2.5 py-1 text-xs font-extrabold text-white">
            Header Atas
          </span>
          <div className="flex items-center gap-1">
            <span className="text-[11px] font-semibold text-slate-500">Tinggi:</span>
            <button
              type="button"
              className={btnSm}
              onClick={() => patchTheme({ headerPaddingY: round2(clamp((theme.headerPaddingY ?? 0.62) - 0.12, 0.2, 1.5)) })}
            >
              <Minimize2 className="h-3.5 w-3.5" /> −
            </button>
            <button
              type="button"
              className={btnSm}
              onClick={() => patchTheme({ headerPaddingY: round2(clamp((theme.headerPaddingY ?? 0.62) + 0.12, 0.2, 1.5)) })}
            >
              <Maximize2 className="h-3.5 w-3.5" /> +
            </button>
          </div>
          <div className="flex items-center gap-1">
            <span className="text-[11px] font-semibold text-slate-500">Warna:</span>
            {HEADER_GRADIENTS.map((g) => (
              <button
                key={g.name}
                type="button"
                title={g.name}
                onClick={() =>
                  patchTheme({ headerStart: g.start, headerMid: g.mid, headerEnd: g.end })
                }
                className="h-6 w-6 rounded-full border-2 border-white shadow ring-1 ring-slate-300 hover:scale-110 transition cursor-pointer"
                style={{ background: `linear-gradient(135deg, ${g.start}, ${g.end})` }}
              />
            ))}
          </div>
          <button
            type="button"
            className={btnSm}
            onClick={() => patchTheme({ headerFloatAnim: !theme.headerFloatAnim })}
          >
            <Sparkles className="h-3.5 w-3.5 text-orange-600" />
            Melayang: {theme.headerFloatAnim ? 'ON' : 'OFF'}
          </button>
          <button
            type="button"
            className={btnSm}
            onClick={() => patchTheme({ headerLoudAnim: !theme.headerLoudAnim })}
          >
            Teks Getar: {theme.headerLoudAnim ? 'ON' : 'OFF'}
          </button>
          <button
            type="button"
            className={btnDanger}
            onClick={() => {
              patchTheme({ showHeader: false });
              setSelected({ kind: 'canvas' });
            }}
          >
            <EyeOff className="h-3.5 w-3.5" /> Sembunyikan Header
          </button>
        </div>
      );
    }

    /* 2. LOGO BPS */
    if (selected.kind === 'logo') {
      return (
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-lg bg-blue-600 px-2.5 py-1 text-xs font-extrabold text-white">
            Logo BPS ({theme.logoSizeRem.toFixed(1)}rem)
          </span>
          <button
            type="button"
            className={btnSm}
            onClick={() => patchTheme({ logoSizeRem: round2(clamp(theme.logoSizeRem - 0.3, 1.6, 5.5)) })}
          >
            − Perkecil
          </button>
          <button
            type="button"
            className={btnSm}
            onClick={() => patchTheme({ logoSizeRem: round2(clamp(theme.logoSizeRem + 0.3, 1.6, 5.5)) })}
          >
            + Perbesar
          </button>
          <div className="flex items-center gap-1">
            {[
              { l: 'S', v: 2.2 },
              { l: 'M', v: 2.9 },
              { l: 'L', v: 3.8 },
              { l: 'XL', v: 4.6 },
            ].map((p) => (
              <button
                key={p.l}
                type="button"
                className={btnSm}
                onClick={() => patchTheme({ logoSizeRem: p.v })}
              >
                {p.l}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-1">
            <span className="text-[11px] font-semibold text-slate-500">Sudut:</span>
            <button type="button" className={btnSm} onClick={() => patchTheme({ badgeBorderRadius: 4 })}>
              Kotak
            </button>
            <button type="button" className={btnSm} onClick={() => patchTheme({ badgeBorderRadius: 14 })}>
              Bulat
            </button>
            <button type="button" className={btnSm} onClick={() => patchTheme({ badgeBorderRadius: 50 })}>
              Lingkaran
            </button>
          </div>
          <button
            type="button"
            className={btnPrimary}
            onClick={() =>
              triggerFileUpload('image/*', async (file) => {
                const res = await uploadMediaFile({ file, category: 'logo', label: 'Logo BPS' });
                patchIdentity({ logoUrl: res.fileUrl });
                onNotify('Logo BPS berhasil diganti! Klik Simpan Semua untuk menerapkan.');
              })
            }
          >
            <Upload className="h-3.5 w-3.5" /> Ganti Logo
          </button>
          <button
            type="button"
            className={btnDanger}
            onClick={() => {
              patchTheme({ showLogo: false });
              setSelected({ kind: 'header' });
            }}
          >
            <Trash2 className="h-3.5 w-3.5" /> Sembunyikan
          </button>
        </div>
      );
    }

    /* 3. JUDUL HEADER */
    if (selected.kind === 'header-title') {
      return (
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-lg bg-blue-600 px-2.5 py-1 text-xs font-extrabold text-white">
            Judul Header ({Math.round(theme.headerTitleScale * 100)}%)
          </span>
          <button
            type="button"
            className={btnSm}
            onClick={() => patchTheme({ headerTitleScale: round2(clamp(theme.headerTitleScale - 0.1, 0.65, 1.5)) })}
          >
            A− Perkecil
          </button>
          <button
            type="button"
            className={btnSm}
            onClick={() => patchTheme({ headerTitleScale: round2(clamp(theme.headerTitleScale + 0.1, 0.65, 1.5)) })}
          >
            A+ Perbesar
          </button>
          <button type="button" className={btnSm} onClick={() => moveHeaderBlock('brand', -1)}>
            <ArrowLeft className="h-3.5 w-3.5" /> Geser Kiri
          </button>
          <button type="button" className={btnSm} onClick={() => moveHeaderBlock('brand', 1)}>
            <ArrowRight className="h-3.5 w-3.5" /> Geser Kanan
          </button>
          <button
            type="button"
            className={btnSm}
            onClick={() => {
              const t = prompt('Ubah Judul Utama Header:', bundle.identity.dashboardTitle);
              if (t !== null && t.trim()) patchIdentity({ dashboardTitle: t.trim() });
            }}
          >
            ✏️ Ubah Teks
          </button>
        </div>
      );
    }

    /* 4. MONTHS BAR */
    if (selected.kind === 'months') {
      return (
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-lg bg-blue-600 px-2.5 py-1 text-xs font-extrabold text-white">
            Tombol Bulan
          </span>
          <button type="button" className={btnSm} onClick={() => moveHeaderBlock('months', -1)}>
            <ArrowLeft className="h-3.5 w-3.5" /> Geser Kiri
          </button>
          <button type="button" className={btnSm} onClick={() => moveHeaderBlock('months', 1)}>
            <ArrowRight className="h-3.5 w-3.5" /> Geser Kanan
          </button>
          <button
            type="button"
            className={btnDanger}
            onClick={() => {
              patchTheme({ showMonthsBar: false });
              setSelected({ kind: 'header' });
            }}
          >
            <EyeOff className="h-3.5 w-3.5" /> Sembunyikan
          </button>
        </div>
      );
    }

    /* 5. CLOCK */
    if (selected.kind === 'clock') {
      return (
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-lg bg-blue-600 px-2.5 py-1 text-xs font-extrabold text-white">
            Jam Digital ({Math.round(theme.clockScale * 100)}%)
          </span>
          <button
            type="button"
            className={btnSm}
            onClick={() => patchTheme({ clockScale: round2(clamp(theme.clockScale - 0.1, 0.65, 1.5)) })}
          >
            − Perkecil
          </button>
          <button
            type="button"
            className={btnSm}
            onClick={() => patchTheme({ clockScale: round2(clamp(theme.clockScale + 0.1, 0.65, 1.5)) })}
          >
            + Perbesar
          </button>
          <button type="button" className={btnSm} onClick={() => moveHeaderBlock('clock', -1)}>
            <ArrowLeft className="h-3.5 w-3.5" /> Geser Kiri
          </button>
          <button type="button" className={btnSm} onClick={() => moveHeaderBlock('clock', 1)}>
            <ArrowRight className="h-3.5 w-3.5" /> Geser Kanan
          </button>
          <button
            type="button"
            className={btnDanger}
            onClick={() => {
              patchTheme({ showClock: false });
              setSelected({ kind: 'header' });
            }}
          >
            <EyeOff className="h-3.5 w-3.5" /> Sembunyikan
          </button>
        </div>
      );
    }

    /* 6. KEPALA BAR */
    if (selected.kind === 'kepala-bar') {
      return (
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-lg bg-blue-600 px-2.5 py-1 text-xs font-extrabold text-white">
            Bar Kepala BPS
          </span>
          <button
            type="button"
            className={btnSm}
            onClick={() => patchTheme({ kepalaPaddingY: round2(clamp((theme.kepalaPaddingY ?? 0.48) - 0.1, 0.15, 1.3)) })}
          >
            − Rampingkan
          </button>
          <button
            type="button"
            className={btnSm}
            onClick={() => patchTheme({ kepalaPaddingY: round2(clamp((theme.kepalaPaddingY ?? 0.48) + 0.1, 0.15, 1.3)) })}
          >
            + Lebarkan
          </button>
          <button
            type="button"
            className={btnDanger}
            onClick={() => {
              patchTheme({ showKepalaBar: false });
              setSelected({ kind: 'canvas' });
            }}
          >
            <EyeOff className="h-3.5 w-3.5" /> Sembunyikan Bar Kepala
          </button>
        </div>
      );
    }

    /* 7. FOTO KEPALA */
    if (selected.kind === 'kepala-photo') {
      return (
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-lg bg-blue-600 px-2.5 py-1 text-xs font-extrabold text-white">
            Foto Kepala BPS ({theme.avatarSizeRem.toFixed(1)}rem)
          </span>
          <button
            type="button"
            className={btnSm}
            onClick={() => patchTheme({ avatarSizeRem: round2(clamp(theme.avatarSizeRem - 0.3, 1.8, 5.2)) })}
          >
            − Perkecil
          </button>
          <button
            type="button"
            className={btnSm}
            onClick={() => patchTheme({ avatarSizeRem: round2(clamp(theme.avatarSizeRem + 0.3, 1.8, 5.2)) })}
          >
            + Perbesar
          </button>
          {[
            { l: 'S', v: 2.3 },
            { l: 'M', v: 2.9 },
            { l: 'L', v: 3.8 },
            { l: 'XL', v: 4.6 },
          ].map((p) => (
            <button key={p.l} type="button" className={btnSm} onClick={() => patchTheme({ avatarSizeRem: p.v })}>
              {p.l}
            </button>
          ))}
          <button
            type="button"
            className={btnPrimary}
            onClick={() =>
              triggerFileUpload('image/*', async (file) => {
                const res = await uploadMediaFile({ file, category: 'kepala', label: 'Foto Kepala BPS' });
                patchIdentity({ kepalaPhotoUrl: res.fileUrl });
                onNotify('Foto Kepala BPS berhasil diganti! Klik Simpan Semua untuk menerapkan.');
              })
            }
          >
            <Upload className="h-3.5 w-3.5" /> Ganti Foto Kepala
          </button>
        </div>
      );
    }

    /* 8. FOOTER */
    if (selected.kind === 'footer') {
      return (
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-lg bg-blue-600 px-2.5 py-1 text-xs font-extrabold text-white">
            Footer & Teks Berjalan
          </span>
          <button
            type="button"
            className={btnSm}
            onClick={() => patchTheme({ footerHeightRem: round2(clamp(theme.footerHeightRem - 0.25, 1.6, 3.8)) })}
          >
            − Perkecil
          </button>
          <button
            type="button"
            className={btnSm}
            onClick={() => patchTheme({ footerHeightRem: round2(clamp(theme.footerHeightRem + 0.25, 1.6, 3.8)) })}
          >
            + Perbesar
          </button>
          <span className="text-[11px] font-semibold text-slate-500">Kecepatan:</span>
          <button type="button" className={btnSm} onClick={() => patchPlayback({ tickerRemPerSec: 3 })}>
            Lambat
          </button>
          <button type="button" className={btnSm} onClick={() => patchPlayback({ tickerRemPerSec: 5 })}>
            Sedang
          </button>
          <button type="button" className={btnSm} onClick={() => patchPlayback({ tickerRemPerSec: 8 })}>
            Cepat
          </button>
          <button
            type="button"
            className={btnSm}
            onClick={() => {
              const t = prompt('Ubah Running Text / Moto Footer:', bundle.identity.tickerMoto);
              if (t !== null) patchIdentity({ tickerMoto: t });
            }}
          >
            ✏️ Ubah Teks
          </button>
          <button
            type="button"
            className={btnDanger}
            onClick={() => {
              patchTheme({ showFooter: false });
              setSelected({ kind: 'canvas' });
            }}
          >
            <EyeOff className="h-3.5 w-3.5" /> Sembunyikan
          </button>
        </div>
      );
    }

    /* 9. MATRIX TABLE */
    if (selected.kind === 'matrix-table') {
      return (
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-lg bg-blue-600 px-2.5 py-1 text-xs font-extrabold text-white">
            Tabel Matriks
          </span>
          <span className="text-[11px] font-semibold text-slate-500">Tinggi Baris:</span>
          <button
            type="button"
            className={btnSm}
            onClick={() => patchTheme({ matrixRowHeightRem: round2(clamp(theme.matrixRowHeightRem - 0.2, 1.6, 3.6)) })}
          >
            −
          </button>
          <button
            type="button"
            className={btnSm}
            onClick={() => patchTheme({ matrixRowHeightRem: round2(clamp(theme.matrixRowHeightRem + 0.2, 1.6, 3.6)) })}
          >
            +
          </button>
          <span className="text-[11px] font-semibold text-slate-500">Kolom Nama:</span>
          <button
            type="button"
            className={btnSm}
            onClick={() => patchTheme({ matrixNameColRem: round2(clamp(theme.matrixNameColRem - 1, 10, 24)) })}
          >
            ← Sempitkan
          </button>
          <button
            type="button"
            className={btnSm}
            onClick={() => patchTheme({ matrixNameColRem: round2(clamp(theme.matrixNameColRem + 1, 10, 24)) })}
          >
            → Lebarkan
          </button>
        </div>
      );
    }

    /* 10. MATRIX SECTION COLOR */
    if (selected.kind === 'matrix-section') {
      const sec = theme.sections[selected.secKey];
      return (
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-lg bg-blue-600 px-2.5 py-1 text-xs font-extrabold text-white">
            Seksi: {sec.name}
          </span>
          <span className="text-[11px] font-semibold text-slate-500">Klik Warna:</span>
          {SWATCH_COLORS.filter((c) => c !== '#ffffff').map((col) => (
            <button
              key={col}
              type="button"
              onClick={() =>
                patchTheme({
                  sections: {
                    ...theme.sections,
                    [selected.secKey]: {
                      ...sec,
                      bg: col,
                      text: col === '#eab308' ? '#1f2937' : '#ffffff',
                    },
                  },
                })
              }
              className="h-6 w-6 rounded-full border-2 border-white shadow ring-1 ring-slate-300 hover:scale-110 cursor-pointer"
              style={{ background: col }}
            />
          ))}
        </div>
      );
    }

    /* 11. INFOGRAFIS CARD */
    if (selected.kind === 'infografis-card' && activeSlide?.type === 'infografis') {
      const c = (activeSlide.content || {}) as Partial<InfografisSlideContent>;
      const cards = c.cards || [];
      const card = cards[selected.index];
      if (!card) return null;
      const updateCard = (patch: Partial<InfografisCardItem>) => {
        patchActiveSlideContent({
          cards: cards.map((it, i) => (i === selected.index ? { ...it, ...patch } : it)),
        });
      };
      const moveCard = (dir: -1 | 1) => {
        const target = selected.index + dir;
        if (target < 0 || target >= cards.length) return;
        const next = [...cards];
        [next[selected.index], next[target]] = [next[target], next[selected.index]];
        patchActiveSlideContent({ cards: next });
        setSelected({ kind: 'infografis-card', index: target });
      };
      return (
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-lg bg-blue-600 px-2.5 py-1 text-xs font-extrabold text-white">
            Infografis #{selected.index + 1}
          </span>
          <button
            type="button"
            className={btnSm}
            onClick={() => updateCard({ imageScale: round2(clamp((card.imageScale ?? 1) - 0.1, 0.5, 1.8)) })}
          >
            − Perkecil Foto
          </button>
          <button
            type="button"
            className={btnSm}
            onClick={() => updateCard({ imageScale: round2(clamp((card.imageScale ?? 1) + 0.1, 0.5, 1.8)) })}
          >
            + Perbesar Foto
          </button>
          <button
            type="button"
            className={btnSm}
            onClick={() => updateCard({ imageFit: card.imageFit === 'cover' ? 'contain' : 'cover' })}
          >
            {card.imageFit === 'cover' ? 'Fit: Penuh' : 'Fit: Utuh'}
          </button>
          <button type="button" className={btnSm} onClick={() => moveCard(-1)} disabled={selected.index === 0}>
            <ArrowLeft className="h-3.5 w-3.5" /> Geser Kiri
          </button>
          <button type="button" className={btnSm} onClick={() => moveCard(1)} disabled={selected.index === cards.length - 1}>
            <ArrowRight className="h-3.5 w-3.5" /> Geser Kanan
          </button>
          <div className="flex items-center gap-1">
            {['#3f9f47', '#ff3636', '#00a9ff', '#f97316', '#9333ea', '#eab308'].map((col) => (
              <button
                key={col}
                type="button"
                onClick={() => updateCard({ accentColor: col })}
                className="h-5 w-5 rounded-full border-2 border-white shadow ring-1 ring-slate-300 hover:scale-110 cursor-pointer"
                style={{ background: col }}
              />
            ))}
          </div>
          <button
            type="button"
            className={btnPrimary}
            onClick={() =>
              triggerFileUpload('image/*', async (file) => {
                const res = await uploadMediaFile({ file, category: 'infografis', label: card.title });
                updateCard({ imageUrl: res.fileUrl });
                onNotify('Foto infografis diganti! Klik Simpan Semua untuk menerapkan.');
              })
            }
          >
            <Upload className="h-3.5 w-3.5" /> Ganti Foto
          </button>
          <button
            type="button"
            className={btnDanger}
            onClick={() => {
              patchActiveSlideContent({ cards: cards.filter((_, i) => i !== selected.index) });
              setSelected({ kind: 'canvas' });
            }}
          >
            <Trash2 className="h-3.5 w-3.5" /> Hapus Kartu
          </button>
        </div>
      );
    }

    /* 12. POSTER ITEM */
    if (selected.kind === 'poster-item' && activeSlide?.type === 'poster') {
      const c = (activeSlide.content || {}) as Partial<PosterSlideContent>;
      const list = c.slides || [];
      const item = list[selected.index];
      if (!item) return null;
      const updatePoster = (patch: Partial<PosterCardItem>) => {
        patchActiveSlideContent({
          slides: list.map((it, i) => (i === selected.index ? { ...it, ...patch } : it)),
        });
      };
      const movePoster = (dir: -1 | 1) => {
        const target = selected.index + dir;
        if (target < 0 || target >= list.length) return;
        const next = [...list];
        [next[selected.index], next[target]] = [next[target], next[selected.index]];
        patchActiveSlideContent({ slides: next });
        setPosterPreviewIdx(target);
        setSelected({ kind: 'poster-item', index: target });
      };
      return (
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-lg bg-blue-600 px-2.5 py-1 text-xs font-extrabold text-white">
            Poster #{selected.index + 1} / {list.length}
          </span>
          <button
            type="button"
            className={btnSm}
            onClick={() => updatePoster({ imageScale: round2(clamp((item.imageScale ?? 1) - 0.1, 0.5, 1.8)) })}
          >
            − Perkecil Foto
          </button>
          <button
            type="button"
            className={btnSm}
            onClick={() => updatePoster({ imageScale: round2(clamp((item.imageScale ?? 1) + 0.1, 0.5, 1.8)) })}
          >
            + Perbesar Foto
          </button>
          <button
            type="button"
            className={btnSm}
            onClick={() => updatePoster({ imageFit: item.imageFit === 'cover' ? 'contain' : 'cover' })}
          >
            {item.imageFit === 'cover' ? 'Fit: Penuh' : 'Fit: Utuh'}
          </button>
          <button type="button" className={btnSm} onClick={() => movePoster(-1)} disabled={selected.index === 0}>
            <ArrowLeft className="h-3.5 w-3.5" /> Geser Kiri
          </button>
          <button type="button" className={btnSm} onClick={() => movePoster(1)} disabled={selected.index === list.length - 1}>
            <ArrowRight className="h-3.5 w-3.5" /> Geser Kanan
          </button>
          <button
            type="button"
            className={btnPrimary}
            onClick={() =>
              triggerFileUpload('image/*', async (file) => {
                const res = await uploadMediaFile({ file, category: 'poster', label: item.title });
                updatePoster({ src: res.fileUrl });
                onNotify('Poster diganti! Klik Simpan Semua untuk menerapkan.');
              })
            }
          >
            <Upload className="h-3.5 w-3.5" /> Ganti Foto
          </button>
          <button
            type="button"
            className={btnDanger}
            onClick={() => {
              const next = list.filter((_, i) => i !== selected.index);
              patchActiveSlideContent({ slides: next });
              setPosterPreviewIdx(0);
              setSelected({ kind: 'canvas' });
            }}
          >
            <Trash2 className="h-3.5 w-3.5" /> Hapus Poster
          </button>
        </div>
      );
    }

    /* 13. VIDEO / POSTER ITEM */
    if (selected.kind === 'video-item' && activeSlide?.type === 'video') {
      const c = (activeSlide.content || {}) as Partial<VideoSlideContent>;
      const list = c.items || [];
      const item = list[selected.index];
      if (!item) return null;
      const updateVid = (patch: Partial<VideoPlaylistItem>) => {
        patchActiveSlideContent({
          items: list.map((it, i) => (i === selected.index ? { ...it, ...patch } : it)),
        });
      };
      const moveVid = (dir: -1 | 1) => {
        const target = selected.index + dir;
        if (target < 0 || target >= list.length) return;
        const next = [...list];
        [next[selected.index], next[target]] = [next[target], next[selected.index]];
        patchActiveSlideContent({ items: next });
        setVideoPreviewIdx(target);
        setSelected({ kind: 'video-item', index: target });
      };
      return (
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-lg bg-blue-600 px-2.5 py-1 text-xs font-extrabold text-white">
            {item.type === 'video' ? '🎬 Video' : '🖼️ Foto'} #{selected.index + 1}
          </span>
          <button
            type="button"
            className={btnSm}
            onClick={() => updateVid({ mediaScale: round2(clamp((item.mediaScale ?? 1) - 0.1, 0.5, 1.8)) })}
          >
            − Perkecil
          </button>
          <button
            type="button"
            className={btnSm}
            onClick={() => updateVid({ mediaScale: round2(clamp((item.mediaScale ?? 1) + 0.1, 0.5, 1.8)) })}
          >
            + Perbesar
          </button>
          <button
            type="button"
            className={btnSm}
            onClick={() => updateVid({ mediaFit: item.mediaFit === 'cover' ? 'contain' : 'cover' })}
          >
            {item.mediaFit === 'cover' ? 'Fit: Penuh' : 'Fit: Utuh'}
          </button>
          <button type="button" className={btnSm} onClick={() => moveVid(-1)} disabled={selected.index === 0}>
            <ArrowLeft className="h-3.5 w-3.5" /> Geser
          </button>
          <button type="button" className={btnSm} onClick={() => moveVid(1)} disabled={selected.index === list.length - 1}>
            <ArrowRight className="h-3.5 w-3.5" /> Geser
          </button>
          <button
            type="button"
            className={btnPrimary}
            onClick={() =>
              triggerFileUpload(item.type === 'video' ? 'video/*' : 'image/*', async (file) => {
                const res = await uploadMediaFile({
                  file,
                  category: item.type === 'video' ? 'video' : 'image',
                  label: item.label,
                });
                updateVid({ url: res.fileUrl });
                onNotify('Media berhasil diganti! Klik Simpan Semua untuk menerapkan.');
              })
            }
          >
            <Upload className="h-3.5 w-3.5" /> Ganti {item.type === 'video' ? 'Video' : 'Foto'}
          </button>
          <button
            type="button"
            className={btnDanger}
            onClick={() => {
              patchActiveSlideContent({ items: list.filter((_, i) => i !== selected.index) });
              setVideoPreviewIdx(0);
              setSelected({ kind: 'canvas' });
            }}
          >
            <Trash2 className="h-3.5 w-3.5" /> Hapus
          </button>
        </div>
      );
    }

    /* 14. AZAN CARD */
    if (selected.kind === 'azan-card' && activeSlide?.type === 'azan') {
      const key = selected.prayer === 'zuhur' ? 'zuhurColor' : 'asharColor';
      return (
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-lg bg-blue-600 px-2.5 py-1 text-xs font-extrabold text-white">
            Kartu Azan {selected.prayer === 'zuhur' ? 'Zuhur' : 'Ashar'}
          </span>
          <span className="text-[11px] font-semibold text-slate-500">Warna Neon:</span>
          {['#3f9f47', '#ff3636', '#00a9ff', '#f97316', '#9333ea', '#eab308'].map((col) => (
            <button
              key={col}
              type="button"
              onClick={() => patchActiveSlideContent({ [key]: col })}
              className="h-6 w-6 rounded-full border-2 border-white shadow ring-1 ring-slate-300 hover:scale-110 cursor-pointer"
              style={{ background: col }}
            />
          ))}
          <button
            type="button"
            className={btnSm}
            onClick={() => patchTheme({ neonBorderEnabled: !theme.neonBorderEnabled })}
          >
            ⚡ Neon: {theme.neonBorderEnabled ? 'ON' : 'OFF'}
          </button>
          <button
            type="button"
            className={btnSm}
            onClick={() => patchTheme({ neonStrokeWidth: clamp(theme.neonStrokeWidth - 1, 1, 8) })}
          >
            Garis −
          </button>
          <button
            type="button"
            className={btnSm}
            onClick={() => patchTheme({ neonStrokeWidth: clamp(theme.neonStrokeWidth + 1, 1, 8) })}
          >
            Garis +
          </button>
        </div>
      );
    }

    /* 15. PROFIL METRIC / SERVICE */
    if (selected.kind === 'profil-metric' && activeSlide?.type === 'profil') {
      const c = (activeSlide.content || {}) as Partial<ProfilSlideContent>;
      const metrics = c.metrics || [];
      const m = metrics[selected.index];
      if (!m) return null;
      return (
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-lg bg-blue-600 px-2.5 py-1 text-xs font-extrabold text-white">
            Metrik #{selected.index + 1}
          </span>
          <button
            type="button"
            className={btnSm}
            onClick={() => {
              const v = prompt('Angka / Nilai Metrik:', m.value);
              const l = prompt('Label Metrik:', m.label);
              if (v !== null && l !== null) {
                const next = [...metrics];
                next[selected.index] = { value: v, label: l };
                patchActiveSlideContent({ metrics: next });
              }
            }}
          >
            ✏️ Ubah Teks
          </button>
          <button
            type="button"
            className={btnDanger}
            onClick={() => {
              patchActiveSlideContent({ metrics: metrics.filter((_, i) => i !== selected.index) });
              setSelected({ kind: 'canvas' });
            }}
          >
            <Trash2 className="h-3.5 w-3.5" /> Hapus Metrik
          </button>
        </div>
      );
    }

    if (selected.kind === 'profil-service' && activeSlide?.type === 'profil') {
      const c = (activeSlide.content || {}) as Partial<ProfilSlideContent>;
      const services = c.services || [];
      const sv = services[selected.index];
      if (!sv) return null;
      return (
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-lg bg-blue-600 px-2.5 py-1 text-xs font-extrabold text-white">
            Layanan #{selected.index + 1}
          </span>
          <button
            type="button"
            className={btnSm}
            onClick={() => {
              const b = prompt('Judul Layanan:', sv.bold);
              const t = prompt('Deskripsi:', sv.text);
              if (b !== null && t !== null) {
                const next = [...services];
                next[selected.index] = { ...sv, bold: b, text: t };
                patchActiveSlideContent({ services: next });
              }
            }}
          >
            ✏️ Ubah Teks
          </button>
          <button
            type="button"
            className={btnDanger}
            onClick={() => {
              patchActiveSlideContent({ services: services.filter((_, i) => i !== selected.index) });
              setSelected({ kind: 'canvas' });
            }}
          >
            <Trash2 className="h-3.5 w-3.5" /> Hapus Layanan
          </button>
        </div>
      );
    }

    /* 16. DRAGGABLE / RESIZABLE OVERLAY ITEM */
    if (selected.kind === 'overlay') {
      const item = getOverlays(selected.scope).find((x) => x.id === selected.id);
      if (!item) return null;
      const upd = (p: Partial<CanvasOverlayItem>) => updateOverlay(selected.scope, item.id, p);
      return (
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-lg bg-purple-600 px-2.5 py-1 text-xs font-extrabold text-white">
            {item.kind === 'image' ? '🖼️ Foto Melayang' : '🏷️ Teks Melayang'}
          </span>
          <button
            type="button"
            className={btnSm}
            onClick={() => upd({ w: round2(clamp(item.w - 4, 6, 100 - item.x)), h: round2(clamp(item.h - 4, 6, 100 - item.y)) })}
          >
            − Perkecil
          </button>
          <button
            type="button"
            className={btnSm}
            onClick={() => upd({ w: round2(clamp(item.w + 4, 6, 100 - item.x)), h: round2(clamp(item.h + 4, 6, 100 - item.y)) })}
          >
            + Perbesar
          </button>
          <div className="flex items-center gap-0.5">
            <button type="button" className={btnSm} onClick={() => upd({ x: clamp(item.x - 2, 0, 100 - item.w) })} title="Geser Kiri">
              <ArrowLeft className="h-3.5 w-3.5" />
            </button>
            <button type="button" className={btnSm} onClick={() => upd({ x: clamp(item.x + 2, 0, 100 - item.w) })} title="Geser Kanan">
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
            <button type="button" className={btnSm} onClick={() => upd({ y: clamp(item.y - 2, 0, 100 - item.h) })} title="Geser Atas">
              <ArrowUp className="h-3.5 w-3.5" />
            </button>
            <button type="button" className={btnSm} onClick={() => upd({ y: clamp(item.y + 2, 0, 100 - item.h) })} title="Geser Bawah">
              <ArrowDown className="h-3.5 w-3.5" />
            </button>
          </div>
          <button
            type="button"
            className={btnSm}
            onClick={() => upd({ borderRadius: (item.borderRadius ?? 12) >= 40 ? 0 : (item.borderRadius ?? 12) + 10 })}
          >
            Sudut: {item.borderRadius ?? 12}px
          </button>
          <button
            type="button"
            className={btnSm}
            onClick={() => upd({ borderWidth: (item.borderWidth ?? 2) >= 6 ? 0 : (item.borderWidth ?? 2) + 2 })}
          >
            Border: {item.borderWidth ?? 2}px
          </button>
          {item.kind === 'image' ? (
            <>
              <button
                type="button"
                className={btnSm}
                onClick={() => upd({ fit: item.fit === 'cover' ? 'contain' : 'cover' })}
              >
                {item.fit === 'cover' ? 'Cover' : 'Contain'}
              </button>
              <button
                type="button"
                className={btnPrimary}
                onClick={() =>
                  triggerFileUpload('image/*', async (file) => {
                    const res = await uploadMediaFile({ file, category: 'custom', label: 'Overlay Foto' });
                    upd({ src: res.fileUrl });
                    onNotify('Foto overlay diganti!');
                  })
                }
              >
                <Upload className="h-3.5 w-3.5" /> Ganti Foto
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                className={btnSm}
                onClick={() => {
                  const t = prompt('Ubah isi teks:', item.text || '');
                  if (t !== null) upd({ text: t });
                }}
              >
                ✏️ Edit Teks
              </button>
              <button
                type="button"
                className={btnSm}
                onClick={() => upd({ fontSizeRem: round2(clamp((item.fontSizeRem ?? 1.4) - 0.2, 0.7, 4)) })}
              >
                A−
              </button>
              <button
                type="button"
                className={btnSm}
                onClick={() => upd({ fontSizeRem: round2(clamp((item.fontSizeRem ?? 1.4) + 0.2, 0.7, 4)) })}
              >
                A+
              </button>
              <div className="flex items-center gap-1">
                {SWATCH_COLORS.slice(0, 7).map((col) => (
                  <button
                    key={col}
                    type="button"
                    onClick={() => upd({ bgColor: col })}
                    className="h-5 w-5 rounded-full border-2 border-white shadow ring-1 ring-slate-300 cursor-pointer"
                    style={{ background: col }}
                  />
                ))}
              </div>
            </>
          )}
          <button
            type="button"
            className={btnDanger}
            onClick={() => deleteOverlay(selected.scope, item.id)}
          >
            <Trash2 className="h-3.5 w-3.5" /> Hapus
          </button>
        </div>
      );
    }

    /* DEFAULT: CANVAS GLOBAL QUICK CLICKS */
    return (
      <div className="flex flex-wrap items-center gap-2">
        <span className="inline-flex items-center gap-1 rounded-lg bg-slate-800 px-2.5 py-1 text-xs font-extrabold text-white">
          <MousePointerClick className="h-3.5 w-3.5" /> Klik elemen mana saja di layar TV di bawah
        </span>
        <div className="flex items-center gap-1">
          <span className="text-[11px] font-semibold text-slate-500">Tema:</span>
          {THEME_PRESETS.map((p) => (
            <button
              key={p.id}
              type="button"
              title={p.name}
              onClick={() => patchTheme({ ...p.patch, presetId: p.id })}
              className={`h-6 w-6 rounded-full border-2 shadow cursor-pointer transition hover:scale-110 ${
                theme.presetId === p.id ? 'border-blue-600 ring-2 ring-blue-300' : 'border-white ring-1 ring-slate-300'
              }`}
              style={{ background: `linear-gradient(135deg, ${p.swatch[0]}, ${p.swatch[1]})` }}
            />
          ))}
        </div>
        <div className="flex items-center gap-1">
          <span className="text-[11px] font-semibold text-slate-500">Font TV:</span>
          <button
            type="button"
            className={btnSm}
            onClick={() => patchTheme({ fontScale: round2(clamp(theme.fontScale - 0.05, 0.75, 1.35)) })}
          >
            A−
          </button>
          <button
            type="button"
            className={btnSm}
            onClick={() => patchTheme({ fontScale: round2(clamp(theme.fontScale + 0.05, 0.75, 1.35)) })}
          >
            A+
          </button>
        </div>
        <div className="flex items-center gap-1">
          <span className="text-[11px] font-semibold text-slate-500">Border:</span>
          {[0, 1.5, 3, 5].map((bw) => (
            <button
              key={bw}
              type="button"
              className={btnSm}
              onClick={() => patchTheme({ panelBorderWidth: bw, mediaBorderWidth: bw })}
            >
              {bw === 0 ? 'Off' : `${bw}px`}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-1">
          <span className="text-[11px] font-semibold text-slate-500">Sudut:</span>
          {[
            { l: 'Tajam', v: 4 },
            { l: 'Sedang', v: 16 },
            { l: 'Bulat', v: 26 },
          ].map((r) => (
            <button
              key={r.l}
              type="button"
              className={btnSm}
              onClick={() => patchTheme({ panelBorderRadius: r.v, mediaBorderRadius: r.v })}
            >
              {r.l}
            </button>
          ))}
        </div>
        <button
          type="button"
          className={btnSm}
          onClick={() => patchTheme({ neonBorderEnabled: !theme.neonBorderEnabled })}
        >
          ⚡ Neon: {theme.neonBorderEnabled ? 'ON' : 'OFF'}
        </button>
      </div>
    );
  };

  /* ========== INTERACTIVE RING HELPER ========== */
  const hitCls = (isSel: boolean) =>
    `transition cursor-pointer ${
      isSel
        ? 'outline-4 outline-blue-500 outline-offset-2 relative z-20'
        : 'hover:outline-2 hover:outline-dashed hover:outline-blue-400 hover:outline-offset-2'
    }`;

  const renderDraggableOverlays = (scope: 'slide' | 'global') =>
    getOverlays(scope).map((item) => {
      const isSel = selected.kind === 'overlay' && selected.scope === scope && selected.id === item.id;
      return (
        <div
          key={item.id}
          onPointerDown={(e) => startDragOverlay(e, scope, item, 'move')}
          style={{
            position: 'absolute',
            left: `${item.x}%`,
            top: `${item.y}%`,
            width: `${item.w}%`,
            height: `${item.h}%`,
            zIndex: isSel ? 40 : 30,
            background:
              item.kind === 'image' ? item.bgColor || 'transparent' : item.bgColor || 'rgba(221,107,29,0.92)',
            color: item.textColor || '#ffffff',
            border: item.borderWidth ? `${item.borderWidth}px solid ${item.borderColor || '#ffffff'}` : 'none',
            borderRadius: `${item.borderRadius ?? 12}px`,
            opacity: item.opacity ?? 1,
            boxShadow: isSel
              ? '0 0 0 4px #3b82f6, 0 12px 28px rgba(0,0,0,0.3)'
              : item.shadow !== false
              ? '0 8px 22px rgba(0,0,0,0.22)'
              : 'none',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            textAlign: 'center',
            fontSize: `${item.fontSizeRem ?? 1.15}rem`,
            fontWeight: 800,
            padding: item.kind === 'image' ? 0 : '0.4rem 0.85rem',
            cursor: 'grab',
            userSelect: 'none',
            overflow: 'visible',
          }}
        >
          <div style={{ width: '100%', height: '100%', overflow: 'hidden', borderRadius: 'inherit', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            {item.kind === 'image' && item.src ? (
              <img
                src={item.src}
                alt={item.text || 'Overlay'}
                draggable={false}
                style={{ width: '100%', height: '100%', objectFit: item.fit || 'contain', pointerEvents: 'none' }}
              />
            ) : (
              <span style={{ whiteSpace: 'pre-line', pointerEvents: 'none' }}>{item.text || 'Teks'}</span>
            )}
          </div>

          {isSel && (
            <>
              {/* Drag indicator */}
              <div
                style={{
                  position: 'absolute',
                  top: -28,
                  left: 0,
                  background: '#2563eb',
                  color: '#fff',
                  fontSize: 13,
                  fontWeight: 800,
                  padding: '2px 10px',
                  borderRadius: 999,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 4,
                  whiteSpace: 'nowrap',
                }}
              >
                <Move style={{ width: 13, height: 13 }} /> Tarik untuk Geser
              </div>
              {/* Quick Delete X */}
              <button
                type="button"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => {
                  e.stopPropagation();
                  deleteOverlay(scope, item.id);
                }}
                style={{
                  position: 'absolute',
                  top: -14,
                  right: -14,
                  width: 30,
                  height: 30,
                  borderRadius: '50%',
                  background: '#dc2626',
                  color: '#fff',
                  border: '2px solid #fff',
                  fontWeight: 900,
                  fontSize: 15,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
                title="Hapus elemen"
              >
                ×
              </button>
              {/* Resize Corner Handle */}
              <div
                onPointerDown={(e) => startDragOverlay(e, scope, item, 'resize')}
                style={{
                  position: 'absolute',
                  right: -11,
                  bottom: -11,
                  width: 24,
                  height: 24,
                  borderRadius: 6,
                  background: '#2563eb',
                  border: '3px solid #ffffff',
                  cursor: 'nwse-resize',
                  boxShadow: '0 2px 8px rgba(0,0,0,0.35)',
                }}
                title="Tarik sudut ini untuk perbesar/perkecil"
              />
            </>
          )}
        </div>
      );
    });

  /* ========== HIDDEN ELEMENTS RESTORE CHIPS ========== */
  const hiddenChips = [
    theme.showHeader === false && { label: 'Header', restore: () => patchTheme({ showHeader: true }) },
    theme.showLogo === false && { label: 'Logo BPS', restore: () => patchTheme({ showLogo: true }) },
    theme.showMonthsBar === false && { label: 'Bar Bulan', restore: () => patchTheme({ showMonthsBar: true }) },
    theme.showClock === false && { label: 'Jam Digital', restore: () => patchTheme({ showClock: true }) },
    theme.showKepalaBar === false && { label: 'Bar Kepala BPS', restore: () => patchTheme({ showKepalaBar: true }) },
    theme.showFooter === false && { label: 'Footer', restore: () => patchTheme({ showFooter: true }) },
  ].filter(Boolean) as Array<{ label: string; restore: () => void }>;

  /* ========== QUICK ADD TO CURRENT SLIDE ========== */
  const addItemToCurrentSlide = () => {
    if (!activeSlide) return;
    if (activeSlide.type === 'infografis') {
      const c = (activeSlide.content || {}) as Partial<InfografisSlideContent>;
      const cards = c.cards || [];
      triggerFileUpload('image/*', async (file) => {
        const res = await uploadMediaFile({ file, category: 'infografis', label: file.name });
        const nextCards: InfografisCardItem[] = [
          ...cards,
          {
            id: `info-${Date.now()}`,
            title: file.name.replace(/\.[^.]+$/, ''),
            pillText: 'Data Terbaru',
            imageUrl: res.fileUrl,
            accentColor: '#dd6b1d',
            neonVariant: ((cards.length % 3) + 1) as 1 | 2 | 3,
          },
        ];
        patchActiveSlideContent({ cards: nextCards, gridCols: Math.min(4, nextCards.length) });
        setSelected({ kind: 'infografis-card', index: nextCards.length - 1 });
        onNotify('Kartu infografis baru ditambahkan!');
      });
    } else if (activeSlide.type === 'poster') {
      const c = (activeSlide.content || {}) as Partial<PosterSlideContent>;
      const list = c.slides || [];
      triggerFileUpload('image/*', async (file) => {
        const res = await uploadMediaFile({ file, category: 'poster', label: file.name });
        const next: PosterCardItem[] = [
          ...list,
          { id: `poster-${Date.now()}`, src: res.fileUrl, title: file.name.replace(/\.[^.]+$/, ''), desc: 'Poster penghargaan terbaru' },
        ];
        patchActiveSlideContent({ slides: next });
        setPosterPreviewIdx(next.length - 1);
        setSelected({ kind: 'poster-item', index: next.length - 1 });
        onNotify('Poster baru ditambahkan!');
      });
    } else if (activeSlide.type === 'video') {
      const c = (activeSlide.content || {}) as Partial<VideoSlideContent>;
      const list = c.items || [];
      triggerFileUpload('video/*,image/*', async (file) => {
        const isImg = file.type.startsWith('image/');
        const res = await uploadMediaFile({
          file,
          category: isImg ? 'image' : 'video',
          label: file.name.replace(/\.[^.]+$/, ''),
        });
        const next: VideoPlaylistItem[] = [
          ...list,
          {
            id: `vid-${Date.now()}`,
            label: file.name.replace(/\.[^.]+$/, '').toUpperCase(),
            type: isImg ? 'image' : 'video',
            url: res.fileUrl,
            seconds: isImg ? 10 : undefined,
          },
        ];
        patchActiveSlideContent({ items: next });
        setVideoPreviewIdx(next.length - 1);
        setSelected({ kind: 'video-item', index: next.length - 1 });
        onNotify(`${isImg ? 'Foto' : 'Video'} baru ditambahkan ke playlist!`);
      });
    } else if (activeSlide.type === 'profil') {
      const c = (activeSlide.content || {}) as Partial<ProfilSlideContent>;
      const metrics = c.metrics || [];
      patchActiveSlideContent({
        metrics: [...metrics, { value: 'Baru', label: 'Keterangan metrik' }],
      });
      setSelected({ kind: 'profil-metric', index: metrics.length });
      onNotify('Kartu metrik baru ditambahkan!');
    }
  };

  /* ========== SAMPLE MATRIX DATA FOR PREVIEW ========== */
  const previewRows = (DEFAULT_DATA_BULAN[10] || []).slice(0, 10);

  return (
    <div className="space-y-4">
      {/* Hidden 1-click file uploader */}
      <input
        ref={fileInputRef}
        type="file"
        accept={fileAccept}
        onChange={handleFilePicked}
        className="hidden"
      />

      {/* TOP BAR: SLIDE PILLS + ADD + SAVE */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <Sparkles className="h-5 w-5 text-orange-600" />
              <h2 className="text-base font-black text-slate-900">
                Studio Visual Klik-Langsung (Tanpa Input Angka!)
              </h2>
            </div>
            <p className="text-xs text-slate-500">
              Klik langsung bagian mana saja di layar TV (Header, Logo, Jam, Foto Kepala, Kartu, Foto/Video, Footer) untuk perbesar/perkecil, geser, ganti foto, ubah warna/border, atau hapus.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {uploading && (
              <span className="inline-flex items-center gap-1.5 rounded-lg bg-orange-100 px-3 py-1.5 text-xs font-bold text-orange-800">
                <Loader2 className="h-3.5 w-3.5 animate-spin" /> Mengunggah ke Firebase...
              </span>
            )}
            <button
              type="button"
              onClick={() => addPhotoOverlay('slide')}
              className="inline-flex items-center gap-1.5 rounded-xl border border-purple-200 bg-purple-50 px-3 py-2 text-xs font-bold text-purple-800 hover:bg-purple-100 cursor-pointer"
            >
              <ImageIcon className="h-3.5 w-3.5" /> + Foto Melayang
            </button>
            <button
              type="button"
              onClick={() => addTextOverlay('slide')}
              className="inline-flex items-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-bold text-blue-800 hover:bg-blue-100 cursor-pointer"
            >
              <Type className="h-3.5 w-3.5" /> + Teks / Stiker
            </button>
            {activeSlide && ['infografis', 'poster', 'video', 'profil'].includes(activeSlide.type) && (
              <button
                type="button"
                onClick={addItemToCurrentSlide}
                className="inline-flex items-center gap-1.5 rounded-xl border border-orange-300 bg-orange-50 px-3 py-2 text-xs font-bold text-orange-800 hover:bg-orange-100 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" /> Tambah Konten Slide Ini
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                patchTheme(structuredClone(DEFAULT_THEME));
                onNotify('Tampilan dikembalikan ke default (klik Simpan untuk menerapkan).');
              }}
              className="inline-flex items-center gap-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" /> Reset
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={handleSaveAll}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-extrabold text-white shadow-md transition cursor-pointer ${
                isDirty
                  ? 'bg-emerald-600 hover:bg-emerald-700 ring-2 ring-emerald-300'
                  : 'bg-slate-800 hover:bg-slate-900'
              }`}
            >
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : isDirty ? <Save className="h-4 w-4" /> : <Check className="h-4 w-4" />}
              {saving ? 'Menyimpan...' : isDirty ? 'Simpan Semua ke TV' : 'Tersimpan'}
            </button>
          </div>
        </div>

        {/* SLIDE SWITCHER PILLS */}
        <div className="flex flex-wrap items-center gap-1.5 border-t border-slate-100 pt-3">
          <span className="mr-1 text-xs font-bold text-slate-500">Pilih Slide:</span>
          {slides.map((s, idx) => {
            const isAct = s.id === activeSlide?.id;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => {
                  setActiveSlideId(s.id);
                  setSelected({ kind: 'canvas' });
                  setPosterPreviewIdx(0);
                  setVideoPreviewIdx(0);
                }}
                className={`rounded-lg px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                  isAct
                    ? 'bg-orange-600 text-white shadow-sm'
                    : 'bg-slate-100 text-slate-700 hover:bg-orange-100'
                } ${!s.enabled ? 'opacity-50 line-through' : ''}`}
              >
                {idx + 1}. {s.title}
              </button>
            );
          })}
        </div>

        {/* HIDDEN RESTORER CHIPS */}
        {hiddenChips.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 text-xs">
            <span className="font-bold text-amber-800">Elemen disembunyikan (klik untuk tampilkan lagi):</span>
            {hiddenChips.map((chip) => (
              <button
                key={chip.label}
                type="button"
                onClick={chip.restore}
                className="inline-flex items-center gap-1 rounded-md bg-white border border-amber-300 px-2 py-0.5 font-bold text-amber-900 hover:bg-amber-100 cursor-pointer"
              >
                <Eye className="h-3 w-3" /> + {chip.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* CONTEXTUAL CLICK TOOLBAR (SELALU SIAP DI ATAS KANVAS) */}
      <div className="sticky top-[112px] z-20 rounded-2xl border-2 border-blue-200 bg-white/95 p-3 shadow-md backdrop-blur-sm">
        {renderSelectedToolbar()}
      </div>

      {/* INTERACTIVE 16:9 TV CANVAS */}
      <div className="rounded-2xl border-4 border-slate-800 bg-slate-900 p-2 shadow-2xl">
        <div
          ref={stageRef}
          className="relative w-full overflow-hidden rounded-xl bg-black"
          style={{ aspectRatio: '16 / 9' }}
        >
          <div
            onClick={() => setSelected({ kind: 'canvas' })}
            className={[
              'tv-shell',
              theme.headerFloatAnim ? 'anim-header-float' : '',
              theme.headerLoudAnim ? 'anim-header-loud' : '',
              theme.neonBorderEnabled ? 'neon-on' : '',
              theme.neonShowCornerRing ? 'neon-ring' : '',
              theme.neonShowGlow ? 'neon-glow' : '',
            ]
              .filter(Boolean)
              .join(' ')}
            style={{
              ...themeVars,
              width: `${CANVAS_BASE_W}px`,
              height: `${CANVAS_BASE_H}px`,
              transform: `scale(${stageScale})`,
              transformOrigin: 'top left',
              position: 'absolute',
              top: 0,
              left: 0,
              fontSize: `${16 * (theme.fontScale ?? 1)}px`,
            }}
          >
            {theme.showBgBlobs && (
              <div className="bg-blobs">
                <i />
                <i />
                <i />
              </div>
            )}

            {/* CLICKABLE HEADER */}
            {theme.showHeader !== false && (
              <header
                className={`tv-header ${hitCls(selected.kind === 'header')}`}
                onClick={(e) => {
                  e.stopPropagation();
                  setSelected({ kind: 'header' });
                }}
              >
                {(theme.headerOrder || ['brand', 'months', 'clock']).map((block) => {
                  if (block === 'brand') {
                    return (
                      <div className="brand-wrap" key="brand">
                        {theme.showLogo !== false && (
                          <div
                            className={`bps-badge ${hitCls(selected.kind === 'logo')}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelected({ kind: 'logo' });
                            }}
                            title="Klik untuk ubah ukuran / ganti logo BPS"
                          >
                            <img src={bundle.identity.logoUrl || '/assets/images/logo-bps.png'} alt="Logo BPS" />
                          </div>
                        )}
                        <div
                          className={`brand ${hitCls(selected.kind === 'header-title')}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelected({ kind: 'header-title' });
                          }}
                          title="Klik untuk ubah ukuran / teks judul header"
                        >
                          <div className="agency">{bundle.identity.agencyName}</div>
                          <h1>
                            {bundle.identity.dashboardTitle}{' '}
                            <span id="monthTitle">DESEMBER {bundle.identity.year}</span>
                          </h1>
                          <small>
                            <span>Bulan Berjalan · Klik untuk edit tampilan langsung</span>
                          </small>
                        </div>
                      </div>
                    );
                  }
                  if (block === 'months') {
                    if (theme.showMonthsBar === false) return null;
                    return (
                      <div
                        key="months"
                        className={`months-bar ${hitCls(selected.kind === 'months')}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelected({ kind: 'months' });
                        }}
                        title="Klik untuk geser / sembunyikan bar bulan"
                      >
                        {['NOVEMBER', 'DESEMBER'].map((m, i) => (
                          <div key={m} className={`m-pill ${i === 1 ? 'active now' : ''}`}>
                            {m}
                          </div>
                        ))}
                      </div>
                    );
                  }
                  if (block === 'clock') {
                    if (theme.showClock === false) return null;
                    return (
                      <div
                        key="clock"
                        className={`tv-clock ${hitCls(selected.kind === 'clock')}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelected({ kind: 'clock' });
                        }}
                        title="Klik untuk ubah ukuran / geser jam"
                      >
                        10:30:45
                        <small>Senin, 14 Desember {bundle.identity.year}</small>
                      </div>
                    );
                  }
                  return null;
                })}
              </header>
            )}

            <div className="prog-wrap">
              <div className="prog-bar" style={{ transform: 'scaleX(0.55)' }} />
            </div>

            {/* CLICKABLE KEPALA BAR */}
            {theme.showKepalaBar !== false && (
              <div
                className={`kp ${hitCls(selected.kind === 'kepala-bar')}`}
                onClick={(e) => {
                  e.stopPropagation();
                  setSelected({ kind: 'kepala-bar' });
                }}
              >
                <div
                  className={`av ${hitCls(selected.kind === 'kepala-photo')}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    setSelected({ kind: 'kepala-photo' });
                  }}
                  title="Klik untuk perbesar/perkecil atau ganti foto Kepala BPS"
                >
                  <img src={bundle.identity.kepalaPhotoUrl || '/assets/images/kepala.png'} alt="Kepala BPS" />
                </div>
                <div>
                  <small>{bundle.identity.kepalaTitle}</small>
                  <b>Hartono, S.Si</b>
                </div>
                <div className="st rd">
                  <span className="pulse-dot" />
                  Ada di Kantor · Siap
                </div>
                <div className="nx">Klik foto atau bar untuk mengatur ukuran</div>
              </div>
            )}

            {/* CLICKABLE ACTIVE SLIDE AREA */}
            <main className="tv-main">
              {activeSlide && (
                <section className="view on" style={{ position: 'absolute', inset: 0 }}>
                  {/* 1. MATRIX PREVIEW */}
                  {activeSlide.type === 'matrix' && (
                    <>
                      <div
                        className={`mx-wrap ${hitCls(selected.kind === 'matrix-table')}`}
                        style={{ '--days': 18 } as CSSProperties}
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelected({ kind: 'matrix-table' });
                        }}
                      >
                        <div className="mx-in">
                          <div className="row hd">
                            <div style={{ textAlign: 'left', padding: '.34rem .6rem' }}>Nama Pegawai</div>
                            {Array.from({ length: 18 }, (_, i) => (
                              <div key={i} className={i === 9 ? 'td' : i % 7 === 5 || i % 7 === 6 ? 'we' : ''}>
                                {i + 1}
                              </div>
                            ))}
                          </div>
                          <div className="sc-box">
                            {previewRows.map(([nm, ev], i) => (
                              <div className="row" key={nm}>
                                <div className="nm" style={{ gridRow: 1 }}>
                                  <b>{i + 1}</b>
                                  {nm}
                                </div>
                                {Array.from({ length: 18 }, (_, d) => (
                                  <div
                                    key={d}
                                    className={`c ${d === 9 ? 'td' : ''}`}
                                    style={{ gridColumn: d + 2 }}
                                  />
                                ))}
                                {ev
                                  .filter(([s]) => s <= 18)
                                  .map(([s, e2, lbl, sec], k) => (
                                    <div
                                      key={k}
                                      className={`e sec-${sec}`}
                                      style={{ gridColumn: `${s + 1}/${Math.min(18, e2) + 2}` }}
                                    >
                                      {lbl}
                                    </div>
                                  ))}
                              </div>
                            ))}
                          </div>
                        </div>
                      </div>
                      <div className="bottom-meta">
                        <div className="legend-bar">
                          {(Object.keys(theme.sections) as Array<keyof DashboardTheme['sections']>).map((k) => {
                            const sec = theme.sections[k];
                            return (
                              <span
                                key={k}
                                className={hitCls(selected.kind === 'matrix-section' && selected.secKey === k)}
                                style={{ padding: '2px 8px', borderRadius: 8 }}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setSelected({ kind: 'matrix-section', secKey: k });
                                }}
                                title="Klik untuk ubah warna seksi ini"
                              >
                                <i style={{ background: sec.bg }} />
                                {sec.name}
                              </span>
                            );
                          })}
                        </div>
                        <div className="sync-status">
                          <span className="dot-sync ok" />
                          <span>Terhubung Firebase & Spreadsheet</span>
                        </div>
                      </div>
                    </>
                  )}

                  {/* 2. AGENDA PREVIEW */}
                  {activeSlide.type === 'agenda' && (
                    <>
                      <div className="stat">
                        <div><b>12</b>pegawai berkegiatan hari ini</div>
                        <div><b>21</b>di kantor / tanpa jadwal luar</div>
                        <div><b>54</b>total agenda bulan {BULAN_NAMA[11]}</div>
                        <div><b>17</b>hari tersisa di bulan ini</div>
                      </div>
                      <div className="cols">
                        <div className="card big">
                          <h2>Hari Ini · Senin, 14 Desember</h2>
                          <div className="sub">Pratinjau Kartu Agenda</div>
                          <div className="it"><span>Hartono, S.Si</span><span className="tag sec-o">BPS Prov Riau</span></div>
                          <div className="it"><span>Fitri Mulyani, SST, M.E</span><span className="tag sec-g">Survei IMK</span></div>
                          <div className="it"><span>Deki Sukmaringga</span><span className="tag sec-m">Sakernas</span></div>
                        </div>
                        <div className="card">
                          <h2>Selasa, 15 DES</h2>
                          <div className="sub">2 kegiatan · 1 hari lagi</div>
                          <div className="it"><span>Robby Junius, SE</span><span className="tag sec-g">Produksi</span></div>
                        </div>
                        <div className="card">
                          <h2>Rabu, 16 DES</h2>
                          <div className="sub">3 kegiatan · 2 hari lagi</div>
                          <div className="it"><span>Nufaisa Munia</span><span className="tag sec-p">Nerwilis</span></div>
                        </div>
                      </div>
                    </>
                  )}

                  {/* 3. PROFIL PREVIEW */}
                  {activeSlide.type === 'profil' && (() => {
                    const c = (activeSlide.content || {}) as Partial<ProfilSlideContent>;
                    return (
                      <div className="kuansing-layout">
                        <div className="ks-hero">
                          {c.watermarkText && <div className="ks-watermark">{c.watermarkText}</div>}
                          <div>
                            <div className="ks-tag">{c.tag}</div>
                            <h2>{c.heroTitle} <span>{c.heroHighlight}</span></h2>
                            <p className="ks-desc">{c.heroDesc}</p>
                            <div className="ks-metrics" style={{ gridTemplateColumns: `repeat(${Math.max(1, (c.metrics || []).length)}, 1fr)` }}>
                              {(c.metrics || []).map((m, i) => (
                                <div
                                  key={i}
                                  className={`ks-m ${hitCls(selected.kind === 'profil-metric' && selected.index === i)}`}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setSelected({ kind: 'profil-metric', index: i });
                                  }}
                                >
                                  <b>{m.value}</b>
                                  <span>{m.label}</span>
                                </div>
                              ))}
                            </div>
                          </div>
                          <div className="ks-kec">
                            <div className="ks-kec-title">{c.kecTitle}</div>
                            <div className="kec-chips">
                              {(c.kecamatan || []).map((k, i) => <i key={i}>{k}</i>)}
                            </div>
                          </div>
                        </div>
                        <div className="ks-right">
                          <div className="ks-box">
                            <h3>{c.serviceTitle}</h3>
                            <div className="ks-list">
                              {(c.services || []).map((sv, i) => (
                                <div
                                  key={i}
                                  className={`ks-li ${hitCls(selected.kind === 'profil-service' && selected.index === i)}`}
                                  style={{ padding: '4px 6px', borderRadius: 8 }}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setSelected({ kind: 'profil-service', index: i });
                                  }}
                                >
                                  <b>{sv.num}</b>
                                  <span><b>{sv.bold}</b> {sv.text}</span>
                                </div>
                              ))}
                            </div>
                          </div>
                          <div className="pst-banner">
                            <div>
                              <strong>{c.pstTitle}</strong>
                              <span>{c.pstDesc}</span>
                            </div>
                            <div className="pst-url">{c.pstUrl}</div>
                          </div>
                        </div>
                      </div>
                    );
                  })()}

                  {/* 4. INFOGRAFIS PREVIEW (CLICK EACH CARD!) */}
                  {activeSlide.type === 'infografis' && (() => {
                    const c = (activeSlide.content || {}) as Partial<InfografisSlideContent>;
                    const cards = c.cards || [];
                    const cols = c.gridCols || Math.min(4, Math.max(1, cards.length || 3));
                    return (
                      <div className="info-gallery-wrap">
                        <div className="info-gallery-head">
                          <h2>{c.headTitle} <span>{c.headHighlight}</span></h2>
                          <small>{c.headSub}</small>
                        </div>
                        <div className="info-trio" style={{ '--info-cols': cols } as CSSProperties}>
                          {cards.map((card, i) => {
                            const isSel = selected.kind === 'infografis-card' && selected.index === i;
                            return (
                              <div
                                key={card.id || i}
                                className={`info-card ${hitCls(isSel)}`}
                                data-variant={card.neonVariant || ((i % 3) + 1)}
                                style={{ '--cardAccent': card.accentColor || theme.accent } as CSSProperties}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setSelected({ kind: 'infografis-card', index: i });
                                }}
                              >
                                {theme.neonBorderEnabled && (
                                  <NeonFrameSvg
                                    variant={card.neonVariant || (((i % 3) + 1) as 1 | 2 | 3)}
                                    color={card.accentColor || theme.accent}
                                    strokeWidth={theme.neonStrokeWidth}
                                  />
                                )}
                                <div className="info-img-box">
                                  {card.imageUrl && (
                                    <img
                                      src={card.imageUrl}
                                      alt={card.title}
                                      style={{
                                        objectFit: card.imageFit || 'contain',
                                        transform: card.imageScale ? `scale(${card.imageScale})` : undefined,
                                      }}
                                    />
                                  )}
                                </div>
                                <div className="info-cap">
                                  <b>{card.title}</b>
                                  {card.pillText && <span className="info-pill">{card.pillText}</span>}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })()}

                  {/* 5. POSTER PREVIEW (CLICK POSTER OR THUMBNAIL!) */}
                  {activeSlide.type === 'poster' && (() => {
                    const c = (activeSlide.content || {}) as Partial<PosterSlideContent>;
                    const list = c.slides || [];
                    const safeIdx = Math.min(posterPreviewIdx, Math.max(0, list.length - 1));
                    const cur = list[safeIdx];
                    return (
                      <div className="info-gallery-wrap">
                        <div className="info-gallery-head">
                          <h2>{c.headTitle} <span>{c.headHighlight}</span></h2>
                          <small>{c.headSub}</small>
                        </div>
                        <div
                          className={`photo-stage ${hitCls(selected.kind === 'poster-item')}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            if (cur) setSelected({ kind: 'poster-item', index: safeIdx });
                          }}
                        >
                          <div className="p-thumbs">
                            {list.map((it, idx) => (
                              <div
                                key={it.id || idx}
                                className={`p-thumb ${idx === safeIdx ? 'active' : ''}`}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setPosterPreviewIdx(idx);
                                  setSelected({ kind: 'poster-item', index: idx });
                                }}
                              >
                                <img src={it.src} alt={it.title} />
                              </div>
                            ))}
                          </div>
                          {cur && (
                            <div className="p-slide active">
                              <img
                                className="p-main-img"
                                src={cur.src}
                                alt={cur.title}
                                style={{
                                  objectFit: cur.imageFit || 'contain',
                                  transform: cur.imageScale ? `scale(${cur.imageScale})` : undefined,
                                }}
                              />
                              <div className="p-caption">
                                <div>
                                  <h3>{cur.title}</h3>
                                  <p>{cur.desc}</p>
                                </div>
                                <div className="p-counter">SLIDE {safeIdx + 1} / {list.length}</div>
                              </div>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })()}

                  {/* 6. VIDEO PREVIEW (CLICK VIDEO/PHOTO + SWITCHER!) */}
                  {activeSlide.type === 'video' && (() => {
                    const c = (activeSlide.content || {}) as Partial<VideoSlideContent>;
                    const list = c.items || [];
                    const safeIdx = Math.min(videoPreviewIdx, Math.max(0, list.length - 1));
                    const cur = list[safeIdx];
                    return (
                      <div className="info-gallery-wrap">
                        <div className="info-gallery-head">
                          <h2>{c.headTitle} <span>{c.headHighlight}</span></h2>
                          <div style={{ display: 'flex', gap: 6 }}>
                            {list.map((it, idx) => (
                              <button
                                key={it.id || idx}
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setVideoPreviewIdx(idx);
                                  setSelected({ kind: 'video-item', index: idx });
                                }}
                                style={{
                                  padding: '3px 10px',
                                  borderRadius: 99,
                                  fontSize: 12,
                                  fontWeight: 800,
                                  border: '1px solid var(--accent)',
                                  background: idx === safeIdx ? 'var(--accent)' : '#fff',
                                  color: idx === safeIdx ? '#fff' : 'var(--accent-d)',
                                  cursor: 'pointer',
                                }}
                              >
                                {it.type === 'video' ? '🎬' : '🖼️'} {idx + 1}. {it.label}
                              </button>
                            ))}
                          </div>
                        </div>
                        <div
                          className={`video-stage ${hitCls(selected.kind === 'video-item')}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            if (cur) setSelected({ kind: 'video-item', index: safeIdx });
                          }}
                        >
                          {cur && (
                            <>
                              <div className="vid-badge">
                                <span className="vid-rec" />
                                <span>{cur.label}</span>
                              </div>
                              {cur.type === 'video' ? (
                                <video
                                  src={cur.url}
                                  muted
                                  playsInline
                                  style={{
                                    objectFit: cur.mediaFit || 'contain',
                                    transform: cur.mediaScale ? `scale(${cur.mediaScale})` : undefined,
                                  }}
                                />
                              ) : (
                                <img
                                  className="vid-photo"
                                  src={cur.url}
                                  alt={cur.label}
                                  style={{
                                    objectFit: cur.mediaFit || 'contain',
                                    transform: cur.mediaScale ? `scale(${cur.mediaScale})` : undefined,
                                  }}
                                />
                              )}
                            </>
                          )}
                        </div>
                      </div>
                    );
                  })()}

                  {/* 7. AZAN PREVIEW */}
                  {activeSlide.type === 'azan' && (() => {
                    const c = (activeSlide.content || {}) as Partial<{ headTitle: string; headHighlight: string; headSub: string; zuhurColor: string; asharColor: string }>;
                    return (
                      <div className="info-gallery-wrap">
                        <div className="info-gallery-head">
                          <h2>{c.headTitle || '🕌 PETUGAS AZAN'} <span>{c.headHighlight || 'ZUHUR & ASHAR'}</span></h2>
                          <small>{c.headSub}</small>
                        </div>
                        <div className="az-banner">
                          <div>
                            <small>MENUJU WAKTU SHOLAT BERIKUTNYA</small>
                            <div className="az-bn-title">Zuhur · 12:08 WIB</div>
                          </div>
                          <div className="az-bn-cd">01:38:15</div>
                        </div>
                        <div className="az-grid">
                          {(['zuhur', 'ashar'] as const).map((p) => {
                            const col = p === 'zuhur' ? c.zuhurColor || '#3f9f47' : c.asharColor || '#ff3636';
                            return (
                              <div
                                key={p}
                                className={`az-card st-before ${hitCls(selected.kind === 'azan-card' && selected.prayer === p)}`}
                                style={{ '--azAccent': col } as CSSProperties}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setSelected({ kind: 'azan-card', prayer: p });
                                }}
                              >
                                {theme.neonBorderEnabled && (
                                  <NeonFrameSvg
                                    variant={p === 'zuhur' ? 1 : 2}
                                    color={col}
                                    strokeWidth={theme.neonStrokeWidth}
                                    className="neon-frame-svg"
                                  />
                                )}
                                <div className="az-top">
                                  <div className="az-ico">{p === 'zuhur' ? '☀️' : '🌤️'}</div>
                                  <div>
                                    <div className="az-pn">AZAN {p.toUpperCase()}</div>
                                    <div className="az-pt">{p === 'zuhur' ? '12:08' : '15:25'}<small>WIB</small></div>
                                  </div>
                                  <div className="az-chip">Menunggu</div>
                                </div>
                                <div className="az-body">
                                  <div className="az-reveal">
                                    <small>PETUGAS AZAN {p.toUpperCase()}</small>
                                    <div className="az-name">{p === 'zuhur' ? 'Dimas' : 'Aldo'}</div>
                                    <div className="az-role">Klik kartu untuk ubah warna neon</div>
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                        <div className="az-times">
                          {[['Subuh', '04:45'], ['Zuhur', '12:08'], ['Ashar', '15:25'], ['Maghrib', '18:14'], ['Isya', '19:26']].map(([n, tm], idx) => (
                            <div key={n} className={`az-t ${idx === 1 ? 'next' : ''}`}>
                              <span className="az-t-n">{n}</span>
                              <b>{tm}</b>
                            </div>
                          ))}
                        </div>
                      </div>
                    );
                  })()}

                  {/* 8. CUSTOM SLIDE PREVIEW */}
                  {activeSlide.type === 'custom' && (() => {
                    const c = (activeSlide.content || {}) as Partial<CustomSlideContent>;
                    return (
                      <div className="info-gallery-wrap">
                        <div className="info-gallery-head">
                          <h2>{c.heading || activeSlide.title} <span>{c.highlight}</span></h2>
                          <small>{c.badge}</small>
                        </div>
                        <div className="custom-panel">
                          {c.mediaUrl ? (
                            <div className="custom-hero-media">
                              <img src={c.mediaUrl} alt={c.heading || ''} style={{ objectFit: c.mediaFit || 'contain' }} />
                            </div>
                          ) : (
                            <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--mut)', fontSize: '1.2rem' }}>
                              <LayoutGrid style={{ width: 28, height: 28, marginRight: 8 }} />
                              Gunakan tombol + Foto Melayang / + Teks di atas atau edit di tab Slide & Konten
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })()}

                  {/* PER-SLIDE DRAGGABLE OVERLAYS */}
                  {renderDraggableOverlays('slide')}
                </section>
              )}
            </main>

            {/* GLOBAL DRAGGABLE OVERLAYS */}
            {renderDraggableOverlays('global')}

            {/* CLICKABLE FOOTER */}
            {theme.showFooter !== false && (
              <footer
                className={`tv-footer ${hitCls(selected.kind === 'footer')}`}
                onClick={(e) => {
                  e.stopPropagation();
                  setSelected({ kind: 'footer' });
                }}
              >
                <div className="bgm-btn playing">
                  <span className="eq-bars"><i /><i /><i /></span>
                  <span>Musik On</span>
                </div>
                <div className="tk-wrap">
                  <div style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {bundle.identity.tickerMoto}
                  </div>
                </div>
                <div className="admin-pill">⚙️ Admin</div>
              </footer>
            )}
          </div>
        </div>
      </div>

      {/* PETUNJUK RINGKAS */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-3 text-xs text-slate-600">
        <div className="rounded-xl border border-slate-200 bg-white p-3">
          <b className="text-slate-800">1. Klik Langsung di Layar TV:</b> Klik Logo BPS, Header, Jam, Foto Kepala, Kartu Infografis, Poster, Video, atau Footer — toolbar aksi langsung muncul di atas kanvas.
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-3">
          <b className="text-slate-800">2. Tarik & Ubah Ukuran Bebas:</b> Klik <b>+ Foto Melayang</b> atau <b>+ Teks</b>, lalu <b>drag</b> untuk menggeser posisinya dan <b>tarik pojok kanan bawah</b> (atau klik − / +) untuk membesar-kecilkan.
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-3">
          <b className="text-slate-800">3. Simpan Sekali Klik:</b> Setelah puas dengan tampilan di kanvas 16:9, klik tombol hijau <b>Simpan Semua ke TV</b> — seluruh layar TV langsung terbarui otomatis!
        </div>
      </div>
    </div>
  );
}
