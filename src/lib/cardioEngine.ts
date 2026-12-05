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
  speedMps?: number | null; // Vitesse Doppler fournie par coords.speed (iOS/Android)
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

// ============================================================================
// MOTEUR GPS HAUTE PRÉCISION (MÉTHODE APPLE FORME & STRAVA — 5 ÉTAPES)
// ============================================================================

export type GpsSignalQuality = 'optimal' | 'medium' | 'acquiring';

export interface GpsSignalMeta {
  quality: GpsSignalQuality;
  label: string;
}

export function getGpsSignalQuality(
  accuracyMeters: number | null,
  _isLocked?: boolean
): GpsSignalMeta {
  if (
    accuracyMeters === null ||
    !Number.isFinite(accuracyMeters) ||
    accuracyMeters > 50
  ) {
    return { quality: 'acquiring', label: 'Recherche GPS…' };
  }
  if (accuracyMeters <= 20) {
    return { quality: 'optimal', label: 'GPS Fort' };
  }
  return { quality: 'medium', label: 'GPS Moyen' };
}

/**
 * Filtre de Kalman 2D pour coordonnées géographiques (latitude, longitude).
 * Lisse les micro-oscillations et l'effet "zig-zag" selon la variance (accuracy²) et dt.
 */
export class GpsKalmanFilter {
  private lat = 0;
  private lon = 0;
  private variance = -1; // m²
  private timestampMs = 0;
  private readonly qMetersPerSec: number;

  constructor(qMetersPerSec = 3.0) {
    this.qMetersPerSec = qMetersPerSec;
  }

  reset(): void {
    this.variance = -1;
    this.timestampMs = 0;
  }

  process(
    lat: number,
    lon: number,
    accuracyMeters: number,
    timestampMs: number
  ): { lat: number; lon: number; accuracy: number } {
    const acc = Math.max(3, accuracyMeters);

    if (this.variance < 0) {
      this.lat = lat;
      this.lon = lon;
      this.variance = acc * acc;
      this.timestampMs = timestampMs;
      return { lat: this.lat, lon: this.lon, accuracy: Math.sqrt(this.variance) };
    }

    const dtSec = Math.max(0, (timestampMs - this.timestampMs) / 1000);
    if (dtSec > 0) {
      // Prédiction : la variance augmente avec le temps écoulé
      this.variance += dtSec * this.qMetersPerSec * this.qMetersPerSec;
      this.timestampMs = timestampMs;
    }

    // Gain de Kalman K ∈ [0, 1]
    const k = this.variance / (this.variance + acc * acc);
    this.lat += k * (lat - this.lat);
    this.lon += k * (lon - this.lon);
    this.variance = (1 - k) * this.variance;

    return {
      lat: this.lat,
      lon: this.lon,
      accuracy: Math.sqrt(this.variance),
    };
  }
}

export interface PrecisionGpsStepResult {
  accepted: boolean;
  isLocked: boolean;
  deltaKm: number;
  totalDistanceKm: number;
  activeDurationSeconds: number;
  filteredPoint: { lat: number; lon: number } | null;
  rollingPaceFormatted: string;
  rollingSpeedKmh: number;
  signalQuality: GpsSignalQuality;
  rejectReason?:
    | 'cold_start'
    | 'acquiring_lock'
    | 'low_accuracy'
    | 'below_threshold'
    | 'too_slow'
    | 'speed_spike'
    | 'accel_spike'
    | 'invalid_time';
}

const GPS_LOCK_MAX_ACCURACY_M = 50;
const GPS_TRACKER_MAX_ACCURACY_M = 50;
const GPS_CATCHUP_MAX_SPEED_KMH = 25; // Rattrapage intelligent cohérent en course (< 25 km/h)
const ROLLING_WINDOW_MS = 12000; // Fenêtre glissante réactive 12s (10-15s)

function getActivitySpeedLimits(activity: CardioActivityType): {
  minSpeedMps: number;
  maxSpeedMps: number;
  maxCatchupKmh: number;
  kalmanQ: number;
} {
  switch (activity) {
    case 'velo_exterieur':
      return {
        minSpeedMps: 0.75,
        maxSpeedMps: 24.0, // ~86 km/h
        maxCatchupKmh: 65,
        kalmanQ: 5.5,
      };
    case 'marche_rapide':
      return {
        minSpeedMps: 0.45,
        maxSpeedMps: 5.6, // ~20 km/h
        maxCatchupKmh: 14,
        kalmanQ: 1.6,
      };
    case 'course_exterieur':
    case 'course_tapis':
    default:
      return {
        minSpeedMps: 0.7,
        maxSpeedMps: 9.2, // ~33 km/h (rejette uniquement les vrais sauts aberrants > 33 km/h)
        maxCatchupKmh: GPS_CATCHUP_MAX_SPEED_KMH,
        kalmanQ: 1.8,
      };
  }
}

