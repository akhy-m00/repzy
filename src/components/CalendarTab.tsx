import React, { useMemo, useState } from 'react';
import {
  ArrowRightLeft,
  Calendar as CalendarIcon,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  FileDown,
  History,
  Play,
  Plus,
  Trash2,
} from 'lucide-react';
import { addDaysISO, type EntreePesee, type ProfilUtilisateur } from '../lib/fitnessEngine';
import {
  analyzeWeeklyReport,
  getMondayISO,
  getWeekDatesISO,
  JOURS_SEMAINE_FR,
} from '../lib/weeklyReportEngine';
import { computeStreaksAndBadges } from '../lib/badgesEngine';
import { PROGRAMMES_DEFAUT } from '../data/defaultWorkouts';
import type {
  CardioSessionRecord,
  SeanceEnregistree,
  SeancePlanifiee,
} from '../services/storageService';
import { CARDIO_ACTIVITIES, formatCardioDuration } from '../lib/cardioEngine';
import { UnifiedHistorySection } from './UnifiedHistorySection';

interface CalendarTabProps {
  profile: ProfilUtilisateur;
  plannedSessions: SeancePlanifiee[];
  workouts: SeanceEnregistree[];
  cardioSessions: CardioSessionRecord[];
  weighIns: EntreePesee[];
  onAddPlannedSession: (session: Omit<SeancePlanifiee, 'id'>) => Promise<void>;
  onRescheduleSession: (
    id: number,
    newDateISO: string,
    newTime?: string
  ) => Promise<void>;
  onDeletePlannedSession: (id: number) => Promise<void>;
  onStartPlannedWorkout: (session: SeancePlanifiee) => void;
  onDeleteWorkout?: (id: number) => Promise<void>;
  onDeleteCardioSession?: (id: number) => Promise<void>;
}

function formatDateFrDayMonth(dateISO: string): string {
  const [y, m, d] = dateISO.split('-').map(Number);
  const dt = new Date(Date.UTC(y, (m || 1) - 1, d || 1));
  return new Intl.DateTimeFormat('fr-FR', {
    day: '2-digit',
    month: 'short',
    timeZone: 'UTC',
  }).format(dt);
}

function formatHourRange(startedAt?: string, endedAt?: string): string | null {
  if (!startedAt && !endedAt) return null;
  const fmt = (iso?: string) => {
    if (!iso) return null;
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return null;
    return d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  };
  const s = fmt(startedAt);
  const e = fmt(endedAt);
  if (s && e) return `${s} – ${e}`;
  return e ? `Fin ${e}` : s;
}

