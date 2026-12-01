import { describe, expect, it } from 'vitest';
import {
  calculate1RMEpley,
  calculateBMR,
  calculateMacros,
  calculateNutritionPlan,
  calculateTDEE,
  generateRoadmap,
  getTrainingRecommendations,
  recalculateTrajectory,
  suggestProgressiveOverload,
  type EntreePesee,
  type ProfilUtilisateur,
} from './fitnessEngine';
import {
  analyzeWeeklyReport,
  calculatePlannedVsCompleted,
  calculateWeeklyScore,
} from './weeklyReportEngine';
import {
  buildWeeklyReportPDFDoc,
  PDF_CONTENT_WIDTH_MM,
  PDF_TABLE_COLUMN_WIDTHS,
  sanitizePdfText,
} from './pdfReportGenerator';
import { generateAdaptedProgram } from './programGenerator';
import { calculateBarbellPlates } from './plateCalculator';
import { computeStreaksAndBadges } from './badgesEngine';
import { EXERCISES_GUIDE } from '../data/fitnessGlossary';
import {
  getAnimationMetadata,
  resolveExerciseAnimationFamily,
} from '../components/ExerciseAnimation';
import {
  calculateCardioCalories,
  evaluateGpsDelta,
  formatPaceMinPerKm,
  haversineDistanceKm,
  PrecisionGpsTracker,
} from './cardioEngine';
import { computeProgressionMargin } from './progressionMarginEngine';
import {
  generateAthleteKey,
  isValidPin4,
  sanitizePinInput,
  verifyAthleteCredentials,
} from './athleteAuth';
import { detectStandalonePWA } from '../hooks/useIsStandalonePWA';
import {
  buildHonestCoachVerdict,
  buildProgressionChartSeries,
} from './progressionChart';
import {
  adaptExerciseToMorphology,
  EXERCISE_LIBRARY,
  getExercisesByMuscleGroup,
  MUSCLE_GROUPS,
} from '../data/exerciseLibrary';
import {
  createDefaultProfile,
  isProfileComplete,
  type CardioSessionRecord,
  type SeanceEnregistree,
  type SeancePlanifiee,
} from '../services/storageService';

describe('REPZY — Moteur Physiologique & Morphologique (fitnessEngine)', () => {
  it('Scénario 1 : Homme ectomorphe 24 ans, 180 cm, 62 kg visant 72 kg (prise de masse)', () => {
    const profil: ProfilUtilisateur = {
      nom: 'Lucas',
      sexe: 'homme',
      age: 24,
      tailleCm: 180,
      poidsInitialKg: 62,
      poidsActuelKg: 62,
      poidsCibleKg: 72,
      niveauActivite: 'modere',
      morphologie: 'ectomorphe',
      objectif: 'prise_de_masse',
      dateDebutISO: '2026-01-01',
    };

    // BMR = (10 * 62) + (6.25 * 180) - (5 * 24) + 5 = 620 + 1125 - 120 + 5 = 1630
    expect(calculateBMR('homme', 62, 180, 24)).toBe(1630);

    // TDEE_ajusté = Math.round(1630 * 1.55 * 1.08) = Math.round(2728.62) = 2729
    const tdee = calculateTDEE(1630, 'modere', 'ectomorphe');
    expect(tdee.tdeeAjuste).toBe(2729);

    const plan = calculateNutritionPlan(profil);
    expect(plan.bmr).toBe(1630);
    expect(plan.tdeeAjuste).toBe(2729);
    expect(plan.rythmeHebdoTheoriqueKg).toBe(0.4);
    expect(plan.deltaCaloriqueJour).toBe(440);
    expect(plan.plancherBmrActif).toBe(false);
    expect(plan.macros.caloriesCibles).toBe(3169);

    // Macros : P = 62 * 2.0 = 124g (496 kcal), L = 62 * 1.0 = 62g (558 kcal)
    // G = Math.round((3169 - 1054) / 4) = Math.round(528.75) = 529g
    expect(plan.macros.proteinesG).toBe(124);
    expect(plan.macros.lipidesG).toBe(62);
    expect(plan.macros.glucidesG).toBe(529);

    // Feuille de route : 10 kg / 0.4 kg/sem = 25 semaines, 4 étapes majeures
    const roadmap = generateRoadmap(profil);
    expect(roadmap.ecartTotalKg).toBe(10);
    expect(roadmap.dureeTotaleSemaines).toBe(25);
    expect(roadmap.paliersHebdomadaires).toHaveLength(26); // Semaine 0 à 25
    expect(roadmap.paliersHebdomadaires[0].poidsPrevuKg).toBe(62);
    expect(roadmap.paliersHebdomadaires[25].poidsPrevuKg).toBe(72);
    expect(roadmap.etapesIntermediaires).toHaveLength(4);
    expect(roadmap.etapesIntermediaires.map((e) => e.poidsCibleKg)).toEqual([
      64.5, 67, 69.5, 72,
    ]);
  });

  it('Scénario 2 : Femme endomorphe 30 ans, 165 cm, 78 kg visant 68 kg (perte de gras)', () => {
    const profil: ProfilUtilisateur = {
      nom: 'Camille',
      sexe: 'femme',
      age: 30,
      tailleCm: 165,
      poidsInitialKg: 78,
      poidsActuelKg: 78,
      poidsCibleKg: 68,
      niveauActivite: 'modere',
      morphologie: 'endomorphe',
      objectif: 'perte_de_gras',
      dateDebutISO: '2026-01-01',
    };

    // BMR = Math.round(10*78 + 6.25*165 - 5*30 - 161) = Math.round(1500.25) = 1500
    expect(calculateBMR('femme', 78, 165, 30)).toBe(1500);

    // TDEE_ajusté = Math.round(1500 * 1.55 * 0.93) = Math.round(2162.25) = 2162
    const plan = calculateNutritionPlan(profil);
    expect(plan.tdeeAjuste).toBe(2162);
    // Déficit -0.60 kg/sem = -660 kcal/j -> 2162 - 660 = 1502 kcal (>= BMR 1500)
    expect(plan.plancherBmrActif).toBe(false);
    expect(plan.macros.caloriesCibles).toBe(1502);

    // Macros : P = Math.round(78 * 2.2) = 172g (688 kcal), L = Math.round(78 * 0.9) = 70g (630 kcal)
    // Reste = 1502 - 1318 = 184 kcal -> 46g -> plancher 50g appliqué !
    expect(plan.macros.proteinesG).toBe(172);
    expect(plan.macros.lipidesG).toBe(70);
    expect(plan.macros.glucidesG).toBe(50);

    const roadmap = generateRoadmap(profil);
    expect(roadmap.ecartTotalKg).toBe(-10);
    expect(roadmap.dureeTotaleSemaines).toBe(17); // Math.ceil(10 / 0.6) = 17
    expect(roadmap.etapesIntermediaires.map((e) => e.poidsCibleKg)).toEqual([
      75.5, 73, 70.5, 68,
    ]);
  });

  it('Scénario 3 : Homme mésomorphe 28 ans, 178 cm, 76 kg visant 82 kg (prise de masse)', () => {
    const profil: ProfilUtilisateur = {
      nom: 'Yanis',
      sexe: 'homme',
      age: 28,
      tailleCm: 178,
      poidsInitialKg: 76,
      poidsActuelKg: 76,
      poidsCibleKg: 82,
      niveauActivite: 'modere',
      morphologie: 'mesomorphe',
      objectif: 'prise_de_masse',
      dateDebutISO: '2026-02-01',
    };

    // BMR = Math.round(760 + 1112.5 - 140 + 5) = Math.round(1737.5) = 1738
    // TDEE_ajusté = Math.round(1738 * 1.55 * 1.00) = 2694
    // Surplus +0.30 kg/sem = +330 kcal/j -> 3024 kcal
    const plan = calculateNutritionPlan(profil);
    expect(plan.bmr).toBe(1738);
    expect(plan.tdeeAjuste).toBe(2694);
    expect(plan.deltaCaloriqueJour).toBe(330);
    expect(plan.macros.caloriesCibles).toBe(3024);

    // P = Math.round(76 * 2.1) = 160g (640 kcal), L = 76g (684 kcal)
    // G = Math.round((3024 - 1324) / 4) = 425g
    expect(plan.macros.proteinesG).toBe(160);
    expect(plan.macros.lipidesG).toBe(76);
    expect(plan.macros.glucidesG).toBe(425);
  });

  it('Scénario 4 : Garde-fou de sécurité — les calories cibles ne descendent jamais sous le BMR', () => {
    const profilSedentaireEndo: ProfilUtilisateur = {
      nom: 'Sophie',
      sexe: 'femme',
      age: 35,
      tailleCm: 160,
      poidsInitialKg: 70,
      poidsActuelKg: 70,
      poidsCibleKg: 60,
      niveauActivite: 'sedentaire',
      morphologie: 'endomorphe',
      objectif: 'perte_de_gras',
      dateDebutISO: '2026-01-01',
    };

    // BMR = Math.round(700 + 1000 - 175 - 161) = 1364
    // TDEE_ajusté = Math.round(1364 * 1.2 * 0.93) = Math.round(1522.224) = 1522
    // Sans garde-fou : 1522 - 660 = 862 kcal -> INTERDIT !
    const plan = calculateNutritionPlan(profilSedentaireEndo);
    expect(plan.bmr).toBe(1364);
    expect(plan.tdeeAjuste).toBe(1522);
    expect(plan.plancherBmrActif).toBe(true);
    expect(plan.macros.caloriesCibles).toBe(1364);
    expect(plan.macros.caloriesCibles).toBeGreaterThanOrEqual(plan.bmr);
  });

  it("Scénario 5 : Calcul du 1RM estimé (Formule d'Epley)", () => {
    // 100 * (1 + 10 / 30) = 133.333... -> 133.3 kg
    expect(calculate1RMEpley(100, 10)).toBe(133.3);
    // 80 * (1 + 6 / 30) = 96 kg exact
    expect(calculate1RMEpley(80, 6)).toBe(96);
    // 1 rep = charge exacte
    expect(calculate1RMEpley(120, 1)).toBe(120);
    // Valeurs nulles ou négatives
    expect(calculate1RMEpley(0, 10)).toBe(0);
    expect(calculate1RMEpley(80, 0)).toBe(0);
  });

  it('Scénario 6 : Algorithme de surcharge progressive (haut du corps +2.5 kg, bas du corps +5 kg)', () => {
    const seriesCompletes = [
      { repsPrevues: 8, repsRealisees: 8, chargeKg: 70, validee: true },
      { repsPrevues: 8, repsRealisees: 8, chargeKg: 70, validee: true },
      { repsPrevues: 8, repsRealisees: 9, chargeKg: 70, validee: true },
      { repsPrevues: 8, repsRealisees: 8, chargeKg: 70, validee: true },
    ];

    const haut = suggestProgressiveOverload(70, 4, seriesCompletes, 'haut');
    expect(haut.surchargeRecommandee).toBe(true);
    expect(haut.incrementKg).toBe(2.5);
    expect(haut.prochaineChargeKg).toBe(72.5);

    const bas = suggestProgressiveOverload(100, 4, seriesCompletes, 'bas');
    expect(bas.surchargeRecommandee).toBe(true);
    expect(bas.incrementKg).toBe(5);
    expect(bas.prochaineChargeKg).toBe(105);

    // Une série non validée -> pas d'augmentation
    const seriesIncompletes = [
      { repsPrevues: 8, repsRealisees: 8, chargeKg: 70, validee: true },
      { repsPrevues: 8, repsRealisees: 8, chargeKg: 70, validee: true },
      { repsPrevues: 8, repsRealisees: 6, chargeKg: 70, validee: true },
      { repsPrevues: 8, repsRealisees: 8, chargeKg: 70, validee: false },
    ];
    const echec = suggestProgressiveOverload(70, 4, seriesIncompletes, 'haut');
    expect(echec.surchargeRecommandee).toBe(false);
    expect(echec.incrementKg).toBe(0);
    expect(echec.prochaineChargeKg).toBe(70);
  });

  it('Scénario 7 : Paramètres d’entraînement recommandés par morphologie', () => {
    const ecto = getTrainingRecommendations('ectomorphe');
    expect(ecto.repsMin).toBe(6);
    expect(ecto.repsMax).toBe(10);
    expect(ecto.reposSecondes).toBe(150);

    const meso = getTrainingRecommendations('mesomorphe');
    expect(meso.repsMin).toBe(8);
    expect(meso.repsMax).toBe(12);
    expect(meso.reposSecondes).toBe(90);

    const endo = getTrainingRecommendations('endomorphe');
    expect(endo.repsMin).toBe(10);
    expect(endo.repsMax).toBe(15);
    expect(endo.reposSecondes).toBe(60);
  });

  it('Scénario 8 : Recalcul dynamique après stagnation en prise de masse (+150 kcal)', () => {
    const profilEcto: ProfilUtilisateur = {
      nom: 'Lucas',
      sexe: 'homme',
      age: 24,
      tailleCm: 180,
      poidsInitialKg: 62,
      poidsActuelKg: 62.1,
      poidsCibleKg: 72,
      niveauActivite: 'modere',
      morphologie: 'ectomorphe',
      objectif: 'prise_de_masse',
      dateDebutISO: '2026-01-01',
    };

    // Stagnation sur 14 jours (~0.0 kg/sem au lieu de +0.40 kg/sem)
    const peseesStagnation: EntreePesee[] = [
      { dateISO: '2026-01-01', poidsKg: 62.0 },
      { dateISO: '2026-01-05', poidsKg: 62.1 },
      { dateISO: '2026-01-10', poidsKg: 62.0 },
      { dateISO: '2026-01-15', poidsKg: 62.1 },
    ];

    const analyse = recalculateTrajectory(peseesStagnation, profilEcto);
    expect(analyse.statut).toBe('stagnation_hausse_requise');
    expect(analyse.ajustementCalorique).toBe(150);
    expect(analyse.penteReelleKgSemaine).toBeLessThan(0.1);
    expect(analyse.nouvellesCaloriesCibles).toBe(
      calculateNutritionPlan(profilEcto).macros.caloriesCibles + 150
    );
  });

  it('Scénario 9 : Recalcul dynamique conforme à la trajectoire théorique (0 kcal)', () => {
    const profilEcto: ProfilUtilisateur = {
      nom: 'Lucas',
      sexe: 'homme',
      age: 24,
      tailleCm: 180,
      poidsInitialKg: 62,
      poidsActuelKg: 62.8,
      poidsCibleKg: 72,
      niveauActivite: 'modere',
      morphologie: 'ectomorphe',
      objectif: 'prise_de_masse',
      dateDebutISO: '2026-01-01',
    };

    // Progression idéale : +0.8 kg en 14 jours = +0.40 kg/sem
    const peseesIdeales: EntreePesee[] = [
      { dateISO: '2026-01-01', poidsKg: 62.0 },
      { dateISO: '2026-01-08', poidsKg: 62.4 },
      { dateISO: '2026-01-15', poidsKg: 62.8 },
    ];

    const analyse = recalculateTrajectory(peseesIdeales, profilEcto);
    expect(analyse.statut).toBe('sur_la_bonne_voie');
    expect(analyse.ajustementCalorique).toBe(0);
    expect(analyse.penteReelleKgSemaine).toBe(0.4);
  });

  it('Scénario 10 : Plancher glucidique minimal de 50 g garanti même à calories serrées', () => {
    const macros = calculateMacros(1400, 85, 'endomorphe');
    // P = 187g (748 kcal), L = 77g (693 kcal) -> P+L = 1441 > 1400 -> glucides >= 50g
    expect(macros.proteinesG).toBe(187);
    expect(macros.lipidesG).toBe(77);
    expect(macros.glucidesG).toBe(50);
  });
});

