/**
 * REPZY — Moteur de Marge de Progression Athlète
 * ----------------------------------------------
 * Module TypeScript pur comparant le Point de Départ (Jour 1 / 1ère séance)
 * aux Performances Actuelles sur 4 axes :
 *  1. Force & Charges (Musculation) : évolution 1RM moyen & volume soulevé
 *  2. Endurance & Allure (Course & Vélo) : cumul km & gain d'allure min/km
 *  3. Objectif Corporel : progression poids départ -> actuel -> cible
 *  4. Indice de Régularité : séances accomplies vs planifiées
 */

import type { EntreePesee, ProfilUtilisateur } from './fitnessEngine';
import type {
  CardioSessionRecord,
  SeanceEnregistree,
  SeancePlanifiee,
} from '../services/storageService';

export interface ProgressionMarginInput {
  profile: ProfilUtilisateur | null;
  workouts: SeanceEnregistree[];
  cardioSessions: CardioSessionRecord[];
  plannedSessions: SeancePlanifiee[];
  weighIns: EntreePesee[];
}

export interface ProgressionMarginSummary {
  hasActivity: boolean;
  overallProgressPct: number;
  statusLabel: string;
  strength: {
    sessionsCount: number;
    firstAvg1RM: number;
    latestAvg1RM: number;
    delta1RMKg: number;
    delta1RMPct: number;
    firstVolumeKg: number;
    latestVolumeKg: number;
    deltaVolumeKg: number;
    totalVolumeKg: number;
  };
  endurance: {
    sessionsCount: number;
    totalKm: number;
    firstPaceSecPerKm: number;
    latestPaceSecPerKm: number;
    paceGainSecPerKm: number; // positif = plus rapide
    paceGainFormatted: string;
  };
  bodyGoal: {
    isConfigured: boolean;
    startWeightKg: number;
    currentWeightKg: number;
    targetWeightKg: number;
    progressPct: number;
    remainingKg: number;
    summaryText: string;
  };
  regularity: {
    completedCount: number;
    plannedCount: number;
    regularityPct: number;
  };
}

function getWorkoutAvg1RM(workout: SeanceEnregistree): number {
  const valid = workout.exercices
    .map((ex) => ex.meilleur1RM)
    .filter((v) => v > 0);
  if (valid.length === 0) return 0;
  const avg = valid.reduce((s, v) => s + v, 0) / valid.length;
  return Math.round(avg * 10) / 10;
}

function getCardioPaceSecPerKm(c: CardioSessionRecord): number {
  if (c.distanceKm < 0.1 || c.durationSeconds <= 0) return 0;
  return Math.round(c.durationSeconds / c.distanceKm);
}

