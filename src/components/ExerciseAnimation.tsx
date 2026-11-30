import React, { useState } from 'react';

export type ExerciseAnimationFamily =
  | 'push_horizontal'
  | 'squat_lunge'
  | 'pull_back'
  | 'hinge_glute'
  | 'shoulder_press'
  | 'arms_isolation'
  | 'core_metabolic';

export type AnimationPlaybackMode = 'loop' | 'start' | 'effort';

export interface ExerciseAnimationMeta {
  family: ExerciseAnimationFamily;
  muscleLabel: string;
  startLabel: string;
  effortLabel: string;
}

function normalizeName(name: string): string {
  return name
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

/**
 * Associe n'importe quel exercice à sa famille d'animation vectorielle dédiée.
 * Garantit qu'aucun exercice de `EXERCISES_GUIDE` ne tombe sur un fallback vide.
 */
export function resolveExerciseAnimationFamily(
  exerciseName: string
): ExerciseAnimationFamily {
  const n = normalizeName(exerciseName);

  if (
    n.includes('developpe couche') ||
    n.includes('developpe incline') ||
    n.includes('pompe') ||
    n.includes('appui avant') ||
    n.includes('ecarte') ||
    n.includes('bench')
  ) {
    return 'push_horizontal';
  }

  if (
    n.includes('squat') ||
    n.includes('fente') ||
    n.includes('presse') ||
    n.includes('leg extension') ||
    n.includes('mollet')
  ) {
    return 'squat_lunge';
  }

  if (
    n.includes('rowing') ||
    n.includes('traction') ||
    n.includes('tirage') ||
    n.includes('face pull') ||
    n.includes('poulie posture')
  ) {
    return 'pull_back';
  }

  if (
    n.includes('souleve') ||
    n.includes('roumain') ||
    n.includes('hip thrust') ||
    n.includes('leg curl') ||
    n.includes('rdl')
  ) {
    return 'hinge_glute';
  }

  if (
    n.includes('militaire') ||
    n.includes('elevation') ||
    n.includes('epaule') ||
    n.includes('overhead')
  ) {
    return 'shoulder_press';
  }

  if (
    n.includes('curl') ||
    n.includes('triceps') ||
    n.includes('dips') ||
    n.includes('barre au front') ||
    n.includes('biceps')
  ) {
    return 'arms_isolation';
  }

  // Gainage, Kettlebell swings, Burpees contrôlés, Finisher métabolique
  return 'core_metabolic';
}

const FAMILY_META: Record<ExerciseAnimationFamily, ExerciseAnimationMeta> = {
  push_horizontal: {
    family: 'push_horizontal',
    muscleLabel: 'Pectoraux & Triceps',
    startLabel: 'Barre basse contrôlée',
    effortLabel: 'Poussée complète',
  },
  squat_lunge: {
    family: 'squat_lunge',
    muscleLabel: 'Quadriceps & Fessiers',
    startLabel: 'Posture haute gainée',
    effortLabel: 'Flexion profonde',
  },
  pull_back: {
    family: 'pull_back',
    muscleLabel: 'Grand dorsal & Milieu du dos',
    startLabel: 'Bras tendus',
    effortLabel: 'Tirage coudes arrière',
  },
  hinge_glute: {
    family: 'hinge_glute',
    muscleLabel: 'Ischio-jambiers & Fessiers',
    startLabel: 'Alignement debout',
    effortLabel: 'Charnière de hanches',
  },
  shoulder_press: {
    family: 'shoulder_press',
    muscleLabel: 'Deltoïdes (Épaules)',
    startLabel: 'Charge aux clavicules',
    effortLabel: 'Poussée verticale',
  },
  arms_isolation: {
    family: 'arms_isolation',
    muscleLabel: 'Biceps / Triceps',
    startLabel: 'Coudes verrouillés',
    effortLabel: 'Contraction ciblée',
  },
  core_metabolic: {
    family: 'core_metabolic',
    muscleLabel: 'Sangle abdominale & Cardio',
    startLabel: 'Gainage neutre',
    effortLabel: 'Impulsion dynamique',
  },
};

export function getAnimationMetadata(
  exerciseName: string
): ExerciseAnimationMeta {
  const family = resolveExerciseAnimationFamily(exerciseName);
  return FAMILY_META[family];
}

interface ExerciseAnimationProps {
  exerciseName: string;
  /** Mode miniature pour la carte d'exercice dans LiveWorkoutTab */
  compact?: boolean;
  className?: string;
}

export const ExerciseAnimation: React.FC<ExerciseAnimationProps> = ({
  exerciseName,
  compact = false,
  className = '',
}) => {
  const [mode, setMode] = useState<AnimationPlaybackMode>('loop');
  const meta = getAnimationMetadata(exerciseName);

  const renderScene = () => {
    switch (meta.family) {
      /* 1. Développé couché / Pompes */
      case 'push_horizontal':
        return (
          <g>
            {/* Banc horizontal */}
            <rect
              x="44"
              y="92"
              width="132"
              height="6"
              rx="3"
              fill="var(--svg-equip-stroke)"
              opacity="0.45"
            />
            <line
              x1="60"
              y1="98"
              x2="60"
              y2="118"
              stroke="var(--svg-equip-stroke)"
              strokeWidth="3.5"
              strokeLinecap="round"
            />
            <line
              x1="160"
              y1="98"
              x2="160"
              y2="118"
              stroke="var(--svg-equip-stroke)"
              strokeWidth="3.5"
              strokeLinecap="round"
            />

            {/* Silhouette allongée sur banc */}
            <circle cx="64" cy="81" r="8" stroke="var(--svg-body-stroke)" strokeWidth="3.2" fill="none" />
            <line x1="74" y1="84" x2="132" y2="84" stroke="var(--svg-body-stroke)" strokeWidth="4.5" strokeLinecap="round" />
            {/* Pectoraux illuminés en #4EE388 */}
            <ellipse
              cx="94"
              cy="82"
              rx="14"
              ry="5.5"
              fill="#4EE388"
              className="ex-muscle-pulse"
            />
            {/* Jambes fléchies pieds au sol */}
            <polyline
              points="132,84 156,88 164,116"
              fill="none"
              stroke="var(--svg-body-stroke)"
              strokeWidth="4"
              strokeLinecap="round"
              strokeLinejoin="round"
            />

            {/* Groupe animé : bras + barre */}
            <g className="ex-anim-push">
              <line x1="88" y1="82" x2="88" y2="56" stroke="var(--svg-body-stroke)" strokeWidth="3.8" strokeLinecap="round" />
              <line x1="104" y1="82" x2="104" y2="56" stroke="var(--svg-body-stroke)" strokeWidth="3.8" strokeLinecap="round" />
              {/* Barre & disques */}
              <line x1="68" y1="54" x2="124" y2="54" stroke="#4EE388" strokeWidth="3.5" strokeLinecap="round" />
              <rect x="70" y="45" width="5" height="18" rx="1.5" fill="#4EE388" />
              <rect x="117" y="45" width="5" height="18" rx="1.5" fill="#4EE388" />
            </g>

            {/* Flèche directionnelle poussée vers le haut */}
            <g className="ex-arrow-pulse">
              <line x1="146" y1="58" x2="146" y2="34" stroke="#4EE388" strokeWidth="2.5" strokeLinecap="round" />
              <polyline points="140,40 146,33 152,40" fill="none" stroke="#4EE388" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
            </g>
          </g>
        );

      /* 2. Squat barre / Fentes / Presse */
      case 'squat_lunge':
        return (
          <g>
            {/* Ligne de sol */}
            <line x1="36" y1="118" x2="184" y2="118" stroke="var(--svg-equip-stroke)" strokeWidth="2" opacity="0.5" />
            {/* Pieds fixes au sol */}
            <line x1="94" y1="116" x2="106" y2="116" stroke="var(--svg-body-stroke)" strokeWidth="4" strokeLinecap="round" />
            <line x1="114" y1="116" x2="126" y2="116" stroke="var(--svg-body-stroke)" strokeWidth="4" strokeLinecap="round" />

            {/* Partie supérieure animée (descente squat) */}
            <g className="ex-anim-squat">
              {/* Barre sur les épaules */}
              <line x1="72" y1="36" x2="148" y2="36" stroke="#4EE388" strokeWidth="3.5" strokeLinecap="round" />
              <rect x="73" y="27" width="5" height="18" rx="1.5" fill="#4EE388" />
              <rect x="142" y="27" width="5" height="18" rx="1.5" fill="#4EE388" />

              {/* Tête & buste */}
              <circle cx="110" cy="24" r="8" stroke="var(--svg-body-stroke)" strokeWidth="3.2" fill="none" />
              <line x1="110" y1="34" x2="110" y2="68" stroke="var(--svg-body-stroke)" strokeWidth="4.5" strokeLinecap="round" />
              {/* Bras tenant la barre */}
              <polyline points="92,36 100,46 110,42" fill="none" stroke="var(--svg-body-stroke)" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
              <polyline points="128,36 120,46 110,42" fill="none" stroke="var(--svg-body-stroke)" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
              {/* Quadriceps / Fessiers illuminés en #4EE388 */}
              <ellipse cx="101" cy="78" rx="6" ry="12" fill="#4EE388" className="ex-muscle-pulse" />
              <ellipse cx="119" cy="78" rx="6" ry="12" fill="#4EE388" className="ex-muscle-pulse" />
              {/* Cuisses */}
              <line x1="110" y1="68" x2="96" y2="92" stroke="var(--svg-body-stroke)" strokeWidth="4.2" strokeLinecap="round" />
              <line x1="110" y1="68" x2="124" y2="92" stroke="var(--svg-body-stroke)" strokeWidth="4.2" strokeLinecap="round" />
            </g>

            {/* Flèche verticale */}
            <g className="ex-arrow-pulse">
              <line x1="166" y1="44" x2="166" y2="72" stroke="#4EE388" strokeWidth="2.5" strokeLinecap="round" />
              <polyline points="160,66 166,73 172,66" fill="none" stroke="#4EE388" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
            </g>
          </g>
        );

      /* 3. Rowing barre / Tractions */
      case 'pull_back':
        return (
          <g>
            <line x1="36" y1="118" x2="184" y2="118" stroke="var(--svg-equip-stroke)" strokeWidth="2" opacity="0.5" />
            {/* Silhouette buste penché pour rowing */}
            <circle cx="136" cy="44" r="8" stroke="var(--svg-body-stroke)" strokeWidth="3.2" fill="none" />
            <line x1="128" y1="50" x2="88" y2="70" stroke="var(--svg-body-stroke)" strokeWidth="4.5" strokeLinecap="round" />
            {/* Grand dorsal illuminé */}
            <ellipse cx="108" cy="59" rx="13" ry="5.5" transform="rotate(-26 108 59)" fill="#4EE388" className="ex-muscle-pulse" />
            {/* Jambes stables */}
            <polyline points="88,70 98,94 94,116" fill="none" stroke="var(--svg-body-stroke)" strokeWidth="4.2" strokeLinecap="round" strokeLinejoin="round" />

            {/* Bras + barre tirée vers le ventre */}
            <g className="ex-anim-pull">
              <line x1="122" y1="54" x2="122" y2="92" stroke="var(--svg-body-stroke)" strokeWidth="3.8" strokeLinecap="round" />
              <line x1="104" y1="94" x2="140" y2="94" stroke="#4EE388" strokeWidth="3.5" strokeLinecap="round" />
              <circle cx="122" cy="94" r="8" fill="none" stroke="#4EE388" strokeWidth="3.5" />
            </g>

            {/* Flèche tirage vers le haut */}
            <g className="ex-arrow-pulse">
              <line x1="162" y1="88" x2="162" y2="60" stroke="#4EE388" strokeWidth="2.5" strokeLinecap="round" />
              <polyline points="156,66 162,59 168,66" fill="none" stroke="#4EE388" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
            </g>
          </g>
        );

      /* 4. Soulevé de terre roumain / Hip thrust / Leg curl */
      case 'hinge_glute':
        return (
          <g>
            <line x1="36" y1="118" x2="184" y2="118" stroke="var(--svg-equip-stroke)" strokeWidth="2" opacity="0.5" />
            {/* Jambes stables + ischios illuminés */}
            <line x1="102" y1="70" x2="96" y2="116" stroke="var(--svg-body-stroke)" strokeWidth="4.5" strokeLinecap="round" />
            <ellipse cx="96" cy="88" rx="5.5" ry="14" fill="#4EE388" className="ex-muscle-pulse" />

            {/* Buste + barre pivotant sur la hanche (102, 70) */}
            <g className="ex-anim-hinge" style={{ transformOrigin: '102px 70px' }}>
              <line x1="102" y1="70" x2="108" y2="34" stroke="var(--svg-body-stroke)" strokeWidth="4.5" strokeLinecap="round" />
              <circle cx="110" cy="23" r="8" stroke="var(--svg-body-stroke)" strokeWidth="3.2" fill="none" />
              {/* Bras pendant le long des cuisses + barre */}
              <line x1="108" y1="38" x2="116" y2="76" stroke="var(--svg-body-stroke)" strokeWidth="3.5" strokeLinecap="round" />
              <circle cx="118" cy="80" r="8" fill="none" stroke="#4EE388" strokeWidth="3.5" />
            </g>

            {/* Flèche courbe de charnière */}
            <g className="ex-arrow-pulse">
              <path d="M 142 36 Q 158 50 156 68" fill="none" stroke="#4EE388" strokeWidth="2.5" strokeLinecap="round" />
              <polyline points="150,62 156,69 162,62" fill="none" stroke="#4EE388" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
            </g>
          </g>
        );

      /* 5. Développé militaire / Élévations latérales */
      case 'shoulder_press':
        return (
          <g>
            <line x1="36" y1="118" x2="184" y2="118" stroke="var(--svg-equip-stroke)" strokeWidth="2" opacity="0.5" />
            {/* Silhouette debout */}
            <circle cx="110" cy="36" r="8" stroke="var(--svg-body-stroke)" strokeWidth="3.2" fill="none" />
            <line x1="110" y1="46" x2="110" y2="82" stroke="var(--svg-body-stroke)" strokeWidth="4.5" strokeLinecap="round" />
            <line x1="110" y1="82" x2="100" y2="116" stroke="var(--svg-body-stroke)" strokeWidth="4.2" strokeLinecap="round" />
            <line x1="110" y1="82" x2="120" y2="116" stroke="var(--svg-body-stroke)" strokeWidth="4.2" strokeLinecap="round" />

            {/* Deltoïdes illuminés */}
            <circle cx="94" cy="50" r="6" fill="#4EE388" className="ex-muscle-pulse" />
            <circle cx="126" cy="50" r="6" fill="#4EE388" className="ex-muscle-pulse" />

            {/* Barre poussée au-dessus de la tête */}
            <g className="ex-anim-press">
              <line x1="92" y1="52" x2="86" y2="38" stroke="var(--svg-body-stroke)" strokeWidth="3.5" strokeLinecap="round" />
              <line x1="128" y1="52" x2="134" y2="38" stroke="var(--svg-body-stroke)" strokeWidth="3.5" strokeLinecap="round" />
              <line x1="72" y1="36" x2="148" y2="36" stroke="#4EE388" strokeWidth="3.5" strokeLinecap="round" />
              <rect x="74" y="29" width="5" height="14" rx="1.5" fill="#4EE388" />
              <rect x="141" y="29" width="5" height="14" rx="1.5" fill="#4EE388" />
            </g>

            {/* Flèche verticale vers le haut */}
            <g className="ex-arrow-pulse">
              <line x1="168" y1="54" x2="168" y2="26" stroke="#4EE388" strokeWidth="2.5" strokeLinecap="round" />
              <polyline points="162,32 168,25 174,32" fill="none" stroke="#4EE388" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
            </g>
          </g>
        );

      /* 6. Curl biceps / Extensions triceps / Dips */
      case 'arms_isolation':
        return (
          <g>
            <line x1="36" y1="118" x2="184" y2="118" stroke="var(--svg-equip-stroke)" strokeWidth="2" opacity="0.5" />
            {/* Silhouette profil debout */}
            <circle cx="102" cy="28" r="8" stroke="var(--svg-body-stroke)" strokeWidth="3.2" fill="none" />
            <line x1="102" y1="38" x2="102" y2="78" stroke="var(--svg-body-stroke)" strokeWidth="4.5" strokeLinecap="round" />
            <line x1="102" y1="78" x2="96" y2="116" stroke="var(--svg-body-stroke)" strokeWidth="4.2" strokeLinecap="round" />
            <line x1="102" y1="78" x2="110" y2="116" stroke="var(--svg-body-stroke)" strokeWidth="4.2" strokeLinecap="round" />

            {/* Bras supérieur fixe + biceps illuminé */}
            <line x1="102" y1="44" x2="106" y2="68" stroke="var(--svg-body-stroke)" strokeWidth="3.8" strokeLinecap="round" />
            <ellipse cx="108" cy="57" rx="5.5" ry="9" fill="#4EE388" className="ex-muscle-pulse" />

            {/* Avant-bras pivotant au coude (106, 68) */}
            <g className="ex-anim-curl" style={{ transformOrigin: '106px 68px' }}>
              <line x1="106" y1="68" x2="132" y2="76" stroke="var(--svg-body-stroke)" strokeWidth="3.8" strokeLinecap="round" />
              <circle cx="136" cy="77" r="6" fill="#4EE388" />
            </g>

            {/* Flèche de flexion */}
            <g className="ex-arrow-pulse">
              <path d="M 152 72 Q 158 54 144 42" fill="none" stroke="#4EE388" strokeWidth="2.5" strokeLinecap="round" />
              <polyline points="144,49 143,41 151,43" fill="none" stroke="#4EE388" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
            </g>
          </g>
        );

      /* 7. Gainage / Finisher métabolique */
      case 'core_metabolic':
        return (
          <g>
            {/* Sol */}
            <line x1="30" y1="108" x2="190" y2="108" stroke="var(--svg-equip-stroke)" strokeWidth="2" opacity="0.5" />
            {/* Planche dynamique / Gainage */}
            <g className="ex-anim-core">
              <circle cx="58" cy="70" r="8" stroke="var(--svg-body-stroke)" strokeWidth="3.2" fill="none" />
              <line x1="68" y1="74" x2="158" y2="94" stroke="var(--svg-body-stroke)" strokeWidth="4.5" strokeLinecap="round" />
              {/* Sangle abdominale illuminée */}
              <ellipse cx="108" cy="85" rx="18" ry="5.5" transform="rotate(12 108 85)" fill="#4EE388" className="ex-muscle-pulse" />
              {/* Appui bras avant */}
              <polyline points="74,76 68,104 82,104" fill="none" stroke="var(--svg-body-stroke)" strokeWidth="3.8" strokeLinecap="round" strokeLinejoin="round" />
              {/* Pointes de pieds */}
              <line x1="158" y1="94" x2="162" y2="106" stroke="var(--svg-body-stroke)" strokeWidth="3.8" strokeLinecap="round" />
            </g>

            {/* Flèche gainage */}
            <g className="ex-arrow-pulse">
              <line x1="110" y1="62" x2="110" y2="42" stroke="#4EE388" strokeWidth="2.5" strokeLinecap="round" />
              <polyline points="104,48 110,41 116,48" fill="none" stroke="#4EE388" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
            </g>
          </g>
        );
    }
  };

  if (compact) {
    return (
      <div
        data-ex-mode="loop"
        aria-hidden="true"
        className={`w-16 h-12 rounded-xl bg-[#000000] border border-[#1C1C1C] overflow-hidden shrink-0 flex items-center justify-center ${className}`}
      >
        <svg viewBox="0 0 220 132" className="w-full h-full">
          {renderScene()}
        </svg>
      </div>
    );
  }

  return (
    <div className={`space-y-2.5 ${className}`}>
      {/* Cadre technique sobre avec grille discrète */}
      <div
        data-ex-mode={mode}
        className="relative w-full rounded-xl bg-[#000000] border border-[#1C1C1C] overflow-hidden"
      >
        <svg
          viewBox="0 0 220 132"
          role="img"
          aria-label={`Démonstration animée : ${exerciseName} — ${meta.muscleLabel}`}
          className="w-full h-40 sm:h-44 block"
        >
          <defs>
            <pattern
              id="repzy-tech-grid"
              width="16"
              height="16"
              patternUnits="userSpaceOnUse"
            >
              <path
                d="M 16 0 L 0 0 0 16"
                fill="none"
                stroke="#2A2A2A"
                strokeWidth="0.6"
                opacity="0.55"
              />
            </pattern>
          </defs>
          <rect width="220" height="132" fill="url(#repzy-tech-grid)" />
          {renderScene()}
        </svg>

        {/* Badge muscle actif */}
        <div className="absolute top-2.5 left-2.5 px-2.5 py-1 rounded-full bg-black/75 border border-[#2A2A2A] text-[10px] font-bold text-[#4EE388] flex items-center gap-1.5">
          <span className="w-1.5 h-1.5 rounded-full bg-[#4EE388]" />
          {meta.muscleLabel}
        </div>

        {/* Badge phase active */}
        <div className="absolute bottom-2 right-2.5 px-2 py-0.5 rounded bg-black/75 text-[10px] font-semibold text-zinc-300">
          {mode === 'loop'
            ? 'Cycle continu (2.8s)'
            : mode === 'start'
              ? meta.startLabel
              : meta.effortLabel}
        </div>
      </div>

      {/* Contrôles interactifs simples */}
      <div
        role="group"
        aria-label="Contrôle de la démonstration"
        className="grid grid-cols-3 gap-1.5"
      >
        {(
          [
            { key: 'loop', label: 'Animation' },
            { key: 'start', label: 'Étape 1 : Départ' },
            { key: 'effort', label: 'Étape 2 : Effort' },
          ] as const
        ).map((opt) => {
          const active = mode === opt.key;
          return (
            <button
              key={opt.key}
              type="button"
              onClick={() => setMode(opt.key)}
              className={`min-h-10 px-2 rounded-xl text-[11px] font-bold border transition cursor-pointer ${
                active
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-main)] text-[var(--text-secondary)]'
              }`}
            >
              {opt.label}
            </button>
          );
        })}
      </div>
    </div>
  );
};