describe('REPZY — Annoncé vs Réalisé & Diagnostic Hebdomadaire Honnête', () => {
  const profilBase: ProfilUtilisateur = {
    nom: 'Lucas',
    sexe: 'homme',
    age: 24,
    tailleCm: 180,
    poidsInitialKg: 62,
    poidsActuelKg: 63,
    poidsCibleKg: 72,
    niveauActivite: 'modere',
    morphologie: 'ectomorphe',
    objectif: 'prise_de_masse',
    dateDebutISO: '2026-01-01',
  };

  function makeWorkout(
    dateISO: string,
    volumeKg: number,
    best1RM: number,
    plannedReps: number,
    completedReps: number,
    weightKg = 60
  ): SeanceEnregistree {
    return {
      dateISO,
      horodatageISO: `${dateISO}T19:30:00.000Z`,
      startedAt: `${dateISO}T18:30:00.000Z`,
      endedAt: `${dateISO}T19:30:00.000Z`,
      durationSeconds: 3600,
      dureeMinutes: 60,
      programmeId: 'full-body-a',
      programmeNom: 'Full Body',
      volumeTotalKg: volumeKg,
      totalBodyweightReps: weightKg === 0 ? completedReps * 3 : 0,
      exercices: [
        {
          exerciceId: 'dev-couche',
          nom: weightKg === 0 ? 'Appui avant / Pompes' : 'Développé couché',
          groupeMusculaire: 'Pectoraux',
          zoneCorps: 'haut',
          seriesPrevues: 3,
          meilleur1RM: best1RM,
          surchargeSuggereeKg: weightKg + 2.5,
          series: Array.from({ length: 3 }, () => ({
            repsPrevues: plannedReps,
            repsRealisees: completedReps,
            chargeKg: weightKg,
            validee: true,
            plannedReps,
            plannedWeight: weightKg,
            completedReps,
            completedWeight: weightKg,
          })),
        },
      ],
    };
  }

  it('Scénario 11 : Calcul Annoncé vs Réalisé (lesté et poids du corps 0 kg)', () => {
    // 100 % tenu au poids du corps (Appui avant / Pompes : 3 × 12 annoncées, 3 × 12 réalisées)
    const bwPerfect = calculatePlannedVsCompleted([
      {
        plannedReps: 12,
        plannedWeight: 0,
        completedReps: 12,
        completedWeight: 0,
        repsPrevues: 12,
        repsRealisees: 12,
        chargeKg: 0,
        validee: true,
      },
      {
        plannedReps: 12,
        plannedWeight: 0,
        completedReps: 12,
        completedWeight: 0,
        repsPrevues: 12,
        repsRealisees: 12,
        chargeKg: 0,
        validee: true,
      },
    ]);
    expect(bwPerfect.plannedRepsTotal).toBe(24);
    expect(bwPerfect.completedRepsTotal).toBe(24);
    expect(bwPerfect.disciplineRatePct).toBe(100);

    // Partiel : 10 annoncées à 60 kg, seulement 6 réalisées à 60 kg -> (0.6*0.65 + 1*0.35) = 74 %
    const partial = calculatePlannedVsCompleted([
      {
        plannedReps: 10,
        plannedWeight: 60,
        completedReps: 6,
        completedWeight: 60,
        repsPrevues: 10,
        repsRealisees: 6,
        chargeKg: 60,
        validee: true,
      },
    ]);
    expect(partial.plannedRepsTotal).toBe(10);
    expect(partial.completedRepsTotal).toBe(6);
    expect(partial.disciplineRatePct).toBe(74);
  });

  it('Scénario 12 : Verdict hebdomadaire — Sur la bonne voie', () => {
    const planned: SeancePlanifiee[] = [
      {
        dateISO: '2026-03-09',
        plannedTime: '18:30',
        programmeId: 'full-body-a',
        programmeNom: 'Full Body',
        status: 'terminee',
      },
      {
        dateISO: '2026-03-11',
        plannedTime: '18:30',
        programmeId: 'upper-body',
        programmeNom: 'Haut du corps',
        status: 'terminee',
      },
    ];
    const workouts: SeanceEnregistree[] = [
      // Semaine précédente (2..8 mars) : volume 2000 kg
      makeWorkout('2026-03-03', 2000, 75, 10, 10),
      // Semaine courante (9..15 mars) : volume 2600 kg (+30 %), discipline 100 %
      makeWorkout('2026-03-09', 1300, 80, 10, 10),
      makeWorkout('2026-03-11', 1300, 82, 10, 10),
    ];
    const weighIns: EntreePesee[] = [
      { dateISO: '2026-03-09', poidsKg: 62.6 },
      { dateISO: '2026-03-14', poidsKg: 63.0 }, // +0.4 kg aligné ecto
    ];

    const report = analyzeWeeklyReport({
      weekStartISO: '2026-03-09',
      profile: profilBase,
      plannedSessions: planned,
      workouts,
      weighIns,
    });

    expect(report.verdict).toBe('sur_la_bonne_voie');
    expect(report.assiduitePct).toBe(100);
    expect(report.disciplineRatePct).toBe(100);
    expect(report.evolutionVolumePct).toBe(30);
    expect(report.variationPoidsKg).toBe(0.4);
  });

  it('Scénario 13 : Verdict hebdomadaire — Progression irrégulière (reports & engagements non tenus)', () => {
    const planned: SeancePlanifiee[] = [
      {
        dateISO: '2026-03-09',
        plannedTime: '18:30',
        programmeId: 'full-body-a',
        programmeNom: 'Full Body',
        status: 'reportee',
        rescheduledToISO: '2026-03-10',
      },
      {
        dateISO: '2026-03-10',
        plannedTime: '18:30',
        programmeId: 'full-body-a',
        programmeNom: 'Full Body',
        status: 'terminee',
        rescheduledFromISO: '2026-03-09',
      },
      {
        dateISO: '2026-03-12',
        plannedTime: '18:30',
        programmeId: 'upper-body',
        programmeNom: 'Haut du corps',
        status: 'reportee',
        rescheduledToISO: '2026-03-13',
      },
      {
        dateISO: '2026-03-13',
        plannedTime: '18:30',
        programmeId: 'upper-body',
        programmeNom: 'Haut du corps',
        status: 'terminee',
        rescheduledFromISO: '2026-03-12',
      },
    ];
    const workouts: SeanceEnregistree[] = [
      makeWorkout('2026-03-03', 1800, 75, 10, 10),
      // Discipline faible (6/10 reps annoncées -> 74 %) + 2 reports
      makeWorkout('2026-03-10', 1000, 76, 10, 6),
      makeWorkout('2026-03-13', 1000, 76, 10, 6),
    ];

    const report = analyzeWeeklyReport({
      weekStartISO: '2026-03-09',
      profile: profilBase,
      plannedSessions: planned,
      workouts,
      weighIns: [
        { dateISO: '2026-03-09', poidsKg: 62.6 },
        { dateISO: '2026-03-14', poidsKg: 62.9 },
      ],
    });

    expect(report.verdict).toBe('progression_irreguliere');
    expect(report.seancesReportees).toBe(2);
    expect(report.disciplineRatePct).toBeLessThan(85);
  });

  it('Scénario 14 : Verdict hebdomadaire — Stagnation (mêmes charges et poids bloqué)', () => {
    const planned: SeancePlanifiee[] = [
      {
        dateISO: '2026-03-09',
        plannedTime: '18:30',
        programmeId: 'full-body-a',
        programmeNom: 'Full Body',
        status: 'terminee',
      },
    ];
    const workouts: SeanceEnregistree[] = [
      makeWorkout('2026-03-02', 2000, 80, 10, 10),
      makeWorkout('2026-03-09', 2000, 80, 10, 10), // Exactement même volume & 1RM
    ];
    const weighIns: EntreePesee[] = [
      { dateISO: '2026-03-09', poidsKg: 62.5 },
      { dateISO: '2026-03-15', poidsKg: 62.5 }, // 0.0 kg variation
    ];

    const report = analyzeWeeklyReport({
      weekStartISO: '2026-03-09',
      profile: profilBase,
      plannedSessions: planned,
      workouts,
      weighIns,
    });

    expect(report.verdict).toBe('stagnation');
    expect(report.evolutionVolumePct).toBe(0);
    expect(report.variationPoidsKg).toBe(0);
  });

  it('Scénario 15 : Verdict hebdomadaire — Régression / Relâchement (chute du volume & séances manquées)', () => {
    const planned: SeancePlanifiee[] = [
      {
        dateISO: '2026-03-09',
        plannedTime: '18:30',
        programmeId: 'full-body-a',
        programmeNom: 'Full Body',
        status: 'planifiee',
      },
      {
        dateISO: '2026-03-11',
        plannedTime: '18:30',
        programmeId: 'upper-body',
        programmeNom: 'Haut du corps',
        status: 'planifiee',
      },
      {
        dateISO: '2026-03-13',
        plannedTime: '18:30',
        programmeId: 'lower-body',
        programmeNom: 'Bas du corps',
        status: 'terminee',
      },
    ];
    const workouts: SeanceEnregistree[] = [
      makeWorkout('2026-03-02', 3000, 85, 10, 10),
      // Volume divisé par 2 (-50 %) et seulement 1/3 séances faites (33 %)
      makeWorkout('2026-03-13', 1500, 75, 10, 7),
    ];

    const report = analyzeWeeklyReport({
      weekStartISO: '2026-03-09',
      profile: profilBase,
      plannedSessions: planned,
      workouts,
      weighIns: [
        { dateISO: '2026-03-09', poidsKg: 63.0 },
        { dateISO: '2026-03-15', poidsKg: 62.4 }, // -0.6 kg alors qu'en prise de masse
      ],
    });

    expect(report.verdict).toBe('regression');
    expect(report.assiduitePct).toBeLessThan(50);
    expect(report.evolutionVolumePct).toBe(-50);
  });

  it('Scénario 16 : Génération PDF semaine chargée (5 séances, multi-exercices, accents FR & saut de page)', async () => {
    // Vérifie que la somme des largeurs de colonnes vaut exactement 182 mm
    const sumCols =
      PDF_TABLE_COLUMN_WIDTHS.jour +
      PDF_TABLE_COLUMN_WIDTHS.creneau +
      PDF_TABLE_COLUMN_WIDTHS.statut +
      PDF_TABLE_COLUMN_WIDTHS.exercices +
      PDF_TABLE_COLUMN_WIDTHS.discipline;
    expect(sumCols).toBe(PDF_CONTENT_WIDTH_MM);
    expect(sumCols).toBe(182);

    // Vérifie la préservation exacte des accents français (é, è, à, ê, ç) et la normalisation de \u202F
    const sanitized = sanitizePdfText(
      'Développé couché à l’échec : 4\u202F850 kg → être prêt, français'
    );
    expect(sanitized).toBe(
      "Développé couché à l'échec : 4 850 kg -> être prêt, français"
    );

    const makeHeavyDay = (dateISO: string, programmeNom: string): SeanceEnregistree => ({
      dateISO,
      horodatageISO: `${dateISO}T19:45:00.000Z`,
      startedAt: `${dateISO}T18:30:00.000Z`,
      endedAt: `${dateISO}T19:45:00.000Z`,
      durationSeconds: 4500,
      dureeMinutes: 75,
      programmeId: 'full-body-a',
      programmeNom,
      volumeTotalKg: 4850,
      totalBodyweightReps: 48,
      disciplineRatePct: 95,
      exercices: [
        'Développé couché barre',
        'Squat barre libre',
        'Rowing buste penché',
        'Appui avant / Pompes (PDC)',
      ].map((nom, idx) => ({
        exerciceId: `ex-${idx}`,
        nom,
        groupeMusculaire: idx === 3 ? 'Poids du corps' : 'Polyarticulaire',
        zoneCorps: idx === 1 ? 'bas' : 'haut',
        seriesPrevues: 4,
        meilleur1RM: idx === 3 ? 0 : 95,
        surchargeSuggereeKg: idx === 3 ? 0 : 72.5,
        series: Array.from({ length: 4 }, () => ({
          repsPrevues: 10,
          repsRealisees: 10,
          chargeKg: idx === 3 ? 0 : 70,
          validee: true,
          plannedReps: 10,
          plannedWeight: idx === 3 ? 0 : 70,
          completedReps: 10,
          completedWeight: idx === 3 ? 0 : 70,
        })),
      })),
    });

    const heavyWorkouts: SeanceEnregistree[] = [
      makeHeavyDay('2026-03-09', 'Force & Base'),
      makeHeavyDay('2026-03-10', 'Haut du Corps'),
      makeHeavyDay('2026-03-11', 'Bas du Corps'),
      makeHeavyDay('2026-03-13', 'Hypertrophie'),
      makeHeavyDay('2026-03-14', 'Rappel & Gainage'),
    ];

    const heavyPlanned: SeancePlanifiee[] = [
      '2026-03-09',
      '2026-03-10',
      '2026-03-11',
      '2026-03-13',
      '2026-03-14',
    ].map((d) => ({
      dateISO: d,
      plannedTime: '18:30',
      programmeId: 'full-body-a',
      programmeNom: 'Séance salle',
      status: 'terminee' as const,
    }));

    const report = analyzeWeeklyReport({
      weekStartISO: '2026-03-09',
      profile: profilBase,
      plannedSessions: heavyPlanned,
      workouts: heavyWorkouts,
      weighIns: [
        { dateISO: '2026-03-09', poidsKg: 62.5 },
        { dateISO: '2026-03-15', poidsKg: 62.9 },
      ],
    });

    const built = await buildWeeklyReportPDFDoc(report, profilBase, null);
    const pdfRaw = built.doc.output('datauristring');
    expect(pdfRaw.startsWith('data:application/pdf')).toBe(true);
    // Vérifie que l'encadré Diagnostic ne déborde jamais au-delà de 275 mm
    expect(built.diagnosticY + built.diagnosticBoxHeight).toBeLessThanOrEqual(
      275
    );
    expect(built.pageCount).toBeGreaterThanOrEqual(1);
  });
});

