/**
 * REPZY — Bibliothèque Complète d'Activités & Exercices de Musculation
 * --------------------------------------------------------------------
 * 9 sous-parties musculaires réparties en 3 grandes zones :
 *  - Haut du corps : Pectoraux, Dos, Épaules, Biceps, Triceps
 *  - Abdominaux : Abdominaux & Gainage
 *  - Bas du corps : Quadriceps, Ischio-jambiers & Fessiers, Mollets
 *
 * 100 % hors-ligne, avec consignes d'exécution et calibrage morphologique automatique.
 */

import type { Morphologie, ZoneCorps } from '../lib/fitnessEngine';

export type ExerciseZone = 'Haut du corps' | 'Abdominaux' | 'Bas du corps';

export type MuscleGroupName =
  | 'Pectoraux'
  | 'Dos'
  | 'Épaules'
  | 'Biceps'
  | 'Triceps'
  | 'Abdominaux & Gainage'
  | 'Quadriceps'
  | 'Ischio-jambiers & Fessiers'
  | 'Mollets';

export type ExerciseEquipment =
  | 'Barre'
  | 'Haltères'
  | 'Poulie'
  | 'Machine'
  | 'Poids du corps';

export interface ExerciseModule {
  id: string;
  name: string;
  muscleGroup: MuscleGroupName;
  zone: ExerciseZone;
  equipment: ExerciseEquipment;
  targetDetail: string;
  instructions: string[];
  defaultSets: number;
  defaultReps: number;
  defaultRestSeconds: number;
  defaultWeightKg: number;
}

export interface MuscleGroupMeta {
  name: MuscleGroupName;
  shortLabel: string;
  zone: ExerciseZone;
  zoneCorps: ZoneCorps;
}

export const MUSCLE_GROUPS: MuscleGroupMeta[] = [
  { name: 'Pectoraux', shortLabel: 'Pectoraux', zone: 'Haut du corps', zoneCorps: 'haut' },
  { name: 'Dos', shortLabel: 'Dos', zone: 'Haut du corps', zoneCorps: 'haut' },
  { name: 'Épaules', shortLabel: 'Épaules', zone: 'Haut du corps', zoneCorps: 'haut' },
  { name: 'Biceps', shortLabel: 'Biceps', zone: 'Haut du corps', zoneCorps: 'haut' },
  { name: 'Triceps', shortLabel: 'Triceps', zone: 'Haut du corps', zoneCorps: 'haut' },
  { name: 'Abdominaux & Gainage', shortLabel: 'Abdominaux', zone: 'Abdominaux', zoneCorps: 'haut' },
  { name: 'Quadriceps', shortLabel: 'Quadriceps', zone: 'Bas du corps', zoneCorps: 'bas' },
  { name: 'Ischio-jambiers & Fessiers', shortLabel: 'Ischios & Fessiers', zone: 'Bas du corps', zoneCorps: 'bas' },
  { name: 'Mollets', shortLabel: 'Mollets', zone: 'Bas du corps', zoneCorps: 'bas' },
];

