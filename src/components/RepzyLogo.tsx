import React from 'react';

interface RepzyLogoProps {
  size?: 'sm' | 'md' | 'lg';
  showWordmark?: boolean;
  className?: string;
}

const SIZE_MAP = {
  sm: { iconH: 24, textClass: 'text-base tracking-[0.12em]' },
  md: { iconH: 28, textClass: 'text-lg tracking-[0.14em]' },
  lg: { iconH: 36, textClass: 'text-2xl tracking-[0.14em]' },
};

/**
 * Logo vectoriel dynamique REPZY.
 * - Le symbole géométrique (R + flèche ascendante) reste toujours vert menthe
 *   (#4EE388 en mode sombre, #22C55E en mode clair) et ne devient jamais noir.
 * - Le texte "REPZY" utilise `currentColor` (#FFFFFF en sombre, #141414 en clair).
 */
export const RepzyLogo: React.FC<RepzyLogoProps> = ({
  size = 'md',
  showWordmark = true,
  className = '',
}) => {
  const { iconH, textClass } = SIZE_MAP[size];
  const iconW = Math.round((iconH * 214) / 179);

  return (
    <span
      className={`inline-flex items-center gap-2.5 select-none text-[var(--text-primary)] ${className}`}
    >
      <svg
        width={iconW}
        height={iconH}
        viewBox="0 0 214 179"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <g fill="var(--logo-symbol)">
          {/* Courbe supérieure du R (tête de flèche arrondie) */}
          <path d="M18 0H142C179 0 202 22 202 52C202 79 181 98 152 98H146V37H54L18 0Z" />
          {/* Barre diagonale ascendante gauche */}
          <path d="M70 57H124L0 179V127L70 57Z" />
          {/* Chevron inférieur (flèche de progression) */}
          <path d="M122 85L214 179H161L122 139L83 179H30L122 85Z" />
        </g>
      </svg>

      {showWordmark && (
        <span
          className={`font-black leading-none uppercase ${textClass}`}
          style={{ color: 'currentColor' }}
        >
          REPZY
        </span>
      )}
    </span>
  );
};