describe('REPZY — Programmes Morphologiques, Calculateur de Disques & Badges', () => {
  it('Scénario 17 : Générateur de programmes pour Ectomorphe, Mésomorphe et Endomorphe', () => {
    const ecto3 = generateAdaptedProgram('ectomorphe', 'prise_de_masse', 3);
    expect(ecto3.jours).toHaveLength(3);
    expect(ecto3.repsMin).toBe(6);
    expect(ecto3.repsMax).toBe(10);
    expect(ecto3.reposSecondes).toBe(150);
    expect(ecto3.jours[0].exercices.length).toBeGreaterThanOrEqual(4);
    expect(ecto3.jours[0].exercices.length).toBeLessThanOrEqual(5);

    const ecto4 = generateAdaptedProgram('ectomorphe', 'prise_de_masse', 4);
    expect(ecto4.jours).toHaveLength(4);
    expect(ecto4.splitLabel).toContain('Upper / Lower');

    const meso4 = generateAdaptedProgram('mesomorphe', 'prise_de_masse', 4);
    expect(meso4.jours).toHaveLength(4);
    expect(meso4.repsMin).toBe(8);
    expect(meso4.repsMax).toBe(12);
    expect(meso4.reposSecondes).toBe(90);
    expect(meso4.jours[0].exercices.length).toBeGreaterThanOrEqual(5);

    const meso5 = generateAdaptedProgram('mesomorphe', 'maintien', 5);
    expect(meso5.jours).toHaveLength(5);
    expect(meso5.splitLabel).toContain('Push / Pull / Legs');

    const endo3 = generateAdaptedProgram('endomorphe', 'perte_de_gras', 3);
    expect(endo3.jours).toHaveLength(3);
    expect(endo3.repsMin).toBe(10);
    expect(endo3.repsMax).toBe(15);
    expect(endo3.reposSecondes).toBe(60);
    expect(endo3.jours[0].exercices).toHaveLength(6);
    expect(
      endo3.jours[0].exercices.some((e) => e.nom.toLowerCase().includes('finisher'))
    ).toBe(true);
  });

  it('Scénario 18 : Algorithme du calculateur de disques sur la barre', () => {
    // 87.5 kg avec barre 20 kg -> 33.75 kg/côté :
    // - Avec disques 25 kg : [25, 5, 2.5, 1.25]
    const calc875Full = calculateBarbellPlates(87.5, 20);
    expect(calc875Full.isBelowBarWeight).toBe(false);
    expect(calc875Full.wasRounded).toBe(false);
    expect(calc875Full.achievableWeightKg).toBe(87.5);
    expect(calc875Full.weightPerSideKg).toBe(33.75);
    expect(calc875Full.platesPerSide).toEqual([25, 5, 2.5, 1.25]);

    // - Sans disque de 25 kg (disques [20, 15, 10, 5, 2.5, 1.25]) : [20, 10, 2.5, 1.25]
    const calc875No25 = calculateBarbellPlates(87.5, 20, [20, 15, 10, 5, 2.5, 1.25]);
    expect(calc875No25.achievableWeightKg).toBe(87.5);
    expect(calc875No25.platesPerSide).toEqual([20, 10, 2.5, 1.25]);

    // Poids inférieur au poids de la barre (15 kg sur barre 20 kg)
    const below = calculateBarbellPlates(15, 20);
    expect(below.isBelowBarWeight).toBe(true);
    expect(below.platesPerSide).toEqual([]);

    // Arrondi au pas de 1.25 kg par côté (61 kg sur barre 20 kg -> 20.5/côté -> arrondi 20/côté -> 60 kg)
    const rounded = calculateBarbellPlates(61, 20);
    expect(rounded.wasRounded).toBe(true);
    expect(rounded.achievableWeightKg).toBe(60);
    expect(rounded.platesPerSide).toEqual([20]);
  });

  it('Scénario 19 : Calcul des streaks de régularité et déblocage des badges (Parole Tenue, Régularité, Surcharge)', () => {
    const profil: ProfilUtilisateur = {
      nom: 'Lucas',
      sexe: 'homme',
      age: 24,
      tailleCm: 180,
      poidsInitialKg: 62,
      poidsActuelKg: 63.6,
      poidsCibleKg: 72,
      niveauActivite: 'modere',
      morphologie: 'ectomorphe',
      objectif: 'prise_de_masse',
      dateDebutISO: '2026-01-01',
    };

    const makeW = (dateISO: string, rm: number, perfect: boolean): SeanceEnregistree => ({
      dateISO,
      horodatageISO: `${dateISO}T19:00:00.000Z`,
      dureeMinutes: 60,
      programmeId: 'ecto-fb-a',
      programmeNom: 'Full Body',
      volumeTotalKg: 2400,
      exercices: [
        {
          exerciceId: 'squat-barre',
          nom: 'Squat barre libre',
          groupeMusculaire: 'Quadriceps',
          zoneCorps: 'bas',
          seriesPrevues: 3,
          meilleur1RM: rm,
          surchargeSuggereeKg: 75,
          series: Array.from({ length: 3 }, () => ({
            repsPrevues: 8,
            repsRealisees: perfect ? 8 : 6,
            chargeKg: 70,
            validee: true,
            plannedReps: 8,
            plannedWeight: 70,
            completedReps: perfect ? 8 : 6,
            completedWeight: 70,
          })),
        },
      ],
    });

    // 3 semaines consécutives avec 1/1 séance planifiée réalisée (100 % >= 80 %) + 3 PR 1RM battus
    const planned: SeancePlanifiee[] = [
      { dateISO: '2026-03-02', plannedTime: '18:30', programmeId: 'a', programmeNom: 'FB', status: 'terminee' },
      { dateISO: '2026-03-09', plannedTime: '18:30', programmeId: 'a', programmeNom: 'FB', status: 'terminee' },
      { dateISO: '2026-03-16', plannedTime: '18:30', programmeId: 'a', programmeNom: 'FB', status: 'terminee' },
    ];
    const workouts: SeanceEnregistree[] = [
      makeW('2026-03-02', 80, false),
      makeW('2026-03-04', 85, true), // PR #1 + Parole Tenue (100 %)
      makeW('2026-03-09', 90, true), // PR #2
      makeW('2026-03-16', 95, true), // PR #3
    ];

    const summary = computeStreaksAndBadges({
      profile: profil,
      workouts,
      plannedSessions: planned,
      weighIns: [],
      referenceDateISO: '2026-03-18',
    });

    expect(summary.currentStreakWeeks).toBe(3);
    expect(summary.bestStreakWeeks).toBe(3);
    expect(summary.totalPRCount).toBe(3);

    const byId = Object.fromEntries(summary.badges.map((b) => [b.id, b.debloque]));
    expect(byId.premier_pas).toBe(true);
    expect(byId.parole_tenue).toBe(true);
    expect(byId.regularite_acier).toBe(true);
    expect(byId.surcharge_validee).toBe(true);
    expect(byId.machine_salle).toBe(false);
  });

  it('Scénario 20 : Chaque exercice de EXERCISES_GUIDE renvoie une animation SVG valide dans ExerciseAnimation', () => {
    const validFamilies = new Set([
      'push_horizontal',
      'squat_lunge',
      'pull_back',
      'hinge_glute',
      'shoulder_press',
      'arms_isolation',
      'core_metabolic',
    ]);

    expect(EXERCISES_GUIDE.length).toBeGreaterThanOrEqual(20);

    for (const ex of EXERCISES_GUIDE) {
      const family = resolveExerciseAnimationFamily(ex.name);
      const meta = getAnimationMetadata(ex.name);
      expect(validFamilies.has(family)).toBe(true);
      expect(meta.family).toBe(family);
      expect(meta.muscleLabel.trim().length).toBeGreaterThan(3);
      expect(meta.startLabel.trim().length).toBeGreaterThan(3);
      expect(meta.effortLabel.trim().length).toBeGreaterThan(3);
    }

    // Vérifications ciblées sur chaque famille clé
    expect(resolveExerciseAnimationFamily('Développé couché')).toBe('push_horizontal');
    expect(resolveExerciseAnimationFamily('Squat barre')).toBe('squat_lunge');
    expect(resolveExerciseAnimationFamily('Rowing barre')).toBe('pull_back');
    expect(resolveExerciseAnimationFamily('Soulevé de terre roumain')).toBe('hinge_glute');
    expect(resolveExerciseAnimationFamily('Développé militaire')).toBe('shoulder_press');
    expect(resolveExerciseAnimationFamily('Curl biceps')).toBe('arms_isolation');
    expect(resolveExerciseAnimationFamily('Gainage dynamique')).toBe('core_metabolic');
  });
});

