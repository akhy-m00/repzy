import React, { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, Disc, X } from 'lucide-react';
import {
  calculateBarbellPlates,
  type BarWeightKg,
  type PlateWeightKg,
} from '../lib/plateCalculator';

interface PlateCalculatorProps {
  initialWeightKg: number;
  exerciseName?: string;
  onClose: () => void;
  onApplyWeight?: (weightKg: number) => void;
}

const BAR_OPTIONS: BarWeightKg[] = [20, 15, 10];

const PLATE_VISUAL: Record<
  PlateWeightKg,
  { heightClass: string; colorClass: string; label: string }
> = {
  25: { heightClass: 'h-20 w-5', colorClass: 'bg-red-500 text-white', label: '25' },
  20: { heightClass: 'h-18 w-5', colorClass: 'bg-blue-500 text-white', label: '20' },
  15: { heightClass: 'h-16 w-4.5', colorClass: 'bg-amber-400 text-black', label: '15' },
  10: { heightClass: 'h-14 w-4.5', colorClass: 'bg-[#4EE388] text-[#0A1F12]', label: '10' },
  5: { heightClass: 'h-12 w-4', colorClass: 'bg-zinc-200 text-zinc-900', label: '5' },
  2.5: { heightClass: 'h-10 w-3.5', colorClass: 'bg-zinc-500 text-white', label: '2.5' },
  1.25: { heightClass: 'h-8 w-3.5', colorClass: 'bg-zinc-700 text-zinc-100', label: '1.25' },
};

