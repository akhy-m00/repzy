import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  ArrowRight,
  Check,
  Code2,
  Download,
  Dumbbell,
  Flame,
  Lock,
  Map,
  Moon,
  Play,
  Sparkles,
  Sun,
  Timer,
  TrendingUp,
  WifiOff,
} from 'lucide-react';
import {
  COEFFICIENTS_MORPHOLOGIE,
  getTrainingRecommendations,
  KCAL_PAR_KG,
  PROTEINES_PAR_KG,
  RYTHMES_HEBDOMADAIRES_KG,
  type Morphologie,
} from '../lib/fitnessEngine';
import type { ThemeMode } from '../hooks/useTheme';
import { RepzyLogo } from './RepzyLogo';
import { ExerciseLabel } from './ExerciseLabel';
import { TermHint } from './TermHint';
import {
  MorphologyIllustration,
  StepIllustration,
} from './BrandIllustrations';

interface LandingPageProps {
  theme: ThemeMode;
  onToggleTheme: () => void;
  userName: string | null;
  isStandalone?: boolean;
  onSaveFirstName: (firstName: string) => Promise<void>;
  onOpenInstallModal: () => void;
  onEnterApp: (
    initialTab?: 'profile' | 'roadmap' | 'calendar' | 'workout' | 'stats',
    workoutSubMode?: 'musculation' | 'cardio'
  ) => void;
}

const RevealSection: React.FC<{
  id?: string;
  className?: string;
  children: React.ReactNode;
}> = ({ id, className = '', children }) => {
  const ref = useRef<HTMLElement | null>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (typeof IntersectionObserver === 'undefined') {
      setVisible(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setVisible(true);
            observer.unobserve(entry.target);
          }
        }
      },
      { threshold: 0.1, rootMargin: '0px 0px -24px 0px' }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <section
      id={id}
      ref={ref}
      data-visible={visible ? 'true' : 'false'}
      className={`reveal-on-scroll ${className}`}
    >
      {children}
    </section>
  );
};

const MORPHO_META: Record<
  Morphologie,
  { label: string; tagline: string; metabBarPct: number }
> = {
  ectomorphe: {
    label: 'Ectomorphe',
    tagline:
      'Métabolisme rapide & NEAT élevé — priorité au surplus contrôlé et aux charges lourdes.',
    metabBarPct: 92,
  },
  mesomorphe: {
    label: 'Mésomorphe',
    tagline:
      'Métabolisme équilibré — réponse optimale à l’hypertrophie structurée.',
    metabBarPct: 68,
  },
  endomorphe: {
    label: 'Endomorphe',
    tagline:
      'Métabolisme économe — priorité à la densité métabolique et aux déficits maîtrisés.',
    metabBarPct: 45,
  },
};

const TIMELINE_STEPS = [
  {
    num: '01',
    title: 'Analyse & Morphologie',
    desc: 'Calcul exact du BMR (Mifflin-St Jeor) et du TDEE pondéré selon ton somatotype, avec garde-fou calorique anti-crash.',
    icon: Activity,
  },
  {
    num: '02',
    title: 'Feuille de route',
    desc: 'Découpage automatique de ton objectif en paliers hebdomadaires et en 4 grandes étapes intermédiaires datées.',
    icon: Map,
  },
  {
    num: '03',
    title: 'Séance Live en salle',
    desc: 'Chronomètre global, minuteur de repos calibré, 1RM Epley, calculateur de disques et surcharge progressive (+2.5 / +5 kg).',
    icon: Dumbbell,
  },
  {
    num: '04',
    title: 'Recalibrage intelligent',
    desc: 'Analyse de ta pente réelle de poids sur 14 jours, bilan PDF honnête et ajustement automatique de ±150 kcal.',
    icon: Sparkles,
  },
];

