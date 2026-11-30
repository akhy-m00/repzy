/**
 * REPZY — Moteur de Séries de Régularité (Streaks) & Badges de Discipline
 * -----------------------------------------------------------------------
 * Calcule automatiquement :
 *  - Le streak de régularité : nombre de semaines consécutives où >= 80 %
 *    des séances prévues ont été réalisées.
 *  - 6 badges déblocables :
 *    1. Premier Pas (1ère séance terminée)
 *    2. Parole Tenue (100 % des reps annoncées validées sur une séance complète)
 *    3. Régularité d'Acier (3 semaines consécutives >= 80 %)
 *    4. Surcharge Validée (au moins 3 records personnels 1RM battus)
 *    5. Discipline Morpho (4 semaines alignées avec l'objectif poids/morpho)
 *    6. Machine de Salle (20 séances complétées)
 */

import {
  addDaysISO,
  calculateNutritionPlan,
  type EntreePesee,
  type ProfilUtilisateur,
} from './fitnessEngine';
import {
  calculatePlannedVsCompleted,
  getMondayISO,
} from './weeklyReportEngine';
import type {
  SeanceEnregistree,
  SeancePlanifiee,
} from '../services/storageService';

export type BadgeId =
  | 'premier_pas'
  | 'parole_tenue'
  | 'regularite_acier'
  | 'surcharge_validee'
  | 'discipline_morpho'
  | 'machine_salle';

export interface BadgeDiscipline {
  id: BadgeId;
  titre: string;
  description: string;
  debloque: boolean;
  progressionLabel: string;
}

export interface StreaksAndBadgesSummary {
  currentStreakWeeks: number;
  bestStreakWeeks: number;
  totalCompletedWorkouts: number;
  totalPRCount: number;
  alignedMorphoWeeks: number;
  badges: BadgeDiscipline[];
  unlockedCount: number;
}

export interface ComputeBadgesInput {
  profile: ProfilUtilisateur;
  workouts: SeanceEnregistree[];
  plannedSessions: SeancePlanifiee[];
  weighIns: EntreePesee[];
  referenceDateISO?: string;
}

/**
 * Compte le nombre de fois où un exercice a établi un nouveau record personnel 1RM
 * (au-delà de la 1ère séance de référence pour cet exercice, ou dès le premier 1RM > 0
 * si au moins 2 séances existent — compte chaque amélioration stricte du 1RM historique).
 */
function countPersonalRecordBreakthroughs(workouts: SeanceEnregistree[]): number {
  const chronological = [...workouts].sort((a, b) =>
    a.dateISO.localeCompare(b.dateISO)
  );
  const bestByExercise: Record<string, number> = {};
  let prCount = 0;

  for (const w of chronological) {
    for (const ex of w.exercices) {
      if (ex.meilleur1RM <= 0) continue;
      const key = ex.nom.trim().toLowerCase();
      const prev = bestByExercise[key];
      if (prev !== undefined && ex.meilleur1RM > prev) {
        prCount += 1;
      }
      if (prev === undefined || ex.meilleur1RM > prev) {
        bestByExercise[key] = ex.meilleur1RM;
      }
    }
  }
  return prCount;
}

/**
 * Vérifie si au moins une séance complète a validé 100 % des répétitions annoncées.
 */
function hasPerfectPlannedVsCompletedSession(
  workouts: SeanceEnregistree[]
): boolean {
  for (const w of workouts) {
    const allSeries = w.exercices.flatMap((ex) => ex.series);
    if (allSeries.length === 0) continue;
    const allValidated = allSeries.every((s) => s.validee);
    if (!allValidated) continue;
    const disc = calculatePlannedVsCompleted(allSeries);
    if (
      disc.plannedRepsTotal > 0 &&
      disc.completedRepsTotal >= disc.plannedRepsTotal
    ) {
      return true;
    }
  }
  return false;
}

/**
 * Calcule la série (streak) actuelle et maximale de semaines consécutives
 * avec >= 80 % des séances planifiées réalisées (ou >= 2 séances libres si rien n'était planifié).
 */
function computeWeeklyStreaks(
  workouts: SeanceEnregistree[],
  plannedSessions: SeancePlanifiee[],
  referenceDateISO: string
): { currentStreakWeeks: number; bestStreakWeeks: number } {
  if (workouts.length === 0) {
    return { currentStreakWeeks: 0, bestStreakWeeks: 0 };
  }

  const allDates = [
    ...workouts.map((w) => w.dateISO),
    ...plannedSessions.map((p) => p.dateISO),
  ].sort();

  const firstMonday = getMondayISO(allDates[0]);
  const currentMonday = getMondayISO(referenceDateISO);

  const weekStatuses: boolean[] = [];
  let cursor = firstMonday;
  let guard = 0;

  while (cursor <= currentMonday && guard < 260) {
    const weekEnd = addDaysISO(cursor, 6);
    const weekWorkouts = workouts.filter(
      (w) => w.dateISO >= cursor && w.dateISO <= weekEnd
    );
    const weekPlanned = plannedSessions.filter(
      (p) =>
        p.dateISO >= cursor &&
        p.dateISO <= weekEnd &&
        (p.status === 'planifiee' || p.status === 'terminee')
    );

    const passed =
      weekPlanned.length > 0
        ? weekWorkouts.length / weekPlanned.length >= 0.8
        : weekWorkouts.length >= 2;

    weekStatuses.push(passed);
    cursor = addDaysISO(cursor, 7);
    guard += 1;
  }

  let bestStreak = 0;
  let running = 0;
  for (const ok of weekStatuses) {
    if (ok) {
      running += 1;
      if (running > bestStreak) bestStreak = running;
    } else {
      running = 0;
    }
  }

  // Pour le streak actuel : si la semaine en cours n'est pas encore terminée (false)
  // mais la précédente était validée, on compte depuis la dernière semaine validée.
  let currentStreak = 0;
  let idx = weekStatuses.length - 1;
  if (idx >= 0 && !weekStatuses[idx]) {
    idx -= 1;
  }
  while (idx >= 0 && weekStatuses[idx]) {
    currentStreak += 1;
    idx -= 1;
  }

  return {
    currentStreakWeeks: currentStreak,
    bestStreakWeeks: bestStreak,
  };
}

