import React from 'react';
import type { Morphologie } from '../lib/fitnessEngine';

interface MorphologyIllustrationProps {
  morphologie: Morphologie;
  size?: 'sm' | 'md';
  className?: string;
}

/**
 * Silhouettes vectorielles comparatives stylisées pour le Simulateur Morphologique
 * et les cartes somatotypes de ProfileTab.
 */
export const MorphologyIllustration: React.FC<MorphologyIllustrationProps> = ({
  morphologie,
  size = 'md',
  className = '',
}) => {
  const dimClass = size === 'sm' ? 'w-12 h-14' : 'w-20 h-24';

  return (
    <svg
      viewBox="0 0 88 104"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-label={`Silhouette ${morphologie}`}
      className={`${dimClass} shrink-0 ${className}`}
    >
      {/* Halo subtil vert menthe */}
      <circle cx="44" cy="52" r="36" fill="var(--accent-soft)" />

      {morphologie === 'ectomorphe' && (
        <g>
          {/* Silhouette fine, épaules étroites, membres longs */}
          <circle
            cx="44"
            cy="19"
            r="7.5"
            stroke="var(--svg-body-stroke)"
            strokeWidth="2.6"
          />
          <path
            d="M34 32 C34 29 54 29 54 32 L52 60 L36 60 Z"
            stroke="var(--svg-body-stroke)"
            strokeWidth="2.6"
            strokeLinejoin="round"
            fill="var(--bg-main)"
          />
          {/* Bras fins */}
          <path
            d="M34 33 L28 58 M54 33 L60 58"
            stroke="var(--svg-body-stroke)"
            strokeWidth="2.4"
            strokeLinecap="round"
          />
          {/* Jambes longues */}
          <path
            d="M39 60 L37 92 M49 60 L51 92"
            stroke="var(--svg-body-stroke)"
            strokeWidth="2.6"
            strokeLinecap="round"
          />
          {/* Éclair métabolisme rapide en #4EE388 */}
          <path
            d="M68 18 L60 30 H66 L62 42 L74 28 H67 Z"
            fill="#4EE388"
          />
        </g>
      )}

      {morphologie === 'mesomorphe' && (
        <g>
          {/* Buste en V équilibré, épaules athlétiques, taille dessinée */}
          <circle
            cx="44"
            cy="19"
            r="7.5"
            stroke="var(--svg-body-stroke)"
            strokeWidth="2.6"
          />
          <path
            d="M27 32 C27 29 61 29 61 32 L53 60 L35 60 Z"
            stroke="var(--svg-body-stroke)"
            strokeWidth="2.8"
            strokeLinejoin="round"
            fill="var(--bg-main)"
          />
          {/* Accent V-taper vert menthe */}
          <path
            d="M32 35 L44 52 L56 35"
            stroke="#4EE388"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {/* Bras athlétiques */}
          <path
            d="M27 34 L22 58 M61 34 L66 58"
            stroke="var(--svg-body-stroke)"
            strokeWidth="3"
            strokeLinecap="round"
          />
          {/* Jambes équilibrées */}
          <path
            d="M38 60 L35 92 M50 60 L53 92"
            stroke="var(--svg-body-stroke)"
            strokeWidth="3.2"
            strokeLinecap="round"
          />
        </g>
      )}

      {morphologie === 'endomorphe' && (
        <g>
          {/* Ossature large, forte densité corporelle */}
          <circle
            cx="44"
            cy="19"
            r="8"
            stroke="var(--svg-body-stroke)"
            strokeWidth="2.8"
          />
          <path
            d="M26 33 C26 28 62 28 62 33 L60 62 C60 65 28 65 28 62 Z"
            stroke="var(--svg-body-stroke)"
            strokeWidth="2.8"
            strokeLinejoin="round"
            fill="var(--bg-main)"
          />
          {/* Anneau métabolique vert menthe */}
          <rect
            x="33"
            y="43"
            width="22"
            height="10"
            rx="5"
            stroke="#4EE388"
            strokeWidth="2.4"
          />
          {/* Bras puissants */}
          <path
            d="M25 35 L20 59 M63 35 L68 59"
            stroke="var(--svg-body-stroke)"
            strokeWidth="3.4"
            strokeLinecap="round"
          />
          {/* Jambes solides */}
          <path
            d="M36 63 L34 92 M52 63 L54 92"
            stroke="var(--svg-body-stroke)"
            strokeWidth="3.8"
            strokeLinecap="round"
          />
        </g>
      )}
    </svg>
  );
};

interface StepIllustrationProps {
  step: 1 | 2 | 3 | 4;
}

/**
 * 4 illustrations vectorielles dédiées aux 4 étapes du parcours dans LandingPage.tsx.
 */