describe('REPZY — Moteur Cardio GPS (Haversine, Filtrage, Allure & MET)', () => {
  it('Scénario 21 : Formule de Haversine (distance exacte entre coordonnées GPS connues)', () => {
    // Même point -> 0 km
    expect(haversineDistanceKm(48.8584, 2.2945, 48.8584, 2.2945)).toBe(0);

    // Tour Eiffel (48.8584, 2.2945) -> Arc de Triomphe (48.8738, 2.2950) ≈ 1.713 km
    const distKm = haversineDistanceKm(48.8584, 2.2945, 48.8738, 2.295);
    expect(distKm).toBeGreaterThan(1.7);
    expect(distKm).toBeLessThan(1.73);
  });

  it('Scénario 22 : Filtrage anti-parasites GPS (accuracy > 35m, micro-dérives < 3m, sauts aberrants)', () => {
    const base = { lat: 48.8584, lon: 2.2945, accuracy: 8, timestampMs: 10000 };

    // Précision médiocre (> 35m) -> rejeté
    const badAcc = evaluateGpsDelta(
      base,
      { lat: 48.859, lon: 2.2945, accuracy: 48, timestampMs: 20000 },
      'course_exterieur'
    );
    expect(badAcc.accepted).toBe(false);
    expect(badAcc.reason).toBe('low_accuracy');

    // Micro-dérive (< 3m) -> rejeté
    const micro = evaluateGpsDelta(
      base,
      { lat: 48.85841, lon: 2.2945, accuracy: 5, timestampMs: 15000 },
      'course_exterieur'
    );
    expect(micro.accepted).toBe(false);
    expect(micro.reason).toBe('micro_drift');

    // Saut aberrant (~60 km/h) : rejeté en course (> 45 km/h), accepté à vélo (<= 85 km/h)
    // 100 m en 6 s = 60 km/h
    const fastPoint = {
      lat: 48.8593,
      lon: 2.2945,
      accuracy: 8,
      timestampMs: 16000,
    };
    const spikeRun = evaluateGpsDelta(base, fastPoint, 'course_exterieur');
    expect(spikeRun.accepted).toBe(false);
    expect(spikeRun.reason).toBe('speed_spike');

    const okBike = evaluateGpsDelta(base, fastPoint, 'velo_exterieur');
    expect(okBike.accepted).toBe(true);
    expect(okBike.deltaKm).toBeGreaterThan(0.09);
  });

  it('Scénario 23 : Formatage allure min/km et calcul calorique MET (course & vélo)', () => {
    // 318 secondes sur 1.0 km = 5'18"/km exact
    expect(formatPaceMinPerKm(318, 1)).toBe(`5'18"/km`);
    // Distance nulle -> placeholder propre
    expect(formatPaceMinPerKm(120, 0)).toBe(`--'--"/km`);

    // Course 10 km/h (MET 9.8), 70 kg, 30 min (0.5 h) = Math.round(9.8 * 70 * 0.5) = 343 kcal
    expect(calculateCardioCalories('course_exterieur', 70, 1800, 10)).toBe(343);

    // Vélo 22 km/h (MET 8.0), 70 kg, 30 min (0.5 h) = Math.round(8.0 * 70 * 0.5) = 280 kcal
    expect(calculateCardioCalories('velo_exterieur', 70, 1800, 22)).toBe(280);
  });

  it('Scénario 24 : État vierge (Clean Slate) — historique vide retourne strictement 0 partout', () => {
    const emptyProfile = createDefaultProfile();
    expect(isProfileComplete(emptyProfile)).toBe(false);
    expect(emptyProfile.age).toBe(0);
    expect(emptyProfile.tailleCm).toBe(0);
    expect(emptyProfile.poidsActuelKg).toBe(0);

    const emptyReport = analyzeWeeklyReport({
      weekStartISO: '2026-03-09',
      profile: emptyProfile,
      plannedSessions: [],
      workouts: [],
      weighIns: [],
      cardioSessions: [],
    });

    expect(emptyReport.seancesRealisees).toBe(0);
    expect(emptyReport.volumeTotalKg).toBe(0);
    expect(emptyReport.cardioTotalKm).toBe(0);
    expect(emptyReport.cardioCaloriesKcal).toBe(0);
    expect(emptyReport.plannedRepsTotal).toBe(0);
    expect(emptyReport.disciplineRatePct).toBe(0);

    const emptyBadges = computeStreaksAndBadges({
      profile: emptyProfile,
      workouts: [],
      plannedSessions: [],
      weighIns: [],
      referenceDateISO: '2026-03-10',
    });

    expect(emptyBadges.currentStreakWeeks).toBe(0);
    expect(emptyBadges.bestStreakWeeks).toBe(0);
    expect(emptyBadges.unlockedCount).toBe(0);
    expect(emptyBadges.badges.every((b) => !b.debloque)).toBe(true);
  });
});

