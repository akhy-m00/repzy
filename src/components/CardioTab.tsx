import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Bike,
  Camera,
  CheckCircle2,
  Flag,
  Footprints,
  Gauge,
  Info,
  Lock,
  Maximize2,
  Navigation,
  Pause,
  PictureInPicture2,
  Play,
  Plus,
  Radio,
  Share2,
  Volume2,
  X,
} from 'lucide-react';
import type { ProfilUtilisateur } from '../lib/fitnessEngine';
import {
  buildFrenchVoiceAnnouncement,
  calculateCardioCalories,
  calculateSpeedKmh,
  CARDIO_ACTIVITIES,
  formatCardioDuration,
  formatPaceMinPerKm,
  getGpsSignalQuality,
  PrecisionGpsTracker,
  type CardioActivityType,
  type GpsPoint,
  type KmSplit,
} from '../lib/cardioEngine';
import {
  storageService,
  type CardioRouteCoord,
  type CardioSessionRecord,
} from '../services/storageService';
import type { ShareDraftPayload } from './PartnersView';

interface CardioTabProps {
  profile: ProfilUtilisateur;
  onCardioSaved: () => Promise<void>;
  onShareCardioWithFriends?: (draft: ShareDraftPayload) => void;
}

type GoalMode = 'libre' | 'distance' | 'duree';

function playKmBeep(): void {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = 960;
    gain.gain.value = 0.08;
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    setTimeout(() => {
      osc.stop();
      void ctx.close();
    }, 200);
  } catch {
    // Ignore
  }
}

function speakFr(text: string): void {
  try {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = 'fr-FR';
    utter.rate = 1.0;
    utter.onend = () => {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore
      }
    };
    utter.onerror = () => {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore
      }
    };
    window.speechSynthesis.speak(utter);
  } catch {
    // Ignore speech synthesis errors
  }
}

const ACTIVITY_ICONS: Record<
  CardioActivityType,
  React.ComponentType<{ className?: string }>
> = {
  course_exterieur: Footprints,
  velo_exterieur: Bike,
  marche_rapide: Navigation,
  course_tapis: Gauge,
};

const IosToggle: React.FC<{
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
}> = ({ checked, onChange, label }) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    aria-label={label}
    onClick={() => onChange(!checked)}
    className={`relative w-12 h-7 rounded-full transition-colors shrink-0 cursor-pointer ${
      checked ? 'bg-[#4EE388]' : 'bg-zinc-700'
    }`}
  >
    <span
      className={`absolute top-0.5 left-0.5 w-6 h-6 rounded-full bg-white shadow transition-transform ${
        checked ? 'translate-x-5' : 'translate-x-0'
      }`}
    />
  </button>
);