/**
 * Compte le nombre de semaines où la variation de poids est alignée avec l'objectif morphologique.
 */
function countAlignedMorphoWeeks(
  profile: ProfilUtilisateur,
  weighIns: EntreePesee[]
): number {
  if (weighIns.length < 2) return 0;
  const plan = calculateNutritionPlan(profile);
  const targetRate = plan.rythmeHebdoEffectifKg;

  const sorted = [...weighIns].sort((a, b) => a.dateISO.localeCompare(b.dateISO));
  const byWeek = new Map<string, EntreePesee[]>();
  for (const w of sorted) {
    const monday = getMondayISO(w.dateISO);
    const arr = byWeek.get(monday) ?? [];
    arr.push(w);
    byWeek.set(monday, arr);
  }

  const weeks = Array.from(byWeek.keys()).sort();
  let aligned = 0;
  let prevWeight: number | null = null;

  for (const weekKey of weeks) {
    const entries = byWeek.get(weekKey)!;
    const avg =
      entries.reduce((sum, e) => sum + e.poidsKg, 0) / entries.length;

    if (prevWeight !== null) {
      const delta = avg - prevWeight;
      if (targetRate > 0 && delta >= 0.05) aligned += 1;
      else if (targetRate < 0 && delta <= -0.05) aligned += 1;
      else if (targetRate === 0 && Math.abs(delta) <= 0.35) aligned += 1;
    }
    prevWeight = avg;
  }

  return aligned;
}

export function computeStreaksAndBadges(
  input: ComputeBadgesInput
): StreaksAndBadgesSummary {
  const refDate =
    input.referenceDateISO ?? new Date().toISOString().slice(0, 10);

  const totalCompletedWorkouts = input.workouts.length;
  const totalPRCount = countPersonalRecordBreakthroughs(input.workouts);
  const paroleTenue = hasPerfectPlannedVsCompletedSession(input.workouts);
  const { currentStreakWeeks, bestStreakWeeks } = computeWeeklyStreaks(
    input.workouts,
    input.plannedSessions,
    refDate
  );
  const alignedMorphoWeeks = countAlignedMorphoWeeks(
    input.profile,
    input.weighIns
  );

  const badges: BadgeDiscipline[] = [
    {
      id: 'premier_pas',
      titre: 'Premier Pas',
      description: '1ère séance terminée et enregistrée.',
      debloque: totalCompletedWorkouts >= 1,
      progressionLabel: `${Math.min(1, totalCompletedWorkouts)}/1 séance`,
    },
    {
      id: 'parole_tenue',
      titre: 'Parole Tenue',
      description: '100 % des répétitions annoncées validées sur une séance complète.',
      debloque: paroleTenue,
      progressionLabel: paroleTenue ? '100 % validé' : 'En attente',
    },
    {
      id: 'regularite_acier',
      titre: 'Régularité d’Acier',
      description: '3 semaines consécutives à ≥ 80 % d’assiduité.',
      debloque: bestStreakWeeks >= 3,
      progressionLabel: `${Math.min(3, bestStreakWeeks)}/3 sem.`,
    },
    {
      id: 'surcharge_validee',
      titre: 'Surcharge Validée',
      description: 'Au moins 3 records personnels 1RM battus.',
      debloque: totalPRCount >= 3,
      progressionLabel: `${Math.min(3, totalPRCount)}/3 PR`,
    },
    {
      id: 'discipline_morpho',
      titre: 'Discipline Morpho',
      description: '4 semaines alignées avec ton objectif poids/morphologie.',
      debloque: alignedMorphoWeeks >= 4,
      progressionLabel: `${Math.min(4, alignedMorphoWeeks)}/4 sem.`,
    },
    {
      id: 'machine_salle',
      titre: 'Machine de Salle',
      description: '20 séances complétées au total.',
      debloque: totalCompletedWorkouts >= 20,
      progressionLabel: `${Math.min(20, totalCompletedWorkouts)}/20 séances`,
    },
  ];

  const unlockedCount = badges.filter((b) => b.debloque).length;

  return {
    currentStreakWeeks,
    bestStreakWeeks,
    totalCompletedWorkouts,
    totalPRCount,
    alignedMorphoWeeks,
    badges,
    unlockedCount,
  };
}