export const StepIllustration: React.FC<StepIllustrationProps> = ({ step }) => {
  return (
    <div className="w-full h-24 rounded-xl bg-[var(--bg-main)] border border-[var(--border-subtle)] flex items-center justify-center overflow-hidden">
      <svg viewBox="0 0 180 84" fill="none" className="w-full h-full">
        {step === 1 && (
          /* Étape 1 : Analyse biométrique (scan + barres BMR/TDEE) */
          <g>
            <rect x="20" y="14" width="52" height="56" rx="8" stroke="var(--border-subtle)" strokeWidth="1.5" />
            <circle cx="46" cy="28" r="6" stroke="var(--svg-body-stroke)" strokeWidth="2" />
            <path d="M36 42 C36 38 56 38 56 42 L53 60 H39 Z" stroke="var(--svg-body-stroke)" strokeWidth="2" />
            <line x1="26" y1="44" x2="66" y2="44" stroke="#4EE388" strokeWidth="1.8" strokeDasharray="3 2" />
            {/* Barres BMR / TDEE / Cible */}
            <rect x="88" y="22" width="46" height="7" rx="3.5" fill="var(--bg-elevated)" />
            <rect x="88" y="22" width="32" height="7" rx="3.5" fill="var(--svg-body-stroke)" opacity="0.6" />
            <rect x="88" y="38" width="68" height="7" rx="3.5" fill="var(--bg-elevated)" />
            <rect x="88" y="38" width="54" height="7" rx="3.5" fill="#4EE388" />
            <rect x="88" y="54" width="68" height="7" rx="3.5" fill="var(--bg-elevated)" />
            <rect x="88" y="54" width="62" height="7" rx="3.5" fill="#4EE388" opacity="0.55" />
          </g>
        )}

        {step === 2 && (
          /* Étape 2 : Courbe à paliers ascendants */
          <g>
            <line x1="20" y1="68" x2="160" y2="68" stroke="var(--border-subtle)" strokeWidth="1.5" />
            <polyline
              points="26,60 62,52 98,38 134,26 154,18"
              fill="none"
              stroke="#4EE388"
              strokeWidth="2.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            {[
              [26, 60],
              [62, 52],
              [98, 38],
              [134, 26],
              [154, 18],
            ].map(([cx, cy], i) => (
              <circle
                key={i}
                cx={cx}
                cy={cy}
                r={i === 4 ? 5 : 3.5}
                fill={i === 4 ? '#4EE388' : 'var(--bg-main)'}
                stroke="#4EE388"
                strokeWidth="2"
              />
            ))}
          </g>
        )}

        {step === 3 && (
          /* Étape 3 : Chronomètre & haltère en salle */
          <g>
            {/* Chrono */}
            <circle cx="56" cy="44" r="22" stroke="var(--svg-body-stroke)" strokeWidth="2.2" />
            <path d="M56 22 A22 22 0 0 1 78 44" stroke="#4EE388" strokeWidth="3" strokeLinecap="round" />
            <line x1="56" y1="44" x2="56" y2="32" stroke="#4EE388" strokeWidth="2.4" strokeLinecap="round" />
            <line x1="56" y1="44" x2="65" y2="44" stroke="var(--svg-body-stroke)" strokeWidth="2.2" strokeLinecap="round" />
            <rect x="50" y="16" width="12" height="3.5" rx="1.5" fill="var(--svg-body-stroke)" />
            {/* Haltère */}
            <line x1="98" y1="44" x2="156" y2="44" stroke="var(--svg-body-stroke)" strokeWidth="3.5" strokeLinecap="round" />
            <rect x="102" y="30" width="7" height="28" rx="2" fill="#4EE388" />
            <rect x="111" y="34" width="5" height="20" rx="1.5" fill="var(--svg-body-stroke)" />
            <rect x="145" y="30" width="7" height="28" rx="2" fill="#4EE388" />
            <rect x="138" y="34" width="5" height="20" rx="1.5" fill="var(--svg-body-stroke)" />
          </g>
        )}

        {step === 4 && (
          /* Étape 4 : Jauge de recalibrage (±150 kcal) */
          <g>
            <path
              d="M42 62 A48 48 0 0 1 138 62"
              fill="none"
              stroke="var(--bg-elevated)"
              strokeWidth="8"
              strokeLinecap="round"
            />
            <path
              d="M64 24 A48 48 0 0 1 124 30"
              fill="none"
              stroke="#4EE388"
              strokeWidth="8"
              strokeLinecap="round"
            />
            {/* Aiguille centrée vers la zone verte */}
            <line x1="90" y1="62" x2="108" y2="30" stroke="var(--svg-body-stroke)" strokeWidth="2.8" strokeLinecap="round" />
            <circle cx="90" cy="62" r="5" fill="#4EE388" />
          </g>
        )}
      </svg>
    </div>
  );
};