export const EXERCISE_LIBRARY: ExerciseModule[] = [
  // ==========================================================================
  // 1. PECTORAUX (8 modules)
  // ==========================================================================
  {
    id: 'pec-developpe-couche-barre',
    name: 'Développé couché barre',
    muscleGroup: 'Pectoraux',
    zone: 'Haut du corps',
    equipment: 'Barre',
    targetDetail: 'Faisceau moyen des pectoraux, triceps et deltoïdes antérieurs',
    instructions: [
      'Resserre les omoplates sur le banc, pieds ancrés au sol et légère cambrure naturelle.',
      'Descends la barre de façon contrôlée jusqu’au milieu de la poitrine, coudes à ~45°.',
      'Pousse explosivement vers le haut en expirant sans décoller les épaules du banc.',
    ],
    defaultSets: 4,
    defaultReps: 8,
    defaultRestSeconds: 120,
    defaultWeightKg: 60,
  },
  {
    id: 'pec-developpe-incline-halteres',
    name: 'Développé incliné haltères',
    muscleGroup: 'Pectoraux',
    zone: 'Haut du corps',
    equipment: 'Haltères',
    targetDetail: 'Faisceau supérieur (claviculaire) des pectoraux',
    instructions: [
      'Règle le banc entre 25° et 30° d’inclinaison pour cibler le haut des pectoraux.',
      'Descends les haltères de chaque côté de la poitrine en étirant bien les pectoraux.',
      'Remonte en rapprochant légèrement les haltères au sommet sans les entrechoquer.',
    ],
    defaultSets: 4,
    defaultReps: 10,
    defaultRestSeconds: 105,
    defaultWeightKg: 20,
  },
  {
    id: 'pec-developpe-decline',
    name: 'Développé décliné',
    muscleGroup: 'Pectoraux',
    zone: 'Haut du corps',
    equipment: 'Barre',
    targetDetail: 'Faisceau inférieur des pectoraux',
    instructions: [
      'Cale solidement les chevilles sur le banc décliné (-15° à -20°) et stabilise les omoplates.',
      'Amène la barre vers le bas des pectoraux en gardant les poignets neutres.',
      'Repousse en contractant fortement la partie basse des pectoraux.',
    ],
    defaultSets: 3,
    defaultReps: 10,
    defaultRestSeconds: 105,
    defaultWeightKg: 50,
  },
  {
    id: 'pec-pompes',
    name: 'Pompes lestées / classiques',
    muscleGroup: 'Pectoraux',
    zone: 'Haut du corps',
    equipment: 'Poids du corps',
    targetDetail: 'Ensemble des pectoraux, triceps et gainage profond',
    instructions: [
      'Mains légèrement plus larges que les épaules, corps gainé et aligné des talons à la tête.',
      'Descends la poitrine à quelques centimètres du sol en gardant les coudes à 45°.',
      'Repousse le sol en expirant et garde les abdominaux contractés tout au long du mouvement.',
    ],
    defaultSets: 4,
    defaultReps: 15,
    defaultRestSeconds: 75,
    defaultWeightKg: 0,
  },
  {
    id: 'pec-ecartes-couche-halteres',
    name: 'Écartés couché haltères',
    muscleGroup: 'Pectoraux',
    zone: 'Haut du corps',
    equipment: 'Haltères',
    targetDetail: 'Étirement complet et galbe des pectoraux',
    instructions: [
      'Allonge-toi sur banc plat, coudes très légèrement fléchis et verrouillés dans cet angle.',
      'Ouvre les bras en arc de cercle jusqu’à sentir un bon étirement sans douleur à l’épaule.',
      'Referme en imaginant enlacer un gros tronc d’arbre et contracte 1 seconde en haut.',
    ],
    defaultSets: 3,
    defaultReps: 12,
    defaultRestSeconds: 75,
    defaultWeightKg: 12,
  },
  {
    id: 'pec-ecartes-poulie',
    name: 'Écartés à la poulie vis-à-vis',
    muscleGroup: 'Pectoraux',
    zone: 'Haut du corps',
    equipment: 'Poulie',
    targetDetail: 'Tension continue sur l’intérieur et le bas des pectoraux',
    instructions: [
      'Avance d’un pas pour mettre les câbles en tension, buste légèrement penché en avant.',
      'Ramène les poignées devant la taille en gardant les coudes souples.',
      'Marque une courte pause en contraction puis contrôle le retour sans laisser partir les épaules.',
    ],
    defaultSets: 3,
    defaultReps: 14,
    defaultRestSeconds: 60,
    defaultWeightKg: 15,
  },
  {
    id: 'pec-dips-buste-penche',
    name: 'Dips buste penché',
    muscleGroup: 'Pectoraux',
    zone: 'Haut du corps',
    equipment: 'Poids du corps',
    targetDetail: 'Faisceau inférieur des pectoraux et triceps',
    instructions: [
      'Incline le buste vers l’avant et croise légèrement les chevilles derrière toi.',
      'Descends de manière contrôlée jusqu’à ce que les épaules arrivent au niveau des coudes.',
      'Pousse vers le haut en gardant le buste incliné pour maximiser le recrutement des pectoraux.',
    ],
    defaultSets: 3,
    defaultReps: 10,
    defaultRestSeconds: 90,
    defaultWeightKg: 0,
  },
  {
    id: 'pec-pull-over',
    name: 'Pull-over haltère',
    muscleGroup: 'Pectoraux',
    zone: 'Haut du corps',
    equipment: 'Haltères',
    targetDetail: 'Pectoraux, grand dorsal et ouverture thoracique',
    instructions: [
      'Place le haut du dos sur le banc et saisis un haltère à deux mains au-dessus de la poitrine.',
      'Descends l’haltère derrière la tête en gardant les bras presque tendus et en inspirant profondément.',
      'Ramène au-dessus de la poitrine en contractant pectoraux et dorsaux.',
    ],
    defaultSets: 3,
    defaultReps: 12,
    defaultRestSeconds: 75,
    defaultWeightKg: 18,
  },

  // ==========================================================================
  // 2. DOS (8 modules)
  // ==========================================================================
  {
    id: 'dos-tractions-pronation',
    name: 'Tractions pronation',
    muscleGroup: 'Dos',
    zone: 'Haut du corps',
    equipment: 'Poids du corps',
    targetDetail: 'Largeur du dos (grand dorsal) et grand rond',
    instructions: [
      'Saisis la barre paumes vers l’avant, prise légèrement plus large que les épaules.',
      'Tire les coudes vers le bas et les côtes en sortant la poitrine vers la barre.',
      'Redescends de manière contrôlée jusqu’à l’extension complète sans te balancer.',
    ],
    defaultSets: 4,
    defaultReps: 8,
    defaultRestSeconds: 120,
    defaultWeightKg: 0,
  },
  {
    id: 'dos-tirage-vertical',
    name: 'Tirage vertical poitrine',
    muscleGroup: 'Dos',
    zone: 'Haut du corps',
    equipment: 'Poulie',
    targetDetail: 'Grand dorsal et partie haute du dos',
    instructions: [
      'Cale bien les cuisses sous les boudins et incline très légèrement le buste en arrière.',
      'Tire la barre vers le haut des pectoraux en abaissant d’abord les épaules.',
      'Contrôle la remontée pour étirer pleinement les dorsaux à chaque répétition.',
    ],
    defaultSets: 4,
    defaultReps: 10,
    defaultRestSeconds: 90,
    defaultWeightKg: 45,
  },
  {
    id: 'dos-rowing-barre',
    name: 'Rowing barre buste penché',
    muscleGroup: 'Dos',
    zone: 'Haut du corps',
    equipment: 'Barre',
    targetDetail: 'Épaisseur du dos (rhomboïdes, trapèzes moyens, grand dorsal)',
    instructions: [
      'Penche le buste à ~45°, dos parfaitement droit et gainé, genoux légèrement fléchis.',
      'Tire la barre vers le nombril en serrant fort les omoplates en haut du mouvement.',
      'Redescends la barre lentement sans arrondir le bas du dos.',
    ],
    defaultSets: 4,
    defaultReps: 8,
    defaultRestSeconds: 120,
    defaultWeightKg: 55,
  },
  {
    id: 'dos-rowing-haltere-unilateral',
    name: 'Rowing haltère unilatéral',
    muscleGroup: 'Dos',
    zone: 'Haut du corps',
    equipment: 'Haltères',
    targetDetail: 'Grand dorsal unilatéral et correction des asymétries',
    instructions: [
      'Prends appui avec une main et un genou sur le banc, dos plat et parallèle au sol.',
      'Tire l’haltère vers la hanche (et non vers l’épaule) en gardant le coude près du corps.',
      'Contrôle la descente complète pour étirer le dorsal avant d’enchaîner.',
    ],
    defaultSets: 3,
    defaultReps: 10,
    defaultRestSeconds: 75,
    defaultWeightKg: 22,
  },
  {
    id: 'dos-tirage-horizontal',
    name: 'Tirage horizontal poulie basse',
    muscleGroup: 'Dos',
    zone: 'Haut du corps',
    equipment: 'Poulie',
    targetDetail: 'Milieu du dos, rhomboïdes et grand dorsal',
    instructions: [
      'Assieds-toi dos droit, poitrine fière et genoux légèrement fléchis.',
      'Tire la poignée vers le bas du sternum en ramenant les coudes loin derrière le buste.',
      'Maintiens la contraction 1 seconde puis accompagne le retour sans arrondir les lombaires.',
    ],
    defaultSets: 4,
    defaultReps: 12,
    defaultRestSeconds: 90,
    defaultWeightKg: 45,
  },
  {
    id: 'dos-souleve-de-terre',
    name: 'Soulevé de terre',
    muscleGroup: 'Dos',
    zone: 'Haut du corps',
    equipment: 'Barre',
    targetDetail: 'Chaîne postérieure complète (lombaires, dorsaux, fessiers, ischios)',
    instructions: [
      'Barre collée aux tibias, pieds largeur de hanches, dos verrouillé et poitrine haute.',
      'Pousse le sol avec les jambes puis verrouille les hanches en gardant la barre près du corps.',
      'Repose la barre de façon contrôlée en poussant d’abord les hanches vers l’arrière.',
    ],
    defaultSets: 4,
    defaultReps: 6,
    defaultRestSeconds: 150,
    defaultWeightKg: 80,
  },
  {
    id: 'dos-extensions-lombaires',
    name: 'Extensions lombaires / Banc à lombaires',
    muscleGroup: 'Dos',
    zone: 'Haut du corps',
    equipment: 'Machine',
    targetDetail: 'Érecteurs du rachis (lombaires) et fessiers',
    instructions: [
      'Règle le coussin sous les hanches pour fléchir le buste librement.',
      'Descends en gardant le dos neutre puis remonte jusqu’à l’alignement du corps (sans hyper-extension).',
      'Contracte les fessiers et les lombaires 1 seconde en position haute.',
    ],
    defaultSets: 3,
    defaultReps: 15,
    defaultRestSeconds: 60,
    defaultWeightKg: 0,
  },
  {
    id: 'dos-shrugs-trapezes',
    name: 'Shrugs trapèzes',
    muscleGroup: 'Dos',
    zone: 'Haut du corps',
    equipment: 'Haltères',
    targetDetail: 'Trapèzes supérieurs et stabilité scapulaire',
    instructions: [
      'Tiens les haltères le long du corps, bras tendus et nuque neutre.',
      'Hausse les épaules droit vers les oreilles sans rouler les épaules.',
      'Marque 1 seconde en haut puis redescends lentement.',
    ],
    defaultSets: 3,
    defaultReps: 14,
    defaultRestSeconds: 60,
    defaultWeightKg: 24,
  },

  // ==========================================================================
  // 3. ÉPAULES (6 modules)
  // ==========================================================================
  {
    id: 'ep-developpe-militaire',
    name: 'Développé militaire barre / haltères',
    muscleGroup: 'Épaules',
    zone: 'Haut du corps',
    equipment: 'Barre',
    targetDetail: 'Deltoïdes antérieurs, moyens et triceps',
    instructions: [
      'Debout ou assis, abdominaux et fessiers gainés pour ne pas cambrer le bas du dos.',
      'Développe la charge au-dessus de la tête en rentrant légèrement les coudes vers l’avant.',
      'Redescends de manière contrôlée jusqu’au niveau des clavicules.',
    ],
    defaultSets: 4,
    defaultReps: 8,
    defaultRestSeconds: 120,
    defaultWeightKg: 40,
  },
  {
    id: 'ep-elevations-laterales-halteres',
    name: 'Élévations latérales haltères',
    muscleGroup: 'Épaules',
    zone: 'Haut du corps',
    equipment: 'Haltères',
    targetDetail: 'Faisceau latéral du deltoïde (largeur d’épaules)',
    instructions: [
      'Buste droit, coudes très légèrement fléchis, monte les bras sur les côtés jusqu’à l’horizontale.',
      'Garde les trapèzes relâchés et évite tout élan du bas du dos.',
      'Freine la descente sur 2 secondes pour maximiser la tension.',
    ],
    defaultSets: 4,
    defaultReps: 15,
    defaultRestSeconds: 60,
    defaultWeightKg: 8,
  },
  {
    id: 'ep-elevations-laterales-poulie',
    name: 'Élévations latérales poulie',
    muscleGroup: 'Épaules',
    zone: 'Haut du corps',
    equipment: 'Poulie',
    targetDetail: 'Deltoïde latéral sous tension constante dès le bas du geste',
    instructions: [
      'Place-toi de profil à la poulie basse et saisis la poignée avec la main opposée.',
      'Élève le bras latéralement jusqu’à hauteur d’épaule sans hausser le trapèze.',
      'Contrôle le retour jusqu’à la hanche sans poser les plaques.',
    ],
    defaultSets: 3,
    defaultReps: 15,
    defaultRestSeconds: 60,
    defaultWeightKg: 7.5,
  },
  {
    id: 'ep-oiseau-posterieur',
    name: 'Oiseau / Élévations postérieures',
    muscleGroup: 'Épaules',
    zone: 'Haut du corps',
    equipment: 'Haltères',
    targetDetail: 'Faisceau postérieur des épaules et posture dorsale',
    instructions: [
      'Penche le buste presque parallèle au sol, dos droit et genoux souples.',
      'Écarte les bras vers l’arrière en dirigeant les coudes vers le plafond.',
      'Redescends lentement en conservant la tension sur l’arrière d’épaule.',
    ],
    defaultSets: 3,
    defaultReps: 15,
    defaultRestSeconds: 60,
    defaultWeightKg: 8,
  },
  {
    id: 'ep-elevations-frontales',
    name: 'Élévations frontales',
    muscleGroup: 'Épaules',
    zone: 'Haut du corps',
    equipment: 'Haltères',
    targetDetail: 'Faisceau antérieur du deltoïde',
    instructions: [
      'Debout, buste fixe et gainé, lève un ou deux haltères devant toi jusqu’à hauteur des yeux.',
      'Garde les bras presque tendus sans balancer le bassin.',
      'Redescends lentement devant les cuisses.',
    ],
    defaultSets: 3,
    defaultReps: 12,
    defaultRestSeconds: 60,
    defaultWeightKg: 10,
  },
  {
    id: 'ep-face-pull',
    name: 'Face Pull à la poulie',
    muscleGroup: 'Épaules',
    zone: 'Haut du corps',
    equipment: 'Poulie',
    targetDetail: 'Deltoïdes postérieurs, coiffe des rotateurs et trapèzes moyens',
    instructions: [
      'Règle la poulie à hauteur du visage avec une corde, recule d’un pas.',
      'Tire la corde vers ton front en écartant les mains et en gardant les coudes hauts.',
      'Contracte l’arrière des épaules 1 seconde puis reviens doucement.',
    ],
    defaultSets: 3,
    defaultReps: 15,
    defaultRestSeconds: 60,
    defaultWeightKg: 15,
  },

  // ==========================================================================
  // 4. BICEPS (6 modules)
  // ==========================================================================
  {
    id: 'bic-curl-barre',
    name: 'Curl barre droite / EZ',
    muscleGroup: 'Biceps',
    zone: 'Haut du corps',
    equipment: 'Barre',
    targetDetail: 'Chef court et chef long du biceps brachial',
    instructions: [
      'Debout, coudes collés le long des côtes, saisis la barre largeur d’épaules.',
      'Fléchis les avant-bras vers les épaules sans balancer le buste.',
      'Contrôle la descente jusqu’à extension quasi complète.',
    ],
    defaultSets: 3,
    defaultReps: 10,
    defaultRestSeconds: 75,
    defaultWeightKg: 30,
  },
  {
    id: 'bic-curl-halteres-alterne',
    name: 'Curl haltères alterné',
    muscleGroup: 'Biceps',
    zone: 'Haut du corps',
    equipment: 'Haltères',
    targetDetail: 'Biceps brachial avec supination complète du poignet',
    instructions: [
      'Démarre haltères en prise neutre le long des cuisses, coudes fixes.',
      'Monte un haltère en tournant la paume vers le haut (supination) en fin de geste.',
      'Redescends lentement avant d’alterner avec l’autre bras.',
    ],
    defaultSets: 3,
    defaultReps: 12,
    defaultRestSeconds: 75,
    defaultWeightKg: 12,
  },
  {
    id: 'bic-curl-marteau',
    name: 'Curl marteau',
    muscleGroup: 'Biceps',
    zone: 'Haut du corps',
    equipment: 'Haltères',
    targetDetail: 'Brachial antérieur, long supinateur (avant-bras) et épaisseur du bras',
    instructions: [
      'Garde les paumes face à face (prise neutre) du début à la fin du mouvement.',
      'Monte les haltères vers les épaules en gardant les coudes immobiles près du buste.',
      'Freine la phase descendante pour solliciter pleinement les avant-bras.',
    ],
    defaultSets: 3,
    defaultReps: 12,
    defaultRestSeconds: 75,
    defaultWeightKg: 14,
  },
  {
    id: 'bic-curl-pupitre',
    name: 'Curl pupitre / Larry Scott',
    muscleGroup: 'Biceps',
    zone: 'Haut du corps',
    equipment: 'Machine',
    targetDetail: 'Isolation stricte du biceps (chef court) sans triche',
    instructions: [
      'Cale bien les aisselles et l’arrière des bras contre le coussin du pupitre.',
      'Fléchis les coudes en contractant fort le biceps sans décoller les bras.',
      'Descends de façon contrôlée en gardant une légère flexion en bas pour protéger le tendon.',
    ],
    defaultSets: 3,
    defaultReps: 12,
    defaultRestSeconds: 75,
    defaultWeightKg: 25,
  },
  {
    id: 'bic-curl-incline',
    name: 'Curl incliné sur banc',
    muscleGroup: 'Biceps',
    zone: 'Haut du corps',
    equipment: 'Haltères',
    targetDetail: 'Étirement maximal du chef long du biceps',
    instructions: [
      'Assieds-toi sur un banc incliné à 45°, bras pendants légèrement derrière le buste.',
      'Fléchis les avant-bras sans ramener les coudes vers l’avant.',
      'Redescends lentement jusqu’à ressentir un étirement propre du biceps.',
    ],
    defaultSets: 3,
    defaultReps: 12,
    defaultRestSeconds: 75,
    defaultWeightKg: 10,
  },
  {
    id: 'bic-curl-poulie-basse',
    name: 'Curl poulie basse',
    muscleGroup: 'Biceps',
    zone: 'Haut du corps',
    equipment: 'Poulie',
    targetDetail: 'Tension continue sur tout l’arc de flexion du biceps',
    instructions: [
      'Face à la poulie basse avec barre droite ou corde, recule légèrement pour tendre le câble.',
      'Remonte les mains vers les épaules en gardant les coudes collés au corps.',
      'Redescends lentement sans jamais reposer la pile de poids.',
    ],
    defaultSets: 3,
    defaultReps: 14,
    defaultRestSeconds: 60,
    defaultWeightKg: 20,
  },

  // ==========================================================================
  // 5. TRICEPS (6 modules)
  // ==========================================================================
  {
    id: 'tri-barre-au-front',
    name: 'Barre au front',
    muscleGroup: 'Triceps',
    zone: 'Haut du corps',
    equipment: 'Barre',
    targetDetail: 'Longue portion et vaste latéral des triceps',
    instructions: [
      'Allongé sur banc plat, barre EZ tenue bras tendus au-dessus de la poitrine.',
      'Fléchis uniquement les coudes pour descendre la barre vers le front ou derrière la tête.',
      'Tends les bras en gardant les coudes fixes et parallèles.',
    ],
    defaultSets: 3,
    defaultReps: 10,
    defaultRestSeconds: 90,
    defaultWeightKg: 25,
  },
  {
    id: 'tri-poulie-haute-corde',
    name: 'Extensions triceps poulie haute corde',
    muscleGroup: 'Triceps',
    zone: 'Haut du corps',
    equipment: 'Poulie',
    targetDetail: 'Vaste externe et définition complète des triceps',
    instructions: [
      'Coudes verrouillés le long des côtes, buste très légèrement penché.',
      'Pousse la corde vers le bas puis écarte les deux extrémités en fin d’extension.',
      'Remonte lentement jusqu’à ~90° sans laisser les coudes partir en avant.',
    ],
    defaultSets: 3,
    defaultReps: 14,
    defaultRestSeconds: 60,
    defaultWeightKg: 20,
  },
  {
    id: 'tri-dips-serres',
    name: 'Dips serrés',
    muscleGroup: 'Triceps',
    zone: 'Haut du corps',
    equipment: 'Poids du corps',
    targetDetail: 'Triceps (masse globale) et deltoïdes antérieurs',
    instructions: [
      'Garde le buste le plus vertical possible et les coudes près du corps.',
      'Descends jusqu’à former un angle de 90° au niveau des coudes.',
      'Repousse en tendant les bras sans verrouiller brutalement les articulations.',
    ],
    defaultSets: 3,
    defaultReps: 10,
    defaultRestSeconds: 90,
    defaultWeightKg: 0,
  },
  {
    id: 'tri-kickback-haltere',
    name: 'Kickback haltère',
    muscleGroup: 'Triceps',
    zone: 'Haut du corps',
    equipment: 'Haltères',
    targetDetail: 'Contraction de pic sur la longue portion et le vaste latéral',
    instructions: [
      'Buste penché en appui sur un banc, bras parallèle au sol et coude collé au flanc.',
      'Tends l’avant-bras vers l’arrière jusqu’à l’alignement complet du bras.',
      'Maintiens 1 seconde en contraction puis reviens à 90° sans bouger le coude.',
    ],
    defaultSets: 3,
    defaultReps: 14,
    defaultRestSeconds: 60,
    defaultWeightKg: 8,
  },
  {
    id: 'tri-extension-nuque',
    name: 'Extension nuque haltère',
    muscleGroup: 'Triceps',
    zone: 'Haut du corps',
    equipment: 'Haltères',
    targetDetail: 'Étirement profond de la longue portion du triceps',
    instructions: [
      'Assis dos droit, tiens un haltère à deux mains au-dessus de la tête.',
      'Descends l’haltère derrière la nuque en gardant les coudes pointés vers le plafond.',
      'Remonte en tendant les bras et en gardant les abdominaux gainés.',
    ],
    defaultSets: 3,
    defaultReps: 12,
    defaultRestSeconds: 75,
    defaultWeightKg: 16,
  },
  {
    id: 'tri-developpe-couche-serre',
    name: 'Développé couché prise serrée',
    muscleGroup: 'Triceps',
    zone: 'Haut du corps',
    equipment: 'Barre',
    targetDetail: 'Force et volume global des triceps + intérieur pectoraux',
    instructions: [
      'Saisis la barre à largeur d’épaules (mains ni trop collées ni trop écartées).',
      'Descends la barre vers le bas de la poitrine en gardant les coudes près des côtes.',
      'Repousse fermement en sollicitant prioritairement les triceps.',
    ],
    defaultSets: 4,
    defaultReps: 8,
    defaultRestSeconds: 105,
    defaultWeightKg: 50,
  },

  // ==========================================================================
  // 6. ABDOMINAUX & GAINAGE (8 modules)
  // ==========================================================================
  {
    id: 'abdo-crunch',
    name: 'Crunch au sol / poulie haute',
    muscleGroup: 'Abdominaux & Gainage',
    zone: 'Abdominaux',
    equipment: 'Poids du corps',
    targetDetail: 'Grand droit de l’abdomen (partie supérieure)',
    instructions: [
      'Enroule la colonne thoracique en rapprochant les côtes du bassin (sans tirer sur la nuque).',
      'Expire complètement en haut du mouvement pour vider l’air et contracter fort.',
      'Redescends lentement en gardant les abdominaux sous tension.',
    ],
    defaultSets: 3,
    defaultReps: 20,
    defaultRestSeconds: 45,
    defaultWeightKg: 0,
  },
  {
    id: 'abdo-releves-jambes-suspendu',
    name: 'Relevés de jambes suspendu',
    muscleGroup: 'Abdominaux & Gainage',
    zone: 'Abdominaux',
    equipment: 'Poids du corps',
    targetDetail: 'Bas du grand droit et fléchisseurs de hanche',
    instructions: [
      'Suspends-toi à une barre fixe en stabilisant les épaules pour éviter le balancement.',
      'Monte les genoux ou les jambes tendues en enroulant le bassin vers le haut.',
      'Freine la descente de manière contrôlée.',
    ],
    defaultSets: 3,
    defaultReps: 12,
    defaultRestSeconds: 60,
    defaultWeightKg: 0,
  },
  {
    id: 'abdo-releves-bassin',
    name: 'Relevés de bassin au sol',
    muscleGroup: 'Abdominaux & Gainage',
    zone: 'Abdominaux',
    equipment: 'Poids du corps',
    targetDetail: 'Partie inférieure du grand droit',
    instructions: [
      'Allongé sur le dos, jambes levées à la verticale, bras le long du corps.',
      'Décolle lentement le bas du dos du sol en poussant les pieds vers le plafond.',
      'Repose vertèbre par vertèbre sans utiliser d’élan.',
    ],
    defaultSets: 3,
    defaultReps: 15,
    defaultRestSeconds: 45,
    defaultWeightKg: 0,
  },
  {
    id: 'abdo-planche-frontale',
    name: 'Planche / Gainage frontal',
    muscleGroup: 'Abdominaux & Gainage',
    zone: 'Abdominaux',
    equipment: 'Poids du corps',
    targetDetail: 'Transverse, grand droit et stabilité lombaire (1 rep = 10 s)',
    instructions: [
      'En appui sur les avant-bras, coudes sous les épaules, corps parfaitement aligné.',
      'Rentre le nombril, serre les fessiers et évite de creuser le bas du dos.',
      'Respire calmement et maintiens la tension (note la durée en dizaines de secondes ou secondes).',
    ],
    defaultSets: 3,
    defaultReps: 45,
    defaultRestSeconds: 45,
    defaultWeightKg: 0,
  },
  {
    id: 'abdo-gainage-lateral',
    name: 'Gainage latéral',
    muscleGroup: 'Abdominaux & Gainage',
    zone: 'Abdominaux',
    equipment: 'Poids du corps',
    targetDetail: 'Obliques externes/internes et carré des lombes',
    instructions: [
      'En appui sur un avant-bras et la tranche du pied, aligne épaules, bassin et chevilles.',
      'Pousse les hanches vers le haut pour ne pas laisser le bassin s’affaisser.',
      'Réalise le même temps de maintien de chaque côté.',
    ],
    defaultSets: 3,
    defaultReps: 35,
    defaultRestSeconds: 45,
    defaultWeightKg: 0,
  },
  {
    id: 'abdo-russian-twist',
    name: 'Russian Twist',
    muscleGroup: 'Abdominaux & Gainage',
    zone: 'Abdominaux',
    equipment: 'Poids du corps',
    targetDetail: 'Obliques et rotation contrôlée du tronc',
    instructions: [
      'Assis en équilibre sur les fessiers, buste incliné à 45° et dos droit.',
      'Tourne les épaules de gauche à droite en contrôlant chaque rotation.',
      'Garde le bassin stable et les abdominaux engagés en permanence.',
    ],
    defaultSets: 3,
    defaultReps: 20,
    defaultRestSeconds: 45,
    defaultWeightKg: 0,
  },
  {
    id: 'abdo-roue-abdominale',
    name: 'Roue abdominale / Ab-Wheel',
    muscleGroup: 'Abdominaux & Gainage',
    zone: 'Abdominaux',
    equipment: 'Poids du corps',
    targetDetail: 'Gainage anti-extension intense (grand droit & transverse)',
    instructions: [
      'À genoux, bassin légèrement rétroversé et abdominaux déjà contractés avant de partir.',
      'Fais rouler la roue devant toi aussi loin que possible sans jamais cambrer les lombaires.',
      'Ramène la roue vers les genoux en tirant avec les abdominaux.',
    ],
    defaultSets: 3,
    defaultReps: 10,
    defaultRestSeconds: 60,
    defaultWeightKg: 0,
  },
  {
    id: 'abdo-mountain-climbers',
    name: 'Mountain Climbers',
    muscleGroup: 'Abdominaux & Gainage',
    zone: 'Abdominaux',
    equipment: 'Poids du corps',
    targetDetail: 'Sangle abdominale dynamique et dépense métabolique',
    instructions: [
      'En position de pompe haute, mains sous les épaules et bassin bas.',
      'Ramène alternativement chaque genou vers la poitrine à un rythme contrôlé.',
      'Garde le dos plat et évite de faire rebondir les hanches.',
    ],
    defaultSets: 3,
    defaultReps: 24,
    defaultRestSeconds: 45,
    defaultWeightKg: 0,
  },

  // ==========================================================================
  // 7. QUADRICEPS (6 modules)
  // ==========================================================================
  {
    id: 'quad-squat-barre',
    name: 'Squat barre libre',
    muscleGroup: 'Quadriceps',
    zone: 'Bas du corps',
    equipment: 'Barre',
    targetDetail: 'Quadriceps, fessiers, adducteurs et gainage global',
    instructions: [
      'Barre posée sur les trapèzes, pieds largeur d’épaules légèrement ouverts vers l’extérieur.',
      'Inspire, gaine le tronc et descends jusqu’à au moins la parallèle en gardant les talons au sol.',
      'Remonte puissamment en poussant les genoux dans l’axe des pointes de pieds.',
    ],
    defaultSets: 4,
    defaultReps: 8,
    defaultRestSeconds: 150,
    defaultWeightKg: 70,
  },
  {
    id: 'quad-presse-cuisses',
    name: 'Presse à cuisses inclinée',
    muscleGroup: 'Quadriceps',
    zone: 'Bas du corps',
    equipment: 'Machine',
    targetDetail: 'Quadriceps et fessiers avec dos maintenu',
    instructions: [
      'Plaque le bas du dos et les fessiers contre le dossier pendant toute l’exécution.',
      'Descends le plateau de façon contrôlée jusqu’à ~90° aux genoux sans décoller le bassin.',
      'Pousse sans jamais verrouiller complètement les genoux en haut.',
    ],
    defaultSets: 4,
    defaultReps: 10,
    defaultRestSeconds: 120,
    defaultWeightKg: 110,
  },
  {
    id: 'quad-fentes-avant',
    name: 'Fentes avant / marchées',
    muscleGroup: 'Quadriceps',
    zone: 'Bas du corps',
    equipment: 'Haltères',
    targetDetail: 'Quadriceps, fessiers et équilibre unilatéral',
    instructions: [
      'Fais un grand pas vers l’avant en gardant le buste droit et gainé.',
      'Descends le genou arrière près du sol en gardant le talon avant bien ancré.',
      'Pousse dans le talon avant pour remonter ou enchaîner le pas suivant.',
    ],
    defaultSets: 3,
    defaultReps: 12,
    defaultRestSeconds: 90,
    defaultWeightKg: 14,
  },
  {
    id: 'quad-squat-bulgare',
    name: 'Squat bulgare',
    muscleGroup: 'Quadriceps',
    zone: 'Bas du corps',
    equipment: 'Haltères',
    targetDetail: 'Quadriceps et fessiers en unilatéral intense',
    instructions: [
      'Pose le coup de pied arrière sur un banc, pied avant suffisamment avancé.',
      'Descends verticalement en contrôlant l’alignement du genou avant.',
      'Remonte en poussant fort dans tout le pied avant.',
    ],
    defaultSets: 3,
    defaultReps: 10,
    defaultRestSeconds: 90,
    defaultWeightKg: 14,
  },
  {
    id: 'quad-leg-extension',
    name: 'Leg Extension',
    muscleGroup: 'Quadriceps',
    zone: 'Bas du corps',
    equipment: 'Machine',
    targetDetail: 'Isolation directe des 4 chefs du quadriceps',
    instructions: [
      'Aligne l’axe du genou avec l’axe de rotation de la machine et cale le boudin sur les chevilles.',
      'Tends les jambes de façon fluide et contracte 1 seconde en position haute.',
      'Redescends lentement sans laisser retomber les plaques.',
    ],
    defaultSets: 3,
    defaultReps: 14,
    defaultRestSeconds: 75,
    defaultWeightKg: 40,
  },
  {
    id: 'quad-goblet-squat',
    name: 'Goblet Squat haltère',
    muscleGroup: 'Quadriceps',
    zone: 'Bas du corps',
    equipment: 'Haltères',
    targetDetail: 'Quadriceps, mobilité de hanches et posture verticale',
    instructions: [
      'Tiens un haltère contre la poitrine, coudes vers le bas.',
      'Descends profondément entre les genoux en gardant le buste très droit.',
      'Remonte en poussant sur les talons et en serrant les fessiers.',
    ],
    defaultSets: 3,
    defaultReps: 12,
    defaultRestSeconds: 90,
    defaultWeightKg: 20,
  },

  // ==========================================================================
  // 8. ISCHIO-JAMBIERS & FESSIERS (5 modules)
  // ==========================================================================
  {
    id: 'isch-souleve-terre-roumain',
    name: 'Soulevé de terre jambes tendues / Roumain',
    muscleGroup: 'Ischio-jambiers & Fessiers',
    zone: 'Bas du corps',
    equipment: 'Barre',
    targetDetail: 'Étirement profond des ischio-jambiers et fessiers',
    instructions: [
      'Genoux très légèrement déverrouillés, pousse les hanches loin vers l’arrière.',
      'Laisse glisser la barre le long des cuisses en gardant le dos parfaitement droit.',
      'Remonte en contractant fortement les fessiers dès que les ischios sont bien étirés.',
    ],
    defaultSets: 4,
    defaultReps: 10,
    defaultRestSeconds: 120,
    defaultWeightKg: 60,
  },
  {
    id: 'isch-leg-curl',
    name: 'Leg Curl allongé / assis',
    muscleGroup: 'Ischio-jambiers & Fessiers',
    zone: 'Bas du corps',
    equipment: 'Machine',
    targetDetail: 'Isolation stricte des ischio-jambiers',
    instructions: [
      'Plaque les hanches contre le banc et place le boudin juste au-dessus des talons.',
      'Fléchis les genoux jusqu’à la contraction maximale des ischios.',
      'Freine la phase de retour sur 2 à 3 secondes.',
    ],
    defaultSets: 3,
    defaultReps: 12,
    defaultRestSeconds: 75,
    defaultWeightKg: 35,
  },
  {
    id: 'isch-hip-thrust',
    name: 'Hip Thrust barre',
    muscleGroup: 'Ischio-jambiers & Fessiers',
    zone: 'Bas du corps',
    equipment: 'Barre',
    targetDetail: 'Recrutement maximal des grands fessiers',
    instructions: [
      'Omoplates en appui sur le banc, barre protégée par un coussin sur le pli des hanches.',
      'Pousse dans les talons pour aligner épaules, bassin et genoux (tibias verticaux en haut).',
      'Marque 1 seconde de contraction fessière en haut sans cambrer le bas du dos.',
    ],
    defaultSets: 4,
    defaultReps: 10,
    defaultRestSeconds: 105,
    defaultWeightKg: 60,
  },
  {
    id: 'isch-pont-fessier',
    name: 'Pont fessier',
    muscleGroup: 'Ischio-jambiers & Fessiers',
    zone: 'Bas du corps',
    equipment: 'Poids du corps',
    targetDetail: 'Fessiers, ischios et stabilisation pelvienne',
    instructions: [
      'Allongé sur le dos, genoux fléchis et talons proches des fessiers.',
      'Élève le bassin en poussant dans les talons et en serrant fort les fessiers en haut.',
      'Redescends de manière contrôlée sans poser complètement le bassin entre les reps.',
    ],
    defaultSets: 3,
    defaultReps: 16,
    defaultRestSeconds: 60,
    defaultWeightKg: 0,
  },
  {
    id: 'isch-fentes-arriere',
    name: 'Fentes arrière',
    muscleGroup: 'Ischio-jambiers & Fessiers',
    zone: 'Bas du corps',
    equipment: 'Haltères',
    targetDetail: 'Fessiers et ischios avec moins de contrainte sur les genoux',
    instructions: [
      'Recule une jambe en fléchissant le genou arrière vers le sol, buste légèrement penché.',
      'Garde le poids du corps sur le talon avant pour cibler le fessier.',
      'Ramène la jambe arrière en poussant puissamment dans la jambe d’appui.',
    ],
    defaultSets: 3,
    defaultReps: 12,
    defaultRestSeconds: 90,
    defaultWeightKg: 14,
  },

  // ==========================================================================
  // 9. MOLLETS (3 modules)
  // ==========================================================================
  {
    id: 'mol-extensions-debout',
    name: 'Extensions mollets debout',
    muscleGroup: 'Mollets',
    zone: 'Bas du corps',
    equipment: 'Machine',
    targetDetail: 'Gastrocnémiens (jumeaux interne et externe)',
    instructions: [
      'Avant-pieds posés sur une cale, descends les talons au maximum pour étirer les mollets.',
      'Monte le plus haut possible sur la pointe des pieds en marquant 1 seconde en haut.',
      'Évite de rebondir en bas pour ne pas utiliser l’élasticité du tendon d’Achille.',
    ],
    defaultSets: 4,
    defaultReps: 15,
    defaultRestSeconds: 60,
    defaultWeightKg: 40,
  },
  {
    id: 'mol-extensions-assis',
    name: 'Extensions mollets assis',
    muscleGroup: 'Mollets',
    zone: 'Bas du corps',
    equipment: 'Machine',
    targetDetail: 'Soléaire (largeur et profondeur du bas de jambe)',
    instructions: [
      'Genoux fléchis à 90° sous les coussins, amplitude complète du bas vers le haut.',
      'Contrôle chaque montée avec 1 seconde d’arrêt au sommet.',
      'Redescends lentement jusqu’à l’étirement complet.',
    ],
    defaultSets: 3,
    defaultReps: 16,
    defaultRestSeconds: 60,
    defaultWeightKg: 30,
  },
  {
    id: 'mol-presse',
    name: 'Mollets à la presse',
    muscleGroup: 'Mollets',
    zone: 'Bas du corps',
    equipment: 'Machine',
    targetDetail: 'Gastrocnémiens sous charge lourde et contrôlée',
    instructions: [
      'Place uniquement la pointe des pieds sur le bord inférieur du plateau, genoux presque tendus.',
      'Pousse le plateau avec les chevilles en amplitude maximale.',
      'Freine le retour en étirant bien les mollets à chaque répétition.',
    ],
    defaultSets: 3,
    defaultReps: 15,
    defaultRestSeconds: 60,
    defaultWeightKg: 70,
  },
];

