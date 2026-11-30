import { useEffect, useState } from 'react';

interface NavigatorWithStandalone extends Navigator {
  standalone?: boolean;
}

/**
 * Détecte de manière fiable si l'application tourne en mode PWA installée (standalone)
 * sur iOS Safari (`navigator.standalone === true`) ou Android / Desktop (`display-mode: standalone`).
 */
export function detectStandalonePWA(
  win: Pick<Window, 'matchMedia' | 'navigator'> | null | undefined =
    typeof window !== 'undefined' ? window : null
): boolean {
  if (!win) return false;
  try {
    const mediaStandalone =
      typeof win.matchMedia === 'function' &&
      Boolean(win.matchMedia('(display-mode: standalone)')?.matches);
    const iosStandalone =
      (win.navigator as NavigatorWithStandalone | undefined)?.standalone === true;
    return mediaStandalone || iosStandalone;
  } catch {
    return false;
  }
}

/**
 * Hook réactif qui détecte si REPZY est ouverte en mode PWA installée.
 * Écoute les changements de `matchMedia('(display-mode: standalone)')`
 * ainsi que l'événement navigateur `appinstalled`.
 */
export function useIsStandalonePWA(): boolean {
  const [isStandalone, setIsStandalone] = useState<boolean>(() =>
    detectStandalonePWA()
  );

  useEffect(() => {
    if (typeof window === 'undefined') return;

    setIsStandalone(detectStandalonePWA(window));

    const mq =
      typeof window.matchMedia === 'function'
        ? window.matchMedia('(display-mode: standalone)')
        : null;

    const handleChange = () => {
      setIsStandalone(detectStandalonePWA(window));
    };

    const handleInstalled = () => {
      setIsStandalone(true);
    };

    if (mq) {
      if (typeof mq.addEventListener === 'function') {
        mq.addEventListener('change', handleChange);
      } else if (typeof mq.addListener === 'function') {
        mq.addListener(handleChange);
      }
    }
    window.addEventListener('appinstalled', handleInstalled);

    return () => {
      if (mq) {
        if (typeof mq.removeEventListener === 'function') {
          mq.removeEventListener('change', handleChange);
        } else if (typeof mq.removeListener === 'function') {
          mq.removeListener(handleChange);
        }
      }
      window.removeEventListener('appinstalled', handleInstalled);
    };
  }, []);

  return isStandalone;
}

