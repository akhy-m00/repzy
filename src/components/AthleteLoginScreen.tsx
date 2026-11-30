import React, { useState } from 'react';
import { ArrowRight, ShieldCheck, UserCheck } from 'lucide-react';
import { BrandLogo } from './RepzyLogo';

interface AthleteLoginScreenProps {
  existingFirstName?: string | null;
  existingLastName?: string | null;
  onLogin: (firstName: string, lastName: string) => Promise<void>;
  onContinueExisting?: () => void;
}

export const AthleteLoginScreen: React.FC<AthleteLoginScreenProps> = ({
  existingFirstName,
  existingLastName,
  onLogin,
  onContinueExisting,
}) => {
  const [firstName, setFirstName] = useState(existingFirstName ?? '');
  const [lastName, setLastName] = useState(existingLastName ?? '');
  const [submitting, setSubmitting] = useState(false);

  const hasExisting = Boolean(
    existingFirstName && existingFirstName.trim().length >= 2
  );
  const canSubmit = firstName.trim().length >= 2 && lastName.trim().length >= 1;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit || submitting) return;
    setSubmitting(true);
    try {
      await onLogin(firstName.trim(), lastName.trim());
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-dvh overflow-y-auto overflow-x-hidden flex flex-col justify-between bg-[var(--bg-main)] text-[var(--text-primary)] repzy-arch-grid px-4 py-8 pt-[max(2rem,env(safe-area-inset-top))] pb-[max(2rem,env(safe-area-inset-bottom))]">
      <div className="flex-1 flex items-center justify-center">
        <div className="w-full max-w-md space-y-6">
          {/* Logo fusionné [R]EPZY + Halo discret */}
          <div className="text-center space-y-3">
            <div className="relative inline-flex items-center justify-center">
              <span
                aria-hidden="true"
                className="repzy-hero-halo pointer-events-none absolute -inset-x-10 -inset-y-6 rounded-full"
              />
              <BrandLogo size="lg" className="relative z-10" />
            </div>

            <p className="text-sm text-[var(--text-secondary)] max-w-xs mx-auto leading-relaxed">
              Suis tes séances, tes kilomètres et ta marge de progression —{' '}
              <strong className="text-[var(--text-primary)]">
                100 % hors-ligne
              </strong>
              .
            </p>
          </div>

          {/* Carte de connexion sans friction (Prénom & Nom uniquement) */}
          <div className="repzy-card p-5 sm:p-6 space-y-5">
            {hasExisting && onContinueExisting && (
              <div className="space-y-2.5 pb-4 border-b border-[var(--border-subtle)]">
                <p className="text-[11px] uppercase tracking-wider font-bold text-[var(--accent)] flex items-center gap-1.5">
                  <UserCheck className="w-3.5 h-3.5" />
                  Profil détecté sur cet appareil
                </p>
                <button
                  type="button"
                  onClick={onContinueExisting}
                  style={{ backgroundColor: '#4EE388', color: '#000000' }}
                  className="w-full min-h-12 px-4 rounded-xl font-extrabold text-sm flex items-center justify-center gap-2 transition active:scale-[0.98] cursor-pointer"
                >
                  Continuer en tant que {existingFirstName}
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <h1 className="text-2xl font-black uppercase tracking-wide">
                  {hasExisting ? 'Modifier mon identité' : 'Espace Athlète'}
                </h1>
                <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                  Aucun mot de passe ni e-mail requis. Tes données restent sur
                  ton téléphone.
                </p>
              </div>

              <div className="space-y-3">
                <div>
                  <label
                    htmlFor="repzy-login-firstname"
                    className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5"
                  >
                    Prénom
                  </label>
                  <input
                    id="repzy-login-firstname"
                    type="text"
                    required
                    minLength={2}
                    autoComplete="given-name"
                    placeholder="ex. El Hadji Mor"
                    value={firstName}
                    onChange={(e) => setFirstName(e.target.value)}
                    className="repzy-input text-base"
                  />
                </div>

                <div>
                  <label
                    htmlFor="repzy-login-lastname"
                    className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5"
                  >
                    Nom
                  </label>
                  <input
                    id="repzy-login-lastname"
                    type="text"
                    required
                    minLength={1}
                    autoComplete="family-name"
                    placeholder="ex. Ndiaye"
                    value={lastName}
                    onChange={(e) => setLastName(e.target.value)}
                    className="repzy-input text-base"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={!canSubmit || submitting}
                className="repzy-btn-primary w-full min-h-12 text-sm flex items-center justify-center gap-2 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
              >
                {submitting ? 'Ouverture…' : 'Accéder à mon espace'}
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>

            <div className="flex items-center justify-center gap-1.5 text-[11px] text-[var(--text-secondary)] pt-1">
              <ShieldCheck className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
              <span>Stockage local IndexedDB • Zéro compte cloud obligatoire</span>
            </div>
          </div>
        </div>
      </div>

      <footer className="mt-8 pt-4 text-center space-y-1 text-xs text-[var(--text-secondary)]">
        <p className="font-light">
          Développé et conçu par{' '}
          <span className="font-semibold text-[var(--text-primary)] inline-flex items-center gap-1">
            El Hadji Mor Ndiaye
            <span
              aria-hidden="true"
              className="inline-block w-1.5 h-1.5 rounded-full bg-[#4EE388]"
            />
          </span>
        </p>
        <p className="text-[11px] opacity-75">REPZY • Projet Open-Source</p>
      </footer>
    </div>
  );
};

