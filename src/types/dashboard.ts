export type SlideType =
  | 'matrix'
  | 'agenda'
  | 'profil'
  | 'infografis'
  | 'poster'
  | 'video'
  | 'azan'
  | 'custom';

export type MediaCategory =
  | 'logo'
  | 'kepala'
  | 'image'
  | 'infografis'
  | 'poster'
  | 'video'
  | 'music_biasa'
  | 'music_jumat'
  | 'music_hari'
  | 'azan_zuhur'
  | 'azan_ashar'
  | 'panggilan'
  | 'pengumuman'
  | 'custom';

export interface SectionColorConfig {
  name: string;
  bg: string;
  text: string;
}

export interface DashboardIdentity {
  agencyName: string;
  dashboardTitle: string;
  year: number;
  logoUrl: string;
  kepalaPhotoUrl: string;
  kepalaTitle: string;
  tickerMoto: string;
  footerSyncLabel: string;
}

export interface CanvasOverlayItem {
  id: string;
  kind: 'image' | 'text' | 'badge';
  x: number;
  y: number;
  w: number;
  h: number;
  src?: string;
  text?: string;
  bgColor?: string;
  textColor?: string;
  borderColor?: string;
  borderWidth?: number;
  borderRadius?: number;
  fontSizeRem?: number;
  opacity?: number;
  shadow?: boolean;
  fit?: 'contain' | 'cover';
}

export interface DashboardTheme {
  presetId: string;
  accent: string;
  accentDark: string;
  bgStart: string;
  bgMid: string;
  bgEnd: string;
  headerStart: string;
  headerMid: string;
  headerEnd: string;
  headerText: string;
  panelBg: string;
  panelBgEnd: string;
  panelOpacity: number;
  textPrimary: string;
  textMuted: string;
  lineColor: string;
  bannerStart: string;
  bannerEnd: string;
  footerBg: string;
  showBgBlobs: boolean;
  liquidGlass: boolean;
  sections: Record<'y' | 'm' | 'g' | 'o' | 'p' | 'b', SectionColorConfig>;
  fontScale: number;
  headerTitleScale: number;
  clockScale: number;
  logoSizeRem: number;
  avatarSizeRem: number;
  matrixRowHeightRem: number;
  matrixNameColRem: number;
  slidePaddingRem: number;
  cardGapRem: number;
  footerHeightRem: number;
  panelBorderWidth: number;
  panelBorderStyle: 'solid' | 'dashed' | 'dotted' | 'double' | 'none';
  panelBorderColor: string;
  panelBorderRadius: number;
  mediaBorderWidth: number;
  mediaBorderColor: string;
  mediaBorderRadius: number;
  badgeBorderRadius: number;
  shadowIntensity: 'none' | 'soft' | 'medium' | 'strong';
  neonBorderEnabled: boolean;
  neonStrokeWidth: number;
  neonShowCornerRing: boolean;
  neonShowGlow: boolean;
  neonSpeedSec: number;
  headerFloatAnim: boolean;
  headerLoudAnim: boolean;
  slideTransition: 'slide-up' | 'fade' | 'zoom' | 'slide-left' | 'none';
  slideCardAnim: boolean;
  frameMs: number;
  /* Visual Click-to-Edit Layout & Visibility */
  showHeader?: boolean;
  showLogo?: boolean;
  showMonthsBar?: boolean;
  showClock?: boolean;
  showKepalaBar?: boolean;
  showFooter?: boolean;
  headerPaddingY?: number;
  kepalaPaddingY?: number;
  headerOrder?: Array<'brand' | 'months' | 'clock'>;
  mediaScale?: number;
  globalOverlays?: CanvasOverlayItem[];
}

export interface DashboardPlayback {
  focusCurrentMonth: boolean;
  scrollSpeed: number;
  tickerRemPerSec: number;
  photoEachSec: number;
  videoSafetySec: number;
  videoMissingSec: number;
  videoWithSound: boolean;
  videoPauseMusic: boolean;
  musicVolume: number;
  azanVolume: number;
  callVolume: number;
  volumeStep: number;
  volumeUiVisible: boolean;
  volumePanelAutohideSec: number;
  volumeToast: boolean;
  musicWatchdogSec: number;
  musicJumatFallback: boolean;
  musicVolumeHari: Record<string, number>;
  ramMaxMb: number;
}

export interface DashboardIntegrations {
  apiUrl: string;
  syncIntervalSec: number;
  azanApiUrl: string;
  azanSyncIntervalSec: number;
  lat: number;
  lon: number;
  prayerMethod: number;
  kotaLabel: string;
  azanAlertEnabled: boolean;
  azanAlertMin: number;
  azanSoundEnabled: boolean;
  azanMaxMin: number;
  azanNoAudioMin: number;
  azanLateTolSec: number;
  azanTestKeys: boolean;
  panggilEnabled: boolean;
  panggilMenit: number[];
  panggilUlang: number;
  panggilGapSec: number;
  panggilPegawaiDelaySec: number;
  panggilLateTolSec: number;
  panggilMaxSec: number;
  pengumumanEnabled: boolean;
  pengumumanGapSec: number;
  pengumumanLateTolSec: number;
  pengumumanExpireSec: number;
  pengumumanMaxSec: number;
}

