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
  { key: 'top', label: 'En haut', x: 0.5, y: 0.16 },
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
  const dur = activity.metrics.durationLabel || '00:00';

  return {
    isCardio: false,
    isVerified,
    primaryLabel,
    primaryValue,
    secondaryStats: [
      { label: 'EXERCICES', value: exSummary },
      { label: 'CHRONO', value: dur },
    ],
    subtitle: `${activity.handle} · ${activity.dateISO}`,
  };
}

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

  // Vrai symbole vectoriel officiel [R] de RepzyLogo (viewBox 214x179)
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
  }
  ctx.restore();

  // Lettres EPZY fusionnées juste à côté (Space Grotesk, adaptées Blanc / Noir)
  const fontSize = Math.round(height * 0.84);
  const wordX = symbolW + Math.max(2, Math.round(height * 0.08));
  const wordY = height * 0.54;

  ctx.fillStyle = textColor;
  ctx.font = `700 ${fontSize}px "Space Grotesk", "Inter", sans-serif`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  if ('letterSpacing' in ctx) {
    (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = `${(0.05 * fontSize).toFixed(2)}px`;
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
  textTone: OverlayTextColor
): string {
  const maxDim = 1080;
  const ratio = Math.min(1, maxDim / Math.max(img.naturalWidth, img.naturalHeight));
  const w = Math.max(480, Math.round(img.naturalWidth * ratio));
  const h = Math.max(480, Math.round(img.naturalHeight * ratio));

  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  // 1. Dessine la photo d'origine plein cadre (100 % visible)
  ctx.drawImage(img, 0, 0, w, h);

  // 2. Prépare les métriques et la palette Blanc / Noir avec ombre ou halo adapté
  const stats = buildDisplayStats(activity);
  const route = extractNormalizedRoute(activity.metrics.routePoints);
  const isWhite = textTone === 'white';
  const mainTextColor = isWhite ? '#FFFFFF' : '#0A0A0A';
  const subTextColor = isWhite
    ? 'rgba(255, 255, 255, 0.88)'
    : 'rgba(10, 10, 10, 0.82)';
  const labelTextColor = isWhite
    ? 'rgba(255, 255, 255, 0.78)'
    : 'rgba(10, 10, 10, 0.72)';

  const blockW = Math.round(w * 0.84);
  const blockH = Math.round(w * (stats.isCardio ? 0.30 : 0.26));

  // Coordonnées centrées sur pos (x, y) et contraintes à l'intérieur de la photo
  const marginX = Math.round(w * 0.04);
  const marginY = Math.round(h * 0.035);
  const left = Math.max(
    marginX,
    Math.min(w - blockW - marginX, Math.round(pos.x * w - blockW / 2))
  );
  const top = Math.max(
    marginY,
    Math.min(h - blockH - marginY, Math.round(pos.y * h - blockH / 2))
  );

  ctx.save();
  ctx.shadowColor = isWhite
    ? 'rgba(0, 0, 0, 0.65)'
    : 'rgba(255, 255, 255, 0.45)';
  ctx.shadowBlur = Math.round(w * (isWhite ? 0.015 : 0.012));
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = isWhite ? Math.round(w * 0.003) : 0;

  // Ligne supérieure : Logo [R]EPZY + badge VÉRIFIÉ éventuel + handle/date
  const logoH = Math.round(w * 0.042);
  drawRepzyCanvasLogo(ctx, left, top, logoH, mainTextColor);

  if (stats.isVerified) {
    const badgeFontSize = Math.round(w * 0.018);
    const badgeText = '✓ VÉRIFIÉ';
    ctx.save();
    ctx.shadowColor = 'transparent';
    ctx.font = `900 ${badgeFontSize}px "Inter", sans-serif`;
    const badgeTextW = ctx.measureText(badgeText).width;
    const badgePadX = Math.round(w * 0.012);
    const badgeW = badgeTextW + badgePadX * 2;
    const badgeH = Math.round(logoH * 0.78);
    const badgeX = left + Math.round(logoH * 3.85);
    const badgeY = top + Math.round((logoH - badgeH) / 2);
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
    ctx.fillText(badgeText, badgeX + badgeW / 2, badgeY + badgeH / 2 + 0.5);
    ctx.restore();
  }

  ctx.fillStyle = subTextColor;
  ctx.font = `700 ${Math.round(w * 0.023)}px "Inter", sans-serif`;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'right';
  ctx.fillText(stats.subtitle, left + blockW, top + Math.round(logoH / 2));
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';

  const contentTop = top + logoH + Math.round(w * 0.024);
  const routeSize = stats.isCardio ? Math.round(w * 0.21) : 0;
  const statsMaxW = stats.isCardio ? blockW - routeSize - Math.round(w * 0.03) : blockW;

  // Valeur principale (Distance ou Volume)
  ctx.fillStyle = '#4EE388';
  ctx.font = `800 ${Math.round(w * 0.021)}px "Inter", sans-serif`;
  ctx.fillText(stats.primaryLabel, left, contentTop);

  ctx.fillStyle = mainTextColor;
  ctx.font = `900 ${Math.round(w * 0.072)}px "Inter", sans-serif`;
  ctx.fillText(
    stats.primaryValue,
    left,
    contentTop + Math.round(w * 0.026),
    statsMaxW
  );

  // 2 métriques secondaires alignées sous la valeur principale
  const subTop = contentTop + Math.round(w * 0.115);
  const colW = Math.round(statsMaxW / 2);
  stats.secondaryStats.forEach((item, idx) => {
    const cx = left + idx * colW;
    ctx.fillStyle = labelTextColor;
    ctx.font = `700 ${Math.round(w * 0.02)}px "Inter", sans-serif`;
    ctx.fillText(item.label, cx, subTop);

    ctx.fillStyle = idx === 1 ? '#4EE388' : mainTextColor;
    ctx.font = `800 ${Math.round(w * 0.04)}px "Inter", sans-serif`;
    ctx.fillText(item.value, cx, subTop + Math.round(w * 0.025), colW - 8);
  });

  // Tracé GPS vectoriel à droite pour les sorties cardio
  if (stats.isCardio) {
    const rx = left + blockW - routeSize;
    const ry = contentTop - Math.round(w * 0.005);
    drawCanvasRouteTrace(ctx, route.points, rx, ry, routeSize, routeSize);
  }

  ctx.restore();

  // Compression adaptative JPEG pour garantir un poids < 250 Ko (rapide en 3G/4G)
  const maxChars = 320_000; // ~240 Ko binaires en base64
  const qualities = [0.82, 0.72, 0.62, 0.5];
  for (const q of qualities) {
    const out = canvas.toDataURL('image/jpeg', q);
    if (out.length <= maxChars) return out;
  }
  return canvas.toDataURL('image/jpeg', 0.42);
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
      y: Math.max(halfH, Math.min(1 - halfH, rawY)),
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
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result);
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
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const buildExportImage = (): string | null => {
    if (!sourceImg || !canvasRef.current) return null;
    try {
      const rendered = renderFinalCanvas(
        canvasRef.current,
        sourceImg,
        activity,
        overlayPos,
        textTone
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
    if (!rendered) return;
    await persistOfflineCopy(rendered);
    const fileName = `REPZY-Photo-Finish-${activity.dateISO}.jpg`;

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

    const a = document.createElement('a');
    a.href = rendered;
    a.download = fileName;
    a.click();
    onNotify?.('Photo Finish enregistrée sur ton téléphone !');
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

      {/* Zone interactive plein cadre + bloc transparent déplaçable au doigt */}
      {photoPreviewUrl ? (
        <div className="space-y-3">
          <div className="flex items-center justify-center gap-1.5 text-[11px] font-semibold text-[var(--text-secondary)]">
            <Move className="w-3.5 h-3.5 text-[var(--accent)]" />
            <span>
              Glisse le bloc [R]EPZY au doigt pour le placer où tu veux
            </span>
          </div>

          <div className="flex justify-center w-full">
            <div
              ref={stageRef}
              className="relative inline-block max-w-full rounded-2xl overflow-hidden border border-[var(--border-subtle)] bg-[#000000] select-none"
            >
              <img
                src={photoPreviewUrl}
                alt="Photo Finish REPZY"
                draggable={false}
                className="block max-h-[60dvh] w-auto max-w-full pointer-events-none select-none"
              />

              {/* Bloc 100 % transparent : Stats + Tracé GPS + [R]EPZY (impossible à supprimer) */}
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
                  width: '84%',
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
                {/* Ligne supérieure : Vrai logo vectoriel officiel [R]EPZY + handle/date */}
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <div className="inline-flex items-center gap-0.5 shrink-0">
                    <svg
                      viewBox="0 0 214 179"
                      fill="none"
                      xmlns="http://www.w3.org/2000/svg"
                      aria-hidden="true"
                      className="h-[18px] sm:h-[22px] w-auto shrink-0"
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
                      className="font-brand font-bold tracking-wider uppercase leading-none translate-y-[0.5px] text-[15px] sm:text-[18px]"
                    >
                      EPZY
                    </span>
                    {displayStats.isVerified && (
                      <span className="ml-1.5 px-1.5 py-0.5 rounded-full bg-[#4EE388] text-black text-[9px] sm:text-[10px] font-black tracking-wide uppercase leading-none">
                        ✓ VÉRIFIÉ
                      </span>
                    )}
                  </div>
                  <span
                    style={{
                      color:
                        textTone === 'white'
                          ? 'rgba(255, 255, 255, 0.88)'
                          : 'rgba(10, 10, 10, 0.82)',
                    }}
                    className="text-[10px] sm:text-xs font-bold truncate"
                  >
                    {displayStats.subtitle}
                  </span>
                </div>

                {/* Corps : Stats à gauche + Tracé GPS vectoriel à droite */}
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0 flex-1 space-y-1.5 tabular-nums">
                    <div>
                      <p className="text-[9px] sm:text-[10px] font-extrabold tracking-widest uppercase text-[#4EE388] leading-none">
                        {displayStats.primaryLabel}
                      </p>
                      <p
                        style={{
                          color: textTone === 'white' ? '#FFFFFF' : '#0A0A0A',
                        }}
                        className="text-2xl sm:text-3xl font-black leading-tight truncate"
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
                            className="text-[9px] font-bold tracking-wider uppercase leading-none"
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
                            className="text-sm sm:text-base font-extrabold leading-snug truncate"
                          >
                            {s.value}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Tracé GPS réel (ou tracé stylisé si course manuelle) */}
                  {displayStats.isCardio && (
                    <div className="w-20 h-20 sm:w-24 sm:h-24 shrink-0 flex items-center justify-center">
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

          {/* Raccourcis position + Sélecteur exclusif couleur du texte (Blanc / Noir) */}
          <div className="flex flex-wrap items-center gap-2">
            <div
              role="group"
              aria-label="Position rapide du bloc statistiques"
              className="flex-1 min-w-[190px] grid grid-cols-3 p-1 rounded-2xl bg-[var(--bg-main)] border border-[var(--border-subtle)]"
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
