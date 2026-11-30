/**
 * REPZY — Moteur Mathématique GPS, Kilométrage, Allure & Calories (Cardio)
 * ------------------------------------------------------------------------
 * Module TypeScript pur, strictement typé et sans dépendance externe.
 *  - Distance exacte au mètre près (Formule de Haversine, R = 6371 km)
 *  - Filtrage anti-parasites GPS (accuracy > 35m, micro-dérive < 3m, sauts aberrants)
 *  - Allure (min/km), vitesse (km/h) et temps de passage (Splits par km)
 *  - Dépense calorique calibrée sur le poids et le MET dynamique
 */

export type CardioActivityType =
  | 'course_exterieur'
  | 'velo_exterieur'
  | 'marche_rapide'
  | 'course_tapis';

export interface GpsPoint {
  lat: number;
  lon: number;
  accuracy: number; // en mètres
  timestampMs: number;
}

export interface KmSplit {
  kmNumber: number; // 1, 2, 3...
  splitDurationSeconds: number; // temps réalisé sur ce km précis
  cumulativeSeconds: number; // temps total écoulé au passage de ce km
  paceFormatted: string; // ex. "5'12\"/km"
}

export interface CardioActivityMeta {
  type: CardioActivityType;
  label: string;
  shortLabel: string;
  usesGps: boolean;
  primaryMetric: 'pace' | 'speed';
  maxValidSpeedKmh: number;
  description: string;
}

export const EARTH_RADIUS_KM = 6371;
export const GPS_MAX_ACCURACY_METERS = 35;
export const GPS_MIN_DELTA_KM = 0.003; // 3 mètres

export const CARDIO_ACTIVITIES: Record<CardioActivityType, CardioActivityMeta> =
  {
    course_exterieur: {
      type: 'course_exterieur',
      label: 'Course en plein air',
      shortLabel: 'Course',
      usesGps: true,
      primaryMetric: 'pace',
      maxValidSpeedKmh: 45,
      description: 'GPS en direct + Allure min/km',
    },
    velo_exterieur: {
      type: 'velo_exterieur',
      label: 'Vélo en plein air',
      shortLabel: 'Vélo',
      usesGps: true,
      primaryMetric: 'speed',
      maxValidSpeedKmh: 85,
      description: 'GPS en direct + Vitesse km/h',
    },
    marche_rapide: {
      type: 'marche_rapide',
      label: 'Marche rapide',
      shortLabel: 'Marche',
      usesGps: true,
      primaryMetric: 'pace',
      maxValidSpeedKmh: 25,
      description: 'GPS en direct + Allure min/km',
    },
    course_tapis: {
      type: 'course_tapis',
      label: 'Course sur tapis / Intérieur',
      shortLabel: 'Tapis',
      usesGps: false,
      primaryMetric: 'pace',
      maxValidSpeedKmh: 45,
      description: 'Chrono + saisie manuelle des km sans GPS',
    },
  };

function toRadians(deg: number): number {
  return (deg * Math.PI) / 180;
}

/**
 * Calcule la distance exacte en kilomètres entre deux coordonnées GPS
 * selon la formule de Haversine (rayon terrestre = 6371 km).
 */
