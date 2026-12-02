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
  const [draftSets, setDraftSets] = useState<number>(4);
  const [draftReps, setDraftReps] = useState<number>(10);
  const [draftWeightKg, setDraftWeightKg] = useState<number>(0);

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
    setDraftSets(Math.max(1, adapted.sets));
    setDraftReps(Math.max(1, adapted.reps));
    setDraftWeightKg(
      ex.equipment === 'Poids du corps' ? 0 : Math.max(0, adapted.weightKg)
    );
    setActiveExerciseId(ex.id);
  };

  const handleSaveExerciseToSession = (ex: ExerciseModule) => {
    const groupMeta = MUSCLE_GROUPS.find((g) => g.name === ex.muscleGroup);
    const zoneCorps: ZoneCorps = groupMeta?.zoneCorps ?? 'haut';
    const isBodyweight = ex.equipment === 'Poids du corps';
    const safeSets = Math.max(1, Math.min(20, Math.round(draftSets)));
    const safeReps = Math.max(1, Math.min(300, Math.round(draftReps)));
    const safeWeight = isBodyweight ? 0 : Math.max(0, draftWeightKg);

    const series: SerieDeclaree[] = Array.from({ length: safeSets }, () => ({
      repsPrevues: safeReps,
      repsRealisees: safeReps,
      chargeKg: safeWeight,
      validee: true,
      plannedReps: safeReps,
      plannedWeight: safeWeight,
      completedReps: safeReps,
      completedWeight: safeWeight,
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

                  {/* Saisie ultra-simple : Répétitions + Séries (+ Poids uniquement si lesté) */}
                  {(() => {
                    const isBodyweight = ex.equipment === 'Poids du corps';
                    const totalRepsCalc = draftSets * draftReps;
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
                                  setDraftReps((r) => Math.max(1, r - 1))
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
                                value={draftReps}
                                onChange={(e) =>
                                  setDraftReps(
                                    Math.max(1, Math.min(300, Number(e.target.value) || 1))
                                  )
                                }
                                className="w-12 bg-transparent text-center font-black text-base text-[#4EE388] focus:outline-none"
                              />
                              <button
                                type="button"
                                onClick={() =>
                                  setDraftReps((r) => Math.min(300, r + 1))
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
                                  setDraftSets((s) => Math.max(1, s - 1))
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
                                value={draftSets}
                                onChange={(e) =>
                                  setDraftSets(
                                    Math.max(1, Math.min(20, Number(e.target.value) || 1))
                                  )
                                }
                                className="w-12 bg-transparent text-center font-black text-base text-[var(--text-primary)] focus:outline-none"
                              />
                              <button
                                type="button"
                                onClick={() =>
                                  setDraftSets((s) => Math.min(20, s + 1))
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
                                    setDraftWeightKg((w) =>
                                      Math.max(0, Math.round((w - 2.5) * 10) / 10)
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
                                  value={draftWeightKg}
                                  onChange={(e) =>
                                    setDraftWeightKg(
                                      Math.max(0, Number(e.target.value) || 0)
                                    )
                                  }
                                  className="w-14 bg-transparent text-center font-black text-base text-[var(--text-primary)] focus:outline-none"
                                />
                                <button
                                  type="button"
                                  onClick={() =>
                                    setDraftWeightKg(
                                      (w) => Math.round((w + 2.5) * 10) / 10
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
                          {draftSets} série{draftSets > 1 ? 's' : ''} × {draftReps}{' '}
                          reps = {totalRepsCalc} reps
                          {!isBodyweight && draftWeightKg > 0
                            ? ` · ${draftWeightKg} kg`
                            : ''}
                        </p>

                        <button
                          type="button"
                          onClick={() => handleSaveExerciseToSession(ex)}
                          className="repzy-btn-primary w-full py-3 px-4 text-xs sm:text-sm inline-flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <Check className="w-4 h-4 stroke-[2.6]" />
                          Enregistrer cet exercice dans la séance
                        </button>
                      </div>
                    );
                  })()}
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