/**
 * Moteur géodésique haute précision (pause 100 % manuelle, zéro Auto-Pause) :
 * 1. Stabilisation au démarrage (ignore 2 premiers points + verrouillage accuracy <= 50m)
 * 2. Filtre de Kalman 2D
 * 3. Seuil dynamique anti-dérive : Math.max(2.5, Math.min(accuracy * 0.25, 8))
 * 4. Vitesse Doppler & rattrapage intelligent (< 25 km/h en course)
 * 5. Allure glissante 12s (le chrono tourne toujours jusqu'à Pause manuelle)
 */
export class PrecisionGpsTracker {
  private readonly kalman: GpsKalmanFilter;
  private readonly limits: {
    minSpeedMps: number;
    maxSpeedMps: number;
    maxCatchupKmh: number;
    kalmanQ: number;
  };

  private coldStartIgnoredCount = 0;
  private isLocked = false;
  private lastAnchor: { lat: number; lon: number; timestampMs: number } | null =
    null;
  private lastPointTimestampMs: number | null = null;
  private lastValidSpeedMps: number | null = null;

  private totalDistanceKm = 0;
  private activeDurationMs = 0;

  // Rolling 12s window
  private rollingSamples: Array<{ timestampMs: number; distanceKm: number }> =
    [];

  constructor(activity: CardioActivityType) {
    this.limits = getActivitySpeedLimits(activity);
    this.kalman = new GpsKalmanFilter(this.limits.kalmanQ);
  }

  /**
   * Réinitialise la stabilisation GPS lors d'une reprise après pause manuelle
   * sans perdre la distance ni le temps actif déjà cumulés.
   */
  resetSegmentOnResume(): void {
    this.coldStartIgnoredCount = 0;
    this.isLocked = false;
    this.lastAnchor = null;
    this.lastPointTimestampMs = null;
    this.lastValidSpeedMps = null;
    this.kalman.reset();
  }

  getTotalDistanceKm(): number {
    return this.totalDistanceKm;
  }

  getActiveDurationSeconds(): number {
    return Math.floor(this.activeDurationMs / 1000);
  }

  getIsLocked(): boolean {
    return this.isLocked;
  }

  private computeRollingMetrics(
    nowMs: number,
    dopplerSpeedMps?: number | null
  ): {
    rollingPaceFormatted: string;
    rollingSpeedKmh: number;
  } {
    // 1. Priorité à la vitesse Doppler fiable (coords.speed) pour une allure instantanée ultra-réactive
    if (
      typeof dopplerSpeedMps === 'number' &&
      Number.isFinite(dopplerSpeedMps) &&
      dopplerSpeedMps >= this.limits.minSpeedMps &&
      dopplerSpeedMps <= this.limits.maxSpeedMps
    ) {
      const smoothedMps =
        this.lastValidSpeedMps !== null && this.lastValidSpeedMps >= this.limits.minSpeedMps
          ? dopplerSpeedMps * 0.65 + this.lastValidSpeedMps * 0.35
          : dopplerSpeedMps;
      const speedKmh = Math.round(smoothedMps * 3.6 * 10) / 10;
      const secPerKm = 1000 / smoothedMps;
      return {
        rollingPaceFormatted: formatPaceMinPerKm(secPerKm, 1),
        rollingSpeedKmh: speedKmh,
      };
    }

    // 2. Fallback sur fenêtre glissante courte (12 s)
    const cutoff = nowMs - ROLLING_WINDOW_MS;
    while (
      this.rollingSamples.length > 2 &&
      this.rollingSamples[0].timestampMs < cutoff
    ) {
      this.rollingSamples.shift();
    }
    if (this.rollingSamples.length < 2) {
      return {
        rollingPaceFormatted: formatPaceMinPerKm(
          this.getActiveDurationSeconds(),
          this.totalDistanceKm
        ),
        rollingSpeedKmh: calculateSpeedKmh(
          this.getActiveDurationSeconds(),
          this.totalDistanceKm
        ),
      };
    }
    const oldest = this.rollingSamples[0];
    const newest = this.rollingSamples[this.rollingSamples.length - 1];
    const dtSec = (newest.timestampMs - oldest.timestampMs) / 1000;
    const dKm = newest.distanceKm - oldest.distanceKm;
    if (dtSec < 2 || dKm < 0.003) {
      return {
        rollingPaceFormatted: `--'--"/km`,
        rollingSpeedKmh: 0,
      };
    }
    return {
      rollingPaceFormatted: formatPaceMinPerKm(dtSec, dKm),
      rollingSpeedKmh: calculateSpeedKmh(dtSec, dKm),
    };
  }

