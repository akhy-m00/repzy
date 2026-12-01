import React, { useMemo, useState } from 'react';
import { LineChart } from 'lucide-react';
import type {
  CardioSessionRecord,
  SeanceEnregistree,
} from '../services/storageService';
import {
  buildProgressionChartSeries,
  type ProgressionMetricKey,
} from '../lib/progressionChart';

interface ProgressionChartCardProps {
  workouts: SeanceEnregistree[];
  cardioSessions: CardioSessionRecord[];
}

const METRIC_TABS: Array<{ key: ProgressionMetricKey; label: string }> = [
  { key: 'volume', label: 'Volume (kg)' },
  { key: 'strength', label: 'Force 1RM' },
  { key: 'cardio', label: 'Cardio (km)' },
];

export const ProgressionChartCard: React.FC<ProgressionChartCardProps> = ({
  workouts,
  cardioSessions,
}) => {
  const [metric, setMetric] = useState<ProgressionMetricKey>('volume');
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);

  const series = useMemo(
    () => buildProgressionChartSeries(metric, workouts, cardioSessions, 12),
    [metric, workouts, cardioSessions]
  );

  const strokeColor =
    series.trend === 'down' ? '#F87171' : '#4EE388';
  const gradientId = `repzy-prog-grad-${metric}-${series.trend}`;

  const geometry = useMemo(() => {
    if (!series.hasEnoughData) return null;
    const width = 340;
    const height = 152;
    const padLeft = 36;
    const padRight = 14;
    const padTop = 18;
    const padBottom = 26;
    const plotW = width - padLeft - padRight;
    const plotH = height - padTop - padBottom;

    const values = series.points.map((p) => p.value);
    const minVal = Math.min(...values);
    const maxVal = Math.max(...values);
    const span = Math.max(1, maxVal - minVal);
    const yMin = Math.max(0, minVal - span * 0.15);
    const yMax = maxVal + span * 0.15;
    const yRange = Math.max(1, yMax - yMin);

    const coords = series.points.map((pt, i) => {
      const x =
        padLeft +
        (i / Math.max(1, series.points.length - 1)) * plotW;
      const y =
        padTop + plotH - ((pt.value - yMin) / yRange) * plotH;
      return { x, y, ...pt };
    });

    // Chemin lissé (courbe quadratique douce entre points)
    let lineD = `M ${coords[0].x.toFixed(1)} ${coords[0].y.toFixed(1)}`;
    for (let i = 1; i < coords.length; i++) {
      const prev = coords[i - 1];
      const curr = coords[i];
      const midX = ((prev.x + curr.x) / 2).toFixed(1);
      const midY = ((prev.y + curr.y) / 2).toFixed(1);
      if (i === 1) {
        lineD += ` L ${midX} ${midY}`;
      } else {
        lineD += ` Q ${prev.x.toFixed(1)} ${prev.y.toFixed(1)}, ${midX} ${midY}`;
      }
      if (i === coords.length - 1) {
        lineD += ` L ${curr.x.toFixed(1)} ${curr.y.toFixed(1)}`;
      }
    }

    const bottomY = padTop + plotH;
    const areaD = `${lineD} L ${coords[coords.length - 1].x.toFixed(1)} ${bottomY.toFixed(1)} L ${coords[0].x.toFixed(1)} ${bottomY.toFixed(1)} Z`;

    const gridLevels = [
      { y: padTop, label: yMax >= 100 ? Math.round(yMax) : Number(yMax.toFixed(1)) },
      {
        y: padTop + plotH / 2,
        label:
          (yMax + yMin) / 2 >= 100
            ? Math.round((yMax + yMin) / 2)
            : Number(((yMax + yMin) / 2).toFixed(1)),
      },
      { y: bottomY, label: yMin >= 100 ? Math.round(yMin) : Number(yMin.toFixed(1)) },
    ];

    return { width, height, coords, lineD, areaD, gridLevels, padLeft, padRight };
  }, [series]);

  const activePoint =
    geometry && selectedIdx !== null && geometry.coords[selectedIdx]
      ? geometry.coords[selectedIdx]
      : geometry
        ? geometry.coords[geometry.coords.length - 1]
        : null;

  return (
    <section className="repzy-card p-4 sm:p-5 space-y-3.5">
      {/* En-tête + Badge de tendance */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <LineChart className="w-4 h-4 text-[var(--accent)] shrink-0" />
          <h3 className="text-sm sm:text-base font-extrabold truncate">
            Courbe de Progression
          </h3>
        </div>

        {series.hasEnoughData && (
          <span
            className={`text-[11px] font-extrabold px-2.5 py-1 rounded-full tabular-nums shrink-0 ${
              series.trend === 'up'
                ? 'bg-[#4EE388]/15 text-[#4EE388]'
                : series.trend === 'down'
                  ? 'bg-[#F87171]/15 text-[#F87171]'
                  : 'bg-[var(--bg-elevated)] text-[var(--text-secondary)]'
            }`}
          >
            {series.trendBadge}
          </span>
        )}
      </div>

      {/* Sélecteur de métrique (pilules style iOS) */}
      <div
        role="tablist"
        aria-label="Métrique de progression"
        className="grid grid-cols-3 p-1 rounded-2xl bg-[var(--bg-main)] border border-[var(--border-subtle)]"
      >
        {METRIC_TABS.map((tab) => {
          const active = metric === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => {
                setMetric(tab.key);
                setSelectedIdx(null);
              }}
              className={`min-h-9 px-1.5 rounded-xl text-[11px] sm:text-xs font-extrabold transition cursor-pointer truncate ${
                active
                  ? 'bg-[var(--bg-elevated)] text-[var(--accent)] border border-[var(--border-subtle)] shadow-sm'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Graphique SVG interactif sur fond #0D0D0D ou État vierge propre */}
      {!geometry ? (
        <div className="p-5 rounded-2xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-center space-y-1.5">
          <p className="text-xs font-bold text-[var(--text-primary)]">
            {series.title}
          </p>
          <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
            La courbe apparaîtra automatiquement dès ta 2ᵉ séance enregistrée
            ({series.points.length}/2).
          </p>
        </div>
      ) : (
        <div className="p-3 rounded-2xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] space-y-2">
          {/* Détail du point sélectionné */}
          {activePoint && (
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs tabular-nums px-1">
              <span className="text-[var(--text-secondary)] truncate">
                {activePoint.dateISO} ·{' '}
                <strong className="text-[var(--text-primary)]">
                  {activePoint.sessionName}
                </strong>
              </span>
              <span
                className="font-extrabold shrink-0"
                style={{ color: strokeColor }}
              >
                {activePoint.value.toLocaleString('fr-FR')} {series.unit}
              </span>
            </div>
          )}

          <svg
            key={`${metric}-${series.trend}`}
            viewBox={`0 0 ${geometry.width} ${geometry.height}`}
            className="w-full h-40 overflow-visible"
            role="img"
            aria-label={`Courbe ${series.title}`}
          >
            <defs>
              <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={strokeColor} stopOpacity="0.28" />
                <stop offset="100%" stopColor={strokeColor} stopOpacity="0.0" />
              </linearGradient>
            </defs>

            {/* Grille horizontale discrète */}
            {geometry.gridLevels.map((lvl, idx) => (
              <g key={idx}>
                <line
                  x1={geometry.padLeft}
                  x2={geometry.width - geometry.padRight}
                  y1={lvl.y}
                  y2={lvl.y}
                  stroke="var(--border-subtle)"
                  strokeDasharray="3 3"
                  strokeWidth={1}
                />
                <text
                  x={geometry.padLeft - 6}
                  y={lvl.y + 3}
                  textAnchor="end"
                  fill="var(--text-muted)"
                  fontSize="9"
                >
                  {lvl.label}
                </text>
              </g>
            ))}

            {/* Remplissage dégradé */}
            <path
              d={geometry.areaD}
              fill={`url(#${gradientId})`}
              className="repzy-area-fade"
            />

            {/* Courbe fluide animée */}
            <path
              d={geometry.lineD}
              fill="none"
              stroke={strokeColor}
              strokeWidth={2.5}
              strokeLinecap="round"
              strokeLinejoin="round"
              pathLength={1}
              className="repzy-svg-draw"
            />

            {/* Points cliquables */}
            {geometry.coords.map((pt, i) => {
              const isSelected =
                selectedIdx === i ||
                (selectedIdx === null && i === geometry.coords.length - 1);
              return (
                <g
                  key={`${pt.dateISO}-${i}`}
                  onClick={() => setSelectedIdx(i)}
                  className="cursor-pointer"
                >
                  <circle cx={pt.x} cy={pt.y} r={11} fill="transparent" />
                  <circle
                    cx={pt.x}
                    cy={pt.y}
                    r={isSelected ? 4.5 : 3}
                    fill={isSelected ? strokeColor : 'var(--bg-elevated)'}
                    stroke={strokeColor}
                    strokeWidth={2}
                  />
                  {(i === 0 ||
                    i === geometry.coords.length - 1 ||
                    isSelected) && (
                    <text
                      x={pt.x}
                      y={geometry.height - 6}
                      textAnchor="middle"
                      fill={
                        isSelected
                          ? 'var(--text-primary)'
                          : 'var(--text-muted)'
                      }
                      fontSize="8.5"
                      fontWeight={isSelected ? '700' : '500'}
                    >
                      {pt.label}
                    </text>
                  )}
                </g>
              );
            })}
          </svg>
        </div>
      )}
    </section>
  );
};

