import React, { useMemo, useState } from 'react';
import {
  Activity,
  Award,
  ChevronLeft,
  ChevronRight,
  Dumbbell,
  FileDown,
  Flame,
  Lock,
  Plus,
  Scale,
  Sparkles,
  Trash2,
  TrendingUp,
} from 'lucide-react';
import {
  addDaysISO,
  recalculateTrajectory,
  type EntreePesee,
  type ProfilUtilisateur,
} from '../lib/fitnessEngine';
import {
  analyzeWeeklyReport,
  calculateWeeklyScore,
  getMondayISO,
} from '../lib/weeklyReportEngine';
import { computeStreaksAndBadges } from '../lib/badgesEngine';
import type {
  CardioSessionRecord,
  MensurationRecord,
  PhotoProgressionRecord,
  SeanceEnregistree,
  SeancePlanifiee,
} from '../services/storageService';
import { CARDIO_ACTIVITIES, formatCardioDuration } from '../lib/cardioEngine';
import { BodyTrackingSection } from './BodyTrackingSection';
import { ProgressionChartCard } from './ProgressionChartCard';
import { ProgressionMarginCard } from './ProgressionMarginCard';
import { UnifiedHistorySection } from './UnifiedHistorySection';

interface StatsTabProps {
  profile: ProfilUtilisateur;
  weighIns: EntreePesee[];
  workouts: SeanceEnregistree[];
  cardioSessions: CardioSessionRecord[];
  plannedSessions: SeancePlanifiee[];
  measurements: MensurationRecord[];
  photos: PhotoProgressionRecord[];
  onAddWeighIn: (dateISO: string, poidsKg: number, note?: string) => Promise<void>;
  onDeleteWeighIn: (id: number) => Promise<void>;
  onApplyCalorieAdjustment: (deltaKcal: number) => Promise<void>;
  onDeleteWorkout: (id: number) => Promise<void>;
  onDeleteCardioSession: (id: number) => Promise<void>;
  onAddMeasurement: (entry: Omit<MensurationRecord, 'id'>) => Promise<void>;
  onDeleteMeasurement: (id: number) => Promise<void>;
  onAddPhoto: (entry: Omit<PhotoProgressionRecord, 'id'>) => Promise<void>;
  onDeletePhoto: (id: number) => Promise<void>;
}