describe('REPZY — Marge de Progression & Moteur GPS Apple Forme / Strava', () => {
  it('Scénario 25 : Marge de Progression (état initial à 0 % vs progression réelle force/cardio/poids)', () => {
    const emptyProfile = createDefaultProfile('El Hadji Mor Ndiaye');
    const initialMargin = computeProgressionMargin({
      profile: emptyProfile,
      workouts: [],
      cardioSessions: [],
      plannedSessions: [],
      weighIns: [],
    });

    expect(initialMargin.hasActivity).toBe(false);
    expect(initialMargin.overallProgressPct).toBe(0);
    expect(initialMargin.statusLabel).toBe('0 % — Prêt pour ta séance n°1');
    expect(initialMargin.strength.sessionsCount).toBe(0);
    expect(initialMargin.endurance.totalKm).toBe(0);
    expect(initialMargin.bodyGoal.progressPct).toBe(0);
    expect(initialMargin.regularity.regularityPct).toBe(0);

    // Scénario avec progression réelle sur les 4 axes
    const activeProfile: ProfilUtilisateur = {
      nom: 'El Hadji Mor Ndiaye',
      prenom: 'El Hadji Mor',
      nomFamille: 'Ndiaye',
      sexe: 'homme',
      age: 24,
      tailleCm: 180,
      poidsInitialKg: 62,
      poidsActuelKg: 66.5, // +4.5 kg sur 10 kg visés = 45 %
      poidsCibleKg: 72,
      niveauActivite: 'modere',
      morphologie: 'ectomorphe',
      objectif: 'prise_de_masse',
      dateDebutISO: '2026-01-01',
    };

    const w1: SeanceEnregistree = {
      dateISO: '2026-01-05',
      horodatageISO: '2026-01-05T19:00:00.000Z',
      dureeMinutes: 55,
      programmeId: 'fb-a',
      programmeNom: 'Full Body A',
      volumeTotalKg: 2000,
      exercices: [
        {
          exerciceId: 'bench',
          nom: 'Développé couché',
          groupeMusculaire: 'Pectoraux',
          zoneCorps: 'haut',
          seriesPrevues: 3,
          series: [],
          meilleur1RM: 70,
          surchargeSuggereeKg: 62.5,
        },
      ],
    };

    const w2: SeanceEnregistree = {
      ...w1,
      dateISO: '2026-02-05',
      horodatageISO: '2026-02-05T19:00:00.000Z',
      volumeTotalKg: 2600,
      exercices: [
        {
          ...w1.exercices[0],
          meilleur1RM: 84, // +20 % (+14 kg)
        },
      ],
    };

    const c1: CardioSessionRecord = {
      dateISO: '2026-01-10',
      startedAt: '2026-01-10T08:00:00.000Z',
      endedAt: '2026-01-10T08:30:00.000Z',
      activity: 'course_exterieur',
      distanceKm: 5.0,
      durationSeconds: 1800, // 360 s/km (6'00"/km)
      avgSpeedKmh: 10.0,
      avgPaceFormatted: `6'00"/km`,
      caloriesKcal: 340,
      splits: [],
      routePoints: [],
      isManualMode: false,
    };

    const c2: CardioSessionRecord = {
      ...c1,
      dateISO: '2026-02-10',
      startedAt: '2026-02-10T08:00:00.000Z',
      endedAt: '2026-02-10T08:27:30.000Z',
      durationSeconds: 1650, // 330 s/km (5'30"/km -> 30s/km plus rapide)
      avgSpeedKmh: 10.9,
      avgPaceFormatted: `5'30"/km`,
    };

    const planned: SeancePlanifiee[] = [
      { dateISO: '2026-01-05', plannedTime: '18:30', programmeId: 'fb-a', programmeNom: 'FB', status: 'terminee' },
      { dateISO: '2026-01-10', plannedTime: '08:00', programmeId: 'cardio', programmeNom: 'Course', status: 'terminee' },
      { dateISO: '2026-02-05', plannedTime: '18:30', programmeId: 'fb-a', programmeNom: 'FB', status: 'terminee' },
      { dateISO: '2026-02-10', plannedTime: '08:00', programmeId: 'cardio', programmeNom: 'Course', status: 'terminee' },
      { dateISO: '2026-02-12', plannedTime: '18:30', programmeId: 'fb-a', programmeNom: 'FB', status: 'planifiee' },
    ];

    const progressed = computeProgressionMargin({
      profile: activeProfile,
      workouts: [w2, w1], // ordre inversé volontaire pour tester le tri
      cardioSessions: [c2, c1],
      plannedSessions: planned,
      weighIns: [
        { dateISO: '2026-01-01', poidsKg: 62 },
        { dateISO: '2026-02-10', poidsKg: 66.5 },
      ],
    });

    expect(progressed.hasActivity).toBe(true);
    expect(progressed.strength.delta1RMKg).toBe(14);
    expect(progressed.strength.delta1RMPct).toBe(20);
    expect(progressed.strength.deltaVolumeKg).toBe(600);
    expect(progressed.endurance.totalKm).toBe(10);
    expect(progressed.endurance.paceGainSecPerKm).toBe(30);
    expect(progressed.bodyGoal.progressPct).toBe(45);
    expect(progressed.bodyGoal.remainingKg).toBe(5.5);
    expect(progressed.regularity.regularityPct).toBe(80); // 4 / 5
  });

  // Helper géodésique : 1 degré de latitude ≈ 111 195 m
  const METERS_PER_DEG_LAT = 111195;
  const BASE_LAT = 48.8584;
  const BASE_LON = 2.2945;
  const METERS_PER_DEG_LON = METERS_PER_DEG_LAT * Math.cos((BASE_LAT * Math.PI) / 180);

  it('Scénario 26 : GPS Immobile avec bruit aléatoire ±6 m -> strictement 0.00 km', () => {
    const tracker = new PrecisionGpsTracker('course_exterieur', true);
    let t = 1_000_000;

    // 40 secondes immobile avec oscillations ±6 m autour du point fixe
    const offsetsMeters = [0, 5, -4, 6, -5, 3, -6, 4, -3, 5, -5, 2, -4, 6, -2];
    for (let i = 0; i < 40; i++) {
      const dx = offsetsMeters[i % offsetsMeters.length];
      const dy = offsetsMeters[(i + 5) % offsetsMeters.length];
      tracker.processPoint({
        lat: BASE_LAT + dy / METERS_PER_DEG_LAT,
        lon: BASE_LON + dx / METERS_PER_DEG_LON,
        accuracy: 10,
        timestampMs: t,
        speedMps: 0.1,
      });
      t += 1000;
    }

    expect(Math.round(tracker.getTotalDistanceKm() * 100) / 100).toBe(0);
  });

  it('Scénario 27 : GPS Saut à froid (Cold-Start) de 45 m + course réelle de 1000 m -> 0.98 à 1.02 km', () => {
    const tracker = new PrecisionGpsTracker('course_exterieur', true);
    let t = 2_000_000;

    // 2 premiers points à froid aberrants (saut de 45 m) -> doivent être ignorés
    tracker.processPoint({
      lat: BASE_LAT - 45 / METERS_PER_DEG_LAT,
      lon: BASE_LON,
      accuracy: 42,
      timestampMs: t,
      speedMps: 0,
    });
    t += 1000;
    tracker.processPoint({
      lat: BASE_LAT - 20 / METERS_PER_DEG_LAT,
      lon: BASE_LON,
      accuracy: 25,
      timestampMs: t,
      speedMps: 1.0,
    });
    t += 1000;

    // Verrouillage à x = 0 m puis course rectiligne exacte de 1000 m à 3.125 m/s (320 s)
    const speedMps = 3.125; // 11.25 km/h
    const totalSeconds = 320; // 320 * 3.125 = 1000 m exact
    for (let s = 0; s <= totalSeconds; s++) {
      const distM = s * speedMps;
      tracker.processPoint({
        lat: BASE_LAT + distM / METERS_PER_DEG_LAT,
        lon: BASE_LON,
        accuracy: 8,
        timestampMs: t + s * 1000,
        speedMps,
      });
    }

    const totalKm = tracker.getTotalDistanceKm();
    expect(totalKm).toBeGreaterThanOrEqual(0.98);
    expect(totalKm).toBeLessThanOrEqual(1.02);
  });

  it('Scénario 28 : GPS Trajectoire zig-zag avec bruit latéral ±4 m -> erreur < 2 % grâce à Kalman 2D', () => {
    const tracker = new PrecisionGpsTracker('course_exterieur', true);
    let t = 3_000_000;

    // 2 points de cold-start
    tracker.processPoint({ lat: BASE_LAT, lon: BASE_LON, accuracy: 12, timestampMs: t, speedMps: 3.0 });
    t += 1000;
    tracker.processPoint({ lat: BASE_LAT, lon: BASE_LON, accuracy: 10, timestampMs: t, speedMps: 3.0 });
    t += 1000;

    // 1000 m réels vers le nord à 3.333 m/s (300 s) avec bruit latéral alterné ±4 m
    const speedMps = 1000 / 300;
    for (let s = 0; s <= 300; s++) {
      const northM = s * speedMps;
      const lateralNoiseM = (s % 2 === 0 ? 1 : -1) * 4;
      tracker.processPoint({
        lat: BASE_LAT + northM / METERS_PER_DEG_LAT,
        lon: BASE_LON + lateralNoiseM / METERS_PER_DEG_LON,
        accuracy: 10,
        timestampMs: t + s * 1000,
        speedMps,
      });
    }

    const totalKm = tracker.getTotalDistanceKm();
    const errorPct = Math.abs(totalKm - 1.0) * 100;
    expect(errorPct).toBeLessThan(2);
  });

  it('Scénario 29 : GPS Auto-Pause de 30 s (chrono actif figé + 0 km pendant arrêt, reprise auto)', () => {
    const tracker = new PrecisionGpsTracker('course_exterieur', true);
    let t = 4_000_000;
    const speedMps = 3.0; // 3 m/s

    // 2 points cold-start
    tracker.processPoint({ lat: BASE_LAT, lon: BASE_LON, accuracy: 10, timestampMs: t, speedMps });
    t += 1000;
    tracker.processPoint({ lat: BASE_LAT, lon: BASE_LON, accuracy: 10, timestampMs: t, speedMps });
    t += 1000;

    // Phase 1 : course 30 s (90 m)
    let currentM = 0;
    for (let s = 0; s <= 30; s++) {
      currentM = s * speedMps;
      tracker.processPoint({
        lat: BASE_LAT + currentM / METERS_PER_DEG_LAT,
        lon: BASE_LON,
        accuracy: 8,
        timestampMs: t,
        speedMps,
      });
      t += 1000;
    }

    const distBeforePause = tracker.getTotalDistanceKm();
    const activeSecBeforePause = tracker.getActiveDurationSeconds();
    expect(distBeforePause).toBeGreaterThan(0.07);
    expect(activeSecBeforePause).toBeGreaterThanOrEqual(28);

    // Phase 2 : arrêt complet au feu rouge pendant 30 s (vitesse 0 m/s)
    let sawAutoPause = false;
    for (let s = 0; s < 30; s++) {
      const res = tracker.processPoint({
        lat: BASE_LAT + currentM / METERS_PER_DEG_LAT,
        lon: BASE_LON,
        accuracy: 8,
        timestampMs: t,
        speedMps: 0,
      });
      if (res.isAutoPaused) sawAutoPause = true;
      t += 1000;
    }

    expect(sawAutoPause).toBe(true);
    expect(tracker.getIsAutoPaused()).toBe(true);
    // Distance figée pendant l'arrêt
    expect(tracker.getTotalDistanceKm()).toBeCloseTo(distBeforePause, 4);
    // Le temps actif n'a augmenté que pendant les ~4 s avant déclenchement d'Auto-Pause (pas les 30 s)
    expect(tracker.getActiveDurationSeconds()).toBeLessThanOrEqual(
      activeSecBeforePause + 5
    );

    // Phase 3 : reprise de la course 20 s (60 m) -> doit sortir d'Auto-Pause automatiquement
    for (let s = 1; s <= 20; s++) {
      currentM += speedMps;
      tracker.processPoint({
        lat: BASE_LAT + currentM / METERS_PER_DEG_LAT,
        lon: BASE_LON,
        accuracy: 8,
        timestampMs: t,
        speedMps,
      });
      t += 1000;
    }

    expect(tracker.getIsAutoPaused()).toBe(false);
    expect(tracker.getTotalDistanceKm()).toBeGreaterThan(distBeforePause + 0.045);
  });
});

