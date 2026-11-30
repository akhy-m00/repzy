# REPZY — Suivi Sportif Pas à Pas (PWA Open-Source & 100 % Hors Ligne)

**REPZY** est une application web progressive (PWA) open-source, rapide et conçue *Local-First* pour le suivi sportif et nutritionnel en salle de sport — même en mode avion, sans aucune configuration backend.

---

## Démarrage rapide (Zéro configuration)

```bash
npm install
npm run dev
```

### Tests unitaires (Moteur physiologique)

```bash
npx vitest run
```

### Build de production (PWA + Service Worker)

```bash
npm run build
npm run preview
```

---

## Architecture Open-Source & Local-First

| Couche | Technologie | Rôle |
| --- | --- | --- |
| **Frontend** | React 19 + TypeScript + Vite | Interface mobile-first ultra-réactive |
| **Design System** | Tailwind CSS v4 + Lucide Icons | Thème sombre `#141414` par défaut + bascule instantanée vers le thème clair `#FFFFFF` |
| **Stockage local** | IndexedDB via **Dexie.js** | Sauvegarde persistante des profils, pesées et séances sans serveur |
| **Abstraction & Sync** | `src/services/storageService.ts` | Export / Import complet en JSON + interface `CloudSyncAdapter` prête pour Supabase |
| **Mode Hors Ligne** | `vite-plugin-pwa` (Workbox) + `manifest.json` | Installation sur mobile (iOS / Android) et fonctionnement intégral en mode avion |
| **Moteur de calcul** | `src/lib/fitnessEngine.ts` | Module TypeScript pur, strictement typé et couvert à 100 % par Vitest |

### Brancher Supabase plus tard (optionnel)

La couche `src/services/storageService.ts` expose l'interface `CloudSyncAdapter` (`pushSnapshot` / `pullSnapshot`) et la méthode `storageService.attachSyncAdapter(adapter)`. Aucun composant React ne dépend directement d'IndexedDB ni d'un backend distant.

---

## Formules Physiologiques & Morphologiques

Toutes les formules sont implémentées dans `src/lib/fitnessEngine.ts` et validées automatiquement par `src/lib/fitnessEngine.test.ts`.

### 1. Métabolisme de Base — BMR (Mifflin-St Jeor)

- **Homme** : `(10 × poidsKg) + (6.25 × tailleCm) - (5 × age) + 5`
- **Femme** : `(10 × poidsKg) + (6.25 × tailleCm) - (5 × age) - 161`

### 2. Dépense Énergétique Totale — TDEE ajusté par Morphologie

- **Coefficients d'activité** :
  - Sédentaire : `1.20`
  - Léger : `1.375`
  - Modéré : `1.55`
  - Intense : `1.725`
- **Coefficients morphologiques (Somatotype)** :
  - Ectomorphe : `1.08` (métabolisme rapide / NEAT élevé)
  - Mésomorphe : `1.00` (métabolisme équilibré)
  - Endomorphe : `0.93` (métabolisme économe)
- **Formule** : `TDEE_ajusté = Math.round(BMR × coeffActivite × coeffMorpho)`

### 3. Objectifs, Garde-fou BMR & Macronutriments (`1 kg = 7700 kcal`)

- **Rythmes hebdomadaires sûrs** :
  - **Ectomorphe** : Prise de masse `+0.40 kg/sem` (`+440 kcal/j`) · Perte de gras `-0.35 kg/sem` (`-385 kcal/j`)
  - **Mésomorphe** : Prise de masse `+0.30 kg/sem` (`+330 kcal/j`) · Perte de gras `-0.50 kg/sem` (`-550 kcal/j`)
  - **Endomorphe** : Prise de masse `+0.20 kg/sem` (`+220 kcal/j`) · Perte de gras `-0.60 kg/sem` (`-660 kcal/j`)
- **Garde-fou de sécurité** : les calories cibles ne descendent **jamais** sous le `BMR` calculé.
- **Macronutriments journaliers** :
  - **Protéines** (`4 kcal/g`) : `2.0 g/kg` (ectomorphe), `2.1 g/kg` (mésomorphe), `2.2 g/kg` (endomorphe)
  - **Lipides** (`9 kcal/g`) : `1.0 g/kg` (ectomorphe / mésomorphe), `0.9 g/kg` (endomorphe)
  - **Glucides** (`4 kcal/g`) : `Math.max(50, Math.round((caloriesCibles - (proteines × 4 + lipides × 9)) / 4))`

### 4. Auto-ajustement Dynamique (14 jours)

La fonction `recalculateTrajectory(historiquePesees, profil)` réalise une régression linéaire sur les pesées des 14 derniers jours, compare la pente réelle à la pente théorique et propose un ajustement calorique précis (`+/- 150 kcal/j`) tout en respectant le plancher BMR.

### 5. Entraînement en Salle, 1RM & Surcharge Progressive

- **Paramètres par morphologie** :
  - Ectomorphe : `6–10 reps`, repos `150 s`, focus polyarticulaire lourd
  - Mésomorphe : `8–12 reps`, repos `90 s`, hypertrophie équilibrée
  - Endomorphe : `10–15 reps`, repos `60 s`, haute densité métabolique
- **1RM estimé (Formule d'Epley)** : `poids × (1 + reps / 30)`
- **Surcharge progressive automatique** : lorsque toutes les séries prévues d'un exercice sont validées, REPZY suggère automatiquement **`+2.5 kg`** (haut du corps) ou **`+5 kg`** (bas du corps) pour la séance suivante.

---

## Déploiement Vercel (Zero-Config)

REPZY est 100 % **Local-First** et ne nécessite **aucune variable d'environnement** ni clé API pour fonctionner en production :

1. Importez le dépôt GitHub dans **Vercel**.
2. Laissez les paramètres Vite par défaut (`npm run build`, dossier `dist`).
3. Le fichier `vercel.json` gère automatiquement les redirections SPA et les en-têtes `no-cache` sur `/sw.js` et `/manifest.webmanifest`.

---

## Auteur

Développé et conçu par **El Hadji Mor Ndiaye**.

## Licence

Distribué sous licence **MIT** — voir le fichier [LICENSE](./LICENSE) (`Copyright (c) 2026 El Hadji Mor Ndiaye`).

