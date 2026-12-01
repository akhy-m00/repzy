/**
 * REPZY — Générateur de Rapport Hebdomadaire PDF (Design Performance & Musculation)
 * ---------------------------------------------------------------------------------
 * 100 % Hors Ligne via jsPDF + jspdf-autotable.
 * - Rendu pixel-perfect du logo officiel REPZY via conversion SVG -> HTML5 <canvas>
 *   haute résolution (scale = 3, fond transparent) -> DataURL PNG.
 * - Mise en page A4 portrait (marges 14 mm, largeur utile 182 mm) sans débordement.
 * - Encadré "Diagnostic Honnête" à hauteur dynamique avec saut de page automatique.
 */

import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { ProfilUtilisateur } from './fitnessEngine';
import {
  calculateWeeklyScore,
  type RapportHebdomadaire,
  type VerdictHebdomadaire,
} from './weeklyReportEngine';
import type { StreaksAndBadgesSummary } from './badgesEngine';
import type {
  CardioSessionRecord,
  SeanceEnregistree,
} from '../services/storageService';
import {
  buildHonestCoachVerdict,
  pickPrimaryProgressionSeries,
  type ProgressionChartSeries,
} from './progressionChart';

export const PDF_PAGE_WIDTH_MM = 210;
export const PDF_PAGE_HEIGHT_MM = 297;
export const PDF_MARGIN_MM = 14;
export const PDF_CONTENT_WIDTH_MM = PDF_PAGE_WIDTH_MM - PDF_MARGIN_MM * 2; // 182 mm exact

export const PDF_TABLE_COLUMN_WIDTHS = {
  jour: 28,
  creneau: 28,
  statut: 24,
  exercices: 64,
  discipline: 38,
} as const; // 28 + 28 + 24 + 64 + 38 = 182 mm exact

/**
 * Normalise les caractères typographiques hors WinAnsi (ex: espace fine insécable \u202F
 * générée par toLocaleString('fr-FR'), flèches Unicode, apostrophes courbes) tout en
 * préservant intégralement tous les accents français (é, è, à, ê, ç, ô, ù, î, ï).
 */
export function sanitizePdfText(input: string): string {
  return input
    .replace(/[\u202F\u00A0]/g, ' ')
    .replace(/[’‘]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/→/g, '->')
    .replace(/–/g, '-')
    .replace(/—/g, '-')
    .replace(/œ/g, 'oe')
    .replace(/Œ/g, 'OE');
}

function formatNumberSpaced(n: number): string {
  return Math.round(n)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
}

function formatDateFrShort(dateISO: string): string {
  const [y, m, d] = dateISO.split('-');
  return `${d}/${m}/${y}`;
}

function formatDurationCompact(totalMinutes: number): string {
  if (totalMinutes <= 0) return '0min';
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  return h > 0 ? `${h}h${String(m).padStart(2, '0')}` : `${m}min`;
}

function formatObjectifFr(objectif: ProfilUtilisateur['objectif']): string {
  switch (objectif) {
    case 'prise_de_masse':
      return 'Prise de masse';
    case 'perte_de_gras':
      return 'Perte de gras';
    case 'maintien':
      return 'Maintien';
    case 'force':
      return 'Force';
  }
}

function formatMorphoUpper(morpho: ProfilUtilisateur['morphologie']): string {
  switch (morpho) {
    case 'ectomorphe':
      return 'ECTOMORPHE';
    case 'mesomorphe':
      return 'MÉSOMORPHE';
    case 'endomorphe':
      return 'ENDOMORPHE';
  }
}

/**
 * SVG exact de `<BrandLogo />` fusionné `[R]EPZY` (symbole R-flèche #4EE388
 * collé directement devant "EPZY" en blanc) sur fond 100 % transparent.
 */
