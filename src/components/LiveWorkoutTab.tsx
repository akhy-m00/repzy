import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Award,
  Bell,
  Camera,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Disc,
  Dumbbell,
  Flag,
  Hourglass,
  Minus,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Share2,
  ShieldAlert,
  ShieldCheck,
  Timer,
  Trash2,
  TrendingUp,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  calculate1RMEpley,
  getTrainingRecommendations,
  suggestProgressiveOverload,
  type ProfilUtilisateur,
  type ZoneCorps,
} from '../lib/fitnessEngine';
import {
  calculatePlannedVsCompleted,
  evaluateWorkoutAntiCheat,
  type WorkoutAntiCheatEvaluation,
} from '../lib/weeklyReportEngine';
import type { JourProgramme } from '../lib/programGenerator';
import {
  getDefaultRepsForMorphology,
  PROGRAMMES_DEFAUT,
} from '../data/defaultWorkouts';
import {
  storageService,
  type ExerciceSeanceRecord,
  type SeanceEnregistree,
  type SeancePlanifiee,
  type SerieDeclaree,
} from '../services/storageService';
import { PlateCalculator } from './PlateCalculator';
import { ExerciseLabel } from './ExerciseLabel';
import { TermHint } from './TermHint';
import {
  FreeActivitiesSection,
  type FreeLoggedExercisePayload,
} from './FreeActivitiesSection';
import type { ShareDraftPayload } from './PartnersView';

interface LiveWorkoutTabProps {
  profile: ProfilUtilisateur;
  activePlannedSession?: SeancePlanifiee | null;
  activeProgramDay?: JourProgramme | null;
  onClearActivePlannedSession?: () => void;
  onClearActiveProgramDay?: () => void;
  onWorkoutSaved: () => Promise<void>;
  onShareWorkoutWithFriends?: (draft: ShareDraftPayload) => void;
}

interface ExerciceLiveState {
  exerciceId: string;
  nom: string;
  groupeMusculaire: string;
  zoneCorps: ZoneCorps;
  utiliseBarre: boolean;
  seriesPrevues: number;
  series: SerieDeclaree[];
}

interface SessionSummaryModalData {
  workoutId?: number;
  workout: SeanceEnregistree;
  personalRecords: Array<{ nom: string; new1RM: number; prev1RM: number }>;
  disciplinePct: number;
  plannedRepsTotal: number;
  completedRepsTotal: number;
  antiCheat: WorkoutAntiCheatEvaluation;
}

function isBarbellExerciseName(nom: string): boolean {
  const lower = nom.toLowerCase();
  return (
    lower.includes('barre') ||
    lower.includes('squat') ||
    lower.includes('soulevé') ||
    lower.includes('développé couché') ||
    lower.includes('hip thrust')
  );
}

function formatTimerMMSS(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function formatRestCompact(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  if (m === 0) return `${s}s`;
  return s === 0 ? `${m}m` : `${m}m${String(s).padStart(2, '0')}`;
}

function formatStopwatchHHMMSS(totalSeconds: number): string {
  const h = Math.floor(totalSeconds / 3600);
  const m = Math.floor((totalSeconds % 3600) / 60);
  const s = totalSeconds % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function formatHourFr(iso?: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
}

function playRestEndBeep(): void {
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
    osc.frequency.value = 880;
    gain.gain.value = 0.08;
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    setTimeout(() => {
      osc.stop();
      void ctx.close();
    }, 220);
  } catch {
    // Ignore audio context restrictions
  }
}

function triggerRestEndVibration(): void {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate([200, 100, 200]);
    }
  } catch {
    // Silent fallback when vibration API is unavailable
  }
}

type SessionClockMode = 'stopwatch' | 'countdown';

const SESSION_TIMER_PRESETS_MIN = [20, 30, 40, 45, 60] as const;

function formatMinutesLabel(minutes: number): string {
  if (minutes === 60) return '1h';
  if (minutes > 60 && minutes % 60 === 0) return `${minutes / 60}h`;
  return `${minutes} min`;
}

function formatDurationAuto(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  return safe >= 3600 ? formatStopwatchHHMMSS(safe) : formatTimerMMSS(safe);
}

function triggerSessionCountdownAlert(soundOn: boolean): void {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate([180, 90, 180, 90, 240]);
    }
  } catch {
    // Silent fallback
  }
  if (!soundOn) return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const beep = (startOffset: number, freq: number) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      gain.gain.value = 0.08;
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(ctx.currentTime + startOffset);
      osc.stop(ctx.currentTime + startOffset + 0.16);
    };
    beep(0, 784);
    beep(0.22, 1046.5);
    window.setTimeout(() => {
      try {
        void ctx.close();
      } catch {
        // Ignore close error
      }
    }, 600);
  } catch {
    // Ignore audio context restrictions
  }
}

