import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  Dumbbell,
  Lightbulb,
  X,
} from 'lucide-react';
import { findExerciseGuide } from '../data/fitnessGlossary';
import { ExerciseAnimation } from './ExerciseAnimation';

interface ExerciseLabelProps {
  name: string;
  /** Suffixe optionnel affiché dans le pill (ex: "(4×8)") */
  metaSuffix?: string;
  /** Style visuel : heading (carte séance), pill (liste programme), inline */
  variant?: 'heading' | 'pill' | 'inline';
  /** Affiche aussi un bouton dédié "Voir comment faire" */
  showHowToButton?: boolean;
  className?: string;
}

export const ExerciseLabel: React.FC<ExerciseLabelProps> = ({
  name,
  metaSuffix,
  variant = 'inline',
  showHowToButton = false,
  className = '',
}) => {
  const [open, setOpen] = useState(false);
  const guide = findExerciseGuide(name);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open]);

  const modalContent =
    open && typeof document !== 'undefined'
      ? createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="exercise-guide-title"
            onClick={() => setOpen(false)}
            className="fixed inset-0 z-[70] bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full sm:max-w-lg max-h-[85dvh] overflow-y-auto rounded-t-2xl sm:rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] text-[var(--text-primary)] p-5 pb-[max(1rem,env(safe-area-inset-bottom))] space-y-4 repzy-tab-enter"
            >
              {/* En-tête fiche pratique */}
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-[var(--accent)]">
                    <BookOpen className="w-3.5 h-3.5" />
                    Fiche Pratique d’Exécution
                  </span>
                  <h3
                    id="exercise-guide-title"
                    className="text-lg font-black mt-0.5 leading-snug"
                  >
                    {name}
                  </h3>
                  {guide && (
                    <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                      ({guide.shortHint})
                    </p>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label="Fermer la fiche pratique"
                  className="w-11 h-11 rounded-xl bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] flex items-center justify-center shrink-0 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {guide ? (
                <div className="space-y-4">
                  {/* Schéma animé d'exécution avec contrôles Animation / Étape 1 / Étape 2 */}
                  <ExerciseAnimation exerciseName={name} />

                  {/* C'est quoi ? */}
                  <div className="p-3.5 rounded-xl bg-[var(--bg-main)] border border-[var(--border-subtle)] space-y-1">
                    <p className="text-xs font-extrabold uppercase tracking-wider text-[var(--text-secondary)]">
                      C’est quoi ?
                    </p>
                    <p className="text-sm leading-relaxed">
                      {guide.simpleExplanation}
                    </p>
                  </div>

                  {/* Muscles ciblés */}
                  <div className="flex items-center gap-2 text-xs px-3 py-2 rounded-xl bg-[var(--bg-main)] border border-[var(--border-subtle)]">
                    <Dumbbell className="w-4 h-4 text-[var(--accent)] shrink-0" />
                    <span>
                      <strong className="text-[var(--text-secondary)]">
                        Muscles ciblés :
                      </strong>{' '}
                      {guide.targetMuscles}
                    </span>
                  </div>

                  {/* Comment le faire étape par étape (1, 2, 3) */}
                  <div className="space-y-2">
                    <p className="text-xs font-extrabold uppercase tracking-wider text-[var(--text-secondary)]">
                      Comment le faire étape par étape
                    </p>
                    <ol className="space-y-2">
                      {guide.steps.map((step, idx) => (
                        <li
                          key={idx}
                          className="flex items-start gap-2.5 p-2.5 rounded-xl bg-[var(--bg-main)] border border-[var(--border-subtle)] text-xs sm:text-sm leading-relaxed"
                        >
                          <span className="w-6 h-6 rounded-lg bg-[var(--accent-soft)] text-[var(--accent)] font-black text-xs flex items-center justify-center shrink-0 mt-0.5 tabular-nums">
                            {idx + 1}
                          </span>
                          <span>{step}</span>
                        </li>
                      ))}
                    </ol>
                  </div>

                  {/* Exemple concret (encadré vert menthe) */}
                  <div className="p-3.5 rounded-xl bg-[var(--accent-soft)] border border-[var(--accent)]/40 space-y-1">
                    <p className="text-xs font-extrabold text-[var(--accent)] flex items-center gap-1.5">
                      <Lightbulb className="w-4 h-4 shrink-0" />
                      Exemple concret pour débuter
                    </p>
                    <p className="text-xs sm:text-sm leading-relaxed">
                      {guide.concreteExample}
                    </p>
                  </div>

                  {/* Erreur à éviter */}
                  <div className="p-3.5 rounded-xl bg-[var(--warning)]/10 border border-[var(--warning)]/35 space-y-1">
                    <p className="text-xs font-extrabold text-[var(--warning)] flex items-center gap-1.5">
                      <AlertTriangle className="w-4 h-4 shrink-0" />
                      Erreur à éviter (sécurité)
                    </p>
                    <p className="text-xs sm:text-sm leading-relaxed">
                      {guide.mistakeToAvoid}
                    </p>
                  </div>
                </div>
              ) : (
                <div className="p-4 rounded-xl bg-[var(--bg-main)] border border-[var(--border-subtle)] space-y-2 text-sm">
                  <p className="font-bold flex items-center gap-2 text-[var(--accent)]">
                    <CheckCircle2 className="w-4 h-4" />
                    Exercice personnalisé
                  </p>
                  <p className="text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed">
                    « {name} » ne figure pas encore dans le guide intégré. Pas
                    d’inquiétude : commence avec une charge légère qui te permet
                    de contrôler parfaitement la descente, note tes propres
                    repères et applique la surcharge progressive dès que toutes
                    tes séries passent proprement.
                  </p>
                </div>
              )}

              <button
                type="button"
                onClick={() => setOpen(false)}
                className="repzy-btn-primary w-full py-3 text-sm cursor-pointer"
              >
                Compris, c’est clair
              </button>
            </div>
          </div>,
          document.body
        )
      : null;

  if (variant === 'pill') {
    return (
      <>
        <button
          type="button"
          onClick={() => setOpen(true)}
          className={`inline-flex items-center gap-1.5 text-left text-[11px] px-2.5 py-1.5 rounded-lg bg-[var(--bg-elevated)] hover:border-[var(--accent)] border border-transparent text-[var(--text-primary)] transition cursor-pointer ${className}`}
        >
          <span className="font-semibold">{name}</span>
          {guide && (
            <span className="opacity-70 hidden sm:inline">
              ({guide.shortHint})
            </span>
          )}
          {metaSuffix && (
            <span className="text-[var(--accent)] font-bold tabular-nums">
              {metaSuffix}
            </span>
          )}
          <BookOpen className="w-3 h-3 text-[var(--accent)] shrink-0" />
        </button>
        {modalContent}
      </>
    );
  }

  if (variant === 'heading') {
    return (
      <>
        <div className={`space-y-1 ${className}`}>
          <button
            type="button"
            onClick={() => setOpen(true)}
            className="text-left group inline-flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5 cursor-pointer"
          >
            <span className="text-base font-bold group-hover:text-[var(--accent)] transition">
              {name}
            </span>
            {guide && (
              <span className="text-xs opacity-75 font-normal">
                ({guide.shortHint})
              </span>
            )}
            {!showHowToButton && (
              <BookOpen className="w-3.5 h-3.5 text-[var(--accent)] inline shrink-0 self-center" />
            )}
          </button>

          {showHowToButton && (
            <div>
              <button
                type="button"
                onClick={() => setOpen(true)}
                className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[var(--accent)] hover:underline cursor-pointer py-0.5"
              >
                <BookOpen className="w-3.5 h-3.5" />
                Voir comment faire
              </button>
            </div>
          )}
        </div>
        {modalContent}
      </>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={`inline-flex flex-wrap items-baseline gap-x-1 text-left hover:text-[var(--accent)] transition cursor-pointer ${className}`}
      >
        <span className="font-bold">{name}</span>
        {guide && (
          <span className="text-xs opacity-75 font-normal">
            ({guide.shortHint})
          </span>
        )}
        <BookOpen className="w-3 h-3 text-[var(--accent)] inline shrink-0 self-center" />
      </button>
      {modalContent}
    </>
  );
};

