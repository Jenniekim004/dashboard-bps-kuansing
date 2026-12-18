'use client';

import { memo, type CSSProperties, type RefObject } from 'react';
import type {
  AgendaSlideContent,
  AzanScheduleEntry,
  AzanSlideContent,
  CanvasOverlayItem,
  CustomSlideContent,
  DashboardTheme,
  InfografisSlideContent,
  MatrixRowTuple,
  MatrixSlideContent,
  PosterSlideContent,
  ProfilSlideContent,
  SlideConfig,
  VideoSlideContent,
} from '@/types/dashboard';
import { BULAN_NAMA, BULAN_SINGKAT, HARI } from '@/lib/fallback-matrix';
import { NeonFrameSvg } from './NeonFrameSvg';

function OverlayItemsLayerImpl({ items }: { items?: CanvasOverlayItem[] }) {
  if (!items || items.length === 0) return null;
  return (
    <div className="tv-overlay-layer">
      {items.map((item) => (
        <div
          key={item.id}
          className="tv-overlay-item"
          style={{
            left: `${item.x}%`,
            top: `${item.y}%`,
            width: `${item.w}%`,
            height: `${item.h}%`,
            background: item.kind === 'image' ? item.bgColor || 'transparent' : item.bgColor || 'rgba(221,107,29,0.92)',
            color: item.textColor || '#ffffff',
            border: item.borderWidth ? `${item.borderWidth}px solid ${item.borderColor || '#ffffff'}` : 'none',
            borderRadius: `${item.borderRadius ?? 12}px`,
            opacity: item.opacity ?? 1,
            boxShadow: item.shadow !== false ? '0 8px 22px rgba(0,0,0,0.22)' : 'none',
            fontSize: `${item.fontSizeRem ?? 1.15}rem`,
            fontWeight: 800,
            padding: item.kind === 'image' ? 0 : '0.4rem 0.85rem',
            lineHeight: 1.25,
          }}
        >
          {item.kind === 'image' && item.src ? (
            <img
              src={item.src}
              alt={item.text || 'Overlay'}
              style={{ objectFit: item.fit || 'contain' }}
            />
          ) : (
            <span style={{ whiteSpace: 'pre-line' }}>{item.text || 'Teks Baru'}</span>
          )}
        </div>
      ))}
    </div>
  );
}

export function getSlideOverrideStyle(slide: SlideConfig): CSSProperties {
  const ov = slide.styleOverride;
  if (!ov) return {};
  const style: Record<string, string> = {};
  if (ov.accentColor) style['--accent'] = ov.accentColor;
  if (ov.bgColor) style.background = ov.bgColor;
  if (ov.borderColor) style['--tv-border-color'] = ov.borderColor;
  if (ov.borderWidth != null) style['--tv-border-w'] = `${ov.borderWidth}px`;
  if (ov.borderRadius != null) style['--tv-radius'] = `${ov.borderRadius}px`;
  if (ov.paddingRem != null) style.padding = `${ov.paddingRem}rem 1.2rem`;
  if (ov.titleColor) style['--tx'] = ov.titleColor;
  return style as CSSProperties;
}

/* ==================== SLIDE 1: MATRIKS ==================== */
interface MatrixSlideProps {
  slide: SlideConfig;
  year: number;
  activeMonth: number;
  activeDay: number;
  isCurrentMonth: boolean;
  rowsData: MatrixRowTuple[];
  holidays: number[];
  theme: DashboardTheme;
  syncState: 'idle' | 'ok' | 'err';
  syncText: string;
  mxWrapRef: RefObject<HTMLDivElement | null>;
  scRef: RefObject<HTMLDivElement | null>;
  rowsRef: RefObject<HTMLDivElement | null>;
}