describe('REPZY — Authentification PIN 4 Chiffres & Détection Mode PWA Standalone', () => {
  it('Scénario 30 : Validation PIN à 4 chiffres, identifiant athlète déterministe et vérification stricte', () => {
    // Validation stricte du format PIN à 4 chiffres
    expect(isValidPin4('2026')).toBe(true);
    expect(isValidPin4('0000')).toBe(true);
    expect(isValidPin4('123')).toBe(false);
    expect(isValidPin4('12345')).toBe(false);
    expect(isValidPin4('12a4')).toBe(false);
    expect(sanitizePinInput('12ab3456')).toBe('1234');

    // Génération déterministe insensible à la casse et aux accents
    const key1 = generateAthleteKey('El Hadji Mor', 'Ndiaye', '2026');
    const key2 = generateAthleteKey('  él hadji mor ', 'NDIAYE', '2026');
    const keyDiffPin = generateAthleteKey('El Hadji Mor', 'Ndiaye', '9999');
    expect(key1).toBe(key2);
    expect(key1).not.toBe(keyDiffPin);
    expect(key1.startsWith('repzy_')).toBe(true);

    // Création initiale sans profil existant -> acceptée
    const firstLogin = verifyAthleteCredentials(null, 'El Hadji Mor', 'Ndiaye', '2026');
    expect(firstLogin.ok).toBe(true);
    expect(firstLogin.athleteKey).toBe(key1);

    // Profil enregistré protégé par PIN
    const stored: ProfilUtilisateur = {
      ...createDefaultProfile('El Hadji Mor Ndiaye'),
      prenom: 'El Hadji Mor',
      nomFamille: 'Ndiaye',
      pinCode: '2026',
      athleteKey: key1,
    };

    // Connexion valide
    const okLogin = verifyAthleteCredentials(stored, 'el hadji mor', 'ndiaye', '2026');
    expect(okLogin.ok).toBe(true);

    // Mauvais PIN -> rejeté avec message clair
    const wrongPin = verifyAthleteCredentials(stored, 'El Hadji Mor', 'Ndiaye', '1111');
    expect(wrongPin.ok).toBe(false);
    expect(wrongPin.error).toContain('incorrect');

    // Mauvais nom -> rejeté
    const wrongName = verifyAthleteCredentials(stored, 'Autre', 'Ndiaye', '2026');
    expect(wrongName.ok).toBe(false);
  });

  it('Scénario 31 : Détection du mode PWA standalone (Android/Desktop matchMedia & iOS navigator.standalone)', () => {
    // 1. Navigateur classique -> false
    const webWin = {
      matchMedia: () => ({ matches: false }) as unknown as MediaQueryList,
      navigator: { standalone: false } as unknown as Navigator,
    };
    expect(detectStandalonePWA(webWin)).toBe(false);

    // 2. PWA installée via display-mode: standalone (Android / Desktop) -> true
    const androidPwaWin = {
      matchMedia: (query: string) =>
        ({ matches: query === '(display-mode: standalone)' }) as unknown as MediaQueryList,
      navigator: {} as unknown as Navigator,
    };
    expect(detectStandalonePWA(androidPwaWin)).toBe(true);

    // 3. PWA installée sur iPhone Safari (navigator.standalone === true) -> true
    const iosPwaWin = {
      matchMedia: () => ({ matches: false }) as unknown as MediaQueryList,
      navigator: { standalone: true } as unknown as Navigator,
    };
    expect(detectStandalonePWA(iosPwaWin)).toBe(true);

    // 4. Environnement SSR / null -> false
    expect(detectStandalonePWA(null)).toBe(false);
  });
});

