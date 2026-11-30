/**
 * REPZY — Moteur Partagé de Courbe de Progression & Verdict du Coach
 * ------------------------------------------------------------------
 * Utilisé à l'identique par :
 *  - Le graphique SVG interactif de `StatsTab.tsx` (`ProgressionChartCard.tsx`)
 *  - Le tracé vectoriel haute précision dans `pdfReportGenerator.ts` (jsPDF)
 *  - L'encadré « Verdict du Coach & Bilan de Progression » tout en bas du PDF
 */

import type {
  CardioSessionRecord,
  SeanceEnregistree,
} from '../services/storageService';
import { CARDIO_ACTIVITIES } from './cardioEngine';
import type { RapportHebdomadaire } from './weeklyReportEngine';

export type ProgressionMetricKey = 'volume' | 'strength' | 'cardio';

export interface ProgressionPoint {
  dateISO: string;
  label: string; // ex. "14/03"
  value: number;
  sessionName: string;
}

export interface ProgressionChartSeries {
  metric: ProgressionMetricKey;
  title: string;
  unit: 'kg' | 'km';
  points: ProgressionPoint[];
  hasEnoughData: boolean;
  deltaPct: number;
  deltaAbs: number;
  trend: 'up' | 'down' | 'flat';
  trendBadge: string;
}

export interface CoachVerdictMessage {
  tone: 'positive' | 'negative' | 'neutral';
  title: string;
  deltaPct: number;
  message: string;
}

function formatShortDayMonth(dateISO: string): string {
  const parts = dateISO.split('-');
  if (parts.length < 3) return dateISO;
  return `${parts[2]}/${parts[1]}`;
}

function computeWorkoutAvg1RM(w: SeanceEnregistree): number {
  const rms = w.exercices.map((e) => e.meilleur1RM).filter((v) => v > 0);
  if (rms.length === 0) return 0;
  return Math.round((rms.reduce((s, v) => s + v, 0) / rms.length) * 10) / 10;
}

export function buildProgressionChartSeries(
  metric: ProgressionMetricKey,
  workouts: SeanceEnregistree[],
  cardioSessions: CardioSessionRecord[],
  maxPoints = 12
): ProgressionChartSeries {
  let rawPoints: ProgressionPoint[] = [];
  let title = 'Volume Musculation (kg)';
  let unit: 'kg' | 'km' = 'kg';

  if (metric === 'volume') {
    title = 'Volume Musculation (kg)';
    unit = 'kg';
    const sorted = [...workouts].sort((a, b) =>
      (a.endedAt ?? a.horodatageISO ?? a.dateISO).localeCompare(
        b.endedAt ?? b.horodatageISO ?? b.dateISO
      )
    );
    rawPoints = sorted.map((w) => ({
      dateISO: w.dateISO,
      label: formatShortDayMonth(w.dateISO),
      value: Math.round(w.volumeTotalKg),
      sessionName: w.programmeNom,
    }));
  } else if (metric === 'strength') {
    title = 'Force / 1RM Moyen (kg)';
    unit = 'kg';
    const sorted = [...workouts].sort((a, b) =>
      (a.endedAt ?? a.horodatageISO ?? a.dateISO).localeCompare(
        b.endedAt ?? b.horodatageISO ?? b.dateISO
      )
    );
    rawPoints = sorted
      .map((w) => ({
        dateISO: w.dateISO,
        label: formatShortDayMonth(w.dateISO),
        value: computeWorkoutAvg1RM(w),
        sessionName: w.programmeNom,
      }))
      .filter((p) => p.value > 0);
  } else {
    title = 'Distance Cardio (km)';
    unit = 'km';
    const sorted = [...cardioSessions].sort((a, b) =>
      (a.endedAt ?? a.dateISO).localeCompare(b.endedAt ?? b.dateISO)
    );
    rawPoints = sorted.map((c) => ({
      dateISO: c.dateISO,
      label: formatShortDayMonth(c.dateISO),
      value: Math.round(c.distanceKm * 100) / 100,
      sessionName: CARDIO_ACTIVITIES[c.activity].label,
    }));
  }

  const points = rawPoints.slice(-maxPoints);
  const hasEnoughData = points.length >= 2;

  let deltaAbs = 0;
  let deltaPct = 0;
  let trend: 'up' | 'down' | 'flat' = 'flat';
  let trendBadge = '→ Stable (0 %)';

  if (hasEnoughData) {
    const first = points[0].value;
    const last = points[points.length - 1].value;
    deltaAbs = Math.round((last - first) * 100) / 100;

    if (first > 0) {
      deltaPct = Math.round(((last - first) / first) * 100);
    } else if (last > 0) {
      deltaPct = 100;
    }

    if (deltaPct > 0 || (deltaPct === 0 && deltaAbs > 0)) {
      trend = 'up';
      trendBadge = `↗ +${Math.abs(deltaPct)} % En hausse`;
    } else if (deltaPct < 0 || (deltaPct === 0 && deltaAbs < 0)) {
      trend = 'down';
      trendBadge = `↘ -${Math.abs(deltaPct)} % En baisse`;
    }
  }

  return {
    metric,
    title,
    unit,
    points,
    hasEnoughData,
    deltaPct,
    deltaAbs,
    trend,
    trendBadge,
  };
}