export interface SlideStyleOverride {
  accentColor?: string;
  bgColor?: string;
  borderColor?: string;
  borderWidth?: number;
  borderRadius?: number;
  paddingRem?: number;
  titleColor?: string;
  gridCols?: number;
  overlays?: CanvasOverlayItem[];
}

export interface MatrixSlideContent {
  showLegend: boolean;
  showSyncBadge: boolean;
}

export interface AgendaSlideContent {
  showStats: boolean;
  maxItemsToday: number;
  maxItemsUpcoming: number;
}

export interface ProfilMetricItem {
  value: string;
  label: string;
}

export interface ProfilServiceItem {
  num: string;
  bold: string;
  text: string;
}

export interface ProfilSlideContent {
  tag: string;
  heroTitle: string;
  heroHighlight: string;
  heroDesc: string;
  watermarkText: string;
  metrics: ProfilMetricItem[];
  kecTitle: string;
  kecamatan: string[];
  serviceTitle: string;
  services: ProfilServiceItem[];
  pstTitle: string;
  pstDesc: string;
  pstUrl: string;
}

export interface InfografisCardItem {
  id: string;
  title: string;
  pillText: string;
  imageUrl: string;
  accentColor: string;
  neonVariant: 1 | 2 | 3;
  imageScale?: number;
  imageFit?: 'contain' | 'cover';
}

export interface InfografisSlideContent {
  headTitle: string;
  headHighlight: string;
  headSub: string;
  gridCols: number;
  cards: InfografisCardItem[];
}

export interface PosterCardItem {
  id: string;
  src: string;
  title: string;
  desc: string;
  imageScale?: number;
  imageFit?: 'contain' | 'cover';
}

export interface PosterSlideContent {
  headTitle: string;
  headHighlight: string;
  headSub: string;
  photoEachSec: number;
  showThumbs: boolean;
  showCounter: boolean;
  slides: PosterCardItem[];
}

export interface VideoPlaylistItem {
  id: string;
  label: string;
  type: 'video' | 'image';
  url: string;
  fallbackUrls?: string[];
  seconds?: number;
  mediaScale?: number;
  mediaFit?: 'contain' | 'cover';
}

export interface VideoSlideContent {
  headTitle: string;
  headHighlight: string;
  headSub: string;
  items: VideoPlaylistItem[];
}

export interface AzanSlideContent {
  headTitle: string;
  headHighlight: string;
  headSub: string;
  zuhurColor: string;
  asharColor: string;
  showFivePrayers: boolean;
  showFooterStatus: boolean;
}

export interface CustomSlideCardItem {
  id: string;
  icon: string;
  title: string;
  value: string;
  description: string;
  imageUrl?: string;
  badgeColor?: string;
}

export interface CustomSlideContent {
  layout: 'hero-image' | 'video-full' | 'cards-grid' | 'announcement-banner' | 'split-media';
  badge: string;
  heading: string;
  highlight: string;
  body: string;
  mediaUrl: string;
  /** Diisi otomatis oleh cache RAM bila mediaUrl berupa video (URL blob: tidak punya ekstensi). */
  mediaIsVideo?: boolean;
  mediaFit: 'contain' | 'cover';
  ctaText: string;
  ctaUrl: string;
  cards: CustomSlideCardItem[];
}

export type SlideContent =
  | MatrixSlideContent
  | AgendaSlideContent
  | ProfilSlideContent
  | InfografisSlideContent
  | PosterSlideContent
  | VideoSlideContent
  | AzanSlideContent
  | CustomSlideContent
  | Record<string, unknown>;

export interface SlideConfig {
  id: string;
  slug: string;
  type: SlideType;
  title: string;
  subtitle: string;
  enabled: boolean;
  sortOrder: number;
  durationSec: number;
  content: SlideContent;
  styleOverride?: SlideStyleOverride;
}

export interface MediaAssetRecord {
  id: string;
  category: MediaCategory;
  label: string;
  title: string;
  description: string;
  fileName: string;
  fileUrl: string;
  storagePath: string;
  mimeType: string;
  fileSize: number;
  metadata: Record<string, unknown>;
  sortOrder: number;
  isActive: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface AzanScheduleEntry {
  zuhur: string;
  ashar: string;
  notes?: string;
}

export interface DashboardBundle {
  storageMode: 'firebase' | 'local';
  firebaseConfigured?: boolean;
  firebaseAdminConfigured?: boolean;
  firebaseProjectId?: string;
  firebaseError?: string;
  identity: DashboardIdentity;
  theme: DashboardTheme;
  playback: DashboardPlayback;
  integrations: DashboardIntegrations;
  slides: SlideConfig[];
  mediaAssets: MediaAssetRecord[];
  azanSchedules: Record<string, AzanScheduleEntry>;
  updatedAt: string;
}

export type MatrixEventTuple = [number, number, string, 'y' | 'm' | 'g' | 'o' | 'p' | 'b'];
export type MatrixRowTuple = [string, MatrixEventTuple[]];