describe('REPZY — Courbe de Progression & Verdict Honnête du Coach (App & PDF)', () => {
  const makeWorkout = (
    dateISO: string,
    volumeTotalKg: number,
    avg1RM: number
  ): SeanceEnregistree => ({
    dateISO,
    horodatageISO: `${dateISO}T19:00:00.000Z`,
    dureeMinutes: 50,
    programmeId: 'fb',
    programmeNom: 'Full Body',
    volumeTotalKg,
    exercices: [
      {
        exerciceId: 'bench',
        nom: 'Développé couché',
        groupeMusculaire: 'Pectoraux',
        zoneCorps: 'haut',
        seriesPrevues: 3,
        series: [],
        meilleur1RM: avg1RM,
        surchargeSuggereeKg: 65,
      },
    ],
  });

  it('Scénario 32 : Calcul des points de courbe de progression (état vide, hausse et baisse)', () => {
    // 1. État vierge / < 2 séances -> pas de données fictives
    const emptySeries = buildProgressionChartSeries('volume', [], []);
    expect(emptySeries.hasEnoughData).toBe(false);
    expect(emptySeries.points).toHaveLength(0);
    expect(emptySeries.deltaPct).toBe(0);

    const singleSeries = buildProgressionChartSeries(
      'volume',
      [makeWorkout('2026-03-01', 2000, 70)],
      []
    );
    expect(singleSeries.hasEnoughData).toBe(false);

    // 2. Tendance haussière (+25 %)
    const upSeries = buildProgressionChartSeries(
      'volume',
      [
        makeWorkout('2026-03-01', 2000, 70),
        makeWorkout('2026-03-08', 2250, 74),
        makeWorkout('2026-03-15', 2500, 78),
      ],
      []
    );
    expect(upSeries.hasEnoughData).toBe(true);
    expect(upSeries.trend).toBe('up');
    expect(upSeries.deltaPct).toBe(25);
    expect(upSeries.trendBadge).toContain('+25 %');

    // 3. Tendance baissière (-20 %)
    const downSeries = buildProgressionChartSeries(
      'volume',
      [
        makeWorkout('2026-03-01', 2500, 80),
        makeWorkout('2026-03-15', 2000, 72),
      ],
      []
    );
    expect(downSeries.hasEnoughData).toBe(true);
    expect(downSeries.trend).toBe('down');
    expect(downSeries.deltaPct).toBe(-20);
    expect(downSeries.trendBadge).toContain('-20 %');
  });

  it('Scénario 33 : Sélection automatique du verdict coach (félicitations en hausse vs honnête en baisse vs référence)', () => {
    const upSeries = buildProgressionChartSeries(
      'volume',
      [
        makeWorkout('2026-03-01', 2000, 70),
        makeWorkout('2026-03-15', 2400, 76),
      ],
      []
    );
    const upVerdict = buildHonestCoachVerdict({
      athleteFirstName: 'El Hadji Mor',
      series: upSeries,
    });
    expect(upVerdict.tone).toBe('positive');
    expect(upVerdict.deltaPct).toBe(20);
    expect(upVerdict.message).toContain('Félicitations El Hadji Mor');
    expect(upVerdict.message).toContain('+20 %');

    const downSeries = buildProgressionChartSeries(
      'volume',
      [
        makeWorkout('2026-03-01', 2500, 80),
        makeWorkout('2026-03-15', 2000, 72),
      ],
      []
    );
    const downVerdict = buildHonestCoachVerdict({
      athleteFirstName: 'El Hadji Mor',
      series: downSeries,
    });
    expect(downVerdict.tone).toBe('negative');
    expect(downVerdict.deltaPct).toBe(-20);
    expect(downVerdict.message).toContain('Bilan honnête, El Hadji Mor');
    expect(downVerdict.message).toContain('-20 %');

    const emptySeries = buildProgressionChartSeries('volume', [], []);
    const neutralVerdict = buildHonestCoachVerdict({
      athleteFirstName: 'El Hadji Mor',
      series: emptySeries,
    });
    expect(neutralVerdict.tone).toBe('neutral');
    expect(neutralVerdict.deltaPct).toBe(0);
    expect(neutralVerdict.message).toContain('Point de référence');
  });
});

