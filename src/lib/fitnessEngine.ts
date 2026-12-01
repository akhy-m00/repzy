/**
 * REPZY — Moteur de Calcul Physiologique & Morphologique
 * ------------------------------------------------------
 * Module TypeScript pur, strictement typé et sans dépendance externe.
 * Gère :
 *  - BMR (équation de Mifflin-St Jeor)
 *  - TDEE ajusté par niveau d'activité et somatotype (morphologie)
 *  - Calories cibles (1 kg = 7700 kcal) avec garde-fou plancher BMR
 *  - Répartition exacte des macronutriments (Protéines, Lipides, Glucides)
 *  - Feuille de route automatique (paliers hebdomadaires + 4 étapes majeures)
 *  - Recalcul dynamique de trajectoire sur les 14 derniers jours (+/- 150 kcal)
 *  - Recommandations d'entraînement par morphologie, 1RM (Epley) et surcharge progressive
 */

export type Sexe = 'homme' | 'femme';

export type NiveauActivite = 'sedentaire' | 'leger' | 'modere' | 'intense';

export type Morphologie = 'ectomorphe' | 'mesomorphe' | 'endomorphe';

export type ObjectifSportif =
  | 'prise_de_masse'
  | 'perte_de_gras'
  | 'maintien'
  | 'force';

export type ZoneCorps = 'haut' | 'bas';

export interface ProfilUtilisateur {
  nom: string;
  prenom?: string;
  nomFamille?: string;
  pinCode?: string;
  athleteKey?: string;
  socialHandle?: string;
  socialBio?: string;
  avatarDataUrl?: string;
  socialProfileActivated?: boolean;
  sexe: Sexe;
  age: number;
  tailleCm: number;
  poidsInitialKg: number;
  poidsActuelKg: number;
  poidsCibleKg: number;
  niveauActivite: NiveauActivite;
  morphologie: Morphologie;
  objectif: ObjectifSportif;
  dateDebutISO: string; // Format YYYY-MM-DD
  ajustementCaloriqueActif?: number; // Cumul d'ajustements dynamiques éventuels
}

export interface MacrosJournaliers {
  caloriesCibles: number;
  proteinesG: number;
  lipidesG: number;
  glucidesG: number;
  proteinesKcal: number;
  lipidesKcal: number;
  glucidesKcal: number;
}

export interface PlanNutritionnel {
  bmr: number;
  tdeeBrut: number;
  tdeeAjuste: number;
  coeffActivite: number;
  coeffMorphologie: number;
  rythmeHebdoTheoriqueKg: number;
  rythmeHebdoEffectifKg: number;
  deltaCaloriqueJour: number;
  plancherBmrActif: boolean;
  macros: MacrosJournaliers;
}

export interface PalierHebdomadaire {
  semaine: number;
  dateISO: string;
  poidsPrevuKg: number;
  progressionPct: number;
}

export interface EtapeIntermediaire {
  numero: 1 | 2 | 3 | 4;
  titre: string;
  description: string;
  poidsCibleKg: number;
  semaineEstimee: number;
  dateEstimeeISO: string;
  progressionPct: number;
  statut: 'atteinte' | 'en_cours' | 'a_venir';
}

export interface FeuilleDeRoute {
  ecartTotalKg: number;
  dureeTotaleSemaines: number;
  dateFinEstimeeISO: string;
  paliersHebdomadaires: PalierHebdomadaire[];
  etapesIntermediaires: EtapeIntermediaire[];
}

export interface EntreePesee {
  id?: number;
  dateISO: string; // Format YYYY-MM-DD
  poidsKg: number;
  note?: string;
}

export type StatutTrajectoire =
  | 'donnees_insuffisantes'
  | 'sur_la_bonne_voie'
  | 'stagnation_hausse_requise'
  | 'stagnation_baisse_requise'
  | 'rythme_trop_rapide'
  | 'plancher_bmr_atteint';

export interface AnalyseTrajectoire {
  statut: StatutTrajectoire;
  penteReelleKgSemaine: number;
  penteTheoriqueKgSemaine: number;
  ecartKgSemaine: number;
  ajustementCalorique: -150 | 0 | 150;
  nouvellesCaloriesCibles: number;
  nombrePeseesAnalysees: number;
  message: string;
}

