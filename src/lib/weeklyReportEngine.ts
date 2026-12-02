/**
 * REPZY — Moteur d'Analyse Hebdomadaire & Diagnostic Honnête
 * ----------------------------------------------------------
 * Module TypeScript pur, strictement typé et sans dépendance externe.
 * Évalue objectivement la semaine écoulée (Lundi -> Dimanche) sur 4 axes :
 *  1. Assiduité (séances réalisées vs planifiées, reports)
 *  2. Discipline d'exécution (ratio Annoncé vs Réalisé en reps et charges)
 *  3. Progression de performance (volume & 1RM vs semaine précédente)
 *  4. Trajectoire corporelle (variation de poids vs rythme morphologique cible)
 */

import {
  addDaysISO,
  calculateNutritionPlan,
  type EntreePesee,
  type ProfilUtilisateur,
} from './fitnessEngine';
import type {
  CardioSessionRecord,
  SeanceEnregistree,
  SeancePlanifiee,
  SerieDeclaree,
} from '../services/storageService';
import { CARDIO_ACTIVITIES } from './cardioEngine';

export type VerdictHebdomadaire =
  | 'sur_la_bonne_voie'
  | 'progression_irreguliere'
  | 'stagnation'
  | 'regression';

export interface DisciplineResult {
  plannedRepsTotal: number;
  completedRepsTotal: number;
  plannedVolumeKg: number;
  completedVolumeKg: number;
  disciplineRatePct: number; // 0..100+ (arrondi à l'entier)
  seriesCount: number;
}

export interface JourSemaineResume {
  dateISO: string;
  jourLabel: string; // Lundi..Dimanche
  statut: 'terminee' | 'planifiee' | 'reportee' | 'repos';
  horaireLabel: string; // ex. "18:30 - 19:22" ou "Prévue 18:30" ou "—"
  dureeMinutes: number;
  programmeNom: string;
  exercicesResume: string;
  exercicesLignes: string[];
  annonceVsRealiseLabel: string;
  disciplineRatePct: number | null;
  volumeKg: number;
  bodyweightReps: number;
}

export interface RapportHebdomadaire {
  weekStartISO: string; // Lundi
  weekEndISO: string; // Dimanche
  seancesPlanifiees: number;
  seancesRealisees: number;
  seancesReportees: number;
  assiduitePct: number;
  tempsTotalSalleMinutes: number;
  volumeTotalKg: number;
  volumeSemainePrecedenteKg: number;
  evolutionVolumePct: number | null;
  totalBodyweightReps: number;
  meilleur1RMSemaine: number;
  meilleur1RMSemainePrecedente: number;
  disciplineRatePct: number;
  plannedRepsTotal: number;
  completedRepsTotal: number;
  poidsDebutSemaineKg: number | null;
  poidsFinSemaineKg: number | null;
  variationPoidsKg: number | null;
  rythmeCibleKg: number;
  verdict: VerdictHebdomadaire;
  verdictTitre: string;
  verdictResume: string;
  pointsForts: string[];
  pointsACorriger: string[];
  jours: JourSemaineResume[];
  cardioSessionsCount: number;
  cardioTotalKm: number;
  cardioDurationMinutes: number;
  cardioCaloriesKcal: number;
}

export const JOURS_SEMAINE_FR = [
  'Lundi',
  'Mardi',
  'Mercredi',
  'Jeudi',
  'Vendredi',
  'Samedi',
  'Dimanche',
] as const;

/**
 * Retourne le lundi (YYYY-MM-DD) de la semaine contenant `dateISO`.
 */
