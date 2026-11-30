import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Activity,
  Bike,
  Calendar,
  CheckCircle2,
  ChevronRight,
  Clock,
  Dumbbell,
  Flame,
  Footprints,
  Gauge,
  HardDrive,
  MapPin,
  Navigation,
  Search,
  Trash2,
  Trophy,
  X,
} from 'lucide-react';
import {
  CARDIO_ACTIVITIES,
  formatCardioDuration,
  type CardioActivityType,
} from '../lib/cardioEngine';
import {
  storageService,
  type CardioRouteCoord,
  type CardioSessionRecord,
  type SeanceEnregistree,
} from '../services/storageService';
import { ExerciseLabel } from './ExerciseLabel';

export interface UnifiedHistorySectionProps {
  workouts?: SeanceEnregistree[];
  cardioSessions?: CardioSessionRecord[];
  onDeleteWorkout?: (id: number) => Promise<void>;
  onDeleteCardioSession?: (id: number) => Promise<void>;
}

type HistoryFilter = 'all' | 'strength' | 'cardio';

type UnifiedHistoryItem =
  | {
      key: string;
      kind: 'strength';
      dateISO: string;
      sortTimestampMs: number;
      monthKey: string;
      monthLabel: string;
      workout: SeanceEnregistree;
    }
  | {
      key: string;
      kind: 'cardio';
      dateISO: string;
      sortTimestampMs: number;
      monthKey: string;
      monthLabel: string;
      cardio: CardioSessionRecord;
    };

const CARDIO_ICONS: Record<
  CardioActivityType,
  React.ComponentType<{ className?: string }>
> = {
  course_exterieur: Footprints,
  velo_exterieur: Bike,
  marche_rapide: Navigation,
  course_tapis: Gauge,
};

function normalizeText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function parseTimestampMs(dateISO: string, ...isoCandidates: Array<string | undefined>): number {
  for (const iso of isoCandidates) {
    if (iso) {
      const parsed = Date.parse(iso);
      if (!Number.isNaN(parsed)) return parsed;
    }
  }
  const fallback = Date.parse(`${dateISO}T12:00:00Z`);
  return Number.isNaN(fallback) ? 0 : fallback;
}