export interface ParametresEntrainement {
  morphologie: Morphologie;
  repsMin: number;
  repsMax: number;
  reposSecondes: number;
  focus: string;
  conseilCle: string;
}

export interface SerieRealisee {
  repsPrevues: number;
  repsRealisees: number;
  chargeKg: number;
  validee: boolean;
}

export interface SuggestionSurcharge {
  surchargeRecommandee: boolean;
  incrementKg: number;
  prochaineChargeKg: number;
  message: string;
}

// ============================================================================
// CONSTANTES PHYSIOLOGIQUES
// ============================================================================

/** Énergie équivalente à 1 kg de tissu corporel (kcal). */
export const KCAL_PAR_KG = 7700;

/** Coefficients multiplicateurs d'activité physique quotidienne. */
export const COEFFICIENTS_ACTIVITE: Record<NiveauActivite, number> = {
  sedentaire: 1.2,
  leger: 1.375,
  modere: 1.55,
  intense: 1.725,
};

/** Coefficients métaboliques liés au somatotype (NEAT & rendement métabolique). */
export const COEFFICIENTS_MORPHOLOGIE: Record<Morphologie, number> = {
  ectomorphe: 1.08,
  mesomorphe: 1.0,
  endomorphe: 0.93,
};

/**
 * Rythmes hebdomadaires sûrs (kg/semaine) selon la morphologie et l'objectif.
 * Rappel : +0.40 kg/sem = +440 kcal/j ; +0.30 = +330 ; +0.20 = +220 ;
 *          -0.35 kg/sem = -385 kcal/j ; -0.50 = -550 ; -0.60 = -660.
 */
export const RYTHMES_HEBDOMADAIRES_KG: Record<
  Morphologie,
  Record<ObjectifSportif, number>
> = {
  ectomorphe: {
    prise_de_masse: 0.4,
    perte_de_gras: -0.35,
    maintien: 0,
    force: 0.15,
  },
  mesomorphe: {
    prise_de_masse: 0.3,
    perte_de_gras: -0.5,
    maintien: 0,
    force: 0.1,
  },
  endomorphe: {
    prise_de_masse: 0.2,
    perte_de_gras: -0.6,
    maintien: 0,
    force: 0,
  },
};

/** Besoins en protéines (g/kg de poids de corps) selon la morphologie. */
export const PROTEINES_PAR_KG: Record<Morphologie, number> = {
  ectomorphe: 2.0,
  mesomorphe: 2.1,
  endomorphe: 2.2,
};

/** Besoins en lipides (g/kg de poids de corps) selon la morphologie. */
export const LIPIDES_PAR_KG: Record<Morphologie, number> = {
  ectomorphe: 1.0,
  mesomorphe: 1.0,
  endomorphe: 0.9,
};

/** Plancher minimal de glucides quotidiens (g) pour la performance cognitive et musculaire. */
export const PLANCHER_GLUCIDES_G = 50;

/** Incréments standards de surcharge progressive (kg). */
export const INCREMENT_SURCHARGE_KG: Record<ZoneCorps, number> = {
  haut: 2.5,
  bas: 5.0,
};

// ============================================================================
// UTILITAIRES DE DATES (SANS DÉPENDANCE)
// ============================================================================

function parseISODateUTC(dateISO: string): Date {
  const [year, month, day] = dateISO.split('-').map(Number);
  return new Date(Date.UTC(year, (month || 1) - 1, day || 1));
}