const PILLARS = [
  {
    icon: WifiOff,
    title: 'Mode Avion / Hors-Ligne',
    desc: 'Service Worker complet et stockage IndexedDB : ton chrono, tes charges et tes stats fonctionnent au sous-sol de la salle sans réseau.',
  },
  {
    icon: Lock,
    title: 'Zéro compte obligatoire',
    desc: 'Tes données restent 100 % sur ton appareil. Exporte ou importe ton historique complet au format JSON en un clic.',
  },
  {
    icon: Code2,
    title: 'Architecture Open-Source',
    desc: 'Moteur physiologique TypeScript pur testé par Vitest, couche de stockage découplée et prête pour une synchro Supabase optionnelle.',
  },
];

export const LandingPage: React.FC<LandingPageProps> = ({
  theme,
  onToggleTheme,
  userName,
  isStandalone = false,
  onSaveFirstName,
  onOpenInstallModal,
  onEnterApp,
}) => {
  const [nameInput, setNameInput] = useState('');
  const [justOnboarded, setJustOnboarded] = useState(false);
  const [savingName, setSavingName] = useState(false);
  const [selectedMorpho, setSelectedMorpho] =
    useState<Morphologie>('ectomorphe');
  const [previewSetValidated, setPreviewSetValidated] = useState<boolean>(true);

  const isFirstVisit = !userName;

  const morphoStats = useMemo(() => {
    const coeff = COEFFICIENTS_MORPHOLOGIE[selectedMorpho];
    const bulkKg = RYTHMES_HEBDOMADAIRES_KG[selectedMorpho].prise_de_masse;
    const cutKg = RYTHMES_HEBDOMADAIRES_KG[selectedMorpho].perte_de_gras;
    const bulkKcal = Math.round((bulkKg * KCAL_PAR_KG) / 7);
    const cutKcal = Math.round((cutKg * KCAL_PAR_KG) / 7);
    const training = getTrainingRecommendations(selectedMorpho);
    const protGKg = PROTEINES_PAR_KG[selectedMorpho];

    return {
      coeff,
      bulkKg,
      cutKg,
      bulkKcal,
      cutKcal,
      training,
      protGKg,
      meta: MORPHO_META[selectedMorpho],
    };
  }, [selectedMorpho]);

  const handleCoachSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = nameInput.trim();
    if (cleaned.length < 2) return;
    setSavingName(true);
    try {
      await onSaveFirstName(cleaned);
      setJustOnboarded(true);
    } finally {
      setSavingName(false);
    }
  };

  return (
    <div className="min-h-dvh overflow-y-auto overflow-x-hidden flex flex-col bg-[var(--bg-main)] text-[var(--text-primary)] repzy-arch-grid">
      {/* Header épuré */}
      <header className="sticky top-0 z-30 border-b border-[var(--border-subtle)] bg-[var(--nav-bg)] backdrop-blur-md pt-[env(safe-area-inset-top)]">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-2">
          <div className="relative flex items-center">
            <span
              aria-hidden="true"
              className="repzy-hero-halo pointer-events-none absolute -inset-x-6 -inset-y-4 rounded-full"
            />
            <RepzyLogo size="md" className="relative z-10" />
          </div>

          <div className="flex items-center gap-2">
            {!isStandalone && (
              <button
                type="button"
                onClick={onOpenInstallModal}
                className="repzy-btn-secondary px-3 text-xs inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 text-[var(--accent)]" />
                <span className="hidden xs:inline sm:inline">
                  Télécharger l’app
                </span>
                <span className="sm:hidden">App</span>
              </button>
            )}

            {userName && (
              <button
                type="button"
                onClick={() => onEnterApp('profile')}
                className="repzy-btn-primary px-3.5 text-xs sm:text-sm inline-flex items-center gap-1.5 cursor-pointer"
              >
                Mon espace
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}

            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={
                theme === 'dark'
                  ? 'Passer au thème clair'
                  : 'Passer au thème sombre'
              }
              className="w-11 h-11 rounded-xl bg-[var(--bg-card)] border border-[var(--border-subtle)] flex items-center justify-center text-[var(--text-primary)] hover:border-[var(--accent)] transition cursor-pointer shrink-0"
            >
              {theme === 'dark' ? (
                <Sun className="w-4 h-4 text-[var(--accent)]" />
              ) : (
                <Moon className="w-4 h-4 text-[var(--accent)]" />
              )}
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 w-full">
        {/* ================================================================
         * SÉQUENCE PREMIÈRE VISITE : BRIEFING INTERACTIF DU COACH REPZY
         * ================================================================ */}
        {isFirstVisit ? (
          <section className="max-w-2xl mx-auto px-4 sm:px-6 pt-10 pb-16 sm:pt-20">
            <div className="relative">
              {/* Halo vert menthe discret derrière la carte Coach */}
              <div
                aria-hidden="true"
                className="repzy-hero-halo pointer-events-none absolute -top-20 left-1/2 -translate-x-1/2 w-80 h-80 rounded-full"
              />

              <div className="relative repzy-card p-6 sm:p-8 space-y-6 border-[var(--border-subtle)] shadow-2xl/15 repzy-stagger-1">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <RepzyLogo size="lg" />
                  <span className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-[var(--accent-soft)] text-[var(--accent)] text-[11px] font-black tracking-wider">
                    <span className="w-2 h-2 rounded-full bg-[var(--accent)] animate-pulse" />
                    COACH PERSONNEL • HORS-LIGNE
                  </span>
                </div>

                <div className="space-y-3 repzy-stagger-2">
                  <p className="text-xs uppercase tracking-widest font-bold text-[var(--text-secondary)]">
                    Briefing du Coach REPZY
                  </p>
                  <blockquote className="text-base sm:text-lg font-medium leading-relaxed text-[var(--text-primary)] border-l-2 border-[var(--accent)] pl-4">
                    « Salut. Bienvenue sur REPZY. Je serai ton coach tout au
                    long de ton parcours — pas de promesses magiques ici, juste
                    de la méthode, des calculs calibrés sur ta morphologie et un
                    suivi honnête à chaque séance. Avant qu’on trace ton plan,
                    comment dois-je t’appeler ? »
                  </blockquote>
                </div>

                <form
                  onSubmit={handleCoachSubmit}
                  className="space-y-3 pt-1 repzy-stagger-3"
                >
                  <label htmlFor="coach-first-name" className="sr-only">
                    Ton prénom
                  </label>
                  <div className="flex flex-col sm:flex-row gap-3">
                    <input
                      id="coach-first-name"
                      type="text"
                      required
                      minLength={2}
                      autoFocus
                      autoComplete="given-name"
                      placeholder="Entre ton prénom..."
                      value={nameInput}
                      onChange={(e) => setNameInput(e.target.value)}
                      className="repzy-input text-base flex-1"
                    />
                    <button
                      type="submit"
                      disabled={savingName || nameInput.trim().length < 2}
                      style={{
                        backgroundColor: '#4EE388',
                        color: '#141414',
                      }}
                      className="min-h-12 px-6 rounded-xl font-extrabold text-sm inline-flex items-center justify-center gap-2 shrink-0 transition active:scale-98 disabled:opacity-45 cursor-pointer"
                    >
                      Commencer avec mon coach
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                  <p className="text-xs text-[var(--text-muted)]">
                    Stocké uniquement sur ton appareil (IndexedDB) • Modifiable
                    à tout moment dans ton Profil.
                  </p>
                </form>
              </div>
            </div>
          </section>
        ) : (
          <>
            {/* ==============================================================
             * BANDEAU DE BIENVENUE PERSONNALISÉ (RETOUR OU JUSTE ONBOARDÉ)
             * ============================================================== */}
            <section className="max-w-5xl mx-auto px-4 sm:px-6 pt-6 sm:pt-10">
              <div className="repzy-card p-5 sm:p-6 border-[var(--accent)]/40 flex flex-col sm:flex-row sm:items-center justify-between gap-4 repzy-stagger-1">
                <div className="space-y-1.5">
                  <span className="inline-flex items-center gap-2 text-[11px] font-black uppercase tracking-wider text-[var(--accent)]">
                    <span className="w-2 h-2 rounded-full bg-[var(--accent)] animate-pulse" />
                    Coach REPZY
                  </span>
                  <h2 className="text-lg sm:text-xl font-extrabold tracking-tight leading-snug">
                    {justOnboarded
                      ? `Parfait, ${userName}. Voici comment nous allons construire ta progression étape par étape.`
                      : `Bon retour à l'entraînement, ${userName}. Prêt pour ta séance du jour ?`}
                  </h2>
                </div>

                <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => onEnterApp('workout', 'musculation')}
                    className="repzy-btn-primary px-4 text-xs sm:text-sm inline-flex items-center justify-center gap-2 flex-1 sm:flex-initial cursor-pointer"
                  >
                    <Play className="w-4 h-4 fill-current" />
                    Musculation
                  </button>
                  <button
                    type="button"
                    onClick={() => onEnterApp('workout', 'cardio')}
                    className="repzy-btn-secondary px-4 text-xs sm:text-sm inline-flex items-center justify-center gap-2 flex-1 sm:flex-initial cursor-pointer"
                  >
                    <Activity className="w-4 h-4 text-[var(--accent)]" />
                    Course & Vélo
                  </button>
                  <button
                    type="button"
                    onClick={() => onEnterApp('roadmap')}
                    className="repzy-btn-secondary px-4 text-xs sm:text-sm inline-flex items-center justify-center gap-2 flex-1 sm:flex-initial cursor-pointer"
                  >
                    <Map className="w-4 h-4 text-[var(--accent)]" />
                    Programme
                  </button>
                </div>
              </div>
            </section>

            {/* ==============================================================
             * SECTION HERO & APERÇU INTERACTIF
             * ============================================================== */}
            <section className="max-w-5xl mx-auto px-4 sm:px-6 pt-8 pb-14 sm:pt-12 sm:pb-18">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
                <div className="lg:col-span-7 space-y-5 repzy-stagger-2">
                  <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-card)] text-xs font-semibold text-[var(--text-secondary)]">
                    <span className="w-2 h-2 rounded-full bg-[var(--accent)]" />
                    PWA 100 % Hors-Ligne • Open-Source
                  </div>

                  <h1 className="text-3xl sm:text-5xl font-black tracking-tight leading-[1.1]">
                    Ton parcours sportif calibré sur ta{' '}
                    <span className="text-[var(--accent)]">morphologie</span>,
                    pas à pas.
                  </h1>

                  <p className="text-sm sm:text-base text-[var(--text-secondary)] leading-relaxed max-w-xl">
                    REPZY calcule tes besoins exacts, découpe ton objectif en
                    paliers hebdomadaires et t’accompagne série après série en
                    salle — même en mode avion, sans compte ni abonnement.
                  </p>

                  <div className="flex flex-wrap items-center gap-3 pt-1">
                    <button
                      type="button"
                      onClick={() => onEnterApp('profile')}
                      className="repzy-btn-primary px-6 text-sm inline-flex items-center gap-2 cursor-pointer"
                    >
                      Accéder à mon espace
                      <ArrowRight className="w-4 h-4" />
                    </button>

                    <a
                      href="#methode"
                      className="repzy-btn-secondary px-5 text-sm inline-flex items-center gap-2"
                    >
                      Découvrir la méthode
                    </a>
                  </div>
                </div>

                {/* Carte d'aperçu interactif en direct */}
                <div className="lg:col-span-5 repzy-stagger-3">
                  <div className="repzy-card p-5 space-y-4 shadow-xl/10">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                        Exemple d’aperçu · Ectomorphe
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-[var(--accent-soft)] text-[var(--accent)] font-bold tabular-nums">
                        +440 kcal/j
                      </span>
                    </div>

                    <div className="p-3.5 rounded-xl bg-[var(--bg-main)] border border-[var(--border-subtle)] space-y-2">
                      <div className="flex items-baseline justify-between tabular-nums">
                        <span className="text-xs text-[var(--text-secondary)]">
                          Objectif Prise de masse
                        </span>
                        <span className="text-sm font-extrabold">
                          66.5 kg{' '}
                          <span className="text-[var(--text-muted)]">/</span>{' '}
                          <span className="text-[var(--accent)]">72.0 kg</span>
                        </span>
                      </div>
                      <div className="h-2.5 w-full rounded-full bg-[var(--bg-elevated)] overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all duration-500"
                          style={{
                            width: previewSetValidated ? '68%' : '56%',
                            backgroundColor: 'var(--accent)',
                          }}
                        />
                      </div>
                      <div className="flex justify-between text-[11px] text-[var(--text-muted)] tabular-nums">
                        <span>Départ 62.0 kg</span>
                        <span>Étape 2/4 · Semaine 11</span>
                      </div>
                    </div>

                    <div className="p-3.5 rounded-xl bg-[var(--bg-main)] border border-[var(--border-subtle)] space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <ExerciseLabel
                            name="Développé couché barre"
                            className="text-sm"
                          />
                          <p className="text-[11px] text-[var(--text-secondary)] tabular-nums mt-0.5">
                            Série 4/4 · 70 kg × 8 reps ·{' '}
                            <TermHint
                              term="1RM"
                              showParenthesis={false}
                              className="text-[11px]"
                            />{' '}
                            88.7 kg
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setPreviewSetValidated((v) => !v)}
                          aria-label="Tester la validation d'une série"
                          className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 transition cursor-pointer ${
                            previewSetValidated
                              ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
                              : 'bg-[var(--bg-elevated)] text-[var(--text-secondary)]'
                          }`}
                        >
                          <Check className="w-5 h-5 stroke-[2.5]" />
                        </button>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--border-subtle)] text-xs">
                        <span className="inline-flex items-center gap-1.5 text-[var(--text-secondary)] tabular-nums">
                          <Timer className="w-3.5 h-3.5 text-[var(--accent)]" />
                          Repos auto : 02:30
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 font-bold transition ${
                            previewSetValidated
                              ? 'text-[var(--accent)]'
                              : 'text-[var(--text-muted)]'
                          }`}
                        >
                          <TrendingUp className="w-3.5 h-3.5" />
                          {previewSetValidated
                            ? 'Prochaine séance : 72.5 kg'
                            : 'Cliquez ✓ pour valider'}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </section>

            {/* ==============================================================
             * SOUS-PARTIE 1 — SIMULATEUR MORPHOLOGIQUE INTERACTIF
             * ============================================================== */}
            <RevealSection
              id="methode"
              className="max-w-5xl mx-auto px-4 sm:px-6 py-12 sm:py-16 border-t border-[var(--border-subtle)]"
            >
              <div className="space-y-2 max-w-2xl">
                <span className="text-xs font-bold uppercase tracking-widest text-[var(--accent)]">
                  01 · Calibration Physiologique
                </span>
                <h2 className="text-2xl sm:text-3xl font-black tracking-tight">
                  Un moteur qui s’adapte à ton somatotype
                </h2>
                <p className="text-sm text-[var(--text-secondary)]">
                  Sélectionne une morphologie pour voir en direct comment REPZY
                  ajuste le <TermHint term="TDEE" />, les calories cibles et tes
                  temps de repos en salle.
                </p>
              </div>

              <div
                role="tablist"
                aria-label="Simulateur morphologique"
                className="grid grid-cols-3 gap-2 mt-6 max-w-xl"
              >
                {(
                  ['ectomorphe', 'mesomorphe', 'endomorphe'] as Morphologie[]
                ).map((m) => {
                  const active = selectedMorpho === m;
                  return (
                    <button
                      key={m}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setSelectedMorpho(m)}
                      className={`min-h-11 px-2 sm:px-3 rounded-xl text-xs sm:text-sm font-bold border transition cursor-pointer ${
                        active
                          ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      {MORPHO_META[m].label}
                    </button>
                  );
                })}
              </div>

              <div
                key={selectedMorpho}
                role="tabpanel"
                className="repzy-card p-5 sm:p-6 mt-5 space-y-5 repzy-tab-panel"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex items-center gap-4">
                    <MorphologyIllustration
                      morphologie={selectedMorpho}
                      size="md"
                    />
                    <div>
                      <h3 className="text-lg font-extrabold flex flex-wrap items-center gap-2">
                        Profil{' '}
                        <TermHint
                          term={selectedMorpho}
                          label={morphoStats.meta.label}
                        />
                        <span className="text-xs font-mono font-bold px-2 py-0.5 rounded-lg bg-[var(--accent-soft)] text-[var(--accent)]">
                          TDEE ×{morphoStats.coeff.toFixed(2)}
                        </span>
                      </h3>
                      <p className="text-xs sm:text-sm text-[var(--text-secondary)] mt-1">
                        {morphoStats.meta.tagline}
                      </p>
                    </div>
                  </div>

                  <div className="sm:w-48 space-y-1">
                    <div className="flex justify-between text-[11px] font-semibold text-[var(--text-secondary)]">
                      <span>Vitesse métabolique</span>
                      <span className="tabular-nums text-[var(--accent)]">
                        {morphoStats.meta.metabBarPct} %
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-[var(--bg-elevated)] overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-500"
                        style={{
                          width: `${morphoStats.meta.metabBarPct}%`,
                          backgroundColor: 'var(--accent)',
                        }}
                      />
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 tabular-nums">
                  <div className="p-3.5 rounded-xl bg-[var(--bg-main)] border border-[var(--border-subtle)]">
                    <span className="text-[11px] text-[var(--text-secondary)] flex items-center gap-1.5">
                      <Flame className="w-3.5 h-3.5 text-[var(--accent)]" />
                      Prise de masse
                    </span>
                    <p className="text-base sm:text-lg font-black mt-1 text-[var(--accent)]">
                      +{morphoStats.bulkKcal} kcal/j
                    </p>
                    <p className="text-[11px] text-[var(--text-muted)]">
                      +{morphoStats.bulkKg.toFixed(2)} kg / sem.
                    </p>
                  </div>

                  <div className="p-3.5 rounded-xl bg-[var(--bg-main)] border border-[var(--border-subtle)]">
                    <span className="text-[11px] text-[var(--text-secondary)] flex items-center gap-1.5">
                      <TrendingUp className="w-3.5 h-3.5 text-[var(--accent)]" />
                      Perte de gras
                    </span>
                    <p className="text-base sm:text-lg font-black mt-1">
                      {morphoStats.cutKcal} kcal/j
                    </p>
                    <p className="text-[11px] text-[var(--text-muted)]">
                      {morphoStats.cutKg.toFixed(2)} kg / sem.
                    </p>
                  </div>

                  <div className="p-3.5 rounded-xl bg-[var(--bg-main)] border border-[var(--border-subtle)]">
                    <span className="text-[11px] text-[var(--text-secondary)] flex items-center gap-1.5">
                      <Dumbbell className="w-3.5 h-3.5 text-[var(--accent)]" />
                      Séries en salle
                    </span>
                    <p className="text-base sm:text-lg font-black mt-1">
                      {morphoStats.training.repsMin}–
                      {morphoStats.training.repsMax} reps
                    </p>
                    <p className="text-[11px] text-[var(--text-muted)]">
                      {morphoStats.training.focus}
                    </p>
                  </div>

                  <div className="p-3.5 rounded-xl bg-[var(--bg-main)] border border-[var(--border-subtle)]">
                    <span className="text-[11px] text-[var(--text-secondary)] flex items-center gap-1.5">
                      <Timer className="w-3.5 h-3.5 text-[var(--accent)]" />
                      Repos & Protéines
                    </span>
                    <p className="text-base sm:text-lg font-black mt-1">
                      {morphoStats.training.reposSecondes} s
                    </p>
                    <p className="text-[11px] text-[var(--text-muted)]">
                      Protéines : {morphoStats.protGKg.toFixed(1)} g/kg
                    </p>
                  </div>
                </div>
              </div>
            </RevealSection>

            {/* ==============================================================
             * SOUS-PARTIE 2 — LE SUIVI EN 4 ÉTAPES
             * ============================================================== */}
            <RevealSection className="max-w-5xl mx-auto px-4 sm:px-6 py-12 sm:py-16 border-t border-[var(--border-subtle)]">
              <div className="space-y-2 max-w-2xl">
                <span className="text-xs font-bold uppercase tracking-widest text-[var(--accent)]">
                  02 · La Méthode Pas à Pas
                </span>
                <h2 className="text-2xl sm:text-3xl font-black tracking-tight">
                  De la première pesée jusqu’à ton objectif final
                </h2>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mt-8">
                {TIMELINE_STEPS.map(({ num, title, desc, icon: Icon }, idx) => (
                  <div
                    key={num}
                    className="repzy-card repzy-card-hover p-5 flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-mono font-black px-2.5 py-1 rounded-lg bg-[var(--accent-soft)] text-[var(--accent)]">
                          {num}
                        </span>
                        <Icon className="w-5 h-5 text-[var(--accent)]" />
                      </div>
                      <StepIllustration step={(idx + 1) as 1 | 2 | 3 | 4} />
                      <h3 className="text-base font-bold">{title}</h3>
                      <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                        {desc}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </RevealSection>

            {/* ==============================================================
             * SOUS-PARTIE 3 — CONÇU POUR LE TERRAIN & LIBRE
             * ============================================================== */}
            <RevealSection className="max-w-5xl mx-auto px-4 sm:px-6 py-12 sm:py-16 border-t border-[var(--border-subtle)]">
              <div className="space-y-2 max-w-2xl">
                <span className="text-xs font-bold uppercase tracking-widest text-[var(--accent)]">
                  03 · Conçu pour le terrain & Libre
                </span>
                <h2 className="text-2xl sm:text-3xl font-black tracking-tight">
                  Rapide, privé et 100 % sous ton contrôle
                </h2>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mt-8">
                {PILLARS.map(({ icon: Icon, title, desc }) => (
                  <div
                    key={title}
                    className="repzy-card repzy-card-hover p-5 space-y-3"
                  >
                    <div className="w-10 h-10 rounded-xl bg-[var(--accent-soft)] text-[var(--accent)] flex items-center justify-center">
                      <Icon className="w-5 h-5" />
                    </div>
                    <h3 className="text-base font-bold">{title}</h3>
                    <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                      {desc}
                    </p>
                  </div>
                ))}
              </div>
            </RevealSection>

            {/* Bannière CTA finale */}
            <RevealSection className="max-w-5xl mx-auto px-4 sm:px-6 pb-16">
              <div className="repzy-card p-6 sm:p-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-5 border-[var(--accent)]/40">
                <div className="space-y-1">
                  <h2 className="text-xl sm:text-2xl font-black tracking-tight">
                    Prêt à lancer ta prochaine séance, {userName} ?
                  </h2>
                  <p className="text-xs sm:text-sm text-[var(--text-secondary)]">
                    Ajuste ton profil, consulte ton programme adapté et entre
                    dans ta séance live.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onEnterApp('profile')}
                  className="repzy-btn-primary px-6 text-sm inline-flex items-center gap-2 shrink-0 cursor-pointer"
                >
                  Accéder à mon espace
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </RevealSection>
          </>
        )}
      </main>

      {/* Footer officiel avec signature */}
      <footer className="border-t border-[var(--border-subtle)] py-7">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-[var(--text-secondary)]">
          <div className="flex items-center gap-3">
            <RepzyLogo size="sm" />
            <span className="text-[11px] opacity-80">
              REPZY • Projet Open-Source
            </span>
          </div>
          <p className="text-xs font-light text-center sm:text-right">
            Développé et conçu par{' '}
            <span className="font-semibold text-[var(--text-primary)] inline-flex items-center gap-1">
              El Hadji Mor Ndiaye
              <span
                aria-hidden="true"
                className="inline-block w-1.5 h-1.5 rounded-full bg-[#4EE388]"
              />
            </span>
          </p>
        </div>
      </footer>
    </div>
  );
};