export const StatsTab: React.FC<StatsTabProps> = ({
  profile,
  weighIns,
  workouts,
  cardioSessions,
  plannedSessions,
  measurements,
  photos,
  onAddWeighIn,
  onDeleteWeighIn,
  onApplyCalorieAdjustment,
  onDeleteWorkout,
  onDeleteCardioSession,
  onAddMeasurement,
  onDeleteMeasurement,
  onAddPhoto,
  onDeletePhoto,
}) => {
  const [statsSubTab, setStatsSubTab] = useState<'progression' | 'body'>(
    'progression'
  );
  const [dateISO, setDateISO] = useState<string>(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [poidsKg, setPoidsKg] = useState<string>(
    profile.poidsActuelKg > 0 ? String(profile.poidsActuelKg) : ''
  );
  const [note, setNote] = useState<string>('');
  const [appliedToast, setAppliedToast] = useState(false);
  const [reportWeekStart, setReportWeekStart] = useState<string>(() =>
    getMondayISO(new Date().toISOString().slice(0, 10))
  );

  const trajectory = useMemo(
    () => recalculateTrajectory(weighIns, profile),
    [weighIns, profile]
  );

  const weeklyReport = useMemo(
    () =>
      analyzeWeeklyReport({
        weekStartISO: reportWeekStart,
        profile,
        plannedSessions,
        workouts,
        weighIns,
        cardioSessions,
      }),
    [reportWeekStart, profile, plannedSessions, workouts, weighIns, cardioSessions]
  );

  const weeklyScore = useMemo(
    () =>
      calculateWeeklyScore({
        weekStartISO: reportWeekStart,
        workouts,
        cardioSessions,
        plannedSessions,
      }),
    [reportWeekStart, workouts, cardioSessions, plannedSessions]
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

  const handleAddPesee = async (e: React.FormEvent) => {
    e.preventDefault();
    const numeric = Number(poidsKg);
    if (!numeric || numeric < 30 || numeric > 250) return;
    await onAddWeighIn(dateISO, numeric, note.trim() || undefined);
    setNote('');
  };

  const handleApplyAdjustment = async () => {
    if (trajectory.ajustementCalorique === 0) return;
    await onApplyCalorieAdjustment(trajectory.ajustementCalorique);
    setAppliedToast(true);
    setTimeout(() => setAppliedToast(false), 3000);
  };

  // Calcul des points du graphique SVG de poids
  const chartData = useMemo(() => {
    const sorted = [...weighIns].sort((a, b) => a.dateISO.localeCompare(b.dateISO));
    if (sorted.length < 2) return null;

    const weights = sorted.map((w) => w.poidsKg);
    const minW = Math.min(...weights, profile.poidsCibleKg) - 1;
    const maxW = Math.max(...weights, profile.poidsCibleKg) + 1;
    const range = Math.max(1, maxW - minW);

    const width = 320;
    const height = 140;
    const padX = 16;
    const padY = 16;

    const points = sorted.map((w, idx) => {
      const x =
        padX + (idx / Math.max(1, sorted.length - 1)) * (width - padX * 2);
      const y =
        height - padY - ((w.poidsKg - minW) / range) * (height - padY * 2);
      return { x, y, dateISO: w.dateISO, poidsKg: w.poidsKg };
    });

    const targetY =
      height -
      padY -
      ((profile.poidsCibleKg - minW) / range) * (height - padY * 2);

    const polyline = points.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');

    return { width, height, points, polyline, targetY, minW, maxW };
  }, [weighIns, profile.poidsCibleKg]);

  const weekActivities = useMemo(() => {
    const start = weeklyReport.weekStartISO;
    const end = weeklyReport.weekEndISO;
    const list: Array<{
      key: string;
      kind: 'strength' | 'cardio';
      dateISO: string;
      title: string;
      meta: string;
    }> = [];

    for (const w of workouts) {
      if (w.dateISO >= start && w.dateISO <= end) {
        list.push({
          key: `w-${w.id ?? w.horodatageISO}`,
          kind: 'strength',
          dateISO: w.dateISO,
          title: w.programmeNom,
          meta: `${w.dureeMinutes} min · ${w.volumeTotalKg.toLocaleString('fr-FR')} kg`,
        });
      }
    }
    for (const c of cardioSessions) {
      if (c.dateISO >= start && c.dateISO <= end) {
        list.push({
          key: `c-${c.id ?? c.endedAt}`,
          kind: 'cardio',
          dateISO: c.dateISO,
          title: CARDIO_ACTIVITIES[c.activity].label,
          meta: `${c.distanceKm.toFixed(2)} km · ${formatCardioDuration(c.durationSeconds, false)}`,
        });
      }
    }

    return list.sort((a, b) => b.dateISO.localeCompare(a.dateISO));
  }, [workouts, cardioSessions, weeklyReport.weekStartISO, weeklyReport.weekEndISO]);

  const weeklyStrengthVolumeKg = useMemo(() => {
    const start = weeklyReport.weekStartISO;
    const end = weeklyReport.weekEndISO;
    return workouts
      .filter((w) => w.dateISO >= start && w.dateISO <= end)
      .reduce((sum, w) => sum + w.volumeTotalKg, 0);
  }, [workouts, weeklyReport.weekStartISO, weeklyReport.weekEndISO]);

  return (
    <div className="space-y-4">
      {/* Sous-onglets simples tout en haut : Progression & Semaine | Poids & Mesures */}
      <div
        role="tablist"
        aria-label="Sections Statistiques"
        className="grid grid-cols-2 p-1 rounded-2xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)]"
      >
        <button
          type="button"
          role="tab"
          aria-selected={statsSubTab === 'progression'}
          onClick={() => setStatsSubTab('progression')}
          className={`min-h-11 rounded-xl text-xs sm:text-sm font-extrabold transition cursor-pointer ${
            statsSubTab === 'progression'
              ? 'bg-[var(--bg-card)] text-[var(--accent)] shadow-sm border border-[var(--border-subtle)]'
              : 'text-[var(--text-secondary)]'
          }`}
        >
          Progression &amp; Semaine
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={statsSubTab === 'body'}
          onClick={() => setStatsSubTab('body')}
          className={`min-h-11 rounded-xl text-xs sm:text-sm font-extrabold transition cursor-pointer ${
            statsSubTab === 'body'
              ? 'bg-[var(--bg-card)] text-[var(--accent)] shadow-sm border border-[var(--border-subtle)]'
              : 'text-[var(--text-secondary)]'
          }`}
        >
          Poids &amp; Mesures
        </button>
      </div>

      {statsSubTab === 'progression' ? (
        <div className="space-y-4">
          {/* 1. CETTE SEMAINE (Lundi -> Dimanche) */}
          <section className="repzy-card p-4 sm:p-5 space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-[11px] uppercase tracking-wider font-bold text-[var(--accent)]">
                  Cette semaine (Lundi → Dimanche)
                </p>
                <h2 className="text-sm sm:text-base font-extrabold tabular-nums mt-0.5 truncate">
                  {weeklyReport.weekStartISO} au {weeklyReport.weekEndISO}
                </h2>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => setReportWeekStart((w) => addDaysISO(w, -7))}
                  aria-label="Semaine précédente"
                  className="repzy-btn-secondary p-1.5 cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setReportWeekStart((w) => addDaysISO(w, 7))}
                  aria-label="Semaine suivante"
                  className="repzy-btn-secondary p-1.5 cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* 3 compteurs simples de la semaine */}
            <div className="grid grid-cols-3 gap-2 text-center tabular-nums">
              <div className="p-2.5 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] min-w-0 animate-repzy-enter stagger-1">
                <span className="text-[10px] uppercase text-[var(--text-secondary)] block truncate">
                  Séances
                </span>
                <strong className="text-lg font-extrabold block mt-0.5">
                  {weekActivities.length}
                </strong>
              </div>
              <div className="p-2.5 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] min-w-0 animate-repzy-enter stagger-2">
                <span className="text-[10px] uppercase text-[var(--text-secondary)] block truncate">
                  Volume
                </span>
                <strong className="text-lg font-extrabold text-[var(--accent)] block mt-0.5 truncate">
                  {weeklyStrengthVolumeKg.toLocaleString('fr-FR')} kg
                </strong>
              </div>
              <div className="p-2.5 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] min-w-0 animate-repzy-enter stagger-3">
                <span className="text-[10px] uppercase text-[var(--text-secondary)] block truncate">
                  Cardio
                </span>
                <strong className="text-lg font-extrabold text-[var(--accent)] block mt-0.5 truncate">
                  {weeklyReport.cardioTotalKm.toFixed(2)} km
                </strong>
              </div>
            </div>

            {/* Score de Performance Hebdomadaire (/100) + Muscles travaillés */}
            <div className="p-3.5 rounded-2xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] space-y-2.5 tabular-nums">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <span className="text-[11px] uppercase tracking-wider font-bold text-[var(--text-secondary)] block">
                    Score de la Semaine
                  </span>
                  <div className="flex items-baseline gap-1.5 mt-0.5">
                    <span className="text-2xl font-black text-[var(--accent)]">
                      {weeklyScore.score}
                    </span>
                    <span className="text-xs font-bold text-[var(--text-secondary)]">
                      / 100
                    </span>
                  </div>
                </div>
                <span
                  className={`text-[11px] font-extrabold px-2.5 py-1 rounded-full ${
                    weeklyScore.score >= 80
                      ? 'bg-[#4EE388]/15 text-[#4EE388]'
                      : weeklyScore.score >= 55
                        ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                        : weeklyScore.score > 0
                          ? 'bg-[var(--warning)]/15 text-[var(--warning)]'
                          : 'bg-[var(--bg-main)] text-[var(--text-secondary)]'
                  }`}
                >
                  {weeklyScore.appreciation}
                </span>
              </div>

              <div className="h-2 w-full rounded-full bg-[var(--bg-main)] overflow-hidden">
                <div
                  className="h-full rounded-full transition-all duration-500 ease-out"
                  style={{
                    width: `${weeklyScore.score}%`,
                    backgroundColor: 'var(--accent)',
                  }}
                />
              </div>

              <div className="grid grid-cols-3 gap-1.5 text-[10px] text-[var(--text-secondary)]">
                <span>Régularité : {weeklyScore.regularityPoints}/40</span>
                <span className="text-center">
                  Intensité : {weeklyScore.volumeIntensityPoints}/35
                </span>
                <span className="text-right">
                  Équilibre : {weeklyScore.muscleBalancePoints}/25
                </span>
              </div>

              {weeklyScore.muscleBreakdown.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-1 border-t border-[var(--border-subtle)]">
                  {weeklyScore.muscleBreakdown.map((m) => (
                    <span
                      key={`${m.label}-${m.unit}`}
                      className="text-[11px] font-semibold px-2 py-0.5 rounded-lg bg-[var(--bg-main)] border border-[var(--border-subtle)] text-[var(--text-primary)]"
                    >
                      {m.label}{' '}
                      <strong className="text-[var(--accent)]">
                        ({m.count} {m.unit})
                      </strong>
                    </span>
                  ))}
                </div>
              )}
            </div>

            {/* Liste chronologique de ce qui a été fait cette semaine */}
            {weekActivities.length === 0 ? (
              <div className="p-3.5 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-xs text-[var(--text-secondary)] text-center">
                Aucune activité enregistrée cette semaine — lance ta prochaine
                séance dans l’onglet « Séance ».
              </div>
            ) : (
              <div className="space-y-1.5">
                {weekActivities.map((item) => (
                  <div
                    key={item.key}
                    className="px-3 py-2 rounded-xl bg-[var(--bg-main)] border border-[var(--border-subtle)] flex items-center justify-between gap-2 text-xs tabular-nums"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      {item.kind === 'strength' ? (
                        <Dumbbell className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
                      ) : (
                        <Activity className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
                      )}
                      <span className="font-bold truncate">{item.title}</span>
                    </div>
                    <span className="text-[11px] text-[var(--text-secondary)] shrink-0">
                      {item.dateISO.slice(5)} · {item.meta}
                    </span>
                  </div>
                ))}
              </div>
            )}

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
              className="repzy-btn-secondary w-full py-2.5 text-xs flex items-center justify-center gap-2 cursor-pointer"
            >
              <FileDown className="w-4 h-4 text-[var(--accent)]" />
              Télécharger mon Bilan PDF de la semaine
            </button>
          </section>

          {/* 2. COURBE GRAPHIQUE DE PROGRESSION (SVG interactif) */}
          <ProgressionChartCard
            workouts={workouts}
            cardioSessions={cardioSessions}
          />

          {/* 3. MA MARGE DE PROGRESSION (Jour 1 vs Aujourd'hui) */}
          <ProgressionMarginCard
            profile={profile}
            workouts={workouts}
            cardioSessions={cardioSessions}
            plannedSessions={plannedSessions}
            weighIns={weighIns}
          />

          {/* 3. HISTORIQUE COMPLET HORS-LIGNE */}
          <UnifiedHistorySection
            workouts={workouts}
            cardioSessions={cardioSessions}
            onDeleteWorkout={onDeleteWorkout}
            onDeleteCardioSession={onDeleteCardioSession}
          />
        </div>
      ) : (
        <div className="space-y-5">
          {/* Carte Séries de Régularité (Streaks) & 6 Badges de Discipline */}
      <section className="repzy-card p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <p className="text-[11px] uppercase tracking-wider font-semibold text-[var(--text-secondary)]">
              Discipline & Régularité
            </p>
            <h3 className="text-base font-extrabold flex items-center gap-2 mt-0.5 tabular-nums">
              <Flame className="w-4 h-4 text-[var(--accent)]" />
              Série actuelle : {badgesSummary.currentStreakWeeks} sem.
            </h3>
          </div>
          <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-[var(--accent-soft)] text-[var(--accent)] tabular-nums">
            {badgesSummary.unlockedCount}/6 badges
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
          {badgesSummary.badges.map((badge) => (
            <div
              key={badge.id}
              className={`p-3 rounded-xl border transition ${
                badge.debloque
                  ? 'border-[var(--accent)]/50 bg-[var(--accent-soft)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-main)] opacity-75'
              }`}
            >
              <div className="flex items-center justify-between gap-1">
                {badge.debloque ? (
                  <Award className="w-4 h-4 text-[var(--accent)] shrink-0" />
                ) : (
                  <Lock className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0" />
                )}
                <span className="text-[10px] font-bold tabular-nums text-[var(--text-secondary)]">
                  {badge.progressionLabel}
                </span>
              </div>
              <p className="text-xs font-extrabold mt-1.5">{badge.titre}</p>
              <p className="text-[10px] text-[var(--text-secondary)] mt-0.5 leading-snug">
                {badge.description}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Carte Auto-ajustement dynamique (14 jours) */}
      <section className="repzy-card p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-bold flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[var(--accent)]" />
            Recalibrage Dynamique (14 jours)
          </h2>
          <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-[var(--bg-elevated)] tabular-nums">
            {trajectory.nombrePeseesAnalysees} pesée
            {trajectory.nombrePeseesAnalysees > 1 ? 's' : ''}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2.5 text-xs tabular-nums">
          <div className="p-3 rounded-xl bg-[var(--bg-main)] border border-[var(--border-subtle)]">
            <span className="text-[var(--text-secondary)] block">
              Pente réelle
            </span>
            <strong className="text-base font-extrabold mt-0.5 block">
              {trajectory.penteReelleKgSemaine >= 0 ? '+' : ''}
              {trajectory.penteReelleKgSemaine} kg/sem
            </strong>
          </div>
          <div className="p-3 rounded-xl bg-[var(--bg-main)] border border-[var(--border-subtle)]">
            <span className="text-[var(--text-secondary)] block">
              Pente théorique
            </span>
            <strong className="text-base font-extrabold mt-0.5 block text-[var(--accent)]">
              {trajectory.penteTheoriqueKgSemaine >= 0 ? '+' : ''}
              {trajectory.penteTheoriqueKgSemaine} kg/sem
            </strong>
          </div>
        </div>

        <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
          {trajectory.message}
        </p>

        {trajectory.ajustementCalorique !== 0 && (
          <button
            type="button"
            onClick={handleApplyAdjustment}
            className="repzy-btn-primary w-full py-2.5 text-xs flex items-center justify-center gap-2 cursor-pointer"
          >
            <TrendingUp className="w-4 h-4" />
            {appliedToast
              ? 'Ajustement appliqué au profil !'
              : `Appliquer ${trajectory.ajustementCalorique > 0 ? '+' : ''}${trajectory.ajustementCalorique} kcal/j (${trajectory.nouvellesCaloriesCibles} kcal)`}
          </button>
        )}
      </section>

      {/* Formulaire Nouvelle Pesée */}
      <form onSubmit={handleAddPesee} className="repzy-card p-5 space-y-3">
        <h3 className="text-sm font-bold flex items-center gap-2">
          <Scale className="w-4 h-4 text-[var(--accent)]" />
          Enregistrer une pesée
        </h3>

        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <label
              htmlFor="pesee-date"
              className="block text-[11px] font-semibold text-[var(--text-secondary)] mb-1"
            >
              Date
            </label>
            <input
              id="pesee-date"
              type="date"
              required
              value={dateISO}
              onChange={(e) => setDateISO(e.target.value)}
              className="repzy-input tabular-nums"
            />
          </div>
          <div>
            <label
              htmlFor="pesee-poids"
              className="block text-[11px] font-semibold text-[var(--text-secondary)] mb-1"
            >
              Poids (kg)
            </label>
            <input
              id="pesee-poids"
              type="number"
              step="0.1"
              min={30}
              max={250}
              required
              placeholder="ex. 65.0"
              value={poidsKg}
              onChange={(e) => setPoidsKg(e.target.value)}
              className="repzy-input tabular-nums"
            />
          </div>
        </div>

        <div className="flex gap-2">
          <input
            type="text"
            placeholder="Note optionnelle (ex: à jeun)"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            className="repzy-input flex-1"
          />
          <button
            type="submit"
            className="repzy-btn-primary px-4 py-2.5 text-xs flex items-center gap-1.5 shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" /> Ajouter
          </button>
        </div>
      </form>

      {/* Graphique SVG Évolution du Poids */}
      <section className="repzy-card p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold flex items-center gap-2">
            <Activity className="w-4 h-4 text-[var(--accent)]" />
            Courbe de Poids
          </h3>
          <span className="text-xs text-[var(--text-secondary)] tabular-nums">
            Cible : {profile.poidsCibleKg} kg
          </span>
        </div>

        {chartData ? (
          <div className="w-full overflow-hidden">
            <svg
              viewBox={`0 0 ${chartData.width} ${chartData.height}`}
              className="w-full h-36"
              role="img"
              aria-label="Graphique d'évolution du poids"
            >
              {/* Ligne objectif */}
              <line
                x1={12}
                x2={chartData.width - 12}
                y1={chartData.targetY}
                y2={chartData.targetY}
                stroke="var(--accent)"
                strokeOpacity={0.35}
                strokeDasharray="4 4"
                strokeWidth={1.5}
              />
              {/* Courbe réelle animée */}
              <polyline
                fill="none"
                stroke="var(--accent)"
                strokeWidth={2.5}
                strokeLinejoin="round"
                strokeLinecap="round"
                pathLength={1}
                className="repzy-svg-draw"
                points={chartData.polyline}
              />
              {/* Points */}
              {chartData.points.map((pt, i) => (
                <circle
                  key={i}
                  cx={pt.x}
                  cy={pt.y}
                  r={3.5}
                  fill="var(--bg-card)"
                  stroke="var(--accent)"
                  strokeWidth={2}
                >
                  <title>{`${pt.dateISO} : ${pt.poidsKg} kg`}</title>
                </circle>
              ))}
            </svg>
          </div>
        ) : (
          <div className="p-4 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-xs text-[var(--text-secondary)] text-center">
            Aucune courbe pour le moment — enregistre au moins 2 pesées pour
            visualiser ta progression réelle.
          </div>
        )}

        {/* Historique des pesées */}
        {weighIns.length > 0 && (
          <div className="border-t border-[var(--border-subtle)] pt-3 space-y-1.5 max-h-52 overflow-y-auto">
            {[...weighIns]
              .sort((a, b) => b.dateISO.localeCompare(a.dateISO))
              .map((w) => (
                <div
                  key={w.id ?? w.dateISO}
                  className="flex items-center justify-between text-xs py-1.5 px-2 rounded-lg hover:bg-[var(--bg-elevated)]/50 tabular-nums"
                >
                  <div>
                    <span className="font-bold">{w.poidsKg} kg</span>
                    <span className="text-[var(--text-secondary)] ml-2">
                      {w.dateISO}
                    </span>
                    {w.note && (
                      <span className="text-[var(--text-muted)] ml-2">
                        · {w.note}
                      </span>
                    )}
                  </div>
                  {w.id !== undefined && (
                    <button
                      type="button"
                      onClick={() => onDeleteWeighIn(w.id!)}
                      aria-label="Supprimer cette pesée"
                      className="text-[var(--text-muted)] hover:text-[var(--danger)] p-1 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              ))}
          </div>
        )}
      </section>

      {/* Mensurations Corporelles & Comparateur Photo Avant / Après (100 % Local) */}
      <BodyTrackingSection
        measurements={measurements}
        photos={photos}
        currentWeightKg={profile.poidsActuelKg}
        onAddMeasurement={onAddMeasurement}
        onDeleteMeasurement={onDeleteMeasurement}
        onAddPhoto={onAddPhoto}
        onDeletePhoto={onDeletePhoto}
      />
        </div>
      )}
    </div>
  );
};

