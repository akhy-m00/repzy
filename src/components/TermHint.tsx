import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { HelpCircle, Lightbulb, X } from 'lucide-react';
import { findTermGlossary } from '../data/fitnessGlossary';

interface TermHintProps {
  /** Clé ou nom du terme (ex. "BMR", "TDEE", "1RM", "Surcharge progressive", "Ectomorphe") */
  term: string;
  /** Texte affiché personnalisé si différent du titre du glossaire */
  label?: string;
  /** Affiche la courte explication entre parenthèses à côté du terme (par défaut : true) */
  showParenthesis?: boolean;
  className?: string;
}

export const TermHint: React.FC<TermHintProps> = ({
  term,
  label,
  showParenthesis = true,
  className = '',
}) => {
  const [open, setOpen] = useState(false);
  const entry = findTermGlossary(term);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open]);

  const displayLabel = label ?? entry?.term ?? term;

  const modalContent =
    open && entry && typeof document !== 'undefined'
      ? createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="term-glossary-title"
            onClick={() => setOpen(false)}
            className="fixed inset-0 z-[70] bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full sm:max-w-md max-h-[85dvh] overflow-y-auto rounded-t-2xl sm:rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] text-[var(--text-primary)] p-5 pb-[max(1rem,env(safe-area-inset-bottom))] space-y-4 repzy-tab-enter"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-[var(--accent)]">
                    <HelpCircle className="w-3.5 h-3.5" />
                    Comprendre le terme
                  </span>
                  <h3
                    id="term-glossary-title"
                    className="text-lg font-black mt-0.5"
                  >
                    {entry.term}
                  </h3>
                  <p className="text-xs text-[var(--text-secondary)]">
                    ({entry.shortHint})
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label="Fermer l’explication"
                  className="w-11 h-11 rounded-xl bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] flex items-center justify-center shrink-0 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="p-3.5 rounded-xl bg-[var(--bg-main)] border border-[var(--border-subtle)] text-sm leading-relaxed">
                {entry.simpleExplanation}
              </div>

              <div className="p-3.5 rounded-xl bg-[var(--accent-soft)] border border-[var(--accent)]/40 space-y-1">
                <p className="text-xs font-extrabold text-[var(--accent)] flex items-center gap-1.5">
                  <Lightbulb className="w-4 h-4 shrink-0" />
                  Exemple concret
                </p>
                <p className="text-xs sm:text-sm leading-relaxed">
                  {entry.concreteExample}
                </p>
              </div>

              <button
                type="button"
                onClick={() => setOpen(false)}
                className="repzy-btn-primary w-full py-3 text-sm cursor-pointer"
              >
                Compris
              </button>
            </div>
          </div>,
          document.body
        )
      : null;

  if (!entry) {
    return <span className={className}>{displayLabel}</span>;
  }

  return (
    <>
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setOpen(true);
        }}
        className={`inline-flex flex-wrap items-baseline gap-x-1 text-left underline decoration-dotted decoration-[var(--accent)]/60 underline-offset-2 hover:text-[var(--accent)] transition cursor-pointer ${className}`}
      >
        <span className="font-semibold">{displayLabel}</span>
        {showParenthesis && (
          <span className="text-xs opacity-75 font-normal no-underline">
            ({entry.shortHint})
          </span>
        )}
        <HelpCircle className="w-3 h-3 text-[var(--accent)] inline shrink-0 self-center" />
      </button>
      {modalContent}
    </>
  );
};

