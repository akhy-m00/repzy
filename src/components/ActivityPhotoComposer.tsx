import React, { useCallback, useMemo, useRef, useState } from 'react';
import {
  Camera,
  Download,
  HardDrive,
  Image as ImageIcon,
  Move,
  Send,
  Share2,
  Sparkles,
  Sun,
  SwitchCamera,
  X,
} from 'lucide-react';
import type {
  SharedPostMetrics,
  SharedPostType,
} from '../services/socialOnlineService';
import { storageService } from '../services/storageService';

export interface ActivityPhotoData {
  postType: SharedPostType;
  title: string;
  summary: string;
  dateISO: string;
  handle: string;
  metrics: SharedPostMetrics;
}

interface ActivityPhotoComposerProps {
  activity: ActivityPhotoData;
  canPublishOnline: boolean;
  onPublishPhoto?: (payload: {
    imageDataUrl: string;
    note: string;
  }) => Promise<void>;
  onSavedOffline?: () => void;
  onClose?: () => void;
  onNotify?: (msg: string) => void;
}

interface NormalizedPoint {
  x: number; // 0..1
  y: number; // 0..1
}

type PresetPositionKey = 'bottom' | 'middle' | 'top';
type OverlayTextColor = 'white' | 'black';

const TEXT_COLOR_OPTIONS: Array<{
  key: OverlayTextColor;
  label: string;
  swatch: string;
}> = [
  { key: 'white', label: 'Blanc', swatch: '#FFFFFF' },
  { key: 'black', label: 'Noir', swatch: '#0A0A0A' },
];

const PRESET_POSITIONS: Array<{
  key: PresetPositionKey;
  label: string;
  x: number;
  y: number;
}> = [
  { key: 'bottom', label: 'En bas', x: 0.5, y: 0.84 },
  { key: 'middle', label: 'Au milieu', x: 0.5, y: 0.5 },
  { key: 'top', label: 'En haut', x: 0.5, y: 0.22 },
];

// Tracé stylisé minimaliste de parcours utilisé pour les courses manuelles sans GPS
const FALLBACK_STYLIZED_ROUTE: NormalizedPoint[] = [
  { x: 0.08, y: 0.78 },
  { x: 0.22, y: 0.68 },
  { x: 0.34, y: 0.38 },
  { x: 0.5, y: 0.52 },
  { x: 0.68, y: 0.24 },
  { x: 0.84, y: 0.34 },
  { x: 0.92, y: 0.18 },
];

function extractNormalizedRoute(
  rawPoints?: Array<{ lat: number; lon?: number; lng?: number }>
): { points: NormalizedPoint[]; isRealGps: boolean } {
  const valid = (rawPoints ?? [])
    .map((p) => ({
      lat: Number(p.lat),
      lon: Number(p.lon ?? p.lng),
    }))
    .filter((p) => Number.isFinite(p.lat) && Number.isFinite(p.lon));

  if (valid.length < 2) {
    return { points: FALLBACK_STYLIZED_ROUTE, isRealGps: false };
  }

  // Sous-échantillonnage doux si le tracé contient beaucoup de points pour une courbe fluide
  const maxPts = 120;
  const sampled =
    valid.length <= maxPts
      ? valid
      : valid.filter(
          (_, idx) =>
            idx === 0 ||
            idx === valid.length - 1 ||
            idx % Math.ceil(valid.length / maxPts) === 0
        );

  const lats = sampled.map((p) => p.lat);
  const lons = sampled.map((p) => p.lon);
  const minLat = Math.min(...lats);
  const maxLat = Math.max(...lats);
  const minLon = Math.min(...lons);
  const maxLon = Math.max(...lons);

  const spanLat = maxLat - minLat;
  const spanLon = maxLon - minLon;
  if (spanLat < 1e-6 && spanLon < 1e-6) {
    return { points: FALLBACK_STYLIZED_ROUTE, isRealGps: false };
  }

  const maxSpan = Math.max(spanLat, spanLon);
  const offsetX = (maxSpan - spanLon) / 2;
  const offsetY = (maxSpan - spanLat) / 2;
  const pad = 0.1;
  const inner = 1 - pad * 2;

  const points: NormalizedPoint[] = sampled.map((p) => ({
    x: pad + ((p.lon - minLon + offsetX) / maxSpan) * inner,
    y: pad + (1 - (p.lat - minLat + offsetY) / maxSpan) * inner,
  }));

  return { points, isRealGps: true };
}

