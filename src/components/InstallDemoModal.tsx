import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { CheckCircle2, Download, Smartphone, X } from 'lucide-react';
import { RepzyLogo } from './RepzyLogo';

export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

interface InstallDemoModalProps {
  open: boolean;
  onClose: () => void;
  deferredPrompt: BeforeInstallPromptEvent | null;
  onTriggerDirectInstall: () => Promise<void>;
  isStandalone: boolean;
}

type PlatformTab = 'ios' | 'android';

function detectDefaultPlatform(): PlatformTab {
  if (typeof navigator === 'undefined') return 'ios';
  const ua = navigator.userAgent.toLowerCase();
  if (/iphone|ipad|ipod|macintosh/.test(ua)) return 'ios';
  return 'android';
}

export const InstallDemoModal: React.FC<InstallDemoModalProps> = ({
  open,
  onClose,
  deferredPrompt,
  onTriggerDirectInstall,
  isStandalone,
}) => {
  const [platform, setPlatform] = useState<PlatformTab>(detectDefaultPlatform);
  const [installing, setInstalling] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open || typeof document === 'undefined') return null;

  const handleDirectInstall = async () => {
    setInstalling(true);
    try {
      await onTriggerDirectInstall();
    } finally {
      setInstalling(false);
    }
  };

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="install-pwa-title"
      onClick={onClose}
      className="fixed inset-0 z-[80] bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-lg max-h-[85dvh] overflow-y-auto rounded-t-2xl sm:rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] text-[var(--text-primary)] p-5 pb-[max(1rem,env(safe-area-inset-bottom))] space-y-4 repzy-tab-enter"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-[var(--accent)]">
              <Smartphone className="w-3.5 h-3.5" />
              Installation PWA • 100 % Hors-Ligne
            </span>
            <h2 id="install-pwa-title" className="text-lg font-black">
              Installer REPZY sur ton téléphone
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer la fenêtre d'installation"
            className="w-11 h-11 rounded-xl bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] flex items-center justify-center shrink-0 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Statut déjà installée */}
        {isStandalone && (
          <div className="p-3.5 rounded-xl bg-[var(--accent-soft)] border border-[var(--accent)]/40 flex items-center gap-2.5 text-xs font-bold text-[var(--accent)]">
            <CheckCircle2 className="w-5 h-5 shrink-0" />
            <span>Application déjà installée sur cet appareil</span>
          </div>
        )}

        {/* Bouton d'installation directe Android / Chrome / Edge */}
        {!isStandalone && deferredPrompt && (
          <button
            type="button"
            onClick={handleDirectInstall}
            disabled={installing}
            style={{ backgroundColor: '#4EE388', color: '#000000' }}
            className="w-full min-h-12 rounded-xl font-extrabold text-sm flex items-center justify-center gap-2 cursor-pointer transition active:scale-98 disabled:opacity-50"
          >
            <Download className="w-4 h-4" />
            {installing
              ? 'Installation en cours…'
              : 'Installer REPZY maintenant'}
          </button>
        )}

        {/* Sélecteur d'onglets iPhone (Safari) / Android (Chrome) */}
        <div
          role="tablist"
          aria-label="Choisir votre téléphone"
          className="grid grid-cols-2 gap-2"
        >
          <button
            type="button"
            role="tab"
            aria-selected={platform === 'ios'}
            onClick={() => setPlatform('ios')}
            className={`min-h-11 rounded-xl text-xs font-extrabold border transition cursor-pointer ${
              platform === 'ios'
                ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                : 'border-[var(--border-subtle)] bg-[var(--bg-main)] text-[var(--text-secondary)]'
            }`}
          >
            iPhone (Safari)
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={platform === 'android'}
            onClick={() => setPlatform('android')}
            className={`min-h-11 rounded-xl text-xs font-extrabold border transition cursor-pointer ${
              platform === 'android'
                ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                : 'border-[var(--border-subtle)] bg-[var(--bg-main)] text-[var(--text-secondary)]'
            }`}
          >
            Android (Chrome)
          </button>
        </div>

        {/* Démonstration visuelle pas à pas */}
        {platform === 'ios' ? (
          <div className="space-y-3 repzy-tab-panel">
            {/* Étape 1 iOS */}
            <div className="p-3.5 rounded-xl bg-[var(--bg-main)] border border-[var(--border-subtle)] flex items-center gap-3.5">
              <svg
                viewBox="0 0 84 64"
                className="w-20 h-16 shrink-0 rounded-lg bg-[#000000] border border-[#1C1C1C]"
                aria-hidden="true"
              >
                <rect x="6" y="44" width="72" height="14" rx="4" fill="#121212" />
                {/* Icône Partager (carré + flèche vers le haut) */}
                <circle
                  cx="42"
                  cy="51"
                  r="10"
                  fill="#4EE388"
                  opacity="0.22"
                  className="animate-pulse"
                />
                <rect
                  x="37"
                  y="48"
                  width="10"
                  height="8"
                  rx="1.5"
                  fill="none"
                  stroke="#4EE388"
                  strokeWidth="1.6"
                />
                <path
                  d="M42 52 V42 M38.5 45.5 L42 42 L45.5 45.5"
                  fill="none"
                  stroke="#4EE388"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <rect x="16" y="14" width="52" height="6" rx="3" fill="#1C1C1C" />
                <rect x="16" y="25" width="36" height="5" rx="2.5" fill="#1C1C1C" />
              </svg>
              <div className="text-xs space-y-1">
                <span className="font-black text-[var(--accent)]">Étape 1</span>
                <p className="leading-relaxed">
                  Appuie sur l’icône <strong>Partager</strong> (carré avec
                  flèche vers le haut) tout en bas de Safari.
                </p>
              </div>
            </div>

            {/* Étape 2 iOS */}
            <div className="p-3.5 rounded-xl bg-[var(--bg-main)] border border-[var(--border-subtle)] flex items-center gap-3.5">
              <svg
                viewBox="0 0 84 64"
                className="w-20 h-16 shrink-0 rounded-lg bg-[#000000] border border-[#1C1C1C]"
                aria-hidden="true"
              >
                <rect x="8" y="10" width="68" height="12" rx="3" fill="#121212" />
                <rect
                  x="8"
                  y="26"
                  width="68"
                  height="16"
                  rx="4"
                  fill="#4EE388"
                  fillOpacity="0.18"
                  stroke="#4EE388"
                  strokeWidth="1.2"
                />
                <rect
                  x="13"
                  y="30"
                  width="8"
                  height="8"
                  rx="2"
                  fill="none"
                  stroke="#4EE388"
                  strokeWidth="1.4"
                />
                <path
                  d="M17 32 V36 M15 34 H19"
                  stroke="#4EE388"
                  strokeWidth="1.4"
                  strokeLinecap="round"
                />
                <rect x="26" y="32" width="42" height="4" rx="2" fill="#FFFFFF" />
                <rect x="8" y="46" width="68" height="10" rx="3" fill="#121212" />
              </svg>
              <div className="text-xs space-y-1">
                <span className="font-black text-[var(--accent)]">Étape 2</span>
                <p className="leading-relaxed">
                  Fais défiler le menu vers le bas et appuie sur{' '}
                  <strong>« Sur l’écran d’accueil »</strong>.
                </p>
              </div>
            </div>

            {/* Étape 3 iOS */}
            <div className="p-3.5 rounded-xl bg-[var(--bg-main)] border border-[var(--border-subtle)] flex items-center gap-3.5">
              <svg
                viewBox="0 0 84 64"
                className="w-20 h-16 shrink-0 rounded-lg bg-[#000000] border border-[#1C1C1C]"
                aria-hidden="true"
              >
                {/* Bouton Ajouter en haut à droite */}
                <rect
                  x="50"
                  y="7"
                  width="26"
                  height="11"
                  rx="4"
                  fill="#4EE388"
                  className="animate-pulse"
                />
                <text
                  x="63"
                  y="15"
                  textAnchor="middle"
                  fill="#000000"
                  fontSize="6.5"
                  fontWeight="900"
                  fontFamily="sans-serif"
                >
                  Ajouter
                </text>
                {/* Icône REPZY */}
                <rect
                  x="14"
                  y="28"
                  width="22"
                  height="22"
                  rx="6"
                  fill="#080808"
                  stroke="#4EE388"
                  strokeWidth="1.4"
                />
                <path
                  d="M21 44 L26 39 L30 44 M20 34 H28 C30 34 31 36 30 38"
                  fill="none"
                  stroke="#4EE388"
                  strokeWidth="2"
                  strokeLinecap="round"
                />
                <rect x="42" y="34" width="28" height="4.5" rx="2" fill="#FFFFFF" />
                <rect x="42" y="42" width="20" height="3.5" rx="1.75" fill="#52525B" />
              </svg>
              <div className="text-xs space-y-1">
                <span className="font-black text-[var(--accent)]">Étape 3</span>
                <p className="leading-relaxed">
                  Appuie sur <strong>« Ajouter »</strong> en haut à droite —
                  l’icône verte REPZY apparaît sur ton écran d’accueil !
                </p>
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-3 repzy-tab-panel">
            {/* Étape 1 Android */}
            <div className="p-3.5 rounded-xl bg-[var(--bg-main)] border border-[var(--border-subtle)] flex items-center gap-3.5">
              <svg
                viewBox="0 0 84 64"
                className="w-20 h-16 shrink-0 rounded-lg bg-[#000000] border border-[#1C1C1C]"
                aria-hidden="true"
              >
                <rect x="6" y="6" width="72" height="14" rx="4" fill="#121212" />
                <circle
                  cx="69"
                  cy="13"
                  r="8"
                  fill="#4EE388"
                  opacity="0.22"
                  className="animate-pulse"
                />
                <circle cx="69" cy="9.5" r="1.4" fill="#4EE388" />
                <circle cx="69" cy="13" r="1.4" fill="#4EE388" />
                <circle cx="69" cy="16.5" r="1.4" fill="#4EE388" />
                <rect x="14" y="11" width="42" height="4" rx="2" fill="#27272A" />
                <rect x="14" y="30" width="56" height="6" rx="3" fill="#1C1C1C" />
                <rect x="14" y="41" width="38" height="5" rx="2.5" fill="#1C1C1C" />
              </svg>
              <div className="text-xs space-y-1">
                <span className="font-black text-[var(--accent)]">Étape 1</span>
                <p className="leading-relaxed">
                  Appuie sur le menu <strong>⋮</strong> (trois points) tout en
                  haut à droite de Chrome.
                </p>
              </div>
            </div>

            {/* Étape 2 Android */}
            <div className="p-3.5 rounded-xl bg-[var(--bg-main)] border border-[var(--border-subtle)] flex items-center gap-3.5">
              <svg
                viewBox="0 0 84 64"
                className="w-20 h-16 shrink-0 rounded-lg bg-[#000000] border border-[#1C1C1C]"
                aria-hidden="true"
              >
                <rect x="14" y="10" width="58" height="10" rx="3" fill="#121212" />
                <rect
                  x="14"
                  y="24"
                  width="58"
                  height="16"
                  rx="4"
                  fill="#4EE388"
                  fillOpacity="0.18"
                  stroke="#4EE388"
                  strokeWidth="1.2"
                />
                <path
                  d="M22 29 V35 M19.5 32.5 L22 35 L24.5 32.5"
                  fill="none"
                  stroke="#4EE388"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <rect x="30" y="30" width="36" height="4" rx="2" fill="#FFFFFF" />
                <rect x="14" y="44" width="58" height="10" rx="3" fill="#121212" />
              </svg>
              <div className="text-xs space-y-1">
                <span className="font-black text-[var(--accent)]">Étape 2</span>
                <p className="leading-relaxed">
                  Sélectionne <strong>« Installer l’application »</strong> (ou{' '}
                  <em>Ajouter à l’écran d’accueil</em>).
                </p>
              </div>
            </div>

            {/* Étape 3 Android */}
            <div className="p-3.5 rounded-xl bg-[var(--bg-main)] border border-[var(--border-subtle)] flex items-center gap-3.5">
              <svg
                viewBox="0 0 84 64"
                className="w-20 h-16 shrink-0 rounded-lg bg-[#000000] border border-[#1C1C1C]"
                aria-hidden="true"
              >
                <rect
                  x="10"
                  y="14"
                  width="64"
                  height="38"
                  rx="6"
                  fill="#0D0D0D"
                  stroke="#1C1C1C"
                />
                <rect x="18" y="22" width="36" height="4.5" rx="2" fill="#FFFFFF" />
                <rect x="18" y="30" width="24" height="3.5" rx="1.75" fill="#52525B" />
                <rect
                  x="40"
                  y="37"
                  width="28"
                  height="11"
                  rx="4"
                  fill="#4EE388"
                  className="animate-pulse"
                />
                <text
                  x="54"
                  y="44.5"
                  textAnchor="middle"
                  fill="#000000"
                  fontSize="6"
                  fontWeight="900"
                  fontFamily="sans-serif"
                >
                  Installer
                </text>
              </svg>
              <div className="text-xs space-y-1">
                <span className="font-black text-[var(--accent)]">Étape 3</span>
                <p className="leading-relaxed">
                  Confirme sur <strong>« Installer »</strong> : REPZY s’ajoute à
                  tes applis et fonctionne 100 % en mode avion.
                </p>
              </div>
            </div>
          </div>
        )}

        <div className="pt-2 border-t border-[var(--border-subtle)] flex items-center justify-between">
          <RepzyLogo size="sm" />
          <button
            type="button"
            onClick={onClose}
            className="repzy-btn-secondary px-4 text-xs cursor-pointer"
          >
            Fermer
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};