function formatISODateUTC(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDaysISO(dateISO: string, days: number): string {
  const date = parseISODateUTC(dateISO);
  date.setUTCDate(date.getUTCDate() + days);
  return formatISODateUTC(date);
}

function diffDaysISO(startISO: string, endISO: string): number {
  const msPerDay = 86_400_000;
  return (
    (parseISODateUTC(endISO).getTime() - parseISODateUTC(startISO).getTime()) /
    msPerDay
  );
}

function roundToOneDecimal(value: number): number {
  return Math.round(value * 10) / 10;
}

function roundToTwoDecimals(value: number): number {
  return Math.round(value * 100) / 100;
}

// ============================================================================
// A. CALCUL DU BMR (ÉQUATION DE MIFFLIN-ST JEOR)
// ============================================================================

/**
 * Calcule le métabolisme de base (BMR) selon l'équation de Mifflin-St Jeor.
 * - Homme : (10 * poidsKg) + (6.25 * tailleCm) - (5 * age) + 5
 * - Femme : (10 * poidsKg) + (6.25 * tailleCm) - (5 * age) - 161
 */
export function calculateBMR(
  sexe: Sexe,
  poidsKg: number,
  tailleCm: number,
  age: number
): number {
  const base = 10 * poidsKg + 6.25 * tailleCm - 5 * age;
  const rawBmr = sexe === 'homme' ? base + 5 : base - 161;
  return Math.round(rawBmr);
}

// ============================================================================
// B. CALCUL DU TDEE AJUSTÉ PAR MORPHOLOGIE
// ============================================================================

/**
 * Calcule le TDEE ajusté en appliquant le coefficient d'activité et le facteur morphologique :
 * TDEE_ajusté = Math.round(BMR * coeffActivite * coeffMorpho)
 */
export function calculateTDEE(
  bmr: number,
  niveauActivite: NiveauActivite,
  morphologie: Morphologie
): { tdeeBrut: number; tdeeAjuste: number; coeffActivite: number; coeffMorphologie: number } {
  const coeffActivite = COEFFICIENTS_ACTIVITE[niveauActivite];
  const coeffMorphologie = COEFFICIENTS_MORPHOLOGIE[morphologie];
  const tdeeBrut = Math.round(bmr * coeffActivite);
  const tdeeAjuste = Math.round(bmr * coeffActivite * coeffMorphologie);

  return {
    tdeeBrut,
    tdeeAjuste,
    coeffActivite,
    coeffMorphologie,
  };
}

// ============================================================================
// C. OBJECTIF, MACRONUTRIMENTS & FEUILLE DE ROUTE
// ============================================================================

/**
 * Calcule les macronutriments journaliers exacts en grammes et en kcal.
 * - Protéines : 2.0 (ecto), 2.1 (méso), 2.2 (endo) g/kg (4 kcal/g)
 * - Lipides   : 1.0 (ecto/méso), 0.9 (endo) g/kg (9 kcal/g)
 * - Glucides  : Math.max(50, Math.round((caloriesCibles - (proteines * 4 + lipides * 9)) / 4))
 */
export function calculateMacros(
  caloriesCibles: number,
  poidsKg: number,
  morphologie: Morphologie
): MacrosJournaliers {
  const proteinesG = Math.round(poidsKg * PROTEINES_PAR_KG[morphologie]);
  const lipidesG = Math.round(poidsKg * LIPIDES_PAR_KG[morphologie]);

  const proteinesKcal = proteinesG * 4;
  const lipidesKcal = lipidesG * 9;

  const glucidesG = Math.max(
    PLANCHER_GLUCIDES_G,
    Math.round((caloriesCibles - (proteinesKcal + lipidesKcal)) / 4)
  );
  const glucidesKcal = glucidesG * 4;

  return {
    caloriesCibles,
    proteinesG,
    lipidesG,
    glucidesG,
    proteinesKcal,
    lipidesKcal,
    glucidesKcal,
  };
}

/**
 * Calcule le plan nutritionnel complet d'un profil utilisateur, incluant le garde-fou
 * de sécurité garantissant que les calories cibles ne descendent jamais sous le BMR.
 */
export function calculateNutritionPlan(profil: ProfilUtilisateur): PlanNutritionnel {
  const bmr = calculateBMR(
    profil.sexe,
    profil.poidsActuelKg,
    profil.tailleCm,
    profil.age
  );

  const { tdeeBrut, tdeeAjuste, coeffActivite, coeffMorphologie } = calculateTDEE(
    bmr,
    profil.niveauActivite,
    profil.morphologie
  );

  const rythmeHebdoTheoriqueKg =
    RYTHMES_HEBDOMADAIRES_KG[profil.morphologie][profil.objectif];

  const deltaTheoriqueJour = Math.round((rythmeHebdoTheoriqueKg * KCAL_PAR_KG) / 7);
  const ajustement = profil.ajustementCaloriqueActif ?? 0;
  const caloriesBrutes = tdeeAjuste + deltaTheoriqueJour + ajustement;

  // Garde-fou de sécurité : jamais en dessous du BMR calculé
  const plancherBmrActif = caloriesBrutes < bmr;
  const caloriesCibles = Math.max(bmr, caloriesBrutes);
  const deltaCaloriqueJour = caloriesCibles - tdeeAjuste;
  const rythmeHebdoEffectifKg = roundToTwoDecimals(
    (deltaCaloriqueJour * 7) / KCAL_PAR_KG
  );

  const macros = calculateMacros(
    caloriesCibles,
    profil.poidsActuelKg,
    profil.morphologie
  );

  return {
    bmr,
    tdeeBrut,
    tdeeAjuste,
    coeffActivite,
    coeffMorphologie,
    rythmeHebdoTheoriqueKg,
    rythmeHebdoEffectifKg,
    deltaCaloriqueJour,
    plancherBmrActif,
    macros,
  };
}

/**
 * Génère automatiquement la feuille de route complète :
 * - Paliers hebdomadaires entre poidsInitialKg et poidsCibleKg
 * - 4 grandes étapes intermédiaires (25 %, 50 %, 75 %, 100 %) avec dates estimées
 */
export function generateRoadmap(profil: ProfilUtilisateur): FeuilleDeRoute {
  const plan = calculateNutritionPlan(profil);
  const ecartTotalKg = roundToOneDecimal(profil.poidsCibleKg - profil.poidsInitialKg);

  // Cas de maintien ou poids déjà égal à la cible : cycle de consolidation sur 12 semaines
  if (Math.abs(ecartTotalKg) < 0.1 || plan.rythmeHebdoEffectifKg === 0) {
    const dureeStabilisation = 12;
    const paliers: PalierHebdomadaire[] = Array.from(
      { length: dureeStabilisation + 1 },
      (_, semaine) => ({
        semaine,
        dateISO: addDaysISO(profil.dateDebutISO, semaine * 7),
        poidsPrevuKg: roundToOneDecimal(profil.poidsCibleKg),
        progressionPct: Math.round((semaine / dureeStabilisation) * 100),
      })
    );

    const titresMaintien = [
      'Ancrage des habitudes',
      'Consolidation métabolique',
      'Progression des charges',
      'Maîtrise du cycle',
    ];

    const etapes: EtapeIntermediaire[] = ([1, 2, 3, 4] as const).map((numero) => {
      const semaineEstimee = numero * 3;
      return {
        numero,
        titre: titresMaintien[numero - 1],
        description: `Maintien stable autour de ${roundToOneDecimal(profil.poidsCibleKg)} kg et progression technique.`,
        poidsCibleKg: roundToOneDecimal(profil.poidsCibleKg),
        semaineEstimee,
        dateEstimeeISO: addDaysISO(profil.dateDebutISO, semaineEstimee * 7),
        progressionPct: numero * 25,
        statut: numero === 1 ? 'en_cours' : 'a_venir',
      };
    });

    return {
      ecartTotalKg: 0,
      dureeTotaleSemaines: dureeStabilisation,
      dateFinEstimeeISO: addDaysISO(profil.dateDebutISO, dureeStabilisation * 7),
      paliersHebdomadaires: paliers,
      etapesIntermediaires: etapes,
    };
  }

  // Rythme utilisé pour projeter la trajectoire dans la direction de l'objectif
  const rythmeAbsolu = Math.abs(plan.rythmeHebdoEffectifKg);
  const direction = ecartTotalKg > 0 ? 1 : -1;
  const dureeTotaleSemaines = Math.max(1, Math.ceil(Math.abs(ecartTotalKg) / rythmeAbsolu));

  const paliersHebdomadaires: PalierHebdomadaire[] = [];
  for (let semaine = 0; semaine <= dureeTotaleSemaines; semaine++) {
    const delta = Math.min(Math.abs(ecartTotalKg), semaine * rythmeAbsolu) * direction;
    const poidsPrevuKg = roundToOneDecimal(profil.poidsInitialKg + delta);
    const progressionPct = Math.min(
      100,
      Math.round((Math.abs(delta) / Math.abs(ecartTotalKg)) * 100)
    );

    paliersHebdomadaires.push({
      semaine,
      dateISO: addDaysISO(profil.dateDebutISO, semaine * 7),
      poidsPrevuKg,
      progressionPct,
    });
  }

  const titresPrise = [
    'Amorce anabolique',
    'Construction musculaire',
    'Consolidation du volume',
    'Objectif physique atteint',
  ];
  const titresPerte = [
    'Déclenchement métabolique',
    'Affûtage musculaire',
    'Définition avancée',
    'Poids cible atteint',
  ];
  const titres = direction > 0 ? titresPrise : titresPerte;

  const progressionActuelle =
    Math.abs(ecartTotalKg) > 0
      ? ((profil.poidsActuelKg - profil.poidsInitialKg) / ecartTotalKg) * 100
      : 0;

  let premiereEnCoursAssignee = false;
  const etapesIntermediaires: EtapeIntermediaire[] = ([1, 2, 3, 4] as const).map(
    (numero) => {
      const fraction = numero / 4;
      const poidsCibleEtape = roundToOneDecimal(
        profil.poidsInitialKg + ecartTotalKg * fraction
      );
      const semaineEstimee = Math.max(1, Math.round(dureeTotaleSemaines * fraction));
      const dateEstimeeISO = addDaysISO(profil.dateDebutISO, semaineEstimee * 7);
      const seuilPct = numero * 25;

      let statut: 'atteinte' | 'en_cours' | 'a_venir';
      if (progressionActuelle >= seuilPct) {
        statut = 'atteinte';
      } else if (!premiereEnCoursAssignee) {
        statut = 'en_cours';
        premiereEnCoursAssignee = true;
      } else {
        statut = 'a_venir';
      }

      return {
        numero,
        titre: titres[numero - 1],
        description:
          direction > 0
            ? `Atteindre ${poidsCibleEtape} kg (+${roundToOneDecimal(poidsCibleEtape - profil.poidsInitialKg)} kg depuis le départ)`
            : `Atteindre ${poidsCibleEtape} kg (${roundToOneDecimal(poidsCibleEtape - profil.poidsInitialKg)} kg depuis le départ)`,
        poidsCibleKg: poidsCibleEtape,
        semaineEstimee,
        dateEstimeeISO,
        progressionPct: seuilPct,
        statut,
      };
    }
  );

  return {
    ecartTotalKg,
    dureeTotaleSemaines,
    dateFinEstimeeISO: addDaysISO(profil.dateDebutISO, dureeTotaleSemaines * 7),
    paliersHebdomadaires,
    etapesIntermediaires,
  };
}

// ============================================================================
// AUTO-AJUSTEMENT DYNAMIQUE SUR 14 JOURS
// ============================================================================

/**
 * Compare la pente réelle de variation de poids sur les 14 derniers jours
 * (régression linéaire simple) à la pente théorique du profil, et propose
 * un ajustement calorique précis (+/- 150 kcal) en cas d'écart significatif.
 */
export function recalculateTrajectory(
  historiquePesees: EntreePesee[],
  profil: ProfilUtilisateur
): AnalyseTrajectoire {
  const plan = calculateNutritionPlan(profil);
  const penteTheorique = plan.rythmeHebdoEffectifKg;

  if (historiquePesees.length < 2) {
    return {
      statut: 'donnees_insuffisantes',
      penteReelleKgSemaine: 0,
      penteTheoriqueKgSemaine: penteTheorique,
      ecartKgSemaine: roundToTwoDecimals(0 - penteTheorique),
      ajustementCalorique: 0,
      nouvellesCaloriesCibles: plan.macros.caloriesCibles,
      nombrePeseesAnalysees: historiquePesees.length,
      message:
        'Ajoutez au moins 2 pesées sur 7 à 14 jours pour activer le recalibrage automatique.',
    };
  }

  // Tri chronologique croissant
  const triees = [...historiquePesees].sort((a, b) =>
    a.dateISO.localeCompare(b.dateISO)
  );
  const dateMax = triees[triees.length - 1].dateISO;

  // Filtrage sur la fenêtre glissante des 14 derniers jours
  const fenetre14Jours = triees.filter(
    (p) => diffDaysISO(p.dateISO, dateMax) <= 14
  );

  if (fenetre14Jours.length < 2) {
    return {
      statut: 'donnees_insuffisantes',
      penteReelleKgSemaine: 0,
      penteTheoriqueKgSemaine: penteTheorique,
      ecartKgSemaine: roundToTwoDecimals(0 - penteTheorique),
      ajustementCalorique: 0,
      nouvellesCaloriesCibles: plan.macros.caloriesCibles,
      nombrePeseesAnalysees: fenetre14Jours.length,
      message:
        'Pas assez de pesées récentes dans les 14 derniers jours pour mesurer une tendance fiable.',
    };
  }

  const dateMin = fenetre14Jours[0].dateISO;
  const spanJours = diffDaysISO(dateMin, dateMax);

  if (spanJours < 7) {
    return {
      statut: 'donnees_insuffisantes',
      penteReelleKgSemaine: 0,
      penteTheoriqueKgSemaine: penteTheorique,
      ecartKgSemaine: roundToTwoDecimals(0 - penteTheorique),
      ajustementCalorique: 0,
      nouvellesCaloriesCibles: plan.macros.caloriesCibles,
      nombrePeseesAnalysees: fenetre14Jours.length,
      message:
        'Continuez à vous peser : un recul minimum de 7 jours est requis pour éviter le bruit hydrique.',
    };
  }

  // Régression linéaire par moindres carrés : x = jours depuis dateMin, y = poidsKg
  const points = fenetre14Jours.map((p) => ({
    x: diffDaysISO(dateMin, p.dateISO),
    y: p.poidsKg,
  }));
  const n = points.length;
  const meanX = points.reduce((acc, pt) => acc + pt.x, 0) / n;
  const meanY = points.reduce((acc, pt) => acc + pt.y, 0) / n;

  let num = 0;
  let den = 0;
  for (const pt of points) {
    num += (pt.x - meanX) * (pt.y - meanY);
    den += (pt.x - meanX) ** 2;
  }

  const penteParJour = den > 0 ? num / den : 0;
  const penteReelleKgSemaine = roundToTwoDecimals(penteParJour * 7);
  const ecartKgSemaine = roundToTwoDecimals(penteReelleKgSemaine - penteTheorique);

  const SEUIL_STAGNATION = 0.15;
  const SEUIL_TROP_RAPIDE = 0.2;

  let ajustementCalorique: -150 | 0 | 150 = 0;
  let statut: StatutTrajectoire = 'sur_la_bonne_voie';
  let message =
    'Votre trajectoire réelle correspond parfaitement à votre objectif théorique. Maintenez vos apports actuels.';

  if (penteTheorique > 0) {
    // Objectif de prise de masse ou force
    if (ecartKgSemaine <= -SEUIL_STAGNATION) {
      ajustementCalorique = 150;
      statut = 'stagnation_hausse_requise';
      message = `Stagnation détectée (${penteReelleKgSemaine >= 0 ? '+' : ''}${penteReelleKgSemaine} kg/sem vs +${penteTheorique} kg/sem visés). Ajoutez +150 kcal/jour (principalement en glucides).`;
    } else if (ecartKgSemaine >= SEUIL_TROP_RAPIDE) {
      ajustementCalorique = -150;
      statut = 'rythme_trop_rapide';
      message = `Prise de poids plus rapide que prévu (+${penteReelleKgSemaine} kg/sem). Réduisez de -150 kcal/jour pour limiter la prise de gras.`;
    }
  } else if (penteTheorique < 0) {
    // Objectif de perte de gras
    if (ecartKgSemaine >= SEUIL_STAGNATION) {
      const propose = plan.macros.caloriesCibles - 150;
      if (propose < plan.bmr) {
        ajustementCalorique = 0;
        statut = 'plancher_bmr_atteint';
        message = `Perte ralentie (${penteReelleKgSemaine} kg/sem), mais vos calories sont déjà proches du plancher BMR (${plan.bmr} kcal). Augmentez plutôt votre activité quotidienne (pas/cardio léger).`;
      } else {
        ajustementCalorique = -150;
        statut = 'stagnation_baisse_requise';
        message = `Ralentissement détecté (${penteReelleKgSemaine} kg/sem vs ${penteTheorique} kg/sem visés). Réduisez de -150 kcal/jour pour relancer la perte.`;
      }
    } else if (ecartKgSemaine <= -SEUIL_TROP_RAPIDE) {
      ajustementCalorique = 150;
      statut = 'rythme_trop_rapide';
      message = `Perte trop rapide (${penteReelleKgSemaine} kg/sem). Ajoutez +150 kcal/jour pour préserver votre masse musculaire.`;
    }
  } else {
    // Objectif maintien
    if (penteReelleKgSemaine >= SEUIL_STAGNATION) {
      const propose = plan.macros.caloriesCibles - 150;
      if (propose >= plan.bmr) {
        ajustementCalorique = -150;
        statut = 'stagnation_baisse_requise';
        message = `Légère dérive à la hausse (+${penteReelleKgSemaine} kg/sem). Ajustez de -150 kcal/jour pour stabiliser votre poids.`;
      }
    } else if (penteReelleKgSemaine <= -SEUIL_STAGNATION) {
      ajustementCalorique = 150;
      statut = 'stagnation_hausse_requise';
      message = `Légère baisse involontaire (${penteReelleKgSemaine} kg/sem). Ajustez de +150 kcal/jour pour stabiliser votre poids.`;
    }
  }

  const nouvellesCaloriesCibles = Math.max(
    plan.bmr,
    plan.macros.caloriesCibles + ajustementCalorique
  );

  return {
    statut,
    penteReelleKgSemaine,
    penteTheoriqueKgSemaine: penteTheorique,
    ecartKgSemaine,
    ajustementCalorique,
    nouvellesCaloriesCibles,
    nombrePeseesAnalysees: fenetre14Jours.length,
    message,
  };
}

// ============================================================================
// D. CALCULS D'ENTRAÎNEMENT EN SALLE
// ============================================================================

/**
 * Retourne les paramètres d'entraînement recommandés selon le somatotype.
 */
export function getTrainingRecommendations(
  morphologie: Morphologie
): ParametresEntrainement {
  switch (morphologie) {
    case 'ectomorphe':
      return {
        morphologie: 'ectomorphe',
        repsMin: 6,
        repsMax: 10,
        reposSecondes: 150,
        focus: 'Polyarticulaire lourd',
        conseilCle:
          'Privilégiez les mouvements composés lourds avec de longs temps de repos pour maximiser la surcharge mécanique.',
      };
    case 'mesomorphe':
      return {
        morphologie: 'mesomorphe',
        repsMin: 8,
        repsMax: 12,
        reposSecondes: 90,
        focus: 'Hypertrophie équilibrée',
        conseilCle:
          'Combinez exercices polyarticulaires et isolation contrôlée avec un rythme de repos modéré.',
      };
    case 'endomorphe':
      return {
        morphologie: 'endomorphe',
        repsMin: 10,
        repsMax: 15,
        reposSecondes: 60,
        focus: 'Haute densité métabolique',
        conseilCle:
          'Maintenez des temps de repos courts et un volume élevé pour stimuler la dépense énergétique et l’hypertrophie.',
      };
  }
}

/**
 * Calcule le 1RM (One-Rep Max) estimé selon la formule d'Epley :
 * 1RM = poids * (1 + reps / 30)
 */
export function calculate1RMEpley(poidsKg: number, reps: number): number {
  if (poidsKg <= 0 || reps <= 0) {
    return 0;
  }
  if (reps === 1) {
    return roundToOneDecimal(poidsKg);
  }
  return roundToOneDecimal(poidsKg * (1 + reps / 30));
}

/**
 * Algorithme de surcharge progressive :
 * Si l'utilisateur valide toutes les séries prévues d'un exercice lors d'une séance,
 * suggère automatiquement +2.5 kg (haut du corps) ou +5 kg (bas du corps) pour la séance suivante.
 */
export function suggestProgressiveOverload(
  chargeActuelleKg: number,
  seriesPrevues: number,
  seriesRealisees: SerieRealisee[],
  zoneCorps: ZoneCorps
): SuggestionSurcharge {
  const toutesValidees =
    seriesPrevues > 0 &&
    seriesRealisees.length >= seriesPrevues &&
    seriesRealisees
      .slice(0, seriesPrevues)
      .every((s) => s.validee && s.repsRealisees >= s.repsPrevues);

  if (toutesValidees) {
    const incrementKg = INCREMENT_SURCHARGE_KG[zoneCorps];
    const prochaineChargeKg = roundToOneDecimal(chargeActuelleKg + incrementKg);
    return {
      surchargeRecommandee: true,
      incrementKg,
      prochaineChargeKg,
      message: `Toutes les séries sont validées ! Passez à ${prochaineChargeKg} kg (+${incrementKg} kg) à la prochaine séance.`,
    };
  }

  return {
    surchargeRecommandee: false,
    incrementKg: 0,
    prochaineChargeKg: roundToOneDecimal(chargeActuelleKg),
    message: `Conservez ${roundToOneDecimal(chargeActuelleKg)} kg jusqu'à valider l'ensemble des ${seriesPrevues} séries prévues.`,
  };
}

