import React from 'react';

export interface RepzyLogoProps {
  size?: 'sm' | 'md' | 'lg';
  showWordmark?: boolean;
  className?: string;
}

const SIZE_MAP = {
  sm: { iconH: 22, textClass: 'text-[1.45rem] tracking-[0.04em]' },
  md: { iconH: 27, textClass: 'text-[1.8rem] tracking-[0.04em]' },
  lg: { iconH: 36, textClass: 'text-[2.45rem] tracking-[0.05em]' },
};

/**
 * Logo vectoriel fusionné [R]EPZY.
 * - Le symbole géométrique (R + flèche ascendante) vert menthe (#4EE388)
 *   sert directement de première lettre et se colle harmonieusement à "EPZY".
 * - Aucune redondance du « R » : rendu propre [R]EPZY en Barlow Condensed.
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
      aria-label="REPZY"
      className={`inline-flex items-center gap-0.5 select-none text-[var(--text-primary)] ${className}`}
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
          className={`font-display font-black leading-[0.86] uppercase translate-y-[0.5px] ${textClass}`}
          style={{ color: 'currentColor' }}
        >
          EPZY
        </span>
      )}
    </span>
  );
};

export const BrandLogo = RepzyLogo;