function buildDisplayStats(activity: ActivityPhotoData): {
  isCardio: boolean;
  isVerified: boolean;
  primaryLabel: string;
  primaryValue: string;
  secondaryStats: Array<{ label: string; value: string }>;
  subtitle: string;
} {
  const isCardio = activity.postType === 'cardio';
  const isVerified = Boolean(activity.metrics.verified);
  if (isCardio) {
    const dist =
      activity.metrics.distanceKm !== undefined
        ? `${activity.metrics.distanceKm.toFixed(2)} km`
        : '0.00 km';
    const dur = activity.metrics.durationLabel || '00:00';
    const pace = activity.metrics.paceOrSpeed || '--:-- /km';
    return {
      isCardio: true,
      isVerified,
      primaryLabel: 'DISTANCE',
      primaryValue: dist,
      secondaryStats: [
        { label: 'TEMPS', value: dur },
        { label: 'ALLURE', value: pace },
      ],
      subtitle: `${activity.handle} · ${activity.dateISO}`,
    };
  }

  const totalReps = activity.metrics.totalReps;
  const hasReps = typeof totalReps === 'number' && totalReps > 0;
  const primaryLabel = hasReps ? 'TOTAL RÉPÉTITIONS' : 'VOLUME';
  const primaryValue = hasReps
    ? `${totalReps.toLocaleString('fr-FR')} REPS`
    : activity.metrics.volumeKg !== undefined
      ? `${activity.metrics.volumeKg.toLocaleString('fr-FR')} kg`
      : activity.title;

  const exCount = activity.metrics.exercisesCount;
  const setsCount = activity.metrics.setsCount;
  const exSummary =
    exCount !== undefined && setsCount !== undefined
      ? `${exCount} exo${exCount > 1 ? 's' : ''} · ${setsCount} sér.`
      : setsCount !== undefined
        ? `${setsCount} séries`
        : activity.summary || 'Séance validée';
  const durFromSeconds = (() => {
    const sec = activity.metrics.durationSeconds;
    if (typeof sec !== 'number' || !Number.isFinite(sec) || sec <= 0) {
      return '';
    }
    const whole = Math.floor(sec);
    const h = Math.floor(whole / 3600);
    const m = Math.floor((whole % 3600) / 60);
    const s = whole % 60;
    return h > 0
      ? `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
      : `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  })();
  const dur = activity.metrics.durationLabel || durFromSeconds || '00:00';

  return {
    isCardio: false,
    isVerified,
    primaryLabel,
    primaryValue,
    secondaryStats: [
      { label: 'EXERCICES', value: exSummary },
      { label: 'TEMPS TOTAL', value: dur },
    ],
    subtitle: `${activity.handle} · ${activity.dateISO}`,
  };
}

const STORY_WIDTH = 1080;
const STORY_HEIGHT = 1920;
const CANVAS_FONT_FAMILY =
  'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';
const BRIGHTEN_CSS_FILTER = 'brightness(1.14) contrast(1.06) saturate(1.04)';

const REPZY_LOGO_PATHS = [
  'M18 0H142C179 0 202 22 202 52C202 79 181 98 152 98H146V37H54L18 0Z',
  'M70 57H124L0 179V127L70 57Z',
  'M122 85L214 179H161L122 139L83 179H30L122 85Z',
] as const;

