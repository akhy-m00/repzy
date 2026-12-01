import React, { useEffect, useState } from 'react';
import { Sparkles, X } from 'lucide-react';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { BrandLogo } from './RepzyLogo';

export const APP_RELEASE_VERSION = '2.0.0';
export const SEEN_VERSION_KEY = 'repzy_seen_version';
export const OPEN_PARTNERS_PROFILE_FLAG = 'repzy_open_partners_profile';

interface PwaUpdateBannerProps {
  onOpenSocialProfile: () => void;
}

export const PwaUpdateBanner: React.FC<PwaUpdateBannerProps> = ({
  onOpenSocialProfile,
}) => {
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW();

  const [showReleaseCard, setShowReleaseCard] = useState<boolean>(false);
  const [updating, setUpdating] = useState<boolean>(false);

  useEffect(() => {
    try {
      const seen = window.localStorage.getItem(SEEN_VERSION_KEY);
      if (seen !== APP_RELEASE_VERSION) {
        setShowReleaseCard(true);
      }
    } catch {
      // Ignore storage access errors
    }
  }, []);

  const visible = needRefresh || showReleaseCard;
  if (!visible) return null;

  const markVersionSeen = () => {
    try {
      window.localStorage.setItem(SEEN_VERSION_KEY, APP_RELEASE_VERSION);
    } catch {
      // Ignore storage access errors
    }
  };

  const handleDismissLater = () => {
    markVersionSeen();
    setShowReleaseCard(false);
    setNeedRefresh(false);
  };

  const handleUpdateAndOpenProfile = async () => {
    if (updating) return;
    setUpdating(true);
    markVersionSeen();

    if (needRefresh) {
      try {
        window.localStorage.setItem(OPEN_PARTNERS_PROFILE_FLAG, '1');
      } catch {
        // Ignore storage access errors
      }
      try {
        await updateServiceWorker(true);
      } catch {
        setShowReleaseCard(false);
        setNeedRefresh(false);
        onOpenSocialProfile();
      } finally {
        setUpdating(false);
      }
      return;
    }

    setShowReleaseCard(false);
    setNeedRefresh(false);
    setUpdating(false);
    onOpenSocialProfile();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="repzy-pwa-update-title"
      className="fixed inset-0 z-[70] bg-black/80 backdrop-blur-xs flex items-end sm:items-center justify-center p-4 pb-[max(1.25rem,env(safe-area-inset-bottom))]"
    >
      <div className="w-full max-w-md rounded-3xl bg-[#000000] border border-[#4EE388] p-5 space-y-4 shadow-[0_0_40px_rgba(78,227,136,0.16)]">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#4EE388]/15 border border-[#4EE388]/40 text-[11px] font-extrabold text-[#4EE388]">
              <Sparkles className="w-3.5 h-3.5" />
              Version {APP_RELEASE_VERSION}
            </span>
            <BrandLogo size="sm" />
          </div>
          <button
            type="button"
            onClick={handleDismissLater}
            aria-label="Fermer"
            className="w-9 h-9 rounded-xl bg-[#0D0D0D] border border-[#1C1C1C] flex items-center justify-center text-[#A1A1AA] hover:text-white cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-2">
          <h2
            id="repzy-pwa-update-title"
            className="text-lg font-black text-white leading-snug"
          >
            Nouvelle mise à jour [R]EPZY disponible !
          </h2>
          <p className="text-xs sm:text-sm text-[#A1A1AA] leading-relaxed">
            Découvre les nouveautés : prends ta Photo Finish avec ton parcours
            GPS et tes stats style Strava, crée ton profil social et défie tes
            potes.
          </p>
          <p className="text-[11px] text-[#4EE388] font-semibold">
            Toutes tes séances, courses, pesées et données locales restent 100 %
            intactes.
          </p>
        </div>

        <div className="space-y-2 pt-1">
          <button
            type="button"
            disabled={updating}
            onClick={() => void handleUpdateAndOpenProfile()}
            className="w-full min-h-12 px-4 rounded-xl bg-[#4EE388] text-black font-black text-sm flex items-center justify-center gap-2 cursor-pointer transition active:scale-[0.98] disabled:opacity-60"
          >
            {updating
              ? 'Mise à jour en cours…'
              : 'Mettre à jour & Créer mon profil'}
          </button>

          <button
            type="button"
            onClick={handleDismissLater}
            className="w-full min-h-10 px-4 rounded-xl bg-transparent text-xs font-bold text-[#A1A1AA] hover:text-white transition cursor-pointer"
          >
            Plus tard
          </button>
        </div>
      </div>
    </div>
  );
};
