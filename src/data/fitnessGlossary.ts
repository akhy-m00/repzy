/**
 * REPZY — Base de Connaissances Pédagogique (Exercices & Termes Techniques)
 * -------------------------------------------------------------------------
 * Conserve le vrai vocabulaire professionnel du sport et de la physiologie,
 * tout en l'accompagnant d'une courte parenthèse explicative et d'une fiche
 * détaillée avec exemple concret au clic.
 */

export interface ExerciseGuideEntry {
  key: string;
  aliases: string[];
  name: string;
  shortHint: string;
  targetMuscles: string;
  simpleExplanation: string;
  steps: [string, string, string];
  concreteExample: string;
  mistakeToAvoid: string;
}

export interface TermGlossaryEntry {
  key: string;
  aliases: string[];
  term: string;
  shortHint: string;
  simpleExplanation: string;
  concreteExample: string;
}

function normalizeLookup(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/^finisher\s*:\s*/i, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

// ============================================================================
// A. DICTIONNAIRE DES EXERCICES (EXERCISES_GUIDE)
// ============================================================================

export const EXERCISES_GUIDE: ExerciseGuideEntry[] = [
  {
    key: 'developpe-couche',
    aliases: ['developpe couche', 'developpe couche barre', 'developpe couche halteres', 'bench press'],
    name: 'Développé couché',
    shortHint: 'poussée allongé sur un banc pour les pectoraux',
    targetMuscles: 'Pectoraux, épaules avant, triceps',
    simpleExplanation:
      'Tu t’allonges sur le dos sur un banc plat, tu saisis la barre (ou deux haltères) au-dessus de ta poitrine et tu la pousses vers le haut en contrôlant la descente.',
    steps: [
      'Pieds bien ancrés au sol, omoplates serrées contre le banc et mains un peu plus larges que les épaules.',
      'Descends la barre lentement jusqu’au milieu de la poitrine en gardant les coudes à environ 45° du buste.',
      'Pousse fermement vers le haut en expirant jusqu’à tendre les bras sans verrouiller brutalement les coudes.',
    ],
    concreteExample:
      'Exemple : commence avec la barre à vide (20 kg) ou deux haltères légers de 6 à 8 kg pour bien sentir la poitrine travailler avant d’ajouter du poids.',
    mistakeToAvoid:
      'Ne décolle pas les fesses du banc et ne fais pas rebondir la barre sur la poitrine.',
  },
  {
    key: 'developpe-incline',
    aliases: ['developpe incline', 'developpe incline barre', 'developpe incline halteres'],
    name: 'Développé incliné',
    shortHint: 'poussée sur banc incliné pour le haut des pectoraux',
    targetMuscles: 'Haut des pectoraux, épaules avant, triceps',
    simpleExplanation:
      'Même principe que le développé couché, mais sur un banc incliné à 30° pour cibler davantage le haut de la poitrine et les épaules.',
    steps: [
      'Règle le dossier du banc à environ 30° (pas trop droit pour ne pas tout mettre sur les épaules).',
      'Descends les haltères ou la barre vers le haut de la poitrine (sous les clavicules) en contrôlant.',
      'Pousse de façon symétrique vers le haut en gardant les épaules basses et collées au dossier.',
    ],
    concreteExample:
      'Exemple : utilise environ 15 à 20 % moins lourd que ton développé couché plat (ex. deux haltères de 10–12 kg si tu pousses 30 kg à plat).',
    mistakeToAvoid:
      'Ne cambre pas excessivement le bas du dos et n’incline pas le banc à plus de 45°.',
  },
  {
    key: 'squat-barre',
    aliases: ['squat', 'squat barre', 'squat barre libre', 'squat barre dynamique', 'front squat', 'front squat barre'],
    name: 'Squat barre',
    shortHint: 'flexion des jambes avec barre sur les épaules',
    targetMuscles: 'Quadriceps (avant des cuisses), fessiers, gainage',
    simpleExplanation:
      'Tu places la barre sur le haut de ton dos (trapèzes), tu plies les jambes comme pour t’asseoir sur une chaise basse, puis tu pousses dans le sol pour te relever.',
    steps: [
      'Pieds largeur d’épaules, pointes légèrement ouvertes vers l’extérieur, buste fier et abdos gainés.',
      'Inspire, pousse les hanches vers l’arrière et descends jusqu’à ce que tes cuisses soient parallèles au sol.',
      'Pousse fort sur tout le pied (surtout le talon et le milieu du pied) pour remonter en expirant.',
    ],
    concreteExample:
      'Exemple : fais tes 2 premières séries à vide (poids du corps puis barre à vide de 20 kg) pour trouver ton équilibre avant de charger.',
    mistakeToAvoid:
      'Ne laisse pas tes genoux rentrer vers l’intérieur lors de la remontée et n’arrondis jamais le bas du dos.',
  },
  {
    key: 'goblet-squat',
    aliases: ['goblet squat', 'goblet squat haltere'],
    name: 'Goblet Squat',
    shortHint: 'squat en tenant un haltère contre la poitrine',
    targetMuscles: 'Quadriceps, fessiers, sangle abdominale',
    simpleExplanation:
      'Tu tiens un haltère verticalement contre ta poitrine à deux mains et tu effectues une flexion de jambes profonde tout en gardant le buste droit.',
    steps: [
      'Tiens l’haltère collé contre ton sternum, coudes pointés vers le bas.',
      'Descends entre tes genoux en gardant le dos bien droit et les talons collés au sol.',
      'Remonte en contractant les cuisses et les fessiers.',
    ],
    concreteExample:
      'Exemple : un haltère de 12 à 16 kg suffit largement pour travailler proprement sur 12 répétitions.',
    mistakeToAvoid:
      'Ne laisse pas l’haltère s’éloigner de ta poitrine, sinon ton bas du dos va compenser.',
  },
  {
    key: 'rowing-barre',
    aliases: ['rowing barre', 'rowing barre buste penche', 'rowing pendlay', 'rowing pendlay barre'],
    name: 'Rowing barre',
    shortHint: 'tirage de la barre vers le ventre pour muscler le dos',
    targetMuscles: 'Milieu du dos, grand dorsal, arrière d’épaules, biceps',
    simpleExplanation:
      'Debout, buste penché vers l’avant avec le dos plat, tu tires la barre vers le bas de ton ventre en serrant les omoplates l’une contre l’autre.',
    steps: [
      'Penche le buste à environ 45°, genoux légèrement fléchis et dos parfaitement droit.',
      'Tire la barre vers ton nombril en amenant tes coudes vers l’arrière, proche du corps.',
      'Marque une courte pause en haut en serrant le dos, puis redescends la barre sous contrôle.',
    ],
    concreteExample:
      'Exemple : démarre avec 30 kg au total (barre 20 kg + 5 kg par côté) pour bien sentir les muscles du dos plutôt que les bras.',
    mistakeToAvoid:
      'N’arrondis pas le dos et ne donne pas de grands coups de reins pour tricher la montée.',
  },
  {
    key: 'rowing-poulie',
    aliases: ['tirage horizontal', 'tirage horizontal poulie', 'rowing poulie', 'rowing poulie rapide'],
    name: 'Tirage horizontal poulie',
    shortHint: 'tirage assis à la poulie pour épaissir le dos',
    targetMuscles: 'Milieu du dos, grand dorsal, biceps',
    simpleExplanation:
      'Assis face à la machine à poulie basse, tu tires la poignée vers ton ventre en gardant la poitrine sortie et le dos droit.',
    steps: [
      'Cale tes pieds, garde les genoux légèrement pliés et redresse la poitrine.',
      'Tire la poignée vers le nombril en serrant les omoplates vers l’arrière.',
      'Reviens lentement bras tendus sans te laisser emporter vers l’avant.',
    ],
    concreteExample:
      'Exemple : choisis une plaque modérée (ex. 35–45 kg) où tu peux tenir 1 seconde de contraction en fin de tirage.',
    mistakeToAvoid:
      'Ne te balance pas d’avant en arrière avec le bas du dos.',
  },
  {
    key: 'developpe-militaire',
    aliases: ['developpe militaire', 'developpe militaire barre', 'developpe militaire halteres', 'overhead press'],
    name: 'Développé militaire',
    shortHint: 'poussée verticale au-dessus de la tête pour les épaules',
    targetMuscles: 'Épaules (deltoïdes), triceps, gainage profond',
    simpleExplanation:
      'Debout ou assis, tu pousses une barre ou deux haltères depuis le haut de ta poitrine jusqu’au-dessus de ta tête.',
    steps: [
      'Place la barre au niveau des clavicules, coudes légèrement devant la barre, abdos et fessiers serrés.',
      'Pousse verticalement vers le plafond en passant la tête légèrement vers l’avant dès que la barre la dépasse.',
      'Redescends avec contrôle jusqu’aux clavicules sans relâcher le gainage.',
    ],
    concreteExample:
      'Exemple : commence avec la barre à vide (20 kg) ou deux haltères de 8 kg ; les épaules fatiguent vite, la précision prime sur la charge.',
    mistakeToAvoid:
      'Ne cambre pas excessivement les lombaires pour compenser une charge trop lourde.',
  },
  {
    key: 'souleve-terre-roumain',
    aliases: ['souleve de terre roumain', 'souleve terre roumain', 'rdl'],
    name: 'Soulevé de terre roumain',
    shortHint: 'flexion de hanches pour l’arrière des cuisses et les fessiers',
    targetMuscles: 'Ischio-jambiers (arrière des cuisses), fessiers, lombaires',
    simpleExplanation:
      'Debout barre en mains, tu pousses les fesses loin vers l’arrière en gardant le dos plat et les jambes presque tendues pour étirer l’arrière des cuisses, puis tu te redresses.',
    steps: [
      'Saisis la barre contre tes cuisses, épaules tirées vers l’arrière et genoux très légèrement déverrouillés.',
      'Pousse les fesses vers l’arrière en laissant la barre glisser le long des cuisses jusqu’à mi-tibia.',
      'Dès que tu sens un bon étirement derrière les cuisses, contracte les fessiers pour remonter droit.',
    ],
    concreteExample:
      'Exemple : 40 kg au total (barre 20 kg + 10 kg par côté) est une excellente base pour apprendre le mouvement de charnière de hanches.',
    mistakeToAvoid:
      'N’éloigne jamais la barre de tes jambes et ne descends pas au point d’arrondir le bas du dos.',
  },
  {
    key: 'tractions',
    aliases: ['tractions', 'tractions pronation', 'tractions supination', 'tirage vertical', 'tirage vertical poulie', 'tirage vertical poulie haute'],
    name: 'Tractions / Tirage vertical',
    shortHint: 'tirage vers le bas ou poids du corps pour la largeur du dos',
    targetMuscles: 'Grand dorsal (largeur du dos), biceps, avant-bras',
    simpleExplanation:
      'Tu tires ton menton au-dessus d’une barre fixe (tractions) ou tu tires la barre d’une poulie haute vers le haut de ta poitrine (tirage vertical).',
    steps: [
      'Saisis la barre légèrement plus large que les épaules et abaisse tes épaules avant de tirer.',
      'Amène les coudes vers les côtes en sortant la poitrine vers la barre.',
      'Redescends complètement bras presque tendus en contrôlant le retour.',
    ],
    concreteExample:
      'Exemple : si les tractions au poids du corps sont trop dures, utilise un élastique d’assistance ou le tirage vertical à la poulie (35–45 kg).',
    mistakeToAvoid:
      'Ne donne pas d’élan avec les jambes et ne hausse pas les épaules vers les oreilles.',
  },
  {
    key: 'dips',
    aliases: ['dips', 'dips barres paralleles', 'dips lestes'],
    name: 'Dips',
    shortHint: 'pompes verticales entre deux barres parallèles',
    targetMuscles: 'Bas des pectoraux, triceps, épaules avant',
    simpleExplanation:
      'En appui sur les mains entre deux barres parallèles, tu descends le corps en pliant les coudes puis tu pousses fort pour remonter.',
    steps: [
      'Monte sur les barres bras tendus, épaules basses et buste légèrement penché vers l’avant.',
      'Descends doucement jusqu’à ce que tes coudes atteignent environ 90°.',
      'Pousse pour revenir bras tendus sans casser les poignets.',
    ],
    concreteExample:
      'Exemple : démarre au poids du corps (0 kg) ou sur machine assistée avant d’ajouter un lest de 5 kg.',
    mistakeToAvoid:
      'Ne descends pas trop bas si tu ressens une tension à l’avant de l’épaule.',
  },
  {
    key: 'pompes',
    aliases: ['appui avant', 'appui avant leste', 'appui avant pompes', 'pompes', 'pompes cadencees'],
    name: 'Appui avant / Pompes',
    shortHint: 'poussée au sol au poids du corps pour pectoraux et bras',
    targetMuscles: 'Pectoraux, triceps, épaules, gainage abdominal',
    simpleExplanation:
      'Face au sol en position de planche sur les mains et les pointes de pieds, tu plies les bras pour approcher la poitrine du sol puis tu repousses.',
    steps: [
      'Mains légèrement plus larges que les épaules, corps aligné des talons à la tête (abdos et fessiers serrés).',
      'Descends la poitrine à quelques centimètres du sol avec les coudes à 45° du corps.',
      'Pousse fort dans le sol pour remonter en gardant le bassin parfaitement stable.',
    ],
    concreteExample:
      'Exemple : commence par 3 séries de 10–12 répétitions à 0 kg (ou mains surélevées sur un banc si besoin), puis ajoute un gilet ou disque lesté quand 15 reps deviennent faciles.',
    mistakeToAvoid:
      'Ne laisse pas le bassin s’affaisser vers le sol et n’écarte pas les coudes à 90°.',
  },
  {
    key: 'elevations-laterales',
    aliases: ['elevations laterales', 'elevations laterales halteres'],
    name: 'Élévations latérales',
    shortHint: 'ouverture des bras sur les côtés pour élargir les épaules',
    targetMuscles: 'Deltoïdes latéraux (galbe des épaules)',
    simpleExplanation:
      'Debout avec un haltère léger dans chaque main, tu lèves les bras sur les côtés jusqu’à hauteur d’épaules puis tu redescends lentement.',
    steps: [
      'Tiens les haltères le long des cuisses, coudes très légèrement pliés.',
      'Lève les bras sur les côtés (comme pour former un T) jusqu’à hauteur d’épaules.',
      'Freine la descente sur 2 secondes sans laisser tomber les poids.',
    ],
    concreteExample:
      'Exemple : des haltères de 4 à 8 kg suffisent pour sentir une forte brûlure propre dans les épaules.',
    mistakeToAvoid:
      'Ne balance pas le buste pour lancer des haltères trop lourds et ne monte pas au-dessus des épaules.',
  },
  {
    key: 'curl-biceps',
    aliases: ['curl', 'curl biceps', 'curl barre', 'curl barre ez', 'curl barre droite', 'curl incline', 'curl incline halteres'],
    name: 'Curl biceps',
    shortHint: 'flexion des avant-bras pour muscler les biceps',
    targetMuscles: 'Biceps, avant-bras',
    simpleExplanation:
      'Debout ou assis sur banc incliné, tu plies les coudes pour monter la barre ou les haltères vers tes épaules en gardant les bras collés au buste.',
    steps: [
      'Coudes fixes près des côtes, paumes tournées vers le haut.',
      'Monte la charge en contractant fort les biceps sans avancer les coudes.',
      'Redescends lentement jusqu’à tendre presque complètement les bras.',
    ],
    concreteExample:
      'Exemple : 2 haltères de 8 à 10 kg ou une barre EZ à 20–25 kg pour 10 à 12 répétitions propres.',
    mistakeToAvoid:
      'Ne balance pas le bas du dos vers l’arrière pour aider la montée.',
  },
  {
    key: 'extensions-triceps',
    aliases: ['extensions triceps', 'extensions triceps poulie', 'extensions triceps poulie corde', 'barre au front', 'barre au front ez'],
    name: 'Extensions triceps',
    shortHint: 'extension des bras pour muscler l’arrière du bras',
    targetMuscles: 'Triceps (arrière des bras)',
    simpleExplanation:
      'À la poulie haute ou allongé (barre au front), tu tends complètement les avant-bras en gardant les coudes immobiles pour isoler l’arrière du bras.',
    steps: [
      'Verrouille tes coudes contre tes flancs (poulie) ou pointés vers le plafond (barre au front).',
      'Tends les bras complètement en écartant légèrement la corde en bas du mouvement.',
      'Remonte lentement jusqu’à 90° sans décoller les coudes.',
    ],
    concreteExample:
      'Exemple : commence à 15–20 kg à la poulie corde pour 12 répétitions bien contrôlées.',
    mistakeToAvoid:
      'Ne laisse pas tes coudes s’écarter sur les côtés ni tes épaules s’enrouler.',
  },
  {
    key: 'presse-cuisses',
    aliases: ['presse a cuisses', 'presse a cuisses inclinee', 'presse cuisses'],
    name: 'Presse à cuisses',
    shortHint: 'poussée des jambes assis sur machine guidée',
    targetMuscles: 'Quadriceps, fessiers, ischio-jambiers',
    simpleExplanation:
      'Assis dos calé contre le siège, tu pousses un plateau chargé avec tes pieds pour développer la force des jambes en toute sécurité.',
    steps: [
      'Place tes pieds largeur d’épaules au milieu du plateau et plaque bien le bas du dos au siège.',
      'Déverrouille les sécurités et descends le plateau jusqu’à plier les genoux à 90°.',
      'Repousse le plateau sans jamais verrouiller les genoux à bloc en haut.',
    ],
    concreteExample:
      'Exemple : commence avec 60 à 80 kg sur la presse (la machine guidée permet de pousser plus lourd qu’au squat libre).',
    mistakeToAvoid:
      'Ne tends jamais les jambes en hyper-extension (verrouillage complet des genoux) et ne décolle pas les fesses du dossier.',
  },
  {
    key: 'leg-curl',
    aliases: ['leg curl', 'leg curl couche', 'leg curl assis'],
    name: 'Leg curl',
    shortHint: 'flexion des genoux sur machine pour l’arrière des cuisses',
    targetMuscles: 'Ischio-jambiers (arrière des cuisses)',
    simpleExplanation:
      'Allongé sur le ventre ou assis sur la machine, tu ramènes le boudin vers tes fesses en pliant les genoux.',
    steps: [
      'Ajuste le boudin juste au-dessus des talons (tendon d’Achille).',
      'Plie les genoux de façon fluide en gardant les hanches plaquées au coussin.',
      'Freine le retour sur 2 secondes sans laisser les plaques claquer.',
    ],
    concreteExample:
      'Exemple : charge 25 à 35 kg pour 10 à 12 répétitions avec une pause d’une demi-seconde en contraction.',
    mistakeToAvoid:
      'Ne décolle pas le bassin du banc pendant l’effort.',
  },
  {
    key: 'leg-extension',
    aliases: ['leg extension'],
    name: 'Leg extension',
    shortHint: 'extension des genoux assis pour l’avant des cuisses',
    targetMuscles: 'Quadriceps (avant des cuisses)',
    simpleExplanation:
      'Assis sur la machine, tu tends les jambes devant toi contre le boudin pour isoler les quadriceps.',
    steps: [
      'Cale le dossier pour que tes genoux soient alignés avec l’axe de rotation de la machine.',
      'Tends les jambes jusqu’à l’horizontale en contractant fort le devant des cuisses.',
      'Redescends lentement sans relâcher la tension.',
    ],
    concreteExample:
      'Exemple : 30 à 40 kg sur 12 répétitions pour finir les quadriceps en douceur.',
    mistakeToAvoid:
      'Ne donne pas d’à-coups brusques au démarrage pour protéger les genoux.',
  },
  {
    key: 'fentes',
    aliases: ['fentes', 'fentes bulgares', 'fentes bulgares halteres', 'fentes arriere barre', 'fentes marchees', 'fentes marchees halteres'],
    name: 'Fentes (Bulgares / Marchées)',
    shortHint: 'flexion sur une jambe pour fessiers, cuisses et équilibre',
    targetMuscles: 'Quadriceps, fessiers, stabilisateurs de hanche',
    simpleExplanation:
      'Une jambe devant, l’autre derrière (ou pied arrière surélevé sur un banc pour les fentes bulgares), tu descends le genou arrière vers le sol puis tu repousses.',
    steps: [
      'Garde le buste droit, abdos gainés et poids réparti sur la jambe avant.',
      'Descends verticalement jusqu’à ce que le genou arrière frôle le sol.',
      'Pousse dans le talon avant pour remonter en gardant le genou aligné avec le pied.',
    ],
    concreteExample:
      'Exemple : commence au poids du corps (0 kg) ou avec 2 haltères de 6–8 kg pour maîtriser l’équilibre.',
    mistakeToAvoid:
      'Ne laisse pas ton genou avant partir vers l’intérieur.',
  },
  {
    key: 'hip-thrust',
    aliases: ['hip thrust', 'hip thrust barre'],
    name: 'Hip Thrust barre',
    shortHint: 'extension de hanches dos sur banc pour les fessiers',
    targetMuscles: 'Fessiers, ischio-jambiers',
    simpleExplanation:
      'Le haut du dos appuyé contre un banc et la barre posée sur le bassin (avec un coussin), tu pousses les hanches vers le plafond en serrant fort les fessiers.',
    steps: [
      'Appuie le bas des omoplates sur le banc, pieds à plat au sol (tibias verticaux en haut).',
      'Pousse dans les talons pour aligner épaules, hanches et genoux à l’horizontale.',
      'Tiens 1 seconde fessiers contractés en haut, puis redescends avec contrôle.',
    ],
    concreteExample:
      'Exemple : 40 à 60 kg avec un pad de protection sur la barre pour 10–12 répétitions.',
    mistakeToAvoid:
      'Ne cambre pas le bas du dos en haut : garde le menton légèrement rentré vers la poitrine.',
  },
  {
    key: 'mollets',
    aliases: ['mollets', 'mollets debout', 'extensions mollets debout', 'mollets assis'],
    name: 'Extensions mollets',
    shortHint: 'montée sur pointes de pieds pour renforcer les mollets',
    targetMuscles: 'Mollets (gastrocnémiens et soléaires)',
    simpleExplanation:
      'Debout ou assis sur une cale, tu descends les talons pour étirer les mollets puis tu montes le plus haut possible sur la pointe des pieds.',
    steps: [
      'Place l’avant des pieds sur la cale et descends les talons en bas 1 seconde.',
      'Monte haut sur les pointes en gardant les chevilles bien droites.',
      'Redescends lentement pour éviter l’effet rebond.',
    ],
    concreteExample:
      'Exemple : 30–40 kg sur 12 à 15 répétitions lentes (2 secondes de descente).',
    mistakeToAvoid:
      'Ne fais pas de petits rebonds rapides qui annulent le travail musculaire.',
  },
  {
    key: 'face-pull',
    aliases: ['face pull', 'face pull poulie', 'face pull poulie haute', 'ecartes poulie', 'ecartes poulie vis a vis'],
    name: 'Face pull / Poulie posture',
    shortHint: 'tirage vers le visage pour l’arrière d’épaules et la posture',
    targetMuscles: 'Arrière des épaules, trapèzes moyens, coiffe des rotateurs',
    simpleExplanation:
      'Debout face à la poulie haute équipée d’une corde, tu tires les mains vers ton front/tes oreilles en ouvrant les coudes vers l’extérieur.',
    steps: [
      'Saisis la corde pouces vers toi et recule de deux pas pour mettre en tension.',
      'Tire la corde vers ton visage en écartant les mains et en gardant les coudes hauts.',
      'Serre le haut du dos 1 seconde puis reviens lentement.',
    ],
    concreteExample:
      'Exemple : 15 à 20 kg sur 12–15 répétitions propres — idéal pour la santé des épaules.',
    mistakeToAvoid:
      'Ne charge pas trop lourd au point de devoir te pencher en arrière.',
  },
  {
    key: 'gainage-dynamique',
    aliases: ['gainage', 'gainage dynamique', 'gainage dynamique commando'],
    name: 'Gainage dynamique',
    shortHint: 'planche en mouvement pour renforcer la ceinture abdominale',
    targetMuscles: 'Abdominaux profonds, épaules, lombaires',
    simpleExplanation:
      'En position de planche, tu alternes passage sur les avant-bras et sur les mains (ou montées de genoux) tout en gardant le bassin immobile.',
    steps: [
      'Démarre en planche sur les avant-bras, corps droit et abdos contractés.',
      'Passe sur une main puis l’autre pour te retrouver en position de pompe, puis redescends.',
      'Alterne le bras qui initie le mouvement à chaque répétition.',
    ],
    concreteExample:
      'Exemple : 3 séries de 10 à 12 allers-retours (0 kg) en respirant calmement.',
    mistakeToAvoid:
      'Ne laisse pas tes hanches se balancer fortement de gauche à droite.',
  },
  {
    key: 'kettlebell-swings',
    aliases: ['kettlebell swings', 'swings'],
    name: 'Kettlebell Swings',
    shortHint: 'balancier explosif des hanches pour cardio et chaîne postérieure',
    targetMuscles: 'Fessiers, ischio-jambiers, dos, cardio',
    simpleExplanation:
      'Pieds écartés, tu fais passer un kettlebell entre tes jambes puis tu le projettes à hauteur d’épaules grâce à une extension rapide des hanches (pas avec les bras).',
    steps: [
      'Penche le buste dos plat en poussant les fesses en arrière pour laisser passer le kettlebell entre les cuisses.',
      'Tends brusquement les hanches en contractant fessiers et abdos : le poids monte tout seul à hauteur de poitrine.',
      'Accompagne la descente entre les jambes et enchaîne de façon fluide.',
    ],
    concreteExample:
      'Exemple : commence avec un kettlebell de 12 à 16 kg pour 12 à 15 répétitions dynamiques.',
    mistakeToAvoid:
      'Ne tire pas le poids à la force des épaules et n’arrondis jamais le bas du dos.',
  },
  {
    key: 'burpees-controles',
    aliases: ['burpees', 'burpees controles'],
    name: 'Burpees contrôlés',
    shortHint: 'enchaînement complet debout-sol-debout pour brûler un maximum',
    targetMuscles: 'Corps entier & système cardiovasculaire',
    simpleExplanation:
      'Depuis la position debout, tu poses les mains au sol, recules les pieds en planche, fais une pompe (optionnel), ramènes les pieds et te redresses avec un petit saut.',
    steps: [
      'Plie les jambes, pose les mains au sol et recule les pieds en position de planche gainée.',
      'Ramène les pieds vers les mains d’un bond (ou un pied après l’autre pour plus de contrôle).',
      'Redresse-toi complètement avec les bras vers le ciel et enchaîne à rythme régulier.',
    ],
    concreteExample:
      'Exemple : 3 séries de 10 à 12 répétitions fluides avec 60 s de repos en fin de séance.',
    mistakeToAvoid:
      'Ne t’écrase pas le bas du dos en position de planche : garde les abdos serrés.',
  },
];

// ============================================================================
// B. DICTIONNAIRE DES TERMES TECHNIQUES (TERMS_GLOSSARY)
// ============================================================================

export const TERMS_GLOSSARY: TermGlossaryEntry[] = [
  {
    key: 'bmr',
    aliases: ['bmr', 'metabolisme de base'],
    term: 'BMR',
    shortHint: 'calories brûlées au repos absolu',
    simpleExplanation:
      'Le BMR (Basal Metabolic Rate) est le nombre minimal de calories que ton corps consomme en 24h juste pour fonctionner (respirer, faire battre le cœur, maintenir ta température), même si tu restais allongé toute la journée. REPZY interdit toujours de manger en dessous de ce seuil.',
    concreteExample:
      'Exemple : si ton BMR est de 1 630 kcal, c’est ton plancher de sécurité vital — même en perte de gras, tu ne descendras jamais sous 1 630 kcal/jour.',
  },
  {
    key: 'tdee',
    aliases: ['tdee', 'tdee ajuste', 'depense energetique'],
    term: 'TDEE',
    shortHint: 'calories brûlées par jour au total',
    simpleExplanation:
      'Le TDEE (Total Daily Energy Expenditure) additionne ton métabolisme de base (BMR), tes mouvements du quotidien (marche, travail) et tes séances de sport, ajusté selon ta morphologie. C’est ton point d’équilibre pour maintenir ton poids.',
    concreteExample:
      'Exemple : avec un TDEE de 2 700 kcal, manger 2 700 kcal maintient ton poids ; manger 3 100 kcal te fait prendre du muscle ; manger 2 200 kcal te fait perdre du gras.',
  },
  {
    key: '1rm',
    aliases: ['1rm', '1rm epley', 'one rep max'],
    term: '1RM',
    shortHint: 'charge maximale estimée sur 1 répétition',
    simpleExplanation:
      'Le 1RM (One-Rep Max) estime le poids le plus lourd que tu pourrais soulever une seule fois sur un exercice, sans avoir besoin de prendre le risque de tester réellement ton maximum en salle. REPZY le calcule automatiquement via la formule d’Epley.',
    concreteExample:
      'Exemple : si tu réalises 10 répétitions à 60 kg, ton 1RM estimé est de 80 kg — cela te permet de suivre ta force séance après séance.',
  },
  {
    key: 'surcharge-progressive',
    aliases: ['surcharge progressive', 'surcharge'],
    term: 'Surcharge progressive',
    shortHint: 'augmenter peu à peu la difficulté pour progresser',
    simpleExplanation:
      'Pour que tes muscles grossissent ou deviennent plus forts, il faut leur demander légèrement plus au fil des semaines (un peu plus de poids ou 1 répétition de plus). Dès que tu valides toutes tes séries, REPZY te suggère automatiquement +2.5 kg (haut) ou +5 kg (bas).',
    concreteExample:
      'Exemple : si tu valides 4×8 reps à 50 kg au développé couché aujourd’hui, tu passeras à 52.5 kg à la prochaine séance.',
  },
  {
    key: 'ectomorphe',
    aliases: ['ectomorphe'],
    term: 'Ectomorphe',
    shortHint: 'métabolisme rapide, silhouette fine',
    simpleExplanation:
      'Profil naturellement fin qui brûle vite les calories et peine parfois à prendre du poids. REPZY applique un facteur métabolique ×1.08, des séances concentrées sur les gros mouvements lourds (6–10 reps) et des temps de repos longs (150 s).',
    concreteExample:
      'Exemple : en prise de masse, REPZY vise un surplus sûr de +440 kcal/jour (+0.40 kg/semaine) pour construire du muscle sans t’épuiser.',
  },
  {
    key: 'mesomorphe',
    aliases: ['mesomorphe'],
    term: 'Mésomorphe',
    shortHint: 'métabolisme équilibré, profil athlétique',
    simpleExplanation:
      'Profil au métabolisme équilibré (×1.00) qui répond très bien à la musculation classique. REPZY calibre des séances mêlant mouvements de base et isolation (8–12 reps, 90 s de repos).',
    concreteExample:
      'Exemple : en prise de masse, REPZY applique +330 kcal/jour (+0.30 kg/semaine) ; en perte de gras, -550 kcal/jour (-0.50 kg/semaine).',
  },
  {
    key: 'endomorphe',
    aliases: ['endomorphe'],
    term: 'Endomorphe',
    shortHint: 'métabolisme économe, stocke plus facilement',
    simpleExplanation:
      'Profil au métabolisme plus économe (×0.93) qui prend facilement de la force mais stocke plus vite les excès caloriques. REPZY privilégie des séries un peu plus longues (10–15 reps), des repos courts (60 s) et des finishers actifs.',
    concreteExample:
      'Exemple : en perte de gras, REPZY cible -660 kcal/jour (-0.60 kg/semaine) tout en protégeant toujours le plancher BMR et en montant les protéines à 2.2 g/kg.',
  },
  {
    key: 'polyarticulaire',
    aliases: ['polyarticulaire', 'polyarticulaires'],
    term: 'Polyarticulaire',
    shortHint: 'exercice qui mobilise plusieurs muscles à la fois',
    simpleExplanation:
      'Mouvement de base faisant travailler plusieurs articulations et groupes musculaires en même temps (ex. Squat, Développé couché, Rowing, Tractions). Ce sont les exercices les plus rentables pour gagner en force et en muscle.',
    concreteExample:
      'Exemple : une seule série de Squat sollicite en même temps tes cuisses, tes fessiers, ton dos et tes abdos.',
  },
  {
    key: 'isolation',
    aliases: ['isolation'],
    term: 'Isolation',
    shortHint: 'exercice ciblé sur un seul muscle précis',
    simpleExplanation:
      'Mouvement qui ne fait bouger qu’une seule articulation pour concentrer tout l’effort sur un muscle précis (ex. Curl biceps, Élévations latérales, Leg curl). Idéal en complément des exercices polyarticulaires.',
    concreteExample:
      'Exemple : les élévations latérales isolent le côté de l’épaule pour lui donner du relief sans fatiguer le reste du corps.',
  },
  {
    key: 'hypertrophie',
    aliases: ['hypertrophie'],
    term: 'Hypertrophie',
    shortHint: 'développement du volume musculaire',
    simpleExplanation:
      'C’est tout simplement le fait de faire grossir les fibres musculaires grâce à un entraînement régulier (souvent entre 6 et 15 répétitions proches de l’effort intense), suffisamment de protéines et un bon sommeil.',
    concreteExample:
      'Exemple : réaliser 4 séries de 10 répétitions bien contrôlées avec 90 s de repos est la zone classique d’hypertrophie.',
  },
  {
    key: 'volume-total',
    aliases: ['volume', 'volume total', 'volume leste'],
    term: 'Volume total',
    shortHint: 'poids total cumulé soulevé sur la séance',
    simpleExplanation:
      'Le volume total correspond à la formule : Séries × Répétitions × Charge (kg). Suivre ce chiffre d’une semaine à l’autre permet de vérifier objectivement si ton travail global progresse ou recule.',
    concreteExample:
      'Exemple : 4 séries × 10 reps × 50 kg = 2 000 kg de volume total sur cet exercice.',
  },
  {
    key: 'macros',
    aliases: ['macros', 'macronutriments', 'proteines', 'glucides', 'lipides'],
    term: 'Macros (Protéines / Glucides / Lipides)',
    shortHint: 'répartition des nutriments qui composent tes calories',
    simpleExplanation:
      'Tes calories quotidiennes proviennent de 3 carburants : les Protéines (4 kcal/g, construisent et réparent les muscles), les Lipides (9 kcal/g, essentiels pour les hormones) et les Glucides (4 kcal/g, l’énergie directe pour pousser à la salle).',
    concreteExample:
      'Exemple : pour 70 kg en mésomorphe, REPZY fixe ~147 g de protéines, 70 g de lipides, et complète le reste des calories en glucides.',
  },
  {
    key: 'tempo',
    aliases: ['tempo'],
    term: 'Tempo',
    shortHint: 'vitesse contrôlée de descente et de montée',
    simpleExplanation:
      'Le tempo indique le rythme d’une répétition (ex. 3-1-1 = 3 secondes pour descendre la charge, 1 seconde de pause en bas, 1 seconde pour remonter). Contrôler la descente stimule mieux le muscle et protège les articulations.',
    concreteExample:
      'Exemple : au développé couché, prends 2 à 3 secondes pour descendre la barre vers ta poitrine au lieu de la laisser tomber.',
  },
  {
    key: 'finisher-metabolique',
    aliases: ['finisher', 'finisher metabolique', 'conditioning'],
    term: 'Finisher métabolique',
    shortHint: 'bloc intense en fin de séance pour booster la dépense',
    simpleExplanation:
      'Un exercice court et dynamique placé en tout dernier dans la séance (ex. Kettlebell swings, Pompes cadencées, Burpees contrôlés) pour faire monter le cardio et augmenter les calories brûlées.',
    concreteExample:
      'Exemple : terminer ta séance par 3 séries de 12 Kettlebell swings avec 60 s de repos ajoute un vrai coup de boost métabolique en 5 minutes.',
  },
];

/**
 * Recherche intelligente d'une fiche d'exercice par nom exact, alias ou mot-clé.
 */
export function findExerciseGuide(nameOrId: string): ExerciseGuideEntry | null {
  const norm = normalizeLookup(nameOrId);
  if (!norm) return null;

  // 1. Correspondance exacte sur clé ou alias
  for (const entry of EXERCISES_GUIDE) {
    if (normalizeLookup(entry.name) === norm || entry.key === norm) {
      return entry;
    }
    if (entry.aliases.some((a) => normalizeLookup(a) === norm)) {
      return entry;
    }
  }

  // 2. Correspondance par inclusion (ex. "Squat barre libre (4x8)" -> "squat barre")
  for (const entry of EXERCISES_GUIDE) {
    if (
      norm.includes(normalizeLookup(entry.name)) ||
      entry.aliases.some((a) => norm.includes(normalizeLookup(a)))
    ) {
      return entry;
    }
  }

  return null;
}

/**
 * Recherche intelligente d'un terme technique dans le glossaire.
 */
export function findTermGlossary(term: string): TermGlossaryEntry | null {
  const norm = normalizeLookup(term);
  if (!norm) return null;

  for (const entry of TERMS_GLOSSARY) {
    if (normalizeLookup(entry.term) === norm || entry.key === norm) {
      return entry;
    }
    if (entry.aliases.some((a) => normalizeLookup(a) === norm)) {
      return entry;
    }
  }

  for (const entry of TERMS_GLOSSARY) {
    if (
      norm.includes(normalizeLookup(entry.term)) ||
      entry.aliases.some((a) => norm.includes(normalizeLookup(a)))
    ) {
      return entry;
    }
  }

  return null;
}

