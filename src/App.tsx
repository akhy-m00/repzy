import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  BarChart3,
  Calendar,
  Download,
  Dumbbell,
  Home,
  Map,
  Moon,
  Sun,
  TrendingUp,
  User,
  Users,
  WifiOff,
} from 'lucide-react';
import {
  addDaysISO,
  type EntreePesee,
  type ProfilUtilisateur,
} from './lib/fitnessEngine';
import { calculateWeeklyScore, getMondayISO } from './lib/weeklyReportEngine';
import type { JourProgramme, ProgrammeAdapte } from './lib/programGenerator';
import {
  createDefaultProfile,
  hasPersonalizedName,
  storageService,
  type CardioSessionRecord,
  type MensurationRecord,
  type PhotoProgressionRecord,
  type SeanceEnregistree,
  type SeancePlanifiee,
} from './services/storageService';
import { useTheme } from './hooks/useTheme';
import { useIsStandalonePWA } from './hooks/useIsStandalonePWA';
import { verifyAthleteCredentials } from './lib/athleteAuth';
import { RepzyLogo } from './components/RepzyLogo';
import { AthleteLoginScreen } from './components/AthleteLoginScreen';
import { LandingPage } from './components/LandingPage';
import { ProfileTab } from './components/ProfileTab';
import { RoadmapTab } from './components/RoadmapTab';
import { CalendarTab } from './components/CalendarTab';
import { LiveWorkoutTab } from './components/LiveWorkoutTab';
import { CardioTab } from './components/CardioTab';
import { StatsTab } from './components/StatsTab';
import {
  PartnersView,
  type PartnersTab,
  type ShareDraftPayload,
} from './components/PartnersView';

interface PartnersErrorBoundaryProps {
  onClose: () => void;
  children: React.ReactNode;
}

interface PartnersErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
  retryKey: number;
}

class PartnersErrorBoundary extends React.Component<
  PartnersErrorBoundaryProps,
  PartnersErrorBoundaryState
> {
  state: PartnersErrorBoundaryState = {
    hasError: false,
    errorMessage: '',
    retryKey: 0,
  };

  static getDerivedStateFromError(
    error: unknown
  ): Partial<PartnersErrorBoundaryState> {
    const message =
      error instanceof Error
        ? error.message
        : typeof error === 'string'
          ? error
          : 'Erreur inconnue';
    return { hasError: true, errorMessage: message };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="fixed inset-0 z-40 bg-[#000000] text-white flex items-center justify-center p-6">
          <div className="w-full max-w-sm rounded-3xl bg-[#080808] border border-[#4EE388]/50 p-6 text-center space-y-4">
            <Users className="w-8 h-8 text-[#4EE388] mx-auto" />
            <div className="space-y-1.5">
              <h2 className="text-base font-black">
                Partenaires momentanément indisponible
              </h2>
              <p className="text-xs text-[#A1A1AA] leading-relaxed">
                Un imprévu s’est produit lors de l’ouverture de l’espace
                Partenaires. Toutes tes données locales restent intactes.
              </p>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={this.props.onClose}
                className="flex-1 min-h-11 rounded-xl bg-[#121212] border border-[#1C1C1C] text-xs font-bold text-white cursor-pointer"
              >
                Retour
              </button>
              <button
                type="button"
                onClick={() =>
                  this.setState((s) => ({
                    hasError: false,
                    errorMessage: '',
                    retryKey: s.retryKey + 1,
                  }))
                }
                className="flex-1 min-h-11 rounded-xl bg-[#4EE388] text-black text-xs font-black cursor-pointer"
              >
                Réessayer
              </button>
            </div>
            {this.state.errorMessage && (
              <p className="text-[10px] font-mono text-[#71717A] break-all pt-1">
                {this.state.errorMessage}
              </p>
            )}
          </div>
        </div>
      );
    }

    return (
      <React.Fragment key={this.state.retryKey}>
        {this.props.children}
      </React.Fragment>
    );
  }
}
import {
  InstallDemoModal,
  type BeforeInstallPromptEvent,
} from './components/InstallDemoModal';

type TabKey = 'profile' | 'roadmap' | 'calendar' | 'workout' | 'stats';
type ViewMode = 'login' | 'landing' | 'app';

const PENDING_INVITE_STORAGE_KEY = 'repzy_pending_invite_handle';

function sanitizeInviteHandle(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const cleaned = raw
    .replace(/^@+/, '')
    .replace(/[^a-zA-Z0-9_]/g, '')
    .trim()
    .toLowerCase()
    .slice(0, 24);
  return cleaned.length >= 2 ? cleaned : null;
}

