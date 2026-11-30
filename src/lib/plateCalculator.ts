/**
 * REPZY — Algorithme du Calculateur de Disques sur la Barre
 * ---------------------------------------------------------
 * Calcule la combinaison optimale de disques à charger PAR CÔTÉ
 * parmi les disques standards [25, 20, 15, 10, 5, 2.5, 1.25] kg.
 */

export type BarWeightKg = 20 | 15 | 10;

export const AVAILABLE_PLATES_KG = [25, 20, 15, 10, 5, 2.5, 1.25] as const;

export type PlateWeightKg = (typeof AVAILABLE_PLATES_KG)[number];

export interface PlateCalculationResult {
  targetWeightKg: number;
  barWeightKg: BarWeightKg;
  achievableWeightKg: number;
  platesPerSide: PlateWeightKg[];
  weightPerSideKg: number;
  isBelowBarWeight: boolean;
  wasRounded: boolean;
  message: string;
}

/**
 * Calcule la répartition optimale des disques par côté pour atteindre `targetWeightKg`
 * avec une barre à vide de `barWeightKg` (20, 15 ou 10 kg).
 */
export function calculateBarbellPlates(
  targetWeightKg: number,
  barWeightKg: BarWeightKg = 20,
  availablePlates: readonly PlateWeightKg[] = AVAILABLE_PLATES_KG
): PlateCalculationResult {
  if (targetWeightKg < barWeightKg) {
    return {
      targetWeightKg,
      barWeightKg,
      achievableWeightKg: barWeightKg,
      platesPerSide: [],
      weightPerSideKg: 0,
      isBelowBarWeight: true,
      wasRounded: false,
      message: `Le poids saisi (${targetWeightKg} kg) est inférieur au poids de la barre à vide (${barWeightKg} kg).`,
    };
  }

  const rawPerSide = (targetWeightKg - barWeightKg) / 2;
  // Arrondi au pas minimal de 1.25 kg par côté (2.5 kg au total)
  const roundedPerSide = Math.round(rawPerSide / 1.25) * 1.25;
  const wasRounded = Math.abs(roundedPerSide - rawPerSide) > 0.001;

  // Travail en centièmes de kg pour éviter toute imprécision flottante
  let remainingCents = Math.round(roundedPerSide * 100);
  const platesPerSide: PlateWeightKg[] = [];

  for (const plate of availablePlates) {
    const plateCents = Math.round(plate * 100);
    while (remainingCents >= plateCents) {
      platesPerSide.push(plate);
      remainingCents -= plateCents;
    }
  }

  const weightPerSideKg =
    platesPerSide.reduce((sum, p) => sum + p, 0);
  const achievableWeightKg = barWeightKg + weightPerSideKg * 2;

  let message =
    platesPerSide.length === 0
      ? `Barre à vide (${barWeightKg} kg) — aucun disque à charger.`
      : `${weightPerSideKg} kg par côté (${platesPerSide.join(' + ')} kg).`;

  if (wasRounded) {
    message = `Arrondi au disque de 1.25 kg le plus proche : ${achievableWeightKg} kg au total (${weightPerSideKg} kg/côté).`;
  }

  return {
    targetWeightKg,
    barWeightKg,
    achievableWeightKg,
    platesPerSide,
    weightPerSideKg,
    isBelowBarWeight: false,
    wasRounded,
    message,
  };
}