export function getMondayISO(dateISO: string): string {
  const [y, m, d] = dateISO.split('-').map(Number);
  const dt = new Date(Date.UTC(y, (m || 1) - 1, d || 1));
  const dayOfWeek = dt.getUTCDay(); // 0 = Dimanche, 1 = Lundi, ..., 6 = Samedi
  const diffToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
  dt.setUTCDate(dt.getUTCDate() + diffToMonday);
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

export function getWeekDatesISO(weekStartISO: string): string[] {
  return Array.from({ length: 7 }, (_, i) => addDaysISO(weekStartISO, i));
}

function formatHourFromISO(iso?: string): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleTimeString('fr-FR', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

function roundToOneDecimal(v: number): number {
  return Math.round(v * 10) / 10;
}

/**
 * Calcule le ratio de discipline "Annoncé vs Réalisé" sur une liste de séries.
 * Gère aussi bien les exercices lestés (> 0 kg) que le poids du corps (0 kg).
 */
export function calculatePlannedVsCompleted(
  series: Array<
    Pick<
      SerieDeclaree,
      | 'plannedReps'
      | 'plannedWeight'
      | 'completedReps'
      | 'completedWeight'
      | 'repsPrevues'
      | 'repsRealisees'
      | 'chargeKg'
      | 'validee'
    >
  >
): DisciplineResult {
  if (series.length === 0) {
    return {
      plannedRepsTotal: 0,
      completedRepsTotal: 0,
      plannedVolumeKg: 0,
      completedVolumeKg: 0,
      disciplineRatePct: 0,
      seriesCount: 0,
    };
  }

  let plannedRepsTotal = 0;
  let completedRepsTotal = 0;
  let plannedVolumeKg = 0;
  let completedVolumeKg = 0;
  let scoreSum = 0;

  for (const s of series) {
    const pReps = s.plannedReps ?? s.repsPrevues ?? 0;
    const pWeight = s.plannedWeight ?? s.chargeKg ?? 0;
    const cReps = s.validee ? (s.completedReps ?? s.repsRealisees ?? 0) : 0;
    const cWeight = s.validee ? (s.completedWeight ?? s.chargeKg ?? 0) : 0;

    plannedRepsTotal += pReps;
    completedRepsTotal += cReps;
    plannedVolumeKg += pReps * pWeight;
    completedVolumeKg += cReps * cWeight;

    // Score par série : combine respect des reps (et de la charge si exercice lesté)
    const repsRatio = pReps > 0 ? Math.min(1.15, cReps / pReps) : 1;
    const weightRatio =
      pWeight > 0 ? Math.min(1.15, cWeight / pWeight) : 1;
    scoreSum += pWeight > 0 ? repsRatio * 0.65 + weightRatio * 0.35 : repsRatio;
  }

  const disciplineRatePct = Math.round((scoreSum / series.length) * 100);

  return {
    plannedRepsTotal,
    completedRepsTotal,
    plannedVolumeKg: Math.round(plannedVolumeKg),
    completedVolumeKg: Math.round(completedVolumeKg),
    disciplineRatePct,
    seriesCount: series.length,
  };
}

export interface AnalyzeWeeklyReportInput {
  weekStartISO: string; // Lundi YYYY-MM-DD
  profile: ProfilUtilisateur;
  plannedSessions: SeancePlanifiee[];
  workouts: SeanceEnregistree[];
  weighIns: EntreePesee[];
  cardioSessions?: CardioSessionRecord[];
}

/**
 * Génère le rapport hebdomadaire complet + diagnostic honnête sans langue de bois.
 */
export function analyzeWeeklyReport(
  input: AnalyzeWeeklyReportInput
): RapportHebdomadaire {
  const weekStartISO = getMondayISO(input.weekStartISO);
  const weekEndISO = addDaysISO(weekStartISO, 6);
  const prevWeekStartISO = addDaysISO(weekStartISO, -7);
  const prevWeekEndISO = addDaysISO(weekStartISO, -1);

  const plan = calculateNutritionPlan(input.profile);
  const rythmeCibleKg = plan.rythmeHebdoEffectifKg;

  // Filtrage semaine courante et précédente
  const weekPlanned = input.plannedSessions.filter(
    (s) => s.dateISO >= weekStartISO && s.dateISO <= weekEndISO
  );
  const weekWorkouts = input.workouts.filter(
    (w) => w.dateISO >= weekStartISO && w.dateISO <= weekEndISO
  );
  const prevWorkouts = input.workouts.filter(
    (w) => w.dateISO >= prevWeekStartISO && w.dateISO <= prevWeekEndISO
  );
  const weekCardio = (input.cardioSessions ?? []).filter(
    (c) => c.dateISO >= weekStartISO && c.dateISO <= weekEndISO
  );
  const cardioSessionsCount = weekCardio.length;
  const cardioTotalKm =
    Math.round(weekCardio.reduce((sum, c) => sum + c.distanceKm, 0) * 100) /
    100;
  const cardioDurationMinutes = Math.round(
    weekCardio.reduce((sum, c) => sum + c.durationSeconds, 0) / 60
  );
  const cardioCaloriesKcal = Math.round(
    weekCardio.reduce((sum, c) => sum + c.caloriesKcal, 0)
  );

  // 1. Assiduité (hors séances purement marquées repos)
  const activePlanned = weekPlanned.filter(
    (s) => s.status === 'planifiee' || s.status === 'terminee'
  );
  const seancesReportees = weekPlanned.filter(
    (s) => s.status === 'reportee'
  ).length;
  const seancesPlanifiees = activePlanned.length;
  const seancesRealisees = weekWorkouts.length;
  const assiduitePct =
    seancesPlanifiees > 0
      ? Math.min(100, Math.round((seancesRealisees / seancesPlanifiees) * 100))
      : seancesRealisees > 0
        ? 100
        : 0;

  // 2. Discipline Annoncé vs Réalisé
  const allWeekSeries = weekWorkouts.flatMap((w) =>
    w.exercices.flatMap((ex) => ex.series)
  );
  const discipline = calculatePlannedVsCompleted(allWeekSeries);

  // 3. Volume, durée & 1RM vs semaine précédente
  const tempsTotalSalleMinutes = weekWorkouts.reduce(
    (sum, w) => sum + w.dureeMinutes,
    0
  );
  const volumeTotalKg = Math.round(
    weekWorkouts.reduce((sum, w) => sum + w.volumeTotalKg, 0)
  );
  const totalBodyweightReps = weekWorkouts.reduce(
    (sum, w) => sum + (w.totalBodyweightReps ?? 0),
    0
  );
  const volumeSemainePrecedenteKg = Math.round(
    prevWorkouts.reduce((sum, w) => sum + w.volumeTotalKg, 0)
  );

  const evolutionVolumePct =
    volumeSemainePrecedenteKg > 0
      ? Math.round(
          ((volumeTotalKg - volumeSemainePrecedenteKg) /
            volumeSemainePrecedenteKg) *
            100
        )
      : null;

  const getMax1RM = (list: SeanceEnregistree[]) =>
    list.reduce(
      (max, w) =>
        Math.max(
          max,
          ...w.exercices.map((ex) => ex.meilleur1RM),
          0
        ),
      0
    );

  const meilleur1RMSemaine = getMax1RM(weekWorkouts);
  const meilleur1RMSemainePrecedente = getMax1RM(prevWorkouts);

  // 4. Trajectoire corporelle (pesées de la semaine ou dernière pesée avant la semaine -> dernière de la semaine)
  const sortedWeighIns = [...input.weighIns].sort((a, b) =>
    a.dateISO.localeCompare(b.dateISO)
  );
  const weekWeighIns = sortedWeighIns.filter(
    (p) => p.dateISO >= weekStartISO && p.dateISO <= weekEndISO
  );
  const beforeWeekWeighIns = sortedWeighIns.filter(
    (p) => p.dateISO < weekStartISO
  );

  let poidsDebutSemaineKg: number | null = null;
  let poidsFinSemaineKg: number | null = null;
  let variationPoidsKg: number | null = null;

  if (weekWeighIns.length >= 2) {
    poidsDebutSemaineKg = weekWeighIns[0].poidsKg;
    poidsFinSemaineKg = weekWeighIns[weekWeighIns.length - 1].poidsKg;
    variationPoidsKg = roundToOneDecimal(poidsFinSemaineKg - poidsDebutSemaineKg);
  } else if (weekWeighIns.length === 1 && beforeWeekWeighIns.length >= 1) {
    poidsDebutSemaineKg = beforeWeekWeighIns[beforeWeekWeighIns.length - 1].poidsKg;
    poidsFinSemaineKg = weekWeighIns[0].poidsKg;
    variationPoidsKg = roundToOneDecimal(poidsFinSemaineKg - poidsDebutSemaineKg);
  } else if (weekWeighIns.length === 1) {
    poidsDebutSemaineKg = weekWeighIns[0].poidsKg;
    poidsFinSemaineKg = weekWeighIns[0].poidsKg;
  }

  // Construction du détail jour par jour (Lundi -> Dimanche)
  const weekDates = getWeekDatesISO(weekStartISO);
  const jours: JourSemaineResume[] = weekDates.map((dateISO, idx) => {
    const dayWorkouts = weekWorkouts.filter((w) => w.dateISO === dateISO);
    const dayCardio = weekCardio.filter((c) => c.dateISO === dateISO);
    const dayPlanned = weekPlanned.filter((s) => s.dateISO === dateISO);

    const cardioLines = dayCardio.map((c) => {
      const lbl = CARDIO_ACTIVITIES[c.activity].shortLabel;
      const metric =
        c.activity === 'velo_exterieur'
          ? `${c.avgSpeedKmh} km/h`
          : c.avgPaceFormatted;
      return `${lbl} ${c.distanceKm.toFixed(2)} km (${metric}, ${c.caloriesKcal} kcal)`;
    });

    if (dayWorkouts.length > 0 || dayCardio.length > 0) {
      if (dayWorkouts.length === 0 && dayCardio.length > 0) {
        const c = dayCardio[0];
        const startH = formatHourFromISO(c.startedAt);
        const endH = formatHourFromISO(c.endedAt);
        const horaireLabel =
          startH && endH ? `${startH} – ${endH}` : 'Sortie cardio';
        const totalMin = Math.max(
          1,
          Math.round(
            dayCardio.reduce((sum, item) => sum + item.durationSeconds, 0) / 60
          )
        );
        const totalKm =
          Math.round(
            dayCardio.reduce((sum, item) => sum + item.distanceKm, 0) * 100
          ) / 100;
        const totalKcal = dayCardio.reduce(
          (sum, item) => sum + item.caloriesKcal,
          0
        );
        return {
          dateISO,
          jourLabel: JOURS_SEMAINE_FR[idx],
          statut: 'terminee',
          horaireLabel,
          dureeMinutes: totalMin,
          programmeNom: CARDIO_ACTIVITIES[c.activity].label,
          exercicesResume: cardioLines.join(', '),
          exercicesLignes: cardioLines,
          annonceVsRealiseLabel: `${totalKm.toFixed(2)} km · ${totalKcal} kcal`,
          disciplineRatePct: 100,
          volumeKg: 0,
          bodyweightReps: 0,
        };
      }

      const w = dayWorkouts[0];
      const startH = formatHourFromISO(w.startedAt);
      const endH = formatHourFromISO(w.endedAt ?? w.horodatageISO);
      const horaireLabel =
        startH && endH ? `${startH} – ${endH}` : endH ? `Fin ${endH}` : 'Réalisée';
      const daySeries = dayWorkouts.flatMap((dw) =>
        dw.exercices.flatMap((ex) => ex.series)
      );
      const dayDisc = calculatePlannedVsCompleted(daySeries);
      const exNames = dayWorkouts
        .flatMap((dw) => dw.exercices.map((ex) => ex.nom))
        .slice(0, 3)
        .join(', ');

      const exercicesLignes = [
        ...dayWorkouts.flatMap((dw) =>
          dw.exercices.map((ex) => {
            const validCount = ex.series.filter((s) => s.validee).length;
            const maxWeight = ex.series.reduce(
              (m, s) => Math.max(m, s.completedWeight ?? s.chargeKg ?? 0),
              0
            );
            const detail =
              maxWeight > 0
                ? `${validCount}/${ex.series.length} ser. @ ${maxWeight} kg`
                : `${validCount}/${ex.series.length} ser. (PDC)`;
            return `${ex.nom} (${detail})`;
          })
        ),
        ...cardioLines,
      ];

      return {
        dateISO,
        jourLabel: JOURS_SEMAINE_FR[idx],
        statut: 'terminee',
        horaireLabel,
        dureeMinutes:
          dayWorkouts.reduce((acc, dw) => acc + dw.dureeMinutes, 0) +
          Math.round(
            dayCardio.reduce((acc, dc) => acc + dc.durationSeconds, 0) / 60
          ),
        programmeNom: w.programmeNom,
        exercicesResume: exNames || w.programmeNom,
        exercicesLignes:
          exercicesLignes.length > 0 ? exercicesLignes : [w.programmeNom],
        annonceVsRealiseLabel: `${dayDisc.completedRepsTotal}/${dayDisc.plannedRepsTotal} reps (${dayDisc.disciplineRatePct}%)`,
        disciplineRatePct: dayDisc.disciplineRatePct,
        volumeKg: Math.round(
          dayWorkouts.reduce((acc, dw) => acc + dw.volumeTotalKg, 0)
        ),
        bodyweightReps: dayWorkouts.reduce(
          (acc, dw) => acc + (dw.totalBodyweightReps ?? 0),
          0
        ),
      };
    }

    const planned = dayPlanned.find((s) => s.status === 'planifiee');
    if (planned) {
      const noteLine = planned.rescheduledFromISO
        ? `Reportée du ${planned.rescheduledFromISO}`
        : 'En attente d’exécution';
      return {
        dateISO,
        jourLabel: JOURS_SEMAINE_FR[idx],
        statut: 'planifiee',
        horaireLabel: `Prévue ${planned.plannedTime}`,
        dureeMinutes: 0,
        programmeNom: planned.programmeNom,
        exercicesResume: noteLine,
        exercicesLignes: [planned.programmeNom, noteLine],
        annonceVsRealiseLabel: 'Non réalisée',
        disciplineRatePct: null,
        volumeKg: 0,
        bodyweightReps: 0,
      };
    }

    const postponed = dayPlanned.find((s) => s.status === 'reportee');
    if (postponed) {
      return {
        dateISO,
        jourLabel: JOURS_SEMAINE_FR[idx],
        statut: 'reportee',
        horaireLabel: `Reportée${postponed.rescheduledToISO ? ` (${postponed.rescheduledToISO.slice(5)})` : ''}`,
        dureeMinutes: 0,
        programmeNom: postponed.programmeNom,
        exercicesResume: 'Séance décalée',
        exercicesLignes: [postponed.programmeNom, 'Séance décalée'],
        annonceVsRealiseLabel: 'Reportée',
        disciplineRatePct: null,
        volumeKg: 0,
        bodyweightReps: 0,
      };
    }

    return {
      dateISO,
      jourLabel: JOURS_SEMAINE_FR[idx],
      statut: 'repos',
      horaireLabel: '—',
      dureeMinutes: 0,
      programmeNom: 'Repos',
      exercicesResume: 'Récupération',
      exercicesLignes: ['Récupération active / Repos'],
      annonceVsRealiseLabel: '—',
      disciplineRatePct: null,
      volumeKg: 0,
      bodyweightReps: 0,
    };
  });

  // ==========================================================================
  // VERDICT HONNÊTE & DIRECT (4 NIVEAUX)
  // ==========================================================================
  const pointsForts: string[] = [];
  const pointsACorriger: string[] = [];

  // Évaluation poids vs objectif
  let poidsEnRegression = false;
  let poidsEnStagnation = false;
  let poidsEnBonneVoie = false;

  if (variationPoidsKg !== null && Math.abs(rythmeCibleKg) >= 0.1) {
    const memeDirection =
      (rythmeCibleKg > 0 && variationPoidsKg > 0.05) ||
      (rythmeCibleKg < 0 && variationPoidsKg < -0.05);
    const directionOpposee =
      (rythmeCibleKg > 0 && variationPoidsKg <= -0.2) ||
      (rythmeCibleKg < 0 && variationPoidsKg >= 0.2);

    if (directionOpposee) {
      poidsEnRegression = true;
      pointsACorriger.push(
        `Éloignement de l’objectif poids : ${variationPoidsKg > 0 ? '+' : ''}${variationPoidsKg} kg cette semaine alors que ton profil ${input.profile.morphologie} vise ${rythmeCibleKg > 0 ? '+' : ''}${rythmeCibleKg} kg/sem.`
      );
    } else if (memeDirection) {
      poidsEnBonneVoie = true;
      pointsForts.push(
        `Trajectoire poids cohérente (${variationPoidsKg > 0 ? '+' : ''}${variationPoidsKg} kg vs ${rythmeCibleKg > 0 ? '+' : ''}${rythmeCibleKg} kg/sem visés).`
      );
    } else {
      poidsEnStagnation = true;
      pointsACorriger.push(
        `Stagnation pondérale (${variationPoidsKg > 0 ? '+' : ''}${variationPoidsKg} kg) : ton apport calorique actuel ne crée pas encore le levier attendu.`
      );
    }
  }

  // Évaluation assiduité
  if (seancesRealisees === 0) {
    pointsACorriger.push(
      seancesPlanifiees > 0
        ? `0 séance réalisée sur ${seancesPlanifiees} planifiée(s). Planifie un créneau non négociable dès lundi.`
        : 'Aucune séance enregistrée cette semaine. Programme au moins 2 à 3 créneaux fixes dès lundi.'
    );
  } else if (assiduitePct >= 85) {
    pointsForts.push(
      `Excellente assiduité : ${seancesRealisees} séance(s) bouclée(s) (${tempsTotalSalleMinutes} min cumulées à la salle).`
    );
  } else {
    pointsACorriger.push(
      `Assiduité insuffisante : seulement ${seancesRealisees}/${seancesPlanifiees} séances tenues (${assiduitePct}%).`
    );
  }

  if (seancesReportees >= 2) {
    pointsACorriger.push(
      `${seancesReportees} séances reportées cette semaine : revois tes créneaux horaires pour qu’ils collent à ton vrai emploi du temps.`
    );
  }

  // Évaluation discipline Annoncé vs Réalisé
  if (discipline.seriesCount > 0) {
    if (discipline.disciplineRatePct >= 90) {
      pointsForts.push(
        `Discipline solide : ${discipline.disciplineRatePct}% des répétitions et charges annoncées ont été tenues (${discipline.completedRepsTotal}/${discipline.plannedRepsTotal} reps).`
      );
    } else if (discipline.disciplineRatePct >= 75) {
      pointsACorriger.push(
        `Engagement partiellement tenu (${discipline.disciplineRatePct}%) : ajuste légèrement tes annonces ou sécurise tes temps de repos.`
      );
    } else {
      pointsACorriger.push(
        `Écart important entre l’annoncé et le réalisé (${discipline.disciplineRatePct}%, ${discipline.completedRepsTotal}/${discipline.plannedRepsTotal} reps) : tu surestimes tes charges ou lâches trop tôt sous fatigue.`
      );
    }
  }

  // Évaluation progression volume & 1RM
  const volumeEnBaisse = evolutionVolumePct !== null && evolutionVolumePct <= -15;
  const volumeEnStagnation =
    evolutionVolumePct !== null &&
    evolutionVolumePct > -5 &&
    evolutionVolumePct <= 2 &&
    meilleur1RMSemaine <= meilleur1RMSemainePrecedente;
  const volumeEnHausse =
    (evolutionVolumePct !== null && evolutionVolumePct > 2) ||
    (meilleur1RMSemainePrecedente > 0 &&
      meilleur1RMSemaine > meilleur1RMSemainePrecedente);

  if (volumeEnHausse) {
    pointsForts.push(
      evolutionVolumePct !== null && evolutionVolumePct > 0
        ? `Progression chiffrée du volume (+${evolutionVolumePct}% vs semaine précédente, ${volumeTotalKg} kg soulevés).`
        : `Progression sur ton meilleur 1RM estimé (${meilleur1RMSemaine} kg vs ${meilleur1RMSemainePrecedente} kg).`
    );
  } else if (volumeEnBaisse) {
    pointsACorriger.push(
      `Chute nette du volume d’entraînement (${evolutionVolumePct}% vs la semaine précédente : ${volumeTotalKg} kg contre ${volumeSemainePrecedenteKg} kg).`
    );
  } else if (volumeEnStagnation && seancesRealisees > 0) {
    pointsACorriger.push(
      `Aucune progression de charge ni de 1RM par rapport à la semaine dernière (${volumeTotalKg} kg, 1RM max ${meilleur1RMSemaine} kg).`
    );
  }

  // Analyse Cardio & Morphologie (avertissement honnête Ectomorphe prise de masse)
  if (cardioSessionsCount > 0) {
    if (
      input.profile.morphologie === 'ectomorphe' &&
      input.profile.objectif === 'prise_de_masse' &&
      (cardioTotalKm >= 10 || cardioCaloriesKcal >= 700)
    ) {
      pointsACorriger.push(
        `Attention profil Ectomorphe : ${cardioTotalKm.toFixed(1)} km de cardio (${cardioCaloriesKcal} kcal brûlées) cette semaine. Compense impérativement ces calories en glucides pour ne pas freiner ta prise de masse.`
      );
    } else {
      pointsForts.push(
        `Cardio actif : ${cardioTotalKm.toFixed(1)} km parcourus en ${cardioDurationMinutes} min (${cardioCaloriesKcal} kcal dépensées).`
      );
    }
  }

  // Classification stricte en 4 niveaux
  let verdict: VerdictHebdomadaire;
  let verdictTitre: string;
  let verdictResume: string;

  const isRegression =
    seancesRealisees === 0 ||
    (seancesPlanifiees > 0 && assiduitePct < 50) ||
    volumeEnBaisse ||
    (poidsEnRegression && discipline.disciplineRatePct < 80);

  const isStagnation =
    !isRegression &&
    ((volumeEnStagnation && !poidsEnBonneVoie) ||
      (poidsEnStagnation && !volumeEnHausse && seancesRealisees > 0));

  const isIrregular =
    !isRegression &&
    !isStagnation &&
    (discipline.disciplineRatePct < 85 ||
      seancesReportees >= 2 ||
      (seancesPlanifiees > 0 && assiduitePct < 85) ||
      poidsEnRegression);

  const prenom =
    input.profile.nom?.trim() && input.profile.nom.trim() !== 'Athlète REPZY'
      ? input.profile.nom.trim()
      : null;
  const appel = prenom ? `, ${prenom}` : '';

  if (isRegression) {
    verdict = 'regression';
    verdictTitre = 'Régression / Relâchement';
    verdictResume = `Soyons directs${appel} : la dynamique recule cette semaine. Sans retour immédiat à la régularité dès lundi, tu perds le bénéfice des semaines précédentes.`;
  } else if (isStagnation) {
    verdict = 'stagnation';
    verdictTitre = 'Stagnation';
    verdictResume = `Tu maintiens tes acquis${appel}, sans créer de nouveau stimulus. Il faut soit appliquer la surcharge progressive (+2.5 / +5 kg), soit recalibrer tes calories de ±150 kcal.`;
  } else if (isIrregular) {
    verdict = 'progression_irreguliere';
    verdictTitre = 'Progression irrégulière';
    verdictResume = `Tu avances${appel}, mais des reports ou des séries annoncées non tenues freinent tes résultats. Verrouille tes créneaux horaires et tiens tes engagements avant chaque série.`;
  } else {
    verdict = 'sur_la_bonne_voie';
    verdictTitre = 'Sur la bonne voie';
    verdictResume = `Semaine propre et disciplinée${appel} : tes séances sont tenues, tes engagements respectés et ta progression suit ta trajectoire morphologique.`;
  }

  if (pointsForts.length === 0) {
    pointsForts.push(
      'Tu prends le temps d’analyser objectivement ta semaine : c’est la première étape pour repartir proprement.'
    );
  }
  if (pointsACorriger.length === 0) {
    pointsACorriger.push(
      'Continue sur cette cadence et valide la surcharge progressive dès que toutes tes séries passent proprement.'
    );
  }

  return {
    weekStartISO,
    weekEndISO,
    seancesPlanifiees,
    seancesRealisees,
    seancesReportees,
    assiduitePct,
    tempsTotalSalleMinutes,
    volumeTotalKg,
    volumeSemainePrecedenteKg,
    evolutionVolumePct,
    totalBodyweightReps,
    meilleur1RMSemaine,
    meilleur1RMSemainePrecedente,
    disciplineRatePct: discipline.disciplineRatePct,
    plannedRepsTotal: discipline.plannedRepsTotal,
    completedRepsTotal: discipline.completedRepsTotal,
    poidsDebutSemaineKg,
    poidsFinSemaineKg,
    variationPoidsKg,
    rythmeCibleKg,
    verdict,
    verdictTitre,
    verdictResume,
    pointsForts,
    pointsACorriger,
    jours,
    cardioSessionsCount,
    cardioTotalKm,
    cardioDurationMinutes,
    cardioCaloriesKcal,
  };
}

// ============================================================================
// SCORE DE PERFORMANCE HEBDOMADAIRE (/100) & RÉPARTITION MUSCULAIRE
// ============================================================================

export interface WeeklyMuscleBadge {
  label: string;
  count: number;
  unit: 'ex.' | 'km';
}

export interface WeeklyPerformanceScore {
  score: number; // 0 à 100 (strictement 0 si aucune activité dans la semaine)
  regularityPoints: number; // /40
  volumeIntensityPoints: number; // /35
  muscleBalancePoints: number; // /25
  appreciation:
    | 'Début de semaine'
    | 'À relancer'
    | 'Solide'
    | 'Performance Élite';
  totalSessions: number;
  targetSessions: number;
  muscleBreakdown: WeeklyMuscleBadge[];
  zonesWorked: {
    upper: boolean;
    lower: boolean;
    coreOrCardio: boolean;
  };
}

function classifyMuscleZone(
  groupeMusculaire: string,
  zoneCorps?: 'haut' | 'bas'
): 'upper' | 'lower' | 'core' {
  const lower = groupeMusculaire
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
  if (
    lower.includes('abdo') ||
    lower.includes('gainage') ||
    lower.includes('core') ||
    lower.includes('oblique')
  ) {
    return 'core';
  }
  if (
    zoneCorps === 'bas' ||
    lower.includes('quad') ||
    lower.includes('ischio') ||
    lower.includes('fessier') ||
    lower.includes('mollet') ||
    lower.includes('jambe')
  ) {
    return 'lower';
  }
  return 'upper';
}

export interface WorkoutAntiCheatEvaluation {
  isRealisticDuration: boolean;
  minRealisticSeconds: number;
  status: 'verified_photo' | 'realistic_no_photo' | 'unrealistic_time';
  pointsMultiplier: 1 | 0.6 | 0;
  verified: boolean;
  reason?: string;
}

/**
 * Anti-triche Musculation (Niveau 1 + Niveau 2) :
 * - Temps minimum réaliste : >= 1,5s par répétition totale (et min. 5 min pour une séance complète >= 3 exos ou >= 80 reps)
 * - Chrono irréaliste : 0 pt au classement (séance conservée dans l'historique personnel)
 * - Chrono réaliste + Photo Finish : 100 % des points + badge « Vérifié »
 * - Chrono réaliste sans Photo Finish : 60 % des points (sans badge Vérifié)
 */
export function evaluateWorkoutAntiCheat(params: {
  durationSeconds: number;
  totalReps: number;
  exercisesCount: number;
  hasPhotoFinish?: boolean;
}): WorkoutAntiCheatEvaluation {
  const safeDuration = Math.max(0, Math.round(Number(params.durationSeconds) || 0));
  const safeReps = Math.max(0, Math.round(Number(params.totalReps) || 0));
  const safeExCount = Math.max(0, Math.round(Number(params.exercisesCount) || 0));

  const isCompleteSession = safeExCount >= 3 || safeReps >= 80;
  const repsMinSeconds = Math.ceil(safeReps * 1.5);
  const minRealisticSeconds = isCompleteSession
    ? Math.max(300, repsMinSeconds)
    : Math.max(15, repsMinSeconds);

  const isRealisticDuration = safeReps > 0 && safeDuration >= minRealisticSeconds;

  if (!isRealisticDuration) {
    const formatSecLabel = (sec: number): string => {
      if (sec >= 60) {
        const m = Math.floor(sec / 60);
        const r = sec % 60;
        return r > 0 ? `${m} min ${String(r).padStart(2, '0')} s` : `${m} min`;
      }
      return `${sec} s`;
    };
    const elapsedLabel = formatSecLabel(safeDuration);
    const minLabel = formatSecLabel(minRealisticSeconds);
    return {
      isRealisticDuration: false,
      minRealisticSeconds,
      status: 'unrealistic_time',
      pointsMultiplier: 0,
      verified: false,
      reason: `Temps écoulé (${elapsedLabel}) inférieur au minimum requis (${minLabel}) pour ${safeReps} répétition${safeReps > 1 ? 's' : ''} déclarée${safeReps > 1 ? 's' : ''}.`,
    };
  }

  if (params.hasPhotoFinish) {
    return {
      isRealisticDuration: true,
      minRealisticSeconds,
      status: 'verified_photo',
      pointsMultiplier: 1,
      verified: true,
    };
  }

  return {
    isRealisticDuration: true,
    minRealisticSeconds,
    status: 'realistic_no_photo',
    pointsMultiplier: 0.6,
    verified: false,
  };
}

/**
 * Calcule le Score Hebdomadaire objectif sur 100 points (Lundi -> Dimanche) :
 *  1. Régularité (40 pts) : séances réalisées vs objectif hebdomadaire
 *  2. Volume & Intensité (35 pts) : séries validées, discipline Annoncé/Réalisé et tonnage/km
 *  3. Équilibre Musculaire (25 pts) : diversité des groupes & zones sollicités (Haut + Bas + Abdos/Cardio)
 * Anti-triche musculation :
 *  - Max 2 séances de musculation comptabilisées par jour (anti-spam quotidien)
 *  - Pondération : 1.0 (chrono réaliste + Photo Finish), 0.6 (chrono réaliste sans photo), 0 (chrono irréaliste)
 * Retourne strictement 0 / 100 si aucune séance valide n'est enregistrée sur la semaine.
 */
export function calculateWeeklyScore(params: {
  weekStartISO: string;
  workouts: SeanceEnregistree[];
  cardioSessions: CardioSessionRecord[];
  plannedSessions?: SeancePlanifiee[];
  weeklyTargetSessions?: number;
}): WeeklyPerformanceScore {
  const weekStartISO = getMondayISO(params.weekStartISO);
  const weekEndISO = addDaysISO(weekStartISO, 6);

  const workoutsList = Array.isArray(params.workouts) ? params.workouts : [];
  const cardioList = Array.isArray(params.cardioSessions)
    ? params.cardioSessions
    : [];
  const plannedList = Array.isArray(params.plannedSessions)
    ? params.plannedSessions
    : [];

  const rawWeekWorkouts = workoutsList.filter(
    (w) =>
      typeof w?.dateISO === 'string' &&
      w.dateISO >= weekStartISO &&
      w.dateISO <= weekEndISO
  );

  // Anti-triche : exclut les séances à 0 pt (chrono irréaliste) et plafonne à 2 séances de muscu par jour
  const getWorkoutWeight = (w: SeanceEnregistree): number => {
    if (w?.antiCheatStatus === 'unrealistic_time') return 0;
    if (typeof w?.pointsMultiplier === 'number' && Number.isFinite(w.pointsMultiplier)) {
      return Math.max(0, Math.min(1, w.pointsMultiplier));
    }
    return 1; // Rétrocompatibilité des anciennes séances existantes
  };

  const workoutsByDay = new Map<string, SeanceEnregistree[]>();
  for (const w of rawWeekWorkouts) {
    if (getWorkoutWeight(w) <= 0) continue;
    const list = workoutsByDay.get(w.dateISO) ?? [];
    list.push(w);
    workoutsByDay.set(w.dateISO, list);
  }

  const weekWorkouts: SeanceEnregistree[] = [];
  for (const dayList of workoutsByDay.values()) {
    const top2 = [...dayList]
      .sort((a, b) => {
        const diffW = getWorkoutWeight(b) - getWorkoutWeight(a);
        if (diffW !== 0) return diffW;
        return (Number(b?.volumeTotalKg) || 0) - (Number(a?.volumeTotalKg) || 0);
      })
      .slice(0, 2);
    weekWorkouts.push(...top2);
  }

  const weekCardio = cardioList.filter(
    (c) =>
      typeof c?.dateISO === 'string' &&
      c.dateISO >= weekStartISO &&
      c.dateISO <= weekEndISO
  );
  const weekPlannedCount = plannedList.filter(
    (s) =>
      typeof s?.dateISO === 'string' &&
      s.dateISO >= weekStartISO &&
      s.dateISO <= weekEndISO &&
      s.status !== 'repos' &&
      s.status !== 'reportee'
  ).length;

  const targetSessions = Math.max(
    1,
    params.weeklyTargetSessions ?? Math.max(3, weekPlannedCount)
  );
  const weightedWorkoutSessions = weekWorkouts.reduce(
    (sum, w) => sum + getWorkoutWeight(w),
    0
  );
  const totalSessions = weekWorkouts.length + weekCardio.length;
  const effectiveSessions = weightedWorkoutSessions + weekCardio.length;

  if (totalSessions === 0 || effectiveSessions <= 0) {
    return {
      score: 0,
      regularityPoints: 0,
      volumeIntensityPoints: 0,
      muscleBalancePoints: 0,
      appreciation: 'Début de semaine',
      totalSessions: 0,
      targetSessions,
      muscleBreakdown: [],
      zonesWorked: { upper: false, lower: false, coreOrCardio: false },
    };
  }

  // 1. Régularité (40 pts)
  const regularityPoints = Math.min(
    40,
    Math.round((effectiveSessions / targetSessions) * 40)
  );

  // 2. Volume & Intensité (35 pts)
  const allSeries = weekWorkouts.flatMap((w) =>
    (Array.isArray(w?.exercices) ? w.exercices : []).flatMap((ex) =>
      Array.isArray(ex?.series) ? ex.series : []
    )
  );
  const validatedSeries = allSeries.filter((s) => Boolean(s?.validee));
  const weightedValidatedSeries = weekWorkouts.reduce((sum, w) => {
    const weight = getWorkoutWeight(w);
    const count = (Array.isArray(w?.exercices) ? w.exercices : []).reduce(
      (acc, ex) =>
        acc +
        (Array.isArray(ex?.series) ? ex.series : []).filter((s) =>
          Boolean(s?.validee)
        ).length,
      0
    );
    return sum + count * weight;
  }, 0);
  const disc = calculatePlannedVsCompleted(validatedSeries);
  const totalCardioKm =
    Math.round(
      weekCardio.reduce((s, c) => s + (Number(c?.distanceKm) || 0), 0) * 100
    ) / 100;

  // Jusqu'à 20 pts pour le volume de séries (pondérées anti-triche) ou km cardio, + 15 pts pour la discipline
  const effortUnits = weightedValidatedSeries + totalCardioKm * 2;
  const effortPts = Math.min(20, Math.round((effortUnits / 24) * 20));
  const avgWorkoutMultiplier =
    weekWorkouts.length > 0 ? weightedWorkoutSessions / weekWorkouts.length : 1;
  const disciplineRatio =
    disc.plannedRepsTotal > 0
      ? Math.min(1, disc.disciplineRatePct / 100) * avgWorkoutMultiplier
      : weekCardio.length > 0
        ? 1
        : 0.7 * avgWorkoutMultiplier;
  const disciplinePts = Math.round(disciplineRatio * 15);
  const volumeIntensityPoints = Math.min(35, effortPts + disciplinePts);

  // 3. Équilibre Musculaire (25 pts) + répartition badges
  const muscleCounts = new Map<string, number>();
  let upper = false;
  let lower = false;
  let coreOrCardio = weekCardio.length > 0;

  for (const w of weekWorkouts) {
    for (const ex of Array.isArray(w?.exercices) ? w.exercices : []) {
      const label = ex?.groupeMusculaire?.trim() || 'Musculation';
      muscleCounts.set(label, (muscleCounts.get(label) ?? 0) + 1);
      const z = classifyMuscleZone(label, ex?.zoneCorps);
      if (z === 'upper') upper = true;
      if (z === 'lower') lower = true;
      if (z === 'core') coreOrCardio = true;
    }
  }

  const distinctGroupsCount = muscleCounts.size + (weekCardio.length > 0 ? 1 : 0);
  const zonesCount = Number(upper) + Number(lower) + Number(coreOrCardio);
  // 15 pts selon le nombre de zones (Haut / Bas / Abdos-Cardio) + 10 pts selon diversité des groupes (jusqu'à 4 groupes)
  const zonePts = Math.round((zonesCount / 3) * 15);
  const diversityPts = Math.min(10, Math.round((distinctGroupsCount / 4) * 10));
  const rawBalance = Math.min(25, zonePts + diversityPts);
  const balanceMultiplier =
    weekCardio.length > 0 ? 1 : avgWorkoutMultiplier;
  const muscleBalancePoints = Math.round(rawBalance * balanceMultiplier);

  const score = Math.min(
    100,
    regularityPoints + volumeIntensityPoints + muscleBalancePoints
  );

  let appreciation: WeeklyPerformanceScore['appreciation'];
  if (score >= 80) {
    appreciation = 'Performance Élite';
  } else if (score >= 55) {
    appreciation = 'Solide';
  } else if (score >= 25) {
    appreciation = 'À relancer';
  } else {
    appreciation = 'Début de semaine';
  }

  const muscleBreakdown: WeeklyMuscleBadge[] = Array.from(
    muscleCounts.entries()
  )
    .sort((a, b) => b[1] - a[1])
    .map(([label, count]) => ({ label, count, unit: 'ex.' as const }));

  if (totalCardioKm > 0) {
    muscleBreakdown.push({
      label: 'Cardio',
      count: totalCardioKm,
      unit: 'km',
    });
  }

  return {
    score,
    regularityPoints,
    volumeIntensityPoints,
    muscleBalancePoints,
    appreciation,
    totalSessions,
    targetSessions,
    muscleBreakdown,
    zonesWorked: { upper, lower, coreOrCardio },
  };
}