function captureInitialInviteHandle(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const url = new URL(window.location.href);
    const fromQuery = sanitizeInviteHandle(
      url.searchParams.get('invite') ?? url.searchParams.get('ref')
    );
    if (fromQuery) {
      try {
        window.sessionStorage.setItem(PENDING_INVITE_STORAGE_KEY, fromQuery);
        window.localStorage.setItem(PENDING_INVITE_STORAGE_KEY, fromQuery);
      } catch {
        // Ignore storage errors
      }
      url.searchParams.delete('invite');
      url.searchParams.delete('ref');
      const nextUrl = `${url.pathname}${url.search}${url.hash}`;
      window.history.replaceState({}, '', nextUrl || '/');
      return fromQuery;
    }
  } catch {
    // Ignore URL parse errors
  }

  try {
    const saved =
      window.sessionStorage.getItem(PENDING_INVITE_STORAGE_KEY) ??
      window.localStorage.getItem(PENDING_INVITE_STORAGE_KEY);
    return sanitizeInviteHandle(saved);
  } catch {
    return null;
  }
}

const TABS: Array<{
  key: TabKey;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { key: 'profile', label: 'Profil', icon: User },
  { key: 'roadmap', label: 'Parcours', icon: Map },
  { key: 'calendar', label: 'Calendrier', icon: Calendar },
  { key: 'workout', label: 'Séance', icon: Dumbbell },
  { key: 'stats', label: 'Stats', icon: BarChart3 },
];

