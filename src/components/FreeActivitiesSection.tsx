import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Check,
  ChevronRight,
  Dumbbell,
  Minus,
  Plus,
  Search,
  X,
} from 'lucide-react';
import type { Morphologie, ZoneCorps } from '../lib/fitnessEngine';
import {
  adaptExerciseToMorphology,
  EXERCISE_LIBRARY,
  getExercisesByMuscleGroup,
  MUSCLE_GROUPS,
  type ExerciseModule,
  type ExerciseZone,
  type MuscleGroupName,
} from '../data/exerciseLibrary';
import type { SerieDeclaree } from '../services/storageService';

export interface FreeLoggedExercisePayload {
  exerciceId: string;
  nom: string;
  groupeMusculaire: MuscleGroupName;
  zoneCorps: ZoneCorps;
  seriesPrevues: number;
  series: SerieDeclaree[];
}

interface FreeActivitiesSectionProps {
  morphologie: Morphologie;
  workedMusclesToday: Set<string>;
  loggedExerciseIdsToday: Set<string>;
  onRecordExercise: (payload: FreeLoggedExercisePayload) => void;
}

type ZoneFilter = 'Tout' | ExerciseZone;

const ZONE_FILTERS: Array<{ key: ZoneFilter; label: string }> = [
  { key: 'Tout', label: 'Tout' },
  { key: 'Haut du corps', label: 'Haut du corps' },
  { key: 'Abdominaux', label: 'Abdos' },
  { key: 'Bas du corps', label: 'Jambes' },
];