export const LiveWorkoutTab: React.FC<LiveWorkoutTabProps> = ({
  profile,
  activePlannedSession,
  activeProgramDay,
  onClearActivePlannedSession,
  onClearActiveProgramDay,
  onWorkoutSaved,
  onShareWorkoutWithFriends,
}) => {
  const trainingRec = useMemo(
    () => getTrainingRecommendations(profile.morphologie),
    [profile.morphologie]
  );

  const [selectedProgrammeId, setSelectedProgrammeId] = useState<string>(() => {
    if (
      activePlannedSession &&
      PROGRAMMES_DEFAUT.some((p) => p.id === activePlannedSession.programmeId)
    ) {
      return activePlannedSession.programmeId;
    }
    return PROGRAMMES_DEFAUT[0].id;
  });

  const [exercices, setExercices] = useState<ExerciceLiveState[]>([]);
  // Mode d'entraînement : "Toutes les activités (Libre)" ou "Mon Programme"
  const [sessionSourceMode, setSessionSourceMode] = useState<'free' | 'program'>(
    () => (activePlannedSession || activeProgramDay ? 'program' : 'free')
  );
  // Exercices multi-muscles enregistrés aujourd'hui en mode Libre
  const [loggedFreeExercises, setLoggedFreeExercises] = useState<
    FreeLoggedExercisePayload[]
  >([]);
  const [showLoggedRecap, setShowLoggedRecap] = useState<boolean>(false);
  // Accordéon intelligent : 1 seul exercice déplié à la fois (par défaut le 1er)
  const [openExIndex, setOpenExIndex] = useState<number | null>(0);
  const [showRestPanel, setShowRestPanel] = useState<boolean>(false);

  // Horloge Totale de Séance (Chrono libre ou Minuteur par durée choisie) + Pause propre
  const [clockMode, setClockMode] = useState<SessionClockMode>('stopwatch');
  const [targetMinutes, setTargetMinutes] = useState<number>(45);
  const [sessionActive, setSessionActive] = useState<boolean>(
    Boolean(activePlannedSession || activeProgramDay)
  );
  const [sessionPaused, setSessionPaused] = useState<boolean>(false);
  const [startedAtMs, setStartedAtMs] = useState<number | null>(() =>
    activePlannedSession || activeProgramDay ? Date.now() : null
  );
  const [startedAtISO, setStartedAtISO] = useState<string | null>(() =>
    activePlannedSession || activeProgramDay ? new Date().toISOString() : null
  );
  const [elapsedSeconds, setElapsedSeconds] = useState<number>(0);
  const [countdownFinishedBanner, setCountdownFinishedBanner] =
    useState<boolean>(false);

  const accumulatedActiveMsRef = useRef<number>(0);
  const activeSegmentStartMsRef = useRef<number | null>(
    activePlannedSession || activeProgramDay ? Date.now() : null
  );
  const countdownAlertedRef = useRef<boolean>(false);
  const wakeLockSentinelRef = useRef<{ release: () => Promise<void> } | null>(
    null
  );

  const computeActiveElapsedSeconds = (nowMs = Date.now()): number => {
    try {
      const runningDelta =
        activeSegmentStartMsRef.current !== null
          ? Math.max(0, nowMs - activeSegmentStartMsRef.current)
          : 0;
      return Math.max(
        0,
        Math.floor((accumulatedActiveMsRef.current + runningDelta) / 1000)
      );
    } catch {
      return Math.max(0, elapsedSeconds);
    }
  };

  // Alerte sonore activable / désactivable
  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);
  const soundEnabledRef = useRef<boolean>(true);
  useEffect(() => {
    soundEnabledRef.current = soundEnabled;
  }, [soundEnabled]);

  // Calculateur de disques modal
  const [plateCalcTarget, setPlateCalcTarget] = useState<{
    exIndex: number;
    weightKg: number;
    nom: string;
  } | null>(null);

  // Modale Bilan de Fin de Séance
  const [summaryModal, setSummaryModal] =
    useState<SessionSummaryModalData | null>(null);

  // Modale de blocage strict Anti-triche (Chrono trop court)
  const [rejectedModal, setRejectedModal] = useState<{
    durationSeconds: number;
    minRealisticSeconds: number;
    totalReps: number;
    reason: string;
  } | null>(null);

  // Ajout rapide d'exercice personnalisé (lesté ou poids du corps 0 kg)
  const [showAddCustom, setShowAddCustom] = useState(false);
  const [customNom, setCustomNom] = useState('');
  const [customZone, setCustomZone] = useState<ZoneCorps>('haut');
  const [customCharge, setCustomCharge] = useState(0);
  const [customReps, setCustomReps] = useState(12);
  const [customSeriesCount, setCustomSeriesCount] = useState(4);

  // Chronomètre de repos indépendant
  const [restSecondsLeft, setRestSecondsLeft] = useState<number>(
    trainingRec.reposSecondes
  );
  const [restDuration, setRestDuration] = useState<number>(
    trainingRec.reposSecondes
  );
  const [timerRunning, setTimerRunning] = useState<boolean>(false);
  const timerRef = useRef<number | null>(null);

  // ==========================================================================
  // SCREEN WAKE LOCK API (Écran toujours allumé en séance)
  // ==========================================================================
  useEffect(() => {
    const requestWakeLock = async () => {
      try {
        const nav = navigator as Navigator & {
          wakeLock?: {
            request: (
              type: 'screen'
            ) => Promise<{
              release: () => Promise<void>;
              addEventListener?: (ev: string, fn: () => void) => void;
            }>;
          };
        };
        if (!nav.wakeLock) return;
        const sentinel = await nav.wakeLock.request('screen');
        wakeLockSentinelRef.current = sentinel;
      } catch {
        // Ignore wake lock errors
      }
    };

    const releaseWakeLock = async () => {
      try {
        if (wakeLockSentinelRef.current) {
          await wakeLockSentinelRef.current.release();
          wakeLockSentinelRef.current = null;
        }
      } catch {
        // Ignore release errors
      }
    };

    if (sessionActive) {
      void requestWakeLock();
    } else {
      void releaseWakeLock();
    }

    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible' && sessionActive) {
        void requestWakeLock();
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);

    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
      void releaseWakeLock();
    };
  }, [sessionActive]);

  // Synchronise le démarrage si lancé depuis le Calendrier ou Mon Programme Adapté
  useEffect(() => {
    if (activePlannedSession || activeProgramDay) {
      setSessionSourceMode('program');
      if (
        activePlannedSession &&
        PROGRAMMES_DEFAUT.some((p) => p.id === activePlannedSession.programmeId)
      ) {
        setSelectedProgrammeId(activePlannedSession.programmeId);
      }
      if (!sessionActive) {
        const now = Date.now();
        accumulatedActiveMsRef.current = 0;
        activeSegmentStartMsRef.current = now;
        countdownAlertedRef.current = false;
        setCountdownFinishedBanner(false);
        setSessionPaused(false);
        setSessionActive(true);
        setStartedAtMs(now);
        setStartedAtISO(new Date(now).toISOString());
        setElapsedSeconds(0);
      }
    }
  }, [activePlannedSession, activeProgramDay, sessionActive]);

  // Synchronise l'Horloge Totale de Séance (exacte hors pause, même après mise en veille)
  useEffect(() => {
    if (!sessionActive || sessionPaused) return;

    const syncElapsed = () => {
      try {
        const nextElapsed = computeActiveElapsedSeconds(Date.now());
        setElapsedSeconds(nextElapsed);

        if (
          clockMode === 'countdown' &&
          nextElapsed >= targetMinutes * 60 &&
          !countdownAlertedRef.current
        ) {
          countdownAlertedRef.current = true;
          setCountdownFinishedBanner(true);
          triggerSessionCountdownAlert(soundEnabledRef.current);
        }
      } catch {
        // Silent timer protection
      }
    };
    syncElapsed();

    const interval = window.setInterval(syncElapsed, 1000);
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        syncElapsed();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [sessionActive, sessionPaused, clockMode, targetMinutes]);

  // Synchronise le temps de repos par défaut avec la morphologie
  useEffect(() => {
    setRestDuration(trainingRec.reposSecondes);
    if (!timerRunning) {
      setRestSecondsLeft(trainingRec.reposSecondes);
    }
  }, [trainingRec.reposSecondes, timerRunning]);

  // Charge soit la séance issue de "Mon Programme Adapté", soit le programme sélectionné
  useEffect(() => {
    let active = true;
    const loadExercises = async () => {
      if (activeProgramDay) {
        const loaded: ExerciceLiveState[] = await Promise.all(
          activeProgramDay.exercices.map(async (ex) => {
            const recommendedLoad =
              ex.chargeInitialeKg === 0
                ? 0
                : await storageService.getRecommendedLoadForExercise(
                    ex.id,
                    ex.chargeInitialeKg
                  );
            const series: SerieDeclaree[] = Array.from(
              { length: ex.series },
              () => ({
                repsPrevues: ex.repsCible,
                repsRealisees: ex.repsCible,
                chargeKg: recommendedLoad,
                validee: false,
                plannedReps: ex.repsCible,
                plannedWeight: recommendedLoad,
                completedReps: ex.repsCible,
                completedWeight: recommendedLoad,
              })
            );
            return {
              exerciceId: ex.id,
              nom: ex.nom,
              groupeMusculaire: `${ex.groupeMusculaire} · ${ex.consigneTempo}`,
              zoneCorps: ex.zoneCorps,
              utiliseBarre: ex.utiliseBarre,
              seriesPrevues: ex.series,
              series,
            };
          })
        );
        if (active) setExercices(loaded);
        return;
      }

      const prog =
        PROGRAMMES_DEFAUT.find((p) => p.id === selectedProgrammeId) ??
        PROGRAMMES_DEFAUT[0];
      const defaultReps = getDefaultRepsForMorphology(profile.morphologie);

      const loaded: ExerciceLiveState[] = await Promise.all(
        prog.exercices.map(async (ex) => {
          const recommendedLoad =
            await storageService.getRecommendedLoadForExercise(
              ex.id,
              ex.chargeInitialeKg
            );
          const series: SerieDeclaree[] = Array.from(
            { length: ex.seriesPrevues },
            () => ({
              repsPrevues: defaultReps,
              repsRealisees: defaultReps,
              chargeKg: recommendedLoad,
              validee: false,
              plannedReps: defaultReps,
              plannedWeight: recommendedLoad,
              completedReps: defaultReps,
              completedWeight: recommendedLoad,
            })
          );
          return {
            exerciceId: ex.id,
            nom: ex.nom,
            groupeMusculaire: ex.groupeMusculaire,
            zoneCorps: ex.zoneCorps,
            utiliseBarre: isBarbellExerciseName(ex.nom),
            seriesPrevues: ex.seriesPrevues,
            series,
          };
        })
      );

      if (active) {
        setExercices(loaded);
      }
    };
    void loadExercises();
    return () => {
      active = false;
    };
  }, [selectedProgrammeId, profile.morphologie, activeProgramDay]);

  // Boucle du chronomètre de repos avec vibration + bip discret à 00:00
  useEffect(() => {
    if (!timerRunning) {
      if (timerRef.current) window.clearInterval(timerRef.current);
      return;
    }

    timerRef.current = window.setInterval(() => {
      setRestSecondsLeft((prev) => {
        if (prev <= 1) {
          setTimerRunning(false);
          triggerRestEndVibration();
          if (soundEnabledRef.current) {
            playRestEndBeep();
          }
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current);
    };
  }, [timerRunning]);

  const handleStartSession = () => {
    const now = Date.now();
    accumulatedActiveMsRef.current = 0;
    activeSegmentStartMsRef.current = now;
    countdownAlertedRef.current = false;
    setCountdownFinishedBanner(false);
    setSessionPaused(false);
    setSessionActive(true);
    setStartedAtMs(now);
    setStartedAtISO(new Date(now).toISOString());
    setElapsedSeconds(0);
  };

  const handleTogglePauseSession = () => {
    if (!sessionActive) return;
    try {
      const now = Date.now();
      if (!sessionPaused) {
        if (activeSegmentStartMsRef.current !== null) {
          accumulatedActiveMsRef.current += Math.max(
            0,
            now - activeSegmentStartMsRef.current
          );
          activeSegmentStartMsRef.current = null;
        }
        setElapsedSeconds(computeActiveElapsedSeconds(now));
        setSessionPaused(true);
      } else {
        activeSegmentStartMsRef.current = now;
        setSessionPaused(false);
      }
    } catch {
      // Silent pause/resume protection
    }
  };

  const resetSessionClock = () => {
    accumulatedActiveMsRef.current = 0;
    activeSegmentStartMsRef.current = null;
    countdownAlertedRef.current = false;
    setCountdownFinishedBanner(false);
    setSessionPaused(false);
    setSessionActive(false);
    setTimerRunning(false);
    setStartedAtMs(null);
    setStartedAtISO(null);
    setElapsedSeconds(0);
  };

  const startRestTimer = (seconds = restDuration) => {
    setRestDuration(seconds);
    setRestSecondsLeft(seconds);
    setTimerRunning(true);
  };

  const applyWeightToExercise = (exIndex: number, weightKg: number) => {
    const safeW = Math.max(0, Math.round(weightKg * 10) / 10);
    setExercices((prev) =>
      prev.map((ex, i) => {
        if (i !== exIndex) return ex;
        return {
          ...ex,
          series: ex.series.map((s) => ({
            ...s,
            plannedWeight: safeW,
            completedWeight: safeW,
            chargeKg: safeW,
          })),
        };
      })
    );
  };

  const applyRepsToExercise = (exIndex: number, reps: number) => {
    const safeReps = Math.max(1, Math.min(300, Math.round(reps)));
    setExercices((prev) =>
      prev.map((ex, i) => {
        if (i !== exIndex) return ex;
        return {
          ...ex,
          series: ex.series.map((s) => ({
            ...s,
            plannedReps: safeReps,
            completedReps: safeReps,
            repsPrevues: safeReps,
            repsRealisees: safeReps,
          })),
        };
      })
    );
  };

  const setExerciseSetsCount = (exIndex: number, nextCount: number) => {
    const safeCount = Math.max(1, Math.min(20, Math.round(nextCount)));
    setExercices((prev) =>
      prev.map((ex, i) => {
        if (i !== exIndex) return ex;
        const ref = ex.series[0] ?? {
          repsPrevues: 10,
          repsRealisees: 10,
          chargeKg: 0,
          validee: false,
          plannedReps: 10,
          plannedWeight: 0,
          completedReps: 10,
          completedWeight: 0,
        };
        const nextSeries = Array.from({ length: safeCount }, (_, idx) =>
          ex.series[idx] ? { ...ex.series[idx] } : { ...ref }
        );
        return {
          ...ex,
          seriesPrevues: safeCount,
          series: nextSeries,
        };
      })
    );
  };

  const toggleValidateWholeExercise = (exIndex: number) => {
    const currentEx = exercices[exIndex];
    if (!currentEx) return;
    const isCurrentlyValidated =
      currentEx.series.length > 0 && currentEx.series.every((s) => s.validee);
    const nextValid = !isCurrentlyValidated;

    if (nextValid && !sessionActive) {
      handleStartSession();
    } else if (nextValid && sessionPaused) {
      handleTogglePauseSession();
    }

    setExercices((prev) =>
      prev.map((ex, i) => {
        if (i !== exIndex) return ex;
        return {
          ...ex,
          series: ex.series.map((s) => ({ ...s, validee: nextValid })),
        };
      })
    );

    if (nextValid) {
      startRestTimer(trainingRec.reposSecondes);
      const nextIdx = exercices.findIndex(
        (ex, idx) => idx > exIndex && !ex.series.every((s) => s.validee)
      );
      const fallbackIdx = exercices.findIndex(
        (ex, idx) => idx !== exIndex && !ex.series.every((s) => s.validee)
      );
      setOpenExIndex(
        nextIdx !== -1 ? nextIdx : fallbackIdx !== -1 ? fallbackIdx : null
      );
    }
  };

  const handleAddCustomExercise = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customNom.trim()) return;
    const id = `custom-${Date.now()}`;
    const count = Math.max(1, Math.min(10, customSeriesCount));
    const reps = Math.max(1, customReps);
    const weight = Math.max(0, customCharge);

    setExercices((prev) => [
      ...prev,
      {
        exerciceId: id,
        nom: customNom.trim(),
        groupeMusculaire:
          weight === 0
            ? 'Poids du corps'
            : customZone === 'haut'
              ? 'Haut du corps'
              : 'Bas du corps',
        zoneCorps: customZone,
        utiliseBarre: isBarbellExerciseName(customNom),
        seriesPrevues: count,
        series: Array.from({ length: count }, () => ({
          repsPrevues: reps,
          repsRealisees: reps,
          chargeKg: weight,
          validee: false,
          plannedReps: reps,
          plannedWeight: weight,
          completedReps: reps,
          completedWeight: weight,
        })),
      },
    ]);
    setCustomNom('');
    setShowAddCustom(false);
  };

  const handleRecordFreeExercise = (payload: FreeLoggedExercisePayload) => {
    if (!sessionActive) {
      handleStartSession();
    } else if (sessionPaused) {
      handleTogglePauseSession();
    }
    setLoggedFreeExercises((prev) => [...prev, payload]);
    startRestTimer(trainingRec.reposSecondes);
  };

  const handleRemoveFreeExercise = (idx: number) => {
    setLoggedFreeExercises((prev) => prev.filter((_, i) => i !== idx));
  };

  const allSeries = useMemo(
    () => [
      ...loggedFreeExercises.flatMap((ex) => ex.series),
      ...exercices.flatMap((ex) => ex.series),
    ],
    [loggedFreeExercises, exercices]
  );
  const completedSeriesCount = useMemo(
    () => allSeries.filter((s) => s.validee).length,
    [allSeries]
  );
  const loggedExercisesCount = useMemo(() => {
    const programDoneExCount = exercices.filter((ex) =>
      ex.series.some((s) => s.validee)
    ).length;
    return loggedFreeExercises.length + programDoneExCount;
  }, [loggedFreeExercises, exercices]);

  const workedMusclesToday = useMemo(() => {
    const set = new Set<string>();
    for (const ex of loggedFreeExercises) {
      set.add(ex.groupeMusculaire);
    }
    for (const ex of exercices) {
      if (ex.series.some((s) => s.validee)) {
        set.add(ex.groupeMusculaire);
      }
    }
    return set;
  }, [loggedFreeExercises, exercices]);

  const loggedExerciseIdsToday = useMemo(
    () => new Set(loggedFreeExercises.map((ex) => ex.exerciceId)),
    [loggedFreeExercises]
  );

  const volumeTotalKg = useMemo(() => {
    const allEx = [...loggedFreeExercises, ...exercices];
    return Math.round(
      allEx.reduce(
        (sum, ex) =>
          sum +
          ex.series.reduce(
            (sAcc, s) =>
              sAcc + (s.validee ? s.completedWeight * s.completedReps : 0),
            0
          ),
        0
      )
    );
  }, [loggedFreeExercises, exercices]);

  const totalBodyweightReps = useMemo(() => {
    const allEx = [...loggedFreeExercises, ...exercices];
    return allEx.reduce(
      (sum, ex) =>
        sum +
        ex.series.reduce(
          (sAcc, s) =>
            sAcc + (s.validee && s.completedWeight === 0 ? s.completedReps : 0),
          0
        ),
      0
    );
  }, [loggedFreeExercises, exercices]);

  const totalCompletedReps = useMemo(() => {
    const allEx = [...loggedFreeExercises, ...exercices];
    return allEx.reduce(
      (sum, ex) =>
        sum +
        ex.series.reduce(
          (sAcc, s) => sAcc + (s.validee ? s.completedReps : 0),
          0
        ),
      0
    );
  }, [loggedFreeExercises, exercices]);

  const handleFinishSession = async () => {
    const prog =
      PROGRAMMES_DEFAUT.find((p) => p.id === selectedProgrammeId) ??
      PROGRAMMES_DEFAUT[0];

    const prevBest1RMMap = await storageService.getBest1RMMap();
    const personalRecords: Array<{
      nom: string;
      new1RM: number;
      prev1RM: number;
    }> = [];

    const programValidatedExercises = exercices.filter((ex) =>
      ex.series.some((s) => s.validee)
    );
    const combinedSource: Array<{
      exerciceId: string;
      nom: string;
      groupeMusculaire: string;
      zoneCorps: ZoneCorps;
      seriesPrevues: number;
      series: SerieDeclaree[];
    }> = [...loggedFreeExercises, ...programValidatedExercises];

    const records: ExerciceSeanceRecord[] = combinedSource.map((ex) => {
      const validSeries = ex.series.filter((s) => s.validee);
      const chargeRef =
        validSeries.length > 0
          ? Math.max(...validSeries.map((s) => s.completedWeight))
          : ex.series[0]?.plannedWeight ?? 0;

      const meilleur1RM = validSeries.reduce(
        (best, s) =>
          Math.max(best, calculate1RMEpley(s.completedWeight, s.completedReps)),
        0
      );

      const key = ex.nom.trim().toLowerCase();
      const prev1RM = prevBest1RMMap[key] ?? 0;
      if (meilleur1RM > 0 && meilleur1RM > prev1RM) {
        personalRecords.push({ nom: ex.nom, new1RM: meilleur1RM, prev1RM });
      }

      const surcharge = suggestProgressiveOverload(
        chargeRef,
        ex.seriesPrevues,
        ex.series,
        ex.zoneCorps
      );

      const exDiscipline = calculatePlannedVsCompleted(ex.series);

      return {
        exerciceId: ex.exerciceId,
        nom: ex.nom,
        groupeMusculaire: ex.groupeMusculaire,
        zoneCorps: ex.zoneCorps,
        seriesPrevues: ex.seriesPrevues,
        series: ex.series,
        meilleur1RM,
        surchargeSuggereeKg: surcharge.prochaineChargeKg,
        disciplineRatePct: exDiscipline.disciplineRatePct,
      };
    });

    const musclesWorked = Array.from(
      new Set(records.map((r) => r.groupeMusculaire).filter(Boolean))
    );

    const endedAtDate = new Date();
    const endedAtISO = endedAtDate.toISOString();
    const actualStartMs = startedAtMs ?? endedAtDate.getTime() - 60_000;
    const actualStartISO = startedAtISO ?? new Date(actualStartMs).toISOString();
    const measuredActiveSeconds = computeActiveElapsedSeconds(
      endedAtDate.getTime()
    );
    const durationSeconds = Math.max(
      1,
      measuredActiveSeconds > 0
        ? measuredActiveSeconds
        : Math.floor((endedAtDate.getTime() - actualStartMs) / 1000)
    );
    const dureeMinutes = Math.max(1, Math.round(durationSeconds / 60));

    const overallDiscipline = calculatePlannedVsCompleted(
      records.flatMap((r) => r.series)
    );
    const antiCheat = evaluateWorkoutAntiCheat({
      durationSeconds,
      totalReps: overallDiscipline.completedRepsTotal,
      exercisesCount: records.length,
      hasPhotoFinish: false,
    });

    // Blocage strict : si le chrono est irréaliste, on n'enregistre rien et on bloque la validation
    if (!antiCheat.isRealisticDuration) {
      setRejectedModal({
        durationSeconds,
        minRealisticSeconds: antiCheat.minRealisticSeconds,
        totalReps: overallDiscipline.completedRepsTotal,
        reason:
          antiCheat.reason ??
          'Temps écoulé trop court pour le nombre de répétitions déclarées.',
      });
      return;
    }

    const isFreeSession = loggedFreeExercises.length > 0 && !activeProgramDay;
    const resolvedProgrammeNom = isFreeSession
      ? musclesWorked.length > 0
        ? `Séance Libre · ${musclesWorked.slice(0, 3).join(' + ')}`
        : 'Séance Libre'
      : activeProgramDay?.titre ??
        activePlannedSession?.programmeNom ??
        prog.nom;

    const payload: Omit<SeanceEnregistree, 'id'> = {
      dateISO: endedAtISO.slice(0, 10),
      horodatageISO: endedAtISO,
      startedAt: actualStartISO,
      endedAt: endedAtISO,
      durationSeconds,
      dureeMinutes,
      programmeId: isFreeSession
        ? 'seance-libre'
        : activeProgramDay?.seanceId ??
          activePlannedSession?.programmeId ??
          prog.id,
      programmeNom: resolvedProgrammeNom,
      volumeTotalKg,
      totalBodyweightReps,
      totalReps: overallDiscipline.completedRepsTotal,
      hasPhotoFinish: false,
      antiCheatStatus: antiCheat.status,
      pointsMultiplier: antiCheat.pointsMultiplier,
      disciplineRatePct: overallDiscipline.disciplineRatePct,
      plannedSessionId: activePlannedSession?.id,
      musclesWorked,
      exercices: records,
    };

    let savedWorkoutId: number | undefined;
    try {
      savedWorkoutId = await storageService.saveWorkout(payload);
    } catch {
      // Fallback mémoire silencieux si IndexedDB est bloqué (ex: navigation privée restrictive)
    }
    try {
      await onWorkoutSaved();
    } catch {
      // Ignore refresh error
    }

    resetSessionClock();
    setLoggedFreeExercises([]);
    setShowLoggedRecap(false);
    onClearActivePlannedSession?.();
    onClearActiveProgramDay?.();

    setSummaryModal({
      workoutId: savedWorkoutId,
      workout: { ...payload, id: savedWorkoutId },
      personalRecords,
      disciplinePct: overallDiscipline.disciplineRatePct,
      plannedRepsTotal: overallDiscipline.plannedRepsTotal,
      completedRepsTotal: overallDiscipline.completedRepsTotal,
      antiCheat,
    });
  };

  const handleCancelRejectedSession = () => {
    setRejectedModal(null);
    resetSessionClock();
    setLoggedFreeExercises([]);
    setShowLoggedRecap(false);
    setExercices((prev) =>
      prev.map((ex) => ({
        ...ex,
        series: ex.series.map((s) => ({ ...s, validee: false })),
      }))
    );
    onClearActivePlannedSession?.();
    onClearActiveProgramDay?.();
  };

  const timerPct =
    restDuration > 0 ? Math.round((restSecondsLeft / restDuration) * 100) : 0;

  const targetTotalSeconds = targetMinutes * 60;
  const countdownRemainingSeconds = Math.max(
    0,
    targetTotalSeconds - elapsedSeconds
  );
  const countdownOvertimeSeconds = Math.max(
    0,
    elapsedSeconds - targetTotalSeconds
  );
  const countdownProgressPct =
    targetTotalSeconds > 0
      ? Math.min(100, Math.round((elapsedSeconds / targetTotalSeconds) * 100))
      : 0;

  return (
    <div className="space-y-3.5">
      {/* ====================================================================
       * BARRE D'HORLOGE GLOBALE PERSISTANTE (STICKY PENDANT TOUTE LA SÉANCE)
       * ==================================================================== */}
      {(sessionActive || timerRunning) && (
        <div className="sticky top-0 z-30 -mx-4 bg-[#080808]/95 backdrop-blur-md border-b border-[var(--border-subtle)] shadow-lg">
          {sessionActive && (
            <div className="px-4 py-2.5 space-y-2 relative">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5 tabular-nums">
                    <span
                      className={`w-2 h-2 rounded-full shrink-0 ${
                        sessionPaused
                          ? 'bg-amber-400'
                          : 'bg-[#4EE388] repzy-pulse-glow'
                      }`}
                    />
                    {clockMode === 'countdown' ? (
                      <>
                        <span
                          className={`text-lg font-black tracking-tight ${
                            countdownRemainingSeconds === 0
                              ? 'text-[#4EE388]'
                              : 'text-white'
                          }`}
                        >
                          {formatDurationAuto(countdownRemainingSeconds)}
                        </span>
                        {countdownOvertimeSeconds > 0 ? (
                          <span className="text-[11px] font-extrabold text-amber-400">
                            +{formatDurationAuto(countdownOvertimeSeconds)}
                          </span>
                        ) : null}
                        <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-[#121212] border border-[#1C1C1C] text-[#A1A1A1]">
                          Écoulé {formatDurationAuto(elapsedSeconds)}
                        </span>
                      </>
                    ) : (
                      <span className="text-lg font-black tracking-tight text-white">
                        {formatStopwatchHHMMSS(elapsedSeconds)}
                      </span>
                    )}
                    <span
                      className={`text-[10px] font-extrabold uppercase tracking-wide ${
                        sessionPaused ? 'text-amber-400' : 'text-[#4EE388]'
                      }`}
                    >
                      {sessionPaused ? 'En pause' : 'En cours'}
                    </span>
                  </div>

                  <p className="text-[11px] text-[#A1A1A1] tabular-nums truncate mt-0.5">
                    <strong className="text-white">
                      {loggedExercisesCount} exo
                      {loggedExercisesCount > 1 ? 's' : ''}
                    </strong>{' '}
                    •{' '}
                    <strong className="text-[#4EE388]">
                      {totalCompletedReps} reps
                    </strong>{' '}
                    • {completedSeriesCount} sér.
                  </p>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => setShowRestPanel((v) => !v)}
                    aria-label="Minuteur de repos"
                    className="min-h-9 px-2 rounded-xl bg-[#121212] border border-[#1C1C1C] text-[11px] font-bold text-white inline-flex items-center gap-1 tabular-nums cursor-pointer"
                  >
                    <Timer className="w-3.5 h-3.5 text-[#4EE388]" />
                    {formatRestCompact(restSecondsLeft)}
                  </button>

                  <button
                    type="button"
                    onClick={handleTogglePauseSession}
                    aria-label={
                      sessionPaused
                        ? 'Reprendre l’horloge de séance'
                        : 'Mettre en pause l’horloge de séance'
                    }
                    className={`min-h-9 px-2.5 rounded-xl border text-[11px] font-extrabold inline-flex items-center gap-1 cursor-pointer transition ${
                      sessionPaused
                        ? 'bg-amber-500/15 border-amber-400/50 text-amber-300'
                        : 'bg-[#121212] border-[#1C1C1C] text-white hover:border-[#4EE388]/50'
                    }`}
                  >
                    {sessionPaused ? (
                      <>
                        <Play className="w-3.5 h-3.5 fill-current" />
                        Reprendre
                      </>
                    ) : (
                      <>
                        <Pause className="w-3.5 h-3.5" />
                        Pause
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={handleFinishSession}
                    disabled={completedSeriesCount === 0}
                    className="min-h-9 px-3 rounded-xl bg-[#4EE388] text-black text-[11px] font-black inline-flex items-center gap-1 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed repzy-press"
                  >
                    <Flag className="w-3.5 h-3.5" />
                    Fin séance totale
                  </button>
                </div>
              </div>

              {/* Alerte discrète lorsque le minuteur atteint 00:00 */}
              {countdownFinishedBanner && clockMode === 'countdown' && (
                <div
                  role="status"
                  aria-live="polite"
                  className="px-2.5 py-1.5 rounded-xl bg-[#4EE388]/15 border border-[#4EE388]/40 flex items-center justify-between gap-2 text-[11px] font-bold text-[#4EE388]"
                >
                  <span className="flex items-center gap-1.5 min-w-0">
                    <Bell className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">
                      Durée cible atteinte (00:00) · Le chrono réel continue.
                    </span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setCountdownFinishedBanner(false)}
                    aria-label="Fermer la notification de minuteur"
                    className="p-0.5 text-[#4EE388] hover:text-white cursor-pointer shrink-0"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              {clockMode === 'countdown' && (
                <div className="absolute bottom-0 left-0 right-0 h-[2px] bg-[#1C1C1C]">
                  <div
                    className="h-full bg-[#4EE388] transition-all duration-500"
                    style={{ width: `${countdownProgressPct}%` }}
                  />
                </div>
              )}
            </div>
          )}

          {/* Micro-pilule de repos discrète (empilée proprement sous l'horloge) */}
          {timerRunning && (
            <div
              role="status"
              aria-live="polite"
              className="px-4 h-9 bg-[#0D0D0D] border-t border-[#1C1C1C] flex items-center justify-between gap-2 relative"
            >
              <div className="flex items-center gap-2 text-xs font-extrabold tabular-nums">
                <span className="w-2 h-2 rounded-full bg-[#4EE388] animate-pulse shrink-0" />
                <span className="text-[#4EE388]">
                  Repos : {formatTimerMMSS(restSecondsLeft)}
                </span>
              </div>

              <button
                type="button"
                onClick={() => {
                  setTimerRunning(false);
                  setRestSecondsLeft(trainingRec.reposSecondes);
                  setRestDuration(trainingRec.reposSecondes);
                }}
                className="px-2.5 py-1 rounded-lg bg-[#121212] border border-[#1C1C1C] text-[11px] font-bold text-white hover:border-[#4EE388] transition cursor-pointer"
              >
                Passer
              </button>

              <div className="absolute bottom-0 left-0 right-0 h-[2px] bg-[#1C1C1C]">
                <div
                  className="h-full bg-[#4EE388] transition-all duration-300"
                  style={{ width: `${timerPct}%` }}
                />
              </div>
            </div>
          )}
        </div>
      )}

      {/* ====================================================================
       * CONFIGURATION AVANT DÉMARRAGE : HORLOGE TOTALE DE SÉANCE
       * ==================================================================== */}
      {!sessionActive && (
        <section className="repzy-card p-3.5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <Clock className="w-4 h-4 text-[var(--accent)] shrink-0" />
              <h2 className="text-xs font-extrabold uppercase tracking-wider text-[var(--text-primary)] truncate">
                Horloge Totale de Séance
              </h2>
            </div>

            <button
              type="button"
              onClick={() => setShowRestPanel((v) => !v)}
              aria-label="Minuteur de repos"
              className="repzy-btn-secondary min-h-8 px-2.5 text-[11px] inline-flex items-center gap-1 tabular-nums cursor-pointer shrink-0"
            >
              <Timer className="w-3.5 h-3.5 text-[var(--accent)]" />
              Repos {formatRestCompact(restSecondsLeft)}
            </button>
          </div>

          {/* Sélecteur compact Chrono libre | Durée choisie */}
          <div
            role="tablist"
            aria-label="Mode de l’horloge totale"
            className="grid grid-cols-2 p-1 rounded-xl bg-[var(--bg-main)] border border-[var(--border-subtle)]"
          >
            <button
              type="button"
              role="tab"
              aria-selected={clockMode === 'stopwatch'}
              onClick={() => setClockMode('stopwatch')}
              className={`min-h-9 px-2 rounded-lg text-xs font-extrabold inline-flex items-center justify-center gap-1.5 transition cursor-pointer ${
                clockMode === 'stopwatch'
                  ? 'bg-[var(--bg-elevated)] text-[var(--accent)] border border-[var(--border-subtle)]'
                  : 'text-[var(--text-secondary)]'
              }`}
            >
              <Clock className="w-3.5 h-3.5" />
              Chrono libre
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={clockMode === 'countdown'}
              onClick={() => setClockMode('countdown')}
              className={`min-h-9 px-2 rounded-lg text-xs font-extrabold inline-flex items-center justify-center gap-1.5 transition cursor-pointer ${
                clockMode === 'countdown'
                  ? 'bg-[var(--bg-elevated)] text-[var(--accent)] border border-[var(--border-subtle)]'
                  : 'text-[var(--text-secondary)]'
              }`}
            >
              <Hourglass className="w-3.5 h-3.5" />
              Durée choisie
            </button>
          </div>

          {clockMode === 'stopwatch' ? (
            <div className="flex flex-wrap items-center justify-between gap-2.5 pt-0.5">
              <div className="min-w-0">
                <p className="text-xl font-black tracking-tight tabular-nums">
                  00:00:00
                </p>
                <p className="text-[11px] text-[var(--text-secondary)]">
                  Compte ton temps réel jusqu’à « Fin séance totale »
                </p>
              </div>
              <button
                type="button"
                onClick={handleStartSession}
                className="repzy-btn-primary min-h-10 px-4 text-xs inline-flex items-center gap-1.5 cursor-pointer shrink-0"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                Démarrer la séance
              </button>
            </div>
          ) : (
            <div className="space-y-2.5">
              {/* Raccourcis rapides : 20, 30, 40, 45 min, 1h */}
              <div className="flex flex-wrap gap-1.5">
                {SESSION_TIMER_PRESETS_MIN.map((mins) => {
                  const selected = targetMinutes === mins;
                  return (
                    <button
                      key={mins}
                      type="button"
                      onClick={() => setTargetMinutes(mins)}
                      className={`px-3 min-h-8 rounded-lg text-xs font-extrabold border transition tabular-nums cursor-pointer ${
                        selected
                          ? 'bg-[var(--accent)] text-[var(--accent-fg)] border-[var(--accent)]'
                          : 'bg-[var(--bg-main)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:border-[var(--accent)]/50'
                      }`}
                    >
                      {formatMinutesLabel(mins)}
                    </button>
                  );
                })}
              </div>

              {/* Ajusteur personnalisé (- / + par paliers de 5 min) + bouton Démarrer */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="inline-flex items-center gap-1.5 p-1 rounded-xl bg-[var(--bg-main)] border border-[var(--border-subtle)] tabular-nums">
                  <button
                    type="button"
                    onClick={() =>
                      setTargetMinutes((m) => Math.max(5, m - 5))
                    }
                    aria-label="Retirer 5 minutes"
                    className="w-8 h-8 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-subtle)] flex items-center justify-center cursor-pointer repzy-press"
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                  <span className="min-w-[64px] text-center text-sm font-black text-[var(--accent)]">
                    {formatMinutesLabel(targetMinutes)}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setTargetMinutes((m) => Math.min(180, m + 5))
                    }
                    aria-label="Ajouter 5 minutes"
                    className="w-8 h-8 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-subtle)] flex items-center justify-center cursor-pointer repzy-press"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={handleStartSession}
                  className="repzy-btn-primary min-h-10 px-4 text-xs inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                >
                  <Play className="w-3.5 h-3.5 fill-current" />
                  Démarrer ({formatMinutesLabel(targetMinutes)})
                </button>
              </div>
            </div>
          )}
        </section>
      )}

      {/* ====================================================================
       * RÉCAPITULATIF DÉPLIABLE & PANNEAU MINUTEUR DE REPOS
       * ==================================================================== */}
      {(loggedFreeExercises.length > 0 || showRestPanel) && (
        <section className="repzy-card p-3.5 space-y-3">
          {/* Récapitulatif dépliable des exercices déjà validés aujourd'hui */}
          {loggedFreeExercises.length > 0 && (
            <div className="space-y-2">
              <button
                type="button"
                onClick={() => setShowLoggedRecap((v) => !v)}
                className="w-full flex items-center justify-between text-xs font-bold text-[var(--accent)] cursor-pointer"
              >
                <span>
                  Voir les {loggedFreeExercises.length} exercice
                  {loggedFreeExercises.length > 1 ? 's' : ''} validé
                  {loggedFreeExercises.length > 1 ? 's' : ''} aujourd’hui (
                  {Array.from(workedMusclesToday).join(' + ')})
                </span>
                {showLoggedRecap ? (
                  <ChevronUp className="w-4 h-4 shrink-0" />
                ) : (
                  <ChevronDown className="w-4 h-4 shrink-0" />
                )}
              </button>

              {showLoggedRecap && (
                <div className="space-y-1.5">
                  {loggedFreeExercises.map((item, idx) => (
                    <div
                      key={`${item.exerciceId}-${idx}`}
                      className="px-2.5 py-2 rounded-xl bg-[var(--bg-main)] border border-[var(--border-subtle)] flex items-center justify-between gap-2 text-xs tabular-nums"
                    >
                      <div className="min-w-0">
                        <p className="font-bold truncate">{item.nom}</p>
                        <p className="text-[10px] text-[var(--text-secondary)]">
                          {item.groupeMusculaire} · {item.series.length} séries
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleRemoveFreeExercise(idx)}
                        aria-label={`Retirer ${item.nom}`}
                        className="text-[var(--text-muted)] hover:text-[var(--danger)] p-1 cursor-pointer shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Panneau Minuteur de repos compact (dépliable à la demande, défilement naturel) */}
          {showRestPanel && (
            <div
              className={`space-y-2 ${
                loggedFreeExercises.length > 0
                  ? 'pt-2.5 border-t border-[var(--border-subtle)]'
                  : ''
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-[var(--text-secondary)] tabular-nums">
                  Minuteur repos ({profile.morphologie}) :{' '}
                  <strong className="text-[var(--text-primary)]">
                    {formatTimerMMSS(restSecondsLeft)}
                  </strong>
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      if (timerRunning) {
                        setTimerRunning(false);
                      } else {
                        startRestTimer(
                          restSecondsLeft > 0
                            ? restSecondsLeft
                            : trainingRec.reposSecondes
                        );
                      }
                    }}
                    className="repzy-btn-primary px-3 py-1.5 text-xs cursor-pointer"
                  >
                    {timerRunning ? 'Pause' : 'Go'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setTimerRunning(false);
                      setRestSecondsLeft(trainingRec.reposSecondes);
                      setRestDuration(trainingRec.reposSecondes);
                    }}
                    aria-label="Réinitialiser le repos"
                    className="repzy-btn-secondary p-1.5 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => setRestSecondsLeft((s) => Math.max(0, s - 15))}
                  className="repzy-btn-secondary min-h-9 text-xs tabular-nums cursor-pointer"
                >
                  -15s
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setRestSecondsLeft((s) => s + 15);
                    setRestDuration((d) => Math.max(d, restSecondsLeft + 15));
                  }}
                  className="repzy-btn-secondary min-h-9 text-xs tabular-nums cursor-pointer"
                >
                  +15s
                </button>
                <button
                  type="button"
                  onClick={() => setSoundEnabled((v) => !v)}
                  className={`repzy-btn-secondary min-h-9 text-xs inline-flex items-center justify-center gap-1 cursor-pointer ${
                    soundEnabled
                      ? 'text-[var(--accent)]'
                      : 'text-[var(--text-muted)]'
                  }`}
                >
                  {soundEnabled ? (
                    <>
                      <Volume2 className="w-3.5 h-3.5" /> Son
                    </>
                  ) : (
                    <>
                      <VolumeX className="w-3.5 h-3.5" /> Muet
                    </>
                  )}
                </button>
              </div>
            </div>
          )}
        </section>
      )}

      {/* ====================================================================
       * SÉLECTEUR DE MODE SIMPLE : TOUTES LES ACTIVITÉS (LIBRE) | MON PROGRAMME
       * ==================================================================== */}
      <div
        role="tablist"
        aria-label="Mode d'entraînement musculation"
        className="grid grid-cols-2 p-1 rounded-2xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)]"
      >
        <button
          type="button"
          role="tab"
          aria-selected={sessionSourceMode === 'free'}
          onClick={() => setSessionSourceMode('free')}
          className={`min-h-10 px-2 rounded-xl text-xs font-extrabold transition cursor-pointer truncate ${
            sessionSourceMode === 'free'
              ? 'bg-[var(--bg-card)] text-[var(--accent)] border border-[var(--border-subtle)] shadow-sm'
              : 'text-[var(--text-secondary)]'
          }`}
        >
          Toutes les activités (Libre)
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={sessionSourceMode === 'program'}
          onClick={() => setSessionSourceMode('program')}
          className={`min-h-10 px-2 rounded-xl text-xs font-extrabold transition cursor-pointer truncate ${
            sessionSourceMode === 'program'
              ? 'bg-[var(--bg-card)] text-[var(--accent)] border border-[var(--border-subtle)] shadow-sm'
              : 'text-[var(--text-secondary)]'
          }`}
        >
          Mon Programme
        </button>
      </div>

      {sessionSourceMode === 'free' ? (
        <FreeActivitiesSection
          morphologie={profile.morphologie}
          workedMusclesToday={workedMusclesToday}
          loggedExerciseIdsToday={loggedExerciseIdsToday}
          onRecordExercise={handleRecordFreeExercise}
        />
      ) : (
        <>
          {/* Sélecteur de programme pré-généré */}
          {activeProgramDay ? (
            <div className="p-3 rounded-xl bg-[var(--accent-soft)] border border-[var(--accent)]/40 flex items-center justify-between gap-2 text-xs">
              <div className="min-w-0">
                <span className="font-extrabold text-[var(--accent)] block truncate">
                  {activeProgramDay.titre}
                </span>
                <p className="text-[11px] text-[var(--text-secondary)] truncate">
                  {activeProgramDay.focus}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onClearActiveProgramDay?.()}
                className="px-2.5 py-1 rounded-lg bg-[var(--bg-card)] text-[11px] font-bold shrink-0 cursor-pointer"
              >
                Changer
              </button>
            </div>
          ) : (
            <div className="flex justify-start overflow-x-auto gap-2 pb-0.5">
              {PROGRAMMES_DEFAUT.map((prog) => {
                const active = prog.id === selectedProgrammeId;
                return (
                  <button
                    key={prog.id}
                    type="button"
                    onClick={() => {
                      setSelectedProgrammeId(prog.id);
                      setOpenExIndex(0);
                    }}
                    className={`shrink-0 px-3.5 py-2 rounded-xl text-xs font-bold border transition cursor-pointer ${
                      active
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-secondary)]'
                    }`}
                  >
                    {prog.nom}
                  </button>
                );
              })}
            </div>
          )}

          {/* ====================================================================
           * VUE PROGRAMME STRUCTURÉE & ACCORDÉON INTELLIGENT (1 EXERCICE OUVERT)
           * ==================================================================== */}
      <div className="space-y-2.5">
        {exercices.map((ex, exIdx) => {
          const validSeries = ex.series.filter((s) => s.validee);
          const isAllDone =
            ex.series.length > 0 && validSeries.length === ex.series.length;
          const isOpen = openExIndex === exIdx;

          const best1RM = validSeries.reduce(
            (best, s) =>
              Math.max(
                best,
                calculate1RMEpley(s.completedWeight, s.completedReps)
              ),
            0
          );
          const chargeRef =
            validSeries.length > 0
              ? Math.max(...validSeries.map((s) => s.completedWeight))
              : (ex.series[0]?.plannedWeight ?? 0);
          const repsRef = ex.series[0]?.plannedReps ?? 10;

          const surcharge = suggestProgressiveOverload(
            chargeRef,
            ex.seriesPrevues,
            ex.series,
            ex.zoneCorps
          );

          return (
            <article
              key={`${ex.exerciceId}-${exIdx}`}
              className={`rounded-2xl bg-[var(--bg-elevated)] border transition overflow-hidden animate-repzy-enter stagger-${Math.min(5, exIdx + 1)} ${
                isOpen
                  ? 'border-[var(--accent)]/60'
                  : isAllDone
                    ? 'border-[var(--accent)]/30'
                    : 'border-[var(--border-subtle)]'
              }`}
            >
              {/* En-tête de carte cliquable (résumé en 1 ligne) */}
              <button
                type="button"
                onClick={() => setOpenExIndex(isOpen ? null : exIdx)}
                aria-expanded={isOpen}
                className="w-full text-left p-3.5 flex items-center justify-between gap-2.5 cursor-pointer"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    className={`w-7 h-7 rounded-lg text-xs font-extrabold flex items-center justify-center shrink-0 tabular-nums ${
                      isAllDone
                        ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
                        : isOpen
                          ? 'bg-[var(--accent-soft)] text-[var(--accent)] border border-[var(--accent)]/40'
                          : 'bg-[var(--bg-main)] text-[var(--text-secondary)] border border-[var(--border-subtle)]'
                    }`}
                  >
                    {isAllDone ? <Check className="w-4 h-4 stroke-[2.8]" /> : `${exIdx + 1}.`}
                  </span>

                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <Dumbbell className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
                      <h3 className="text-sm font-bold truncate">{ex.nom}</h3>
                    </div>
                    <p className="text-[11px] text-[var(--text-secondary)] tabular-nums truncate mt-0.5">
                      <strong className="text-[var(--text-primary)]">
                        {ex.series.length} séries × {repsRef} reps •{' '}
                        {chargeRef > 0 ? `${chargeRef} kg` : 'PDC'} • Repos{' '}
                        {formatRestCompact(trainingRec.reposSecondes)}
                      </strong>{' '}
                      · {ex.groupeMusculaire}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {isAllDone ? (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[var(--accent-soft)] text-[var(--accent)] text-[11px] font-extrabold">
                      ✓ Terminé
                    </span>
                  ) : (
                    <span className="text-[11px] font-bold text-[var(--text-secondary)] tabular-nums">
                      {validSeries.length}/{ex.series.length}
                    </span>
                  )}
                  {isOpen ? (
                    <ChevronUp className="w-4 h-4 text-[var(--text-muted)]" />
                  ) : (
                    <ChevronDown className="w-4 h-4 text-[var(--text-muted)]" />
                  )}
                </div>
              </button>

              {/* Contenu déplié : lien "Voir comment faire" + lignes de séries compactes */}
              {isOpen && (
                <div className="px-3.5 pb-3.5 pt-1 border-t border-[var(--border-subtle)] space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <ExerciseLabel
                      name={ex.nom}
                      variant="heading"
                      showHowToButton
                      className="text-xs"
                    />

                    <div className="flex items-center gap-1.5 shrink-0">
                      {ex.utiliseBarre && (
                        <button
                          type="button"
                          onClick={() =>
                            setPlateCalcTarget({
                              exIndex: exIdx,
                              weightKg: chargeRef,
                              nom: ex.nom,
                            })
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[var(--bg-main)] border border-[var(--border-subtle)] text-[11px] font-bold text-[var(--accent)] hover:border-[var(--accent)] transition cursor-pointer"
                        >
                          <Disc className="w-3.5 h-3.5" />
                          Disques
                        </button>
                      )}
                      {best1RM > 0 && (
                        <span className="text-[11px] font-extrabold px-2 py-1 rounded-lg bg-[var(--bg-main)] border border-[var(--border-subtle)] text-[var(--accent)] tabular-nums">
                          1RM {best1RM} kg
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Saisie ultra-simple : Répétitions + Séries (+ Poids uniquement si lesté) */}
                  {(() => {
                    const setsCount = ex.series.length;
                    const repsCount = ex.series[0]?.completedReps ?? 10;
                    const weightCount = ex.series[0]?.completedWeight ?? 0;
                    const isBodyweight =
                      weightCount === 0 &&
                      !ex.utiliseBarre &&
                      (ex.groupeMusculaire.toLowerCase().includes('poids du corps') ||
                        /pompe|dip|traction|abdo|gainage|planche|crunch|burpee|mountain/i.test(
                          ex.nom
                        ));
                    const totalRepsCalc = setsCount * repsCount;

                    return (
                      <div className="space-y-3 tabular-nums">
                        <div
                          className={`grid gap-2.5 ${
                            isBodyweight ? 'grid-cols-2' : 'grid-cols-2 sm:grid-cols-3'
                          }`}
                        >
                          {/* Case Répétitions */}
                          <div className="p-2.5 rounded-xl bg-[var(--bg-main)] border border-[var(--border-subtle)] space-y-1.5">
                            <span className="block text-[11px] font-bold text-[var(--text-secondary)] text-center">
                              Répétitions
                            </span>
                            <div className="flex items-center justify-between gap-1">
                              <button
                                type="button"
                                onClick={() =>
                                  applyRepsToExercise(
                                    exIdx,
                                    Math.max(1, repsCount - 1)
                                  )
                                }
                                aria-label="Retirer 1 répétition"
                                className="w-9 h-9 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-subtle)] flex items-center justify-center font-black cursor-pointer repzy-press shrink-0"
                              >
                                <Minus className="w-4 h-4" />
                              </button>
                              <input
                                type="number"
                                inputMode="numeric"
                                min={1}
                                max={300}
                                aria-label="Nombre de répétitions"
                                value={repsCount}
                                onChange={(e) =>
                                  applyRepsToExercise(
                                    exIdx,
                                    Math.max(1, Number(e.target.value) || 1)
                                  )
                                }
                                className="w-12 bg-transparent text-center font-black text-base text-[#4EE388] focus:outline-none"
                              />
                              <button
                                type="button"
                                onClick={() =>
                                  applyRepsToExercise(exIdx, repsCount + 1)
                                }
                                aria-label="Ajouter 1 répétition"
                                className="w-9 h-9 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-subtle)] flex items-center justify-center font-black cursor-pointer repzy-press shrink-0"
                              >
                                <Plus className="w-4 h-4" />
                              </button>
                            </div>
                          </div>

                          {/* Case Séries */}
                          <div className="p-2.5 rounded-xl bg-[var(--bg-main)] border border-[var(--border-subtle)] space-y-1.5">
                            <span className="block text-[11px] font-bold text-[var(--text-secondary)] text-center">
                              Séries
                            </span>
                            <div className="flex items-center justify-between gap-1">
                              <button
                                type="button"
                                onClick={() =>
                                  setExerciseSetsCount(exIdx, setsCount - 1)
                                }
                                aria-label="Retirer 1 série"
                                className="w-9 h-9 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-subtle)] flex items-center justify-center font-black cursor-pointer repzy-press shrink-0"
                              >
                                <Minus className="w-4 h-4" />
                              </button>
                              <input
                                type="number"
                                inputMode="numeric"
                                min={1}
                                max={20}
                                aria-label="Nombre de séries"
                                value={setsCount}
                                onChange={(e) =>
                                  setExerciseSetsCount(
                                    exIdx,
                                    Math.max(1, Number(e.target.value) || 1)
                                  )
                                }
                                className="w-12 bg-transparent text-center font-black text-base text-[var(--text-primary)] focus:outline-none"
                              />
                              <button
                                type="button"
                                onClick={() =>
                                  setExerciseSetsCount(exIdx, setsCount + 1)
                                }
                                aria-label="Ajouter 1 série"
                                className="w-9 h-9 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-subtle)] flex items-center justify-center font-black cursor-pointer repzy-press shrink-0"
                              >
                                <Plus className="w-4 h-4" />
                              </button>
                            </div>
                          </div>

                          {/* Case Poids (kg) uniquement si l'exercice utilise une charge */}
                          {!isBodyweight && (
                            <div className="col-span-2 sm:col-span-1 p-2.5 rounded-xl bg-[var(--bg-main)] border border-[var(--border-subtle)] space-y-1.5">
                              <span className="block text-[11px] font-bold text-[var(--text-secondary)] text-center">
                                Poids (kg)
                              </span>
                              <div className="flex items-center justify-between gap-1">
                                <button
                                  type="button"
                                  onClick={() =>
                                    applyWeightToExercise(
                                      exIdx,
                                      Math.max(0, weightCount - 2.5)
                                    )
                                  }
                                  aria-label="Retirer 2.5 kg"
                                  className="w-9 h-9 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-subtle)] flex items-center justify-center font-black cursor-pointer repzy-press shrink-0"
                                >
                                  <Minus className="w-4 h-4" />
                                </button>
                                <input
                                  type="number"
                                  inputMode="decimal"
                                  step="0.5"
                                  min={0}
                                  aria-label="Poids en kg"
                                  value={weightCount}
                                  onChange={(e) =>
                                    applyWeightToExercise(
                                      exIdx,
                                      Math.max(0, Number(e.target.value) || 0)
                                    )
                                  }
                                  className="w-14 bg-transparent text-center font-black text-base text-[var(--text-primary)] focus:outline-none"
                                />
                                <button
                                  type="button"
                                  onClick={() =>
                                    applyWeightToExercise(
                                      exIdx,
                                      weightCount + 2.5
                                    )
                                  }
                                  aria-label="Ajouter 2.5 kg"
                                  className="w-9 h-9 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-subtle)] flex items-center justify-center font-black cursor-pointer repzy-press shrink-0"
                                >
                                  <Plus className="w-4 h-4" />
                                </button>
                              </div>
                            </div>
                          )}
                        </div>

                        {/* Calcul en direct en vert menthe #4EE388 */}
                        <p className="text-center text-xs sm:text-sm font-black text-[#4EE388]">
                          {setsCount} série{setsCount > 1 ? 's' : ''} ×{' '}
                          {repsCount} reps = {totalRepsCalc} reps
                          {!isBodyweight && weightCount > 0
                            ? ` · ${weightCount} kg`
                            : ''}
                        </p>

                        <button
                          type="button"
                          onClick={() => toggleValidateWholeExercise(exIdx)}
                          className={`w-full py-3 px-4 rounded-xl text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-1.5 repzy-press cursor-pointer ${
                            isAllDone
                              ? 'bg-[var(--bg-main)] border border-[#4EE388] text-[#4EE388] repzy-set-checked'
                              : 'bg-[#4EE388] text-black'
                          }`}
                        >
                          <Check className="w-4 h-4 stroke-[2.6]" />
                          {isAllDone
                            ? 'Exercice enregistré ✓ (annuler)'
                            : 'Enregistrer cet exercice dans la séance'}
                        </button>
                      </div>
                    );
                  })()}

                  {surcharge.surchargeRecommandee && (
                    <div className="flex flex-wrap items-center gap-1.5 p-2.5 rounded-xl bg-[var(--accent-soft)] text-xs font-semibold text-[var(--accent)]">
                      <TrendingUp className="w-4 h-4 shrink-0" />
                      <TermHint
                        term="Surcharge progressive"
                        showParenthesis={false}
                      />
                      <span>: {surcharge.message}</span>
                    </div>
                  )}
                </div>
              )}
            </article>
          );
        })}
      </div>

      {/* Ajout d'un exercice personnalisé (poids du corps 0 kg ou lesté) */}
      {showAddCustom ? (
        <form
          onSubmit={handleAddCustomExercise}
          className="repzy-card p-4 space-y-3"
        >
          <h4 className="text-sm font-bold flex items-center gap-2">
            <Dumbbell className="w-4 h-4 text-[var(--accent)]" />
            Ajouter un exercice (lesté ou poids du corps)
          </h4>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <input
              type="text"
              required
              placeholder="Ex: Appui avant / Pompes"
              value={customNom}
              onChange={(e) => setCustomNom(e.target.value)}
              className="repzy-input"
            />
            <select
              value={customZone}
              onChange={(e) => setCustomZone(e.target.value as ZoneCorps)}
              className="repzy-input"
            >
              <option value="haut">Haut du corps (+2.5 kg)</option>
              <option value="bas">Bas du corps (+5 kg)</option>
            </select>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="block text-[11px] text-[var(--text-secondary)] mb-1">
                Charge (0 = PDC)
              </label>
              <input
                type="number"
                step="0.5"
                min={0}
                value={customCharge}
                onChange={(e) => setCustomCharge(Number(e.target.value))}
                className="repzy-input tabular-nums"
              />
            </div>
            <div>
              <label className="block text-[11px] text-[var(--text-secondary)] mb-1">
                Reps annoncées
              </label>
              <input
                type="number"
                min={1}
                value={customReps}
                onChange={(e) => setCustomReps(Number(e.target.value))}
                className="repzy-input tabular-nums"
              />
            </div>
            <div>
              <label className="block text-[11px] text-[var(--text-secondary)] mb-1">
                Séries
              </label>
              <input
                type="number"
                min={1}
                max={10}
                value={customSeriesCount}
                onChange={(e) => setCustomSeriesCount(Number(e.target.value))}
                className="repzy-input tabular-nums"
              />
            </div>
          </div>
          <div className="flex gap-2">
            <button
              type="submit"
              className="repzy-btn-primary px-4 py-2 text-xs cursor-pointer"
            >
              Ajouter l’exercice
            </button>
            <button
              type="button"
              onClick={() => setShowAddCustom(false)}
              className="repzy-btn-secondary px-4 py-2 text-xs cursor-pointer"
            >
              Annuler
            </button>
          </div>
        </form>
      ) : (
        <button
          type="button"
          onClick={() => setShowAddCustom(true)}
          className="repzy-btn-secondary w-full py-3 text-xs flex items-center justify-center gap-2 cursor-pointer"
        >
          <Plus className="w-4 h-4 text-[var(--accent)]" /> Ajouter un exercice
          (ex. Pompes 0 kg, Dips…)
        </button>
      )}
        </>
      )}

      {/* Bouton Fin séance totale en bas d'écran */}
      <button
        type="button"
        onClick={handleFinishSession}
        disabled={completedSeriesCount === 0}
        className="repzy-btn-primary w-full py-4 text-sm flex items-center justify-center gap-2 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed tabular-nums"
      >
        <Flag className="w-4 h-4" />
        Fin séance totale ({loggedExercisesCount} exo
        {loggedExercisesCount > 1 ? 's' : ''} • {totalCompletedReps} reps
        {sessionActive ? ` • ${formatDurationAuto(elapsedSeconds)}` : ''})
      </button>

      {/* Modale Calculateur de Disques */}
      {plateCalcTarget && (
        <PlateCalculator
          initialWeightKg={plateCalcTarget.weightKg}
          exerciseName={plateCalcTarget.nom}
          onApplyWeight={(kg) =>
            applyWeightToExercise(plateCalcTarget.exIndex, kg)
          }
          onClose={() => setPlateCalcTarget(null)}
        />
      )}

      {/* Modale — Rapport de Séance du Jour */}
      {summaryModal &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="session-report-title"
            onClick={() => setSummaryModal(null)}
            className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="repzy-card max-w-lg w-full max-h-[85dvh] overflow-y-auto rounded-t-2xl sm:rounded-2xl p-5 pb-[max(1rem,env(safe-area-inset-bottom))] space-y-4 repzy-view-enter"
            >
            <div className="flex items-start justify-between gap-3">
              <div>
                <span className="repzy-celebrate-badge px-2.5 py-0.5 rounded-full bg-[var(--accent-soft)] text-[11px] font-bold uppercase tracking-wider text-[var(--accent)]">
                  {profile.nom?.trim() && profile.nom.trim() !== 'Athlète REPZY'
                    ? `Bravo ${profile.nom.trim()} · Séance Terminée`
                    : 'Séance Terminée'}
                </span>
                <h2
                  id="session-report-title"
                  className="text-xl font-black mt-0.5"
                >
                  Rapport de Séance du Jour
                </h2>
                <p className="text-xs text-[var(--text-secondary)] tabular-nums mt-0.5 flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-[var(--accent)]" />
                  {summaryModal.workout.dateISO} ·{' '}
                  {formatHourFr(summaryModal.workout.startedAt)} –{' '}
                  {formatHourFr(summaryModal.workout.endedAt)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSummaryModal(null)}
                aria-label="Fermer le rapport"
                className="p-2 rounded-xl bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5 tabular-nums">
              <div className="p-3 rounded-xl bg-[var(--bg-main)] border border-[var(--border-subtle)]">
                <span className="text-[11px] text-[var(--text-secondary)]">
                  Durée totale
                </span>
                <p className="text-lg font-black mt-0.5">
                  {formatStopwatchHHMMSS(
                    summaryModal.workout.durationSeconds ??
                      summaryModal.workout.dureeMinutes * 60
                  )}
                </p>
              </div>
              <div className="p-3 rounded-xl bg-[var(--bg-main)] border border-[var(--border-subtle)]">
                <span className="text-[11px] text-[var(--text-secondary)]">
                  Annoncé vs Réalisé
                </span>
                <p className="text-lg font-black mt-0.5 text-[var(--accent)]">
                  {summaryModal.disciplinePct} %
                </p>
                <span className="text-[10px] text-[var(--text-muted)]">
                  {summaryModal.completedRepsTotal}/
                  {summaryModal.plannedRepsTotal} reps
                </span>
              </div>
              <div className="p-3 rounded-xl bg-[var(--bg-main)] border border-[var(--border-subtle)]">
                <span className="text-[11px] text-[var(--text-secondary)]">
                  Volume lesté
                </span>
                <p className="text-lg font-black mt-0.5">
                  {summaryModal.workout.volumeTotalKg.toLocaleString('fr-FR')} kg
                </p>
              </div>
              <div className="p-3 rounded-xl bg-[var(--bg-main)] border border-[var(--border-subtle)]">
                <span className="text-[11px] text-[var(--text-secondary)]">
                  Total répétitions
                </span>
                <p className="text-lg font-black mt-0.5 text-[var(--accent)]">
                  {summaryModal.completedRepsTotal} reps
                </p>
              </div>
            </div>

            {/* Statut Anti-triche discret */}
            {!summaryModal.antiCheat.isRealisticDuration ? (
              <div className="p-3 rounded-xl bg-[var(--warning)]/10 border border-[var(--warning)]/40 text-xs text-[var(--warning)] flex items-start gap-2">
                <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                <p className="leading-snug font-semibold">
                  {summaryModal.antiCheat.reason}
                </p>
              </div>
            ) : (
              <div className="p-3 rounded-xl bg-[var(--accent-soft)] border border-[var(--accent)]/40 text-xs text-[var(--accent)] flex items-start gap-2">
                <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" />
                <p className="leading-snug font-semibold">
                  Chrono réaliste validé (60 % des points). Ajoute ta Photo
                  Finish ci-dessous pour débloquer 100 % des points et le badge{' '}
                  <strong>Vérifié</strong> !
                </p>
              </div>
            )}

            {summaryModal.personalRecords.length > 0 && (
              <div className="p-3.5 rounded-xl bg-[var(--accent-soft)] border border-[var(--accent)]/40 space-y-1.5">
                <p className="text-xs font-extrabold text-[var(--accent)] flex items-center gap-1.5">
                  <Award className="w-4 h-4" />
                  Records Personnels (1RM) battus !
                </p>
                {summaryModal.personalRecords.map((pr) => (
                  <p key={pr.nom} className="text-xs tabular-nums">
                    <strong>{pr.nom}</strong> : {pr.new1RM} kg
                    {pr.prev1RM > 0
                      ? ` (ancien : ${pr.prev1RM} kg)`
                      : ' (1er record)'}
                  </p>
                ))}
              </div>
            )}

            <div className="space-y-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                Comparaison par exercice
              </h3>
              {summaryModal.workout.exercices.map((ex) => {
                const disc = calculatePlannedVsCompleted(ex.series);
                return (
                  <div
                    key={ex.exerciceId}
                    className="p-3 rounded-xl bg-[var(--bg-main)] border border-[var(--border-subtle)] flex items-center justify-between gap-2 text-xs tabular-nums"
                  >
                    <div>
                      <p className="font-bold">{ex.nom}</p>
                      <p className="text-[11px] text-[var(--text-secondary)]">
                        {disc.completedRepsTotal}/{disc.plannedRepsTotal} reps ·{' '}
                        {ex.meilleur1RM > 0
                          ? `1RM ${ex.meilleur1RM} kg`
                          : 'Poids du corps'}
                      </p>
                    </div>
                    <span className="font-extrabold px-2 py-1 rounded-lg bg-[var(--bg-elevated)] text-[var(--accent)]">
                      {disc.disciplineRatePct}%
                    </span>
                  </div>
                );
              })}
            </div>

            <div className="space-y-2">
              {onShareWorkoutWithFriends &&
                summaryModal.antiCheat.isRealisticDuration && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      const w = summaryModal.workout;
                      const setsCount = w.exercices.reduce(
                        (acc, ex) =>
                          acc + ex.series.filter((s) => s.validee).length,
                        0
                      );
                      const durSec = w.durationSeconds ?? w.dureeMinutes * 60;
                      const durLabel =
                        durSec >= 3600
                          ? formatStopwatchHHMMSS(durSec)
                          : formatTimerMMSS(durSec);
                      setSummaryModal(null);
                      onShareWorkoutWithFriends({
                        workoutId: summaryModal.workoutId,
                        postType: 'workout',
                        title: w.programmeNom,
                        summary: `${w.exercices.length} exos · ${setsCount} séries · ${summaryModal.completedRepsTotal} reps · ${durLabel}`,
                        dateISO: w.dateISO,
                        openPhotoStudio: true,
                        metrics: {
                          volumeKg: w.volumeTotalKg,
                          setsCount,
                          exercisesCount: w.exercices.length,
                          totalReps: summaryModal.completedRepsTotal,
                          durationSeconds: durSec,
                          durationLabel: durLabel,
                          musclesWorked: w.musclesWorked,
                          verified: summaryModal.antiCheat.isRealisticDuration,
                        },
                      });
                    }}
                    className="w-full py-3.5 rounded-xl bg-[#4EE388] text-black font-extrabold text-sm flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Camera className="w-4 h-4" />
                    Photo Finish avec mes stats
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      const w = summaryModal.workout;
                      const setsCount = w.exercices.reduce(
                        (acc, ex) =>
                          acc + ex.series.filter((s) => s.validee).length,
                        0
                      );
                      const durSec = w.durationSeconds ?? w.dureeMinutes * 60;
                      const durLabel =
                        durSec >= 3600
                          ? formatStopwatchHHMMSS(durSec)
                          : formatTimerMMSS(durSec);
                      setSummaryModal(null);
                      onShareWorkoutWithFriends({
                        workoutId: summaryModal.workoutId,
                        postType: 'workout',
                        title: w.programmeNom,
                        summary: `${w.exercices.length} exos · ${setsCount} séries · ${summaryModal.completedRepsTotal} reps · ${durLabel}`,
                        dateISO: w.dateISO,
                        metrics: {
                          volumeKg: w.volumeTotalKg,
                          setsCount,
                          exercisesCount: w.exercices.length,
                          totalReps: summaryModal.completedRepsTotal,
                          durationSeconds: durSec,
                          durationLabel: durLabel,
                          musclesWorked: w.musclesWorked,
                          verified: false,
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
                Fermer le bilan
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Modale de blocage strict Anti-triche — Chrono trop court */}
      {rejectedModal &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="session-rejected-title"
            className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          >
            <div className="w-full max-w-sm rounded-3xl bg-[#080808] border border-[var(--danger)]/60 p-5 space-y-4 shadow-2xl repzy-view-enter">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-2xl bg-[var(--danger)]/15 border border-[var(--danger)]/40 flex items-center justify-center shrink-0">
                  <ShieldAlert className="w-5 h-5 text-[var(--danger)]" />
                </div>
                <div className="space-y-1 min-w-0">
                  <h2
                    id="session-rejected-title"
                    className="text-base font-black text-white leading-tight"
                  >
                    Séance non validée — Chrono trop court
                  </h2>
                  <p className="text-xs text-[#A1A1AA] leading-relaxed">
                    {rejectedModal.reason}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 text-center tabular-nums">
                <div className="p-2.5 rounded-xl bg-[#121212] border border-[#1C1C1C]">
                  <p className="text-[10px] text-[#A1A1AA] font-semibold">
                    Temps écoulé
                  </p>
                  <p className="text-sm font-black text-[var(--danger)] mt-0.5">
                    {formatTimerMMSS(rejectedModal.durationSeconds)}
                  </p>
                </div>
                <div className="p-2.5 rounded-xl bg-[#121212] border border-[#1C1C1C]">
                  <p className="text-[10px] text-[#A1A1AA] font-semibold">
                    Minimum requis ({rejectedModal.totalReps} reps)
                  </p>
                  <p className="text-sm font-black text-[#4EE388] mt-0.5">
                    {formatTimerMMSS(rejectedModal.minRealisticSeconds)}
                  </p>
                </div>
              </div>

              <div className="space-y-2 pt-1">
                <button
                  type="button"
                  onClick={() => setRejectedModal(null)}
                  className="w-full min-h-11 rounded-xl bg-[#4EE388] text-black text-xs font-black repzy-press cursor-pointer"
                >
                  Reprendre la séance
                </button>
                <button
                  type="button"
                  onClick={handleCancelRejectedSession}
                  className="w-full min-h-11 rounded-xl bg-[#121212] border border-[var(--danger)]/40 text-xs font-bold text-[var(--danger)] repzy-press cursor-pointer"
                >
                  Annuler et quitter
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};
