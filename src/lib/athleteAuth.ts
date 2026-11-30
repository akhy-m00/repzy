/**
 * REPZY — Authentification Locale Simple (Prénom + Nom + Code PIN à 4 chiffres)
 * -----------------------------------------------------------------------------
 * Module TypeScript pur :
 *  - Validation stricte du code PIN à 4 chiffres
 *  - Génération déterministe d'un identifiant unique (`athleteKey`) à partir de
 *    `Prénom + Nom + PIN` normalisés (insensible à la casse et aux accents)
 *  - Vérification des identifiants face au profil enregistré dans IndexedDB
 */

import type { ProfilUtilisateur } from './fitnessEngine';

export function normalizeIdentityPart(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

export function sanitizePinInput(raw: string): string {
  return raw.replace(/\D/g, '').slice(0, 4);
}

export function isValidPin4(pin: string): boolean {
  return /^\d{4}$/.test(pin);
}

/**
 * Hash FNV-1a 32-bit déterministe (synchrone, 100 % hors-ligne)
 * pour produire un identifiant compact et stable.
 */
function fnv1aHex(input: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

/**
 * Génère un identifiant athlète déterministe à partir de Prénom + Nom + PIN.
 */
export function generateAthleteKey(
  firstName: string,
  lastName: string,
  pin: string
): string {
  const normFirst = normalizeIdentityPart(firstName);
  const normLast = normalizeIdentityPart(lastName);
  const cleanPin = sanitizePinInput(pin);
  const canonical = `${normFirst}|${normLast}|${cleanPin}`;
  return `repzy_${fnv1aHex(canonical)}`;
}

export interface AthleteAuthVerificationResult {
  ok: boolean;
  athleteKey?: string;
  error?: string;
}

/**
 * Vérifie les identifiants saisis (Prénom, Nom, PIN à 4 chiffres)
 * par rapport au profil local existant dans IndexedDB.
 */
export function verifyAthleteCredentials(
  storedProfile: ProfilUtilisateur | null,
  firstName: string,
  lastName: string,
  pin: string
): AthleteAuthVerificationResult {
  const cleanFirst = firstName.trim();
  const cleanLast = lastName.trim();
  const cleanPin = sanitizePinInput(pin);

  if (cleanFirst.length < 2 || cleanLast.length < 1) {
    return {
      ok: false,
      error: 'Veuillez saisir votre prénom et votre nom.',
    };
  }

  if (!isValidPin4(cleanPin)) {
    return {
      ok: false,
      error: 'Le code PIN doit contenir exactement 4 chiffres.',
    };
  }

  const candidateKey = generateAthleteKey(cleanFirst, cleanLast, cleanPin);

  // Aucun profil enregistré ou profil existant sans PIN (migration douce sans perte de données)
  if (!storedProfile || !storedProfile.pinCode) {
    return { ok: true, athleteKey: candidateKey };
  }

  // Profil déjà protégé par PIN : vérification stricte Prénom + Nom + PIN
  const storedFirst =
    storedProfile.prenom?.trim() ||
    storedProfile.nom.trim().split(/\s+/)[0] ||
    '';
  const storedLast =
    storedProfile.nomFamille?.trim() ||
    storedProfile.nom.trim().split(/\s+/).slice(1).join(' ') ||
    '';

  const expectedKey =
    storedProfile.athleteKey ||
    generateAthleteKey(storedFirst, storedLast, storedProfile.pinCode);

  if (candidateKey !== expectedKey || storedProfile.pinCode !== cleanPin) {
    return {
      ok: false,
      error: 'Prénom, nom ou code PIN incorrect.',
    };
  }

  return { ok: true, athleteKey: expectedKey };
}

