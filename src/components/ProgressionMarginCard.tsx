import React, { useMemo } from 'react';
import {
  Activity,
  CalendarCheck2,
  Dumbbell,
  Scale,
  TrendingUp,
} from 'lucide-react';
import type { EntreePesee, ProfilUtilisateur } from '../lib/fitnessEngine';
import type {
  CardioSessionRecord,
  SeanceEnregistree,
  SeancePlanifiee,
} from '../services/storageService';
import { computeProgressionMargin } from '../lib/progressionMarginEngine';

interface ProgressionMarginCardProps {
  profile: ProfilUtilisateur;
  workouts: SeanceEnregistree[];
  cardioSessions: CardioSessionRecord[];
  plannedSessions: SeancePlanifiee[];
  weighIns: EntreePesee[];
}

export const ProgressionMarginCard: React.FC<ProgressionMarginCardProps> = ({
  profile,
  workouts,
  cardioSessions,
  plannedSessions,
  weighIns,
}) => {
  const margin = useMemo(
    () =>
      computeProgressionMargin({
        profile,
        workouts,
        cardioSessions,
        plannedSessions,
        weighIns,
      }),
    [profile, workouts, cardioSessions, plannedSessions, weighIns]
  );

  return (
    <section className="repzy-card p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="text-[11px] uppercase tracking-wider font-bold text-[var(--accent)] flex items-center gap-1.5">
            <TrendingUp className="w-3.5 h-3.5" />
            Jour 1 vs Aujourd’hui
          </p>
          <h2 className="text-xl font-black uppercase tracking-wide mt-0.5">
            Ta Marge de Progression
          </h2>
        </div>

        <span className="px-2.5 py-1 rounded-full bg-[var(--accent-soft)] text-[var(--accent)] text-xs font-extrabold tabular-nums">
          {margin.overallProgressPct} %
        </span>
      </div>

      {/* Barre globale de progression */}
      <div className="space-y-1.5">
        <div className="h-2.5 w-full rounded-full bg-[var(--bg-elevated)] overflow-hidden">
          <div
            className="h-full rounded-full transition-all duration-300"
            style={{
              width: `${margin.overallProgressPct}%`,
              backgroundColor: 'var(--accent)',
            }}
          />
        </div>
        <p className="text-xs font-semibold text-[var(--text-secondary)]">
          {margin.statusLabel}
        </p>
      </div>

      {/* 4 Axes Clairs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 tabular-nums">
        {/* 1. Force & Charges */}
        <div className="p-3.5 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] space-y-1.5 min-w-0">
          <div className="flex items-center justify-between gap-1">
            <span className="text-[11px] font-bold text-[var(--text-secondary)] flex items-center gap-1.5">
              <Dumbbell className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
              Force &amp; Charges
            </span>
            <span className="text-[10px] font-bold text-[var(--text-muted)]">
              {margin.strength.sessionsCount} séance
              {margin.strength.sessionsCount > 1 ? 's' : ''}
            </span>
          </div>
          <p className="font-display text-2xl font-black leading-none text-[var(--text-primary)]">
            {margin.strength.sessionsCount >= 2
              ? `${margin.strength.delta1RMPct >= 0 ? '+' : ''}${margin.strength.delta1RMPct} %`
              : margin.strength.sessionsCount === 1
                ? `${margin.strength.latestAvg1RM} kg`
                : '0 %'}
          </p>
          <p className="text-[11px] text-[var(--text-secondary)] truncate">
            {margin.strength.sessionsCount >= 2
              ? `1RM moy. ${margin.strength.delta1RMKg >= 0 ? '+' : ''}${margin.strength.delta1RMKg} kg · Vol. ${margin.strength.deltaVolumeKg >= 0 ? '+' : ''}${margin.strength.deltaVolumeKg} kg`
              : margin.strength.sessionsCount === 1
                ? `Base établie · ${margin.strength.totalVolumeKg.toLocaleString('fr-FR')} kg`
                : 'Aucune séance enregistrée'}
          </p>
        </div>

        {/* 2. Endurance & Allure */}
        <div className="p-3.5 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] space-y-1.5 min-w-0">
          <div className="flex items-center justify-between gap-1">
            <span className="text-[11px] font-bold text-[var(--text-secondary)] flex items-center gap-1.5">
              <Activity className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
              Endurance &amp; Allure
            </span>
            <span className="text-[10px] font-bold text-[var(--text-muted)]">
              {margin.endurance.sessionsCount} sortie
              {margin.endurance.sessionsCount > 1 ? 's' : ''}
            </span>
          </div>
          <p className="font-display text-2xl font-black leading-none text-[var(--accent)]">
            {margin.endurance.totalKm.toFixed(2)} KM
          </p>
          <p className="text-[11px] text-[var(--text-secondary)] truncate">
            Allure : {margin.endurance.paceGainFormatted}
          </p>
        </div>

        {/* 3. Objectif Corporel */}
        <div className="p-3.5 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] space-y-1.5 min-w-0">
          <div className="flex items-center justify-between gap-1">
            <span className="text-[11px] font-bold text-[var(--text-secondary)] flex items-center gap-1.5">
              <Scale className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
              Objectif Corporel
            </span>
            <span className="text-[10px] font-bold text-[var(--accent)]">
              {margin.bodyGoal.progressPct} %
            </span>
          </div>
          <div className="h-1.5 w-full rounded-full bg-[var(--bg-main)] overflow-hidden">
            <div
              className="h-full rounded-full"
              style={{
                width: `${margin.bodyGoal.progressPct}%`,
                backgroundColor: 'var(--accent)',
              }}
            />
          </div>
          <p className="text-[11px] text-[var(--text-secondary)] leading-snug">
            {margin.bodyGoal.summaryText}
          </p>
        </div>

        {/* 4. Indice de Régularité */}
        <div className="p-3.5 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] space-y-1.5 min-w-0">
          <div className="flex items-center justify-between gap-1">
            <span className="text-[11px] font-bold text-[var(--text-secondary)] flex items-center gap-1.5">
              <CalendarCheck2 className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
              Indice de Régularité
            </span>
            <span className="text-[10px] font-bold text-[var(--text-muted)]">
              {margin.regularity.completedCount}
              {margin.regularity.plannedCount > 0
                ? ` / ${margin.regularity.plannedCount}`
                : ' faites'}
            </span>
          </div>
          <p className="font-display text-2xl font-black leading-none text-[var(--text-primary)]">
            {margin.regularity.regularityPct} %
          </p>
          <p className="text-[11px] text-[var(--text-secondary)] truncate">
            {margin.regularity.plannedCount > 0
              ? `${margin.regularity.completedCount} accomplies sur ${margin.regularity.plannedCount} planifiées`
              : margin.regularity.completedCount > 0
                ? `${margin.regularity.completedCount} activité(s) validée(s)`
                : 'Prêt pour ta séance n°1'}
          </p>
        </div>
      </div>
    </section>
  );
};