describe('REPZY — Bibliothèque Complète, Mode Multi-Muscles & Score Hebdomadaire (/100)', () => {
  it('Scénario 34 : Intégrité de exerciseLibrary.ts (9 sous-parties musculaires, consignes & morphologie)', () => {
    expect(MUSCLE_GROUPS).toHaveLength(9);
    expect(EXERCISE_LIBRARY.length).toBeGreaterThanOrEqual(50);

    const expectedGroups = [
      'Pectoraux',
      'Dos',
      'Épaules',
      'Biceps',
      'Triceps',
      'Abdominaux & Gainage',
      'Quadriceps',
      'Ischio-jambiers & Fessiers',
      'Mollets',
    ] as const;

    for (const g of expectedGroups) {
      const list = getExercisesByMuscleGroup(g);
      expect(list.length).toBeGreaterThanOrEqual(3);
      for (const ex of list) {
        expect(ex.id.length).toBeGreaterThan(3);
        expect(ex.name.length).toBeGreaterThan(2);
        expect(ex.instructions.length).toBeGreaterThanOrEqual(2);
        expect(ex.targetDetail.length).toBeGreaterThan(5);
      }
    }

    // Adaptation morphologique : Ectomorphe repos >= 120s vs Endomorphe repos <= 60s
    const bench = EXERCISE_LIBRARY.find(
      (e) => e.id === 'pec-developpe-couche-barre'
    )!;
    const ecto = adaptExerciseToMorphology(bench, 'ectomorphe');
    const endo = adaptExerciseToMorphology(bench, 'endomorphe');
    expect(ecto.restSeconds).toBeGreaterThanOrEqual(120);
    expect(endo.restSeconds).toBeLessThanOrEqual(60);
    expect(endo.reps).toBeGreaterThanOrEqual(ecto.reps);
  });

  it('Scénario 35 : Séance multi-muscles (Pectoraux + Quadriceps + Abdominaux) sauvegardée le même jour', () => {
    const multiMuscleWorkout: SeanceEnregistree = {
      dateISO: '2026-03-09',
      horodatageISO: '2026-03-09T19:15:00.000Z',
      startedAt: '2026-03-09T18:15:00.000Z',
      endedAt: '2026-03-09T19:15:00.000Z',
      durationSeconds: 3600,
      dureeMinutes: 60,
      programmeId: 'seance-libre',
      programmeNom: 'Séance Libre · Pectoraux + Quadriceps + Abdominaux & Gainage',
      volumeTotalKg: 3840,
      disciplineRatePct: 100,
      musclesWorked: ['Pectoraux', 'Quadriceps', 'Abdominaux & Gainage'],
      exercices: [
        {
          exerciceId: 'pec-developpe-couche-barre',
          nom: 'Développé couché barre',
          groupeMusculaire: 'Pectoraux',
          zoneCorps: 'haut',
          seriesPrevues: 4,
          meilleur1RM: 76,
          surchargeSuggereeKg: 62.5,
          series: Array.from({ length: 4 }, () => ({
            repsPrevues: 8,
            repsRealisees: 8,
            chargeKg: 60,
            validee: true,
            plannedReps: 8,
            plannedWeight: 60,
            completedReps: 8,
            completedWeight: 60,
          })),
        },
        {
          exerciceId: 'quad-squat-barre',
          nom: 'Squat barre libre',
          groupeMusculaire: 'Quadriceps',
          zoneCorps: 'bas',
          seriesPrevues: 4,
          meilleur1RM: 89,
          surchargeSuggereeKg: 75,
          series: Array.from({ length: 4 }, () => ({
            repsPrevues: 8,
            repsRealisees: 8,
            chargeKg: 70,
            validee: true,
            plannedReps: 8,
            plannedWeight: 70,
            completedReps: 8,
            completedWeight: 70,
          })),
        },
        {
          exerciceId: 'abdo-crunch',
          nom: 'Crunch au sol / poulie haute',
          groupeMusculaire: 'Abdominaux & Gainage',
          zoneCorps: 'haut',
          seriesPrevues: 3,
          meilleur1RM: 0,
          surchargeSuggereeKg: 0,
          series: Array.from({ length: 3 }, () => ({
            repsPrevues: 20,
            repsRealisees: 20,
            chargeKg: 0,
            validee: true,
            plannedReps: 20,
            plannedWeight: 0,
            completedReps: 20,
            completedWeight: 0,
          })),
        },
      ],
    };

    expect(multiMuscleWorkout.musclesWorked).toEqual([
      'Pectoraux',
      'Quadriceps',
      'Abdominaux & Gainage',
    ]);
    expect(multiMuscleWorkout.exercices).toHaveLength(3);

    const score = calculateWeeklyScore({
      weekStartISO: '2026-03-09',
      workouts: [multiMuscleWorkout],
      cardioSessions: [],
      weeklyTargetSessions: 3,
    });

    // Les 3 zones (haut, bas, abdos) sont couvertes dans la même séance !
    expect(score.zonesWorked.upper).toBe(true);
    expect(score.zonesWorked.lower).toBe(true);
    expect(score.zonesWorked.coreOrCardio).toBe(true);
    expect(score.muscleBreakdown.map((m) => m.label)).toContain('Pectoraux');
    expect(score.muscleBreakdown.map((m) => m.label)).toContain('Quadriceps');
  });

  it('Scénario 36 : Score Hebdomadaire (/100) — strictement 0/100 si vide et proportionnel si séances multi-muscles', () => {
    // 1. Semaine vide -> strictement 0 / 100
    const emptyScore = calculateWeeklyScore({
      weekStartISO: '2026-03-09',
      workouts: [],
      cardioSessions: [],
    });
    expect(emptyScore.score).toBe(0);
    expect(emptyScore.regularityPoints).toBe(0);
    expect(emptyScore.volumeIntensityPoints).toBe(0);
    expect(emptyScore.muscleBalancePoints).toBe(0);
    expect(emptyScore.muscleBreakdown).toHaveLength(0);

    // 2. Semaine complète équilibrée (3 séances multi-muscles + 1 sortie cardio 5 km) -> score élevé (>= 80 / 100)
    const makeDayWorkout = (
      dateISO: string,
      group: string,
      zoneCorps: 'haut' | 'bas'
    ): SeanceEnregistree => ({
      dateISO,
      horodatageISO: `${dateISO}T19:00:00.000Z`,
      dureeMinutes: 50,
      programmeId: 'seance-libre',
      programmeNom: `Séance Libre · ${group}`,
      volumeTotalKg: 2400,
      exercices: [
        {
          exerciceId: `ex-${group}`,
          nom: `Exercice ${group}`,
          groupeMusculaire: group,
          zoneCorps,
          seriesPrevues: 8,
          meilleur1RM: 80,
          surchargeSuggereeKg: 65,
          series: Array.from({ length: 8 }, () => ({
            repsPrevues: 10,
            repsRealisees: 10,
            chargeKg: 60,
            validee: true,
            plannedReps: 10,
            plannedWeight: 60,
            completedReps: 10,
            completedWeight: 60,
          })),
        },
      ],
    });

    const fullScore = calculateWeeklyScore({
      weekStartISO: '2026-03-09',
      workouts: [
        makeDayWorkout('2026-03-09', 'Pectoraux', 'haut'),
        makeDayWorkout('2026-03-11', 'Dos', 'haut'),
        makeDayWorkout('2026-03-13', 'Quadriceps', 'bas'),
      ],
      cardioSessions: [
        {
          dateISO: '2026-03-14',
          startedAt: '2026-03-14T09:00:00.000Z',
          endedAt: '2026-03-14T09:28:00.000Z',
          activity: 'course_exterieur',
          distanceKm: 5.2,
          durationSeconds: 1680,
          avgSpeedKmh: 11.1,
          avgPaceFormatted: `5'23"/km`,
          caloriesKcal: 360,
          splits: [],
          routePoints: [],
          isManualMode: false,
        },
      ],
      weeklyTargetSessions: 3,
    });

    expect(fullScore.score).toBeGreaterThanOrEqual(90);
    expect(fullScore.score).toBeLessThanOrEqual(100);
    expect(fullScore.regularityPoints).toBe(40);
    expect(fullScore.muscleBalancePoints).toBe(25);
    expect(fullScore.appreciation).toBe('Performance Élite');
  });
});