export default function App() {
  const { theme, toggleTheme } = useTheme();
  const [view, setView] = useState<ViewMode>('login');
  const [authChecked, setAuthChecked] = useState<boolean>(false);
  const [activeTab, setActiveTab] = useState<TabKey>('profile');
  const [workoutMode, setWorkoutMode] = useState<'musculation' | 'cardio'>(
    'musculation'
  );
  const [profile, setProfile] = useState<ProfilUtilisateur | null>(null);
  const [weighIns, setWeighIns] = useState<EntreePesee[]>([]);
  const [workouts, setWorkouts] = useState<SeanceEnregistree[]>([]);
  const [cardioSessions, setCardioSessions] = useState<CardioSessionRecord[]>(
    []
  );
  const [plannedSessions, setPlannedSessions] = useState<SeancePlanifiee[]>([]);
  const [measurements, setMeasurements] = useState<MensurationRecord[]>([]);
  const [photos, setPhotos] = useState<PhotoProgressionRecord[]>([]);
  const [activePlannedSession, setActivePlannedSession] =
    useState<SeancePlanifiee | null>(null);
  const [activeProgramDay, setActiveProgramDay] =
    useState<JourProgramme | null>(null);
  const [isOffline, setIsOffline] = useState<boolean>(
    typeof navigator !== 'undefined' ? !navigator.onLine : false
  );
  const [toast, setToast] = useState<string | null>(null);
  const [partnersOpen, setPartnersOpen] = useState<boolean>(false);
  const [partnersInitialTab, setPartnersInitialTab] =
    useState<PartnersTab>('feed');
  const [shareDraft, setShareDraft] = useState<ShareDraftPayload | null>(null);
  const [socialNotifCount, setSocialNotifCount] = useState<number>(0);
  const mainScrollRef = useRef<HTMLElement | null>(null);
  const [installModalOpen, setInstallModalOpen] = useState<boolean>(false);
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const isStandalone = useIsStandalonePWA();
  const [pendingInviteHandle, setPendingInviteHandle] = useState<string | null>(
    () => captureInitialInviteHandle()
  );
  const autoOpenedInviteRef = useRef<string | null>(null);

  const handleClearInviteHandle = useCallback(() => {
    setPendingInviteHandle(null);
    autoOpenedInviteRef.current = null;
    try {
      window.sessionStorage.removeItem(PENDING_INVITE_STORAGE_KEY);
      window.localStorage.removeItem(PENDING_INVITE_STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
  }, []);

  // Capture les liens entrants via Launch Handler API lorsque la PWA Android est déjà ouverte
  useEffect(() => {
    const win = window as Window & {
      launchQueue?: {
        setConsumer: (
          consumer: (params: { targetURL?: string }) => void
        ) => void;
      };
    };
    if (!win.launchQueue?.setConsumer) return;
    try {
      win.launchQueue.setConsumer((launchParams) => {
        if (!launchParams?.targetURL) return;
        try {
          const parsed = new URL(launchParams.targetURL);
          const invited = sanitizeInviteHandle(
            parsed.searchParams.get('invite') ?? parsed.searchParams.get('ref')
          );
          if (invited) {
            try {
              window.sessionStorage.setItem(PENDING_INVITE_STORAGE_KEY, invited);
              window.localStorage.setItem(PENDING_INVITE_STORAGE_KEY, invited);
            } catch {
              // Ignore storage errors
            }
            autoOpenedInviteRef.current = null;
            setPendingInviteHandle(invited);
          }
        } catch {
          // Ignore malformed launch URL
        }
      });
    } catch {
      // Ignore unsupported launchQueue
    }
  }, []);

  // Ouvre automatiquement Partenaires > Potes sur l'ami invité dès l'entrée dans l'app
  useEffect(() => {
    if (view !== 'app' || !pendingInviteHandle) return;
    if (autoOpenedInviteRef.current === pendingInviteHandle) return;
    autoOpenedInviteRef.current = pendingInviteHandle;
    setPartnersInitialTab('friends');
    setShareDraft(null);
    setPartnersOpen(true);
  }, [view, pendingInviteHandle]);

  const personalizedName = hasPersonalizedName(profile)
    ? profile!.nom.trim()
    : null;
  const athleteFirstName =
    profile?.prenom?.trim() ||
    (personalizedName ? personalizedName.split(/\s+/)[0] : null);
  const athleteLastName =
    profile?.nomFamille?.trim() ||
    (personalizedName && personalizedName.includes(' ')
      ? personalizedName.split(/\s+/).slice(1).join(' ')
      : null);

  // Détection en arrière-plan des nouveaux abonnés et réactions Respect
  useEffect(() => {
    if (view !== 'app' || !profile || isOffline) return;
    let cancelled = false;
    let unsubscribe: (() => void) | undefined;

    void import('./services/socialOnlineService')
      .then(({ resolveAthleteOnlineId, socialOnlineService }) => {
        if (cancelled) return;
        const myId = resolveAthleteOnlineId(profile);

        const refreshCount = () => {
          void socialOnlineService
            .fetchUnreadNotifications(myId)
            .then((items) => {
              if (!cancelled) setSocialNotifCount(items.length);
            })
            .catch(() => {});
        };

        refreshCount();
        unsubscribe = socialOnlineService.subscribeToSocialNotifications(
          myId,
          refreshCount
        );
      })
      .catch(() => {});

    return () => {
      cancelled = true;
      unsubscribe?.();
    };
  }, [view, profile, isOffline]);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3200);
  }, []);

  const refreshAll = useCallback(async (ensureDefault = false) => {
    try {
      let loadedProfile = await storageService.getProfile();
      if (!loadedProfile && ensureDefault) {
        loadedProfile = await storageService.saveProfile(
          createDefaultProfile()
        );
      }

      const [
        loadedWeighIns,
        loadedWorkouts,
        loadedCardio,
        loadedPlanned,
        loadedMeasurements,
        loadedPhotos,
      ] = await Promise.all([
        storageService.getWeighIns(),
        storageService.getWorkouts(),
        storageService.getCardioSessions(),
        storageService.getPlannedSessions(),
        storageService.getMeasurements(),
        storageService.getProgressPhotos(),
      ]);

      setProfile(loadedProfile);
      setWeighIns(loadedWeighIns);
      setWorkouts(loadedWorkouts);
      setCardioSessions(loadedCardio);
      setPlannedSessions(loadedPlanned);
      setMeasurements(loadedMeasurements);
      setPhotos(loadedPhotos);
    } catch {
      // Fallback mémoire propre si IndexedDB est bloqué (ex: navigation privée restrictive)
      if (ensureDefault) {
        setProfile((prev) => prev ?? createDefaultProfile());
      }
    }
  }, []);

  useEffect(() => {
    let active = true;
    const init = async () => {
      await refreshAll(false);
      if (!active) return;
      try {
        const existing = await storageService.getProfile();
        if (hasPersonalizedName(existing)) {
          setView('app');
        } else {
          setView('login');
        }
      } catch {
        setView('login');
      } finally {
        if (active) setAuthChecked(true);
      }
    };
    void init();
    return () => {
      active = false;
    };
  }, [refreshAll]);

  useEffect(() => {
    document.documentElement.dataset.view = view;
    return () => {
      delete document.documentElement.dataset.view;
    };
  }, [view]);

  useEffect(() => {
    const onOnline = () => setIsOffline(false);
    const onOffline = () => setIsOffline(true);
    const onBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    const onAppInstalled = () => {
      setDeferredPrompt(null);
      setInstallModalOpen(false);
    };
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    window.addEventListener('beforeinstallprompt', onBeforeInstallPrompt);
    window.addEventListener('appinstalled', onAppInstalled);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('beforeinstallprompt', onBeforeInstallPrompt);
      window.removeEventListener('appinstalled', onAppInstalled);
    };
  }, []);

  const handleTriggerDirectInstall = async () => {
    if (!deferredPrompt) return;
    try {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice.outcome === 'accepted') {
        setInstallModalOpen(false);
      }
      setDeferredPrompt(null);
    } catch {
      // Ignore prompt errors
    }
  };

  const handleAthleteLogin = async (
    firstName: string,
    lastName: string,
    pin: string
  ): Promise<string | null> => {
    const cleanFirst = firstName.trim();
    const cleanLast = lastName.trim();
    const fullName = `${cleanFirst} ${cleanLast}`.trim();

    let existing: ProfilUtilisateur | null = profile;
    try {
      existing = await storageService.getProfile();
    } catch {
      // Fallback sur le profil mémoire
    }

    const check = verifyAthleteCredentials(existing, cleanFirst, cleanLast, pin);
    if (!check.ok) {
      return check.error ?? 'Prénom, nom ou code PIN incorrect.';
    }

    const nextProfile: ProfilUtilisateur = existing
      ? {
          ...existing,
          nom: fullName,
          prenom: cleanFirst,
          nomFamille: cleanLast,
          pinCode: pin,
          athleteKey: check.athleteKey,
        }
      : {
          ...createDefaultProfile(fullName),
          prenom: cleanFirst,
          nomFamille: cleanLast,
          pinCode: pin,
          athleteKey: check.athleteKey,
        };

    try {
      await storageService.saveProfile(nextProfile);
    } catch {
      // Fallback mémoire
    }
    setProfile(nextProfile);
    setActiveTab('profile');
    setView('app');
    showToast(`Bienvenue, ${fullName} !`);
    return null;
  };

  const handleImportBackupFromLogin = async (
    file: File
  ): Promise<string | null> => {
    try {
      const content = await file.text();
      await storageService.importFromJSON(content);
      await refreshAll(true);
      setActiveTab('profile');
      setView('app');
      showToast('Sauvegarde restaurée avec succès !');
      return null;
    } catch (err) {
      return err instanceof Error
        ? err.message
        : 'Impossible de lire ce fichier de sauvegarde.';
    }
  };

  const handleLogoutAthlete = () => {
    setView('login');
  };

  const handleSaveFirstName = async (firstName: string) => {
    try {
      const existing = await storageService.getProfile();
      const nextProfile = existing
        ? { ...existing, nom: firstName }
        : createDefaultProfile(firstName);
      await storageService.saveProfile(nextProfile);
      setProfile(nextProfile);
    } catch {
      setProfile((prev) =>
        prev ? { ...prev, nom: firstName } : createDefaultProfile(firstName)
      );
    }
  };

  const handleSelectTab = (tab: TabKey) => {
    setActiveTab(tab);
    mainScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const syncLiveStatsToSocial = useCallback(async () => {
    if (typeof navigator !== 'undefined' && !navigator.onLine) return;
    try {
      const [latestProfile, latestWorkouts, latestCardio, latestPlanned] =
        await Promise.all([
          storageService.getProfile(),
          storageService.getWorkouts(),
          storageService.getCardioSessions(),
          storageService.getPlannedSessions(),
        ]);
      if (!latestProfile) return;

      const {
        buildAthleteHandle,
        formatCustomHandle,
        resolveAthleteNames,
        resolveAthleteOnlineId,
        socialOnlineService,
      } = await import('./services/socialOnlineService');

      const myId = resolveAthleteOnlineId(latestProfile);
      const { firstName, lastName } = resolveAthleteNames(latestProfile);
      const handle =
        latestProfile.socialHandle && latestProfile.socialHandle.trim().length > 1
          ? formatCustomHandle(latestProfile.socialHandle)
          : buildAthleteHandle(firstName, lastName, myId);
      const monday = getMondayISO(new Date().toISOString().slice(0, 10));
      const weekly = calculateWeeklyScore({
        weekStartISO: monday,
        workouts: latestWorkouts,
        cardioSessions: latestCardio,
        plannedSessions: latestPlanned,
      });
      const totalKm =
        Math.round(
          latestCardio.reduce((sum, c) => sum + (Number(c?.distanceKm) || 0), 0) *
            100
        ) / 100;

      await socialOnlineService.syncMyAthleteProfile({
        id: myId,
        first_name: firstName,
        last_name: lastName,
        handle,
        morphology: latestProfile.morphologie || 'ectomorphe',
        weekly_score: weekly.score,
        total_workouts: latestWorkouts.length + latestCardio.length,
        total_km: totalKm,
        bio: latestProfile.socialBio ?? '',
        avatar_data: latestProfile.avatarDataUrl ?? null,
      });
    } catch {
      // Synchro silencieuse en arrière-plan
    }
  }, []);

  const handleActivitySavedAndSync = useCallback(async () => {
    await refreshAll(true);
    void syncLiveStatsToSocial();
  }, [refreshAll, syncLiveStatsToSocial]);

  const handleOpenShareWithFriends = (draft: ShareDraftPayload) => {
    setShareDraft(draft);
    setPartnersOpen(true);
  };

  const handleEnterApp = async (
    initialTab: TabKey = 'profile',
    workoutSubMode?: 'musculation' | 'cardio'
  ) => {
    if (!profile) {
      await refreshAll(true);
    }
    if (workoutSubMode) {
      setWorkoutMode(workoutSubMode);
    }
    setActiveTab(initialTab);
    setView('app');
    requestAnimationFrame(() => {
      mainScrollRef.current?.scrollTo({ top: 0 });
    });
  };

  const handleReturnLanding = () => {
    setView('landing');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSaveProfile = async (next: ProfilUtilisateur) => {
    await storageService.saveProfile(next);
    setProfile(next);
  };

  const handleAddWeighIn = async (
    dateISO: string,
    poidsKg: number,
    note?: string
  ) => {
    await storageService.addWeighIn({ dateISO, poidsKg, note });
    await refreshAll(true);
    showToast(`Pesée de ${poidsKg} kg enregistrée.`);
  };

  const handleDeleteWeighIn = async (id: number) => {
    await storageService.deleteWeighIn(id);
    await refreshAll(true);
  };

  const handleDeleteWorkout = async (id: number) => {
    await storageService.deleteWorkout(id);
    await refreshAll(true);
  };

  const handleDeleteCardioSession = async (id: number) => {
    await storageService.deleteCardioSession(id);
    await refreshAll(true);
  };

  const handleAddPlannedSession = async (
    session: Omit<SeancePlanifiee, 'id'>
  ) => {
    await storageService.addPlannedSession(session);
    await refreshAll(true);
    showToast(`Séance planifiée à ${session.plannedTime}.`);
  };

  const handleRescheduleSession = async (
    id: number,
    newDateISO: string,
    newTime?: string
  ) => {
    await storageService.reschedulePlannedSession(id, newDateISO, newTime);
    await refreshAll(true);
    showToast(`Séance reportée au ${newDateISO}.`);
  };

  const handleDeletePlannedSession = async (id: number) => {
    await storageService.deletePlannedSession(id);
    await refreshAll(true);
  };

  const handleStartPlannedWorkout = (session: SeancePlanifiee) => {
    setActiveProgramDay(null);
    setActivePlannedSession(session);
    setWorkoutMode('musculation');
    handleSelectTab('workout');
  };

  const handleApplyProgramToCalendar = async (program: ProgrammeAdapte) => {
    const mondayISO = getMondayISO(new Date().toISOString().slice(0, 10));
    for (const jour of program.jours) {
      const dateISO = addDaysISO(mondayISO, jour.jourIndex);
      await storageService.addPlannedSession({
        dateISO,
        plannedTime: jour.heureSuggerer,
        programmeId: jour.seanceId,
        programmeNom: jour.titre,
        status: 'planifiee',
      });
    }
    await refreshAll(true);
    showToast(
      `${program.jours.length} séances planifiées dans le Calendrier !`
    );
  };

  const handleStartProgramDay = (day: JourProgramme) => {
    setActivePlannedSession(null);
    setActiveProgramDay(day);
    setWorkoutMode('musculation');
    handleSelectTab('workout');
  };

  const handleAddMeasurement = async (
    entry: Omit<MensurationRecord, 'id'>
  ) => {
    await storageService.addMeasurement(entry);
    await refreshAll(true);
    showToast('Mensurations enregistrées.');
  };

  const handleDeleteMeasurement = async (id: number) => {
    await storageService.deleteMeasurement(id);
    await refreshAll(true);
  };

  const handleAddPhoto = async (entry: Omit<PhotoProgressionRecord, 'id'>) => {
    await storageService.addProgressPhoto(entry);
    await refreshAll(true);
    showToast('Photo ajoutée au coffre-fort local.');
  };

  const handleDeletePhoto = async (id: number) => {
    await storageService.deleteProgressPhoto(id);
    await refreshAll(true);
  };

  const handleApplyCalorieAdjustment = async (deltaKcal: number) => {
    if (!profile) return;
    const next: ProfilUtilisateur = {
      ...profile,
      ajustementCaloriqueActif:
        (profile.ajustementCaloriqueActif ?? 0) + deltaKcal,
    };
    await storageService.saveProfile(next);
    setProfile(next);
    showToast(
      `Plan ajusté de ${deltaKcal > 0 ? '+' : ''}${deltaKcal} kcal/jour.`
    );
  };

  const handleExportJSON = async () => {
    const json = await storageService.exportToJSON();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `repzy-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Sauvegarde téléchargée.');
  };

  const handleImportJSON = async (file: File) => {
    try {
      const content = await file.text();
      await storageService.importFromJSON(content);
      await refreshAll(true);
      showToast('Sauvegarde restaurée avec succès.');
    } catch (err) {
      showToast(
        err instanceof Error
          ? err.message
          : 'Erreur lors de la restauration de la sauvegarde.'
      );
    }
  };

  const handleDeleteAccountComplete = useCallback(async () => {
    try {
      await storageService.clearAllData();
    } catch {
      // Ignore IndexedDB errors
    }
    try {
      window.localStorage.clear();
      window.sessionStorage.clear();
    } catch {
      // Ignore storage errors
    }
    setProfile(null);
    setWeighIns([]);
    setWorkouts([]);
    setCardioSessions([]);
    setPlannedSessions([]);
    setMeasurements([]);
    setPhotos([]);
    setSocialNotifCount(0);
    setPartnersOpen(false);
    setPartnersInitialTab('feed');
    setShareDraft(null);
    setPendingInviteHandle(null);
    setView('login');
  }, []);

  const handleResetAllData = async () => {
    try {
      await storageService.clearAllData();
    } catch {
      // Ignore IndexedDB errors
    }
    try {
      localStorage.clear();
    } catch {
      // Ignore storage errors
    }
    window.location.reload();
  };

  if (!authChecked) {
    return (
      <div className="min-h-dvh flex items-center justify-center bg-[var(--bg-main)] text-[var(--text-secondary)] text-sm">
        Chargement de REPZY…
      </div>
    );
  }

  if (view === 'login') {
    return (
      <>
        {!isStandalone && pendingInviteHandle && (
          <div className="fixed top-0 inset-x-0 z-50 bg-[#080808] border-b border-[#4EE388]/60 px-4 py-2.5 pt-[max(0.65rem,env(safe-area-inset-top))] text-xs text-white flex items-center justify-between gap-2 shadow-lg">
            <p className="leading-snug">
              Tu as déjà installé REPZY ? Ouvre directement l’application sur ton
              écran d’accueil pour retrouver{' '}
              <strong className="text-[#4EE388]">@{pendingInviteHandle}</strong>.
            </p>
            <button
              type="button"
              onClick={handleClearInviteHandle}
              aria-label="Fermer"
              className="px-2 py-1 rounded-lg bg-[#121212] text-[#A1A1AA] text-[11px] font-bold shrink-0 cursor-pointer"
            >
              ✕
            </button>
          </div>
        )}
        <AthleteLoginScreen
          existingFirstName={athleteFirstName}
          existingLastName={athleteLastName}
          hasProtectedProfile={Boolean(profile?.pinCode)}
          onLogin={handleAthleteLogin}
          onImportBackup={handleImportBackupFromLogin}
        />
      </>
    );
  }

  if (view === 'landing') {
    return (
      <>
        <LandingPage
          theme={theme}
          onToggleTheme={toggleTheme}
          userName={personalizedName}
          isStandalone={isStandalone}
          onSaveFirstName={handleSaveFirstName}
          onOpenInstallModal={() => setInstallModalOpen(true)}
          onEnterApp={handleEnterApp}
        />
        <InstallDemoModal
          open={installModalOpen}
          onClose={() => setInstallModalOpen(false)}
          deferredPrompt={deferredPrompt}
          onTriggerDirectInstall={handleTriggerDirectInstall}
          isStandalone={isStandalone}
        />
      </>
    );
  }

  if (!profile) {
    return (
      <div className="min-h-dvh flex items-center justify-center bg-[var(--bg-main)] text-[var(--text-secondary)] text-sm">
        Chargement de REPZY…
      </div>
    );
  }

  return (
    <>
      {/* Architecture App Shell fixe plein écran (iOS Safari & PWA) */}
      <div className="fixed inset-0 flex flex-col w-full h-dvh overflow-hidden bg-[var(--bg-main)] text-[var(--text-primary)]">
        {/* 1. En-tête supérieur fixe avec safe-area-inset-top */}
        <header className="shrink-0 z-30 border-b border-[var(--border-subtle)] bg-[var(--bg-main)] pt-[max(0.75rem,env(safe-area-inset-top))]">
          <div className="max-w-2xl mx-auto px-4 h-12 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <button
                type="button"
                onClick={handleReturnLanding}
                title="Revenir à la page d'accueil"
                aria-label="REPZY — Revenir à la page d'accueil"
                className="flex items-center min-h-11 hover:opacity-85 repzy-logo-glow cursor-pointer shrink-0"
              >
                <RepzyLogo size="sm" />
              </button>
              {personalizedName && (
                <span className="hidden xs:inline-block sm:inline-block truncate text-xs font-semibold text-[var(--text-secondary)] border-l border-[var(--border-subtle)] pl-2">
                  Bienvenue,{' '}
                  <strong className="text-[var(--text-primary)]">
                    {personalizedName}
                  </strong>
                </span>
              )}
              {isOffline && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-[var(--bg-elevated)] text-[var(--accent)] shrink-0">
                  <WifiOff className="w-3 h-3" /> Hors ligne
                </span>
              )}
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {!isStandalone && (
                <button
                  type="button"
                  onClick={() => setInstallModalOpen(true)}
                  aria-label="Télécharger l'application REPZY"
                  title="Télécharger l'app"
                  className="min-h-11 px-2.5 rounded-xl bg-[var(--bg-card)] border border-[var(--border-subtle)] inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--accent)] hover:border-[var(--accent)] transition cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  <span className="hidden sm:inline">Télécharger l’app</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  setShareDraft(null);
                  setPartnersOpen(true);
                }}
                aria-label="Partenaires et Compétition"
                title="Partenaires & Compétition"
                className="relative w-11 h-11 rounded-xl bg-[var(--bg-card)] border border-[var(--border-subtle)] flex items-center justify-center text-[var(--text-primary)] hover:border-[var(--accent)] repzy-press cursor-pointer"
              >
                <Users className="w-4 h-4 text-[var(--accent)]" />
                {socialNotifCount > 0 ? (
                  <span
                    aria-label={`${socialNotifCount} nouvelle(s) notification(s)`}
                    className="absolute -top-1 -right-1 min-w-5 h-5 px-1 rounded-full bg-[#4EE388] text-black text-[10px] font-black flex items-center justify-center ring-2 ring-[var(--bg-main)] repzy-pulse-glow tabular-nums"
                  >
                    {socialNotifCount > 9 ? '9+' : socialNotifCount}
                  </span>
                ) : (
                  !isOffline && (
                    <span
                      aria-hidden="true"
                      className="absolute top-2 right-2 w-2 h-2 rounded-full bg-[#4EE388] ring-2 ring-[var(--bg-card)]"
                    />
                  )
                )}
              </button>

              <button
                type="button"
                onClick={() => handleSelectTab('stats')}
                aria-label="Progression et Historique"
                title="Progression & Historique"
                className={`w-11 h-11 rounded-xl border flex items-center justify-center transition cursor-pointer ${
                  activeTab === 'stats'
                    ? 'bg-[var(--accent-soft)] border-[var(--accent)] text-[var(--accent)]'
                    : 'bg-[var(--bg-card)] border-[var(--border-subtle)] text-[var(--accent)] hover:border-[var(--accent)]'
                }`}
              >
                <TrendingUp className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={handleReturnLanding}
                aria-label="Présentation"
                className="min-h-11 px-2.5 rounded-xl bg-[var(--bg-card)] border border-[var(--border-subtle)] inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--accent)] transition cursor-pointer"
              >
                <Home className="w-4 h-4" />
                <span className="hidden sm:inline">Accueil</span>
              </button>

              <button
                type="button"
                onClick={toggleTheme}
                aria-label={
                  theme === 'dark'
                    ? 'Passer au thème clair'
                    : 'Passer au thème sombre'
                }
                className="w-11 h-11 rounded-xl bg-[var(--bg-card)] border border-[var(--border-subtle)] flex items-center justify-center text-[var(--text-primary)] hover:border-[var(--accent)] transition cursor-pointer"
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

        {/* Notification toast */}
        {toast && (
          <div
            role="status"
            aria-live="polite"
            className="fixed top-16 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-full bg-[var(--accent)] text-[var(--accent-fg)] text-xs font-bold shadow-lg"
          >
            {toast}
          </div>
        )}

        {/* 2. Zone centrale défilante (SEULE cette zone défile) */}
        <main
          ref={mainScrollRef}
          className="flex-1 overflow-y-auto overflow-x-hidden overscroll-y-contain pb-8"
        >
          <div className="max-w-2xl w-full mx-auto px-4 pt-4">
            <div key={activeTab} className="repzy-tab-enter">
            {activeTab === 'profile' && (
              <ProfileTab
                profile={profile}
                workouts={workouts}
                cardioSessions={cardioSessions}
                plannedSessions={plannedSessions}
                weighIns={weighIns}
                onSaveProfile={handleSaveProfile}
                onExportJSON={handleExportJSON}
                onImportJSON={handleImportJSON}
                onResetAllData={handleResetAllData}
                onLogoutAthlete={handleLogoutAthlete}
              />
            )}
            {activeTab === 'roadmap' && (
              <RoadmapTab
                profile={profile}
                onApplyProgramToCalendar={handleApplyProgramToCalendar}
                onStartProgramDay={handleStartProgramDay}
              />
            )}
            {activeTab === 'calendar' && (
              <CalendarTab
                profile={profile}
                plannedSessions={plannedSessions}
                workouts={workouts}
                cardioSessions={cardioSessions}
                weighIns={weighIns}
                onAddPlannedSession={handleAddPlannedSession}
                onRescheduleSession={handleRescheduleSession}
                onDeletePlannedSession={handleDeletePlannedSession}
                onStartPlannedWorkout={handleStartPlannedWorkout}
                onDeleteWorkout={handleDeleteWorkout}
                onDeleteCardioSession={handleDeleteCardioSession}
              />
            )}
            {activeTab === 'workout' && (
              <div className="space-y-4">
                {/* Sélecteur segmenté fluide style iOS : Musculation | Course & Vélo */}
                <div
                  role="tablist"
                  aria-label="Mode de séance"
                  className="grid grid-cols-2 p-1 rounded-2xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)]"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={workoutMode === 'musculation'}
                    onClick={() => setWorkoutMode('musculation')}
                    className={`min-h-11 rounded-xl text-xs sm:text-sm font-extrabold transition cursor-pointer ${
                      workoutMode === 'musculation'
                        ? 'bg-[var(--bg-card)] text-[#4EE388] shadow-sm border border-[var(--border-subtle)]'
                        : 'text-[var(--text-secondary)]'
                    }`}
                  >
                    Musculation
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={workoutMode === 'cardio'}
                    onClick={() => setWorkoutMode('cardio')}
                    className={`min-h-11 rounded-xl text-xs sm:text-sm font-extrabold transition cursor-pointer ${
                      workoutMode === 'cardio'
                        ? 'bg-[var(--bg-card)] text-[#4EE388] shadow-sm border border-[var(--border-subtle)]'
                        : 'text-[var(--text-secondary)]'
                    }`}
                  >
                    Course & Vélo
                  </button>
                </div>

                <div key={workoutMode} className="repzy-tab-enter">
                {workoutMode === 'musculation' ? (
                  <LiveWorkoutTab
                    profile={profile}
                    activePlannedSession={activePlannedSession}
                    activeProgramDay={activeProgramDay}
                    onClearActivePlannedSession={() =>
                      setActivePlannedSession(null)
                    }
                    onClearActiveProgramDay={() => setActiveProgramDay(null)}
                    onWorkoutSaved={handleActivitySavedAndSync}
                    onShareWorkoutWithFriends={handleOpenShareWithFriends}
                  />
                ) : (
                  <CardioTab
                    profile={profile}
                    onCardioSaved={handleActivitySavedAndSync}
                    onShareCardioWithFriends={handleOpenShareWithFriends}
                  />
                )}
                </div>
              </div>
            )}
            {activeTab === 'stats' && (
              <StatsTab
                profile={profile}
                weighIns={weighIns}
                workouts={workouts}
                cardioSessions={cardioSessions}
                plannedSessions={plannedSessions}
                measurements={measurements}
                photos={photos}
                onAddWeighIn={handleAddWeighIn}
                onDeleteWeighIn={handleDeleteWeighIn}
                onApplyCalorieAdjustment={handleApplyCalorieAdjustment}
                onDeleteWorkout={handleDeleteWorkout}
                onDeleteCardioSession={handleDeleteCardioSession}
                onAddMeasurement={handleAddMeasurement}
                onDeleteMeasurement={handleDeleteMeasurement}
                onAddPhoto={handleAddPhoto}
                onDeletePhoto={handleDeletePhoto}
              />
            )}
          </div>

            {/* Signature officielle en bas de la zone défilante */}
            <footer className="mt-10 pt-5 border-t border-[var(--border-subtle)] text-center space-y-1 text-xs text-[var(--text-secondary)]">
              <p className="font-light">
                Développé et conçu par{' '}
                <span className="font-semibold text-[var(--text-primary)] inline-flex items-center gap-1">
                  El Hadji Mor Ndiaye
                  <span
                    aria-hidden="true"
                    className="inline-block w-1.5 h-1.5 rounded-full bg-[#4EE388]"
                  />
                </span>
              </p>
              <p className="text-[11px] opacity-75">REPZY • Projet Open-Source</p>
            </footer>
          </div>
        </main>

        {/* 3. Barre de navigation inférieure collée physiquement en bas de l'App Shell */}
        <nav
          aria-label="Navigation principale"
          className="shrink-0 z-30 w-full border-t border-[var(--border-subtle)] bg-[var(--bg-main)] pt-2 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
        >
          <div className="max-w-2xl mx-auto grid grid-cols-5 px-1">
            {TABS.map(({ key, label, icon: Icon }) => {
              const active = activeTab === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => handleSelectTab(key)}
                  aria-current={active ? 'page' : undefined}
                  className={`min-h-12 flex flex-col items-center justify-center gap-0.5 rounded-xl repzy-press cursor-pointer ${
                    active
                      ? 'text-[var(--accent)]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <Icon
                    className={`w-5 h-5 transition-transform duration-200 ${
                      active
                        ? 'stroke-[2.5] -translate-y-0.5 scale-105'
                        : 'stroke-[2]'
                    }`}
                  />
                  <span className="text-[11px] font-bold leading-none">
                    {label}
                  </span>
                  <span
                    aria-hidden="true"
                    className={`w-1.5 h-1.5 rounded-full transition-all duration-200 ${
                      active
                        ? 'bg-[#4EE388] scale-100 opacity-100 repzy-pulse-glow'
                        : 'scale-0 opacity-0'
                    }`}
                  />
                </button>
              );
            })}
          </div>
        </nav>
      </div>

      {partnersOpen && (
        <PartnersErrorBoundary
          onClose={() => {
            setPartnersOpen(false);
            setPartnersInitialTab('feed');
            setShareDraft(null);
          }}
        >
          <PartnersView
            profile={profile}
            workouts={workouts}
            cardioSessions={cardioSessions}
            plannedSessions={plannedSessions}
            prefillShare={shareDraft}
            initialTab={partnersInitialTab}
            inviteHandle={pendingInviteHandle}
            isStandalone={isStandalone}
            onClearInviteHandle={handleClearInviteHandle}
            onClearPrefillShare={() => setShareDraft(null)}
            onSaveProfile={handleSaveProfile}
            onWorkoutVerified={handleActivitySavedAndSync}
            onAccountDeleted={handleDeleteAccountComplete}
            onNotificationsChanged={setSocialNotifCount}
            onClose={() => {
              setPartnersOpen(false);
              setPartnersInitialTab('feed');
              setShareDraft(null);
            }}
            onNotify={showToast}
          />
        </PartnersErrorBoundary>
      )}

      <InstallDemoModal
        open={installModalOpen}
        onClose={() => setInstallModalOpen(false)}
        deferredPrompt={deferredPrompt}
        onTriggerDirectInstall={handleTriggerDirectInstall}
        isStandalone={isStandalone}
      />
    </>
  );
}