function formatMonthLabel(dateISO: string): string {
  const [y, m] = dateISO.split('-').map(Number);
  const dt = new Date(Date.UTC(y || 2026, (m || 1) - 1, 1));
  const raw = new Intl.DateTimeFormat('fr-FR', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(dt);
  return raw.charAt(0).toUpperCase() + raw.slice(1);
}

function formatDateFullFr(dateISO: string): string {
  const [y, m, d] = dateISO.split('-').map(Number);
  const dt = new Date(Date.UTC(y || 2026, (m || 1) - 1, d || 1));
  const raw = new Intl.DateTimeFormat('fr-FR', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(dt);
  return raw.charAt(0).toUpperCase() + raw.slice(1);
}

function formatTimeRange(startedAt?: string, endedAt?: string): string | null {
  const fmt = (iso?: string) => {
    if (!iso) return null;
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return null;
    return d.toLocaleTimeString('fr-FR', {
      hour: '2-digit',
      minute: '2-digit',
    });
  };
  const s = fmt(startedAt);
  const e = fmt(endedAt);
  if (s && e) return `${s} - ${e}`;
  return s ?? e;
}

function computeWorkoutDiscipline(workout: SeanceEnregistree): number | null {
  if (typeof workout.disciplineRatePct === 'number') {
    const hasPlanned = workout.exercices.some((ex) =>
      ex.series.some((s) => (s.plannedReps ?? s.repsPrevues ?? 0) > 0)
    );
    if (hasPlanned || workout.disciplineRatePct > 0) {
      return workout.disciplineRatePct;
    }
  }
  let plannedTotal = 0;
  let completedTotal = 0;
  for (const ex of workout.exercices) {
    for (const s of ex.series) {
      const planned = s.plannedReps ?? s.repsPrevues ?? 0;
      const completed = s.completedReps ?? s.repsRealisees ?? 0;
      if (planned > 0) {
        plannedTotal += planned;
        completedTotal += Math.min(completed, planned);
      }
    }
  }
  if (plannedTotal <= 0) return null;
  return Math.round((completedTotal / plannedTotal) * 100);
}

function buildSvgRoute(routePoints: CardioRouteCoord[]): {
  points: string;
  first: [number, number];
  last: [number, number];
} | null {
  if (!routePoints || routePoints.length < 2) return null;
  const lats = routePoints.map((p) => p.lat);
  const lons = routePoints.map((p) => p.lon);
  const minLat = Math.min(...lats);
  const maxLat = Math.max(...lats);
  const minLon = Math.min(...lons);
  const maxLon = Math.max(...lons);
  const spanLat = Math.max(0.0001, maxLat - minLat);
  const spanLon = Math.max(0.0001, maxLon - minLon);

  const width = 280;
  const height = 120;
  const pad = 14;

  const coords: Array<[number, number]> = routePoints.map((p) => {
    const x = pad + ((p.lon - minLon) / spanLon) * (width - pad * 2);
    const y = height - pad - ((p.lat - minLat) / spanLat) * (height - pad * 2);
    return [Number(x.toFixed(1)), Number(y.toFixed(1))];
  });

  return {
    points: coords.map(([x, y]) => `${x},${y}`).join(' '),
    first: coords[0],
    last: coords[coords.length - 1],
  };
}

export const UnifiedHistorySection: React.FC<UnifiedHistorySectionProps> = ({
  workouts: workoutsProp,
  cardioSessions: cardioProp,
  onDeleteWorkout,
  onDeleteCardioSession,
}) => {
  const [localWorkouts, setLocalWorkouts] = useState<SeanceEnregistree[]>([]);
  const [localCardio, setLocalCardio] = useState<CardioSessionRecord[]>([]);
  const [filter, setFilter] = useState<HistoryFilter>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedItem, setSelectedItem] = useState<UnifiedHistoryItem | null>(
    null
  );
  const [confirmDelete, setConfirmDelete] = useState<boolean>(false);
  const [isDeleting, setIsDeleting] = useState<boolean>(false);

  const usesExternalWorkouts = workoutsProp !== undefined;
  const usesExternalCardio = cardioProp !== undefined;

  useEffect(() => {
    if (usesExternalWorkouts && usesExternalCardio) return;
    let active = true;
    const loadFromDexie = async () => {
      try {
        const [w, c] = await Promise.all([
          usesExternalWorkouts
            ? Promise.resolve<SeanceEnregistree[]>([])
            : storageService.getWorkouts(),
          usesExternalCardio
            ? Promise.resolve<CardioSessionRecord[]>([])
            : storageService.getCardioSessions(),
        ]);
        if (!active) return;
        if (!usesExternalWorkouts) setLocalWorkouts(w);
        if (!usesExternalCardio) setLocalCardio(c);
      } catch {
        // Ignore IndexedDB errors
      }
    };
    void loadFromDexie();
    return () => {
      active = false;
    };
  }, [usesExternalWorkouts, usesExternalCardio]);

  // Fermer la modale avec Échap
  useEffect(() => {
    if (!selectedItem) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSelectedItem(null);
        setConfirmDelete(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedItem]);

  const workouts = workoutsProp ?? localWorkouts;
  const cardioSessions = cardioProp ?? localCardio;

  const allItems = useMemo<UnifiedHistoryItem[]>(() => {
    const items: UnifiedHistoryItem[] = [];

    for (const w of workouts) {
      const monthKey = w.dateISO.slice(0, 7);
      items.push({
        key: `strength-${w.id ?? `${w.dateISO}-${w.horodatageISO}`}`,
        kind: 'strength',
        dateISO: w.dateISO,
        sortTimestampMs: parseTimestampMs(
          w.dateISO,
          w.endedAt,
          w.horodatageISO,
          w.startedAt
        ),
        monthKey,
        monthLabel: formatMonthLabel(w.dateISO),
        workout: w,
      });
    }

    for (const c of cardioSessions) {
      const monthKey = c.dateISO.slice(0, 7);
      items.push({
        key: `cardio-${c.id ?? `${c.dateISO}-${c.endedAt}`}`,
        kind: 'cardio',
        dateISO: c.dateISO,
        sortTimestampMs: parseTimestampMs(c.dateISO, c.endedAt, c.startedAt),
        monthKey,
        monthLabel: formatMonthLabel(c.dateISO),
        cardio: c,
      });
    }

    return items.sort((a, b) => {
      if (b.sortTimestampMs !== a.sortTimestampMs) {
        return b.sortTimestampMs - a.sortTimestampMs;
      }
      return b.dateISO.localeCompare(a.dateISO);
    });
  }, [workouts, cardioSessions]);

  const filteredItems = useMemo(() => {
    const q = normalizeText(searchQuery);

    return allItems.filter((item) => {
      if (filter === 'strength' && item.kind !== 'strength') return false;
      if (filter === 'cardio' && item.kind !== 'cardio') return false;

      if (!q) return true;

      if (item.kind === 'strength') {
        const haystack = [
          item.workout.programmeNom,
          item.dateISO,
          'musculation',
          'salle',
          ...item.workout.exercices.flatMap((ex) => [
            ex.nom,
            ex.groupeMusculaire,
          ]),
        ]
          .map(normalizeText)
          .join(' ');
        return haystack.includes(q);
      }

      const meta = CARDIO_ACTIVITIES[item.cardio.activity];
      const haystack = [
        meta.label,
        meta.shortLabel,
        item.cardio.activity,
        item.dateISO,
        'cardio',
        item.cardio.isManualMode ? 'manuel tapis' : 'gps',
      ]
        .map(normalizeText)
        .join(' ');
      return haystack.includes(q);
    });
  }, [allItems, filter, searchQuery]);

  const groupedByMonth = useMemo(() => {
    const groups: Array<{
      monthKey: string;
      monthLabel: string;
      items: UnifiedHistoryItem[];
    }> = [];
    const indexByMonth = new Map<string, number>();

    for (const item of filteredItems) {
      const existingIdx = indexByMonth.get(item.monthKey);
      if (existingIdx !== undefined) {
        groups[existingIdx].items.push(item);
      } else {
        indexByMonth.set(item.monthKey, groups.length);
        groups.push({
          monthKey: item.monthKey,
          monthLabel: item.monthLabel,
          items: [item],
        });
      }
    }

    return groups;
  }, [filteredItems]);

  const totalVolumeAllTime = useMemo(
    () => workouts.reduce((sum, w) => sum + w.volumeTotalKg, 0),
    [workouts]
  );

  const totalCardioKmAllTime = useMemo(
    () =>
      Math.round(
        cardioSessions.reduce((sum, c) => sum + c.distanceKm, 0) * 100
      ) / 100,
    [cardioSessions]
  );

  const handleOpenDetail = (item: UnifiedHistoryItem) => {
    setConfirmDelete(false);
    setSelectedItem(item);
  };

  const handleCloseDetail = () => {
    setSelectedItem(null);
    setConfirmDelete(false);
  };

  const handleConfirmDelete = async () => {
    if (!selectedItem || isDeleting) return;
    setIsDeleting(true);
    try {
      if (selectedItem.kind === 'strength') {
        const id = selectedItem.workout.id;
        if (id !== undefined) {
          if (onDeleteWorkout) {
            await onDeleteWorkout(id);
          } else {
            await storageService.deleteWorkout(id);
            setLocalWorkouts((prev) => prev.filter((w) => w.id !== id));
          }
        }
      } else {
        const id = selectedItem.cardio.id;
        if (id !== undefined) {
          if (onDeleteCardioSession) {
            await onDeleteCardioSession(id);
          } else {
            await storageService.deleteCardioSession(id);
            setLocalCardio((prev) => prev.filter((c) => c.id !== id));
          }
        }
      }
      handleCloseDetail();
    } finally {
      setIsDeleting(false);
    }
  };

  const selectedCardioSvg = useMemo(() => {
    if (!selectedItem || selectedItem.kind !== 'cardio') return null;
    return buildSvgRoute(selectedItem.cardio.routePoints);
  }, [selectedItem]);

  return (
    <section className="repzy-card p-4 sm:p-5 space-y-4">
      {/* En-tête + Indicateur Hors-Ligne & Compteur */}
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Calendar className="w-4 h-4 text-[var(--accent)] shrink-0" />
            <h3 className="text-sm sm:text-base font-extrabold tracking-tight">
              Historique Unifié
            </h3>
          </div>
          <span className="text-xs font-extrabold px-2.5 py-1 rounded-full bg-[var(--bg-elevated)] border border-[var(--border-subtle)] tabular-nums">
            {allItems.length} activité{allItems.length > 1 ? 's' : ''}
          </span>
        </div>

        {/* Badge Mémoire locale 100 % hors-ligne */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#4EE388]/12 border border-[#4EE388]/30 text-[11px] font-bold text-[var(--accent)]">
            <HardDrive className="w-3.5 h-3.5 shrink-0" />
            Mémoire locale • Disponible 100 % hors-ligne
          </span>

          {allItems.length > 0 && (
            <span className="text-[11px] text-[var(--text-secondary)] font-semibold tabular-nums">
              {totalVolumeAllTime.toLocaleString('fr-FR')} kg ·{' '}
              {totalCardioKmAllTime.toFixed(2)} km
            </span>
          )}
        </div>
      </div>

      {/* Filtres rapides (style segmenté iOS sur fond #000000 / --bg-main) */}
      <div
        role="tablist"
        aria-label="Filtrer l'historique"
        className="grid grid-cols-3 p-1 rounded-2xl bg-[var(--bg-main)] border border-[var(--border-subtle)]"
      >
        {(
          [
            { key: 'all', label: `Tout (${allItems.length})` },
            { key: 'strength', label: `Musculation (${workouts.length})` },
            {
              key: 'cardio',
              label: `Course & Vélo (${cardioSessions.length})`,
            },
          ] as Array<{ key: HistoryFilter; label: string }>
        ).map((tab) => {
          const active = filter === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setFilter(tab.key)}
              className={`min-h-10 px-1.5 rounded-xl text-[11px] sm:text-xs font-extrabold transition cursor-pointer truncate ${
                active
                  ? 'bg-[var(--bg-elevated)] text-[var(--accent)] border border-[var(--border-subtle)] shadow-sm'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Barre de recherche rapide (text-base 16px anti-zoom iOS) */}
      <div className="relative">
        <Search className="w-4 h-4 text-[var(--text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="search"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Rechercher un exercice (Squat, Pompes) ou Course, Vélo..."
          aria-label="Rechercher dans l'historique"
          className="repzy-input text-base pl-10 pr-10"
        />
        {searchQuery && (
          <button
            type="button"
            onClick={() => setSearchQuery('')}
            aria-label="Effacer la recherche"
            className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-lg flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Liste chronologique regroupée par mois ou État vide propre */}
      {allItems.length === 0 ? (
        <div className="p-5 rounded-2xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-center space-y-2">
          <p className="text-sm font-bold text-[var(--text-primary)]">
            0 activité archivée pour le moment
          </p>
          <p className="text-xs text-[var(--text-secondary)] leading-relaxed max-w-sm mx-auto">
            Toutes tes séances de musculation et sorties Course &amp; Vélo seront
            automatiquement enregistrées ici en mémoire locale, consultables même
            sans connexion.
          </p>
        </div>
      ) : groupedByMonth.length === 0 ? (
        <div className="p-5 rounded-2xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-center space-y-2.5">
          <p className="text-xs font-semibold text-[var(--text-secondary)]">
            Aucune activité ne correspond à ta recherche ou à ce filtre.
          </p>
          <button
            type="button"
            onClick={() => {
              setFilter('all');
              setSearchQuery('');
            }}
            className="repzy-btn-secondary px-3.5 py-2 text-xs cursor-pointer"
          >
            Réinitialiser les filtres
          </button>
        </div>
      ) : (
        <div className="space-y-5">
          {groupedByMonth.map((group) => (
            <div key={group.monthKey} className="space-y-2.5">
              <div className="flex items-center justify-between px-0.5">
                <h4 className="text-[11px] font-extrabold uppercase tracking-wider text-[var(--text-secondary)]">
                  {group.monthLabel}
                </h4>
                <span className="text-[11px] text-[var(--text-muted)] tabular-nums">
                  {group.items.length} entrée{group.items.length > 1 ? 's' : ''}
                </span>
              </div>

              <div className="space-y-2">
                {group.items.map((item) => {
                  if (item.kind === 'strength') {
                    const w = item.workout;
                    const range = formatTimeRange(
                      w.startedAt,
                      w.endedAt ?? w.horodatageISO
                    );
                    const discipline = computeWorkoutDiscipline(w);

                    return (
                      <button
                        key={item.key}
                        type="button"
                        onClick={() => handleOpenDetail(item)}
                        className="w-full text-left p-3.5 rounded-2xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] hover:border-[var(--accent)]/60 active:scale-[0.99] transition space-y-2 cursor-pointer"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span className="w-9 h-9 rounded-xl bg-[#4EE388]/12 border border-[#4EE388]/25 flex items-center justify-center shrink-0">
                              <Dumbbell className="w-4 h-4 text-[var(--accent)]" />
                            </span>
                            <div className="min-w-0">
                              <p className="text-sm font-extrabold truncate">
                                {w.programmeNom}
                              </p>
                              <p className="text-[11px] text-[var(--text-secondary)] tabular-nums truncate">
                                {formatDateFullFr(w.dateISO)}
                                {range ? ` · ${range}` : ''}
                              </p>
                            </div>
                          </div>
                          <ChevronRight className="w-4 h-4 text-[var(--text-muted)] shrink-0 mt-1" />
                        </div>

                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 text-[11px] tabular-nums">
                          <div className="px-2.5 py-1.5 rounded-lg bg-[var(--bg-main)] border border-[var(--border-subtle)]">
                            <span className="text-[var(--text-muted)] block text-[10px]">
                              Durée
                            </span>
                            <strong className="font-bold">
                              {w.durationSeconds
                                ? formatCardioDuration(w.durationSeconds, false)
                                : `${w.dureeMinutes} min`}
                            </strong>
                          </div>
                          <div className="px-2.5 py-1.5 rounded-lg bg-[var(--bg-main)] border border-[var(--border-subtle)]">
                            <span className="text-[var(--text-muted)] block text-[10px]">
                              Exercices
                            </span>
                            <strong className="font-bold">
                              {w.exercices.length} exo
                              {w.exercices.length > 1 ? 's' : ''}
                            </strong>
                          </div>
                          <div className="px-2.5 py-1.5 rounded-lg bg-[var(--bg-main)] border border-[var(--border-subtle)]">
                            <span className="text-[var(--text-muted)] block text-[10px]">
                              Volume
                            </span>
                            <strong className="font-bold text-[var(--accent)]">
                              {w.volumeTotalKg.toLocaleString('fr-FR')} kg
                            </strong>
                          </div>
                          <div className="px-2.5 py-1.5 rounded-lg bg-[var(--bg-main)] border border-[var(--border-subtle)]">
                            <span className="text-[var(--text-muted)] block text-[10px]">
                              Discipline
                            </span>
                            <strong className="font-bold">
                              {discipline !== null ? `${discipline}%` : '—'}
                            </strong>
                          </div>
                        </div>
                      </button>
                    );
                  }

                  const c = item.cardio;
                  const meta = CARDIO_ACTIVITIES[c.activity];
                  const Icon = CARDIO_ICONS[c.activity];
                  const range = formatTimeRange(c.startedAt, c.endedAt);

                  return (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => handleOpenDetail(item)}
                      className="w-full text-left p-3.5 rounded-2xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] hover:border-[var(--accent)]/60 active:scale-[0.99] transition space-y-2 cursor-pointer"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="w-9 h-9 rounded-xl bg-[#4EE388]/12 border border-[#4EE388]/25 flex items-center justify-center shrink-0">
                            <Icon className="w-4 h-4 text-[var(--accent)]" />
                          </span>
                          <div className="min-w-0">
                            <p className="text-sm font-extrabold truncate">
                              {meta.label}
                            </p>
                            <p className="text-[11px] text-[var(--text-secondary)] tabular-nums truncate">
                              {formatDateFullFr(c.dateISO)}
                              {range ? ` · ${range}` : ''}
                            </p>
                          </div>
                        </div>
                        <ChevronRight className="w-4 h-4 text-[var(--text-muted)] shrink-0 mt-1" />
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 text-[11px] tabular-nums">
                        <div className="px-2.5 py-1.5 rounded-lg bg-[var(--bg-main)] border border-[var(--border-subtle)]">
                          <span className="text-[var(--text-muted)] block text-[10px]">
                            Distance
                          </span>
                          <strong className="font-bold text-[var(--accent)]">
                            {c.distanceKm.toFixed(2)} km
                          </strong>
                        </div>
                        <div className="px-2.5 py-1.5 rounded-lg bg-[var(--bg-main)] border border-[var(--border-subtle)]">
                          <span className="text-[var(--text-muted)] block text-[10px]">
                            Durée
                          </span>
                          <strong className="font-bold">
                            {formatCardioDuration(c.durationSeconds, true)}
                          </strong>
                        </div>
                        <div className="px-2.5 py-1.5 rounded-lg bg-[var(--bg-main)] border border-[var(--border-subtle)]">
                          <span className="text-[var(--text-muted)] block text-[10px]">
                            {meta.primaryMetric === 'speed'
                              ? 'Vitesse moy.'
                              : 'Allure moy.'}
                          </span>
                          <strong className="font-bold">
                            {meta.primaryMetric === 'speed'
                              ? `${c.avgSpeedKmh} km/h`
                              : c.avgPaceFormatted}
                          </strong>
                        </div>
                        <div className="px-2.5 py-1.5 rounded-lg bg-[var(--bg-main)] border border-[var(--border-subtle)]">
                          <span className="text-[var(--text-muted)] block text-[10px]">
                            Calories
                          </span>
                          <strong className="font-bold">
                            {c.caloriesKcal} kcal
                          </strong>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* ====================================================================
       * TIROIR / MODALE DE DÉTAIL COMPLET AU TOUCHER (z-[60])
       * ==================================================================== */}
      {selectedItem &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="unified-history-detail-title"
            onClick={handleCloseDetail}
            className="fixed inset-0 z-[60] bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full sm:max-w-lg max-h-[88dvh] overflow-y-auto rounded-t-3xl sm:rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] space-y-4 repzy-tab-enter"
            >
              {selectedItem.kind === 'strength' ? (
                (() => {
                  const w = selectedItem.workout;
                  const range = formatTimeRange(
                    w.startedAt,
                    w.endedAt ?? w.horodatageISO
                  );
                  const discipline = computeWorkoutDiscipline(w);

                  return (
                    <>
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-[var(--accent)]">
                            <Dumbbell className="w-3.5 h-3.5" />
                            Séance Musculation
                          </span>
                          <h3
                            id="unified-history-detail-title"
                            className="text-lg font-black leading-tight mt-0.5"
                          >
                            {w.programmeNom}
                          </h3>
                          <p className="text-xs text-[var(--text-secondary)] tabular-nums mt-0.5 flex items-center gap-1.5">
                            <Clock className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
                            {formatDateFullFr(w.dateISO)}
                            {range ? ` · ${range}` : ''}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={handleCloseDetail}
                          aria-label="Fermer la fiche"
                          className="w-11 h-11 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] flex items-center justify-center shrink-0 cursor-pointer"
                        >
                          <X className="w-5 h-5" />
                        </button>
                      </div>

                      {/* Synthèse 4 KPI */}
                      <div className="grid grid-cols-2 gap-2.5 tabular-nums">
                        <div className="p-3 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)]">
                          <span className="text-[11px] text-[var(--text-secondary)]">
                            Durée totale
                          </span>
                          <p className="text-lg font-black">
                            {w.durationSeconds
                              ? formatCardioDuration(w.durationSeconds, false)
                              : `${w.dureeMinutes} min`}
                          </p>
                        </div>
                        <div className="p-3 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)]">
                          <span className="text-[11px] text-[var(--text-secondary)]">
                            Volume total
                          </span>
                          <p className="text-lg font-black text-[var(--accent)]">
                            {w.volumeTotalKg.toLocaleString('fr-FR')} kg
                          </p>
                        </div>
                        <div className="p-3 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)]">
                          <span className="text-[11px] text-[var(--text-secondary)]">
                            Discipline Annoncé vs Réalisé
                          </span>
                          <p className="text-lg font-black">
                            {discipline !== null ? `${discipline}%` : '—'}
                          </p>
                        </div>
                        <div className="p-3 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)]">
                          <span className="text-[11px] text-[var(--text-secondary)]">
                            Exercices validés
                          </span>
                          <p className="text-lg font-black">
                            {w.exercices.length}
                          </p>
                        </div>
                      </div>

                      {/* Détail complet de chaque exercice et chaque série */}
                      <div className="space-y-3">
                        <p className="text-[11px] font-extrabold uppercase tracking-wider text-[var(--text-secondary)]">
                          Détail des séries &amp; records 1RM
                        </p>

                        {w.exercices.map((ex) => (
                          <div
                            key={ex.exerciceId}
                            className="p-3.5 rounded-2xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] space-y-2.5"
                          >
                            <div className="flex flex-wrap items-start justify-between gap-2">
                              <div className="min-w-0">
                                <ExerciseLabel
                                  name={ex.nom}
                                  variant="inline"
                                  className="text-sm font-extrabold"
                                />
                                <p className="text-[11px] text-[var(--text-secondary)]">
                                  {ex.groupeMusculaire}
                                </p>
                              </div>
                              <div className="flex items-center gap-1.5 tabular-nums">
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#4EE388]/12 text-[var(--accent)] text-[11px] font-bold">
                                  <Trophy className="w-3 h-3" />
                                  1RM :{' '}
                                  {ex.meilleur1RM > 0
                                    ? `${ex.meilleur1RM} kg`
                                    : '—'}
                                </span>
                              </div>
                            </div>

                            {ex.series.length > 0 && (
                              <div className="rounded-xl bg-[var(--bg-main)] border border-[var(--border-subtle)] overflow-hidden text-xs tabular-nums">
                                <div className="grid grid-cols-12 px-2.5 py-1.5 text-[10px] font-bold uppercase text-[var(--text-muted)] border-b border-[var(--border-subtle)]">
                                  <span className="col-span-2">Série</span>
                                  <span className="col-span-5">Annoncé</span>
                                  <span className="col-span-5 text-right">
                                    Réalisé
                                  </span>
                                </div>
                                {ex.series.map((s, idx) => {
                                  const plannedReps =
                                    s.plannedReps ?? s.repsPrevues ?? 0;
                                  const plannedWeight =
                                    s.plannedWeight ?? s.chargeKg ?? 0;
                                  const completedReps =
                                    s.completedReps ?? s.repsRealisees ?? 0;
                                  const completedWeight =
                                    s.completedWeight ?? s.chargeKg ?? 0;
                                  const hitTarget =
                                    completedReps >= plannedReps &&
                                    completedWeight >= plannedWeight &&
                                    completedReps > 0;

                                  return (
                                    <div
                                      key={idx}
                                      className="grid grid-cols-12 items-center px-2.5 py-2 border-b last:border-b-0 border-[var(--border-subtle)]"
                                    >
                                      <span className="col-span-2 font-bold text-[var(--text-secondary)]">
                                        #{idx + 1}
                                      </span>
                                      <span className="col-span-5 text-[var(--text-secondary)]">
                                        {plannedReps} ×{' '}
                                        {plannedWeight > 0
                                          ? `${plannedWeight} kg`
                                          : 'PDC'}
                                      </span>
                                      <span
                                        className={`col-span-5 text-right font-bold inline-flex items-center justify-end gap-1 ${
                                          hitTarget
                                            ? 'text-[var(--accent)]'
                                            : 'text-[var(--text-primary)]'
                                        }`}
                                      >
                                        {hitTarget && (
                                          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                                        )}
                                        {completedReps} ×{' '}
                                        {completedWeight > 0
                                          ? `${completedWeight} kg`
                                          : 'PDC'}
                                      </span>
                                    </div>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    </>
                  );
                })()
              ) : (
                (() => {
                  const c = selectedItem.cardio;
                  const meta = CARDIO_ACTIVITIES[c.activity];
                  const Icon = CARDIO_ICONS[c.activity];
                  const range = formatTimeRange(c.startedAt, c.endedAt);

                  return (
                    <>
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-[var(--accent)]">
                            <Icon className="w-3.5 h-3.5" />
                            Sortie Course &amp; Vélo
                          </span>
                          <h3
                            id="unified-history-detail-title"
                            className="text-lg font-black leading-tight mt-0.5"
                          >
                            {meta.label}
                          </h3>
                          <p className="text-xs text-[var(--text-secondary)] tabular-nums mt-0.5 flex items-center gap-1.5">
                            <Clock className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
                            {formatDateFullFr(c.dateISO)}
                            {range ? ` · ${range}` : ''}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={handleCloseDetail}
                          aria-label="Fermer la fiche"
                          className="w-11 h-11 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] flex items-center justify-center shrink-0 cursor-pointer"
                        >
                          <X className="w-5 h-5" />
                        </button>
                      </div>

                      {/* Synthèse 4 KPI Cardio */}
                      <div className="grid grid-cols-2 gap-2.5 tabular-nums">
                        <div className="p-3 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)]">
                          <span className="text-[11px] text-[var(--text-secondary)]">
                            Distance exacte
                          </span>
                          <p className="text-xl font-black text-[var(--accent)]">
                            {c.distanceKm.toFixed(2)} km
                          </p>
                        </div>
                        <div className="p-3 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)]">
                          <span className="text-[11px] text-[var(--text-secondary)]">
                            Durée
                          </span>
                          <p className="text-xl font-black">
                            {formatCardioDuration(c.durationSeconds, true)}
                          </p>
                        </div>
                        <div className="p-3 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)]">
                          <span className="text-[11px] text-[var(--text-secondary)]">
                            {meta.primaryMetric === 'speed'
                              ? 'Vitesse moyenne'
                              : 'Allure moyenne'}
                          </span>
                          <p className="text-base font-black">
                            {meta.primaryMetric === 'speed'
                              ? `${c.avgSpeedKmh} km/h`
                              : c.avgPaceFormatted}
                          </p>
                        </div>
                        <div className="p-3 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)]">
                          <span className="text-[11px] text-[var(--text-secondary)] flex items-center gap-1">
                            <Flame className="w-3 h-3 text-[var(--accent)]" />
                            Calories brûlées
                          </span>
                          <p className="text-base font-black">
                            {c.caloriesKcal} kcal
                          </p>
                        </div>
                      </div>

                      {/* Tracé vectoriel SVG hors-ligne */}
                      {selectedCardioSvg ? (
                        <div className="p-3.5 rounded-2xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] space-y-2">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-bold inline-flex items-center gap-1.5">
                              <MapPin className="w-3.5 h-3.5 text-[var(--accent)]" />
                              Tracé GPS enregistré
                            </span>
                            <span className="text-[11px] text-[var(--text-secondary)] tabular-nums">
                              {c.routePoints.length} points (hors-ligne)
                            </span>
                          </div>
                          <svg
                            viewBox="0 0 280 120"
                            className="w-full h-32 rounded-xl bg-[#000000] border border-[#1C1C1C]"
                            role="img"
                            aria-label="Tracé vectoriel du parcours enregistré"
                          >
                            <polyline
                              fill="none"
                              stroke="#4EE388"
                              strokeWidth="3"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              points={selectedCardioSvg.points}
                            />
                            <circle
                              cx={selectedCardioSvg.first[0]}
                              cy={selectedCardioSvg.first[1]}
                              r="4"
                              fill="#FFFFFF"
                            />
                            <circle
                              cx={selectedCardioSvg.last[0]}
                              cy={selectedCardioSvg.last[1]}
                              r="4.5"
                              fill="#4EE388"
                            />
                          </svg>
                        </div>
                      ) : (
                        <div className="p-3 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-xs text-[var(--text-secondary)] flex items-center gap-2">
                          <Activity className="w-4 h-4 text-[var(--accent)] shrink-0" />
                          {c.isManualMode
                            ? 'Sortie enregistrée en mode intérieur / saisie manuelle (sans tracé GPS).'
                            : 'Aucun tracé GPS enregistré pour cette sortie.'}
                        </div>
                      )}

                      {/* Temps par kilomètre (Splits) */}
                      {c.splits.length > 0 && (
                        <div className="p-3.5 rounded-2xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] space-y-2">
                          <p className="text-[11px] font-extrabold uppercase tracking-wider text-[var(--text-secondary)]">
                            Temps par kilomètre (Splits)
                          </p>
                          <div className="divide-y divide-[var(--border-subtle)] text-xs tabular-nums">
                            {c.splits.map((sp) => (
                              <div
                                key={sp.kmNumber}
                                className="py-2 flex items-center justify-between"
                              >
                                <span className="font-extrabold text-[var(--accent)]">
                                  Km {sp.kmNumber}
                                </span>
                                <span className="font-bold">
                                  {sp.paceFormatted}
                                </span>
                                <span className="text-[var(--text-secondary)]">
                                  Cumul{' '}
                                  {formatCardioDuration(
                                    sp.cumulativeSeconds,
                                    false
                                  )}
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </>
                  );
                })()
              )}

              {/* Zone discrète : Supprimer cette séance (avec confirmation) */}
              <div className="pt-3 border-t border-[var(--border-subtle)] flex flex-col gap-2">
                {!confirmDelete ? (
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(true)}
                    className="w-full min-h-11 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--danger)] hover:border-[var(--danger)]/50 inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Supprimer cette séance
                  </button>
                ) : (
                  <div className="p-3 rounded-xl bg-[var(--danger)]/10 border border-[var(--danger)]/35 space-y-2.5">
                    <p className="text-xs font-bold text-[var(--danger)] text-center">
                      Effacer définitivement cette séance de la mémoire locale ?
                    </p>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setConfirmDelete(false)}
                        disabled={isDeleting}
                        className="repzy-btn-secondary min-h-10 text-xs cursor-pointer"
                      >
                        Annuler
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleConfirmDelete()}
                        disabled={isDeleting}
                        className="min-h-10 rounded-xl bg-[var(--danger)] text-white text-xs font-extrabold cursor-pointer disabled:opacity-60"
                      >
                        {isDeleting ? 'Suppression…' : 'Confirmer'}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>,
          document.body
        )}
    </section>
  );
};

