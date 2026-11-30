import type { Morphologie, ZoneCorps } from '../lib/fitnessEngine';
import { getTrainingRecommendations } from '../lib/fitnessEngine';

export interface ExerciceTemplate {
  id: string;
  nom: string;
  groupeMusculaire: string;
  zoneCorps: ZoneCorps;
  seriesPrevues: number;
  chargeInitialeKg: number;
}

export interface ProgrammeSeance {
  id: string;
  nom: string;
  description: string;
  exercices: ExerciceTemplate[];
}

export const PROGRAMMES_DEFAUT: ProgrammeSeance[] = [
  {
    id: 'full-body-a',
    nom: 'Full Body — Force & Base',
    description: 'Mouvements polyarticulaires majeurs pour stimuler tout le corps.',
    exercices: [
      {
        id: 'squat-barre',
        nom: 'Squat barre libre',
        groupeMusculaire: 'Quadriceps & Fessiers',
        zoneCorps: 'bas',
        seriesPrevues: 4,
        chargeInitialeKg: 60,
      },
      {
        id: 'developpe-couche',
        nom: 'Développé couché barre',
        groupeMusculaire: 'Pectoraux & Triceps',
        zoneCorps: 'haut',
        seriesPrevues: 4,
        chargeInitialeKg: 50,
      },
      {
        id: 'rowing-barre',
        nom: 'Rowing barre buste penché',
        groupeMusculaire: 'Dos & Biceps',
        zoneCorps: 'haut',
        seriesPrevues: 4,
        chargeInitialeKg: 45,
      },
      {
        id: 'developpe-militaire',
        nom: 'Développé militaire haltères',
        groupeMusculaire: 'Épaules',
        zoneCorps: 'haut',
        seriesPrevues: 3,
        chargeInitialeKg: 24,
      },
    ],
  },
  {
    id: 'upper-body',
    nom: 'Haut du Corps — Hypertrophie',
    description: 'Focus pectoraux, dos, épaules et bras avec surcharge contrôlée.',
    exercices: [
      {
        id: 'developpe-incline',
        nom: 'Développé incliné haltères',
        groupeMusculaire: 'Haut des pectoraux',
        zoneCorps: 'haut',
        seriesPrevues: 4,
        chargeInitialeKg: 32,
      },
      {
        id: 'tractions-lestees',
        nom: 'Tirage vertical poulie haute',
        groupeMusculaire: 'Grand dorsal',
        zoneCorps: 'haut',
        seriesPrevues: 4,
        chargeInitialeKg: 55,
      },
      {
        id: 'elevations-laterales',
        nom: 'Élévations latérales haltères',
        groupeMusculaire: 'Deltoïdes latéraux',
        zoneCorps: 'haut',
        seriesPrevues: 3,
        chargeInitialeKg: 14,
      },
      {
        id: 'curl-barre',
        nom: 'Curl biceps barre EZ',
        groupeMusculaire: 'Biceps',
        zoneCorps: 'haut',
        seriesPrevues: 3,
        chargeInitialeKg: 25,
      },
    ],
  },
  {
    id: 'lower-body',
    nom: 'Bas du Corps — Puissance',
    description: 'Développement complet jambes, chaîne postérieure et gainage.',
    exercices: [
      {
        id: 'souleve-terre-roumain',
        nom: 'Soulevé de terre roumain',
        groupeMusculaire: 'Ischio-jambiers & Fessiers',
        zoneCorps: 'bas',
        seriesPrevues: 4,
        chargeInitialeKg: 70,
      },
      {
        id: 'presse-cuisses',
        nom: 'Presse à cuisses inclinée',
        groupeMusculaire: 'Quadriceps',
        zoneCorps: 'bas',
        seriesPrevues: 4,
        chargeInitialeKg: 120,
      },
      {
        id: 'fentes-bulgares',
        nom: 'Fentes bulgares haltères',
        groupeMusculaire: 'Quadriceps & Fessiers',
        zoneCorps: 'bas',
        seriesPrevues: 3,
        chargeInitialeKg: 24,
      },
      {
        id: 'mollets-debout',
        nom: 'Extensions mollets debout',
        groupeMusculaire: 'Mollets',
        zoneCorps: 'bas',
        seriesPrevues: 4,
        chargeInitialeKg: 40,
      },
    ],
  },
];

export function getDefaultRepsForMorphology(morphologie: Morphologie): number {
  const rec = getTrainingRecommendations(morphologie);
  return Math.round((rec.repsMin + rec.repsMax) / 2);
}