function buildRepzyLogoSvgMarkup(): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="210" height="56" viewBox="0 0 210 56" fill="none">
    <g transform="translate(0, 4) scale(0.268)">
      <path d="M18 0H142C179 0 202 22 202 52C202 79 181 98 152 98H146V37H54L18 0Z" fill="#4EE388"/>
      <path d="M70 57H124L0 179V127L70 57Z" fill="#4EE388"/>
      <path d="M122 85L214 179H161L122 139L83 179H30L122 85Z" fill="#4EE388"/>
    </g>
    <text x="61" y="42" fill="#FFFFFF" font-family="'Space Grotesk', Helvetica, Arial, sans-serif" font-weight="700" font-size="36" letter-spacing="3">EPZY</text>
  </svg>`;
}

export interface RenderedLogoAsset {
  dataUrl: string;
  aspectRatio: number; // width / height
}

/**
 * Convertit le SVG officiel `<RepzyLogo />` en DataURL PNG haute résolution
 * via un HTML5 `<canvas>` hors écran (`scale = 3`, fond transparent).
 */
export async function renderRepzyLogoToPngDataUrl(
  scale = 3
): Promise<RenderedLogoAsset | null> {
  if (typeof document === 'undefined' || typeof Image === 'undefined') {
    return null;
  }

  const baseW = 240;
  const baseH = 56;
  const svgMarkup = buildRepzyLogoSvgMarkup();
  const svgBlob = new Blob([svgMarkup], {
    type: 'image/svg+xml;charset=utf-8',
  });
  const url = URL.createObjectURL(svgBlob);

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = (err) => reject(err);
      image.src = url;
    });

    const canvas = document.createElement('canvas');
    canvas.width = baseW * scale;
    canvas.height = baseH * scale;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.scale(scale, scale);
    ctx.drawImage(img, 0, 0, baseW, baseH);

    return {
      dataUrl: canvas.toDataURL('image/png'),
      aspectRatio: baseW / baseH,
    };
  } catch {
    return null;
  } finally {
    URL.revokeObjectURL(url);
  }
}

/**
 * Dessine en arrière-plan du bandeau sombre une silhouette minimaliste de barre olympique
 * chargée de disques (#222222) — purement décorative et discrète.
 */
function drawOlympicBarbellWatermark(doc: jsPDF): void {
  doc.setFillColor(34, 34, 34); // #222222

  // Barre horizontale traversante dans le coin supérieur droit
  const barY = 17.5;
  doc.roundedRect(128, barY, 76, 2.2, 1, 1, 'F');

  // Disques côté gauche de la barre
  doc.roundedRect(136, barY - 8.5, 3.8, 19.2, 1.2, 1.2, 'F');
  doc.roundedRect(141, barY - 6.5, 3.2, 15.2, 1, 1, 'F');
  doc.roundedRect(145.5, barY - 4.2, 2.4, 10.6, 0.8, 0.8, 'F');

  // Disques côté droit de la barre
  doc.roundedRect(192, barY - 8.5, 3.8, 19.2, 1.2, 1.2, 'F');
  doc.roundedRect(187.5, barY - 6.5, 3.2, 15.2, 1, 1, 'F');
  doc.roundedRect(184, barY - 4.2, 2.4, 10.6, 0.8, 0.8, 'F');
}

/**
 * Icône vectorielle haltère minimaliste dessinée en jsPDF (pour encarts musculation).
 */
function drawDumbbellIcon(doc: jsPDF, x: number, y: number): void {
  doc.setFillColor(78, 227, 136);
  // Disques gauche
  doc.roundedRect(x, y + 0.8, 1.3, 4.4, 0.4, 0.4, 'F');
  doc.roundedRect(x + 1.6, y, 1.4, 6, 0.4, 0.4, 'F');
  // Barre centrale
  doc.rect(x + 3.0, y + 2.4, 4.0, 1.2, 'F');
  // Disques droit
  doc.roundedRect(x + 7.0, y, 1.4, 6, 0.4, 0.4, 'F');
  doc.roundedRect(x + 8.7, y + 0.8, 1.3, 4.4, 0.4, 0.4, 'F');
}

/**
 * Icône vectorielle chronomètre / piste dessinée en jsPDF (pour encarts cardio).
 */
function drawStopwatchIcon(doc: jsPDF, x: number, y: number): void {
  doc.setDrawColor(78, 227, 136);
  doc.setFillColor(78, 227, 136);
  doc.setLineWidth(0.55);
  // Bouton supérieur
  doc.rect(x + 2.1, y, 1.8, 0.8, 'F');
  // Cadran circulaire
  doc.circle(x + 3.0, y + 3.6, 2.6, 'S');
  // Aiguille
  doc.line(x + 3.0, y + 3.6, x + 3.0, y + 2.0);
  doc.line(x + 3.0, y + 3.6, x + 4.3, y + 4.1);
}

/**
 * Dessine la courbe graphique vectorielle de progression directement dans le PDF
 * à partir des données exactes de `progressionChart.ts`.
 */
function drawProgressionChartBlock(
  doc: jsPDF,
  series: ProgressionChartSeries,
  x: number,
  y: number,
  w: number
): number {
  const isDown = series.trend === 'down';
  const strokeRgb: [number, number, number] = isDown
    ? [239, 68, 68] // #EF4444
    : [78, 227, 136]; // #4EE388

  if (!series.hasEnoughData) {
    const h = 15;
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.3);
    doc.roundedRect(x, y, w, h, 2, 2, 'FD');
    drawDumbbellIcon(doc, x + 4, y + 4.5);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(20, 20, 20);
    doc.text('Courbe de Progression', x + 17, y + 7);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.8);
    doc.setTextColor(100, 116, 139);
    doc.text(
      sanitizePdfText(
        `Disponible automatiquement dès la 2e séance enregistrée (${series.points.length}/2).`
      ),
      x + 17,
      y + 12
    );
    return h;
  }

  const h = 44;
  // Carte sombre OLED subtile pour correspondre au visuel de l'application
  doc.setFillColor(13, 13, 13); // #0D0D0D
  doc.setDrawColor(28, 28, 28); // #1C1C1C
  doc.setLineWidth(0.35);
  doc.roundedRect(x, y, w, h, 2.5, 2.5, 'FD');

  // Titre + icône vectorielle à gauche
  if (series.metric === 'cardio') {
    drawStopwatchIcon(doc, x + 4, y + 3.5);
  } else {
    drawDumbbellIcon(doc, x + 4, y + 3.8);
  }
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(255, 255, 255);
  doc.text(sanitizePdfText(`Courbe de Progression • ${series.title}`), x + 16.5, y + 7.8);

  // Badge de tendance en haut à droite
  const badgeLabel = sanitizePdfText(
    series.trend === 'up'
      ? `+${Math.abs(series.deltaPct)} % EN HAUSSE`
      : series.trend === 'down'
        ? `-${Math.abs(series.deltaPct)} % EN BAISSE`
        : 'STABLE (0 %)'
  );
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.2);
  const bw = doc.getTextWidth(badgeLabel) + 6;
  doc.setFillColor(...strokeRgb);
  doc.roundedRect(x + w - bw - 4, y + 3.4, bw, 5.2, 1.2, 1.2, 'F');
  doc.setTextColor(isDown ? 255 : 8, isDown ? 255 : 8, isDown ? 255 : 8);
  doc.text(badgeLabel, x + w - bw / 2 - 4, y + 7.0, { align: 'center' });

  // Zone de tracé
  const plotX = x + 16;
  const plotY = y + 13;
  const plotW = w - 23;
  const plotH = 22;

  const vals = series.points.map((p) => p.value);
  const minVal = Math.min(...vals);
  const maxVal = Math.max(...vals);
  const span = Math.max(1, maxVal - minVal);
  const yMin = Math.max(0, minVal - span * 0.15);
  const yMax = maxVal + span * 0.15;
  const yRange = Math.max(1, yMax - yMin);

  // Grille horizontale discrète (3 niveaux)
  doc.setDrawColor(40, 40, 40);
  doc.setLineWidth(0.2);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.5);
  doc.setTextColor(148, 163, 184);

  [0, 0.5, 1].forEach((ratio) => {
    const gy = plotY + plotH * (1 - ratio);
    const gVal = yMin + yRange * ratio;
    const gLabel =
      gVal >= 100 ? String(Math.round(gVal)) : gVal.toFixed(1);
    doc.line(plotX, gy, plotX + plotW, gy);
    doc.text(gLabel, plotX - 2, gy + 1.5, { align: 'right' });
  });

  // Calcul des coordonnées des points
  const pts = series.points.map((pt, i) => {
    const px =
      plotX + (i / Math.max(1, series.points.length - 1)) * plotW;
    const py = plotY + plotH - ((pt.value - yMin) / yRange) * plotH;
    return { px, py, ...pt };
  });

  // Segments de la courbe
  doc.setDrawColor(...strokeRgb);
  doc.setLineWidth(0.85);
  for (let i = 1; i < pts.length; i++) {
    doc.line(pts[i - 1].px, pts[i - 1].py, pts[i].px, pts[i].py);
  }

  // Points + étiquettes de dates et valeurs clés
  pts.forEach((pt, idx) => {
    doc.setFillColor(...strokeRgb);
    doc.circle(pt.px, pt.py, 1.15, 'F');

    const showLabel =
      idx === 0 ||
      idx === pts.length - 1 ||
      (pts.length <= 6);
    if (showLabel) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.2);
      doc.setTextColor(161, 161, 170);
      doc.text(sanitizePdfText(pt.label), pt.px, plotY + plotH + 4.5, {
        align: 'center',
      });
    }

    if (idx === 0 || idx === pts.length - 1) {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6.5);
      doc.setTextColor(255, 255, 255);
      doc.text(
        sanitizePdfText(`${pt.value} ${series.unit}`),
        pt.px,
        Math.max(plotY + 2, pt.py - 2.3),
        { align: idx === 0 ? 'left' : 'right' }
      );
    }
  });

  return h;
}

function getVerdictPalette(verdict: VerdictHebdomadaire): {
  bar: [number, number, number];
  bg: [number, number, number];
  border: [number, number, number];
  badgeText: [number, number, number];
} {
  switch (verdict) {
    case 'sur_la_bonne_voie':
      return {
        bar: [34, 197, 94], // #22C55E
        bg: [240, 253, 244],
        border: [187, 247, 208],
        badgeText: [21, 128, 61],
      };
    case 'progression_irreguliere':
    case 'stagnation':
      return {
        bar: [245, 158, 11], // #F59E0B
        bg: [255, 251, 235],
        border: [253, 230, 138],
        badgeText: [180, 83, 9],
      };
    case 'regression':
      return {
        bar: [239, 68, 68], // #EF4444
        bg: [254, 242, 242],
        border: [254, 202, 202],
        badgeText: [185, 28, 28],
      };
  }
}

export interface BuiltPdfResult {
  doc: jsPDF;
  pageCount: number;
  diagnosticY: number;
  diagnosticBoxHeight: number;
}

/**
 * Construit le document jsPDF complet (exporté aussi pour validation automatisée Vitest).
 */
export async function buildWeeklyReportPDFDoc(
  report: RapportHebdomadaire,
  profile: ProfilUtilisateur,
  logoOverride?: RenderedLogoAsset | null,
  badgesSummary?: StreaksAndBadgesSummary,
  workouts: SeanceEnregistree[] = [],
  cardioSessions: CardioSessionRecord[] = []
): Promise<BuiltPdfResult> {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const margin = PDF_MARGIN_MM;
  const contentW = PDF_CONTENT_WIDTH_MM; // 182 mm

  // Prépare le logo PNG haute résolution via canvas hors écran (scale = 3)
  const logoAsset =
    logoOverride !== undefined
      ? logoOverride
      : await renderRepzyLogoToPngDataUrl(3);

  // ==========================================================================
  // 1. EN-TÊTE SIGNATURE NOIR OLED (#080808, HAUTEUR 38mm)
  // ==========================================================================
  doc.setFillColor(8, 8, 8); // #080808
  doc.rect(0, 0, PDF_PAGE_WIDTH_MM, 38, 'F');

  // Barre d'accentuation vert menthe (#4EE388, largeur 4mm) sur le bord gauche
  doc.setFillColor(78, 227, 136);
  doc.rect(0, 0, 4, 38, 'F');

  // Motif discret de barre olympique chargée (#222222) en arrière-plan à droite
  drawOlympicBarbellWatermark(doc);

  // Logo officiel REPZY à gauche (strict respect du ratio)
  if (logoAsset?.dataUrl) {
    const logoW = 48;
    const logoH = logoW / logoAsset.aspectRatio;
    doc.addImage(logoAsset.dataUrl, 'PNG', margin, 11.5, logoW, logoH);
  } else {
    // Repli propre uniquement en environnement headless sans Canvas (ex. tests Node)
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(20);
    doc.setTextColor(78, 227, 136);
    doc.text('REPZY', margin, 22);
  }

  // Titre & métadonnées alignés à droite
  const rightX = PDF_PAGE_WIDTH_MM - margin;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11.5);
  doc.setTextColor(255, 255, 255);
  doc.text('BILAN HEBDOMADAIRE DE PERFORMANCE', rightX, 13, { align: 'right' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(203, 213, 225);
  doc.text(
    sanitizePdfText(
      `Semaine du ${formatDateFrShort(report.weekStartISO)} au ${formatDateFrShort(report.weekEndISO)}`
    ),
    rightX,
    19.5,
    { align: 'right' }
  );

  // Badge Morphologie + Objectif actif
  const morphoBadge = formatMorphoUpper(profile.morphologie);
  const objText = sanitizePdfText(
    `${profile.nom}  •  ${formatObjectifFr(profile.objectif)}`
  );

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  const badgeW = doc.getTextWidth(morphoBadge) + 6;
  doc.setFillColor(78, 227, 136);
  doc.roundedRect(rightX - badgeW, 24, badgeW, 5.5, 1.2, 1.2, 'F');
  doc.setTextColor(20, 20, 20);
  doc.text(morphoBadge, rightX - badgeW / 2, 27.8, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);
  doc.setTextColor(180, 190, 200);
  doc.text(objText, rightX - badgeW - 3.5, 27.8, { align: 'right' });

  // ==========================================================================
  // 2. GRILLE DE 4 CARTES KPI (FOND #F8FAFC, BORDURE #E2E8F0, LISERÉ #4EE388)
  // ==========================================================================
  const kpiY = 45;
  const kpiGap = 4;
  const kpiW = (contentW - kpiGap * 3) / 4; // 42.5 mm exact
  const kpiH = 26;

  const seancesVal =
    report.seancesPlanifiees > 0
      ? `${report.seancesRealisees} / ${report.seancesPlanifiees} prévues`
      : `${report.seancesRealisees} séance${report.seancesRealisees > 1 ? 's' : ''}`;

  const volumeTempsVal = `${formatNumberSpaced(report.volumeTotalKg)} kg • ${formatDurationCompact(report.tempsTotalSalleMinutes)}`;

  const weightDeltaVal =
    report.variationPoidsKg !== null
      ? `${report.variationPoidsKg > 0 ? '+' : ''}${report.variationPoidsKg} kg`
      : '—';

  const kpiCards: Array<{
    title: string;
    value: string;
    sub: string;
    gaugePct?: number;
  }> = [
    {
      title: 'SÉANCES RÉALISÉES',
      value: seancesVal,
      sub: `Assiduité : ${report.assiduitePct} %`,
      gaugePct: Math.min(100, Math.max(0, report.assiduitePct)),
    },
    {
      title: 'DISCIPLINE (ANN./RÉAL.)',
      value: `${report.disciplineRatePct} %`,
      sub: `${report.completedRepsTotal}/${report.plannedRepsTotal} reps tenues`,
      gaugePct: Math.min(100, Math.max(0, report.disciplineRatePct)),
    },
    {
      title: 'VOLUME & TEMPS',
      value: volumeTempsVal,
      sub:
        report.cardioTotalKm > 0
          ? `Cardio : ${report.cardioTotalKm.toFixed(1)} km (${report.cardioCaloriesKcal} kcal)`
          : report.totalBodyweightReps > 0
            ? `+ ${report.totalBodyweightReps} reps poids du corps`
            : report.evolutionVolumePct !== null
              ? `${report.evolutionVolumePct >= 0 ? '+' : ''}${report.evolutionVolumePct} % vs sem. préc.`
              : 'Semaine de référence',
    },
    {
      title: 'ÉVOLUTION POIDS',
      value: weightDeltaVal,
      sub: `Objectif : ${report.rythmeCibleKg >= 0 ? '+' : ''}${report.rythmeCibleKg} kg/sem`,
    },
  ];

  kpiCards.forEach((card, i) => {
    const cx = margin + i * (kpiW + kpiGap);

    // Fond gris très léger #F8FAFC + bordure fine #E2E8F0
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.3);
    doc.roundedRect(cx, kpiY, kpiW, kpiH, 2, 2, 'FD');

    // Liseré supérieur vert menthe #4EE388
    doc.setFillColor(78, 227, 136);
    doc.rect(cx + 0.5, kpiY, kpiW - 1, 1.3, 'F');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.6);
    doc.setTextColor(100, 116, 139);
    doc.text(sanitizePdfText(card.title), cx + 3, kpiY + 6.2);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(card.value.length > 13 ? 9.5 : 11.5);
    doc.setTextColor(20, 20, 20);
    doc.text(sanitizePdfText(card.value), cx + 3, kpiY + 13.5);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(100, 116, 139);
    doc.text(sanitizePdfText(card.sub), cx + 3, kpiY + 18.8);

    // Mini jauge de progression visuelle sur les cartes 1 et 2
    if (card.gaugePct !== undefined) {
      const barX = cx + 3;
      const barY = kpiY + 21.5;
      const barW = kpiW - 6;
      doc.setFillColor(226, 232, 240);
      doc.roundedRect(barX, barY, barW, 2, 0.8, 0.8, 'F');

      if (card.gaugePct > 0) {
        doc.setFillColor(78, 227, 136);
        doc.roundedRect(
          barX,
          barY,
          Math.max(2, (barW * card.gaugePct) / 100),
          2,
          0.8,
          0.8,
          'F'
        );
      }
    }
  });

  // ==========================================================================
  // 2B. COURBE GRAPHIQUE DE PROGRESSION VECTORIELLE & SCORE SEMAINE (/100)
  // ==========================================================================
  const primarySeries = pickPrimaryProgressionSeries(workouts, cardioSessions);
  const weeklyScore = calculateWeeklyScore({
    weekStartISO: report.weekStartISO,
    workouts,
    cardioSessions,
  });

  const scoreBarY = kpiY + kpiH + 4;
  const musclesLine =
    weeklyScore.muscleBreakdown.length > 0
      ? weeklyScore.muscleBreakdown
          .slice(0, 6)
          .map((m) => `${m.label} (${m.count} ${m.unit})`)
          .join('  •  ')
      : 'Aucun groupe musculaire enregistré sur cette semaine.';

  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.3);
  doc.roundedRect(margin, scoreBarY, contentW, 13.5, 2, 2, 'FD');
  doc.setFillColor(78, 227, 136);
  doc.roundedRect(margin, scoreBarY, 3, 13.5, 1, 1, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(20, 20, 20);
  doc.text(
    sanitizePdfText(
      `Score de la Semaine : ${weeklyScore.score} / 100 (${weeklyScore.appreciation})  •  Régularité ${weeklyScore.regularityPoints}/40  |  Intensité ${weeklyScore.volumeIntensityPoints}/35  |  Équilibre ${weeklyScore.muscleBalancePoints}/25`
    ),
    margin + 6,
    scoreBarY + 5.5
  );
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.4);
  doc.setTextColor(71, 85, 105);
  doc.text(
    sanitizePdfText(`Groupes travaillés : ${musclesLine}`),
    margin + 6,
    scoreBarY + 10.6
  );

  const chartY = scoreBarY + 17;
  const chartH = drawProgressionChartBlock(
    doc,
    primarySeries,
    margin,
    chartY,
    contentW
  );

  // ==========================================================================
  // 3. TABLEAU JOUR PAR JOUR (LUNDI -> DIMANCHE, LARGEUR TOTALE EXACTE 182mm)
  // ==========================================================================
  const tableTitleY = chartY + chartH + 7;
  drawDumbbellIcon(doc, margin, tableTitleY - 4.5);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(20, 20, 20);
  doc.text('Journal hebdomadaire (Lundi à Dimanche)', margin + 12.5, tableTitleY);

  const statutLabelMap = {
    terminee: 'Terminée',
    planifiee: 'Planifiée',
    reportee: 'Reportée',
    repos: 'Repos',
  } as const;

  const tableBody = report.jours.map((j) => {
    const dateCourte = `${j.dateISO.slice(8, 10)}/${j.dateISO.slice(5, 7)}`;
    const creneauText =
      j.dureeMinutes > 0
        ? `${j.horaireLabel}\n(${formatDurationCompact(j.dureeMinutes)})`
        : j.horaireLabel;

    // Exercices formatés sur plusieurs lignes dans la cellule pour zéro débordement
    const exercicesMultiline =
      j.exercicesLignes && j.exercicesLignes.length > 0
        ? j.exercicesLignes.map((line) => `• ${line}`).join('\n')
        : j.exercicesResume;

    const disciplineCell =
      j.volumeKg > 0
        ? `${j.annonceVsRealiseLabel}\nVol. ${formatNumberSpaced(j.volumeKg)} kg`
        : j.bodyweightReps > 0
          ? `${j.annonceVsRealiseLabel}\n${j.bodyweightReps} reps PDC`
          : j.annonceVsRealiseLabel;

    return [
      sanitizePdfText(`${j.jourLabel}\n${dateCourte}`),
      sanitizePdfText(creneauText),
      sanitizePdfText(statutLabelMap[j.statut]),
      sanitizePdfText(exercicesMultiline),
      sanitizePdfText(disciplineCell),
    ];
  });

  autoTable(doc, {
    startY: tableTitleY + 3.5,
    margin: { left: margin, right: margin, bottom: 20 },
    tableWidth: contentW, // 182 mm exact
    head: [
      [
        'Jour & Date',
        'Créneau & Durée',
        'Statut',
        'Exercices & Détails',
        'Annoncé vs Réalisé',
      ],
    ],
    body: tableBody,
    styles: {
      font: 'helvetica',
      overflow: 'linebreak',
      fontSize: 8.5,
      cellPadding: 3,
      valign: 'middle',
      textColor: [30, 41, 59],
      lineColor: [226, 232, 240],
      lineWidth: 0.25,
    },
    headStyles: {
      fillColor: [20, 20, 20],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 8.5,
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252], // #F8FAFC
    },
    columnStyles: {
      0: { cellWidth: PDF_TABLE_COLUMN_WIDTHS.jour, fontStyle: 'bold' },
      1: { cellWidth: PDF_TABLE_COLUMN_WIDTHS.creneau },
      2: { cellWidth: PDF_TABLE_COLUMN_WIDTHS.statut, fontStyle: 'bold' },
      3: { cellWidth: PDF_TABLE_COLUMN_WIDTHS.exercices },
      4: { cellWidth: PDF_TABLE_COLUMN_WIDTHS.discipline },
    },
  });

  // ==========================================================================
  // 4. ENCADRÉ « DIAGNOSTIC HONNÊTE DE LA SEMAINE » À HAUTEUR DYNAMIQUE
  // ==========================================================================
  const lastTableY =
    (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable
      ?.finalY ?? 180;
  let currentY = lastTableY + 8;

  const palette = getVerdictPalette(report.verdict);

  // Calcul précis de toutes les lignes via splitTextToSize(..., 170) AVANT dessin
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.8);
  const resumeLines = doc.splitTextToSize(
    sanitizePdfText(report.verdictResume),
    170
  ) as string[];

  const fortLines = report.pointsForts.flatMap(
    (pt) =>
      doc.splitTextToSize(sanitizePdfText(`+  ${pt}`), 170) as string[]
  );

  const corrigerLines = report.pointsACorriger.flatMap(
    (pt) =>
      doc.splitTextToSize(sanitizePdfText(`!  ${pt}`), 170) as string[]
  );

  const totalTextLines =
    resumeLines.length + fortLines.length + corrigerLines.length;
  // Formule exacte : hauteur du bloc calculée dynamiquement (5mm / ligne + en-têtes & marges)
  const boxHeight = totalTextLines * 5 + 32;

  // Saut de page automatique si l'encadré dépasserait 275mm
  if (currentY + boxHeight > 275) {
    doc.addPage();
    currentY = 18;
  }

  // Rectangle de fond + bordure fine
  doc.setFillColor(...palette.bg);
  doc.setDrawColor(...palette.border);
  doc.setLineWidth(0.35);
  doc.roundedRect(margin, currentY, contentW, boxHeight, 2.5, 2.5, 'FD');

  // Barre latérale gauche colorée selon le verdict
  doc.setFillColor(...palette.bar);
  doc.roundedRect(margin, currentY, 3.5, boxHeight, 1.5, 1.5, 'F');

  // Titre + Badge Verdict
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(20, 20, 20);
  doc.text('Diagnostic Honnête de la Semaine', margin + 7, currentY + 8.5);

  const verdictLabel = sanitizePdfText(report.verdictTitre.toUpperCase());
  doc.setFontSize(7.5);
  const vBadgeW = doc.getTextWidth(verdictLabel) + 7;
  doc.setFillColor(...palette.bar);
  doc.roundedRect(
    margin + contentW - vBadgeW - 4,
    currentY + 4,
    vBadgeW,
    6,
    1.5,
    1.5,
    'F'
  );
  doc.setTextColor(255, 255, 255);
  doc.text(verdictLabel, margin + contentW - vBadgeW / 2 - 4, currentY + 8, {
    align: 'center',
  });

  // Texte du résumé
  let textY = currentY + 15.5;
  doc.setFont('helvetica', 'italic');
  doc.setFontSize(8.8);
  doc.setTextColor(51, 65, 85);
  doc.text(resumeLines, margin + 7, textY, { lineHeightFactor: 1.35 });
  textY += resumeLines.length * 5 + 3.5;

  // Points forts réels
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.2);
  doc.setTextColor(21, 128, 61);
  doc.text('POINTS FORTS RÉELS', margin + 7, textY);
  textY += 5;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(30, 41, 59);
  doc.text(fortLines, margin + 7, textY, { lineHeightFactor: 1.35 });
  textY += fortLines.length * 5 + 3.5;

  // Points de régression / amélioration
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.2);
  doc.setTextColor(...palette.badgeText);
  doc.text('POINTS À CORRIGER DÈS LUNDI', margin + 7, textY);
  textY += 5;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(30, 41, 59);
  doc.text(corrigerLines, margin + 7, textY, { lineHeightFactor: 1.35 });

  // ==========================================================================
  // 4B. BANDEAU SÉRIE DE RÉGULARITÉ (STREAK) & BADGES DÉBLOQUÉS (OPTIONNEL)
  // ==========================================================================
  let nextSectionY = currentY + boxHeight + 7;
  if (badgesSummary) {
    let badgeY = nextSectionY;
    const unlockedNames = badgesSummary.badges
      .filter((b) => b.debloque)
      .map((b) => b.titre);
    const badgesLine = sanitizePdfText(
      unlockedNames.length > 0
        ? `Badges débloqués (${badgesSummary.unlockedCount}/6) : ${unlockedNames.join(' • ')}`
        : 'Badges débloqués (0/6) : Termine ta 1ère séance pour débloquer "Premier Pas".'
    );
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    const wrappedBadges = doc.splitTextToSize(badgesLine, 170) as string[];
    const badgeBoxH = wrappedBadges.length * 4.5 + 13;

    if (badgeY + badgeBoxH > 275) {
      doc.addPage();
      badgeY = 18;
    }

    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(226, 232, 240);
    doc.roundedRect(margin, badgeY, contentW, badgeBoxH, 2, 2, 'FD');

    doc.setFillColor(78, 227, 136);
    doc.roundedRect(margin, badgeY, 3, badgeBoxH, 1, 1, 'F');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(20, 20, 20);
    doc.text(
      sanitizePdfText(
        `Régularité (Streak) : ${badgesSummary.currentStreakWeeks} sem. consécutive${badgesSummary.currentStreakWeeks > 1 ? 's' : ''}  •  Record : ${badgesSummary.bestStreakWeeks} sem.`
      ),
      margin + 6,
      badgeY + 6.5
    );

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(71, 85, 105);
    doc.text(wrappedBadges, margin + 6, badgeY + 12);
    nextSectionY = badgeY + badgeBoxH + 6;
  }

  // ==========================================================================
  // 4C. ENCADRÉ « VERDICT DU COACH & BILAN DE PROGRESSION » EN BAS DU PDF
  // ==========================================================================
  const athleteFirst =
    profile.prenom?.trim() ||
    profile.nom.trim().split(/\s+/)[0] ||
    'Athlète';
  const coachVerdict = buildHonestCoachVerdict({
    athleteFirstName: athleteFirst,
    series: primarySeries,
    report,
  });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.6);
  const coachLines = doc.splitTextToSize(
    sanitizePdfText(coachVerdict.message),
    166
  ) as string[];
  const coachBoxH = coachLines.length * 4.6 + 15;

  let coachY = nextSectionY;
  if (coachY + coachBoxH > 275) {
    doc.addPage();
    coachY = 18;
  }

  const coachAccent: [number, number, number] =
    coachVerdict.tone === 'positive'
      ? [78, 227, 136]
      : coachVerdict.tone === 'negative'
        ? [248, 113, 113]
        : [148, 163, 184];

  doc.setFillColor(13, 13, 13);
  doc.setDrawColor(...coachAccent);
  doc.setLineWidth(0.45);
  doc.roundedRect(margin, coachY, contentW, coachBoxH, 2.5, 2.5, 'FD');

  // Barre latérale colorée
  doc.setFillColor(...coachAccent);
  doc.roundedRect(margin, coachY, 3.5, coachBoxH, 1.5, 1.5, 'F');

  // Titre + flèche vectorielle
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(...coachAccent);
  doc.text(
    sanitizePdfText(`Verdict du Coach & Bilan de Progression • ${coachVerdict.title}`),
    margin + 7.5,
    coachY + 7.5
  );

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(226, 232, 240);
  doc.text(coachLines, margin + 7.5, coachY + 13.5, { lineHeightFactor: 1.32 });

  // ==========================================================================
  // 5. PIED DE PAGE OFFICIEL [R]EPZY SUR CHAQUE PAGE
  // ==========================================================================
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.3);
    doc.line(margin, 284, PDF_PAGE_WIDTH_MM - margin, 284);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.2);
    doc.setTextColor(100, 116, 139);
    doc.text(
      sanitizePdfText(
        "Bilan officiel généré depuis l'application [R]EPZY (repzy-rho.vercel.app) • Développé et conçu par El Hadji Mor Ndiaye"
      ),
      margin,
      289
    );
    doc.text(
      `Page ${p} / ${totalPages}`,
      PDF_PAGE_WIDTH_MM - margin,
      289,
      { align: 'right' }
    );
  }

  return {
    doc,
    pageCount: totalPages,
    diagnosticY: currentY,
    diagnosticBoxHeight: boxHeight,
  };
}

/**
 * Génère et télécharge immédiatement le rapport PDF hebdomadaire (100 % hors ligne).
 */
export async function downloadWeeklyReportPDF(
  report: RapportHebdomadaire,
  profile: ProfilUtilisateur,
  badgesSummary?: StreaksAndBadgesSummary,
  workouts: SeanceEnregistree[] = [],
  cardioSessions: CardioSessionRecord[] = []
): Promise<void> {
  const { doc } = await buildWeeklyReportPDFDoc(
    report,
    profile,
    undefined,
    badgesSummary,
    workouts,
    cardioSessions
  );
  doc.save(`REPZY-Bilan-Semaine-${report.weekStartISO}.pdf`);
}