  processPoint(point: GpsPoint): PrecisionGpsStepResult {
    const nowMs = point.timestampMs;

    // Étape 1 : Stabilisation au démarrage (Anti-Cold-Start : ignore les 2 premiers points)
    if (this.coldStartIgnoredCount < 2) {
      this.coldStartIgnoredCount += 1;
      return {
        accepted: false,
        isLocked: false,
        deltaKm: 0,
        totalDistanceKm: this.totalDistanceKm,
        activeDurationSeconds: this.getActiveDurationSeconds(),
        filteredPoint: null,
        rollingPaceFormatted: `--'--"/km`,
        rollingSpeedKmh: 0,
        signalQuality: 'acquiring',
        rejectReason: 'cold_start',
      };
    }

    // Verrouillage initial exigeant accuracy <= 50 m
    if (!this.isLocked) {
      if (point.accuracy > GPS_LOCK_MAX_ACCURACY_M) {
        return {
          accepted: false,
          isLocked: false,
          deltaKm: 0,
          totalDistanceKm: this.totalDistanceKm,
          activeDurationSeconds: this.getActiveDurationSeconds(),
          filteredPoint: null,
          rollingPaceFormatted: `--'--"/km`,
          rollingSpeedKmh: 0,
          signalQuality: 'acquiring',
          rejectReason: 'acquiring_lock',
        };
      }
      const filtered = this.kalman.process(
        point.lat,
        point.lon,
        point.accuracy,
        nowMs
      );
      this.isLocked = true;
      this.lastAnchor = { lat: filtered.lat, lon: filtered.lon, timestampMs: nowMs };
      this.lastPointTimestampMs = nowMs;
      this.rollingSamples.push({
        timestampMs: nowMs,
        distanceKm: this.totalDistanceKm,
      });

      return {
        accepted: true,
        isLocked: true,
        deltaKm: 0,
        totalDistanceKm: this.totalDistanceKm,
        activeDurationSeconds: this.getActiveDurationSeconds(),
        filteredPoint: { lat: filtered.lat, lon: filtered.lon },
        rollingPaceFormatted: `--'--"/km`,
        rollingSpeedKmh: 0,
        signalQuality: getGpsSignalQuality(point.accuracy, true).quality,
      };
    }

    const signalQuality = getGpsSignalQuality(point.accuracy, true).quality;

    // Vérification horodatage croissant
    if (
      this.lastPointTimestampMs !== null &&
      nowMs <= this.lastPointTimestampMs
    ) {
      const rolling = this.computeRollingMetrics(nowMs);
      return {
        accepted: false,
        isLocked: true,
        deltaKm: 0,
        totalDistanceKm: this.totalDistanceKm,
        activeDurationSeconds: this.getActiveDurationSeconds(),
        filteredPoint: null,
        ...rolling,
        signalQuality,
        rejectReason: 'invalid_time',
      };
    }

    const tickDtMs =
      this.lastPointTimestampMs !== null ? nowMs - this.lastPointTimestampMs : 0;

    // Précision : accepte jusqu'à 50 m en ville, rejette uniquement > 50 m
    if (point.accuracy > GPS_TRACKER_MAX_ACCURACY_M) {
      if (tickDtMs > 0) {
        this.activeDurationMs += tickDtMs;
      }
      this.lastPointTimestampMs = nowMs;
      const rolling = this.computeRollingMetrics(nowMs);
      return {
        accepted: false,
        isLocked: true,
        deltaKm: 0,
        totalDistanceKm: this.totalDistanceKm,
        activeDurationSeconds: this.getActiveDurationSeconds(),
        filteredPoint: null,
        ...rolling,
        signalQuality: 'acquiring',
        rejectReason: 'low_accuracy',
      };
    }

    // Étape 2 : Filtre de Kalman 2D
    const filtered = this.kalman.process(
      point.lat,
      point.lon,
      point.accuracy,
      nowMs
    );

    const anchor = this.lastAnchor!;
    const dtFromAnchorSec = Math.max(0.001, (nowMs - anchor.timestampMs) / 1000);
    const deltaKm = haversineDistanceKm(
      anchor.lat,
      anchor.lon,
      filtered.lat,
      filtered.lon
    );
    const deltaMeters = deltaKm * 1000;
    const derivedSpeedMps = deltaMeters / dtFromAnchorSec;
    const derivedSpeedKmh = derivedSpeedMps * 3.6;

    const hasDoppler =
      typeof point.speedMps === 'number' &&
      Number.isFinite(point.speedMps) &&
      point.speedMps >= 0;
    const effectiveSpeedMps = hasDoppler ? point.speedMps! : derivedSpeedMps;

    const isStationary =
      (hasDoppler && point.speedMps === 0) ||
      (hasDoppler && point.speedMps! < this.limits.minSpeedMps) ||
      (!hasDoppler && derivedSpeedMps < this.limits.minSpeedMps);

    // Cumul continu du temps actif (aucune pause automatique : pause 100 % manuelle)
    if (tickDtMs > 0) {
      this.activeDurationMs += tickDtMs;
    }
    this.lastPointTimestampMs = nowMs;

    // Rattrapage intelligent & filtre des sauts aberrants uniquement (> 33 km/h en course)
    const isCatchupWindow = dtFromAnchorSec >= 2 && derivedSpeedKmh <= this.limits.maxCatchupKmh;
    if (!isCatchupWindow && derivedSpeedMps > this.limits.maxSpeedMps) {
      const rolling = this.computeRollingMetrics(nowMs);
      return {
        accepted: false,
        isLocked: true,
        deltaKm: 0,
        totalDistanceKm: this.totalDistanceKm,
        activeDurationSeconds: this.getActiveDurationSeconds(),
        filteredPoint: null,
        ...rolling,
        signalQuality,
        rejectReason: 'speed_spike',
      };
    }

    // Rejet mouvement statique / vitesse 0 (filtre le bruit à l'arrêt sans jamais pauser le chrono)
    if (isStationary) {
      const rolling = this.computeRollingMetrics(nowMs);
      return {
        accepted: false,
        isLocked: true,
        deltaKm: 0,
        totalDistanceKm: this.totalDistanceKm,
        activeDurationSeconds: this.getActiveDurationSeconds(),
        filteredPoint: null,
        ...rolling,
        signalQuality,
        rejectReason: 'too_slow',
      };
    }

    // Seuil dynamique abaissé (2.5 m ou accuracy * 0.25) pour une réactivité immédiate en course
    const minDistanceMeters = Math.max(2.5, Math.min(point.accuracy * 0.25, 8));
    if (deltaMeters < minDistanceMeters) {
      const rolling = this.computeRollingMetrics(nowMs, point.speedMps);
      return {
        accepted: false,
        isLocked: true,
        deltaKm: 0,
        totalDistanceKm: this.totalDistanceKm,
        activeDurationSeconds: this.getActiveDurationSeconds(),
        filteredPoint: null,
        ...rolling,
        signalQuality,
        rejectReason: 'below_threshold',
      };
    }

    // Point validé ! On cumule la distance de Haversine et on déplace l'ancre.
    this.totalDistanceKm += deltaKm;
    this.lastAnchor = {
      lat: filtered.lat,
      lon: filtered.lon,
      timestampMs: nowMs,
    };
    this.lastValidSpeedMps = effectiveSpeedMps;
    this.rollingSamples.push({
      timestampMs: nowMs,
      distanceKm: this.totalDistanceKm,
    });

    const rolling = this.computeRollingMetrics(nowMs, point.speedMps);
    return {
      accepted: true,
      isLocked: true,
      deltaKm,
      totalDistanceKm: this.totalDistanceKm,
      activeDurationSeconds: this.getActiveDurationSeconds(),
      filteredPoint: { lat: filtered.lat, lon: filtered.lon },
      ...rolling,
      signalQuality,
    };
  }
}