export const CalendarTab: React.FC<CalendarTabProps> = ({
  profile,
  plannedSessions,
  workouts,
  cardioSessions,
  weighIns,
  onAddPlannedSession,
  onRescheduleSession,
  onDeletePlannedSession,
  onStartPlannedWorkout,
  onDeleteWorkout,
  onDeleteCardioSession,
}) => {
  const [calendarSubView, setCalendarSubView] = useState<'week' | 'history'>(
    'week'
  );
  const totalArchivedActivities = workouts.length + cardioSessions.length;
  const todayISO = useMemo(() => new Date().toISOString().slice(0, 10), []);
  const currentMondayISO = useMemo(() => getMondayISO(todayISO), [todayISO]);

  const [weekStartISO, setWeekStartISO] = useState<string>(currentMondayISO);
  const [planningDayISO, setPlanningDayISO] = useState<string | null>(null);
  const [plannedTime, setPlannedTime] = useState<string>('18:30');
  const [selectedProgramId, setSelectedProgramId] = useState<string>(
    PROGRAMMES_DEFAUT[0].id
  );
  const [customTitle, setCustomTitle] = useState<string>('');

  // État pour déplacer une séance vers une date précise
  const [movingSessionId, setMovingSessionId] = useState<number | null>(null);
  const [moveTargetDate, setMoveTargetDate] = useState<string>('');
  const [moveTargetTime, setMoveTargetTime] = useState<string>('18:30');

  const weekDates = useMemo(() => getWeekDatesISO(weekStartISO), [weekStartISO]);
  const weekEndISO = weekDates[6];

  const weeklyReport = useMemo(
    () =>
      analyzeWeeklyReport({
        weekStartISO,
        profile,
        plannedSessions,
        workouts,
        weighIns,
        cardioSessions,
      }),
    [weekStartISO, profile, plannedSessions, workouts, weighIns, cardioSessions]
  );

  const badgesSummary = useMemo(
    () =>
      computeStreaksAndBadges({
        profile,
        workouts,
        plannedSessions,
        weighIns,
      }),
    [profile, workouts, plannedSessions, weighIns]
  );

  const handlePlanSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!planningDayISO) return;
    const prog =
      PROGRAMMES_DEFAUT.find((p) => p.id === selectedProgramId) ??
      PROGRAMMES_DEFAUT[0];
    await onAddPlannedSession({
      dateISO: planningDayISO,
      plannedTime: plannedTime || '18:30',
      programmeId: customTitle.trim() ? 'custom' : prog.id,
      programmeNom: customTitle.trim() || prog.nom,
      status: 'planifiee',
    });
    setPlanningDayISO(null);
    setCustomTitle('');
  };

  const handleConfirmMove = async (sessionId: number) => {
    if (!moveTargetDate) return;
    await onRescheduleSession(sessionId, moveTargetDate, moveTargetTime);
    setMovingSessionId(null);
  };

  const verdictBadgeClass =
    weeklyReport.verdict === 'sur_la_bonne_voie'
      ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
      : weeklyReport.verdict === 'regression'
        ? 'bg-[var(--danger)]/15 text-[var(--danger)]'
        : 'bg-[var(--warning)]/15 text-[var(--warning)]';

  return (
    <div className="space-y-4">
      {/* Sélecteur segmenté : Semaine | Historique Hors-Ligne */}
      <div
        role="tablist"
        aria-label="Vue du calendrier"
        className="grid grid-cols-2 p-1 rounded-2xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)]"
      >
        <button
          type="button"
          role="tab"
          aria-selected={calendarSubView === 'week'}
          onClick={() => setCalendarSubView('week')}
          className={`min-h-11 rounded-xl text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-1.5 transition cursor-pointer ${
            calendarSubView === 'week'
              ? 'bg-[var(--bg-card)] text-[var(--accent)] shadow-sm border border-[var(--border-subtle)]'
              : 'text-[var(--text-secondary)]'
          }`}
        >
          <CalendarIcon className="w-4 h-4" />
          Semaine
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={calendarSubView === 'history'}
          onClick={() => setCalendarSubView('history')}
          className={`min-h-11 rounded-xl text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-1.5 transition cursor-pointer tabular-nums ${
            calendarSubView === 'history'
              ? 'bg-[var(--bg-card)] text-[var(--accent)] shadow-sm border border-[var(--border-subtle)]'
              : 'text-[var(--text-secondary)]'
          }`}
        >
          <History className="w-4 h-4" />
          Historique ({totalArchivedActivities})
        </button>
      </div>

      {calendarSubView === 'history' ? (
        <UnifiedHistorySection
          workouts={workouts}
          cardioSessions={cardioSessions}
          onDeleteWorkout={onDeleteWorkout}
          onDeleteCardioSession={onDeleteCardioSession}
        />
      ) : (
        <>
          {/* En-tête de navigation de semaine + Export PDF */}
      <section className="repzy-card p-4 space-y-3.5">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setWeekStartISO((w) => addDaysISO(w, -7))}
            aria-label="Semaine précédente"
            className="repzy-btn-secondary p-2 cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>

          <div className="text-center">
            <p className="text-[11px] uppercase tracking-wider font-semibold text-[var(--text-secondary)]">
              {weekStartISO === currentMondayISO
                ? 'Semaine en cours'
                : weekStartISO < currentMondayISO
                  ? 'Semaine archivée'
                  : 'Semaine à venir'}
            </p>
            <h2 className="text-sm sm:text-base font-extrabold tabular-nums">
              {formatDateFrDayMonth(weekStartISO)} –{' '}
              {formatDateFrDayMonth(weekEndISO)}
            </h2>
          </div>

          <button
            type="button"
            onClick={() => setWeekStartISO((w) => addDaysISO(w, 7))}
            aria-label="Semaine suivante"
            className="repzy-btn-secondary p-2 cursor-pointer"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        {/* Mini synthèse hebdo + Bouton PDF */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--border-subtle)] text-xs">
          <div className="flex items-center gap-2">
            <span
              className={`px-2.5 py-1 rounded-full font-bold text-[11px] ${verdictBadgeClass}`}
            >
              {weeklyReport.verdictTitre}
            </span>
            <span className="text-[var(--text-secondary)] tabular-nums">
              {weeklyReport.seancesRealisees} faite
              {weeklyReport.seancesRealisees > 1 ? 's' : ''}
              {weeklyReport.cardioTotalKm > 0
                ? ` · ${weeklyReport.cardioTotalKm.toFixed(1)} km cardio`
                : ''}{' '}
              · Discipline{' '}
              {weeklyReport.plannedRepsTotal > 0
                ? `${weeklyReport.disciplineRatePct}%`
                : '—'}
            </span>
          </div>

          {weekStartISO !== currentMondayISO && (
            <button
              type="button"
              onClick={() => setWeekStartISO(currentMondayISO)}
              className="text-[11px] font-bold text-[var(--accent)] hover:underline cursor-pointer"
            >
              Aujourd’hui
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={() => {
            void import('../lib/pdfReportGenerator')
              .then(({ downloadWeeklyReportPDF }) =>
                downloadWeeklyReportPDF(
                  weeklyReport,
                  profile,
                  badgesSummary,
                  workouts,
                  cardioSessions
                )
              )
              .catch(() => {});
          }}
          className="repzy-btn-primary w-full py-2.5 text-xs flex items-center justify-center gap-2 cursor-pointer"
        >
          <FileDown className="w-4 h-4" />
          Télécharger mon Bilan PDF de la semaine
        </button>
      </section>

      {/* Liste des 7 jours (Lundi -> Dimanche) */}
      <div className="space-y-2.5">
        {weekDates.map((dateISO, idx) => {
          const isToday = dateISO === todayISO;
          const dayWorkouts = workouts.filter((w) => w.dateISO === dateISO);
          const dayCardio = cardioSessions.filter((c) => c.dateISO === dateISO);
          const dayPlanned = plannedSessions.filter((s) => s.dateISO === dateISO);
          const activePlanned = dayPlanned.filter(
            (s) => s.status === 'planifiee'
          );
          const postponedSessions = dayPlanned.filter(
            (s) => s.status === 'reportee'
          );
          const isRestDay =
            dayWorkouts.length === 0 &&
            dayCardio.length === 0 &&
            activePlanned.length === 0 &&
            postponedSessions.length === 0;

          return (
            <article
              key={dateISO}
              className={`repzy-card p-4 space-y-3 transition ${
                isToday ? 'border-[var(--accent)]' : ''
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span
                    className={`text-sm font-extrabold ${
                      isToday ? 'text-[var(--accent)]' : ''
                    }`}
                  >
                    {JOURS_SEMAINE_FR[idx]}
                  </span>
                  <span className="text-xs text-[var(--text-secondary)] tabular-nums">
                    {formatDateFrDayMonth(dateISO)}
                  </span>
                  {isToday && (
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[var(--accent)] text-[var(--accent-fg)]">
                      Aujourd’hui
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  {isRestDay && (
                    <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-[var(--bg-elevated)] text-[var(--text-secondary)]">
                      Repos
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      setPlanningDayISO((curr) =>
                        curr === dateISO ? null : dateISO
                      )
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[var(--bg-elevated)] text-[11px] font-bold text-[var(--text-primary)] hover:border-[var(--accent)] cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5 text-[var(--accent)]" />
                    Planifier
                  </button>
                </div>
              </div>

              {/* Formulaire inline de planification */}
              {planningDayISO === dateISO && (
                <form
                  onSubmit={handlePlanSubmit}
                  className="p-3 rounded-xl bg-[var(--bg-main)] border border-[var(--border-subtle)] space-y-2.5"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <div>
                      <label className="block text-[11px] font-semibold text-[var(--text-secondary)] mb-1">
                        Heure prévue
                      </label>
                      <input
                        type="time"
                        required
                        value={plannedTime}
                        onChange={(e) => setPlannedTime(e.target.value)}
                        className="repzy-input tabular-nums"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-[11px] font-semibold text-[var(--text-secondary)] mb-1">
                        Type de séance
                      </label>
                      <select
                        value={selectedProgramId}
                        onChange={(e) => setSelectedProgramId(e.target.value)}
                        className="repzy-input"
                      >
                        {PROGRAMMES_DEFAUT.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.nom}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <input
                    type="text"
                    placeholder="Ou titre personnalisé (ex: Push + Pompes 18h30)"
                    value={customTitle}
                    onChange={(e) => setCustomTitle(e.target.value)}
                    className="repzy-input text-xs"
                  />
                  <div className="flex gap-2">
                    <button
                      type="submit"
                      className="repzy-btn-primary px-4 py-2 text-xs cursor-pointer"
                    >
                      Valider le créneau
                    </button>
                    <button
                      type="button"
                      onClick={() => setPlanningDayISO(null)}
                      className="repzy-btn-secondary px-3 py-2 text-xs cursor-pointer"
                    >
                      Annuler
                    </button>
                  </div>
                </form>
              )}

              {/* Séances TERMINÉES ce jour */}
              {dayWorkouts.map((w) => {
                const range = formatHourRange(
                  w.startedAt,
                  w.endedAt ?? w.horodatageISO
                );
                return (
                  <div
                    key={`done-${w.id}`}
                    className="p-3 rounded-xl bg-[var(--accent-soft)] border border-[var(--accent)]/35 space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-extrabold inline-flex items-center gap-1.5 text-[var(--accent)]">
                        <CheckCircle2 className="w-4 h-4" />
                        Terminée · {w.programmeNom}
                      </span>
                      <span className="text-[11px] font-bold tabular-nums">
                        {w.dureeMinutes} min
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--text-secondary)] tabular-nums">
                      <span>
                        {range ? `Créneau : ${range}` : 'Séance enregistrée'}
                      </span>
                      <span>
                        Volume : <strong>{w.volumeTotalKg} kg</strong>
                        {w.disciplineRatePct !== undefined
                          ? ` · Discipline ${w.disciplineRatePct}%`
                          : ''}
                      </span>
                    </div>
                  </div>
                );
              })}

              {/* Sorties CARDIO (Course & Vélo) terminées ce jour */}
              {dayCardio.map((c) => {
                const range = formatHourRange(c.startedAt, c.endedAt);
                return (
                  <div
                    key={`cardio-${c.id}`}
                    className="p-3 rounded-xl bg-[var(--accent-soft)] border border-[var(--accent)]/35 space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-extrabold inline-flex items-center gap-1.5 text-[var(--accent)]">
                        <CheckCircle2 className="w-4 h-4" />
                        {CARDIO_ACTIVITIES[c.activity].label} ·{' '}
                        {c.distanceKm.toFixed(2)} km
                      </span>
                      <span className="text-[11px] font-bold tabular-nums">
                        {formatCardioDuration(c.durationSeconds, false)}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--text-secondary)] tabular-nums">
                      <span>{range ? `Créneau : ${range}` : 'Sortie GPS'}</span>
                      <span>
                        {c.activity === 'velo_exterieur'
                          ? `${c.avgSpeedKmh} km/h`
                          : c.avgPaceFormatted}{' '}
                        · <strong>{c.caloriesKcal} kcal</strong>
                      </span>
                    </div>
                  </div>
                );
              })}

              {/* Séances PLANIFIÉES ce jour */}
              {activePlanned.map((session) => (
                <div
                  key={`plan-${session.id}`}
                  className="p-3 rounded-xl bg-[var(--bg-main)] border border-[var(--border-subtle)] space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-md bg-[var(--accent-soft)] text-[var(--accent)] tabular-nums">
                          <Clock className="w-3 h-3" /> {session.plannedTime}
                        </span>
                        <span className="text-xs font-bold">
                          {session.programmeNom}
                        </span>
                      </div>
                      {session.rescheduledFromISO && (
                        <p className="text-[11px] text-[var(--warning)] mt-1">
                          Reportée depuis le{' '}
                          {formatDateFrDayMonth(session.rescheduledFromISO)}
                        </p>
                      )}
                    </div>

                    {session.id !== undefined && (
                      <button
                        type="button"
                        onClick={() => onDeletePlannedSession(session.id!)}
                        aria-label="Supprimer cette séance planifiée"
                        className="text-[var(--text-muted)] hover:text-[var(--danger)] p-1 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  {/* Actions rapides : Démarrer / Reporter au lendemain / Déplacer */}
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onStartPlannedWorkout(session)}
                      className="repzy-btn-primary px-3 py-1.5 text-[11px] inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Play className="w-3 h-3" /> Commencer
                    </button>

                    {session.id !== undefined && (
                      <>
                        <button
                          type="button"
                          onClick={() =>
                            onRescheduleSession(
                              session.id!,
                              addDaysISO(session.dateISO, 1),
                              session.plannedTime
                            )
                          }
                          className="repzy-btn-secondary px-2.5 py-1.5 text-[11px] inline-flex items-center gap-1 cursor-pointer"
                        >
                          <ArrowRightLeft className="w-3 h-3 text-[var(--accent)]" />
                          Reporter au lendemain
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setMovingSessionId(
                              movingSessionId === session.id
                                ? null
                                : session.id!
                            );
                            setMoveTargetDate(addDaysISO(session.dateISO, 2));
                            setMoveTargetTime(session.plannedTime);
                          }}
                          className="repzy-btn-secondary px-2.5 py-1.5 text-[11px] inline-flex items-center gap-1 cursor-pointer"
                        >
                          <CalendarIcon className="w-3 h-3" /> Déplacer
                        </button>
                      </>
                    )}
                  </div>

                  {/* Sélecteur de déplacement personnalisé */}
                  {movingSessionId === session.id && session.id !== undefined && (
                    <div className="pt-2 border-t border-[var(--border-subtle)] flex flex-wrap items-center gap-2">
                      <input
                        type="date"
                        value={moveTargetDate}
                        onChange={(e) => setMoveTargetDate(e.target.value)}
                        className="repzy-input !w-auto text-xs py-1.5"
                      />
                      <input
                        type="time"
                        value={moveTargetTime}
                        onChange={(e) => setMoveTargetTime(e.target.value)}
                        className="repzy-input !w-auto text-xs py-1.5"
                      />
                      <button
                        type="button"
                        onClick={() => handleConfirmMove(session.id!)}
                        className="repzy-btn-primary px-3 py-1.5 text-xs cursor-pointer"
                      >
                        Confirmer
                      </button>
                    </div>
                  )}
                </div>
              ))}

              {/* Séances REPORTÉES (trace historique sur le jour initial) */}
              {postponedSessions.map((session) => (
                <div
                  key={`post-${session.id}`}
                  className="p-2.5 rounded-xl bg-[var(--warning)]/10 border border-[var(--warning)]/30 flex items-center justify-between text-xs"
                >
                  <span className="text-[var(--warning)] font-semibold">
                    Reportée : {session.programmeNom} ({session.plannedTime})
                    {session.rescheduledToISO
                      ? ` → déplacée au ${formatDateFrDayMonth(session.rescheduledToISO)}`
                      : ''}
                  </span>
                  {session.id !== undefined && (
                    <button
                      type="button"
                      onClick={() => onDeletePlannedSession(session.id!)}
                      aria-label="Effacer cette trace de report"
                      className="text-[var(--text-muted)] hover:text-[var(--danger)] p-1 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              ))}
            </article>
          );
        })}
      </div>
        </>
      )}
    </div>
  );
};

