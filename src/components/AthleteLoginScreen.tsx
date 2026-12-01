import React, { useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  KeyRound,
  ShieldCheck,
  Upload,
} from 'lucide-react';
import { isValidPin4 } from '../lib/athleteAuth';
import { BrandLogo } from './RepzyLogo';

interface AthleteLoginScreenProps {
  existingFirstName?: string | null;
  existingLastName?: string | null;
  hasProtectedProfile?: boolean;
  onLogin: (
    firstName: string,
    lastName: string,
    pin: string
  ) => Promise<string | null>;
  onImportBackup: (file: File) => Promise<string | null>;
}

export const AthleteLoginScreen: React.FC<AthleteLoginScreenProps> = ({
  hasProtectedProfile = false,
  onLogin,
  onImportBackup,
}) => {
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [pinDigits, setPinDigits] = useState<[string, string, string, string]>([
    '',
    '',
    '',
    '',
  ]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [importing, setImporting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const pinInputRefs = useRef<Array<HTMLInputElement | null>>([
    null,
    null,
    null,
    null,
  ]);

  const pin = pinDigits.join('');

  const canSubmit =
    firstName.trim().length >= 2 &&
    lastName.trim().length >= 1 &&
    isValidPin4(pin);

  const handlePinDigitChange = (idx: number, rawValue: string) => {
    const digits = rawValue.replace(/\D/g, '');
    if (errorMsg) setErrorMsg(null);

    if (!digits) {
      setPinDigits((prev) => {
        const next = [...prev] as [string, string, string, string];
        next[idx] = '';
        return next;
      });
      return;
    }

    // Supporte la saisie 1 chiffre ou le remplissage automatique multi-chiffres
    const chars = digits.slice(0, 4 - idx).split('');
    setPinDigits((prev) => {
      const next = [...prev] as [string, string, string, string];
      chars.forEach((ch, offset) => {
        if (idx + offset < 4) {
          next[idx + offset] = ch;
        }
      });
      return next;
    });

    const nextFocusIndex = Math.min(3, idx + chars.length);
    if (idx + chars.length <= 3) {
      pinInputRefs.current[nextFocusIndex]?.focus();
    } else {
      pinInputRefs.current[3]?.focus();
    }
  };

  const handlePinKeyDown = (
    idx: number,
    e: React.KeyboardEvent<HTMLInputElement>
  ) => {
    if (e.key === 'Backspace') {
      if (pinDigits[idx]) {
        e.preventDefault();
        setPinDigits((prev) => {
          const next = [...prev] as [string, string, string, string];
          next[idx] = '';
          return next;
        });
      } else if (idx > 0) {
        e.preventDefault();
        setPinDigits((prev) => {
          const next = [...prev] as [string, string, string, string];
          next[idx - 1] = '';
          return next;
        });
        pinInputRefs.current[idx - 1]?.focus();
      }
      if (errorMsg) setErrorMsg(null);
      return;
    }

    if (e.key === 'ArrowLeft' && idx > 0) {
      e.preventDefault();
      pinInputRefs.current[idx - 1]?.focus();
    } else if (e.key === 'ArrowRight' && idx < 3) {
      e.preventDefault();
      pinInputRefs.current[idx + 1]?.focus();
    }
  };

  const handlePinPaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    e.preventDefault();
    const pasted = e.clipboardData
      .getData('text')
      .replace(/\D/g, '')
      .slice(0, 4);
    if (!pasted) return;
    if (errorMsg) setErrorMsg(null);

    const next: [string, string, string, string] = [
      pasted[0] ?? '',
      pasted[1] ?? '',
      pasted[2] ?? '',
      pasted[3] ?? '',
    ];
    setPinDigits(next);
    const focusIdx = Math.min(3, pasted.length);
    pinInputRefs.current[focusIdx]?.focus();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!canSubmit || submitting) return;
    setSubmitting(true);
    try {
      const err = await onLogin(firstName.trim(), lastName.trim(), pin);
      if (err) {
        setErrorMsg(err);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleImportFileChange = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg(null);
    setImporting(true);
    try {
      const err = await onImportBackup(file);
      if (err) {
        setErrorMsg(err);
      }
    } finally {
      setImporting(false);
      e.target.value = '';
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

          {/* Carte de connexion simple (Prénom, Nom & Code PIN à 4 chiffres) */}
          <div className="repzy-card p-5 sm:p-6 space-y-5">
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <h1 className="text-xl font-extrabold tracking-tight">
                  {hasProtectedProfile
                    ? 'Déverrouiller mon espace'
                    : 'Espace Athlète'}
                </h1>
                <p className="text-xs text-[var(--text-secondary)] mt-0.5 leading-relaxed">
                  {hasProtectedProfile
                    ? 'Entre ton prénom, ton nom et ton code PIN à 4 chiffres pour retrouver tes données.'
                    : 'Choisis ton prénom, ton nom et un code PIN à 4 chiffres. Tes données restent 100 % sur cet appareil.'}
                </p>
              </div>

              {errorMsg && (
                <div
                  role="alert"
                  className="p-3 rounded-xl bg-[var(--danger)]/10 border border-[var(--danger)]/40 text-xs font-semibold text-[var(--danger)] flex items-start gap-2"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{errorMsg}</span>
                </div>
              )}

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
                    autoComplete="off"
                    placeholder="Prénom"
                    value={firstName}
                    onChange={(e) => {
                      setFirstName(e.target.value);
                      if (errorMsg) setErrorMsg(null);
                    }}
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
                    autoComplete="off"
                    placeholder="Nom"
                    value={lastName}
                    onChange={(e) => {
                      setLastName(e.target.value);
                      if (errorMsg) setErrorMsg(null);
                    }}
                    className="repzy-input text-base"
                  />
                </div>

                <div>
                  <label
                    htmlFor="repzy-login-pin-0"
                    className="block text-xs font-semibold text-[var(--text-secondary)] mb-2 flex items-center gap-1.5"
                  >
                    <KeyRound className="w-3.5 h-3.5 text-[var(--accent)]" />
                    Code PIN à 4 chiffres
                  </label>

                  {/* 4 cases individuelles OTP centrées (noir OLED + bordure vert menthe au focus) */}
                  <div className="flex items-center justify-center gap-3 tabular-nums">
                    {[0, 1, 2, 3].map((idx) => {
                      const digit = pinDigits[idx];
                      const filled = digit.length === 1;
                      return (
                        <input
                          key={idx}
                          ref={(el) => {
                            pinInputRefs.current[idx] = el;
                          }}
                          id={`repzy-login-pin-${idx}`}
                          type="text"
                          inputMode="numeric"
                          pattern="[0-9]*"
                          maxLength={1}
                          required
                          autoComplete={idx === 0 ? 'one-time-code' : 'off'}
                          aria-label={`Chiffre ${idx + 1} du code PIN`}
                          value={digit}
                          onChange={(e) =>
                            handlePinDigitChange(idx, e.target.value)
                          }
                          onKeyDown={(e) => handlePinKeyDown(idx, e)}
                          onPaste={handlePinPaste}
                          onFocus={(e) => e.currentTarget.select()}
                          className={`w-14 h-14 rounded-2xl bg-[#000000] text-center text-xl font-black text-white transition-all outline-none border-2 focus:border-[#4EE388] focus:ring-2 focus:ring-[#4EE388]/30 ${
                            filled
                              ? 'border-[#4EE388]/80 text-[#4EE388]'
                              : 'border-[var(--border-subtle)]'
                          }`}
                        />
                      );
                    })}
                  </div>
                </div>
              </div>

              <button
                type="submit"
                disabled={!canSubmit || submitting}
                className="repzy-btn-primary w-full min-h-12 text-sm flex items-center justify-center gap-2 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
              >
                {submitting ? 'Vérification…' : 'Accéder à mon espace'}
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>

            {/* Restauration hors-ligne lors d'un changement de téléphone */}
            <div className="pt-3 border-t border-[var(--border-subtle)] text-center space-y-2.5">
              <button
                type="button"
                disabled={importing}
                onClick={() => fileInputRef.current?.click()}
                className="text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--accent)] inline-flex items-center justify-center gap-1.5 transition cursor-pointer disabled:opacity-50"
              >
                <Upload className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
                {importing
                  ? 'Restauration de la sauvegarde…'
                  : 'Nouveau téléphone ? Importer ma sauvegarde'}
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="application/json,.json"
                onChange={handleImportFileChange}
                className="hidden"
              />

              <div className="flex items-center justify-center gap-1.5 text-[11px] text-[var(--text-muted)]">
                <ShieldCheck className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
                <span>Mémoire privée sur ton appareil • 100 % hors-ligne</span>
              </div>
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
