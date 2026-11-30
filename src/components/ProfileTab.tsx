import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Check,
  Database,
  Download,
  Dumbbell,
  Eye,
  EyeOff,
  Flame,
  KeyRound,
  LogOut,
  RotateCcw,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  calculateNutritionPlan,
  getTrainingRecommendations,
  type EntreePesee,
  type Morphologie,
  type NiveauActivite,
  type ObjectifSportif,
  type ProfilUtilisateur,
  type Sexe,
} from '../lib/fitnessEngine';
import {
  isProfileComplete,
  type CardioSessionRecord,
  type SeanceEnregistree,
  type SeancePlanifiee,
} from '../services/storageService';
import { TermHint } from './TermHint';
import { MorphologyIllustration } from './BrandIllustrations';
import { ProgressionMarginCard } from './ProgressionMarginCard';

interface ProfileTabProps {
  profile: ProfilUtilisateur;
  workouts: SeanceEnregistree[];
  cardioSessions: CardioSessionRecord[];
  plannedSessions: SeancePlanifiee[];
  weighIns: EntreePesee[];
  onSaveProfile: (next: ProfilUtilisateur) => Promise<void>;
  onExportJSON: () => Promise<void>;
  onImportJSON: (file: File) => Promise<void>;
  onResetAllData: () => Promise<void>;
  onLogoutAthlete: () => void;
}

const MORPHOLOGIES: Array<{
  value: Morphologie;
  label: string;
  facteur: string;
  desc: string;
}> = [
  {
    value: 'ectomorphe',
    label: 'Ectomorphe',
    facteur: '×1.08',
    desc: 'Métabolisme rapide, ossature fine, NEAT élevé',
  },
  {
    value: 'mesomorphe',
    label: 'Mésomorphe',
    facteur: '×1.00',
    desc: 'Métabolisme équilibré, bonne réponse musculaire',
  },
  {
    value: 'endomorphe',
    label: 'Endomorphe',
    facteur: '×0.93',
    desc: 'Métabolisme économe, stockage énergétique facile',
  },
];

const ACTIVITES: Array<{ value: NiveauActivite; label: string; coeff: string }> = [
  { value: 'sedentaire', label: 'Sédentaire • Peu d’exercice', coeff: '×1.2' },
  { value: 'leger', label: 'Léger • 1-2 séances/sem', coeff: '×1.375' },
  { value: 'modere', label: 'Modéré • 3-5 séances/sem', coeff: '×1.55' },
  { value: 'intense', label: 'Intense • 6-7 séances/sem', coeff: '×1.725' },
];

const OBJECTIFS: Array<{ value: ObjectifSportif; label: string }> = [
  { value: 'prise_de_masse', label: 'Prise de masse' },
  { value: 'perte_de_gras', label: 'Perte de gras' },
  { value: 'maintien', label: 'Maintien' },
  { value: 'force', label: 'Force' },
];