export function haversineDistanceKm(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const dLat = toRadians(lat2 - lat1);
  const dLon = toRadians(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRadians(lat1)) *
      Math.cos(toRadians(lat2)) *
      Math.sin(dLon / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return EARTH_RADIUS_KM * c;
}

export interface GpsFilterDecision {
  accepted: boolean;
  deltaKm: number;
  instantSpeedKmh: number;
  reason?: 'low_accuracy' | 'micro_drift' | 'speed_spike' | 'invalid_time';
}

/**
 * Filtre anti-parasites GPS :
 *  - Rejette si `accuracy > 35m`
 *  - Rejette les micro-dérives `< 3m` (`0.003 km`)
 *  - Rejette les sauts aberrants (`> 45 km/h` course, `> 85 km/h` vélo)
 */
export function evaluateGpsDelta(
  prev: GpsPoint | null,
  next: GpsPoint,
  activity: CardioActivityType
): GpsFilterDecision {
  if (next.accuracy > GPS_MAX_ACCURACY_METERS) {
    return {
      accepted: false,
      deltaKm: 0,
      instantSpeedKmh: 0,
      reason: 'low_accuracy',
    };
  }

  if (!prev) {
    return { accepted: true, deltaKm: 0, instantSpeedKmh: 0 };
  }

  const deltaSeconds = (next.timestampMs - prev.timestampMs) / 1000;
  if (deltaSeconds <= 0) {
    return {
      accepted: false,
      deltaKm: 0,
      instantSpeedKmh: 0,
      reason: 'invalid_time',
    };
  }

  const deltaKm = haversineDistanceKm(prev.lat, prev.lon, next.lat, next.lon);

  if (deltaKm < GPS_MIN_DELTA_KM) {
    return {
      accepted: false,
      deltaKm: 0,
      instantSpeedKmh: 0,
      reason: 'micro_drift',
    };
  }

  const instantSpeedKmh = (deltaKm / deltaSeconds) * 3600;
  const maxSpeed = CARDIO_ACTIVITIES[activity].maxValidSpeedKmh;

  if (instantSpeedKmh > maxSpeed) {
    return {
      accepted: false,
      deltaKm: 0,
      instantSpeedKmh,
      reason: 'speed_spike',
    };
  }

  return {
    accepted: true,
    deltaKm,
    instantSpeedKmh,
  };
}

/**
 * Calcule la vitesse moyenne en km/h (arrondie à 1 décimale).
 */
export function calculateSpeedKmh(
  durationSeconds: number,
  distanceKm: number
): number {
  if (durationSeconds <= 0 || distanceKm <= 0) return 0;
  return Math.round((distanceKm / (durationSeconds / 3600)) * 10) / 10;
}

/**
 * Formate une allure en `min/km` (ex: `5'18"/km`).
 */
export function formatPaceMinPerKm(
  durationSeconds: number,
  distanceKm: number
): string {
  if (durationSeconds <= 0 || distanceKm < 0.01) {
    return `--'--"/km`;
  }
  const secPerKm = Math.round(durationSeconds / distanceKm);
  // Plafond lisible au-delà de 30 min/km
  if (secPerKm > 1800) {
    return `--'--"/km`;
  }
  const mins = Math.floor(secPerKm / 60);
  const secs = secPerKm % 60;
  return `${mins}'${String(secs).padStart(2, '0')}"/km`;
}

/**
 * Formate une durée en secondes en `HH:MM:SS` ou `MM:SS`.
 */
export function formatCardioDuration(
  totalSeconds: number,
  alwaysHours = true
): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  if (alwaysHours || h > 0) {
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

/**
 * Retourne le coefficient MET dynamique selon l'activité et la vitesse (km/h).
 * - Course en plein air : 8.3 à 12.5 MET
 * - Vélo en plein air   : 4.0 à 9.5 MET
 * - Marche rapide       : 3.8 à 4.8 MET
 * - Course sur tapis    : 8.5 MET
 */
export function getDynamicMet(
  activity: CardioActivityType,
  speedKmh: number
): number {
  switch (activity) {
    case 'course_exterieur':
      if (speedKmh <= 8) return 8.3;
      if (speedKmh <= 10) return 9.8;
      if (speedKmh <= 12) return 11.2;
      return 12.5;

    case 'velo_exterieur':
      if (speedKmh <= 14) return 4.0;
      if (speedKmh <= 19) return 6.8;
      if (speedKmh <= 24) return 8.0;
      return 9.5;

    case 'marche_rapide':
      if (speedKmh <= 5) return 3.8;
      if (speedKmh <= 6) return 4.3;
      return 4.8;

    case 'course_tapis':
      return 8.5;
  }
}

/**
 * Calcule la dépense calorique exacte (kcal) :
 * `kcal = Math.round(MET * poidsKg * (durationSeconds / 3600))`
 */
export function calculateCardioCalories(
  activity: CardioActivityType,
  weightKg: number,
  durationSeconds: number,
  speedKmh: number
): number {
  if (weightKg <= 0 || durationSeconds <= 0) return 0;
  const met = getDynamicMet(activity, speedKmh);
  const hours = durationSeconds / 3600;
  return Math.round(met * weightKg * hours);
}

/**
 * Génère la phrase vocale en français pour le Coach Vocal (`window.speechSynthesis`).
 */
export function buildFrenchVoiceAnnouncement(
  kmReached: number,
  totalSeconds: number,
  distanceKm: number,
  activity: CardioActivityType
): string {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  const timePart =
    mins > 0
      ? `${mins} minute${mins > 1 ? 's' : ''} et ${secs} seconde${secs > 1 ? 's' : ''}`
      : `${secs} seconde${secs > 1 ? 's' : ''}`;

  const header =
    kmReached > 0
      ? `Kilomètre ${kmReached} atteint.`
      : `Point chrono : ${distanceKm.toFixed(2).replace('.', ' virgule ')} kilomètres.`;

  if (activity === 'velo_exterieur') {
    const speed = calculateSpeedKmh(totalSeconds, distanceKm);
    return `${header} Temps total : ${timePart}. Vitesse moyenne : ${speed.toString().replace('.', ' virgule ')} kilomètres par heure.`;
  }

  if (distanceKm >= 0.05) {
    const secPerKm = Math.round(totalSeconds / distanceKm);
    const pMin = Math.floor(secPerKm / 60);
    const pSec = secPerKm % 60;
    return `${header} Temps total : ${timePart}. Allure moyenne : ${pMin} minutes ${String(pSec).padStart(2, '0')} par kilomètre.`;
  }

  return `${header} Temps total : ${timePart}.`;
}