export const PlateCalculator: React.FC<PlateCalculatorProps> = ({
  initialWeightKg,
  exerciseName,
  onClose,
  onApplyWeight,
}) => {
  const [targetWeight, setTargetWeight] = useState<number>(
    Math.max(0, initialWeightKg)
  );
  const [barWeight, setBarWeight] = useState<BarWeightKg>(20);

  const result = useMemo(
    () => calculateBarbellPlates(targetWeight, barWeight),
    [targetWeight, barWeight]
  );

  if (typeof document === 'undefined') return null;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="plate-calc-title"
      onClick={onClose}
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-md max-h-[85dvh] overflow-y-auto rounded-t-2xl sm:rounded-2xl bg-[#080808] border border-[#1C1C1C] text-white p-5 pb-[max(1rem,env(safe-area-inset-bottom))] space-y-4 repzy-view-enter"
      >
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="text-[11px] uppercase tracking-wider font-bold text-[#4EE388] flex items-center gap-1.5">
              <Disc className="w-3.5 h-3.5" /> Calculateur de Disques
            </p>
            <h3 id="plate-calc-title" className="text-base font-extrabold mt-0.5">
              {exerciseName || 'Chargement de la barre'}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer le calculateur"
            className="p-2 rounded-xl bg-[#262626] text-zinc-400 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Sélecteur poids total & poids de barre */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label
              htmlFor="plate-target-kg"
              className="block text-[11px] font-semibold text-zinc-400 mb-1"
            >
              Charge totale (kg)
            </label>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setTargetWeight((w) => Math.max(0, w - 2.5))}
                className="px-2.5 py-2 rounded-lg bg-[#262626] text-xs font-bold hover:bg-zinc-700 cursor-pointer shrink-0"
              >
                -2.5
              </button>
              <input
                id="plate-target-kg"
                type="number"
                step="1.25"
                min={0}
                value={targetWeight}
                onChange={(e) => setTargetWeight(Math.max(0, Number(e.target.value)))}
                className="w-full min-w-0 bg-[#141414] border border-[#2A2A2A] rounded-lg py-2 text-center font-extrabold text-base tabular-nums text-white focus:outline-none focus:border-[#4EE388]"
              />
              <button
                type="button"
                onClick={() => setTargetWeight((w) => w + 2.5)}
                className="px-2.5 py-2 rounded-lg bg-[#262626] text-xs font-bold hover:bg-zinc-700 cursor-pointer shrink-0"
              >
                +2.5
              </button>
            </div>
          </div>

          <div>
            <span className="block text-[11px] font-semibold text-zinc-400 mb-1">
              Barre à vide
            </span>
            <div className="grid grid-cols-3 gap-1.5">
              {BAR_OPTIONS.map((bw) => (
                <button
                  key={bw}
                  type="button"
                  onClick={() => setBarWeight(bw)}
                  className={`py-2 rounded-lg text-xs font-extrabold tabular-nums border transition cursor-pointer ${
                    barWeight === bw
                      ? 'bg-[#4EE388]/15 border-[#4EE388] text-[#4EE388]'
                      : 'bg-[#141414] border-[#2A2A2A] text-zinc-400'
                  }`}
                >
                  {bw} kg
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Schéma visuel proportionnel de la barre */}
        <div className="p-4 rounded-xl bg-[#000000] border border-[#1C1C1C] space-y-3">
          <div className="flex items-center justify-center min-h-[5.5rem] overflow-x-auto py-1">
            {/* Côté gauche (miroir) */}
            <div className="flex items-center gap-0.5 flex-row-reverse">
              {result.platesPerSide.map((p, i) => {
                const style = PLATE_VISUAL[p];
                return (
                  <div
                    key={`l-${i}`}
                    title={`${p} kg`}
                    className={`${style.heightClass} ${style.colorClass} rounded-sm flex items-center justify-center text-[9px] font-black tabular-nums shadow-sm`}
                  >
                    {style.label}
                  </div>
                );
              })}
            </div>

            {/* Barre centrale */}
            <div className="h-2.5 w-20 sm:w-28 bg-zinc-400 mx-1 rounded-xs flex items-center justify-center shrink-0">
              <span className="text-[8px] font-black text-zinc-900 tabular-nums">
                {barWeight}kg
              </span>
            </div>

            {/* Côté droit */}
            <div className="flex items-center gap-0.5">
              {result.platesPerSide.map((p, i) => {
                const style = PLATE_VISUAL[p];
                return (
                  <div
                    key={`r-${i}`}
                    title={`${p} kg`}
                    className={`${style.heightClass} ${style.colorClass} rounded-sm flex items-center justify-center text-[9px] font-black tabular-nums shadow-sm`}
                  >
                    {style.label}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Résumé clair par côté */}
          <div className="text-center space-y-1">
            <p className="text-xs font-bold text-[#4EE388] tabular-nums">
              Total chargé : {result.achievableWeightKg} kg
            </p>
            <p className="text-[11px] text-zinc-400 tabular-nums">
              {result.message}
            </p>
          </div>
        </div>

        {/* Alerte si poids < barre ou arrondi nécessaire */}
        {(result.isBelowBarWeight || result.wasRounded) && (
          <div className="flex items-start gap-2 p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-300">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{result.message}</span>
          </div>
        )}

        {/* Badges des disques par côté */}
        {result.platesPerSide.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] text-zinc-400 mr-1">Par côté :</span>
            {result.platesPerSide.map((p, i) => (
              <span
                key={i}
                className="px-2 py-0.5 rounded-md bg-[#262626] border border-[#2A2A2A] text-xs font-bold tabular-nums text-white"
              >
                {p} kg
              </span>
            ))}
          </div>
        )}

        <div className="flex gap-2 pt-1">
          {onApplyWeight && !result.isBelowBarWeight && (
            <button
              type="button"
              onClick={() => {
                onApplyWeight(result.achievableWeightKg);
                onClose();
              }}
              className="flex-1 py-2.5 rounded-xl bg-[#4EE388] text-[#0A1F12] font-extrabold text-xs cursor-pointer"
            >
              Appliquer {result.achievableWeightKg} kg
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="flex-1 py-2.5 rounded-xl bg-[#262626] border border-[#2A2A2A] text-white font-bold text-xs cursor-pointer"
          >
            Fermer
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};

