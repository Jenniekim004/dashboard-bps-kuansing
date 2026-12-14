import type { CSSProperties } from 'react';
import type { DashboardTheme } from '@/types/dashboard';

function hexToRgb(hex: string): string {
  const clean = hex.replace('#', '').trim();
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  const num = parseInt(full, 16);
  if (Number.isNaN(num)) return '221, 107, 29';
  const r = (num >> 16) & 255;
  const g = (num >> 8) & 255;
  const b = num & 255;
  return `${r}, ${g}, ${b}`;
}

export function buildThemeCssVars(theme: DashboardTheme): CSSProperties {
  const accentRgb = hexToRgb(theme.accent);
  const accentDarkRgb = hexToRgb(theme.accentDark);
  const panelRgb = hexToRgb(theme.panelBg);
  const panelEndRgb = hexToRgb(theme.panelBgEnd);
  const header1Rgb = hexToRgb(theme.headerStart);
  const header2Rgb = hexToRgb(theme.headerMid);
  const header3Rgb = hexToRgb(theme.headerEnd);
  const banner1Rgb = hexToRgb(theme.bannerStart);
  const banner2Rgb = hexToRgb(theme.bannerEnd);
  const footerRgb = hexToRgb(theme.footerBg);

  const shadowMap: Record<DashboardTheme['shadowIntensity'], string> = {
    none: 'none',
    soft: `0 4px 12px rgba(${accentDarkRgb}, 0.08)`,
    medium: `0 8px 24px rgba(${accentDarkRgb}, 0.14)`,
    strong: `0 14px 34px rgba(${accentDarkRgb}, 0.24)`,
  };

  const op = Math.max(0.35, Math.min(1, theme.panelOpacity ?? 0.88));
  const opEnd = Math.max(0.3, op - 0.12);

  return {
    '--bg': theme.bgStart,
    '--bg-start': theme.bgStart,
    '--bg-mid': theme.bgMid,
    '--bg-end': theme.bgEnd,
    '--panel': theme.panelBg,
    '--panel-bg-rgba': theme.liquidGlass
      ? `linear-gradient(160deg, rgba(${panelRgb}, ${op}) 0%, rgba(${panelEndRgb}, ${opEnd}) 100%)`
      : theme.panelBg,
    '--line': theme.lineColor,
    '--tx': theme.textPrimary,
    '--mut': theme.textMuted,
    '--accent': theme.accent,
    '--accent-d': theme.accentDark,
    '--accent-rgb': accentRgb,
    '--accent-d-rgb': accentDarkRgb,
    '--header-bg': theme.liquidGlass
      ? `linear-gradient(180deg, rgba(${header1Rgb}, 0.93) 0%, rgba(${header2Rgb}, 0.89) 55%, rgba(${header3Rgb}, 0.95) 100%)`
      : `linear-gradient(100deg, ${theme.headerStart} 0%, ${theme.headerMid} 50%, ${theme.headerEnd} 100%)`,
    '--header-tx': theme.headerText,
    '--banner-bg': `linear-gradient(135deg, rgba(${banner1Rgb}, 0.94) 0%, rgba(${banner2Rgb}, 0.9) 100%)`,
    '--footer-bg': `linear-gradient(180deg, rgba(${footerRgb}, 0.88) 0%, rgba(${panelEndRgb}, 0.94) 100%)`,
    '--shadow': shadowMap[theme.shadowIntensity || 'medium'],

    '--tv-font-scale': String(theme.fontScale ?? 1),
    '--tv-header-title-scale': String(theme.headerTitleScale ?? 1),
    '--tv-clock-scale': String(theme.clockScale ?? 1),
    '--tv-logo-size': `${theme.logoSizeRem ?? 2.9}rem`,
    '--tv-avatar-size': `${theme.avatarSizeRem ?? 2.9}rem`,
    '--tv-row-height': `${theme.matrixRowHeightRem ?? 2.42}rem`,
    '--tv-name-col': `${theme.matrixNameColRem ?? 16.5}rem`,
    '--tv-slide-pad': `${theme.slidePaddingRem ?? 0.65}rem`,
    '--tv-card-gap': `${theme.cardGapRem ?? 1.0}rem`,
    '--tv-footer-h': `${theme.footerHeightRem ?? 2.2}rem`,
    '--tv-header-py': `${theme.headerPaddingY ?? 0.62}rem`,
    '--tv-kepala-py': `${theme.kepalaPaddingY ?? 0.48}rem`,
    '--tv-media-scale': String(theme.mediaScale ?? 1),

    '--tv-border-w': `${theme.panelBorderWidth ?? 1.5}px`,
    '--tv-border-style': theme.panelBorderStyle || 'solid',
    '--tv-border-color': theme.panelBorderColor || 'rgba(255,255,255,0.92)',
    '--tv-radius': `${theme.panelBorderRadius ?? 16}px`,
    '--tv-media-border-w': `${theme.mediaBorderWidth ?? 2}px`,
    '--tv-media-border-color': theme.mediaBorderColor || 'rgba(255,255,255,0.92)',
    '--tv-media-radius': `${theme.mediaBorderRadius ?? 14}px`,
    '--tv-badge-radius': `${theme.badgeBorderRadius ?? 14}px`,

    '--tv-neon-stroke': String(theme.neonStrokeWidth ?? 4),
    '--tv-neon-speed': `${theme.neonSpeedSec ?? 7}s`,

    '--sec-y-bg': theme.sections.y.bg,
    '--sec-y-tx': theme.sections.y.text,
    '--sec-m-bg': theme.sections.m.bg,
    '--sec-m-tx': theme.sections.m.text,
    '--sec-g-bg': theme.sections.g.bg,
    '--sec-g-tx': theme.sections.g.text,
    '--sec-o-bg': theme.sections.o.bg,
    '--sec-o-tx': theme.sections.o.text,
    '--sec-p-bg': theme.sections.p.bg,
    '--sec-p-tx': theme.sections.p.text,
    '--sec-b-bg': theme.sections.b.bg,
    '--sec-b-tx': theme.sections.b.text,
  } as CSSProperties;
}
