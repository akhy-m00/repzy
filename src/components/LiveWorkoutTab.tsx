import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Award,
  Check,
  Clock,
  Disc,
  Dumbbell,
  Flag,
  Play,
  Plus,
  RotateCcw,
  Smartphone,
  Timer,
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
import { calculatePlannedVsCompleted } from '../lib/weeklyReportEngine';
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
import { ExerciseAnimation } from './ExerciseAnimation';
import { TermHint } from './TermHint';

interface LiveWorkoutTabProps {
  profile: ProfilUtilisateur;
  activePlannedSession?: SeancePlanifiee | null;
  activeProgramDay?: JourProgramme | null;
  onClearActivePlannedSession?: () => void;
  onClearActiveProgramDay?: () => void;
  onWorkoutSaved: () => Promise<void>;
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
  workout: SeanceEnregistree;
  personalRecords: Array<{ nom: string; new1RM: number; prev1RM: number }>;
  disciplinePct: number;
  plannedRepsTotal: number;
  completedRepsTotal: number;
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

export const LiveWorkoutTab: React.FC<LiveWorkoutTabProps> = ({
  profile,
  activePlannedSession,
  activeProgramDay,
  onClearActivePlannedSession,
  onClearActiveProgramDay,
  onWorkoutSaved,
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

  // Mode "À la salle" : chronomètre global exact + Screen Wake Lock API
  const [sessionActive, setSessionActive] = useState<boolean>(
    Boolean(activePlannedSession || activeProgramDay)
  );
  const [startedAtMs, setStartedAtMs] = useState<number | null>(() =>
    activePlannedSession || activeProgramDay ? Date.now() : null
  );
  const [startedAtISO, setStartedAtISO] = useState<string | null>(() =>
    activePlannedSession || activeProgramDay ? new Date().toISOString() : null
  );
  const [elapsedSeconds, setElapsedSeconds] = useState<number>(0);
  const [wakeLockActive, setWakeLockActive] = useState<boolean>(false);
  const wakeLockSentinelRef = useRef<{ release: () => Promise<void> } | null>(
    null
  );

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
        setWakeLockActive(true);
        sentinel.addEventListener?.('release', () => {
          setWakeLockActive(false);
        });
      } catch {
        setWakeLockActive(false);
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
      setWakeLockActive(false);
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
      if (
        activePlannedSession &&
        PROGRAMMES_DEFAUT.some((p) => p.id === activePlannedSession.programmeId)
      ) {
        setSelectedProgrammeId(activePlannedSession.programmeId);
      }
      if (!sessionActive) {
        const now = Date.now();
        setSessionActive(true);
        setStartedAtMs(now);
        setStartedAtISO(new Date(now).toISOString());
        setElapsedSeconds(0);
      }
    }
  }, [activePlannedSession, activeProgramDay, sessionActive]);

  // Synchronise le chronomètre global (exact même après mise en veille)
  useEffect(() => {
    if (!sessionActive || startedAtMs === null) return;

    const syncElapsed = () => {
      setElapsedSeconds(
        Math.max(0, Math.floor((Date.now() - startedAtMs) / 1000))
      );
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
  }, [sessionActive, startedAtMs]);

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
    setSessionActive(true);
    setStartedAtMs(now);
    setStartedAtISO(new Date(now).toISOString());
    setElapsedSeconds(0);
  };

  const startRestTimer = (seconds = restDuration) => {
    setRestDuration(seconds);
    setRestSecondsLeft(seconds);
    setTimerRunning(true);
  };

  const updateSerie = (
    exIndex: number,
    serieIndex: number,
    patch: Partial<SerieDeclaree>
  ) => {
    setExercices((prev) =>
      prev.map((ex, i) => {
        if (i !== exIndex) return ex;
        const nextSeries = ex.series.map((s, j) => {
          if (j !== serieIndex) return s;
          const updated: SerieDeclaree = { ...s, ...patch };
          updated.repsPrevues = updated.plannedReps;
          updated.repsRealisees = updated.completedReps;
          updated.chargeKg = updated.completedWeight;
          return updated;
        });
        return { ...ex, series: nextSeries };
      })
    );
  };

  const applyWeightToExercise = (exIndex: number, weightKg: number) => {
    setExercices((prev) =>
      prev.map((ex, i) => {
        if (i !== exIndex) return ex;
        return {
          ...ex,
          series: ex.series.map((s) =>
            s.validee
              ? s
              : {
                  ...s,
                  plannedWeight: weightKg,
                  completedWeight: weightKg,
                  chargeKg: weightKg,
                }
          ),
        };
      })
    );
  };

  const toggleValidateSerie = (exIndex: number, serieIndex: number) => {
    const current = exercices[exIndex]?.series[serieIndex];
    if (!current) return;
    if (!sessionActive) {
      handleStartSession();
    }
    const nextValid = !current.validee;
    updateSerie(exIndex, serieIndex, { validee: nextValid });
    if (nextValid) {
      startRestTimer(trainingRec.reposSecondes);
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

  const allSeries = useMemo(
    () => exercices.flatMap((ex) => ex.series),
    [exercices]
  );
  const completedSeriesCount = useMemo(
    () => allSeries.filter((s) => s.validee).length,
    [allSeries]
  );
  const liveDiscipline = useMemo(
    () => calculatePlannedVsCompleted(allSeries.filter((s) => s.validee)),
    [allSeries]
  );

  const volumeTotalKg = useMemo(() => {
    return Math.round(
      exercices.reduce(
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
  }, [exercices]);

  const totalBodyweightReps = useMemo(() => {
    return exercices.reduce(
      (sum, ex) =>
        sum +
        ex.series.reduce(
          (sAcc, s) =>
            sAcc + (s.validee && s.completedWeight === 0 ? s.completedReps : 0),
          0
        ),
      0
    );
  }, [exercices]);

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

    const records: ExerciceSeanceRecord[] = exercices.map((ex) => {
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

    const endedAtDate = new Date();
    const endedAtISO = endedAtDate.toISOString();
    const actualStartMs = startedAtMs ?? endedAtDate.getTime() - 60_000;
    const actualStartISO = startedAtISO ?? new Date(actualStartMs).toISOString();
    const durationSeconds = Math.max(
      1,
      Math.floor((endedAtDate.getTime() - actualStartMs) / 1000)
    );
    const dureeMinutes = Math.max(1, Math.round(durationSeconds / 60));

    const overallDiscipline = calculatePlannedVsCompleted(allSeries);

    const payload: Omit<SeanceEnregistree, 'id'> = {
      dateISO: endedAtISO.slice(0, 10),
      horodatageISO: endedAtISO,
      startedAt: actualStartISO,
      endedAt: endedAtISO,
      durationSeconds,
      dureeMinutes,
      programmeId:
        activeProgramDay?.seanceId ??
        activePlannedSession?.programmeId ??
        prog.id,
      programmeNom:
        activeProgramDay?.titre ??
        activePlannedSession?.programmeNom ??
        prog.nom,
      volumeTotalKg,
      totalBodyweightReps,
      disciplineRatePct: overallDiscipline.disciplineRatePct,
      plannedSessionId: activePlannedSession?.id,
      exercices: records,
    };

    await storageService.saveWorkout(payload);
    await onWorkoutSaved();

    setSessionActive(false);
    setTimerRunning(false);
    setStartedAtMs(null);
    setStartedAtISO(null);
    setElapsedSeconds(0);
    onClearActivePlannedSession?.();
    onClearActiveProgramDay?.();

    setSummaryModal({
      workout: payload,
      personalRecords,
      disciplinePct: overallDiscipline.disciplineRatePct,
      plannedRepsTotal: overallDiscipline.plannedRepsTotal,
      completedRepsTotal: overallDiscipline.completedRepsTotal,
    });
  };

  const timerPct =
    restDuration > 0 ? Math.round((restSecondsLeft / restDuration) * 100) : 0;

  return (
    <div className="space-y-4">
      {/* ====================================================================
       * BANDEAU MODE « FOCUS SALLE » — WAKE LOCK, CHRONO GLOBAL & BOUTON FINI
       * ==================================================================== */}
      <section
        className={`repzy-card p-4 space-y-3 transition ${
          sessionActive ? 'border-[var(--accent)]' : ''
        }`}
      >
        {!sessionActive ? (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <p className="text-[11px] uppercase tracking-wider font-bold text-[var(--text-secondary)]">
                Mode Focus Salle
              </p>
              <h2 className="text-base font-extrabold mt-0.5">
                {activeProgramDay
                  ? activeProgramDay.titre
                  : 'Prêt à lancer le chronomètre global ?'}
              </h2>
            </div>
            <button
              type="button"
              onClick={handleStartSession}
              className="repzy-btn-primary px-5 py-3 text-sm inline-flex items-center justify-center gap-2 cursor-pointer shrink-0"
            >
              <Play className="w-4 h-4 fill-current" />
              Commencer la séance
            </button>
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-[var(--accent-soft)] text-[var(--accent)] text-[11px] font-black tracking-wide">
                  <span className="w-2 h-2 rounded-full bg-[var(--accent)] animate-pulse" />
                  EN SÉANCE À LA SALLE
                </span>
                {wakeLockActive && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[var(--bg-elevated)] text-[10px] font-semibold text-[var(--text-secondary)]">
                    <Smartphone className="w-3 h-3 text-[var(--accent)]" />
                    Écran verrouillé actif
                  </span>
                )}
              </div>
              <div className="flex items-baseline gap-2.5">
                <span className="text-2xl sm:text-3xl font-black tabular-nums tracking-tight">
                  {formatStopwatchHHMMSS(elapsedSeconds)}
                </span>
                <span className="text-xs text-[var(--text-secondary)] tabular-nums">
                  Début {formatHourFr(startedAtISO ?? undefined)}
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={handleFinishSession}
              disabled={completedSeriesCount === 0}
              className="repzy-btn-primary px-5 py-3 text-sm inline-flex items-center gap-2 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <Flag className="w-4 h-4" />
              Fini
            </button>
          </div>
        )}
      </section>

      {/* ====================================================================
       * BARRE CHRONOMÈTRE DE REPOS (2 LIGNES PROPRES SUR MOBILE, ZÉRO DÉBORDEMENT)
       * ==================================================================== */}
      <section className="repzy-card p-3.5 sticky top-14 z-20 backdrop-blur-md space-y-2.5">
        {/* Ligne 1 : Chrono + REPOS + 02:30 à gauche ; Go + Reset à droite */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                timerRunning
                  ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
                  : 'bg-[var(--bg-elevated)] text-[var(--accent)]'
              }`}
            >
              <Timer className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <p className="text-[10px] uppercase tracking-wider font-semibold text-[var(--text-secondary)] truncate">
                Repos ({profile.morphologie})
              </p>
              <p className="text-xl font-extrabold tabular-nums leading-tight">
                {formatTimerMMSS(restSecondsLeft)}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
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
              className="repzy-btn-primary px-4 min-h-11 text-xs flex items-center gap-1.5 cursor-pointer"
            >
              <Play className="w-3.5 h-3.5" />
              {timerRunning ? 'Pause' : 'Go'}
            </button>
            <button
              type="button"
              onClick={() => {
                setTimerRunning(false);
                setRestSecondsLeft(trainingRec.reposSecondes);
                setRestDuration(trainingRec.reposSecondes);
              }}
              aria-label="Réinitialiser le chronomètre de repos"
              className="repzy-btn-secondary w-11 min-h-11 flex items-center justify-center cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Ligne 2 : -15s, +15s et Son répartis équitablement */}
        <div className="grid grid-cols-3 gap-2">
          <button
            type="button"
            onClick={() => setRestSecondsLeft((s) => Math.max(0, s - 15))}
            className="repzy-btn-secondary min-h-10 text-xs tabular-nums flex items-center justify-center cursor-pointer"
          >
            -15s
          </button>
          <button
            type="button"
            onClick={() => {
              setRestSecondsLeft((s) => s + 15);
              setRestDuration((d) => Math.max(d, restSecondsLeft + 15));
            }}
            className="repzy-btn-secondary min-h-10 text-xs tabular-nums flex items-center justify-center cursor-pointer"
          >
            +15s
          </button>
          <button
            type="button"
            onClick={() => setSoundEnabled((v) => !v)}
            aria-label={
              soundEnabled
                ? 'Désactiver le bip de fin de repos'
                : 'Activer le bip de fin de repos'
            }
            className={`repzy-btn-secondary min-h-10 text-xs flex items-center justify-center gap-1.5 cursor-pointer ${
              soundEnabled ? 'text-[var(--accent)]' : 'text-[var(--text-muted)]'
            }`}
          >
            {soundEnabled ? (
              <>
                <Volume2 className="w-3.5 h-3.5" /> Son actif
              </>
            ) : (
              <>
                <VolumeX className="w-3.5 h-3.5" /> Muet
              </>
            )}
          </button>
        </div>

        <div className="h-1.5 w-full rounded-full bg-[var(--bg-elevated)] overflow-hidden">
          <div
            className="h-full transition-all duration-300"
            style={{
              width: `${timerPct}%`,
              backgroundColor: 'var(--accent)',
            }}
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--text-secondary)] tabular-nums">
          <span>
            Séries :{' '}
            <strong className="text-[var(--text-primary)]">
              {completedSeriesCount}/{allSeries.length}
            </strong>
          </span>
          <span>
            <TermHint
              term="Volume total"
              label="Volume"
              showParenthesis={false}
            />{' '}
            :{' '}
            <strong className="text-[var(--accent)]">{volumeTotalKg} kg</strong>
            {totalBodyweightReps > 0 ? ` + ${totalBodyweightReps} reps` : ''}
          </span>
          <span>
            Discipline :{' '}
            <strong className="text-[var(--accent)]">
              {completedSeriesCount > 0
                ? `${liveDiscipline.disciplineRatePct}%`
                : '—'}
            </strong>
          </span>
        </div>
      </section>

      {/* Bannière programme adapté actif ou sélecteur de programme */}
      {activeProgramDay ? (
        <div className="p-3 rounded-xl bg-[var(--accent-soft)] border border-[var(--accent)]/40 flex items-center justify-between gap-2 text-xs">
          <div>
            <span className="font-extrabold text-[var(--accent)]">
              Programme adapté : {activeProgramDay.titre}
            </span>
            <p className="text-[11px] text-[var(--text-secondary)]">
              {activeProgramDay.focus}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onClearActiveProgramDay?.()}
            className="px-2.5 py-1 rounded-lg bg-[var(--bg-card)] text-[11px] font-bold cursor-pointer"
          >
            Changer
          </button>
        </div>
      ) : (
        <div className="flex justify-start overflow-x-auto px-1 gap-2 pb-1">
          {PROGRAMMES_DEFAUT.map((prog) => {
            const active = prog.id === selectedProgrammeId;
            return (
              <button
                key={prog.id}
                type="button"
                onClick={() => setSelectedProgrammeId(prog.id)}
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
       * LISTE DES EXERCICES — ERGONOMIE UNE MAIN + CALCULATEUR DE DISQUES
       * ==================================================================== */}
      <div className="space-y-4">
        {exercices.map((ex, exIdx) => {
          const validSeries = ex.series.filter((s) => s.validee);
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
              : ex.series[0]?.plannedWeight ?? 0;

          const surcharge = suggestProgressiveOverload(
            chargeRef,
            ex.seriesPrevues,
            ex.series,
            ex.zoneCorps
          );

          const exDisc = calculatePlannedVsCompleted(validSeries);

          return (
            <article key={`${ex.exerciceId}-${exIdx}`} className="repzy-card p-4 space-y-3">
              <div className="flex items-start justify-between gap-2.5">
                <div className="flex items-start gap-2.5 min-w-0">
                  <ExerciseAnimation exerciseName={ex.nom} compact />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <ExerciseLabel
                        name={ex.nom}
                        variant="heading"
                        showHowToButton
                      />
                      <span className="text-[10px] uppercase font-bold px-2 py-0.5 rounded-full bg-[var(--bg-elevated)] text-[var(--text-secondary)]">
                        {ex.zoneCorps === 'haut' ? 'Haut (+2.5)' : 'Bas (+5)'}
                      </span>
                    </div>
                    <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                      {ex.groupeMusculaire}
                      {validSeries.length > 0
                        ? ` · Fiabilité ${exDisc.disciplineRatePct}%`
                        : ''}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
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
                      title="Calculateur de disques sur la barre"
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[11px] font-bold text-[var(--accent)] hover:border-[var(--accent)] transition cursor-pointer"
                    >
                      <Disc className="w-3.5 h-3.5" />
                      Disques
                    </button>
                  )}

                  {best1RM > 0 && (
                    <div className="text-right tabular-nums">
                      <span className="text-[10px] uppercase text-[var(--text-secondary)] block">
                        <TermHint term="1RM" showParenthesis={false} />
                      </span>
                      <span className="text-sm font-extrabold text-[var(--accent)]">
                        {best1RM} kg
                      </span>
                    </div>
                  )}
                </div>
              </div>

              {/* Séries avec commandes tactiles une main (-2.5/+2.5 kg & -1/+1 reps) */}
              <div className="space-y-2.5">
                {ex.series.map((serie, sIdx) => {
                  const missed =
                    serie.validee && serie.completedReps < serie.plannedReps;
                  return (
                    <div
                      key={sIdx}
                      className={`p-2.5 rounded-xl border space-y-2 transition ${
                        serie.validee
                          ? missed
                            ? 'border-[var(--warning)]/60 bg-[var(--warning)]/10'
                            : 'border-[var(--accent)]/50 bg-[var(--accent-soft)]'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-main)]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-extrabold tabular-nums text-[var(--text-secondary)]">
                          Série #{sIdx + 1} · Annoncé :{' '}
                          <strong className="text-[var(--text-primary)]">
                            {serie.plannedReps} reps
                          </strong>{' '}
                          @{' '}
                          <strong className="text-[var(--text-primary)]">
                            {serie.plannedWeight} kg
                          </strong>
                        </span>

                        <button
                          type="button"
                          onClick={() => toggleValidateSerie(exIdx, sIdx)}
                          aria-label={`Valider série ${sIdx + 1}`}
                          className={`h-10 px-3.5 rounded-xl flex items-center gap-1.5 text-xs font-extrabold transition cursor-pointer ${
                            serie.validee
                              ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
                              : 'bg-[var(--bg-elevated)] text-[var(--text-primary)] hover:border-[var(--accent)]'
                          }`}
                        >
                          <Check className="w-4 h-4 stroke-[2.5]" />
                          {serie.validee ? 'Validée' : 'Valider'}
                        </button>
                      </div>

                      {/* Contrôles tactiles larges une main : Charge (-2.5 / +2.5) & Réalisé (-1 / +1) */}
                      <div className="grid grid-cols-2 gap-1.5 sm:gap-2.5">
                        <div className="flex items-center justify-between gap-1 p-1 rounded-lg bg-[var(--bg-card)] border border-[var(--border-subtle)] min-w-0">
                          <button
                            type="button"
                            onClick={() => {
                              const nextW = Math.max(
                                0,
                                serie.completedWeight - 2.5
                              );
                              updateSerie(exIdx, sIdx, {
                                plannedWeight: serie.validee
                                  ? serie.plannedWeight
                                  : nextW,
                                completedWeight: nextW,
                              });
                            }}
                            aria-label="Retirer 2.5 kg"
                            className="h-9 px-1.5 sm:px-2 rounded-md bg-[var(--bg-elevated)] text-[11px] sm:text-xs font-extrabold tabular-nums cursor-pointer active:scale-95 shrink-0"
                          >
                            -2.5
                          </button>
                          <div className="text-center min-w-0 flex-1">
                            <input
                              type="number"
                              step="0.5"
                              min={0}
                              aria-label={`Charge série ${sIdx + 1}`}
                              value={serie.completedWeight}
                              onChange={(e) => {
                                const v = Math.max(0, Number(e.target.value));
                                updateSerie(exIdx, sIdx, {
                                  plannedWeight: serie.validee
                                    ? serie.plannedWeight
                                    : v,
                                  completedWeight: v,
                                });
                              }}
                              className="w-full min-w-0 bg-transparent text-center font-black text-base sm:text-sm tabular-nums focus:outline-none"
                            />
                            <span className="block text-[9px] text-[var(--text-muted)] uppercase">
                              kg
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              const nextW = serie.completedWeight + 2.5;
                              updateSerie(exIdx, sIdx, {
                                plannedWeight: serie.validee
                                  ? serie.plannedWeight
                                  : nextW,
                                completedWeight: nextW,
                              });
                            }}
                            aria-label="Ajouter 2.5 kg"
                            className="h-9 px-1.5 sm:px-2 rounded-md bg-[var(--bg-elevated)] text-[11px] sm:text-xs font-extrabold tabular-nums cursor-pointer active:scale-95 shrink-0"
                          >
                            +2.5
                          </button>
                        </div>

                        <div className="flex items-center justify-between gap-1 p-1 rounded-lg bg-[var(--bg-card)] border border-[var(--accent)]/35 min-w-0">
                          <button
                            type="button"
                            onClick={() => {
                              const nextR = Math.max(0, serie.completedReps - 1);
                              updateSerie(exIdx, sIdx, {
                                completedReps: nextR,
                              });
                            }}
                            aria-label="Retirer 1 répétition"
                            className="h-9 px-2 sm:px-2.5 rounded-md bg-[var(--bg-elevated)] text-[11px] sm:text-xs font-extrabold tabular-nums cursor-pointer active:scale-95 shrink-0"
                          >
                            -1
                          </button>
                          <div className="text-center min-w-0 flex-1">
                            <input
                              type="number"
                              min={0}
                              aria-label={`Répétitions réalisées série ${sIdx + 1}`}
                              value={serie.completedReps}
                              onChange={(e) =>
                                updateSerie(exIdx, sIdx, {
                                  completedReps: Math.max(
                                    0,
                                    Number(e.target.value)
                                  ),
                                })
                              }
                              className="w-full min-w-0 bg-transparent text-center font-black text-base sm:text-sm tabular-nums text-[var(--accent)] focus:outline-none"
                            />
                            <span className="block text-[9px] text-[var(--text-muted)] uppercase">
                              réalisé
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              const nextR = serie.completedReps + 1;
                              updateSerie(exIdx, sIdx, {
                                completedReps: nextR,
                              });
                            }}
                            aria-label="Ajouter 1 répétition"
                            className="h-9 px-2 sm:px-2.5 rounded-md bg-[var(--bg-elevated)] text-[11px] sm:text-xs font-extrabold tabular-nums cursor-pointer active:scale-95 shrink-0"
                          >
                            +1
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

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

      {/* Bouton Fini en bas d'écran */}
      <button
        type="button"
        onClick={handleFinishSession}
        disabled={completedSeriesCount === 0}
        className="repzy-btn-primary w-full py-4 text-sm flex items-center justify-center gap-2 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
      >
        <Flag className="w-4 h-4" />
        Fini — Terminer & Voir le Bilan ({completedSeriesCount} série
        {completedSeriesCount > 1 ? 's' : ''})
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
                <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--accent)]">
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
                  Poids du corps
                </span>
                <p className="text-lg font-black mt-0.5">
                  {summaryModal.workout.totalBodyweightReps ?? 0} reps
                </p>
              </div>
            </div>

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

            <button
              type="button"
              onClick={() => setSummaryModal(null)}
              className="repzy-btn-primary w-full py-3 text-sm cursor-pointer"
            >
              Fermer le bilan
            </button>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
};
