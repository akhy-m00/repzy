/**
 * REPZY — Générateur de Programmes Pré-calibrés par Morphologie
 * -------------------------------------------------------------
 * Génère un programme complet et structuré selon :
 *  - la morphologie (`ectomorphe`, `mesomorphe`, `endomorphe`)
 *  - l'objectif (`prise_de_masse`, `perte_de_gras`, `force`, `maintien`)
 *  - la fréquence hebdomadaire (`3`, `4` ou `5` jours/semaine)
 */

import {
  getTrainingRecommendations,
  type Morphologie,
  type ObjectifSportif,
  type ZoneCorps,
} from './fitnessEngine';

export type FrequenceSemaine = 3 | 4 | 5;

export interface ExerciceProgramme {
  id: string;
  nom: string;
  groupeMusculaire: string;
  zoneCorps: ZoneCorps;
  series: number;
  repsMin: number;
  repsMax: number;
  repsCible: number;
  reposSecondes: number;
  chargeInitialeKg: number;
  utiliseBarre: boolean;
  consigneTempo: string;
}

export interface JourProgramme {
  jourIndex: number; // 0 = Lundi .. 6 = Dimanche
  jourNom: string;
  seanceId: string;
  titre: string;
  focus: string;
  heureSuggerer: string;
  exercices: ExerciceProgramme[];
}

export interface ProgrammeAdapte {
  id: string;
  nom: string;
  splitLabel: string;
  morphologie: Morphologie;
  objectif: ObjectifSportif;
  frequenceJours: FrequenceSemaine;
  repsMin: number;
  repsMax: number;
  reposSecondes: number;
  consigneGlobale: string;
  jours: JourProgramme[];
}

interface ExerciseSpec {
  id: string;
  nom: string;
  groupeMusculaire: string;
  zoneCorps: ZoneCorps;
  chargeInitialeKg: number;
  utiliseBarre: boolean;
  series?: number;
  consigneTempo?: string;
}

function buildExercises(
  specs: ExerciseSpec[],
  morphologie: Morphologie,
  objectif: ObjectifSportif
): ExerciceProgramme[] {
  const rec = getTrainingRecommendations(morphologie);
  const repsMin = objectif === 'force' ? Math.max(4, rec.repsMin - 2) : rec.repsMin;
  const repsMax = objectif === 'force' ? Math.max(6, rec.repsMax - 2) : rec.repsMax;
  const repsCible = Math.round((repsMin + repsMax) / 2);
  const defaultSeries =
    morphologie === 'ectomorphe' ? 4 : morphologie === 'mesomorphe' ? 4 : 3;
  const defaultTempo =
    morphologie === 'ectomorphe'
      ? 'Tempo 3-1-1 · récupération complète'
      : morphologie === 'mesomorphe'
        ? 'Tempo 2-0-1 · tension continue'
        : 'Tempo dynamique · enchaînement maîtrisé';

  return specs.map((spec) => ({
    id: spec.id,
    nom: spec.nom,
    groupeMusculaire: spec.groupeMusculaire,
    zoneCorps: spec.zoneCorps,
    series: spec.series ?? defaultSeries,
    repsMin,
    repsMax,
    repsCible,
    reposSecondes: rec.reposSecondes,
    chargeInitialeKg: spec.chargeInitialeKg,
    utiliseBarre: spec.utiliseBarre,
    consigneTempo: spec.consigneTempo ?? defaultTempo,
  }));
}

/**
 * Génère un programme complet pré-calibré par morphologie, objectif et fréquence.
 */
