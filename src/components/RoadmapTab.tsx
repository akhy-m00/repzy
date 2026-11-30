import React, { useMemo, useState } from 'react';
import {
  Calendar,
  CalendarPlus,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Circle,
  Dumbbell,
  Flag,
  Play,
  Target,
} from 'lucide-react';
import {
  calculateNutritionPlan,
  generateRoadmap,
  type ProfilUtilisateur,
} from '../lib/fitnessEngine';
import {
  generateAdaptedProgram,
  type FrequenceSemaine,
  type JourProgramme,
  type ProgrammeAdapte,
} from '../lib/programGenerator';
import { isProfileComplete } from '../services/storageService';
import { ExerciseLabel } from './ExerciseLabel';
import { TermHint } from './TermHint';

interface RoadmapTabProps {
  profile: ProfilUtilisateur;
  onApplyProgramToCalendar: (program: ProgrammeAdapte) => Promise<void>;
  onStartProgramDay: (day: JourProgramme) => void;
}

function formatDateFr(dateISO: string): string {
  const [y, m, d] = dateISO.split('-').map(Number);
  const date = new Date(Date.UTC(y, (m || 1) - 1, d || 1));
  return new Intl.DateTimeFormat('fr-FR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(date);
}

export const RoadmapTab: React.FC<RoadmapTabProps> = ({
  profile,
  onApplyProgramToCalendar,
  onStartProgramDay,
}) => {
  const [showWeekly, setShowWeekly] = useState(false);
  const [frequence, setFrequence] = useState<FrequenceSemaine>(3);
  const [appliedCalendar, setAppliedCalendar] = useState(false);

  const profileReady = isProfileComplete(profile);
  const plan = useMemo(
    () => (profileReady ? calculateNutritionPlan(profile) : null),
    [profile, profileReady]
  );
  const roadmap = useMemo(
    () => (profileReady ? generateRoadmap(profile) : null),
    [profile, profileReady]
  );
  const adaptedProgram = useMemo(
    () =>
      generateAdaptedProgram(
        profile.morphologie,
        profile.objectif,
        frequence
      ),
    [profile.morphologie, profile.objectif, frequence]
  );

  const handleApplyToCalendar = async () => {
    await onApplyProgramToCalendar(adaptedProgram);
    setAppliedCalendar(true);
    setTimeout(() => setAppliedCalendar(false), 3000);
  };

  const progressPct = useMemo(() => {
    const total = profile.poidsCibleKg - profile.poidsInitialKg;
    if (Math.abs(total) < 0.1) return 100;
    const done = profile.poidsActuelKg - profile.poidsInitialKg;
    return Math.max(0, Math.min(100, Math.round((done / total) * 100)));
  }, [profile]);

  return (
    <div className="space-y-5">
      {/* Bannière Progression Globale (ou état vierge si profil non encore renseigné) */}
      {!profileReady || !plan || !roadmap ? (
        <section className="repzy-card p-5 space-y-2.5">
          <p className="text-xs uppercase tracking-wider font-semibold text-[var(--text-secondary)]">
            Feuille de Route Automatique
          </p>
          <div className="p-4 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-xs text-[var(--text-secondary)] leading-relaxed">
            Complète ton profil (âge, taille, poids actuel et poids cible) dans
            l’onglet <strong>Profil</strong> pour générer tes paliers
            hebdomadaires et tes 4 grandes étapes datées. En attendant, tu peux
            déjà explorer ton programme adapté ci-dessous.
          </div>
        </section>
      ) : (
        <section className="repzy-card p-5 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs uppercase tracking-wider font-semibold text-[var(--text-secondary)]">
                Feuille de Route Automatique
              </p>
              <h2 className="text-2xl font-extrabold mt-1 tabular-nums">
                {profile.poidsInitialKg} kg →{' '}
                <span className="text-[var(--accent)]">
                  {profile.poidsCibleKg} kg
                </span>
              </h2>
            </div>
            <div className="text-right">
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-[var(--accent-soft)] text-[var(--accent)] tabular-nums">
                <Target className="w-3.5 h-3.5" /> {progressPct} %
              </span>
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="h-3 w-full rounded-full bg-[var(--bg-elevated)] overflow-hidden">
              <div
                className="h-full rounded-full transition-all duration-300"
                style={{
                  width: `${progressPct}%`,
                  backgroundColor: 'var(--accent)',
                }}
              />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-1.5 text-xs text-[var(--text-secondary)] tabular-nums">
              <span>Actuel : {profile.poidsActuelKg} kg</span>
              <span>
                {roadmap.dureeTotaleSemaines} semaines · Fin estimée{' '}
                <strong className="text-[var(--text-primary)]">
                  {formatDateFr(roadmap.dateFinEstimeeISO)}
                </strong>
              </span>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2 pt-1 text-center">
            <div className="p-2.5 rounded-xl bg-[var(--bg-main)] border border-[var(--border-subtle)] min-w-0">
              <p className="text-[11px] text-[var(--text-secondary)] truncate">
                Écart total
              </p>
              <p className="text-sm font-bold tabular-nums mt-0.5 truncate">
                {roadmap.ecartTotalKg >= 0 ? '+' : ''}
                {roadmap.ecartTotalKg} kg
              </p>
            </div>
            <div className="p-2.5 rounded-xl bg-[var(--bg-main)] border border-[var(--border-subtle)] min-w-0">
              <p className="text-[11px] text-[var(--text-secondary)] truncate">
                Rythme cible
              </p>
              <p className="text-sm font-bold tabular-nums mt-0.5 truncate">
                {plan.rythmeHebdoEffectifKg >= 0 ? '+' : ''}
                {plan.rythmeHebdoEffectifKg} kg/sem
              </p>
            </div>
            <div className="p-2.5 rounded-xl bg-[var(--bg-main)] border border-[var(--border-subtle)] min-w-0">
              <p className="text-[11px] text-[var(--text-secondary)] truncate">
                Apport visé
              </p>
              <p className="text-sm font-bold tabular-nums mt-0.5 text-[var(--accent)] truncate">
                {plan.macros.caloriesCibles} kcal
              </p>
            </div>
          </div>
        </section>
      )}

      {/* ====================================================================
       * MON PROGRAMME ADAPTÉ (PRÉ-CALIBRÉ PAR MORPHOLOGIE)
       * ==================================================================== */}
      <section className="repzy-card p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-xs uppercase tracking-wider font-semibold text-[var(--accent)] flex items-center gap-1.5">
              <Dumbbell className="w-3.5 h-3.5" /> Mon Programme Adapté
            </p>
            <h3 className="text-base font-extrabold mt-0.5">
              {adaptedProgram.splitLabel}
            </h3>
          </div>

          <div className="flex items-center gap-1.5">
            {([3, 4, 5] as FrequenceSemaine[]).map((freq) => (
              <button
                key={freq}
                type="button"
                onClick={() => setFrequence(freq)}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-extrabold border transition cursor-pointer tabular-nums ${
                  frequence === freq
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-main)] text-[var(--text-secondary)]'
                }`}
              >
                {freq}j
              </button>
            ))}
          </div>
        </div>

        <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
          {adaptedProgram.consigneGlobale}
        </p>

        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[11px] text-[var(--text-secondary)]">
          <TermHint term="Polyarticulaire" />
          <TermHint term="Tempo" />
          {adaptedProgram.morphologie === 'endomorphe' && (
            <TermHint term="Finisher métabolique" />
          )}
          {adaptedProgram.morphologie === 'mesomorphe' && (
            <TermHint term="Isolation" />
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold tabular-nums">
          <span className="px-2.5 py-1 rounded-lg bg-[var(--bg-main)] border border-[var(--border-subtle)]">
            Fourchette : {adaptedProgram.repsMin}–{adaptedProgram.repsMax} reps
          </span>
          <span className="px-2.5 py-1 rounded-lg bg-[var(--bg-main)] border border-[var(--border-subtle)]">
            Repos : {adaptedProgram.reposSecondes} s
          </span>
          <span className="px-2.5 py-1 rounded-lg bg-[var(--accent-soft)] text-[var(--accent)] capitalize">
            {adaptedProgram.morphologie}
          </span>
        </div>

        <div className="space-y-2.5">
          {adaptedProgram.jours.map((jour) => (
            <div
              key={jour.seanceId}
              className="p-3.5 rounded-xl bg-[var(--bg-main)] border border-[var(--border-subtle)] space-y-2"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="text-[10px] font-extrabold uppercase tracking-wider text-[var(--accent)]">
                    {jour.jourNom} · {jour.heureSuggerer}
                  </span>
                  <h4 className="text-sm font-bold">{jour.titre}</h4>
                  <p className="text-[11px] text-[var(--text-secondary)]">
                    {jour.focus}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onStartProgramDay(jour)}
                  className="repzy-btn-primary px-3 py-1.5 text-[11px] inline-flex items-center gap-1 shrink-0 cursor-pointer"
                >
                  <Play className="w-3 h-3" /> Lancer
                </button>
              </div>

              <div className="flex flex-wrap gap-1.5 pt-1">
                {jour.exercices.map((ex) => (
                  <ExerciseLabel
                    key={`${jour.seanceId}-${ex.id}`}
                    name={ex.nom}
                    variant="pill"
                    metaSuffix={`(${ex.series}×${ex.repsCible})`}
                  />
                ))}
              </div>
            </div>
          ))}
        </div>

        <button
          type="button"
          onClick={handleApplyToCalendar}
          className="repzy-btn-secondary w-full py-3 text-xs flex items-center justify-center gap-2 cursor-pointer"
        >
          <CalendarPlus className="w-4 h-4 text-[var(--accent)]" />
          {appliedCalendar
            ? 'Semaine type planifiée dans votre Calendrier !'
            : 'Appliquer cette semaine type dans le Calendrier (1 clic)'}
        </button>
      </section>

      {/* 4 Grandes Étapes Intermédiaires (si profil complété) */}
      {roadmap && (
        <>
          <section className="space-y-3">
            <div className="flex items-center justify-between px-1">
              <h3 className="text-sm font-bold flex items-center gap-2">
                <Flag className="w-4 h-4 text-[var(--accent)]" />
                Les 4 Grandes Étapes
              </h3>
              <span className="text-xs text-[var(--text-secondary)]">
                Paliers de 25 %
              </span>
            </div>

            <div className="space-y-3">
              {roadmap.etapesIntermediaires.map((etape) => {
                const isDone = etape.statut === 'atteinte';
                const isCurrent = etape.statut === 'en_cours';

                return (
                  <div
                    key={etape.numero}
                    className={`repzy-card p-4 transition ${
                      isCurrent ? 'border-[var(--accent)]' : ''
                    }`}
                  >
                    <div className="flex items-start gap-3.5">
                      <div className="mt-0.5 shrink-0">
                        {isDone ? (
                          <CheckCircle2 className="w-6 h-6 text-[var(--accent)]" />
                        ) : isCurrent ? (
                          <div className="w-6 h-6 rounded-full border-2 border-[var(--accent)] flex items-center justify-center">
                            <span className="w-2.5 h-2.5 rounded-full bg-[var(--accent)]" />
                          </div>
                        ) : (
                          <Circle className="w-6 h-6 text-[var(--text-muted)]" />
                        )}
                      </div>

                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                            Étape {etape.numero} · {etape.progressionPct} %
                          </span>
                          <span
                            className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${
                              isDone
                                ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                                : isCurrent
                                  ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
                                  : 'bg-[var(--bg-elevated)] text-[var(--text-secondary)]'
                            }`}
                          >
                            {isDone
                              ? 'Validée'
                              : isCurrent
                                ? 'En cours'
                                : 'À venir'}
                          </span>
                        </div>

                        <h4 className="text-base font-bold mt-1">
                          {etape.titre}
                        </h4>
                        <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                          {etape.description}
                        </p>

                        <div className="flex items-center justify-between mt-3 pt-2.5 border-t border-[var(--border-subtle)] text-xs tabular-nums">
                          <span className="font-bold text-[var(--accent)]">
                            Cible : {etape.poidsCibleKg} kg
                          </span>
                          <span className="inline-flex items-center gap-1.5 text-[var(--text-secondary)]">
                            <Calendar className="w-3.5 h-3.5" />
                            Semaine {etape.semaineEstimee} (
                            {formatDateFr(etape.dateEstimeeISO)})
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Paliers Hebdomadaires */}
          <section className="repzy-card overflow-hidden">
            <button
              type="button"
              onClick={() => setShowWeekly((v) => !v)}
              className="w-full p-4 flex items-center justify-between text-left cursor-pointer hover:bg-[var(--bg-elevated)]/40 transition"
            >
              <div>
                <h3 className="text-sm font-bold">
                  Détail des paliers hebdomadaires
                </h3>
                <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                  {roadmap.paliersHebdomadaires.length} jalons (Semaine 0 à
                  Semaine {roadmap.dureeTotaleSemaines})
                </p>
              </div>
              {showWeekly ? (
                <ChevronUp className="w-5 h-5 text-[var(--text-secondary)]" />
              ) : (
                <ChevronDown className="w-5 h-5 text-[var(--text-secondary)]" />
              )}
            </button>

            {showWeekly && (
              <div className="border-t border-[var(--border-subtle)] max-h-80 overflow-y-auto divide-y divide-[var(--border-subtle)]">
                {roadmap.paliersHebdomadaires.map((palier) => (
                  <div
                    key={palier.semaine}
                    className="px-4 py-2.5 flex items-center justify-between text-xs tabular-nums"
                  >
                    <div className="flex items-center gap-3">
                      <span className="font-bold w-14 text-[var(--text-secondary)]">
                        Sem. {palier.semaine}
                      </span>
                      <span className="text-[var(--text-secondary)]">
                        {formatDateFr(palier.dateISO)}
                      </span>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="font-bold text-[var(--text-primary)]">
                        {palier.poidsPrevuKg} kg
                      </span>
                      <span className="w-10 text-right font-semibold text-[var(--accent)]">
                        {palier.progressionPct}%
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
};