function normalizeSearch(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export const FreeActivitiesSection: React.FC<FreeActivitiesSectionProps> = ({
  morphologie,
  workedMusclesToday,
  loggedExerciseIdsToday,
  onRecordExercise,
}) => {
  const [zoneFilter, setZoneFilter] = useState<ZoneFilter>('Tout');
  const [selectedMuscle, setSelectedMuscle] = useState<MuscleGroupName | null>(
    null
  );
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [activeExerciseId, setActiveExerciseId] = useState<string | null>(null);
  const [showInstructionsId, setShowInstructionsId] = useState<string | null>(
    null
  );
  const [draftSeries, setDraftSeries] = useState<
    Array<{ weightKg: number; reps: number }>
  >([]);

  const filteredMuscleGroups = useMemo(() => {
    if (zoneFilter === 'Tout') return MUSCLE_GROUPS;
    return MUSCLE_GROUPS.filter((g) => g.zone === zoneFilter);
  }, [zoneFilter]);

  const exercisesForMuscle = useMemo(() => {
    if (!selectedMuscle) return [];
    const list = getExercisesByMuscleGroup(selectedMuscle);
    const q = normalizeSearch(searchQuery);
    if (!q) return list;
    return list.filter((ex) =>
      normalizeSearch(
        `${ex.name} ${ex.equipment} ${ex.targetDetail}`
      ).includes(q)
    );
  }, [selectedMuscle, searchQuery]);

  const handleOpenExercise = (ex: ExerciseModule) => {
    if (activeExerciseId === ex.id) {
      setActiveExerciseId(null);
      return;
    }
    const adapted = adaptExerciseToMorphology(ex, morphologie);
    setDraftSeries(
      Array.from({ length: adapted.sets }, () => ({
        weightKg: adapted.weightKg,
        reps: adapted.reps,
      }))
    );
    setActiveExerciseId(ex.id);
  };

  const handleUpdateDraftRow = (
    idx: number,
    patch: Partial<{ weightKg: number; reps: number }>
  ) => {
    setDraftSeries((prev) =>
      prev.map((row, i) => (i === idx ? { ...row, ...patch } : row))
    );
  };

  const handleAddDraftSet = () => {
    setDraftSeries((prev) => {
      const last = prev[prev.length - 1] ?? { weightKg: 20, reps: 10 };
      return [...prev, { ...last }];
    });
  };

  const handleRemoveDraftSet = (idx: number) => {
    setDraftSeries((prev) =>
      prev.length > 1 ? prev.filter((_, i) => i !== idx) : prev
    );
  };

  const handleSaveExerciseToSession = (ex: ExerciseModule) => {
    const groupMeta = MUSCLE_GROUPS.find((g) => g.name === ex.muscleGroup);
    const zoneCorps: ZoneCorps = groupMeta?.zoneCorps ?? 'haut';
    const series: SerieDeclaree[] = draftSeries.map((row) => ({
      repsPrevues: row.reps,
      repsRealisees: row.reps,
      chargeKg: row.weightKg,
      validee: true,
      plannedReps: row.reps,
      plannedWeight: row.weightKg,
      completedReps: row.reps,
      completedWeight: row.weightKg,
    }));

    onRecordExercise({
      exerciceId: ex.id,
      nom: ex.name,
      groupeMusculaire: ex.muscleGroup,
      zoneCorps,
      seriesPrevues: series.length,
      series,
    });
    setActiveExerciseId(null);
  };

  // ==========================================================================
  // ÉTAPE A : GRILLE DES 9 SOUS-PARTIES MUSCULAIRES
  // ==========================================================================
  if (!selectedMuscle) {
    return (
      <div className="space-y-3.5">
        {/* Filtres rapides par zone */}
        <div
          role="tablist"
          aria-label="Filtrer par grande zone musculaire"
          className="grid grid-cols-4 p-1 rounded-2xl bg-[var(--bg-main)] border border-[var(--border-subtle)]"
        >
          {ZONE_FILTERS.map((z) => {
            const active = zoneFilter === z.key;
            return (
              <button
                key={z.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setZoneFilter(z.key)}
                className={`min-h-9 px-1 rounded-xl text-[11px] font-extrabold transition cursor-pointer truncate ${
                  active
                    ? 'bg-[var(--bg-elevated)] text-[var(--accent)] border border-[var(--border-subtle)]'
                    : 'text-[var(--text-secondary)]'
                }`}
              >
                {z.label}
              </button>
            );
          })}
        </div>

        {/* Grille des sous-parties musculaires */}
        <div className="grid grid-cols-2 gap-2.5">
          {filteredMuscleGroups.map((group) => {
            const count = EXERCISE_LIBRARY.filter(
              (ex) => ex.muscleGroup === group.name
            ).length;
            const workedToday = workedMusclesToday.has(group.name);

            return (
              <button
                key={group.name}
                type="button"
                onClick={() => {
                  setSelectedMuscle(group.name);
                  setSearchQuery('');
                  setActiveExerciseId(null);
                }}
                className={`p-3.5 rounded-2xl text-left border transition active:scale-[0.98] cursor-pointer space-y-2 ${
                  workedToday
                    ? 'bg-[var(--accent-soft)] border-[var(--accent)]/50'
                    : 'bg-[var(--bg-elevated)] border-[var(--border-subtle)] hover:border-[var(--accent)]/60'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="w-8 h-8 rounded-xl bg-[var(--bg-main)] border border-[var(--border-subtle)] flex items-center justify-center shrink-0">
                    <Dumbbell className="w-4 h-4 text-[var(--accent)]" />
                  </span>
                  {workedToday ? (
                    <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full bg-[var(--accent)] text-[var(--accent-fg)] text-[10px] font-extrabold">
                      <Check className="w-3 h-3 stroke-[2.8]" /> Fait
                    </span>
                  ) : (
                    <ChevronRight className="w-4 h-4 text-[var(--text-muted)]" />
                  )}
                </div>

                <div>
                  <p className="text-sm font-extrabold leading-tight">
                    {group.shortLabel}
                  </p>
                  <p className="text-[11px] text-[var(--text-secondary)] mt-0.5 tabular-nums">
                    {count} exercices · {group.zone}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  // ==========================================================================
  // ÉTAPE B : MODULES D'EXERCICES DU MUSCLE SÉLECTIONNÉ
  // ==========================================================================
  return (
    <div className="space-y-3">
      {/* Bouton retour ← Toutes les activités */}
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => {
            setSelectedMuscle(null);
            setActiveExerciseId(null);
            setSearchQuery('');
          }}
          className="inline-flex items-center gap-1.5 px-3 min-h-10 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-xs font-bold text-[var(--text-primary)] hover:border-[var(--accent)] transition cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5 text-[var(--accent)]" />
          Toutes les activités
        </button>

        <span className="text-xs font-extrabold text-[var(--accent)] truncate">
          {selectedMuscle}
        </span>
      </div>

      {/* Barre de recherche rapide (16px anti-zoom iOS) */}
      <div className="relative">
        <Search className="w-4 h-4 text-[var(--text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="search"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder={`Rechercher dans ${selectedMuscle}...`}
          aria-label={`Rechercher un exercice de ${selectedMuscle}`}
          className="repzy-input text-base pl-10 pr-10"
        />
        {searchQuery && (
          <button
            type="button"
            onClick={() => setSearchQuery('')}
            aria-label="Effacer la recherche"
            className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 flex items-center justify-center text-[var(--text-muted)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Liste des modules du muscle */}
      <div className="space-y-2.5">
        {exercisesForMuscle.map((ex) => {
          const isOpen = activeExerciseId === ex.id;
          const isLoggedToday = loggedExerciseIdsToday.has(ex.id);
          const adapted = adaptExerciseToMorphology(ex, morphologie);
          const showHowTo = showInstructionsId === ex.id;

          return (
            <article
              key={ex.id}
              className={`rounded-2xl bg-[var(--bg-elevated)] border transition overflow-hidden ${
                isOpen
                  ? 'border-[var(--accent)]/60'
                  : isLoggedToday
                    ? 'border-[var(--accent)]/35'
                    : 'border-[var(--border-subtle)]'
              }`}
            >
              <button
                type="button"
                onClick={() => handleOpenExercise(ex)}
                aria-expanded={isOpen}
                className="w-full text-left p-3.5 flex items-center justify-between gap-2.5 cursor-pointer"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <h4 className="text-sm font-bold leading-snug">{ex.name}</h4>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[var(--bg-main)] border border-[var(--border-subtle)] text-[var(--text-secondary)]">
                      {ex.equipment}
                    </span>
                  </div>
                  <p className="text-[11px] text-[var(--text-secondary)] mt-0.5 truncate">
                    {adapted.sets} × {adapted.reps} reps · {ex.targetDetail}
                  </p>
                </div>

                {isLoggedToday ? (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[var(--accent-soft)] text-[var(--accent)] text-[11px] font-extrabold shrink-0">
                    ✓ Ajouté
                  </span>
                ) : (
                  <ChevronRight
                    className={`w-4 h-4 text-[var(--text-muted)] shrink-0 transition-transform ${
                      isOpen ? 'rotate-90 text-[var(--accent)]' : ''
                    }`}
                  />
                )}
              </button>

              {isOpen && (
                <div className="px-3.5 pb-3.5 pt-2 border-t border-[var(--border-subtle)] space-y-3">
                  {/* Consignes d'exécution ("Voir comment faire") */}
                  <div className="space-y-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        setShowInstructionsId(showHowTo ? null : ex.id)
                      }
                      className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[var(--accent)] hover:underline cursor-pointer"
                    >
                      <BookOpen className="w-3.5 h-3.5" />
                      {showHowTo ? 'Masquer les consignes' : 'Voir comment faire'}
                    </button>

                    {showHowTo && (
                      <ol className="p-3 rounded-xl bg-[var(--bg-main)] border border-[var(--border-subtle)] space-y-1.5 text-xs text-[var(--text-secondary)] leading-relaxed">
                        {ex.instructions.map((step, i) => (
                          <li key={i} className="flex items-start gap-2">
                            <span className="font-extrabold text-[var(--accent)] shrink-0">
                              {i + 1}.
                            </span>
                            <span>{step}</span>
                          </li>
                        ))}
                      </ol>
                    )}
                  </div>

                  {/* Séries réglables : Poids kg + Répétitions */}
                  <div className="space-y-1.5">
                    {draftSeries.map((row, idx) => (
                      <div
                        key={idx}
                        className="flex items-center gap-1.5 p-1.5 rounded-xl bg-[var(--bg-main)] border border-[var(--border-subtle)] tabular-nums"
                      >
                        <span className="text-[11px] font-extrabold text-[var(--text-secondary)] w-7 text-center shrink-0">
                          S{idx + 1}
                        </span>

                        {/* Charge kg */}
                        <div className="flex-1 min-w-0 flex items-center justify-between gap-0.5 px-1 py-0.5 rounded-lg bg-[var(--bg-card)] border border-[var(--border-subtle)]">
                          <button
                            type="button"
                            onClick={() =>
                              handleUpdateDraftRow(idx, {
                                weightKg: Math.max(0, row.weightKg - 2.5),
                              })
                            }
                            aria-label="Retirer 2.5 kg"
                            className="w-7 h-8 rounded-md bg-[var(--bg-elevated)] text-xs font-extrabold cursor-pointer shrink-0"
                          >
                            -
                          </button>
                          <div className="flex items-baseline justify-center gap-0.5 min-w-0 flex-1">
                            <input
                              type="number"
                              step="0.5"
                              min={0}
                              value={row.weightKg}
                              onChange={(e) =>
                                handleUpdateDraftRow(idx, {
                                  weightKg: Math.max(0, Number(e.target.value)),
                                })
                              }
                              className="w-10 bg-transparent text-center font-extrabold text-sm focus:outline-none"
                            />
                            <span className="text-[10px] text-[var(--text-muted)]">
                              kg
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              handleUpdateDraftRow(idx, {
                                weightKg: row.weightKg + 2.5,
                              })
                            }
                            aria-label="Ajouter 2.5 kg"
                            className="w-7 h-8 rounded-md bg-[var(--bg-elevated)] text-xs font-extrabold cursor-pointer shrink-0"
                          >
                            +
                          </button>
                        </div>

                        {/* Répétitions */}
                        <div className="flex-1 min-w-0 flex items-center justify-between gap-0.5 px-1 py-0.5 rounded-lg bg-[var(--bg-card)] border border-[var(--border-subtle)]">
                          <button
                            type="button"
                            onClick={() =>
                              handleUpdateDraftRow(idx, {
                                reps: Math.max(1, row.reps - 1),
                              })
                            }
                            aria-label="Retirer 1 répétition"
                            className="w-7 h-8 rounded-md bg-[var(--bg-elevated)] text-xs font-extrabold cursor-pointer shrink-0"
                          >
                            -
                          </button>
                          <div className="flex items-baseline justify-center gap-0.5 min-w-0 flex-1">
                            <input
                              type="number"
                              min={1}
                              value={row.reps}
                              onChange={(e) =>
                                handleUpdateDraftRow(idx, {
                                  reps: Math.max(1, Number(e.target.value)),
                                })
                              }
                              className="w-8 bg-transparent text-center font-extrabold text-sm text-[var(--accent)] focus:outline-none"
                            />
                            <span className="text-[10px] text-[var(--text-muted)]">
                              reps
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              handleUpdateDraftRow(idx, { reps: row.reps + 1 })
                            }
                            aria-label="Ajouter 1 répétition"
                            className="w-7 h-8 rounded-md bg-[var(--bg-elevated)] text-xs font-extrabold cursor-pointer shrink-0"
                          >
                            +
                          </button>
                        </div>

                        {draftSeries.length > 1 && (
                          <button
                            type="button"
                            onClick={() => handleRemoveDraftSet(idx)}
                            aria-label="Supprimer cette série"
                            className="w-7 h-8 rounded-md text-[var(--text-muted)] hover:text-[var(--danger)] flex items-center justify-center shrink-0 cursor-pointer"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={handleAddDraftSet}
                      className="repzy-btn-secondary px-3 py-2 text-xs inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5 text-[var(--accent)]" />
                      +1 série
                    </button>

                    <button
                      type="button"
                      onClick={() => handleSaveExerciseToSession(ex)}
                      className="repzy-btn-primary flex-1 py-2.5 px-3 text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Check className="w-4 h-4 stroke-[2.5]" />
                      Enregistrer cet exercice dans la séance
                    </button>
                  </div>
                </div>
              )}
            </article>
          );
        })}

        {exercisesForMuscle.length === 0 && (
          <div className="p-4 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-xs text-[var(--text-secondary)] text-center">
            Aucun exercice trouvé pour « {searchQuery} ».
          </div>
        )}
      </div>
    </div>
  );
};