function MatrixSlideViewImpl({
  slide,
  year,
  activeMonth,
  activeDay,
  isCurrentMonth,
  rowsData,
  holidays,
  theme,
  syncState,
  syncText,
  mxWrapRef,
  scRef,
  rowsRef,
}: MatrixSlideProps) {
  const content = (slide.content || {}) as Partial<MatrixSlideContent>;
  const totalDays = new Date(year, activeMonth + 1, 0).getDate();
  const isRed = (d: number) => {
    const w = new Date(year, activeMonth, d).getDay();
    return w === 0 || w === 6 || holidays.includes(d);
  };

  return (
    <>
      <div
        className="mx-wrap"
        ref={mxWrapRef}
        style={{ '--days': totalDays } as CSSProperties}
      >
        <div className="mx-in">
          <div className="row hd">
            <div style={{ textAlign: 'left', padding: '.34rem .6rem' }}>Nama Pegawai</div>
            {Array.from({ length: totalDays }, (_, i) => {
              const d = i + 1;
              const cls = [
                isRed(d) ? 'we' : '',
                isCurrentMonth && d === activeDay ? 'td' : '',
              ]
                .filter(Boolean)
                .join(' ');
              return (
                <div key={d} className={cls}>
                  {d}
                </div>
              );
            })}
          </div>
          <div className="sc-box" ref={scRef}>
            <div className="rows-track" ref={rowsRef}>
              {rowsData.map(([nm, ev], i) => (
                <div className="row" key={`${nm}-${i}`}>
                  <div className="nm" style={{ gridRow: 1 }}>
                    <b>{i + 1}</b>
                    {nm}
                  </div>
                  {Array.from({ length: totalDays }, (_, idx) => {
                    const d = idx + 1;
                    const cls = [
                      'c',
                      isRed(d) ? 'we' : '',
                      isCurrentMonth && d === activeDay ? 'td' : '',
                    ]
                      .filter(Boolean)
                      .join(' ');
                    return (
                      <div key={d} className={cls} style={{ gridColumn: d + 1 }} />
                    );
                  })}
                  {ev.map(([s, e, label, sec], k) => {
                    const sClamped = Math.max(1, Math.min(totalDays, s));
                    const eClamped = Math.max(sClamped, Math.min(totalDays, e));
                    return (
                      <div
                        key={k}
                        className={`e sec-${sec}`}
                        style={{
                          gridColumn: `${sClamped + 1}/${eClamped + 2}`,
                          animationDelay: `${Math.min(i * 0.02 + k * 0.04, 1.0)}s`,
                        }}
                        title={label}
                      >
                        {label}
                      </div>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      <div className="bottom-meta">
        {content.showLegend !== false && (
          <div className="legend-bar">
            {Object.entries(theme.sections).map(([key, sec]) => (
              <span key={key}>
                <i style={{ background: sec.bg }} />
                {sec.name}
              </span>
            ))}
          </div>
        )}
        {content.showSyncBadge !== false && (
          <div className="sync-status">
            <span
              className={`dot-sync ${syncState === 'ok' ? 'ok' : syncState === 'err' ? 'err' : ''}`}
            />
            <span>{syncText}</span>
          </div>
        )}
      </div>
    </>
  );
}

/* ==================== SLIDE 2: AGENDA ==================== */
interface AgendaSlideProps {
  slide: SlideConfig;
  year: number;
  activeMonth: number;
  activeDay: number;
  isCurrentMonth: boolean;
  rowsData: MatrixRowTuple[];
  theme: DashboardTheme;
}

function AgendaSlideViewImpl({
  slide,
  year,
  activeMonth,
  activeDay,
  isCurrentMonth,
  rowsData,
  theme,
}: AgendaSlideProps) {
  const content = (slide.content || {}) as Partial<AgendaSlideContent>;
  const totalDays = new Date(year, activeMonth + 1, 0).getDate();
  const targetDay = isCurrentMonth ? activeDay : 1;
  const maxToday = content.maxItemsToday || 12;
  const maxUp = content.maxItemsUpcoming || 10;

  const eventsAt = (d: number) => {
    const out: Array<{ nm: string; l: string; c: string }> = [];
    rowsData.forEach(([nm, ev]) => {
      ev.forEach(([s, e, l, c]) => {
        if (d >= s && d <= e) out.push({ nm, l, c });
      });
    });
    return out;
  };

  const todayEvents = eventsAt(targetDay);
  const cntActiveToday = rowsData.filter(([, ev]) =>
    ev.some(([s, e]) => targetDay >= s && targetDay <= e)
  ).length;
  const totalKegiatanBulan = rowsData.reduce((acc, [, ev]) => acc + ev.length, 0);

  const upcomingDays: number[] = [];
  for (let d = targetDay + 1; d <= totalDays && upcomingDays.length < 2; d++) {
    if (eventsAt(d).length > 0) upcomingDays.push(d);
  }

  const dowName = (d: number) => HARI[new Date(year, activeMonth, d).getDay()];
  const secBreakdown = Object.entries(theme.sections)
    .map(([k, val]) => ({
      key: k,
      name: val.name,
      count: todayEvents.filter((x) => x.c === k).length,
    }))
    .filter((x) => x.count > 0);

  return (
    <>
      {content.showStats !== false && (
        <div className="stat">
          <div>
            <b>{cntActiveToday}</b>
            pegawai berkegiatan {isCurrentMonth ? 'hari ini' : `tgl ${targetDay}`}
          </div>
          <div>
            <b>{Math.max(0, rowsData.length - cntActiveToday)}</b>
            di kantor / tanpa jadwal luar
          </div>
          <div>
            <b>{totalKegiatanBulan}</b>
            total agenda bulan {BULAN_NAMA[activeMonth]}
          </div>
          <div>
            <b>{Math.max(0, totalDays - targetDay)}</b>
            hari tersisa di bulan ini
          </div>
        </div>
      )}

      <div className="cols">
        <div className="card big">
          <h2>
            {isCurrentMonth ? 'Hari Ini · ' : ''}
            {dowName(targetDay)}, {targetDay} {BULAN_NAMA[activeMonth]}
          </h2>
          <div className="sub">{todayEvents.length} kegiatan pegawai</div>
          {todayEvents.length === 0 ? (
            <div className="none">Tidak ada kegiatan tercatat</div>
          ) : (
            todayEvents.slice(0, maxToday).map((x, idx) => (
              <div className="it" key={`${x.nm}-${idx}`}>
                <span>{x.nm}</span>
                <span className={`tag sec-${x.c}`}>{x.l}</span>
              </div>
            ))
          )}
        </div>

        {upcomingDays.map((d) => {
          const list = eventsAt(d);
          return (
            <div className="card" key={d}>
              <h2>
                {dowName(d)}, {d} {BULAN_SINGKAT[activeMonth]}
              </h2>
              <div className="sub">
                {list.length} kegiatan · {d - targetDay} hari lagi
              </div>
              {list.slice(0, maxUp).map((x, idx) => (
                <div className="it" key={`${x.nm}-${idx}`}>
                  <span>{x.nm}</span>
                  <span className={`tag sec-${x.c}`}>{x.l}</span>
                </div>
              ))}
            </div>
          );
        })}

        {upcomingDays.length < 2 && (
          <div className="card">
            <h2>
              Rekap Per Seksi ({targetDay} {BULAN_SINGKAT[activeMonth]})
            </h2>
            <div className="sub">Distribusi kegiatan pegawai</div>
            {secBreakdown.length === 0 ? (
              <div className="none">Belum ada kegiatan</div>
            ) : (
              secBreakdown.map((s) => (
                <div className="it" key={s.key}>
                  <span>{s.name}</span>
                  <b>{s.count} orang</b>
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </>
  );
}

/* ==================== SLIDE 3: PROFIL ==================== */
function ProfilSlideViewImpl({ slide }: { slide: SlideConfig }) {
  const c = (slide.content || {}) as Partial<ProfilSlideContent>;
  const metrics = c.metrics || [];
  const kecamatan = c.kecamatan || [];
  const services = c.services || [];

  return (
    <div className="kuansing-layout">
      <div className="ks-hero">
        {c.watermarkText && <div className="ks-watermark">{c.watermarkText}</div>}
        <div>
          <div className="ks-tag">{c.tag || '📊 SEKILAS WILAYAH & LAYANAN'}</div>
          <h2>
            {c.heroTitle || 'Menyediakan Data Statistik Berkualitas untuk'}{' '}
            <span>{c.heroHighlight || 'Bumi Pacu Jalur'}</span>
          </h2>
          <p className="ks-desc">{c.heroDesc}</p>
          <div
            className="ks-metrics"
            style={{
              gridTemplateColumns: `repeat(${Math.max(1, Math.min(4, metrics.length || 3))}, 1fr)`,
            }}
          >
            {metrics.map((m, i) => (
              <div className="ks-m" key={i}>
                <b>{m.value}</b>
                <span>{m.label}</span>
              </div>
            ))}
          </div>
        </div>
        <div className="ks-kec">
          <div className="ks-kec-title">{c.kecTitle}</div>
          <div className="kec-chips">
            {kecamatan.map((k, i) => (
              <i key={`${k}-${i}`}>{k}</i>
            ))}
          </div>
        </div>
      </div>

      <div className="ks-right">
        <div className="ks-box">
          <h3>{c.serviceTitle || '🏛️ Layanan Publik & Kegiatan Strategis'}</h3>
          <div className="ks-list">
            {services.map((s, i) => (
              <div className="ks-li" key={i}>
                <b>{s.num}</b>
                <span>
                  <b>{s.bold}</b> {s.text}
                </span>
              </div>
            ))}
          </div>
        </div>
        <div className="pst-banner">
          <div>
            <strong>{c.pstTitle}</strong>
            <span>{c.pstDesc}</span>
          </div>
          {c.pstUrl && <div className="pst-url">{c.pstUrl}</div>}
        </div>
      </div>
    </div>
  );
}

/* ==================== SLIDE 4: INFOGRAFIS ==================== */
function InfografisSlideViewImpl({
  slide,
  theme,
}: {
  slide: SlideConfig;
  theme: DashboardTheme;
}) {
  const c = (slide.content || {}) as Partial<InfografisSlideContent>;
  const cards = c.cards || [];
  const cols = slide.styleOverride?.gridCols || c.gridCols || Math.min(4, Math.max(1, cards.length || 3));

  return (
    <div className="info-gallery-wrap">
      <div className="info-gallery-head">
        <h2>
          {c.headTitle || '📈 INFOGRAFIS INDIKATOR MAKRO'}{' '}
          <span>{c.headHighlight || 'KABUPATEN KUANTAN SINGINGI'}</span>
        </h2>
        <small>{c.headSub}</small>
      </div>
      <div
        className="info-trio"
        style={{ '--info-cols': cols } as CSSProperties}
      >
        {cards.map((card, i) => {
          const variant = (card.neonVariant || (((i % 3) + 1) as 1 | 2 | 3)) as 1 | 2 | 3;
          const accent = card.accentColor || theme.accent;
          return (
            <div
              className="info-card"
              key={card.id || i}
              data-variant={variant}
              style={{ '--cardAccent': accent } as CSSProperties}
            >
              {theme.neonBorderEnabled && (
                <NeonFrameSvg
                  variant={variant}
                  color={accent}
                  strokeWidth={theme.neonStrokeWidth}
                  className="info-neon-svg"
                />
              )}
              <div className="info-img-box">
                {card.imageUrl ? (
                  <img
                    decoding="async"
                    src={card.imageUrl}
                    alt={card.title}
                    style={{
                      objectFit: card.imageFit || 'contain',
                      transform: card.imageScale && card.imageScale !== 1 ? `scale(${card.imageScale})` : undefined,
                      transition: 'transform 0.25s ease',
                    }}
                  />
                ) : (
                  <div style={{ color: 'var(--mut)', fontSize: '0.85rem' }}>
                    Belum ada gambar
                  </div>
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
}

/* ==================== SLIDE 5: POSTER PENGHARGAAN ==================== */
interface PosterSlideProps {
  slide: SlideConfig;
  photoIdx: number;
  prevPhotoIdx: number;
  onSelectPhoto: (idx: number) => void;
  defaultPhotoSec: number;
}

function PosterSlideViewImpl({
  slide,
  photoIdx,
  prevPhotoIdx,
  onSelectPhoto,
  defaultPhotoSec,
}: PosterSlideProps) {
  const c = (slide.content || {}) as Partial<PosterSlideContent>;
  const list = c.slides || [];
  const eachSec = c.photoEachSec || defaultPhotoSec || 5;

  return (
    <div className="info-gallery-wrap">
      <div className="info-gallery-head">
        <h2>
          {c.headTitle || '🏆 CAPAIAN PRESTASI'}{' '}
          <span>{c.headHighlight}</span>
        </h2>
        <small>{c.headSub || `Tayang Otomatis · ${eachSec} Detik Per Slide`}</small>
      </div>
      <div className="photo-stage">
        <div
          className="p-bars"
          style={{ gridTemplateColumns: `repeat(${Math.max(1, list.length)}, 1fr)` }}
        >
          {list.map((_, i) => (
            <div
              key={i}
              className={`p-seg ${i < photoIdx ? 'done' : i === photoIdx ? 'run' : ''}`}
            >
              <i
                key={i === photoIdx ? `run-${photoIdx}` : `idle-${i}`}
                style={{
                  animationDuration: i === photoIdx ? `${eachSec}s` : undefined,
                }}
              />
            </div>
          ))}
        </div>

        {c.showThumbs !== false && list.length > 1 && (
          <div className="p-thumbs">
            {list.map((item, i) => (
              <div
                key={item.id || i}
                className={`p-thumb ${i === photoIdx ? 'active' : ''}`}
                onClick={() => onSelectPhoto(i)}
                title={item.title}
              >
                <img decoding="async" src={item.src} alt={item.title} />
              </div>
            ))}
          </div>
        )}

        <div style={{ position: 'relative', width: '100%', height: '100%' }}>
          {list.map((item, i) => {
            const cls = [
              'p-slide',
              i === photoIdx ? 'active' : '',
              i === prevPhotoIdx && i !== photoIdx ? 'leave' : '',
            ]
              .filter(Boolean)
              .join(' ');
            return (
              <div className={cls} key={item.id || i}>
                <img
                  className="p-main-img"
                  decoding="async"
                  src={item.src}
                  alt={item.title}
                  style={{
                    objectFit: item.imageFit || 'contain',
                    transform: item.imageScale && item.imageScale !== 1 ? `scale(${item.imageScale})` : undefined,
                  }}
                />
                <div className="p-caption">
                  <div>
                    <h3>{item.title}</h3>
                    <p>{item.desc}</p>
                  </div>
                  {c.showCounter !== false && (
                    <div className="p-counter">
                      SLIDE {i + 1} / {list.length}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

/* ==================== SLIDE 6: VIDEO ==================== */
interface VideoSlideProps {
  slide: SlideConfig;
  videoRef: RefObject<HTMLVideoElement | null>;
  activeItemIndex: number;
  isImageMode: boolean;
  imageSrc: string;
  badgeText: string;
  missingMessage: string | null;
}

function VideoSlideViewImpl({
  slide,
  videoRef,
  activeItemIndex,
  isImageMode,
  imageSrc,
  badgeText,
  missingMessage,
}: VideoSlideProps) {
  const c = (slide.content || {}) as Partial<VideoSlideContent>;
  const activeItem = (c.items || [])[activeItemIndex];
  const mediaStyle: CSSProperties = {
    objectFit: activeItem?.mediaFit || 'contain',
    transform:
      activeItem?.mediaScale && activeItem.mediaScale !== 1
        ? `scale(${activeItem.mediaScale})`
        : undefined,
  };

  return (
    <div className="info-gallery-wrap">
      <div className="info-gallery-head">
        <h2>
          {c.headTitle || '🎬 TAYANGAN VIDEO'}{' '}
          <span>{c.headHighlight || 'BPS KABUPATEN KUANTAN SINGINGI'}</span>
        </h2>
        <small>{c.headSub}</small>
      </div>
      <div className="video-stage">
        <div className="vid-badge">
          <span className="vid-rec" />
          <span>{badgeText || 'VIDEO TAYANGAN UTAMA'}</span>
        </div>
        <video
          ref={videoRef}
          playsInline
          preload="auto"
          style={{ ...mediaStyle, display: isImageMode ? 'none' : 'block' }}
        />
        {isImageMode && imageSrc && (
          <img
            className="vid-photo"
            src={imageSrc}
            alt={badgeText}
            decoding="async"
            style={mediaStyle}
          />
        )}
        {missingMessage && (
          <div className="vid-fallback">
            <b>File Media Tidak Ditemukan</b>
            <span>{missingMessage}</span>
          </div>
        )}
      </div>
    </div>
  );
}

/* ==================== SLIDE 7: PETUGAS AZAN ==================== */
export interface PrayerSnapshot {
  times: Record<'subuh' | 'zuhur' | 'ashar' | 'maghrib' | 'isya', string>;
  states: Record<'subuh' | 'zuhur' | 'ashar' | 'maghrib' | 'isya', 'before' | 'live' | 'after'>;
  nextKey: 'subuh' | 'zuhur' | 'ashar' | 'maghrib' | 'isya' | null;
  bannerLive: boolean;
  bannerLabel: string;
  bannerTitle: string;
  bannerCountdown: string;
  officerToday: AzanScheduleEntry | null;
  statusLine: string;
}

const PRAYER_NAMES: Array<['subuh' | 'zuhur' | 'ashar' | 'maghrib' | 'isya', string]> = [
  ['subuh', 'Subuh'],
  ['zuhur', 'Zuhur'],
  ['ashar', 'Ashar'],
  ['maghrib', 'Maghrib'],
  ['isya', 'Isya'],
];

function AzanSlideViewImpl({
  slide,
  theme,
  snapshot,
}: {
  slide: SlideConfig;
  theme: DashboardTheme;
  snapshot: PrayerSnapshot;
}) {
  const c = (slide.content || {}) as Partial<AzanSlideContent>;
  const zuhurColor = c.zuhurColor || '#3f9f47';
  const asharColor = c.asharColor || '#ff3636';

  return (
    <div className="info-gallery-wrap">
      <div className="info-gallery-head">
        <h2>
          {c.headTitle || '🕌 PETUGAS AZAN'}{' '}
          <span>{c.headHighlight || 'ZUHUR & ASHAR'}</span>
        </h2>
        <small>{c.headSub}</small>
      </div>

      <div className={`az-banner ${snapshot.bannerLive ? 'live' : ''}`}>
        <div>
          <small>{snapshot.bannerLabel}</small>
          <div className="az-bn-title">{snapshot.bannerTitle}</div>
        </div>
        <div className="az-bn-cd">{snapshot.bannerCountdown}</div>
      </div>

      <div className="az-grid">
        {(['zuhur', 'ashar'] as const).map((p) => {
          const st = snapshot.states[p];
          const color = p === 'zuhur' ? zuhurColor : asharColor;
          const officer = snapshot.officerToday?.[p] || '';
          return (
            <div
              key={p}
              className={`az-card st-${st}`}
              style={{ '--azAccent': color } as CSSProperties}
            >
              {theme.neonBorderEnabled && (
                <NeonFrameSvg
                  variant={p === 'zuhur' ? 1 : 2}
                  color={color}
                  strokeWidth={theme.neonStrokeWidth}
                  className="neon-frame-svg"
                />
              )}
              <div className="az-top">
                <div className="az-ico">{p === 'zuhur' ? '☀️' : '🌤️'}</div>
                <div>
                  <div className="az-pn">{p === 'zuhur' ? 'AZAN ZUHUR' : 'AZAN ASHAR'}</div>
                  <div className="az-pt">
                    {snapshot.times[p]}
                    <small>WIB</small>
                  </div>
                </div>
                <div className="az-chip">
                  {st === 'before' ? 'Menunggu' : st === 'live' ? '🔔 SEDANG AZAN' : 'Selesai'}
                </div>
              </div>
              <div className="az-body">
                <div className="az-rip">
                  <i />
                  <i />
                  <i />
                </div>
                <div className="az-reveal">
                  <small>PETUGAS AZAN {p.toUpperCase()}</small>
                  <div className={`az-name ${officer ? '' : 'nodata'}`}>
                    {officer
                      ? Array.from(officer).map((ch, idx) => (
                          <span
                            key={`${ch}-${idx}`}
                            style={{ animationDelay: `${idx * 0.06 + 0.12}s` }}
                          >
                            {ch === ' ' ? '\u00A0' : ch}
                          </span>
                        ))
                      : 'Belum ada jadwal petugas'}
                  </div>
                  {officer && <div className="az-role">Muazin hari ini</div>}
                  <div className="az-wave">
                    {Array.from({ length: 22 }, (_, i) => (
                      <i key={i} style={{ animationDelay: `${(i % 11) * 0.07}s` }} />
                    ))}
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {c.showFivePrayers !== false && (
        <div className="az-times">
          {PRAYER_NAMES.map(([k, label]) => {
            const st = snapshot.states[k];
            const cls = [
              'az-t',
              st === 'live' ? 'live' : st === 'after' ? 'past' : '',
              snapshot.nextKey === k && !snapshot.bannerLive ? 'next' : '',
            ]
              .filter(Boolean)
              .join(' ');
            return (
              <div className={cls} key={k}>
                <span className="az-t-n">{label}</span>
                <b>{snapshot.times[k]}</b>
              </div>
            );
          })}
        </div>
      )}

      {c.showFooterStatus !== false && (
        <div className="az-foot">{snapshot.statusLine}</div>
      )}
    </div>
  );
}

/* ==================== SLIDE CUSTOM TAMBAHAN ==================== */
function CustomSlideViewImpl({ slide }: { slide: SlideConfig }) {
  const c = (slide.content || {}) as Partial<CustomSlideContent>;
  const layout = c.layout || 'hero-image';
  const cards = c.cards || [];
  const cols = slide.styleOverride?.gridCols || Math.min(4, Math.max(1, cards.length || 3));

  return (
    <div className="info-gallery-wrap">
      <div className="info-gallery-head">
        <h2>
          {c.heading || slide.title}{' '}
          {c.highlight && <span>{c.highlight}</span>}
        </h2>
        <small>{c.badge || slide.subtitle}</small>
      </div>

      {layout === 'hero-image' && (
        <div className="custom-panel">
          {c.mediaUrl ? (
            <div className="custom-hero-media">
              <img
                src={c.mediaUrl}
                alt={c.heading || slide.title}
                style={{ objectFit: c.mediaFit || 'contain' }}
              />
            </div>
          ) : null}
          {(c.body || c.ctaUrl) && (
            <div className="pst-banner">
              <div>
                <strong>{c.heading || slide.title}</strong>
                <span>{c.body}</span>
              </div>
              {c.ctaUrl && <div className="pst-url">{c.ctaText || c.ctaUrl}</div>}
            </div>
          )}
        </div>
      )}

      {layout === 'video-full' && (
        <div className="video-stage">
          <div className="vid-badge">
            <span className="vid-rec" />
            <span>{c.badge || slide.title}</span>
          </div>
          {c.mediaUrl ? (
            <video src={c.mediaUrl} autoPlay loop muted playsInline />
          ) : (
            <div className="vid-fallback">
              <b>Video Belum Diunggah</b>
              <span>Unggah video melalui Panel Admin untuk slide ini.</span>
            </div>
          )}
        </div>
      )}

      {layout === 'split-media' && (
        <div className="custom-split">
          <div className="ks-hero">
            <div>
              {c.badge && <div className="ks-tag">{c.badge}</div>}
              <h2>
                {c.heading || slide.title}{' '}
                {c.highlight && <span>{c.highlight}</span>}
              </h2>
              <p className="ks-desc" style={{ whiteSpace: 'pre-line' }}>
                {c.body}
              </p>
            </div>
            {c.ctaUrl && (
              <div className="pst-banner">
                <div>
                  <strong>{c.ctaText || 'Informasi Lengkap'}</strong>
                </div>
                <div className="pst-url">{c.ctaUrl}</div>
              </div>
            )}
          </div>
          <div className="custom-hero-media">
            {c.mediaUrl ? (
              c.mediaIsVideo || /\.(mp4|webm|ogg|mov)(\?|$)/i.test(c.mediaUrl) ? (
                <video src={c.mediaUrl} autoPlay loop muted playsInline style={{ objectFit: c.mediaFit || 'contain' }} />
              ) : (
                <img src={c.mediaUrl} alt={c.heading || slide.title} style={{ objectFit: c.mediaFit || 'contain' }} />
              )
            ) : (
              <div style={{ color: 'var(--mut)', padding: '2rem', textAlign: 'center' }}>
                Unggah gambar/video di Panel Admin
              </div>
            )}
          </div>
        </div>
      )}

      {layout === 'cards-grid' && (
        <div className="custom-panel">
          {c.body && <p className="ks-desc" style={{ marginTop: 0 }}>{c.body}</p>}
          <div
            className="custom-cards-grid"
            style={{ '--custom-cols': cols } as CSSProperties}
          >
            {cards.map((card, i) => (
              <div className="custom-card-item" key={card.id || i}>
                {card.imageUrl && (
                  <div style={{ flex: 1, minHeight: 0, overflow: 'hidden', borderRadius: '0.6rem' }}>
                    <img
                      src={card.imageUrl}
                      alt={card.title}
                      style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                    />
                  </div>
                )}
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  {card.icon && <span style={{ fontSize: '1.5rem' }}>{card.icon}</span>}
                  <b style={{ fontSize: '1.05rem', color: 'var(--tx)' }}>{card.title}</b>
                </div>
                {card.value && (
                  <div
                    style={{
                      fontSize: '2rem',
                      fontWeight: 900,
                      color: card.badgeColor || 'var(--accent-d)',
                      lineHeight: 1.1,
                    }}
                  >
                    {card.value}
                  </div>
                )}
                {card.description && (
                  <p style={{ fontSize: '0.84rem', color: 'var(--mut)', lineHeight: 1.4 }}>
                    {card.description}
                  </p>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {layout === 'announcement-banner' && (
        <div
          className="custom-panel"
          style={{
            justifyContent: 'center',
            alignItems: 'center',
            textAlign: 'center',
            padding: '2.5rem',
          }}
        >
          {c.badge && <div className="ks-tag" style={{ fontSize: '0.9rem' }}>{c.badge}</div>}
          <h2 style={{ fontSize: '2.6rem', fontWeight: 900, color: 'var(--tx)', maxWidth: '80%' }}>
            {c.heading || slide.title}{' '}
            {c.highlight && <span style={{ color: 'var(--accent-d)' }}>{c.highlight}</span>}
          </h2>
          {c.body && (
            <p style={{ fontSize: '1.2rem', color: 'var(--mut)', maxWidth: '72%', lineHeight: 1.6, whiteSpace: 'pre-line' }}>
              {c.body}
            </p>
          )}
          {c.ctaUrl && (
            <div className="pst-url" style={{ fontSize: '1rem', padding: '0.55rem 1.3rem', marginTop: '0.6rem' }}>
              {c.ctaText ? `${c.ctaText} · ${c.ctaUrl}` : c.ctaUrl}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/* Dibungkus memo agar slide tidak digambar ulang tiap detik (jam / countdown) saat video diputar. */
export const OverlayItemsLayer = memo(OverlayItemsLayerImpl);
export const MatrixSlideView = memo(MatrixSlideViewImpl);
export const AgendaSlideView = memo(AgendaSlideViewImpl);
export const ProfilSlideView = memo(ProfilSlideViewImpl);
export const InfografisSlideView = memo(InfografisSlideViewImpl);
export const PosterSlideView = memo(PosterSlideViewImpl);
export const VideoSlideView = memo(VideoSlideViewImpl);
export const AzanSlideView = memo(AzanSlideViewImpl);
export const CustomSlideView = memo(CustomSlideViewImpl);