export function getExercisesByMuscleGroup(
  group: MuscleGroupName
): ExerciseModule[] {
  return EXERCISE_LIBRARY.filter((ex) => ex.muscleGroup === group);
}

/**
 * Adapte automatiquement séries, répétitions et temps de repos d'un exercice
 * selon la morphologie de l'utilisateur (Ectomorphe, Mésomorphe, Endomorphe).
 */
export function adaptExerciseToMorphology(
  exercise: ExerciseModule,
  morphologie: Morphologie
): {
  sets: number;
  reps: number;
  restSeconds: number;
  weightKg: number;
} {
  if (morphologie === 'ectomorphe') {
    return {
      sets: exercise.defaultSets,
      reps: Math.max(6, Math.min(exercise.defaultReps, 10)),
      restSeconds: Math.max(exercise.defaultRestSeconds, 120),
      weightKg: exercise.defaultWeightKg,
    };
  }
  if (morphologie === 'endomorphe') {
    return {
      sets: exercise.defaultSets,
      reps: Math.min(25, Math.max(exercise.defaultReps, 12)),
      restSeconds: Math.min(exercise.defaultRestSeconds, 60),
      weightKg: exercise.defaultWeightKg,
    };
  }
  return {
    sets: exercise.defaultSets,
    reps: exercise.defaultReps,
    restSeconds: exercise.defaultRestSeconds,
    weightKg: exercise.defaultWeightKg,
  };
}