export const CardioTab: React.FC<CardioTabProps> = ({
  profile,
  onCardioSaved,
  onShareCardioWithFriends,
}) => {
  // Configuration de sortie
  const [activity, setActivity] =
    useState<CardioActivityType>('course_exterieur');
  const [goalMode, setGoalMode] = useState<GoalMode>('libre');
  const [goalDistanceKm, setGoalDistanceKm] = useState<number>(5);
  const [goalDurationMin, setGoalDurationMin] = useState<number>(30);
  const [kmAlertEnabled, setKmAlertEnabled] = useState<boolean>(true);
  const [voiceCoachEnabled, setVoiceCoachEnabled] = useState<boolean>(false);

  // État GPS (calibrage haute précision, pause 100 % manuelle)
  const [gpsStatus, setGpsStatus] = useState<
    'idle' | 'ready' | 'denied' | 'unsupported'
  >('idle');
  const [gpsAccuracy, setGpsAccuracy] = useState<number | null>(null);
  const [gpsLocked, setGpsLocked] = useState<boolean>(false);
  const [rollingPaceFormatted, setRollingPaceFormatted] =
    useState<string>(`--'--"/km`);
  const [rollingSpeedKmh, setRollingSpeedKmh] = useState<number>(0);
  const [manualFallback, setManualFallback] = useState<boolean>(false);

  // État sortie en cours
  const [isRunning, setIsRunning] = useState<boolean>(false);
  const [isPaused, setIsPaused] = useState<boolean>(false);
  const [confirmFinish, setConfirmFinish] = useState<boolean>(false);
  const [startedAtISO, setStartedAtISO] = useState<string | null>(null);
  const [elapsedSeconds, setElapsedSeconds] = useState<number>(0);
  const [distanceKm, setDistanceKm] = useState<number>(0);
  const [routePoints, setRoutePoints] = useState<CardioRouteCoord[]>([]);
  const [splits, setSplits] = useState<KmSplit[]>([]);
  const [summaryModal, setSummaryModal] = useState<CardioSessionRecord | null>(
    null
  );

  // Modes temps réel : OLED Plein Écran & PiP Flottant
  const [oledMode, setOledMode] = useState<boolean>(false);
  const [holdProgressPct, setHoldProgressPct] = useState<number>(0);
  const [pipActive, setPipActive] = useState<boolean>(false);
  const [pipNotice, setPipNotice] = useState<string | null>(null);

  // Refs internes basées sur l'horloge système réelle (Date.now() - startTime - totalPausedMs)
  const runStartMsRef = useRef<number | null>(null);
  const pauseStartMsRef = useRef<number | null>(null);
  const totalPausedMsRef = useRef<number>(0);
  const gpsTrackerRef = useRef<PrecisionGpsTracker | null>(null);
  const watchIdRef = useRef<number | null>(null);
  const lastAnnouncedKmRef = useRef<number>(0);
  const lastSplitTimeRef = useRef<number>(0);
  const wakeLockRef = useRef<{ release: () => Promise<void> } | null>(null);
  const holdTimerRef = useRef<number | null>(null);

  // Refs PiP (aucun flux audio ouvert pour ne jamais couper Spotify / Apple Music)
  const pipCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const pipVideoRef = useRef<HTMLVideoElement | null>(null);

  const activityMeta = CARDIO_ACTIVITIES[activity];
  const isManual = !activityMeta.usesGps || manualFallback;
  const gpsSignalMeta = useMemo(
    () => getGpsSignalQuality(gpsAccuracy, gpsLocked),
    [gpsAccuracy, gpsLocked]
  );

  // Calcul exact du temps écoulé depuis l'horloge système réelle (0 gel en arrière-plan)
  const computeElapsedSeconds = useCallback((nowMs = Date.now()): number => {
    if (runStartMsRef.current === null) return 0;
    const activePauseMs =
      pauseStartMsRef.current !== null
        ? Math.max(0, nowMs - pauseStartMsRef.current)
        : 0;
    return Math.max(
      0,
      Math.floor(
        (nowMs - runStartMsRef.current - totalPausedMsRef.current - activePauseMs) /
          1000
      )
    );
  }, []);

  const avgSpeedKmh = useMemo(
    () => calculateSpeedKmh(elapsedSeconds, distanceKm),
    [elapsedSeconds, distanceKm]
  );
  const avgPaceFormatted = useMemo(
    () => formatPaceMinPerKm(elapsedSeconds, distanceKm),
    [elapsedSeconds, distanceKm]
  );
  const caloriesKcal = useMemo(
    () =>
      calculateCardioCalories(
        activity,
        profile.poidsActuelKg,
        elapsedSeconds,
        avgSpeedKmh || (activity === 'velo_exterieur' ? 18 : 9)
      ),
    [activity, profile.poidsActuelKg, elapsedSeconds, avgSpeedKmh]
  );

  // Vérification initiale du signal GPS (lorsque activité extérieure)
  const checkGpsSignal = useCallback(() => {
    if (
      typeof navigator === 'undefined' ||
      !('geolocation' in navigator)
    ) {
      setGpsStatus('unsupported');
      setManualFallback(true);
      return;
    }
    try {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          setGpsAccuracy(Math.round(pos.coords.accuracy));
          setGpsStatus('ready');
          setManualFallback(false);
        },
        () => {
          setGpsStatus('denied');
          setManualFallback(true);
        },
        { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
      );
    } catch {
      setGpsStatus('unsupported');
      setManualFallback(true);
    }
  }, []);

  // Déclenchement des alertes & splits à chaque km complet franchi
  useEffect(() => {
    if (!isRunning) return;
    const completedWholeKm = Math.floor(distanceKm);
    if (completedWholeKm > lastAnnouncedKmRef.current) {
      for (
        let km = lastAnnouncedKmRef.current + 1;
        km <= completedWholeKm;
        km++
      ) {
        const splitSec = Math.max(1, elapsedSeconds - lastSplitTimeRef.current);
        lastSplitTimeRef.current = elapsedSeconds;
        setSplits((prev) => [
          ...prev,
          {
            kmNumber: km,
            splitDurationSeconds: splitSec,
            cumulativeSeconds: elapsedSeconds,
            paceFormatted: formatPaceMinPerKm(splitSec, 1),
          },
        ]);

        if (kmAlertEnabled) {
          try {
            if ('vibrate' in navigator) navigator.vibrate([200, 100, 200]);
          } catch {
            // Ignore
          }
          playKmBeep();
        }

        if (voiceCoachEnabled) {
          const phrase = buildFrenchVoiceAnnouncement(
            km,
            elapsedSeconds,
            distanceKm,
            activity
          );
          speakFr(phrase);
        }
      }
      lastAnnouncedKmRef.current = completedWholeKm;
    }
  }, [
    distanceKm,
    elapsedSeconds,
    isRunning,
    kmAlertEnabled,
    voiceCoachEnabled,
    activity,
  ]);

  // Chronomètre global exact basé sur Date.now() - startTime - totalPausedMs (pause 100 % manuelle)
  useEffect(() => {
    if (!isRunning || isPaused) {
      return;
    }

    const sync = () => {
      setElapsedSeconds(computeElapsedSeconds(Date.now()));
    };
    sync();

    const interval = window.setInterval(sync, 1000);
    const onVis = () => {
      if (document.visibilityState === 'visible') {
        sync();
      }
    };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [isRunning, isPaused, computeElapsedSeconds]);

  // Suivi GPS Haute Précision en direct (Kalman 2D, rattrapage intelligent < 25 km/h, zéro Auto-Pause)
  useEffect(() => {
    if (!isRunning || isPaused || isManual) return;
    if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
      return;
    }

    if (!gpsTrackerRef.current) {
      gpsTrackerRef.current = new PrecisionGpsTracker(activity);
    }

    try {
      const id = navigator.geolocation.watchPosition(
        (pos) => {
          const tracker = gpsTrackerRef.current;
          if (!tracker) return;

          const point: GpsPoint = {
            lat: pos.coords.latitude,
            lon: pos.coords.longitude,
            accuracy: pos.coords.accuracy,
            timestampMs: pos.timestamp || Date.now(),
            speedMps: pos.coords.speed,
          };
          setGpsAccuracy(Math.round(pos.coords.accuracy));
          setGpsStatus('ready');

          const step = tracker.processPoint(point);
          setGpsLocked(step.isLocked);
          setRollingPaceFormatted(step.rollingPaceFormatted);
          setRollingSpeedKmh(step.rollingSpeedKmh);

          if (step.accepted) {
            setDistanceKm(step.totalDistanceKm);
            if (step.filteredPoint) {
              setRoutePoints((prev) => [
                ...prev.slice(-3000),
                step.filteredPoint!,
              ]);
            }
          }
        },
        (err) => {
          if (err?.code === 1) {
            setGpsStatus('denied');
          }
          // Pour timeout/position temporairement indisponible : on reste en recherche silencieuse sans bloquer
        },
        { enableHighAccuracy: true, maximumAge: 0, timeout: 10000 }
      );
      watchIdRef.current = id;
    } catch {
      // Ignore
    }

    return () => {
      if (watchIdRef.current !== null && 'geolocation' in navigator) {
        try {
          navigator.geolocation.clearWatch(watchIdRef.current);
        } catch {
          // Ignore
        }
        watchIdRef.current = null;
      }
    };
  }, [isRunning, isPaused, isManual, activity]);

  // Screen Wake Lock pendant sortie active ou Mode OLED
  useEffect(() => {
    const acquire = async () => {
      try {
        const nav = navigator as Navigator & {
          wakeLock?: {
            request: (t: 'screen') => Promise<{ release: () => Promise<void> }>;
          };
        };
        if (!nav.wakeLock) return;
        wakeLockRef.current = await nav.wakeLock.request('screen');
      } catch {
        // Silent fallback
      }
    };
    const release = async () => {
      try {
        if (wakeLockRef.current) {
          await wakeLockRef.current.release();
          wakeLockRef.current = null;
        }
      } catch {
        // Ignore
      }
    };

    if (isRunning || oledMode) {
      void acquire();
    } else {
      void release();
    }
    const onVis = () => {
      if (document.visibilityState === 'visible' && (isRunning || oledMode)) {
        void acquire();
      }
    };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      document.removeEventListener('visibilitychange', onVis);
      void release();
    };
  }, [isRunning, oledMode]);

  // Mode 2 : Redessine le canvas PiP chaque seconde
  useEffect(() => {
    if (!isRunning) return;
    const canvas = pipCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Liseré vert menthe en haut
    ctx.fillStyle = '#4EE388';
    ctx.fillRect(0, 0, canvas.width, 6);

    // Logo fusionné [R]EPZY (R vert menthe + EPZY blanc en Space Grotesk)
    ctx.font = '700 20px "Space Grotesk", Helvetica, Arial, sans-serif';
    ctx.fillStyle = '#4EE388';
    ctx.fillText('R', 18, 34);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText('EPZY', 33, 34);
    ctx.font = '600 13px "Inter", Helvetica, Arial, sans-serif';
    ctx.fillStyle = '#A1A1AA';
    ctx.fillText(activityMeta.shortLabel.toUpperCase(), 96, 34);

    // Distance géante
    ctx.font = '900 56px Helvetica, Arial, sans-serif';
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText(`${distanceKm.toFixed(2)}`, 18, 108);
    ctx.font = '700 22px Helvetica, Arial, sans-serif';
    ctx.fillStyle = '#4EE388';
    ctx.fillText('KM', 210, 108);

    // Chrono + Allure/Vitesse
    ctx.font = '700 26px Helvetica, Arial, sans-serif';
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText(formatCardioDuration(elapsedSeconds, false), 18, 162);

    ctx.font = '700 22px Helvetica, Arial, sans-serif';
    ctx.fillStyle = '#4EE388';
    const rightMetric =
      activityMeta.primaryMetric === 'speed'
        ? `${avgSpeedKmh.toFixed(1)} km/h`
        : avgPaceFormatted;
    ctx.fillText(rightMetric, 155, 162);
  }, [
    isRunning,
    distanceKm,
    elapsedSeconds,
    avgPaceFormatted,
    avgSpeedKmh,
    activityMeta,
  ]);

  // Pause / Reprise 100 % manuelle (sans toucher au focus audio du téléphone)
  const handleTogglePause = useCallback(() => {
    setIsPaused((prev) => {
      const now = Date.now();
      if (!prev) {
        // Passage en pause manuelle
        pauseStartMsRef.current = now;
        setElapsedSeconds(computeElapsedSeconds(now));
        return true;
      } else {
        // Reprise manuelle
        if (pauseStartMsRef.current !== null) {
          totalPausedMsRef.current += Math.max(0, now - pauseStartMsRef.current);
          pauseStartMsRef.current = null;
        }
        setElapsedSeconds(computeElapsedSeconds(now));
        gpsTrackerRef.current?.resetSegmentOnResume();
        setGpsLocked(false);
        return false;
      }
    });
  }, [computeElapsedSeconds]);

  const handleStartRun = () => {
    const now = Date.now();
    setStartedAtISO(new Date(now).toISOString());
    setElapsedSeconds(0);
    setDistanceKm(0);
    setRoutePoints([]);
    setSplits([]);
    setConfirmFinish(false);
    runStartMsRef.current = now;
    pauseStartMsRef.current = null;
    totalPausedMsRef.current = 0;
    gpsTrackerRef.current = new PrecisionGpsTracker(activity);
    setGpsLocked(false);
    setRollingPaceFormatted(`--'--"/km`);
    setRollingSpeedKmh(0);
    lastAnnouncedKmRef.current = 0;
    lastSplitTimeRef.current = 0;
    setIsPaused(false);
    setIsRunning(true);

    if (voiceCoachEnabled) {
      speakFr(`Sortie ${activityMeta.label} démarrée. Bon entraînement.`);
    }
  };

  const handleOpenPiP = async () => {
    setPipNotice(null);
    try {
      const canvas = pipCanvasRef.current;
      const video = pipVideoRef.current;
      if (!canvas || !video) return;

      if (
        !('pictureInPictureEnabled' in document) ||
        typeof video.requestPictureInPicture !== 'function'
      ) {
        setPipNotice(
          'Mini-écran flottant non supporté sur ce navigateur. Utilise le Mode Compteur OLED ou la carte écran verrouillé.'
        );
        return;
      }

      if (document.pictureInPictureElement) {
        await document.exitPictureInPicture();
        setPipActive(false);
        return;
      }

      const stream = canvas.captureStream(1);
      video.srcObject = stream;
      video.muted = true;
      await video.play();
      await video.requestPictureInPicture();
      setPipActive(true);
      video.addEventListener(
        'leavepictureinpicture',
        () => setPipActive(false),
        { once: true }
      );
    } catch {
      setPipNotice(
        'Impossible d’ouvrir le mode Picture-in-Picture sur cet appareil. Utilise le Mode Compteur OLED plein écran.'
      );
    }
  };

  const handleFinishRun = async () => {
    const nowMs = Date.now();
    const endedAt = new Date(nowMs).toISOString();
    const exactSeconds = computeElapsedSeconds(nowMs);
    const finalSeconds = Math.max(1, exactSeconds || elapsedSeconds);
    const finalDistance = Math.round(distanceKm * 100) / 100;
    const finalSpeed = calculateSpeedKmh(finalSeconds, finalDistance);
    const finalPace = formatPaceMinPerKm(finalSeconds, finalDistance);
    const finalKcal = calculateCardioCalories(
      activity,
      profile.poidsActuelKg,
      finalSeconds,
      finalSpeed || 9
    );

    const record: Omit<CardioSessionRecord, 'id'> = {
      dateISO: endedAt.slice(0, 10),
      startedAt: startedAtISO ?? endedAt,
      endedAt,
      activity,
      distanceKm: finalDistance,
      durationSeconds: finalSeconds,
      avgSpeedKmh: finalSpeed,
      avgPaceFormatted: finalPace,
      caloriesKcal: finalKcal,
      splits,
      routePoints,
      isManualMode: isManual,
    };

    try {
      if (document.pictureInPictureElement) {
        await document.exitPictureInPicture();
      }
    } catch {
      // Ignore
    }

    try {
      await storageService.saveCardioSession(record);
    } catch {
      // Fallback silencieux si IndexedDB est bloqué
    }
    try {
      await onCardioSaved();
    } catch {
      // Ignore refresh error
    }

    setIsRunning(false);
    setIsPaused(false);
    setOledMode(false);
    setPipActive(false);
    setConfirmFinish(false);
    setSummaryModal(record);
  };

  // Maintien 2 secondes pour quitter le Mode OLED Plein Écran
  const startHoldExit = () => {
    const start = Date.now();
    if (holdTimerRef.current) window.clearInterval(holdTimerRef.current);
    holdTimerRef.current = window.setInterval(() => {
      const pct = Math.min(100, Math.round(((Date.now() - start) / 2000) * 100));
      setHoldProgressPct(pct);
      if (pct >= 100) {
        if (holdTimerRef.current) window.clearInterval(holdTimerRef.current);
        setHoldProgressPct(0);
        setOledMode(false);
      }
    }, 50);
  };

  const cancelHoldExit = () => {
    if (holdTimerRef.current) {
      window.clearInterval(holdTimerRef.current);
      holdTimerRef.current = null;
    }
    setHoldProgressPct(0);
  };

  // Tracé vectoriel SVG hors-ligne à partir des points GPS
  const svgRoutePath = useMemo(() => {
    if (routePoints.length < 2) return null;
    const lats = routePoints.map((p) => p.lat);
    const lons = routePoints.map((p) => p.lon);
    const minLat = Math.min(...lats);
    const maxLat = Math.max(...lats);
    const minLon = Math.min(...lons);
    const maxLon = Math.max(...lons);
    const spanLat = Math.max(0.0002, maxLat - minLat);
    const spanLon = Math.max(0.0002, maxLon - minLon);

    const w = 280;
    const h = 110;
    const pad = 14;
    const pts = routePoints.map((p) => {
      const x = pad + ((p.lon - minLon) / spanLon) * (w - pad * 2);
      const y = h - pad - ((p.lat - minLat) / spanLat) * (h - pad * 2);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    });
    return { points: pts.join(' '), last: pts[pts.length - 1].split(',') };
  }, [routePoints]);

  // Progression par rapport à l'objectif
  const goalProgressPct = useMemo(() => {
    if (goalMode === 'distance' && goalDistanceKm > 0) {
      return Math.min(100, Math.round((distanceKm / goalDistanceKm) * 100));
    }
    if (goalMode === 'duree' && goalDurationMin > 0) {
      return Math.min(
        100,
        Math.round((elapsedSeconds / (goalDurationMin * 60)) * 100)
      );
    }
    return null;
  }, [goalMode, goalDistanceKm, goalDurationMin, distanceKm, elapsedSeconds]);

  return (
    <div className="space-y-4">
      {/* Éléments cachés pour PiP (muet, sans prise de focus audio) */}
      <canvas
        ref={pipCanvasRef}
        width={360}
        height={200}
        className="hidden"
        aria-hidden="true"
      />
      <video
        ref={pipVideoRef}
        playsInline
        muted
        className="hidden"
        aria-hidden="true"
      />

      {!isRunning ? (
        /* ==================================================================
         * A. ÉCRAN DE CONFIGURATION (STYLE RÉGLAGES / EXERCICE IPHONE)
         * ================================================================== */
        <>
          {/* Sélection de l'activité (4 cartes arrondies) */}
          <section className="space-y-2.5">
            <p className="text-[11px] uppercase tracking-wider font-bold text-[var(--text-secondary)] px-1">
              Choisir une activité
            </p>
            <div className="grid grid-cols-2 gap-2.5">
              {(Object.keys(CARDIO_ACTIVITIES) as CardioActivityType[]).map(
                (type) => {
                  const meta = CARDIO_ACTIVITIES[type];
                  const Icon = ACTIVITY_ICONS[type];
                  const active = activity === type;
                  return (
                    <button
                      key={type}
                      type="button"
                      onClick={() => setActivity(type)}
                      className={`p-3.5 rounded-2xl text-left border transition cursor-pointer ${
                        active
                          ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)]'
                      }`}
                    >
                      <div className="w-9 h-9 rounded-xl bg-[var(--bg-main)] border border-[var(--border-subtle)] flex items-center justify-center text-[#4EE388] mb-2">
                        <Icon className="w-5 h-5" />
                      </div>
                      <p className="text-xs sm:text-sm font-extrabold leading-snug">
                        {meta.label}
                      </p>
                      <p className="text-[11px] text-[var(--text-secondary)] mt-0.5 leading-snug">
                        {meta.description}
                      </p>
                    </button>
                  );
                }
              )}
            </div>
          </section>

          {/* Bloc « Paramètres de la sortie » (Liste groupée style Réglages iOS) */}
          <section className="space-y-2">
            <p className="text-[11px] uppercase tracking-wider font-bold text-[var(--text-secondary)] px-1">
              Paramètres de la sortie
            </p>
            <div className="rounded-2xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] divide-y divide-[var(--border-subtle)] overflow-hidden">
              {/* Ligne 1 : Objectif */}
              <div className="p-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold">Objectif</span>
                  <div className="flex gap-1">
                    {(
                      [
                        { k: 'libre', l: 'Libre' },
                        { k: 'distance', l: 'Distance' },
                        { k: 'duree', l: 'Durée' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.k}
                        type="button"
                        onClick={() => setGoalMode(opt.k)}
                        className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                          goalMode === opt.k
                            ? 'bg-[#4EE388] text-black'
                            : 'bg-[var(--bg-main)] text-[var(--text-secondary)]'
                        }`}
                      >
                        {opt.l}
                      </button>
                    ))}
                  </div>
                </div>

                {goalMode === 'distance' && (
                  <div className="flex items-center justify-between gap-3 pt-1">
                    <span className="text-xs text-[var(--text-secondary)]">
                      Distance cible (km)
                    </span>
                    <input
                      type="number"
                      step="0.5"
                      min={0.5}
                      max={200}
                      value={goalDistanceKm}
                      onChange={(e) =>
                        setGoalDistanceKm(Math.max(0.5, Number(e.target.value)))
                      }
                      className="repzy-input !w-24 text-center py-1.5 tabular-nums"
                    />
                  </div>
                )}

                {goalMode === 'duree' && (
                  <div className="flex items-center justify-between gap-3 pt-1">
                    <span className="text-xs text-[var(--text-secondary)]">
                      Durée cible (minutes)
                    </span>
                    <input
                      type="number"
                      step="5"
                      min={5}
                      max={300}
                      value={goalDurationMin}
                      onChange={(e) =>
                        setGoalDurationMin(Math.max(5, Number(e.target.value)))
                      }
                      className="repzy-input !w-24 text-center py-1.5 tabular-nums"
                    />
                  </div>
                )}
              </div>

              {/* Ligne 2 : Indicateur Signal GPS (Vert <= 20m, Orange 20-50m, Rouge > 50m / attente) */}
              <div className="p-3.5 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-sm font-semibold flex items-center gap-2">
                    <Radio className="w-4 h-4 text-[#4EE388] shrink-0" />
                    <span>Signal GPS</span>
                    {activityMeta.usesGps && (
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold tabular-nums ${
                          gpsSignalMeta.quality === 'optimal'
                            ? 'bg-[#4EE388]/15 text-[#4EE388]'
                            : gpsSignalMeta.quality === 'medium'
                              ? 'bg-amber-500/15 text-amber-400'
                              : 'bg-red-500/15 text-red-400'
                        }`}
                      >
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${
                            gpsSignalMeta.quality === 'optimal'
                              ? 'bg-[#4EE388]'
                              : gpsSignalMeta.quality === 'medium'
                                ? 'bg-amber-400'
                                : 'bg-red-400 animate-pulse'
                          }`}
                        />
                        {gpsSignalMeta.label}
                      </span>
                    )}
                  </p>
                  <p className="text-xs text-[var(--text-secondary)] mt-0.5 tabular-nums">
                    {!activityMeta.usesGps
                      ? 'Mode Intérieur (saisie manuelle des km)'
                      : gpsStatus === 'ready'
                        ? `Précision actuelle ±${gpsAccuracy ?? 10} m`
                        : gpsStatus === 'denied'
                          ? 'GPS refusé — bascule automatique en mode manuel'
                          : gpsStatus === 'unsupported'
                            ? 'GPS indisponible — mode manuel actif'
                            : 'Appuie sur Tester GPS avant de partir'}
                  </p>
                </div>
                {activityMeta.usesGps && (
                  <button
                    type="button"
                    onClick={checkGpsSignal}
                    className="px-3 min-h-10 rounded-xl bg-[var(--bg-main)] border border-[var(--border-subtle)] text-xs font-bold text-[#4EE388] shrink-0 cursor-pointer"
                  >
                    {gpsStatus === 'ready' ? 'Actualiser' : 'Tester GPS'}
                  </button>
                )}
              </div>

              {/* Ligne 3 : Alerte kilométrique */}
              <div className="p-3.5 flex items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold">Alerte kilométrique</p>
                  <p className="text-xs text-[var(--text-secondary)]">
                    Vibration et bip à chaque 1.00 km franchi
                  </p>
                </div>
                <IosToggle
                  checked={kmAlertEnabled}
                  onChange={setKmAlertEnabled}
                  label="Activer l'alerte kilométrique"
                />
              </div>

              {/* Ligne 4 : Coach vocal (écouteurs) */}
              <div className="p-3.5 flex items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold">
                    Coach vocal (écouteurs)
                  </p>
                  <p className="text-xs text-[var(--text-secondary)]">
                    Annonce vocale en français à chaque kilomètre
                  </p>
                </div>
                <IosToggle
                  checked={voiceCoachEnabled}
                  onChange={setVoiceCoachEnabled}
                  label="Activer le coach vocal"
                />
              </div>
            </div>
          </section>

          {/* Astuce mobile compatible musique (Spotify, Apple Music) */}
          <div className="p-3.5 rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] flex items-start gap-2.5 text-xs text-[var(--text-secondary)] leading-relaxed">
            <Info className="w-4 h-4 text-[#4EE388] shrink-0 mt-0.5" />
            <span>
              <strong>Musique sans coupure :</strong> Spotify, Apple Music et
              YouTube Music continuent sans interruption pendant toute ta
              course. Le chronomètre reste 100 % exact même si tu changes de
              morceau.
            </span>
          </div>

          {/* Bouton Démarrer la sortie */}
          <button
            type="button"
            onClick={handleStartRun}
            style={{ backgroundColor: '#4EE388', color: '#000000' }}
            className="w-full min-h-14 rounded-2xl font-black text-base flex items-center justify-center gap-2 cursor-pointer transition active:scale-98"
          >
            <Play className="w-5 h-5 fill-current" />
            Démarrer · {activityMeta.label}
          </button>
        </>
      ) : (
        /* ==================================================================
         * B. ÉCRAN « COURSE EN COURS » & 4 MODES TEMPS RÉEL
         * ================================================================== */
        <>
          {/* Compteur principal géant */}
          <section className="repzy-card p-5 space-y-4 border-[#4EE388]/40">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span
                className={`inline-flex items-center gap-2 px-2.5 py-1 rounded-full text-[11px] font-black tracking-wide ${
                  isPaused
                    ? 'bg-amber-500/15 text-amber-400'
                    : 'bg-[var(--accent-soft)] text-[#4EE388] repzy-pulse-glow'
                }`}
              >
                <span
                  className={`w-2 h-2 rounded-full ${
                    isPaused
                      ? 'bg-amber-400'
                      : 'bg-[#4EE388] animate-pulse'
                  }`}
                />
                {isPaused ? 'EN PAUSE' : activityMeta.label.toUpperCase()}
              </span>
              <span
                className={`inline-flex items-center gap-1.5 text-[11px] font-bold px-2.5 py-0.5 rounded-full tabular-nums ${
                  isManual
                    ? 'bg-[var(--bg-elevated)] text-[var(--text-secondary)]'
                    : gpsSignalMeta.quality === 'optimal'
                      ? 'bg-[#4EE388]/15 text-[#4EE388]'
                      : gpsSignalMeta.quality === 'medium'
                        ? 'bg-amber-500/15 text-amber-400'
                        : 'bg-red-500/15 text-red-400'
                }`}
              >
                {!isManual && (
                  <span
                    className={`w-2 h-2 rounded-full ${
                      gpsSignalMeta.quality === 'optimal'
                        ? 'bg-[#4EE388]'
                        : gpsSignalMeta.quality === 'medium'
                          ? 'bg-amber-400'
                          : 'bg-red-400 animate-pulse'
                    }`}
                  />
                )}
                {isManual
                  ? 'Mode Manuel'
                  : gpsAccuracy !== null
                    ? `${gpsSignalMeta.label} (±${gpsAccuracy}m)`
                    : gpsSignalMeta.label}
              </span>
            </div>

            <div className="text-center py-2">
              <div className="flex items-baseline justify-center gap-2">
                <span className="text-6xl font-black tracking-tighter tabular-nums leading-none">
                  {distanceKm.toFixed(2)}
                </span>
                <span className="text-lg font-extrabold text-[#4EE388]">
                  KM
                </span>
              </div>

              {goalProgressPct !== null && (
                <div className="mt-3 space-y-1 max-w-xs mx-auto">
                  <div className="h-2 rounded-full bg-[var(--bg-elevated)] overflow-hidden">
                    <div
                      style={{
                        width: `${goalProgressPct}%`,
                        backgroundColor: '#4EE388',
                      }}
                      className="h-full transition-all duration-300"
                    />
                  </div>
                  <p className="text-[11px] text-[var(--text-secondary)] tabular-nums">
                    Objectif : {goalProgressPct}% (
                    {goalMode === 'distance'
                      ? `${goalDistanceKm} km`
                      : `${goalDurationMin} min`}
                    )
                  </p>
                </div>
              )}
            </div>

            {/* Grille 3 métriques */}
            <div className="grid grid-cols-3 gap-2 text-center tabular-nums">
              <div className="p-2.5 rounded-xl bg-[var(--bg-main)] border border-[var(--border-subtle)]">
                <span className="text-[10px] uppercase text-[var(--text-secondary)] block">
                  Chrono
                </span>
                <strong className="text-sm sm:text-base font-black mt-0.5 block">
                  {formatCardioDuration(elapsedSeconds, true)}
                </strong>
              </div>
              <div className="p-2.5 rounded-xl bg-[var(--bg-main)] border border-[var(--border-subtle)] min-w-0">
                <span className="text-[10px] uppercase text-[var(--text-secondary)] block truncate">
                  {activityMeta.primaryMetric === 'speed'
                    ? 'Vitesse (direct)'
                    : 'Allure (direct)'}
                </span>
                <strong className="text-sm sm:text-base font-black mt-0.5 block text-[#4EE388] truncate">
                  {activityMeta.primaryMetric === 'speed'
                    ? `${(rollingSpeedKmh > 0 ? rollingSpeedKmh : avgSpeedKmh).toFixed(1)} km/h`
                    : rollingPaceFormatted !== `--'--"/km`
                      ? rollingPaceFormatted
                      : avgPaceFormatted}
                </strong>
              </div>
              <div className="p-2.5 rounded-xl bg-[var(--bg-main)] border border-[var(--border-subtle)]">
                <span className="text-[10px] uppercase text-[var(--text-secondary)] block">
                  Calories
                </span>
                <strong className="text-sm sm:text-base font-black mt-0.5 block">
                  {caloriesKcal} kcal
                </strong>
              </div>
            </div>

            {/* Saisie rapide des km en mode Tapis / Manuel */}
            {isManual && (
              <div className="pt-2 border-t border-[var(--border-subtle)] space-y-2">
                <p className="text-[11px] font-semibold text-[var(--text-secondary)]">
                  Ajouter distance (Tapis / Manuel)
                </p>
                <div className="grid grid-cols-3 gap-2">
                  {[0.1, 0.5, 1.0].map((inc) => (
                    <button
                      key={inc}
                      type="button"
                      onClick={() =>
                        setDistanceKm((d) => Math.round((d + inc) * 100) / 100)
                      }
                      className="repzy-btn-secondary min-h-10 text-xs flex items-center justify-center gap-1 tabular-nums cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5 text-[#4EE388]" />
                      {inc} km
                    </button>
                  ))}
                </div>
              </div>
            )}
          </section>

          {/* Outils de suivi temps réel (OLED, PiP Flottant, Coach Vocal) */}
          <section className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => setOledMode(true)}
              className="repzy-btn-secondary px-3 text-xs flex items-center justify-center gap-2 cursor-pointer"
            >
              <Maximize2 className="w-4 h-4 text-[#4EE388]" />
              Mode Compteur OLED
            </button>

            <button
              type="button"
              onClick={() => void handleOpenPiP()}
              className={`repzy-btn-secondary px-3 text-xs flex items-center justify-center gap-2 cursor-pointer ${
                pipActive ? 'border-[#4EE388] text-[#4EE388]' : ''
              }`}
            >
              <PictureInPicture2 className="w-4 h-4 text-[#4EE388]" />
              {pipActive ? 'Fermer Mini-écran' : 'Mini-écran flottant'}
            </button>

            <button
              type="button"
              onClick={() =>
                speakFr(
                  buildFrenchVoiceAnnouncement(
                    0,
                    elapsedSeconds,
                    distanceKm,
                    activity
                  )
                )
              }
              className="repzy-btn-secondary px-3 text-xs flex items-center justify-center gap-2 cursor-pointer"
            >
              <Volume2 className="w-4 h-4 text-[#4EE388]" />
              Annoncer mon temps
            </button>
          </section>

          {pipNotice && (
            <div className="p-3 rounded-xl bg-[var(--warning)]/10 border border-[var(--warning)]/30 text-xs text-[var(--warning)]">
              {pipNotice}
            </div>
          )}

          {/* Mini-tracé SVG hors-ligne du parcours en direct */}
          {svgRoutePath && (
            <section className="repzy-card p-4 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold">Tracé GPS en direct</span>
                <span className="text-[11px] text-[var(--text-secondary)] tabular-nums">
                  {routePoints.length} points (100 % hors-ligne)
                </span>
              </div>
              <svg
                viewBox="0 0 280 110"
                className="w-full h-28 rounded-xl bg-[#000000] border border-[#1C1C1C]"
                role="img"
                aria-label="Tracé vectoriel du parcours en direct"
              >
                <polyline
                  fill="none"
                  stroke="#4EE388"
                  strokeWidth="2.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  pathLength={1}
                  className="repzy-svg-draw"
                  points={svgRoutePath.points}
                />
                <circle
                  cx={Number(svgRoutePath.last[0])}
                  cy={Number(svgRoutePath.last[1])}
                  r="4.5"
                  fill="#4EE388"
                />
              </svg>
            </section>
          )}

          {/* Tableau des temps de passage par kilomètre (Splits) */}
          {splits.length > 0 && (
            <section className="repzy-card p-4 space-y-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                Temps par kilomètre (Splits)
              </h3>
              <div className="divide-y divide-[var(--border-subtle)] text-xs tabular-nums">
                {splits.map((sp) => (
                  <div
                    key={sp.kmNumber}
                    className="py-2 flex items-center justify-between"
                  >
                    <span className="font-extrabold text-[#4EE388]">
                      Km {sp.kmNumber}
                    </span>
                    <span className="font-bold">{sp.paceFormatted}</span>
                    <span className="text-[var(--text-secondary)]">
                      Cumul {formatCardioDuration(sp.cumulativeSeconds, false)}
                    </span>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Contrôles Pause / Reprendre et Terminer */}
          <div className="grid grid-cols-2 gap-2.5 pt-1">
            <button
              type="button"
              onClick={handleTogglePause}
              className="repzy-btn-secondary min-h-14 text-sm flex items-center justify-center gap-2 cursor-pointer"
            >
              {isPaused ? (
                <>
                  <Play className="w-4 h-4 text-[#4EE388]" /> Reprendre
                </>
              ) : (
                <>
                  <Pause className="w-4 h-4 text-[#4EE388]" /> Pause
                </>
              )}
            </button>

            {!confirmFinish ? (
              <button
                type="button"
                onClick={() => setConfirmFinish(true)}
                className="repzy-btn-primary min-h-14 text-sm flex items-center justify-center gap-2 cursor-pointer"
              >
                <Flag className="w-4 h-4" /> Terminer
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void handleFinishRun()}
                style={{ backgroundColor: '#4EE388', color: '#000000' }}
                className="min-h-14 rounded-2xl font-black text-sm flex items-center justify-center gap-2 cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" /> Confirmer fin
              </button>
            )}
          </div>
        </>
      )}

      {/* ====================================================================
       * MODE 1 : COMPTEUR TERRAIN OLED PLEIN ÉCRAN (NOIR PUR #000000)
       * ==================================================================== */}
      {oledMode &&
        typeof document !== 'undefined' &&
        createPortal(
          <div className="fixed inset-0 z-[90] bg-[#000000] text-white flex flex-col items-center justify-between p-6 select-none">
            <div className="flex items-center gap-2 text-xs font-bold text-[#4EE388] tracking-widest uppercase">
              <span className="w-2 h-2 rounded-full bg-[#4EE388] animate-pulse" />
              REPZY • COMPTEUR OLED
            </div>

            <div className="text-center space-y-6 tabular-nums">
              <div>
                <p className="text-7xl sm:text-8xl font-black tracking-tighter leading-none">
                  {distanceKm.toFixed(2)}
                </p>
                <p className="text-xl font-extrabold text-[#4EE388] mt-1">KM</p>
              </div>

              <p className="text-5xl sm:text-6xl font-extrabold text-zinc-200">
                {formatCardioDuration(elapsedSeconds, true)}
              </p>

              <p className="text-lg font-bold text-[#4EE388]">
                {activityMeta.primaryMetric === 'speed'
                  ? `${avgSpeedKmh.toFixed(1)} km/h`
                  : avgPaceFormatted}
              </p>
            </div>

            {/* Bouton verrouillable : maintenir 2s pour quitter */}
            <div className="w-full max-w-xs space-y-2 pb-[env(safe-area-inset-bottom)]">
              <button
                type="button"
                onPointerDown={startHoldExit}
                onPointerUp={cancelHoldExit}
                onPointerLeave={cancelHoldExit}
                onPointerCancel={cancelHoldExit}
                className="relative w-full min-h-14 rounded-2xl bg-[#0D0D0D] border border-[#1C1C1C] overflow-hidden flex items-center justify-center gap-2 text-xs font-bold text-zinc-300 cursor-pointer"
              >
                <div
                  style={{ width: `${holdProgressPct}%` }}
                  className="absolute inset-y-0 left-0 bg-[#4EE388]/30 transition-all duration-75"
                />
                <Lock className="w-4 h-4 text-[#4EE388] relative z-10" />
                <span className="relative z-10">
                  Maintenir 2s pour quitter le mode OLED
                </span>
              </button>
            </div>
          </div>,
          document.body
        )}

      {/* ====================================================================
       * MODALE BILAN DE COURSE COMPLET
       * ==================================================================== */}
      {summaryModal &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="cardio-summary-title"
            onClick={() => setSummaryModal(null)}
            className="fixed inset-0 z-[80] bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full sm:max-w-md max-h-[85dvh] overflow-y-auto rounded-t-2xl sm:rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] p-5 pb-[max(1rem,env(safe-area-inset-bottom))] space-y-4 animate-repzy-enter"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="repzy-celebrate-badge px-2.5 py-0.5 rounded-full bg-[var(--accent-soft)] text-[11px] font-extrabold uppercase tracking-wider text-[#4EE388]">
                    Sortie Enregistrée
                  </span>
                  <h3 id="cardio-summary-title" className="text-xl font-black">
                    Bilan · {CARDIO_ACTIVITIES[summaryModal.activity].label}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setSummaryModal(null)}
                  aria-label="Fermer le bilan"
                  className="w-11 h-11 rounded-xl bg-[var(--bg-elevated)] flex items-center justify-center cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2.5 tabular-nums">
                <div className="p-3 rounded-xl bg-[var(--bg-main)] border border-[var(--border-subtle)]">
                  <span className="text-[11px] text-[var(--text-secondary)]">
                    Distance
                  </span>
                  <p className="text-xl font-black text-[#4EE388]">
                    {summaryModal.distanceKm.toFixed(2)} km
                  </p>
                </div>
                <div className="p-3 rounded-xl bg-[var(--bg-main)] border border-[var(--border-subtle)]">
                  <span className="text-[11px] text-[var(--text-secondary)]">
                    Durée
                  </span>
                  <p className="text-xl font-black">
                    {formatCardioDuration(summaryModal.durationSeconds, true)}
                  </p>
                </div>
                <div className="p-3 rounded-xl bg-[var(--bg-main)] border border-[var(--border-subtle)]">
                  <span className="text-[11px] text-[var(--text-secondary)]">
                    Allure / Vitesse
                  </span>
                  <p className="text-base font-black">
                    {summaryModal.activity === 'velo_exterieur'
                      ? `${summaryModal.avgSpeedKmh} km/h`
                      : summaryModal.avgPaceFormatted}
                  </p>
                </div>
                <div className="p-3 rounded-xl bg-[var(--bg-main)] border border-[var(--border-subtle)]">
                  <span className="text-[11px] text-[var(--text-secondary)]">
                    Calories
                  </span>
                  <p className="text-base font-black">
                    {summaryModal.caloriesKcal} kcal
                  </p>
                </div>
              </div>

              {summaryModal.splits.length > 0 && (
                <div className="space-y-1.5">
                  <p className="text-xs font-bold uppercase text-[var(--text-secondary)]">
                    Splits kilométriques
                  </p>
                  {summaryModal.splits.map((s) => (
                    <div
                      key={s.kmNumber}
                      className="flex justify-between text-xs p-2 rounded-lg bg-[var(--bg-main)] tabular-nums"
                    >
                      <span className="font-bold text-[#4EE388]">
                        Km {s.kmNumber}
                      </span>
                      <span>{s.paceFormatted}</span>
                    </div>
                  ))}
                </div>
              )}

              <div className="space-y-2">
                {onShareCardioWithFriends && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        const c = summaryModal;
                        const meta = CARDIO_ACTIVITIES[c.activity];
                        const paceOrSpeed =
                          c.activity === 'velo_exterieur'
                            ? `${c.avgSpeedKmh} km/h`
                            : c.avgPaceFormatted;
                        setSummaryModal(null);
                        onShareCardioWithFriends({
                          postType: 'cardio',
                          title: `${meta.label} · ${c.distanceKm.toFixed(2)} km`,
                          summary: `${formatCardioDuration(c.durationSeconds, false)} · ${paceOrSpeed} · ${c.caloriesKcal} kcal`,
                          dateISO: c.dateISO,
                          openPhotoStudio: true,
                          metrics: {
                            distanceKm: c.distanceKm,
                            durationLabel: formatCardioDuration(
                              c.durationSeconds,
                              false
                            ),
                            paceOrSpeed,
                            routePoints: c.routePoints?.map((p) => ({
                              lat: p.lat,
                              lon: p.lon,
                            })),
                          },
                        });
                      }}
                      className="w-full py-3.5 rounded-xl bg-[#4EE388] text-black font-extrabold text-sm flex items-center justify-center gap-2 repzy-press cursor-pointer"
                    >
                      <Camera className="w-4 h-4" />
                      📸 Photo Finish avec parcours GPS &amp; stats
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        const c = summaryModal;
                        const meta = CARDIO_ACTIVITIES[c.activity];
                        const paceOrSpeed =
                          c.activity === 'velo_exterieur'
                            ? `${c.avgSpeedKmh} km/h`
                            : c.avgPaceFormatted;
                        setSummaryModal(null);
                        onShareCardioWithFriends({
                          postType: 'cardio',
                          title: `${meta.label} · ${c.distanceKm.toFixed(2)} km`,
                          summary: `${formatCardioDuration(c.durationSeconds, false)} · ${paceOrSpeed} · ${c.caloriesKcal} kcal`,
                          dateISO: c.dateISO,
                          metrics: {
                            distanceKm: c.distanceKm,
                            durationLabel: formatCardioDuration(
                              c.durationSeconds,
                              false
                            ),
                            paceOrSpeed,
                            routePoints: c.routePoints?.map((p) => ({
                              lat: p.lat,
                              lon: p.lon,
                            })),
                          },
                        });
                      }}
                      className="repzy-btn-secondary w-full py-3 text-sm flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <Share2 className="w-4 h-4 text-[var(--accent)]" />
                      Partager avec mes potes
                    </button>
                  </>
                )}

                <button
                  type="button"
                  onClick={() => setSummaryModal(null)}
                  className="repzy-btn-secondary w-full py-3 text-sm cursor-pointer"
                >
                  Parfait, fermer
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};