export const ProfileTab: React.FC<ProfileTabProps> = ({
  profile,
  workouts,
  cardioSessions,
  plannedSessions,
  weighIns,
  onSaveProfile,
  onExportJSON,
  onImportJSON,
  onResetAllData,
  onLogoutAthlete,
}) => {
  const [draft, setDraft] = useState<ProfilUtilisateur>(profile);
  const [savedNotice, setSavedNotice] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [showPin, setShowPin] = useState(false);

  useEffect(() => {
    setDraft(profile);
  }, [profile]);

  const profileReady = isProfileComplete(draft);
  const plan = useMemo(
    () => (profileReady ? calculateNutritionPlan(draft) : null),
    [draft, profileReady]
  );
  const training = useMemo(
    () => getTrainingRecommendations(draft.morphologie),
    [draft.morphologie]
  );

  const handleChange = <K extends keyof ProfilUtilisateur>(
    key: K,
    value: ProfilUtilisateur[K]
  ) => {
    setDraft((prev) => ({ ...prev, [key]: value }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const toSave: ProfilUtilisateur = {
      ...draft,
      poidsInitialKg:
        draft.poidsInitialKg > 0 ? draft.poidsInitialKg : draft.poidsActuelKg,
    };
    setDraft(toSave);
    await onSaveProfile(toSave);
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 2200);
  };

  const handleResetAjustement = async () => {
    const next = { ...draft, ajustementCaloriqueActif: 0 };
    setDraft(next);
    await onSaveProfile(next);
  };

  const handleFileImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    await onImportJSON(file);
    e.target.value = '';
  };

  const caloriesDisplay = plan ? plan.macros.caloriesCibles : 0;
  const bmrDisplay = plan ? plan.bmr : 0;
  const tdeeDisplay = plan ? plan.tdeeAjuste : 0;
  const protG = plan ? plan.macros.proteinesG : 0;
  const lipG = plan ? plan.macros.lipidesG : 0;
  const glucG = plan ? plan.macros.glucidesG : 0;
  const protKcal = plan ? plan.macros.proteinesKcal : 0;
  const lipKcal = plan ? plan.macros.lipidesKcal : 0;
  const glucKcal = plan ? plan.macros.glucidesKcal : 0;

  const totalMacroKcal = protKcal + lipKcal + glucKcal;
  const pctProt =
    totalMacroKcal > 0 ? Math.round((protKcal / totalMacroKcal) * 100) : 0;
  const pctLip =
    totalMacroKcal > 0 ? Math.round((lipKcal / totalMacroKcal) * 100) : 0;
  const pctGluc = totalMacroKcal > 0 ? Math.max(0, 100 - pctProt - pctLip) : 0;

  return (
    <div className="space-y-5">
      {/* Bandeau Bienvenue Athlète + PIN + Changer d'athlète / Déconnexion */}
      <section className="repzy-card p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="min-w-0">
            <p className="text-[11px] uppercase tracking-wider font-bold text-[var(--accent)]">
              Espace Athlète Local
            </p>
            <h1 className="text-lg font-extrabold tracking-tight truncate">
              Bienvenue, {profile.nom?.trim() || 'Athlète'}
            </h1>
          </div>
          <button
            type="button"
            onClick={onLogoutAthlete}
            className="repzy-btn-secondary px-3 min-h-10 text-xs inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5 text-[var(--accent)]" />
            Changer d’athlète
          </button>
        </div>

        {profile.pinCode && (
          <div className="pt-2.5 border-t border-[var(--border-subtle)] flex items-center justify-between gap-2 text-xs">
            <span className="inline-flex items-center gap-1.5 text-[var(--text-secondary)] font-medium">
              <KeyRound className="w-3.5 h-3.5 text-[var(--accent)]" />
              Code PIN actuel :{' '}
              <strong className="font-mono font-extrabold text-[var(--text-primary)] tracking-widest tabular-nums">
                {showPin ? profile.pinCode : '••••'}
              </strong>
            </span>
            <button
              type="button"
              onClick={() => setShowPin((v) => !v)}
              aria-label={
                showPin ? 'Masquer le code PIN' : 'Afficher le code PIN'
              }
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[11px] font-bold text-[var(--text-primary)] hover:border-[var(--accent)] transition cursor-pointer"
            >
              {showPin ? (
                <>
                  <EyeOff className="w-3.5 h-3.5 text-[var(--accent)]" />
                  Masquer
                </>
              ) : (
                <>
                  <Eye className="w-3.5 h-3.5 text-[var(--accent)]" />
                  Afficher
                </>
              )}
            </button>
          </div>
        )}
      </section>

      {/* Carte Marge de Progression sur le Tableau de Bord */}
      <ProgressionMarginCard
        profile={profile}
        workouts={workouts}
        cardioSessions={cardioSessions}
        plannedSessions={plannedSessions}
        weighIns={weighIns}
      />

      {/* Carte Résumé Physiologique en Temps Réel */}
      <section className="repzy-card p-5 space-y-4">
        <div className="flex items-start justify-between gap-2.5">
          <div className="min-w-0">
            <p className="text-[11px] sm:text-xs uppercase tracking-wider font-semibold text-[var(--text-secondary)]">
              Cible Journalière Calculée
            </p>
            <div className="flex items-baseline gap-1.5 sm:gap-2 mt-1">
              <span className="text-3xl sm:text-4xl font-extrabold tracking-tight tabular-nums text-[var(--accent)]">
                {caloriesDisplay}
              </span>
              <span className="text-xs sm:text-sm font-semibold text-[var(--text-secondary)]">
                kcal / jour
              </span>
            </div>
          </div>
          <div className="text-right text-[11px] sm:text-xs space-y-1.5 tabular-nums shrink-0">
            <div className="px-2.5 py-1 rounded-lg bg-[var(--bg-elevated)] font-medium">
              <TermHint term="BMR" showParenthesis={false} /> :{' '}
              <span className="font-bold">{bmrDisplay}</span> kcal
            </div>
            <div className="px-2.5 py-1 rounded-lg bg-[var(--bg-elevated)] font-medium">
              <TermHint term="TDEE" showParenthesis={false} /> :{' '}
              <span className="font-bold">{tdeeDisplay}</span> kcal
            </div>
          </div>
        </div>

        {!profileReady && (
          <div className="p-3 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-xs text-[var(--text-secondary)]">
            Complète ton âge, ta taille, ton poids actuel et ton poids cible
            ci-dessous pour activer tes calculs morphologiques exacts.
          </div>
        )}

        <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-[var(--text-secondary)]">
          <TermHint term="BMR" />
          <TermHint term="TDEE" />
        </div>

        {/* Alerte Garde-fou BMR */}
        {plan?.plancherBmrActif && (
          <div className="flex items-start gap-2.5 p-3 rounded-xl border border-[var(--warning)]/40 bg-[var(--warning)]/10 text-xs leading-relaxed">
            <AlertTriangle className="w-4 h-4 shrink-0 text-[var(--warning)] mt-0.5" />
            <span>
              <strong>Garde-fou BMR actif :</strong> vos calories ont été
              plafonnées au minimum vital ({plan.bmr} kcal) pour protéger votre
              métabolisme.
            </span>
          </div>
        )}

        {/* Indicateur d'ajustement dynamique actif */}
        {(draft.ajustementCaloriqueActif ?? 0) !== 0 && (
          <div className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-[var(--accent-soft)] text-xs">
            <span>
              Ajustement dynamique actif :{' '}
              <strong className="tabular-nums">
                {(draft.ajustementCaloriqueActif ?? 0) > 0 ? '+' : ''}
                {draft.ajustementCaloriqueActif} kcal/j
              </strong>
            </span>
            <button
              type="button"
              onClick={handleResetAjustement}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[var(--bg-card)] text-[var(--text-primary)] font-semibold hover:opacity-80 cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" /> Réinitialiser
            </button>
          </div>
        )}

        {/* Barre Macros */}
        <div className="space-y-2">
          <div className="text-xs">
            <TermHint term="Macros" label="Macros" />
          </div>
          <div className="h-2.5 w-full rounded-full overflow-hidden flex bg-[var(--bg-elevated)]">
            <div
              style={{ width: `${pctProt}%`, backgroundColor: 'var(--accent)' }}
              title={`Protéines ${pctProt}%`}
            />
            <div
              style={{ width: `${pctLip}%`, backgroundColor: '#F59E0B' }}
              title={`Lipides ${pctLip}%`}
            />
            <div
              style={{ width: `${pctGluc}%`, backgroundColor: '#38BDF8' }}
              title={`Glucides ${pctGluc}%`}
            />
          </div>

          <div className="grid grid-cols-3 gap-2 sm:gap-2.5 pt-1">
            <div className="p-2.5 sm:p-3 rounded-xl bg-[var(--bg-main)] border border-[var(--border-subtle)] min-w-0">
              <div className="flex items-center gap-1 text-[11px] sm:text-xs text-[var(--text-secondary)] truncate">
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{ backgroundColor: 'var(--accent)' }}
                />
                <span className="truncate">Protéines</span>
              </div>
              <p className="text-base sm:text-lg font-extrabold tabular-nums mt-0.5">
                {protG} g
              </p>
              <p className="text-[10px] sm:text-[11px] text-[var(--text-muted)] tabular-nums truncate">
                {protKcal} kcal ({pctProt}%)
              </p>
            </div>

            <div className="p-2.5 sm:p-3 rounded-xl bg-[var(--bg-main)] border border-[var(--border-subtle)] min-w-0">
              <div className="flex items-center gap-1 text-[11px] sm:text-xs text-[var(--text-secondary)] truncate">
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{ backgroundColor: '#F59E0B' }}
                />
                <span className="truncate">Lipides</span>
              </div>
              <p className="text-base sm:text-lg font-extrabold tabular-nums mt-0.5">
                {lipG} g
              </p>
              <p className="text-[10px] sm:text-[11px] text-[var(--text-muted)] tabular-nums truncate">
                {lipKcal} kcal ({pctLip}%)
              </p>
            </div>

            <div className="p-2.5 sm:p-3 rounded-xl bg-[var(--bg-main)] border border-[var(--border-subtle)] min-w-0">
              <div className="flex items-center gap-1 text-[11px] sm:text-xs text-[var(--text-secondary)] truncate">
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{ backgroundColor: '#38BDF8' }}
                />
                <span className="truncate">Glucides</span>
              </div>
              <p className="text-base sm:text-lg font-extrabold tabular-nums mt-0.5">
                {glucG} g
              </p>
              <p className="text-[10px] sm:text-[11px] text-[var(--text-muted)] tabular-nums truncate">
                {glucKcal} kcal ({pctGluc}%)
              </p>
            </div>
          </div>
        </div>

        {/* Paramètres salle recommandés */}
        <div className="pt-2 border-t border-[var(--border-subtle)] flex items-center justify-between text-xs">
          <div className="flex items-center gap-2 text-[var(--text-secondary)]">
            <Dumbbell className="w-4 h-4 text-[var(--accent)]" />
            <span>
              Salle ({draft.morphologie}) :{' '}
              <strong className="text-[var(--text-primary)]">
                {training.repsMin}–{training.repsMax} reps
              </strong>{' '}
              · Repos{' '}
              <strong className="text-[var(--text-primary)]">
                {training.reposSecondes}s
              </strong>
            </span>
          </div>
          <span className="font-semibold text-[var(--accent)] hidden sm:inline">
            {training.focus}
          </span>
        </div>
      </section>

      {/* Formulaire de Profil & Objectif */}
      <form onSubmit={handleSubmit} className="repzy-card p-5 space-y-5">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold flex items-center gap-2">
            <Activity className="w-4 h-4 text-[var(--accent)]" />
            Paramètres Physiologiques
          </h2>
          <span className="text-xs text-[var(--text-secondary)] tabular-nums">
            Rythme :{' '}
            {plan
              ? `${plan.rythmeHebdoEffectifKg >= 0 ? '+' : ''}${plan.rythmeHebdoEffectifKg} kg/sem`
              : '—'}
          </span>
        </div>

        {/* Identité & Sexe */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <label
              htmlFor="repzy-nom"
              className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5"
            >
              Prénom / Pseudo
            </label>
            <input
              id="repzy-nom"
              type="text"
              required
              minLength={2}
              value={draft.nom}
              onChange={(e) => handleChange('nom', e.target.value)}
              className="repzy-input"
            />
            <span className="field-error">Veuillez saisir au moins 2 caractères.</span>
          </div>

          <div>
            <span className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
              Sexe biologique (Mifflin-St Jeor)
            </span>
            <div className="grid grid-cols-2 gap-2">
              {(['homme', 'femme'] as Sexe[]).map((sexe) => (
                <button
                  key={sexe}
                  type="button"
                  onClick={() => handleChange('sexe', sexe)}
                  className={`py-2.5 rounded-xl text-sm font-semibold border transition cursor-pointer ${
                    draft.sexe === sexe
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-main)] text-[var(--text-secondary)]'
                  }`}
                >
                  {sexe === 'homme' ? 'Homme' : 'Femme'}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Âge, Taille, Poids */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div>
            <label
              htmlFor="repzy-age"
              className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5"
            >
              Âge (ans)
            </label>
            <input
              id="repzy-age"
              type="number"
              required
              min={14}
              max={95}
              placeholder="ex. 24"
              value={draft.age > 0 ? draft.age : ''}
              onChange={(e) =>
                handleChange('age', e.target.value ? Number(e.target.value) : 0)
              }
              className="repzy-input tabular-nums"
            />
            <span className="field-error">Entre 14 et 95 ans.</span>
          </div>

          <div>
            <label
              htmlFor="repzy-taille"
              className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5"
            >
              Taille (cm)
            </label>
            <input
              id="repzy-taille"
              type="number"
              required
              min={120}
              max={230}
              placeholder="ex. 180"
              value={draft.tailleCm > 0 ? draft.tailleCm : ''}
              onChange={(e) =>
                handleChange(
                  'tailleCm',
                  e.target.value ? Number(e.target.value) : 0
                )
              }
              className="repzy-input tabular-nums"
            />
            <span className="field-error">Entre 120 et 230 cm.</span>
          </div>

          <div>
            <label
              htmlFor="repzy-poids-actuel"
              className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5"
            >
              Poids actuel (kg)
            </label>
            <input
              id="repzy-poids-actuel"
              type="number"
              step="0.1"
              required
              min={35}
              max={220}
              placeholder="ex. 65"
              value={draft.poidsActuelKg > 0 ? draft.poidsActuelKg : ''}
              onChange={(e) => {
                const val = e.target.value ? Number(e.target.value) : 0;
                handleChange('poidsActuelKg', val);
              }}
              className="repzy-input tabular-nums"
            />
            <span className="field-error">Entre 35 et 220 kg.</span>
          </div>

          <div>
            <label
              htmlFor="repzy-poids-cible"
              className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5"
            >
              Poids cible (kg)
            </label>
            <input
              id="repzy-poids-cible"
              type="number"
              step="0.1"
              required
              min={35}
              max={220}
              placeholder="ex. 72"
              value={draft.poidsCibleKg > 0 ? draft.poidsCibleKg : ''}
              onChange={(e) =>
                handleChange(
                  'poidsCibleKg',
                  e.target.value ? Number(e.target.value) : 0
                )
              }
              className="repzy-input tabular-nums"
            />
            <span className="field-error">Entre 35 et 220 kg.</span>
          </div>
        </div>

        {/* Morphologie (Somatotype) */}
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="block text-xs font-semibold text-[var(--text-secondary)]">
              Morphologie (Somatotype)
            </span>
            <TermHint
              term={draft.morphologie}
              label={`Comprendre : ${draft.morphologie}`}
              showParenthesis={false}
              className="text-xs"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            {MORPHOLOGIES.map((m) => {
              const active = draft.morphologie === m.value;
              return (
                <button
                  key={m.value}
                  type="button"
                  onClick={() => handleChange('morphologie', m.value)}
                  className={`p-3 rounded-xl text-left border transition cursor-pointer ${
                    active
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-main)]'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <MorphologyIllustration morphologie={m.value} size="sm" />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-1">
                        <span
                          className={`text-sm font-bold ${
                            active
                              ? 'text-[var(--accent)]'
                              : 'text-[var(--text-primary)]'
                          }`}
                        >
                          {m.label}
                        </span>
                        <span className="text-[11px] font-mono font-bold px-1.5 py-0.5 rounded bg-[var(--bg-elevated)]">
                          {m.facteur}
                        </span>
                      </div>
                      <p className="text-[11px] text-[var(--text-secondary)] mt-1 leading-snug">
                        {m.desc}
                      </p>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Objectif Sportif */}
        <div className="space-y-2">
          <span className="block text-xs font-semibold text-[var(--text-secondary)]">
            Objectif principal
          </span>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {OBJECTIFS.map((obj) => {
              const active = draft.objectif === obj.value;
              return (
                <button
                  key={obj.value}
                  type="button"
                  onClick={() => handleChange('objectif', obj.value)}
                  className={`py-2.5 px-3 rounded-xl text-xs sm:text-sm font-semibold border transition cursor-pointer ${
                    active
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-main)] text-[var(--text-secondary)]'
                  }`}
                >
                  {obj.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Niveau d'activité */}
        <div>
          <label
            htmlFor="repzy-activite"
            className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5"
          >
            Niveau d’activité physique
          </label>
          <select
            id="repzy-activite"
            value={draft.niveauActivite}
            onChange={(e) =>
              handleChange('niveauActivite', e.target.value as NiveauActivite)
            }
            className="repzy-input"
          >
            {ACTIVITES.map((a) => (
              <option key={a.value} value={a.value}>
                {a.label} ({a.coeff})
              </option>
            ))}
          </select>
        </div>

        <button
          type="submit"
          className="repzy-btn-primary w-full py-3.5 text-sm flex items-center justify-center gap-2 cursor-pointer"
        >
          {savedNotice ? (
            <>
              <Check className="w-4 h-4" /> Profil enregistré localement
            </>
          ) : (
            <>
              <Flame className="w-4 h-4" /> Enregistrer & Recalculer mon plan
            </>
          )}
        </button>
      </form>

      {/* Sauvegarde Locale & Export / Import JSON */}
      <section className="repzy-card p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold flex items-center gap-2">
            <Database className="w-4 h-4 text-[var(--accent)]" />
            Données Local-First (IndexedDB)
          </h3>
          <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-[var(--accent-soft)] text-[var(--accent)]">
            100 % Hors Ligne
          </span>
        </div>
        <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
          Toutes vos données restent sur votre appareil. Exportez une sauvegarde
          JSON à tout moment ou importez-la sur un autre téléphone.
        </p>
        <div className="space-y-2.5 pt-1">
          <button
            type="button"
            onClick={onExportJSON}
            className="repzy-btn-primary w-full py-3 px-4 text-xs flex items-center justify-center gap-2 cursor-pointer"
          >
            <Download className="w-4 h-4" />
            Exporter ma sauvegarde (changement de téléphone)
          </button>

          <label className="repzy-btn-secondary w-full py-2.5 px-3 text-xs flex items-center justify-center gap-2 cursor-pointer">
            <Upload className="w-4 h-4 text-[var(--accent)]" />
            Importer une sauvegarde (.json)
            <input
              type="file"
              accept="application/json,.json"
              onChange={handleFileImport}
              className="hidden"
            />
          </label>
        </div>

        {/* Gestion des données : Remettre mes données à zéro (confirmation en 2 temps) */}
        <div className="pt-3 mt-2 border-t border-[var(--border-subtle)] space-y-2.5">
          <p className="text-[11px] uppercase tracking-wider font-bold text-[var(--text-secondary)]">
            Gestion des données
          </p>

          {!confirmReset ? (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="w-full min-h-11 px-3 rounded-xl border border-[var(--danger)]/35 bg-[var(--danger)]/10 text-[var(--danger)] text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
            >
              <Trash2 className="w-4 h-4" />
              Remettre mes données à zéro
            </button>
          ) : (
            <div className="p-3.5 rounded-xl border border-[var(--danger)]/50 bg-[var(--danger)]/10 space-y-2.5">
              <p className="text-xs font-semibold text-[var(--text-primary)] leading-relaxed">
                Es-tu sûr de vouloir effacer tout l’historique (profil, séances,
                pesées, mensurations, photos, cardio) et repartir à 0 ?
              </p>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => void onResetAllData()}
                  className="min-h-11 rounded-xl bg-[var(--danger)] text-white text-xs font-extrabold cursor-pointer"
                >
                  Oui, tout effacer
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="repzy-btn-secondary min-h-11 text-xs cursor-pointer"
                >
                  Annuler
                </button>
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  );
};