export function generateAdaptedProgram(
  morphologie: Morphologie,
  objectif: ObjectifSportif,
  frequenceJours: FrequenceSemaine
): ProgrammeAdapte {
  const rec = getTrainingRecommendations(morphologie);
  const repsMin = objectif === 'force' ? Math.max(4, rec.repsMin - 2) : rec.repsMin;
  const repsMax = objectif === 'force' ? Math.max(6, rec.repsMax - 2) : rec.repsMax;

  // ==========================================================================
  // 1. ECTOMORPHE — Polyarticulaire lourd, volume modéré (4-5 ex), 6-10 reps, 150s
  // ==========================================================================
  if (morphologie === 'ectomorphe') {
    if (frequenceJours === 3) {
      return {
        id: `ecto-fb-3-${objectif}`,
        nom: 'Full Body Force & Masse (Ectomorphe)',
        splitLabel: 'Full Body Force & Masse · 3 jours',
        morphologie,
        objectif,
        frequenceJours,
        repsMin,
        repsMax,
        reposSecondes: rec.reposSecondes,
        consigneGlobale:
          'Priorité absolue aux polyarticulaires lourds (4 à 5 exercices max), repos complet de 150 s et tempo contrôlé pour maximiser l’anabolisme sans brûler d’énergie inutile.',
        jours: [
          {
            jourIndex: 0,
            jourNom: 'Lundi',
            seanceId: 'ecto-fb-a',
            titre: 'Full Body A — Force & Base',
            focus: 'Squat, Poussée horizontale & Tirage',
            heureSuggerer: '18:30',
            exercices: buildExercises(
              [
                { id: 'squat-barre', nom: 'Squat barre libre', groupeMusculaire: 'Quadriceps & Fessiers', zoneCorps: 'bas', chargeInitialeKg: 60, utiliseBarre: true },
                { id: 'developpe-couche', nom: 'Développé couché barre', groupeMusculaire: 'Pectoraux & Triceps', zoneCorps: 'haut', chargeInitialeKg: 50, utiliseBarre: true },
                { id: 'rowing-barre', nom: 'Rowing barre buste penché', groupeMusculaire: 'Dos & Biceps', zoneCorps: 'haut', chargeInitialeKg: 45, utiliseBarre: true },
                { id: 'developpe-militaire', nom: 'Développé militaire barre', groupeMusculaire: 'Épaules', zoneCorps: 'haut', chargeInitialeKg: 35, utiliseBarre: true, series: 3 },
              ],
              morphologie,
              objectif
            ),
          },
          {
            jourIndex: 2,
            jourNom: 'Mercredi',
            seanceId: 'ecto-fb-b',
            titre: 'Full Body B — Chaîne Postérieure',
            focus: 'Soulevé de terre roumain, Tractions & Dips',
            heureSuggerer: '18:30',
            exercices: buildExercises(
              [
                { id: 'souleve-terre-roumain', nom: 'Soulevé de terre roumain', groupeMusculaire: 'Ischio-jambiers & Dos', zoneCorps: 'bas', chargeInitialeKg: 70, utiliseBarre: true },
                { id: 'tractions-lestees', nom: 'Tractions pronation', groupeMusculaire: 'Grand dorsal & Biceps', zoneCorps: 'haut', chargeInitialeKg: 0, utiliseBarre: false },
                { id: 'dips-lestes', nom: 'Dips barres parallèles', groupeMusculaire: 'Pectoraux & Triceps', zoneCorps: 'haut', chargeInitialeKg: 0, utiliseBarre: false },
                { id: 'appui-avant-leste', nom: 'Appui avant lesté (Pompes)', groupeMusculaire: 'Pectoraux & Gainage', zoneCorps: 'haut', chargeInitialeKg: 10, utiliseBarre: false, series: 3 },
              ],
              morphologie,
              objectif
            ),
          },
          {
            jourIndex: 4,
            jourNom: 'Vendredi',
            seanceId: 'ecto-fb-c',
            titre: 'Full Body C — Puissance & Surcharge',
            focus: 'Polyarticulaires lourds complets',
            heureSuggerer: '18:00',
            exercices: buildExercises(
              [
                { id: 'squat-barre', nom: 'Squat barre libre', groupeMusculaire: 'Quadriceps & Fessiers', zoneCorps: 'bas', chargeInitialeKg: 62.5, utiliseBarre: true },
                { id: 'developpe-incline-barre', nom: 'Développé incliné barre', groupeMusculaire: 'Haut des pectoraux', zoneCorps: 'haut', chargeInitialeKg: 45, utiliseBarre: true },
                { id: 'rowing-barre', nom: 'Rowing barre buste penché', groupeMusculaire: 'Épaisseur du dos', zoneCorps: 'haut', chargeInitialeKg: 47.5, utiliseBarre: true },
                { id: 'fentes-barre', nom: 'Fentes arrière barre', groupeMusculaire: 'Jambes & Stabilité', zoneCorps: 'bas', chargeInitialeKg: 40, utiliseBarre: true, series: 3 },
                { id: 'curl-barre', nom: 'Curl biceps barre droite', groupeMusculaire: 'Biceps', zoneCorps: 'haut', chargeInitialeKg: 25, utiliseBarre: true, series: 3 },
              ],
              morphologie,
              objectif
            ),
          },
        ],
      };
    }

    // 4 ou 5 jours -> Upper / Lower Masse (+ Rappel Force si 5j)
    const upperLowerDays: JourProgramme[] = [
      {
        jourIndex: 0,
        jourNom: 'Lundi',
        seanceId: 'ecto-ul-upper-a',
        titre: 'Upper A — Force Poussée / Tirage',
        focus: 'Développé couché, Rowing barre, Militaire',
        heureSuggerer: '18:30',
        exercices: buildExercises(
          [
            { id: 'developpe-couche', nom: 'Développé couché barre', groupeMusculaire: 'Pectoraux', zoneCorps: 'haut', chargeInitialeKg: 55, utiliseBarre: true },
            { id: 'rowing-barre', nom: 'Rowing barre buste penché', groupeMusculaire: 'Dos', zoneCorps: 'haut', chargeInitialeKg: 50, utiliseBarre: true },
            { id: 'developpe-militaire', nom: 'Développé militaire barre', groupeMusculaire: 'Épaules', zoneCorps: 'haut', chargeInitialeKg: 35, utiliseBarre: true },
            { id: 'tractions-lestees', nom: 'Tractions pronation', groupeMusculaire: 'Dorsaux', zoneCorps: 'haut', chargeInitialeKg: 0, utiliseBarre: false },
          ],
          morphologie,
          objectif
        ),
      },
      {
        jourIndex: 1,
        jourNom: 'Mardi',
        seanceId: 'ecto-ul-lower-a',
        titre: 'Lower A — Squat & Puissance',
        focus: 'Squat lourd & chaîne postérieure',
        heureSuggerer: '18:30',
        exercices: buildExercises(
          [
            { id: 'squat-barre', nom: 'Squat barre libre', groupeMusculaire: 'Quadriceps & Fessiers', zoneCorps: 'bas', chargeInitialeKg: 65, utiliseBarre: true },
            { id: 'souleve-terre-roumain', nom: 'Soulevé de terre roumain', groupeMusculaire: 'Ischio-jambiers', zoneCorps: 'bas', chargeInitialeKg: 70, utiliseBarre: true },
            { id: 'presse-cuisses', nom: 'Presse à cuisses', groupeMusculaire: 'Quadriceps', zoneCorps: 'bas', chargeInitialeKg: 110, utiliseBarre: false, series: 3 },
            { id: 'mollets-debout', nom: 'Mollets debout', groupeMusculaire: 'Mollets', zoneCorps: 'bas', chargeInitialeKg: 40, utiliseBarre: false, series: 3 },
          ],
          morphologie,
          objectif
        ),
      },
      {
        jourIndex: 3,
        jourNom: 'Jeudi',
        seanceId: 'ecto-ul-upper-b',
        titre: 'Upper B — Masse & Bras',
        focus: 'Incliné, Dips, Tractions & Appui avant',
        heureSuggerer: '18:30',
        exercices: buildExercises(
          [
            { id: 'developpe-incline-barre', nom: 'Développé incliné barre', groupeMusculaire: 'Haut des pectoraux', zoneCorps: 'haut', chargeInitialeKg: 47.5, utiliseBarre: true },
            { id: 'tractions-lestees', nom: 'Tractions supination', groupeMusculaire: 'Dos & Biceps', zoneCorps: 'haut', chargeInitialeKg: 0, utiliseBarre: false },
            { id: 'dips-lestes', nom: 'Dips lestés', groupeMusculaire: 'Pectoraux & Triceps', zoneCorps: 'haut', chargeInitialeKg: 5, utiliseBarre: false },
            { id: 'appui-avant-leste', nom: 'Appui avant lesté (Pompes)', groupeMusculaire: 'Pectoraux & Core', zoneCorps: 'haut', chargeInitialeKg: 10, utiliseBarre: false, series: 3 },
            { id: 'curl-barre', nom: 'Curl barre EZ', groupeMusculaire: 'Biceps', zoneCorps: 'haut', chargeInitialeKg: 27.5, utiliseBarre: true, series: 3 },
          ],
          morphologie,
          objectif
        ),
      },
      {
        jourIndex: 4,
        jourNom: 'Vendredi',
        seanceId: 'ecto-ul-lower-b',
        titre: 'Lower B — Soulevé & Équilibre',
        focus: 'Chaîne postérieure & unilatéral',
        heureSuggerer: '18:00',
        exercices: buildExercises(
          [
            { id: 'souleve-terre-roumain', nom: 'Soulevé de terre roumain', groupeMusculaire: 'Chaîne postérieure', zoneCorps: 'bas', chargeInitialeKg: 75, utiliseBarre: true },
            { id: 'front-squat', nom: 'Front Squat barre', groupeMusculaire: 'Quadriceps', zoneCorps: 'bas', chargeInitialeKg: 50, utiliseBarre: true },
            { id: 'fentes-bulgares', nom: 'Fentes bulgares haltères', groupeMusculaire: 'Fessiers & Quads', zoneCorps: 'bas', chargeInitialeKg: 24, utiliseBarre: false, series: 3 },
            { id: 'mollets-assis', nom: 'Mollets assis', groupeMusculaire: 'Soléaires', zoneCorps: 'bas', chargeInitialeKg: 35, utiliseBarre: false, series: 3 },
          ],
          morphologie,
          objectif
        ),
      },
    ];

    if (frequenceJours === 5) {
      upperLowerDays.push({
        jourIndex: 5,
        jourNom: 'Samedi',
        seanceId: 'ecto-ul-rappel',
        titre: 'Rappel Points Faibles & Core',
        focus: 'Épaules, Bras & Gainage lourd',
        heureSuggerer: '11:00',
        exercices: buildExercises(
          [
            { id: 'developpe-militaire', nom: 'Développé militaire barre', groupeMusculaire: 'Épaules', zoneCorps: 'haut', chargeInitialeKg: 37.5, utiliseBarre: true },
            { id: 'rowing-barre', nom: 'Rowing Pendlay barre', groupeMusculaire: 'Haut du dos', zoneCorps: 'haut', chargeInitialeKg: 50, utiliseBarre: true },
            { id: 'dips-lestes', nom: 'Dips barres parallèles', groupeMusculaire: 'Triceps & Pecs', zoneCorps: 'haut', chargeInitialeKg: 0, utiliseBarre: false, series: 3 },
            { id: 'curl-barre', nom: 'Curl barre droite', groupeMusculaire: 'Biceps', zoneCorps: 'haut', chargeInitialeKg: 27.5, utiliseBarre: true, series: 3 },
          ],
          morphologie,
          objectif
        ),
      });
    }

    return {
      id: `ecto-ul-${frequenceJours}-${objectif}`,
      nom: `Upper / Lower Masse (Ectomorphe · ${frequenceJours}j)`,
      splitLabel: `Upper / Lower Masse · ${frequenceJours} jours`,
      morphologie,
      objectif,
      frequenceJours,
      repsMin,
      repsMax,
      reposSecondes: rec.reposSecondes,
      consigneGlobale:
        'Répartition Haut/Bas optimisée pour la récupération nerveuse : 4 à 5 mouvements lourds par séance, 6–10 reps et 150 s de repos.',
      jours: upperLowerDays,
    };
  }

  // ==========================================================================
  // 2. MÉSOMORPHE — Polyarticulaires + Isolation (5-6 ex), 8-12 reps, 90s
  // ==========================================================================
  if (morphologie === 'mesomorphe') {
    if (frequenceJours === 4) {
      return {
        id: `meso-ul-4-${objectif}`,
        nom: 'Upper / Lower Hypertrophie (Mésomorphe)',
        splitLabel: 'Upper / Lower Hypertrophie · 4 jours',
        morphologie,
        objectif,
        frequenceJours,
        repsMin,
        repsMax,
        reposSecondes: rec.reposSecondes,
        consigneGlobale:
          'Combinaison équilibrée de mouvements polyarticulaires et d’isolation ciblée (5 à 6 exercices), fourchette 8–12 reps et 90 s de repos.',
        jours: [
          {
            jourIndex: 0,
            jourNom: 'Lundi',
            seanceId: 'meso-ul-upper-a',
            titre: 'Upper A — Pecs, Dos & Épaules',
            focus: 'Hypertrophie complète haut du corps',
            heureSuggerer: '18:30',
            exercices: buildExercises(
              [
                { id: 'developpe-couche', nom: 'Développé couché barre', groupeMusculaire: 'Pectoraux', zoneCorps: 'haut', chargeInitialeKg: 60, utiliseBarre: true },
                { id: 'rowing-barre', nom: 'Rowing barre buste penché', groupeMusculaire: 'Dos', zoneCorps: 'haut', chargeInitialeKg: 55, utiliseBarre: true },
                { id: 'developpe-incline', nom: 'Développé incliné haltères', groupeMusculaire: 'Haut des pecs', zoneCorps: 'haut', chargeInitialeKg: 36, utiliseBarre: false },
                { id: 'elevations-laterales', nom: 'Élévations latérales haltères', groupeMusculaire: 'Deltoïdes latéraux', zoneCorps: 'haut', chargeInitialeKg: 14, utiliseBarre: false, series: 3 },
                { id: 'extensions-triceps', nom: 'Extensions triceps poulie', groupeMusculaire: 'Triceps', zoneCorps: 'haut', chargeInitialeKg: 25, utiliseBarre: false, series: 3 },
              ],
              morphologie,
              objectif
            ),
          },
          {
            jourIndex: 1,
            jourNom: 'Mardi',
            seanceId: 'meso-ul-lower-a',
            titre: 'Lower A — Quadriceps & Ischios',
            focus: 'Squat, Presse & Leg Curl',
            heureSuggerer: '18:30',
            exercices: buildExercises(
              [
                { id: 'squat-barre', nom: 'Squat barre libre', groupeMusculaire: 'Quadriceps', zoneCorps: 'bas', chargeInitialeKg: 75, utiliseBarre: true },
                { id: 'souleve-terre-roumain', nom: 'Soulevé de terre roumain', groupeMusculaire: 'Ischio-jambiers', zoneCorps: 'bas', chargeInitialeKg: 75, utiliseBarre: true },
                { id: 'presse-cuisses', nom: 'Presse à cuisses inclinée', groupeMusculaire: 'Quadriceps', zoneCorps: 'bas', chargeInitialeKg: 130, utiliseBarre: false },
                { id: 'leg-curl', nom: 'Leg curl couché', groupeMusculaire: 'Ischio-jambiers', zoneCorps: 'bas', chargeInitialeKg: 40, utiliseBarre: false, series: 3 },
                { id: 'mollets-debout', nom: 'Extensions mollets debout', groupeMusculaire: 'Mollets', zoneCorps: 'bas', chargeInitialeKg: 45, utiliseBarre: false, series: 3 },
              ],
              morphologie,
              objectif
            ),
          },
          {
            jourIndex: 3,
            jourNom: 'Jeudi',
            seanceId: 'meso-ul-upper-b',
            titre: 'Upper B — Dos, Épaules & Bras',
            focus: 'Tirages, Militaire & Isolation bras',
            heureSuggerer: '18:30',
            exercices: buildExercises(
              [
                { id: 'tractions-lestees', nom: 'Tirage vertical poulie haute', groupeMusculaire: 'Grand dorsal', zoneCorps: 'haut', chargeInitialeKg: 60, utiliseBarre: false },
                { id: 'developpe-militaire', nom: 'Développé militaire barre', groupeMusculaire: 'Épaules', zoneCorps: 'haut', chargeInitialeKg: 40, utiliseBarre: true },
                { id: 'ecartes-poulie', nom: 'Écartés poulie vis-à-vis', groupeMusculaire: 'Pectoraux', zoneCorps: 'haut', chargeInitialeKg: 20, utiliseBarre: false, series: 3 },
                { id: 'curl-incline', nom: 'Curl incliné haltères', groupeMusculaire: 'Biceps', zoneCorps: 'haut', chargeInitialeKg: 16, utiliseBarre: false, series: 3 },
                { id: 'extensions-triceps', nom: 'Barre au front EZ', groupeMusculaire: 'Triceps', zoneCorps: 'haut', chargeInitialeKg: 25, utiliseBarre: true, series: 3 },
              ],
              morphologie,
              objectif
            ),
          },
          {
            jourIndex: 4,
            jourNom: 'Vendredi',
            seanceId: 'meso-ul-lower-b',
            titre: 'Lower B — Chaîne Postérieure',
            focus: 'Hip Thrust, Fentes & Isolation',
            heureSuggerer: '18:00',
            exercices: buildExercises(
              [
                { id: 'hip-thrust-barre', nom: 'Hip Thrust barre', groupeMusculaire: 'Fessiers', zoneCorps: 'bas', chargeInitialeKg: 90, utiliseBarre: true },
                { id: 'fentes-bulgares', nom: 'Fentes bulgares haltères', groupeMusculaire: 'Quadriceps & Fessiers', zoneCorps: 'bas', chargeInitialeKg: 28, utiliseBarre: false },
                { id: 'leg-extension', nom: 'Leg extension', groupeMusculaire: 'Quadriceps', zoneCorps: 'bas', chargeInitialeKg: 45, utiliseBarre: false, series: 3 },
                { id: 'leg-curl', nom: 'Leg curl assis', groupeMusculaire: 'Ischio-jambiers', zoneCorps: 'bas', chargeInitialeKg: 42.5, utiliseBarre: false, series: 3 },
                { id: 'mollets-assis', nom: 'Mollets assis', groupeMusculaire: 'Mollets', zoneCorps: 'bas', chargeInitialeKg: 40, utiliseBarre: false, series: 3 },
              ],
              morphologie,
              objectif
            ),
          },
        ],
      };
    }

    // 3 ou 5 jours -> Push / Pull / Legs
    const pplDays: JourProgramme[] = [
      {
        jourIndex: 0,
        jourNom: 'Lundi',
        seanceId: 'meso-ppl-push',
        titre: 'Push — Pectoraux, Épaules & Triceps',
        focus: 'Poussée lourde + isolation latérale & triceps',
        heureSuggerer: '18:30',
        exercices: buildExercises(
          [
            { id: 'developpe-couche', nom: 'Développé couché barre', groupeMusculaire: 'Pectoraux', zoneCorps: 'haut', chargeInitialeKg: 60, utiliseBarre: true },
            { id: 'developpe-incline', nom: 'Développé incliné haltères', groupeMusculaire: 'Haut des pectoraux', zoneCorps: 'haut', chargeInitialeKg: 36, utiliseBarre: false },
            { id: 'developpe-militaire', nom: 'Développé militaire barre', groupeMusculaire: 'Épaules', zoneCorps: 'haut', chargeInitialeKg: 40, utiliseBarre: true },
            { id: 'elevations-laterales', nom: 'Élévations latérales haltères', groupeMusculaire: 'Deltoïdes latéraux', zoneCorps: 'haut', chargeInitialeKg: 14, utiliseBarre: false, series: 3 },
            { id: 'extensions-triceps', nom: 'Extensions triceps poulie corde', groupeMusculaire: 'Triceps', zoneCorps: 'haut', chargeInitialeKg: 25, utiliseBarre: false, series: 3 },
          ],
          morphologie,
          objectif
        ),
      },
      {
        jourIndex: 2,
        jourNom: 'Mercredi',
        seanceId: 'meso-ppl-pull',
        titre: 'Pull — Dos, Arrière d’Épaules & Biceps',
        focus: 'Tirages complets + curl incliné',
        heureSuggerer: '18:30',
        exercices: buildExercises(
          [
            { id: 'rowing-barre', nom: 'Rowing barre buste penché', groupeMusculaire: 'Épaisseur du dos', zoneCorps: 'haut', chargeInitialeKg: 55, utiliseBarre: true },
            { id: 'tractions-lestees', nom: 'Tirage vertical poulie haute', groupeMusculaire: 'Largeur du dos', zoneCorps: 'haut', chargeInitialeKg: 60, utiliseBarre: false },
            { id: 'rowing-poulie', nom: 'Tirage horizontal poulie', groupeMusculaire: 'Milieu du dos', zoneCorps: 'haut', chargeInitialeKg: 55, utiliseBarre: false },
            { id: 'face-pull', nom: 'Face pull poulie haute', groupeMusculaire: 'Deltoïdes postérieurs', zoneCorps: 'haut', chargeInitialeKg: 20, utiliseBarre: false, series: 3 },
            { id: 'curl-incline', nom: 'Curl incliné haltères', groupeMusculaire: 'Biceps', zoneCorps: 'haut', chargeInitialeKg: 16, utiliseBarre: false, series: 3 },
          ],
          morphologie,
          objectif
        ),
      },
      {
        jourIndex: 4,
        jourNom: 'Vendredi',
        seanceId: 'meso-ppl-legs',
        titre: 'Legs — Jambes Complètes',
        focus: 'Squat, Soulevé roumain & Leg Curl',
        heureSuggerer: '18:00',
        exercices: buildExercises(
          [
            { id: 'squat-barre', nom: 'Squat barre libre', groupeMusculaire: 'Quadriceps & Fessiers', zoneCorps: 'bas', chargeInitialeKg: 75, utiliseBarre: true },
            { id: 'souleve-terre-roumain', nom: 'Soulevé de terre roumain', groupeMusculaire: 'Ischio-jambiers', zoneCorps: 'bas', chargeInitialeKg: 75, utiliseBarre: true },
            { id: 'presse-cuisses', nom: 'Presse à cuisses', groupeMusculaire: 'Quadriceps', zoneCorps: 'bas', chargeInitialeKg: 130, utiliseBarre: false },
            { id: 'leg-curl', nom: 'Leg curl couché', groupeMusculaire: 'Ischio-jambiers', zoneCorps: 'bas', chargeInitialeKg: 40, utiliseBarre: false, series: 3 },
            { id: 'mollets-debout', nom: 'Mollets debout', groupeMusculaire: 'Mollets', zoneCorps: 'bas', chargeInitialeKg: 45, utiliseBarre: false, series: 3 },
          ],
          morphologie,
          objectif
        ),
      },
    ];

    if (frequenceJours === 5) {
      pplDays.push(
        {
          jourIndex: 5,
          jourNom: 'Samedi',
          seanceId: 'meso-ppl-upper',
          titre: 'Upper Hypertrophie — Rappel',
          focus: 'Pecs, Dos & Bras haute tension',
          heureSuggerer: '10:30',
          exercices: buildExercises(
            [
              { id: 'developpe-incline-barre', nom: 'Développé incliné barre', groupeMusculaire: 'Pectoraux', zoneCorps: 'haut', chargeInitialeKg: 52.5, utiliseBarre: true },
              { id: 'tractions-lestees', nom: 'Tractions pronation', groupeMusculaire: 'Dorsaux', zoneCorps: 'haut', chargeInitialeKg: 0, utiliseBarre: false },
              { id: 'elevations-laterales', nom: 'Élévations latérales', groupeMusculaire: 'Épaules', zoneCorps: 'haut', chargeInitialeKg: 14, utiliseBarre: false, series: 3 },
              { id: 'curl-barre', nom: 'Curl barre EZ', groupeMusculaire: 'Biceps', zoneCorps: 'haut', chargeInitialeKg: 27.5, utiliseBarre: true, series: 3 },
              { id: 'extensions-triceps', nom: 'Extensions triceps', groupeMusculaire: 'Triceps', zoneCorps: 'haut', chargeInitialeKg: 25, utiliseBarre: false, series: 3 },
            ],
            morphologie,
            objectif
          ),
        },
        {
          jourIndex: 6,
          jourNom: 'Dimanche',
          seanceId: 'meso-ppl-lower',
          titre: 'Lower Hypertrophie — Rappel',
          focus: 'Fentes, Leg Curl & Mollets',
          heureSuggerer: '10:30',
          exercices: buildExercises(
            [
              { id: 'hip-thrust-barre', nom: 'Hip Thrust barre', groupeMusculaire: 'Fessiers', zoneCorps: 'bas', chargeInitialeKg: 90, utiliseBarre: true },
              { id: 'fentes-bulgares', nom: 'Fentes bulgares haltères', groupeMusculaire: 'Quadriceps', zoneCorps: 'bas', chargeInitialeKg: 26, utiliseBarre: false },
              { id: 'leg-extension', nom: 'Leg extension', groupeMusculaire: 'Quadriceps', zoneCorps: 'bas', chargeInitialeKg: 45, utiliseBarre: false, series: 3 },
              { id: 'leg-curl', nom: 'Leg curl assis', groupeMusculaire: 'Ischio-jambiers', zoneCorps: 'bas', chargeInitialeKg: 42.5, utiliseBarre: false, series: 3 },
              { id: 'mollets-assis', nom: 'Mollets assis', groupeMusculaire: 'Mollets', zoneCorps: 'bas', chargeInitialeKg: 40, utiliseBarre: false, series: 3 },
            ],
            morphologie,
            objectif
          ),
        }
      );
    }

    return {
      id: `meso-ppl-${frequenceJours}-${objectif}`,
      nom: `Push / Pull / Legs (Mésomorphe · ${frequenceJours}j)`,
      splitLabel: `Push / Pull / Legs · ${frequenceJours} jours`,
      morphologie,
      objectif,
      frequenceJours,
      repsMin,
      repsMax,
      reposSecondes: rec.reposSecondes,
      consigneGlobale:
        'Split Push / Pull / Legs taillé pour l’hypertrophie équilibrée : 5 exercices ciblés par séance, 8–12 reps et 90 s de repos.',
      jours: pplDays,
    };
  }

  // ==========================================================================
  // 3. ENDOMORPHE — Haute densité métabolique (6 ex + finisher), 10-15 reps, 60s
  // ==========================================================================
  if (frequenceJours === 3) {
    return {
      id: `endo-fb-3-${objectif}`,
      nom: 'Full Body Métabolique (Endomorphe)',
      splitLabel: 'Full Body Métabolique · 3 jours',
      morphologie,
      objectif,
      frequenceJours,
      repsMin,
      repsMax,
      reposSecondes: rec.reposSecondes,
      consigneGlobale:
        'Haute densité métabolique : 6 exercices par séance dont un bloc finisher actif, fourchette 10–15 reps et repos court de 60 s.',
      jours: [
        {
          jourIndex: 0,
          jourNom: 'Lundi',
          seanceId: 'endo-fb-a',
          titre: 'Full Body Métabolique A',
          focus: 'Polyarticulaires dynamiques + Finisher Swings',
          heureSuggerer: '18:30',
          exercices: buildExercises(
            [
              { id: 'squat-barre', nom: 'Squat barre dynamique', groupeMusculaire: 'Quadriceps & Fessiers', zoneCorps: 'bas', chargeInitialeKg: 55, utiliseBarre: true },
              { id: 'developpe-couche', nom: 'Développé couché barre', groupeMusculaire: 'Pectoraux', zoneCorps: 'haut', chargeInitialeKg: 45, utiliseBarre: true },
              { id: 'rowing-barre', nom: 'Rowing barre buste penché', groupeMusculaire: 'Dos', zoneCorps: 'haut', chargeInitialeKg: 40, utiliseBarre: true },
              { id: 'developpe-militaire', nom: 'Développé militaire haltères', groupeMusculaire: 'Épaules', zoneCorps: 'haut', chargeInitialeKg: 24, utiliseBarre: false },
              { id: 'fentes-marchees', nom: 'Fentes marchées haltères', groupeMusculaire: 'Jambes & Cardio', zoneCorps: 'bas', chargeInitialeKg: 20, utiliseBarre: false },
              { id: 'kettlebell-swings', nom: 'Finisher : Kettlebell Swings', groupeMusculaire: 'Conditioning métabolique', zoneCorps: 'bas', chargeInitialeKg: 16, utiliseBarre: false, consigneTempo: 'Rythme explosif · 60s repos' },
            ],
            morphologie,
            objectif
          ),
        },
        {
          jourIndex: 2,
          jourNom: 'Mercredi',
          seanceId: 'endo-fb-b',
          titre: 'Full Body Métabolique B',
          focus: 'Chaîne postérieure + Finisher Pompes cadencées',
          heureSuggerer: '18:30',
          exercices: buildExercises(
            [
              { id: 'souleve-terre-roumain', nom: 'Soulevé de terre roumain', groupeMusculaire: 'Ischio-jambiers', zoneCorps: 'bas', chargeInitialeKg: 60, utiliseBarre: true },
              { id: 'tractions-lestees', nom: 'Tirage vertical poulie haute', groupeMusculaire: 'Dorsaux', zoneCorps: 'haut', chargeInitialeKg: 50, utiliseBarre: false },
              { id: 'developpe-incline', nom: 'Développé incliné haltères', groupeMusculaire: 'Pectoraux', zoneCorps: 'haut', chargeInitialeKg: 30, utiliseBarre: false },
              { id: 'presse-cuisses', nom: 'Presse à cuisses', groupeMusculaire: 'Quadriceps', zoneCorps: 'bas', chargeInitialeKg: 100, utiliseBarre: false },
              { id: 'gainage-dynamique', nom: 'Gainage dynamique commando', groupeMusculaire: 'Core & Ceinture', zoneCorps: 'haut', chargeInitialeKg: 0, utiliseBarre: false },
              { id: 'pompes-cadencees', nom: 'Finisher : Pompes cadencées', groupeMusculaire: 'Conditioning haut du corps', zoneCorps: 'haut', chargeInitialeKg: 0, utiliseBarre: false, consigneTempo: 'Cadence continue · 60s repos' },
            ],
            morphologie,
            objectif
          ),
        },
        {
          jourIndex: 4,
          jourNom: 'Vendredi',
          seanceId: 'endo-fb-c',
          titre: 'Full Body Métabolique C',
          focus: 'Circuit complet + Finisher Burpees contrôlés',
          heureSuggerer: '18:00',
          exercices: buildExercises(
            [
              { id: 'goblet-squat', nom: 'Goblet Squat haltère', groupeMusculaire: 'Quadriceps', zoneCorps: 'bas', chargeInitialeKg: 24, utiliseBarre: false },
              { id: 'rowing-poulie', nom: 'Tirage horizontal poulie', groupeMusculaire: 'Dos', zoneCorps: 'haut', chargeInitialeKg: 50, utiliseBarre: false },
              { id: 'developpe-couche', nom: 'Développé couché haltères', groupeMusculaire: 'Pectoraux', zoneCorps: 'haut', chargeInitialeKg: 32, utiliseBarre: false },
              { id: 'hip-thrust-barre', nom: 'Hip Thrust barre', groupeMusculaire: 'Fessiers', zoneCorps: 'bas', chargeInitialeKg: 70, utiliseBarre: true },
              { id: 'elevations-laterales', nom: 'Élévations latérales', groupeMusculaire: 'Épaules', zoneCorps: 'haut', chargeInitialeKg: 12, utiliseBarre: false },
              { id: 'burpees-controles', nom: 'Finisher : Burpees contrôlés', groupeMusculaire: 'Conditioning intégral', zoneCorps: 'bas', chargeInitialeKg: 0, utiliseBarre: false, consigneTempo: 'Fluidité & souffle · 60s repos' },
            ],
            morphologie,
            objectif
          ),
        },
      ],
    };
  }

  // Endomorphe 4 ou 5 jours -> Upper / Lower + Conditioning
  const endoUlDays: JourProgramme[] = [
    {
      jourIndex: 0,
      jourNom: 'Lundi',
      seanceId: 'endo-ul-upper-a',
      titre: 'Upper Métabolique A',
      focus: 'Densité haut du corps + Pompes cadencées',
      heureSuggerer: '18:30',
      exercices: buildExercises(
        [
          { id: 'developpe-couche', nom: 'Développé couché barre', groupeMusculaire: 'Pectoraux', zoneCorps: 'haut', chargeInitialeKg: 50, utiliseBarre: true },
          { id: 'rowing-barre', nom: 'Rowing barre buste penché', groupeMusculaire: 'Dos', zoneCorps: 'haut', chargeInitialeKg: 45, utiliseBarre: true },
          { id: 'developpe-militaire', nom: 'Développé militaire haltères', groupeMusculaire: 'Épaules', zoneCorps: 'haut', chargeInitialeKg: 24, utiliseBarre: false },
          { id: 'tractions-lestees', nom: 'Tirage vertical poulie', groupeMusculaire: 'Dorsaux', zoneCorps: 'haut', chargeInitialeKg: 50, utiliseBarre: false },
          { id: 'curl-barre', nom: 'Curl barre EZ', groupeMusculaire: 'Biceps', zoneCorps: 'haut', chargeInitialeKg: 22.5, utiliseBarre: true },
          { id: 'pompes-cadencees', nom: 'Finisher : Pompes cadencées', groupeMusculaire: 'Conditioning', zoneCorps: 'haut', chargeInitialeKg: 0, utiliseBarre: false },
        ],
        morphologie,
        objectif
      ),
    },
    {
      jourIndex: 1,
      jourNom: 'Mardi',
      seanceId: 'endo-ul-lower-a',
      titre: 'Lower + Conditioning A',
      focus: 'Jambes complètes + Kettlebell Swings',
      heureSuggerer: '18:30',
      exercices: buildExercises(
        [
          { id: 'squat-barre', nom: 'Squat barre libre', groupeMusculaire: 'Quadriceps', zoneCorps: 'bas', chargeInitialeKg: 60, utiliseBarre: true },
          { id: 'souleve-terre-roumain', nom: 'Soulevé de terre roumain', groupeMusculaire: 'Ischios', zoneCorps: 'bas', chargeInitialeKg: 65, utiliseBarre: true },
          { id: 'fentes-marchees', nom: 'Fentes marchées haltères', groupeMusculaire: 'Jambes', zoneCorps: 'bas', chargeInitialeKg: 20, utiliseBarre: false },
          { id: 'leg-curl', nom: 'Leg curl couché', groupeMusculaire: 'Ischios', zoneCorps: 'bas', chargeInitialeKg: 35, utiliseBarre: false },
          { id: 'mollets-debout', nom: 'Mollets debout', groupeMusculaire: 'Mollets', zoneCorps: 'bas', chargeInitialeKg: 40, utiliseBarre: false },
          { id: 'kettlebell-swings', nom: 'Finisher : Kettlebell Swings', groupeMusculaire: 'Conditioning', zoneCorps: 'bas', chargeInitialeKg: 16, utiliseBarre: false },
        ],
        morphologie,
        objectif
      ),
    },
    {
      jourIndex: 3,
      jourNom: 'Jeudi',
      seanceId: 'endo-ul-upper-b',
      titre: 'Upper Métabolique B',
      focus: 'Incliné, Tirages & Gainage dynamique',
      heureSuggerer: '18:30',
      exercices: buildExercises(
        [
          { id: 'developpe-incline', nom: 'Développé incliné haltères', groupeMusculaire: 'Pectoraux', zoneCorps: 'haut', chargeInitialeKg: 32, utiliseBarre: false },
          { id: 'rowing-poulie', nom: 'Tirage horizontal poulie', groupeMusculaire: 'Dos', zoneCorps: 'haut', chargeInitialeKg: 50, utiliseBarre: false },
          { id: 'elevations-laterales', nom: 'Élévations latérales', groupeMusculaire: 'Épaules', zoneCorps: 'haut', chargeInitialeKg: 12, utiliseBarre: false },
          { id: 'extensions-triceps', nom: 'Extensions triceps poulie', groupeMusculaire: 'Triceps', zoneCorps: 'haut', chargeInitialeKg: 22.5, utiliseBarre: false },
          { id: 'face-pull', nom: 'Face pull poulie', groupeMusculaire: 'Posture & Arrière épaules', zoneCorps: 'haut', chargeInitialeKg: 20, utiliseBarre: false },
          { id: 'gainage-dynamique', nom: 'Finisher : Gainage dynamique', groupeMusculaire: 'Core & Métabolique', zoneCorps: 'haut', chargeInitialeKg: 0, utiliseBarre: false },
        ],
        morphologie,
        objectif
      ),
    },
    {
      jourIndex: 4,
      jourNom: 'Vendredi',
      seanceId: 'endo-ul-lower-b',
      titre: 'Lower + Conditioning B',
      focus: 'Hip Thrust, Presse & Burpees contrôlés',
      heureSuggerer: '18:00',
      exercices: buildExercises(
        [
          { id: 'hip-thrust-barre', nom: 'Hip Thrust barre', groupeMusculaire: 'Fessiers', zoneCorps: 'bas', chargeInitialeKg: 75, utiliseBarre: true },
          { id: 'presse-cuisses', nom: 'Presse à cuisses', groupeMusculaire: 'Quadriceps', zoneCorps: 'bas', chargeInitialeKg: 110, utiliseBarre: false },
          { id: 'fentes-bulgares', nom: 'Fentes bulgares', groupeMusculaire: 'Quadriceps & Fessiers', zoneCorps: 'bas', chargeInitialeKg: 20, utiliseBarre: false },
          { id: 'leg-extension', nom: 'Leg extension', groupeMusculaire: 'Quadriceps', zoneCorps: 'bas', chargeInitialeKg: 40, utiliseBarre: false },
          { id: 'mollets-assis', nom: 'Mollets assis', groupeMusculaire: 'Mollets', zoneCorps: 'bas', chargeInitialeKg: 35, utiliseBarre: false },
          { id: 'burpees-controles', nom: 'Finisher : Burpees contrôlés', groupeMusculaire: 'Conditioning', zoneCorps: 'bas', chargeInitialeKg: 0, utiliseBarre: false },
        ],
        morphologie,
        objectif
      ),
    },
  ];

  if (frequenceJours === 5) {
    endoUlDays.push({
      jourIndex: 5,
      jourNom: 'Samedi',
      seanceId: 'endo-ul-conditioning',
      titre: 'Circuit Conditioning & Core',
      focus: 'Dépense énergétique & gainage complet',
      heureSuggerer: '10:30',
      exercices: buildExercises(
        [
          { id: 'kettlebell-swings', nom: 'Kettlebell Swings', groupeMusculaire: 'Chaîne postérieure', zoneCorps: 'bas', chargeInitialeKg: 16, utiliseBarre: false },
          { id: 'pompes-cadencees', nom: 'Pompes cadencées', groupeMusculaire: 'Pectoraux', zoneCorps: 'haut', chargeInitialeKg: 0, utiliseBarre: false },
          { id: 'goblet-squat', nom: 'Goblet Squat', groupeMusculaire: 'Quadriceps', zoneCorps: 'bas', chargeInitialeKg: 24, utiliseBarre: false },
          { id: 'rowing-poulie', nom: 'Rowing poulie rapide', groupeMusculaire: 'Dos', zoneCorps: 'haut', chargeInitialeKg: 45, utiliseBarre: false },
          { id: 'gainage-dynamique', nom: 'Gainage dynamique', groupeMusculaire: 'Core', zoneCorps: 'haut', chargeInitialeKg: 0, utiliseBarre: false },
          { id: 'burpees-controles', nom: 'Finisher : Burpees contrôlés', groupeMusculaire: 'Cardio métabolique', zoneCorps: 'bas', chargeInitialeKg: 0, utiliseBarre: false },
        ],
        morphologie,
        objectif
      ),
    });
  }

  return {
    id: `endo-ul-${frequenceJours}-${objectif}`,
    nom: `Upper / Lower + Conditioning (Endomorphe · ${frequenceJours}j)`,
    splitLabel: `Upper / Lower + Conditioning · ${frequenceJours} jours`,
    morphologie,
    objectif,
    frequenceJours,
    repsMin,
    repsMax,
    reposSecondes: rec.reposSecondes,
    consigneGlobale:
      'Format Upper/Lower haute densité (6 exercices dont 1 finisher métabolique), 10–15 reps et 60 s de repos pour maximiser la dépense énergétique.',
    jours: endoUlDays,
  };
}