export function computeProgressionMargin(
  input: ProgressionMarginInput
): ProgressionMarginSummary {
  const { profile, workouts, cardioSessions, plannedSessions, weighIns } = input;

  // 1. Force & Charges (tri chronologique ascendant : oldest -> latest)
  const sortedWorkouts = [...workouts].sort((a, b) =>
    (a.endedAt ?? a.horodatageISO ?? a.dateISO).localeCompare(
      b.endedAt ?? b.horodatageISO ?? b.dateISO
    )
  );
  const firstWorkout = sortedWorkouts[0] ?? null;
  const latestWorkout = sortedWorkouts[sortedWorkouts.length - 1] ?? null;

  const firstAvg1RM = firstWorkout ? getWorkoutAvg1RM(firstWorkout) : 0;
  const latestAvg1RM = latestWorkout ? getWorkoutAvg1RM(latestWorkout) : 0;
  const delta1RMKg =
    sortedWorkouts.length >= 2 && firstAvg1RM > 0 && latestAvg1RM > 0
      ? Math.round((latestAvg1RM - firstAvg1RM) * 10) / 10
      : 0;
  const delta1RMPct =
    sortedWorkouts.length >= 2 && firstAvg1RM > 0 && latestAvg1RM > 0
      ? Math.round(((latestAvg1RM - firstAvg1RM) / firstAvg1RM) * 100)
      : 0;

  const firstVolumeKg = firstWorkout ? firstWorkout.volumeTotalKg : 0;
  const latestVolumeKg = latestWorkout ? latestWorkout.volumeTotalKg : 0;
  const deltaVolumeKg =
    sortedWorkouts.length >= 2 ? latestVolumeKg - firstVolumeKg : 0;
  const totalVolumeKg = sortedWorkouts.reduce(
    (sum, w) => sum + w.volumeTotalKg,
    0
  );

  // 2. Endurance & Allure (tri chronologique ascendant)
  const sortedCardio = [...cardioSessions].sort((a, b) =>
    (a.endedAt ?? a.dateISO).localeCompare(b.endedAt ?? b.dateISO)
  );
  const totalKm =
    Math.round(
      sortedCardio.reduce((sum, c) => sum + c.distanceKm, 0) * 100
    ) / 100;

  const validPaceSessions = sortedCardio.filter(
    (c) => c.distanceKm >= 0.1 && c.durationSeconds > 0
  );
  const firstPaceSecPerKm =
    validPaceSessions.length > 0
      ? getCardioPaceSecPerKm(validPaceSessions[0])
      : 0;
  const latestPaceSecPerKm =
    validPaceSessions.length > 0
      ? getCardioPaceSecPerKm(validPaceSessions[validPaceSessions.length - 1])
      : 0;

  const paceGainSecPerKm =
    validPaceSessions.length >= 2 &&
    firstPaceSecPerKm > 0 &&
    latestPaceSecPerKm > 0
      ? firstPaceSecPerKm - latestPaceSecPerKm
      : 0;

  let paceGainFormatted = '—';
  if (validPaceSessions.length >= 2 && firstPaceSecPerKm > 0) {
    if (paceGainSecPerKm > 0) {
      paceGainFormatted = `-${paceGainSecPerKm}s/km (plus rapide)`;
    } else if (paceGainSecPerKm < 0) {
      paceGainFormatted = `+${Math.abs(paceGainSecPerKm)}s/km`;
    } else {
      paceGainFormatted = 'Stable (0s/km)';
    }
  } else if (validPaceSessions.length === 1) {
    const mins = Math.floor(latestPaceSecPerKm / 60);
    const secs = latestPaceSecPerKm % 60;
    paceGainFormatted = `Base ${mins}'${String(secs).padStart(2, '0')}"/km`;
  }

  // 3. Objectif Corporel
  const sortedWeighIns = [...weighIns].sort((a, b) =>
    a.dateISO.localeCompare(b.dateISO)
  );
  const startWeightKg =
    profile && profile.poidsInitialKg >= 30
      ? profile.poidsInitialKg
      : (sortedWeighIns[0]?.poidsKg ?? 0);
  const currentWeightKg =
    sortedWeighIns.length > 0
      ? sortedWeighIns[sortedWeighIns.length - 1].poidsKg
      : (profile?.poidsActuelKg ?? 0);
  const targetWeightKg = profile?.poidsCibleKg ?? 0;

  const isConfigured =
    startWeightKg >= 30 && currentWeightKg >= 30 && targetWeightKg >= 30;

  let bodyProgressPct = 0;
  let remainingKg = 0;
  let summaryText = 'Complète ton profil pour calculer ta marge corporelle';

  if (isConfigured) {
    const totalDelta = targetWeightKg - startWeightKg;
    remainingKg = Math.round(Math.abs(targetWeightKg - currentWeightKg) * 10) / 10;

    if (Math.abs(totalDelta) < 0.1) {
      bodyProgressPct = 100;
      summaryText = `Objectif maintien atteint (${currentWeightKg} kg)`;
    } else {
      const achieved = currentWeightKg - startWeightKg;
      const ratio = achieved / totalDelta;
      bodyProgressPct = Math.max(0, Math.min(100, Math.round(ratio * 100)));
      summaryText =
        remainingKg <= 0.1
          ? `100 % de l’objectif atteint (${currentWeightKg} kg)`
          : `${bodyProgressPct} % de l’objectif atteint — encore ${remainingKg} kg de marge`;
    }
  }

  // 4. Indice de Régularité
  const completedCount = workouts.length + cardioSessions.length;
  const plannedCount = plannedSessions.filter(
    (s) => s.status !== 'repos'
  ).length;
  const regularityPct =
    plannedCount > 0
      ? Math.min(100, Math.round((completedCount / plannedCount) * 100))
      : completedCount > 0
        ? 100
        : 0;

  const hasActivity = completedCount > 0;

  // Score global de marge de progression
  let overallProgressPct = 0;
  if (hasActivity || (isConfigured && bodyProgressPct > 0)) {
    const components: number[] = [];
    if (isConfigured) components.push(bodyProgressPct);
    if (plannedCount > 0 || hasActivity) components.push(regularityPct);
    if (components.length > 0) {
      overallProgressPct = Math.round(
        components.reduce((s, v) => s + v, 0) / components.length
      );
    }
  }

  const statusLabel = !hasActivity
    ? '0 % — Prêt pour ta séance n°1'
    : overallProgressPct >= 75
      ? `${overallProgressPct} % — Dynamique excellente`
      : overallProgressPct >= 35
        ? `${overallProgressPct} % — Progression régulière`
        : `${overallProgressPct} % — En phase de lancement`;

  return {
    hasActivity,
    overallProgressPct,
    statusLabel,
    strength: {
      sessionsCount: sortedWorkouts.length,
      firstAvg1RM,
      latestAvg1RM,
      delta1RMKg,
      delta1RMPct,
      firstVolumeKg,
      latestVolumeKg,
      deltaVolumeKg,
      totalVolumeKg,
    },
    endurance: {
      sessionsCount: sortedCardio.length,
      totalKm,
      firstPaceSecPerKm,
      latestPaceSecPerKm,
      paceGainSecPerKm,
      paceGainFormatted,
    },
    bodyGoal: {
      isConfigured,
      startWeightKg,
      currentWeightKg,
      targetWeightKg,
      progressPct: bodyProgressPct,
      remainingKg,
      summaryText,
    },
    regularity: {
      completedCount,
      plannedCount,
      regularityPct,
    },
  };
}