function drawRepzyCanvasLogo(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  height: number,
  textColor: string
): void {
  const scale = height / 179;
  const symbolW = (214 / 179) * height;

  ctx.save();
  ctx.translate(x, y);

  // Vrai symbole vectoriel officiel [R] de RepzyLogo (100 % vectoriel hors-ligne, viewBox 214x179)
  ctx.save();
  ctx.scale(scale, scale);
  ctx.fillStyle = '#4EE388';
  if (typeof Path2D === 'function') {
    for (const d of REPZY_LOGO_PATHS) {
      try {
        ctx.fill(new Path2D(d));
      } catch {
        // Ignore unsupported SVG path syntax
      }
    }
  } else {
    // Fallback vectoriel minimal si Path2D indisponible
    ctx.fillRect(18, 0, 140, 38);
    ctx.fillRect(18, 0, 38, 179);
  }
  ctx.restore();

  // Lettres EPZY fusionnées juste à côté (polices système locales, 100 % hors-ligne)
  const fontSize = Math.round(height * 0.84);
  const wordX = symbolW + Math.max(2, Math.round(height * 0.08));
  const wordY = height * 0.54;

  ctx.fillStyle = textColor;
  ctx.font = `800 ${fontSize}px ${CANVAS_FONT_FAMILY}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  if ('letterSpacing' in ctx) {
    try {
      (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing =
        `${(0.05 * fontSize).toFixed(2)}px`;
    } catch {
      // Ignore unsupported letterSpacing
    }
  }
  ctx.fillText('EPZY', wordX, wordY);
  ctx.restore();
}

function drawCanvasRouteTrace(
  ctx: CanvasRenderingContext2D,
  points: NormalizedPoint[],
  boxX: number,
  boxY: number,
  boxW: number,
  boxH: number
): void {
  if (points.length < 2) return;
  const toXY = (p: NormalizedPoint) => ({
    x: boxX + p.x * boxW,
    y: boxY + p.y * boxH,
  });

  const drawSmoothPath = () => {
    ctx.beginPath();
    const first = toXY(points[0]);
    ctx.moveTo(first.x, first.y);
    for (let i = 1; i < points.length - 1; i++) {
      const curr = toXY(points[i]);
      const next = toXY(points[i + 1]);
      const midX = (curr.x + next.x) / 2;
      const midY = (curr.y + next.y) / 2;
      ctx.quadraticCurveTo(curr.x, curr.y, midX, midY);
    }
    const last = toXY(points[points.length - 1]);
    ctx.lineTo(last.x, last.y);
  };

  // Halo lumineux vert menthe
  ctx.save();
  ctx.strokeStyle = 'rgba(78, 227, 136, 0.35)';
  ctx.lineWidth = Math.max(6, boxW * 0.09);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  drawSmoothPath();
  ctx.stroke();

  // Tracé vectoriel net vert menthe
  ctx.strokeStyle = '#4EE388';
  ctx.lineWidth = Math.max(3, boxW * 0.045);
  drawSmoothPath();
  ctx.stroke();

  // Point de départ blanc
  const start = toXY(points[0]);
  const dotR = Math.max(4, boxW * 0.045);
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.arc(start.x, start.y, dotR, 0, Math.PI * 2);
  ctx.fill();

  // Point d'arrivée vert menthe avec contour blanc
  const end = toXY(points[points.length - 1]);
  ctx.fillStyle = '#4EE388';
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = Math.max(1.5, dotR * 0.35);
  ctx.beginPath();
  ctx.arc(end.x, end.y, dotR * 1.15, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function renderFinalCanvas(
  canvas: HTMLCanvasElement,
  img: HTMLImageElement,
  activity: ActivityPhotoData,
  pos: { x: number; y: number },
  textTone: OverlayTextColor,
  brightenPhoto: boolean
): string {
  const w = STORY_WIDTH;
  const h = STORY_HEIGHT;

  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  // Lissage haute précision pour une netteté Full HD sans pixelisation
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  // Fond noir de sécurité avant dessin cover
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, w, h);

  // 1. Recadrage propre en object-fit: cover centré (0 déformation, 100 % luminosité naturelle)
  const srcW = img.naturalWidth || img.width || w;
  const srcH = img.naturalHeight || img.height || h;
  const targetRatio = w / h; // 9:16
  const srcRatio = srcW / srcH;

  let sx = 0;
  let sy = 0;
  let sWidth = srcW;
  let sHeight = srcH;
  if (srcRatio > targetRatio) {
    sWidth = srcH * targetRatio;
    sx = (srcW - sWidth) / 2;
  } else if (srcRatio < targetRatio) {
    sHeight = srcW / targetRatio;
    sy = (srcH - sHeight) / 2;
  }

  let appliedNativeFilter = false;
  ctx.save();
  if (brightenPhoto && 'filter' in ctx) {
    try {
      ctx.filter = BRIGHTEN_CSS_FILTER;
      appliedNativeFilter = ctx.filter !== 'none';
    } catch {
      appliedNativeFilter = false;
    }
  }
  ctx.drawImage(img, sx, sy, sWidth, sHeight, 0, 0, w, h);
  ctx.restore();

  // Fallback doux pour navigateurs sans ctx.filter (ex. anciens WebViews iOS)
  if (brightenPhoto && !appliedNativeFilter) {
    ctx.save();
    try {
      ctx.globalCompositeOperation = 'screen';
      ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
      ctx.fillRect(0, 0, w, h);
    } catch {
      // Ignore unsupported composite mode
    }
    ctx.restore();
  }

  // 2. Dégradés discrets uniquement en haut (logo) et en bas (~30 % inférieurs pour les stats)
  //    Le centre de la photo (16 % -> 68 %) reste à 100 % sans aucun voile sombre.
  const isWhite = textTone === 'white';
  const topGrad = ctx.createLinearGradient(0, 0, 0, Math.round(h * 0.16));
  if (isWhite) {
    topGrad.addColorStop(0, 'rgba(0, 0, 0, 0.42)');
    topGrad.addColorStop(0.6, 'rgba(0, 0, 0, 0.16)');
    topGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  } else {
    topGrad.addColorStop(0, 'rgba(255, 255, 255, 0.46)');
    topGrad.addColorStop(0.6, 'rgba(255, 255, 255, 0.16)');
    topGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
  }
  ctx.fillStyle = topGrad;
  ctx.fillRect(0, 0, w, Math.round(h * 0.16));

  const bottomStartY = Math.round(h * 0.68);
  const bottomGrad = ctx.createLinearGradient(0, bottomStartY, 0, h);
  if (isWhite) {
    bottomGrad.addColorStop(0, 'rgba(0, 0, 0, 0)');
    bottomGrad.addColorStop(0.45, 'rgba(0, 0, 0, 0.38)');
    bottomGrad.addColorStop(1, 'rgba(0, 0, 0, 0.72)');
  } else {
    bottomGrad.addColorStop(0, 'rgba(255, 255, 255, 0)');
    bottomGrad.addColorStop(0.45, 'rgba(255, 255, 255, 0.42)');
    bottomGrad.addColorStop(1, 'rgba(255, 255, 255, 0.76)');
  }
  ctx.fillStyle = bottomGrad;
  ctx.fillRect(0, bottomStartY, w, h - bottomStartY);

  // 3. Métriques et palette Blanc / Noir avec ombre légère
  const stats = buildDisplayStats(activity);
  const route = extractNormalizedRoute(activity.metrics.routePoints);
  const mainTextColor = isWhite ? '#FFFFFF' : '#0A0A0A';
  const subTextColor = isWhite
    ? 'rgba(255, 255, 255, 0.90)'
    : 'rgba(10, 10, 10, 0.84)';
  const labelTextColor = isWhite
    ? 'rgba(255, 255, 255, 0.78)'
    : 'rgba(10, 10, 10, 0.72)';

  const padX = Math.round(w * 0.065); // ~70 px

  // Bandeau supérieur discret : Logo [R]EPZY + badge VÉRIFIÉ + handle/date
  ctx.save();
  ctx.shadowColor = isWhite
    ? 'rgba(0, 0, 0, 0.55)'
    : 'rgba(255, 255, 255, 0.45)';
  ctx.shadowBlur = 14;
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = isWhite ? 3 : 0;

  const headerTop = Math.round(h * 0.042); // ~80 px
  const logoH = 54;
  drawRepzyCanvasLogo(ctx, padX, headerTop, logoH, mainTextColor);

  if (stats.isVerified) {
    const badgeFontSize = 22;
    const badgeText = '✓ VÉRIFIÉ';
    ctx.save();
    ctx.shadowColor = 'transparent';
    ctx.font = `900 ${badgeFontSize}px ${CANVAS_FONT_FAMILY}`;
    const badgeTextW = ctx.measureText(badgeText).width;
    const badgePadX = 18;
    const badgeW = badgeTextW + badgePadX * 2;
    const badgeH = 40;
    const badgeX = padX + Math.round(logoH * 4.15);
    const badgeY = headerTop + Math.round((logoH - badgeH) / 2);
    const r = Math.round(badgeH / 2);

    ctx.fillStyle = '#4EE388';
    ctx.beginPath();
    ctx.moveTo(badgeX + r, badgeY);
    ctx.lineTo(badgeX + badgeW - r, badgeY);
    ctx.quadraticCurveTo(badgeX + badgeW, badgeY, badgeX + badgeW, badgeY + r);
    ctx.lineTo(badgeX + badgeW, badgeY + badgeH - r);
    ctx.quadraticCurveTo(
      badgeX + badgeW,
      badgeY + badgeH,
      badgeX + badgeW - r,
      badgeY + badgeH
    );
    ctx.lineTo(badgeX + r, badgeY + badgeH);
    ctx.quadraticCurveTo(badgeX, badgeY + badgeH, badgeX, badgeY + badgeH - r);
    ctx.lineTo(badgeX, badgeY + r);
    ctx.quadraticCurveTo(badgeX, badgeY, badgeX + r, badgeY);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#000000';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(badgeText, badgeX + badgeW / 2, badgeY + badgeH / 2 + 1);
    ctx.restore();
  }

  ctx.fillStyle = subTextColor;
  ctx.font = `700 26px ${CANVAS_FONT_FAMILY}`;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'right';
  ctx.fillText(activity.handle, w - padX, headerTop + Math.round(logoH / 2));
  ctx.restore();

  // 4. Bloc statistiques positionné (par défaut dans le tiers inférieur ~30 %, déplaçable au doigt)
  const blockW = w - padX * 2;
  const blockH = stats.isCardio ? 360 : 320;
  const marginX = padX;
  const minTopY = headerTop + logoH + 48;
  const maxTopY = h - blockH - Math.round(h * 0.048);
  const left = Math.max(
    marginX,
    Math.min(w - blockW - marginX, Math.round(pos.x * w - blockW / 2))
  );
  const top = Math.max(
    minTopY,
    Math.min(maxTopY, Math.round(pos.y * h - blockH / 2))
  );

  ctx.save();
  ctx.shadowColor = isWhite
    ? 'rgba(0, 0, 0, 0.65)'
    : 'rgba(255, 255, 255, 0.5)';
  ctx.shadowBlur = 16;
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = isWhite ? 4 : 0;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';

  const routeSize = stats.isCardio ? 240 : 0;
  const statsMaxW = stats.isCardio ? blockW - routeSize - 32 : blockW;

  // Date & titre discret au-dessus de la métrique principale
  ctx.fillStyle = subTextColor;
  ctx.font = `700 26px ${CANVAS_FONT_FAMILY}`;
  ctx.fillText(
    `${activity.dateISO} · ${activity.title}`,
    left,
    top,
    statsMaxW
  );

  // Valeur principale (Total Répétitions / Distance / Volume)
  const primaryTop = top + 46;
  ctx.fillStyle = '#4EE388';
  ctx.font = `800 24px ${CANVAS_FONT_FAMILY}`;
  ctx.fillText(stats.primaryLabel, left, primaryTop);

  ctx.fillStyle = mainTextColor;
  ctx.font = `900 88px ${CANVAS_FONT_FAMILY}`;
  ctx.fillText(stats.primaryValue, left, primaryTop + 32, statsMaxW);

  // 2 métriques secondaires alignées sous la valeur principale (Exercices + Temps total / Allure)
  const subTop = primaryTop + 146;
  const colW = Math.round(statsMaxW / 2);
  stats.secondaryStats.forEach((item, idx) => {
    const cx = left + idx * colW;
    ctx.fillStyle = labelTextColor;
    ctx.font = `700 23px ${CANVAS_FONT_FAMILY}`;
    ctx.fillText(item.label, cx, subTop);

    ctx.fillStyle = idx === 1 ? '#4EE388' : mainTextColor;
    ctx.font = `800 46px ${CANVAS_FONT_FAMILY}`;
    ctx.fillText(item.value, cx, subTop + 32, colW - 12);
  });

  // Tracé GPS vectoriel à droite pour les sorties cardio
  if (stats.isCardio) {
    const rx = left + blockW - routeSize;
    const ry = primaryTop + 12;
    drawCanvasRouteTrace(ctx, route.points, rx, ry, routeSize, routeSize);
  }

  ctx.restore();

  // Export JPEG haute qualité (0.95) pour un rendu Story 9:16 Full HD ultra net
  try {
    const hdOut = canvas.toDataURL('image/jpeg', 0.95);
    if (hdOut && hdOut.startsWith('data:image/')) {
      return hdOut;
    }
  } catch {
    // Fallback qualité standard si mémoire contrainte
  }
  try {
    return canvas.toDataURL('image/jpeg', 0.9);
  } catch {
    return '';
  }
}

export const ActivityPhotoComposer: React.FC<ActivityPhotoComposerProps> = ({
  activity,
  canPublishOnline,
  onPublishPhoto,
  onSavedOffline,
  onClose,
  onNotify,
}) => {
  const [sourceImg, setSourceImg] = useState<HTMLImageElement | null>(null);
  const [photoPreviewUrl, setPhotoPreviewUrl] = useState<string | null>(null);
  const [overlayPos, setOverlayPos] = useState<{ x: number; y: number }>({
    x: 0.5,
    y: 0.84,
  });
  const [textTone, setTextTone] = useState<OverlayTextColor>('white');
  const [brightenPhoto, setBrightenPhoto] = useState<boolean>(false);
  const [isDragging, setIsDragging] = useState(false);
  const [caption, setCaption] = useState<string>('');
  const [publishing, setPublishing] = useState<boolean>(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const overlayRef = useRef<HTMLDivElement | null>(null);
  const dragOffsetRef = useRef<{ dx: number; dy: number }>({ dx: 0, dy: 0 });
  const rearCamRef = useRef<HTMLInputElement | null>(null);
  const frontCamRef = useRef<HTMLInputElement | null>(null);
  const galleryRef = useRef<HTMLInputElement | null>(null);

  const displayStats = useMemo(() => buildDisplayStats(activity), [activity]);
  const routeData = useMemo(
    () => extractNormalizedRoute(activity.metrics.routePoints),
    [activity.metrics.routePoints]
  );

  const svgPolylinePoints = useMemo(
    () =>
      routeData.points
        .map((p) => `${(p.x * 100).toFixed(1)},${(p.y * 100).toFixed(1)}`)
        .join(' '),
    [routeData.points]
  );

  const clampNormalizedPos = useCallback((rawX: number, rawY: number) => {
    const stage = stageRef.current;
    const overlay = overlayRef.current;
    if (!stage || !overlay) {
      return {
        x: Math.max(0.18, Math.min(0.82, rawX)),
        y: Math.max(0.14, Math.min(0.86, rawY)),
      };
    }
    const sRect = stage.getBoundingClientRect();
    const oRect = overlay.getBoundingClientRect();
    if (sRect.width <= 0 || sRect.height <= 0) {
      return { x: 0.5, y: 0.84 };
    }

    const halfW = Math.min(0.46, oRect.width / (2 * sRect.width) + 0.02);
    const halfH = Math.min(0.44, oRect.height / (2 * sRect.height) + 0.02);

    return {
      x: Math.max(halfW, Math.min(1 - halfW, rawX)),
      y: Math.max(Math.max(0.18, halfH), Math.min(1 - halfH, rawY)),
    };
  }, []);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const stage = stageRef.current;
    if (!stage) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);

    const rect = stage.getBoundingClientRect();
    const pointerNormX = (e.clientX - rect.left) / rect.width;
    const pointerNormY = (e.clientY - rect.top) / rect.height;

    dragOffsetRef.current = {
      dx: overlayPos.x - pointerNormX,
      dy: overlayPos.y - pointerNormY,
    };
    setIsDragging(true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDragging) return;
    const stage = stageRef.current;
    if (!stage) return;
    e.preventDefault();

    const rect = stage.getBoundingClientRect();
    const pointerNormX = (e.clientX - rect.left) / rect.width;
    const pointerNormY = (e.clientY - rect.top) / rect.height;

    const next = clampNormalizedPos(
      pointerNormX + dragOffsetRef.current.dx,
      pointerNormY + dragOffsetRef.current.dy
    );
    setOverlayPos(next);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDragging) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    setIsDragging(false);
  };

  const handleSelectPhotoFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    try {
      const file = e.target.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const dataUrl = String(reader.result ?? '');
          if (!dataUrl) {
            onNotify?.('Impossible de lire cette photo.');
            return;
          }
          const img = new Image();
          img.onload = () => {
            setSourceImg(img);
            setPhotoPreviewUrl(dataUrl);
            setOverlayPos({ x: 0.5, y: 0.84 });
          };
          img.onerror = () => {
            onNotify?.('Impossible de lire cette photo.');
          };
          img.src = dataUrl;
        } catch {
          onNotify?.('Impossible de charger cette photo.');
        }
      };
      reader.onerror = () => {
        onNotify?.('Impossible de lire ce fichier image.');
      };
      reader.readAsDataURL(file);
    } catch {
      onNotify?.('Erreur lors de la sélection de la photo.');
    } finally {
      e.target.value = '';
    }
  };

  const buildExportImage = (): string | null => {
    if (!sourceImg || !canvasRef.current) return null;
    try {
      const rendered = renderFinalCanvas(
        canvasRef.current,
        sourceImg,
        activity,
        overlayPos,
        textTone,
        brightenPhoto
      );
      return rendered || null;
    } catch {
      return null;
    }
  };

  const persistOfflineCopy = async (dataUrl: string): Promise<boolean> => {
    try {
      await storageService.saveOfflineActivityPhoto({
        dateISO: activity.dateISO,
        createdAtISO: new Date().toISOString(),
        activityType: activity.postType,
        title: activity.title,
        summary: activity.summary,
        note: caption.trim() || undefined,
        imageDataUrl: dataUrl,
      });
      onSavedOffline?.();
      return true;
    } catch {
      return false;
    }
  };

  const handleSaveOfflineOnly = async () => {
    const rendered = buildExportImage();
    if (!rendered) return;
    const ok = await persistOfflineCopy(rendered);
    onNotify?.(
      ok
        ? 'Photo Finish sauvegardée en local (hors-ligne) !'
        : 'Impossible de sauvegarder la photo localement.'
    );
  };

  const handlePublish = async () => {
    if (!onPublishPhoto || publishing) return;
    const rendered = buildExportImage();
    if (!rendered) return;
    setPublishing(true);
    try {
      await persistOfflineCopy(rendered);
      await onPublishPhoto({
        imageDataUrl: rendered,
        note: caption.trim(),
      });
    } finally {
      setPublishing(false);
    }
  };

  const handleSaveToPhone = async () => {
    const rendered = buildExportImage();
    if (!rendered) {
      onNotify?.('Impossible de générer la Photo Finish.');
      return;
    }
    await persistOfflineCopy(rendered);
    const fileName = `REPZY-Story-HD-${activity.dateISO}.jpg`;

    try {
      const res = await fetch(rendered);
      const blob = await res.blob();
      const file = new File([blob], fileName, { type: 'image/jpeg' });

      if (
        typeof navigator !== 'undefined' &&
        typeof navigator.share === 'function' &&
        typeof navigator.canShare === 'function' &&
        navigator.canShare({ files: [file] })
      ) {
        await navigator.share({
          files: [file],
          title: `REPZY · ${activity.title}`,
          text: caption.trim() || `${activity.title} — ${activity.summary}`,
        });
        return;
      }
    } catch {
      // Fallback vers téléchargement direct si annulation ou partage non supporté
    }

    try {
      const a = document.createElement('a');
      a.href = rendered;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      onNotify?.('Photo Finish Story HD enregistrée sur ton téléphone !');
    } catch {
      onNotify?.('Photo sauvegardée hors-ligne dans REPZY.');
    }
  };

  return (
    <div className="repzy-card p-4 sm:p-5 space-y-4">
      <canvas ref={canvasRef} className="hidden" aria-hidden="true" />

      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-[11px] uppercase tracking-wider font-bold text-[var(--accent)] flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5" />
            Studio Photo Finish
          </p>
          <h3 className="text-base font-extrabold truncate mt-0.5">
            {activity.title}
          </h3>
          <p className="text-xs text-[var(--text-secondary)] truncate tabular-nums">
            {activity.summary}
          </p>
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer le studio photo"
            className="w-10 h-10 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] flex items-center justify-center shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Inputs caméra arrière, caméra avant (selfie) & galerie */}
      <input
        ref={rearCamRef}
        type="file"
        accept="image/*"
        capture="environment"
        onChange={handleSelectPhotoFile}
        className="hidden"
      />
      <input
        ref={frontCamRef}
        type="file"
        accept="image/*"
        capture="user"
        onChange={handleSelectPhotoFile}
        className="hidden"
      />
      <input
        ref={galleryRef}
        type="file"
        accept="image/*"
        onChange={handleSelectPhotoFile}
        className="hidden"
      />

      {/* Boutons d'acquisition photo */}
      <div className="grid grid-cols-3 gap-2">
        <button
          type="button"
          onClick={() => rearCamRef.current?.click()}
          className="repzy-btn-secondary min-h-11 px-2 text-xs flex flex-col sm:flex-row items-center justify-center gap-1 cursor-pointer"
        >
          <Camera className="w-4 h-4 text-[var(--accent)] shrink-0" />
          <span>Photo</span>
        </button>
        <button
          type="button"
          onClick={() => frontCamRef.current?.click()}
          className="repzy-btn-secondary min-h-11 px-2 text-xs flex flex-col sm:flex-row items-center justify-center gap-1 cursor-pointer"
        >
          <SwitchCamera className="w-4 h-4 text-[var(--accent)] shrink-0" />
          <span>Selfie</span>
        </button>
        <button
          type="button"
          onClick={() => galleryRef.current?.click()}
          className="repzy-btn-secondary min-h-11 px-2 text-xs flex flex-col sm:flex-row items-center justify-center gap-1 cursor-pointer"
        >
          <ImageIcon className="w-4 h-4 text-[var(--accent)] shrink-0" />
          <span>Galerie</span>
        </button>
      </div>

      {/* Zone interactive format Story 9:16 Full HD (1080×1920) + bloc déplaçable */}
      {photoPreviewUrl ? (
        <div className="space-y-3">
          <div className="flex items-center justify-center gap-1.5 text-[11px] font-semibold text-[var(--text-secondary)]">
            <Move className="w-3.5 h-3.5 text-[var(--accent)]" />
            <span>
              Format Story 9:16 Full HD · Glisse le bloc stats au doigt
            </span>
          </div>

          <div className="flex justify-center w-full">
            <div
              ref={stageRef}
              className="relative w-full max-w-[330px] aspect-[9/16] rounded-2xl overflow-hidden border border-[var(--border-subtle)] bg-[#000000] select-none"
            >
              <img
                src={photoPreviewUrl}
                alt="Photo Finish REPZY Story 9:16"
                draggable={false}
                style={{
                  filter: brightenPhoto ? BRIGHTEN_CSS_FILTER : 'none',
                }}
                className="w-full h-full object-cover object-center pointer-events-none select-none transition-[filter] duration-200"
              />

              {/* Dégradé discret en haut (uniquement derrière [R]EPZY & VÉRIFIÉ — centre 100 % clair) */}
              <div
                aria-hidden="true"
                style={{
                  background:
                    textTone === 'white'
                      ? 'linear-gradient(to bottom, rgba(0,0,0,0.42) 0%, rgba(0,0,0,0.16) 60%, rgba(0,0,0,0) 100%)'
                      : 'linear-gradient(to bottom, rgba(255,255,255,0.46) 0%, rgba(255,255,255,0.16) 60%, rgba(255,255,255,0) 100%)',
                }}
                className="pointer-events-none absolute inset-x-0 top-0 h-[16%]"
              />

              {/* Dégradé propre en bas (~30 % inférieurs pour la lisibilité des stats) */}
              <div
                aria-hidden="true"
                style={{
                  background:
                    textTone === 'white'
                      ? 'linear-gradient(to top, rgba(0,0,0,0.72) 0%, rgba(0,0,0,0.38) 55%, rgba(0,0,0,0) 100%)'
                      : 'linear-gradient(to top, rgba(255,255,255,0.76) 0%, rgba(255,255,255,0.42) 55%, rgba(255,255,255,0) 100%)',
                }}
                className="pointer-events-none absolute inset-x-0 bottom-0 h-[32%]"
              />

              {/* Bandeau supérieur fixe : Vrai logo vectoriel [R]EPZY + badge VÉRIFIÉ + handle */}
              <div
                style={{
                  filter:
                    textTone === 'white'
                      ? 'drop-shadow(0 2px 5px rgba(0, 0, 0, 0.55))'
                      : 'drop-shadow(0 1px 4px rgba(255, 255, 255, 0.45))',
                }}
                className="pointer-events-none absolute inset-x-0 top-0 px-[6.5%] pt-[4.2%] flex items-center justify-between gap-2"
              >
                <div className="inline-flex items-center gap-0.5 shrink-0">
                  <svg
                    viewBox="0 0 214 179"
                    fill="none"
                    xmlns="http://www.w3.org/2000/svg"
                    aria-hidden="true"
                    className="h-[17px] sm:h-[19px] w-auto shrink-0"
                  >
                    <g fill="#4EE388">
                      {REPZY_LOGO_PATHS.map((d) => (
                        <path key={d} d={d} />
                      ))}
                    </g>
                  </svg>
                  <span
                    style={{
                      color: textTone === 'white' ? '#FFFFFF' : '#0A0A0A',
                    }}
                    className="font-brand font-extrabold tracking-wider uppercase leading-none translate-y-[0.5px] text-[14px] sm:text-[16px]"
                  >
                    EPZY
                  </span>
                  {displayStats.isVerified && (
                    <span className="ml-1.5 px-1.5 py-0.5 rounded-full bg-[#4EE388] text-black text-[8px] sm:text-[9px] font-black tracking-wide uppercase leading-none">
                      ✓ VÉRIFIÉ
                    </span>
                  )}
                </div>
                <span
                  style={{
                    color:
                      textTone === 'white'
                        ? 'rgba(255, 255, 255, 0.90)'
                        : 'rgba(10, 10, 10, 0.84)',
                  }}
                  className="text-[10px] font-bold truncate"
                >
                  {activity.handle}
                </span>
              </div>

              {/* Bloc stats transparent déplaçable au doigt */}
              <div
                ref={overlayRef}
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onPointerCancel={handlePointerUp}
                style={{
                  left: `${overlayPos.x * 100}%`,
                  top: `${overlayPos.y * 100}%`,
                  transform: 'translate(-50%, -50%)',
                  width: '87%',
                  color: textTone === 'white' ? '#FFFFFF' : '#0A0A0A',
                  filter:
                    textTone === 'white'
                      ? 'drop-shadow(0 2px 6px rgba(0, 0, 0, 0.65))'
                      : 'drop-shadow(0 1px 4px rgba(255, 255, 255, 0.45))',
                }}
                className={`absolute touch-none select-none bg-transparent ${
                  isDragging
                    ? 'cursor-grabbing ring-1 ring-[#4EE388]/30 rounded-xl transition-none'
                    : 'cursor-grab transition-[left,top,color,filter] duration-200 ease-out'
                }`}
              >
                {/* Date + titre de la séance */}
                <p
                  style={{
                    color:
                      textTone === 'white'
                        ? 'rgba(255, 255, 255, 0.90)'
                        : 'rgba(10, 10, 10, 0.84)',
                  }}
                  className="text-[10px] font-bold truncate mb-1"
                >
                  {activity.dateISO} · {activity.title}
                </p>

                {/* Corps : Stats à gauche + Tracé GPS vectoriel à droite */}
                <div className="flex items-center justify-between gap-2.5">
                  <div className="min-w-0 flex-1 space-y-1.5 tabular-nums">
                    <div>
                      <p className="text-[9px] font-extrabold tracking-widest uppercase text-[#4EE388] leading-none">
                        {displayStats.primaryLabel}
                      </p>
                      <p
                        style={{
                          color: textTone === 'white' ? '#FFFFFF' : '#0A0A0A',
                        }}
                        className="text-2xl sm:text-[26px] font-black leading-tight truncate"
                      >
                        {displayStats.primaryValue}
                      </p>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      {displayStats.secondaryStats.map((s, idx) => (
                        <div key={s.label} className="min-w-0">
                          <p
                            style={{
                              color:
                                textTone === 'white'
                                  ? 'rgba(255, 255, 255, 0.78)'
                                  : 'rgba(10, 10, 10, 0.72)',
                            }}
                            className="text-[8px] font-bold tracking-wider uppercase leading-none"
                          >
                            {s.label}
                          </p>
                          <p
                            style={
                              idx === 1
                                ? { color: '#4EE388' }
                                : {
                                    color:
                                      textTone === 'white'
                                        ? '#FFFFFF'
                                        : '#0A0A0A',
                                  }
                            }
                            className="text-sm font-extrabold leading-snug truncate"
                          >
                            {s.value}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Tracé GPS réel (ou tracé stylisé si course manuelle) */}
                  {displayStats.isCardio && (
                    <div className="w-[72px] h-[72px] shrink-0 flex items-center justify-center">
                      <svg
                        viewBox="0 0 100 100"
                        className="w-full h-full overflow-visible"
                        aria-label={
                          routeData.isRealGps
                            ? 'Tracé GPS du parcours'
                            : 'Tracé stylisé du parcours'
                        }
                      >
                        <polyline
                          points={svgPolylinePoints}
                          fill="none"
                          stroke="rgba(78,227,136,0.35)"
                          strokeWidth="8"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                        <polyline
                          points={svgPolylinePoints}
                          fill="none"
                          stroke="#4EE388"
                          strokeWidth="4"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          pathLength={1}
                          className="repzy-svg-draw"
                        />
                        <circle
                          cx={routeData.points[0].x * 100}
                          cy={routeData.points[0].y * 100}
                          r="4.5"
                          fill="#FFFFFF"
                        />
                        <circle
                          cx={
                            routeData.points[routeData.points.length - 1].x *
                            100
                          }
                          cy={
                            routeData.points[routeData.points.length - 1].y *
                            100
                          }
                          r="5.2"
                          fill="#4EE388"
                          stroke="#FFFFFF"
                          strokeWidth="1.8"
                        />
                      </svg>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Raccourcis position + Bouton Éclaircir + Sélecteur couleur du texte (Blanc / Noir) */}
          <div className="flex flex-wrap items-center gap-2">
            <div
              role="group"
              aria-label="Position rapide du bloc statistiques"
              className="flex-1 min-w-[180px] grid grid-cols-3 p-1 rounded-2xl bg-[var(--bg-main)] border border-[var(--border-subtle)]"
            >
              {PRESET_POSITIONS.map((preset) => {
                const isNear =
                  Math.abs(overlayPos.x - preset.x) < 0.08 &&
                  Math.abs(overlayPos.y - preset.y) < 0.08;
                return (
                  <button
                    key={preset.key}
                    type="button"
                    onClick={() =>
                      setOverlayPos(clampNormalizedPos(preset.x, preset.y))
                    }
                    className={`min-h-9 px-1.5 rounded-xl text-[11px] sm:text-xs font-extrabold repzy-press cursor-pointer whitespace-nowrap ${
                      isNear
                        ? 'bg-[var(--bg-elevated)] text-[var(--accent)] border border-[var(--border-subtle)]'
                        : 'text-[var(--text-secondary)]'
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              aria-pressed={brightenPhoto}
              onClick={() => setBrightenPhoto((prev) => !prev)}
              className={`min-h-11 px-3 rounded-2xl border text-[11px] sm:text-xs font-extrabold inline-flex items-center justify-center gap-1.5 repzy-press cursor-pointer whitespace-nowrap shrink-0 transition ${
                brightenPhoto
                  ? 'bg-[var(--accent-soft)] border-[var(--accent)] text-[var(--accent)]'
                  : 'bg-[var(--bg-main)] border-[var(--border-subtle)] text-[var(--text-secondary)]'
              }`}
            >
              <Sun className="w-3.5 h-3.5 shrink-0" />
              Éclaircir
            </button>

            <div
              role="radiogroup"
              aria-label="Couleur du texte"
              className="shrink-0 grid grid-cols-2 p-1 rounded-2xl bg-[var(--bg-main)] border border-[var(--border-subtle)]"
            >
              {TEXT_COLOR_OPTIONS.map((opt) => {
                const active = textTone === opt.key;
                return (
                  <button
                    key={opt.key}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => setTextTone(opt.key)}
                    className={`min-h-9 px-2.5 rounded-xl text-[11px] sm:text-xs font-extrabold inline-flex items-center justify-center gap-1.5 repzy-press cursor-pointer whitespace-nowrap ${
                      active
                        ? 'bg-[var(--bg-elevated)] text-[var(--accent)] border border-[var(--border-subtle)]'
                        : 'text-[var(--text-secondary)]'
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      style={{ backgroundColor: opt.swatch }}
                      className="w-2.5 h-2.5 rounded-full border border-[var(--border-subtle)] shrink-0"
                    />
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Légende optionnelle (text-base 16px anti-zoom iOS) */}
          <input
            type="text"
            value={caption}
            onChange={(e) => setCaption(e.target.value)}
            placeholder="Ajouter une légende (ex. Sortie validée !)"
            className="repzy-input text-base"
          />

          {/* Boutons d'export : Publier en ligne, Enregistrer sur téléphone, Sauvegarder hors-ligne */}
          <div className="space-y-2">
            {onPublishPhoto && (
              <button
                type="button"
                disabled={publishing}
                onClick={() => void handlePublish()}
                className="repzy-btn-primary w-full min-h-12 px-4 text-sm inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
              >
                <Send className="w-4 h-4" />
                {publishing
                  ? 'Publication…'
                  : canPublishOnline
                    ? 'Publier en ligne sur [R]EPZY'
                    : 'Publier dès le retour du réseau'}
              </button>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => void handleSaveToPhone()}
                className="repzy-btn-secondary min-h-12 px-3 text-xs sm:text-sm inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                {typeof navigator !== 'undefined' &&
                typeof navigator.share === 'function' ? (
                  <>
                    <Share2 className="w-4 h-4 text-[var(--accent)] shrink-0" />
                    Enregistrer sur mon téléphone
                  </>
                ) : (
                  <>
                    <Download className="w-4 h-4 text-[var(--accent)] shrink-0" />
                    Enregistrer sur mon téléphone
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => void handleSaveOfflineOnly()}
                className="repzy-btn-secondary min-h-12 px-3 text-xs sm:text-sm inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <HardDrive className="w-4 h-4 text-[var(--accent)] shrink-0" />
                Sauvegarder hors-ligne
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div className="p-6 rounded-2xl bg-[var(--bg-elevated)] border border-dashed border-[var(--border-subtle)] text-center space-y-1.5">
          <Camera className="w-7 h-7 text-[var(--accent)] mx-auto" />
          <p className="text-xs font-bold">
            Prends une photo ou choisis-en une dans ta galerie
          </p>
          <p className="text-[11px] text-[var(--text-secondary)]">
            Tes statistiques, ton tracé GPS et le logo [R]EPZY apparaîtront en
            transparence sur ta photo, déplaçables au doigt.
          </p>
        </div>
      )}
    </div>
  );
};