/**
 * Sélectionne automatiquement la courbe la plus pertinente pour le Bilan PDF
 * (Volume Musculation en priorité, sinon Distance Cardio, sinon Force 1RM).
 */
export function pickPrimaryProgressionSeries(
  workouts: SeanceEnregistree[],
  cardioSessions: CardioSessionRecord[]
): ProgressionChartSeries {
  const vol = buildProgressionChartSeries('volume', workouts, cardioSessions);
  if (vol.hasEnoughData) return vol;

  const cardio = buildProgressionChartSeries(
    'cardio',
    workouts,
    cardioSessions
  );
  if (cardio.hasEnoughData) return cardio;

  const strength = buildProgressionChartSeries(
    'strength',
    workouts,
    cardioSessions
  );
  if (strength.hasEnoughData) return strength;

  return vol;
}

/**
 * Génère le mot de bilan honnête & personnalisé tout en bas du PDF
 * en comparant les performances actuelles aux précédentes.
 */
export function buildHonestCoachVerdict(params: {
  athleteFirstName: string;
  series: ProgressionChartSeries;
  report?: Pick<RapportHebdomadaire, 'evolutionVolumePct' | 'verdict'>;
}): CoachVerdictMessage {
  const cleanName = params.athleteFirstName.trim() || 'Athlète';
  const { series, report } = params;

  let deltaPct = 0;
  if (series.hasEnoughData) {
    deltaPct = series.deltaPct;
  } else if (
    report?.evolutionVolumePct !== null &&
    report?.evolutionVolumePct !== undefined
  ) {
    deltaPct = report.evolutionVolumePct;
  } else if (report?.verdict === 'regression') {
    deltaPct = -10;
  }

  if (deltaPct > 0) {
    return {
      tone: 'positive',
      title: 'Progression confirmée',
      deltaPct,
      message: `Félicitations ${cleanName} ! Ta courbe de progression est en hausse (+${deltaPct} %). Ta discipline à l'entraînement porte ses fruits : tes charges et ton volume progressent concrètement. Continue sur cette dynamique, chaque séance te rapproche de ton objectif.`,
    };
  }

  if (deltaPct < 0) {
    return {
      tone: 'negative',
      title: 'Bilan honnête — Recadrage nécessaire',
      deltaPct,
      message: `Bilan honnête, ${cleanName} : tes indicateurs sont en baisse sur cette période (${deltaPct} %). Le volume ou la régularité a diminué par rapport à ton niveau précédent. Ne lâche rien : recadre ton planning dès la prochaine séance, soigne ta récupération et fais remonter cette courbe.`,
    };
  }

  return {
    tone: 'neutral',
    title: 'Point de référence officiel',
    deltaPct: 0,
    message: `Point de référence établi, ${cleanName} ! Tes performances sont stables (ou il s'agit de ta première semaine enregistrée). Ce bilan devient ta base officielle à dépasser dès la semaine prochaine.`,
  };
}

