import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  ArrowLeft,
  Bell,
  Camera,
  Check,
  Download,
  Dumbbell,
  Edit3,
  Flame,
  MessageCircle,
  Paperclip,
  Plus,
  RefreshCw,
  Save,
  Search,
  Send,
  Share2,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Swords,
  Trash2,
  Trophy,
  UserPlus,
  Users,
  WifiOff,
  X,
} from 'lucide-react';
import type { ProfilUtilisateur } from '../lib/fitnessEngine';
import {
  calculateWeeklyScore,
  getMondayISO,
} from '../lib/weeklyReportEngine';
import {
  CARDIO_ACTIVITIES,
  formatCardioDuration,
} from '../lib/cardioEngine';
import {
  storageService,
  type CardioSessionRecord,
  type OfflineActivityPhotoRecord,
  type SeanceEnregistree,
  type SeancePlanifiee,
} from '../services/storageService';
import {
  buildAthleteHandle,
  formatCustomHandle,
  formatDisplayHandle,
  formatSocialError,
  getOnlineSocialStatus,
  resolveAthleteNames,
  resolveAthleteOnlineId,
  socialOnlineService,
  type DuelMetricType,
  type OnlineAthlete,
  type PostCommentRecord,
  type SharedPostMetrics,
  type SharedPostRecord,
  type SharedPostType,
  type SocialNotificationItem,
  type WeeklyDuelRecord,
} from '../services/socialOnlineService';
import { ActivityPhotoComposer } from './ActivityPhotoComposer';
import { AvatarCropperModal } from './AvatarCropperModal';

export interface ShareDraftPayload {
  workoutId?: number;
  postType: SharedPostType;
  title: string;
  summary: string;
  note?: string;
  dateISO?: string;
  openPhotoStudio?: boolean;
  metrics: SharedPostMetrics;
}

export type PartnersTab = 'feed' | 'friends' | 'share' | 'profile';

interface PartnersViewProps {
  profile: ProfilUtilisateur;
  workouts: SeanceEnregistree[];
  cardioSessions: CardioSessionRecord[];
  plannedSessions: SeancePlanifiee[];
  prefillShare?: ShareDraftPayload | null;
  initialTab?: PartnersTab;
  inviteHandle?: string | null;
  isStandalone?: boolean;
  onClearInviteHandle?: () => void;
  onClearPrefillShare?: () => void;
  onSaveProfile?: (next: ProfilUtilisateur) => Promise<void>;
  onWorkoutVerified?: () => Promise<void>;
  onAccountDeleted?: () => Promise<void>;
  onNotificationsChanged?: (count: number) => void;
  onClose: () => void;
  onNotify?: (msg: string) => void;
}

const AthleteAvatar: React.FC<{
  firstName?: string | null;
  lastName?: string | null;
  avatarData?: string | null;
  sizeClass?: string;
}> = ({ firstName, lastName, avatarData, sizeClass = 'w-10 h-10 text-xs' }) => {
  const safeFirst = (firstName ?? '').trim();
  const safeLast = (lastName ?? '').trim();
  const initials = `${safeFirst.charAt(0) || 'R'}${safeLast.charAt(0) || ''}`.toUpperCase();
  if (avatarData) {
    return (
      <img
        src={avatarData}
        alt={`${safeFirst} ${safeLast}`.trim() || 'Athlète REPZY'}
        className={`${sizeClass} rounded-full object-cover border border-[var(--border-subtle)] shrink-0 bg-[#0D0D0D]`}
      />
    );
  }
  return (
    <div
      className={`${sizeClass} rounded-full bg-[var(--accent-soft)] border border-[var(--accent)]/40 text-[var(--accent)] font-black flex items-center justify-center shrink-0`}
    >
      {initials}
    </div>
  );
};

export const PartnersView: React.FC<PartnersViewProps> = ({
  profile,
  workouts,
  cardioSessions,
  plannedSessions,
  prefillShare,
  initialTab,
  inviteHandle,
  isStandalone = false,
  onClearInviteHandle,
  onClearPrefillShare,
  onSaveProfile,
  onWorkoutVerified,
  onAccountDeleted,
  onNotificationsChanged,
  onClose,
  onNotify,
}) => {
  const [subTab, setSubTab] = useState<PartnersTab>(() =>
    prefillShare ? 'share' : inviteHandle ? 'friends' : initialTab ?? 'feed'
  );
  const [onlineStatus, setOnlineStatus] = useState(() =>
    getOnlineSocialStatus()
  );

  const [loading, setLoading] = useState(false);
  const [errorNotice, setErrorNotice] = useState<string | null>(null);

  // Données cloud (isolées)
  const [allAthletes, setAllAthletes] = useState<OnlineAthlete[]>([]);
  const [following, setFollowing] = useState<OnlineAthlete[]>([]);
  const [followers, setFollowers] = useState<OnlineAthlete[]>([]);
  const [followingIds, setFollowingIds] = useState<Set<string>>(new Set());
  const [feedPosts, setFeedPosts] = useState<SharedPostRecord[]>([]);
  const [feedFilter, setFeedFilter] = useState<'all' | 'following'>('all');
  const [myOwnPosts, setMyOwnPosts] = useState<SharedPostRecord[]>([]);
  const [respectedPostIds, setRespectedPostIds] = useState<Set<string>>(
    new Set()
  );
  const [notifications, setNotifications] = useState<SocialNotificationItem[]>(
    []
  );

  // Commentaires courts sous les séances (fallback local silencieux)
  const [commentsByPost, setCommentsByPost] = useState<
    Record<string, PostCommentRecord[]>
  >({});
  const [openCommentsPostIds, setOpenCommentsPostIds] = useState<Set<string>>(
    new Set()
  );
  const [commentDrafts, setCommentDrafts] = useState<Record<string, string>>(
    {}
  );
  const [sendingCommentPostId, setSendingCommentPostId] = useState<
    string | null
  >(null);

  // Défis 1v1 de la semaine (fallback local silencieux)
  const [weeklyDuels, setWeeklyDuels] = useState<WeeklyDuelRecord[]>([]);
  const [duelTargetAthlete, setDuelTargetAthlete] =
    useState<OnlineAthlete | null>(null);
  const [creatingDuel, setCreatingDuel] = useState(false);

  // Recherche potes & invitation WhatsApp
  const [searchQuery, setSearchQuery] = useState(() =>
    inviteHandle ? `@${inviteHandle.replace(/^@+/, '')}` : ''
  );
  const [searchResults, setSearchResults] = useState<OnlineAthlete[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [searchRetryTick, setSearchRetryTick] = useState(0);
  const [justFollowedIds, setJustFollowedIds] = useState<Set<string>>(
    new Set()
  );
  const [invitedAthlete, setInvitedAthlete] = useState<OnlineAthlete | null>(
    null
  );
  const [loadingInvitedAthlete, setLoadingInvitedAthlete] = useState(false);

  // Suppression définitive du compte sécurisée par Code PIN (4 cases OTP)
  const [deleteAccountOpen, setDeleteAccountOpen] = useState(false);
  const [deletePinDigits, setDeletePinDigits] = useState<
    [string, string, string, string]
  >(['', '', '', '']);
  const [deletePinError, setDeletePinError] = useState<string | null>(null);
  const [deletingAccount, setDeletingAccount] = useState(false);
  const deletePinRefs = useRef<Array<HTMLInputElement | null>>([
    null,
    null,
    null,
    null,
  ]);
  const [selectedWorkoutId, setSelectedWorkoutId] = useState<number | undefined>(
    prefillShare?.workoutId
  );

  // Modales natives & rognage circulaire
  const [cropperSource, setCropperSource] = useState<string | null>(null);
  const [cropperAutoSave, setCropperAutoSave] = useState<boolean>(false);
  const [editProfileOpen, setEditProfileOpen] = useState<boolean>(false);
  const [connectionsModalTab, setConnectionsModalTab] = useState<
    'followers' | 'following' | null
  >(null);
  const myPostsSectionRef = useRef<HTMLElement | null>(null);
  const editProfileDialogRef = useRef<HTMLDialogElement | null>(null);
  const connectionsDialogRef = useRef<HTMLDialogElement | null>(null);

  // Fiche profil public dédié d'un athlète
  const [selectedAthlete, setSelectedAthlete] = useState<OnlineAthlete | null>(
    null
  );
  const [selectedAthletePosts, setSelectedAthletePosts] = useState<
    SharedPostRecord[]
  >([]);
  const [selectedAthleteCounts, setSelectedAthleteCounts] = useState<{
    followersCount: number;
    followingCount: number;
  }>({ followersCount: 0, followingCount: 0 });
  const [loadingAthletePosts, setLoadingAthletePosts] = useState(false);

  // Formulaire Partager & Studio Photo Finish
  const [selectedSourceKey, setSelectedSourceKey] = useState<string>(
    prefillShare ? 'prefill' : 'note'
  );
  const [postTitle, setPostTitle] = useState<string>(prefillShare?.title ?? '');
  const [postSummary, setPostSummary] = useState<string>(
    prefillShare?.summary ?? ''
  );
  const [postNote, setPostNote] = useState<string>(prefillShare?.note ?? '');
  const [postType, setPostType] = useState<SharedPostType>(
    prefillShare?.postType ?? 'note'
  );
  const [postDateISO, setPostDateISO] = useState<string>(
    prefillShare?.dateISO ?? new Date().toISOString().slice(0, 10)
  );
  const [postMetrics, setPostMetrics] = useState<SharedPostMetrics>(
    prefillShare?.metrics ?? {}
  );
  const [showPhotoStudio, setShowPhotoStudio] = useState<boolean>(
    Boolean(prefillShare?.openPhotoStudio)
  );
  const [attachmentName, setAttachmentName] = useState<string | null>(null);
  const [attachmentData, setAttachmentData] = useState<string | null>(null);
  const [publishing, setPublishing] = useState(false);
  const [offlinePhotos, setOfflinePhotos] = useState<
    OfflineActivityPhotoRecord[]
  >([]);

  const loadOfflinePhotos = useCallback(async () => {
    try {
      const list = await storageService.getOfflineActivityPhotos();
      setOfflinePhotos(list);
    } catch {
      // Ignore quietly
    }
  }, []);

  useEffect(() => {
    void loadOfflinePhotos();
  }, [loadOfflinePhotos]);

  // Normalisation défensive des données locales (compatibilité profils v1 -> v2.0)
  const safeWorkouts = useMemo(
    () => (Array.isArray(workouts) ? workouts : []),
    [workouts]
  );
  const safeCardioSessions = useMemo(
    () => (Array.isArray(cardioSessions) ? cardioSessions : []),
    [cardioSessions]
  );
  const safePlannedSessions = useMemo(
    () => (Array.isArray(plannedSessions) ? plannedSessions : []),
    [plannedSessions]
  );

  // Identité & métriques locales de l'athlète
  const myId = useMemo(() => resolveAthleteOnlineId(profile), [profile]);
  const { firstName, lastName, fullName } = useMemo(
    () => resolveAthleteNames(profile),
    [profile]
  );
  const myHandle = useMemo(() => {
    if (profile?.socialHandle && profile.socialHandle.trim().length > 1) {
      return formatCustomHandle(profile.socialHandle);
    }
    return buildAthleteHandle(firstName, lastName, myId);
  }, [profile?.socialHandle, firstName, lastName, myId]);

  const myWeeklyScore = useMemo(() => {
    const monday = getMondayISO(new Date().toISOString().slice(0, 10));
    return calculateWeeklyScore({
      weekStartISO: monday,
      workouts: safeWorkouts,
      cardioSessions: safeCardioSessions,
      plannedSessions: safePlannedSessions,
    });
  }, [safeWorkouts, safeCardioSessions, safePlannedSessions]);

  const myTotalKm = useMemo(
    () =>
      Math.round(
        safeCardioSessions.reduce(
          (sum, c) => sum + (Number(c?.distanceKm) || 0),
          0
        ) * 100
      ) / 100,
    [safeCardioSessions]
  );

  const myAthlete: OnlineAthlete = useMemo(
    () => ({
      id: myId,
      first_name: firstName,
      last_name: lastName,
      handle: myHandle,
      morphology: profile?.morphologie || 'ectomorphe',
      weekly_score: myWeeklyScore.score,
      total_workouts: safeWorkouts.length + safeCardioSessions.length,
      total_km: myTotalKm,
      bio: profile?.socialBio ?? '',
      avatar_data: profile?.avatarDataUrl ?? null,
    }),
    [
      myId,
      firstName,
      lastName,
      myHandle,
      profile?.morphologie,
      profile?.socialBio,
      profile?.avatarDataUrl,
      myWeeklyScore.score,
      safeWorkouts.length,
      safeCardioSessions.length,
      myTotalKm,
    ]
  );

  // État d'activation du profil public (État 1: config initiale vs État 2: page Profil dynamique)
  const isProfileActivated = Boolean(
    profile?.socialProfileActivated ||
      (profile?.socialHandle && profile.socialHandle.trim().length >= 3)
  );

  // Édition "Mon Profil"
  const [handleDraft, setHandleDraft] = useState<string>(myHandle);
  const [bioDraft, setBioDraft] = useState<string>(profile.socialBio ?? '');
  const [avatarDraft, setAvatarDraft] = useState<string | null>(
    profile.avatarDataUrl ?? null
  );
  const [savingProfile, setSavingProfile] = useState(false);
  const [handleError, setHandleError] = useState<string | null>(null);
  const [profileSaveError, setProfileSaveError] = useState<string | null>(null);
  const [handleAvailability, setHandleAvailability] = useState<
    'idle' | 'checking' | 'available' | 'taken' | 'error'
  >('idle');

  const myAthleteRef = useRef<OnlineAthlete>(myAthlete);
  myAthleteRef.current = myAthlete;

  useEffect(() => {
    setHandleDraft(myHandle);
  }, [myHandle]);

  useEffect(() => {
    setBioDraft(profile.socialBio ?? '');
    setAvatarDraft(profile.avatarDataUrl ?? null);
  }, [profile.socialBio, profile.avatarDataUrl]);

  // Vérification en direct de la disponibilité du @pseudo (État 1 & Modale d'édition)
  useEffect(() => {
    const isEditingHandle =
      (!isProfileActivated && subTab === 'profile') || editProfileOpen;
    if (!isEditingHandle) {
      setHandleAvailability('idle');
      return;
    }

    const formatted = formatCustomHandle(handleDraft);
    if (formatted.length < 4) {
      setHandleAvailability('idle');
      return;
    }

    if (isProfileActivated && formatted === myHandle) {
      setHandleAvailability('available');
      return;
    }

    if (!onlineStatus.ready) {
      setHandleAvailability('idle');
      return;
    }

    let active = true;
    setHandleAvailability('checking');
    const timer = window.setTimeout(async () => {
      try {
        const available = await socialOnlineService.isHandleAvailable(
          formatted,
          myId
        );
        if (!active) return;
        setHandleAvailability(available ? 'available' : 'taken');
      } catch {
        if (!active) return;
        setHandleAvailability('error');
      }
    }, 350);

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [
    handleDraft,
    isProfileActivated,
    subTab,
    editProfileOpen,
    myHandle,
    myId,
    onlineStatus.ready,
  ]);

  // Gestion native <dialog> pour Modifier le profil & Abonnés/Abonnements (avec fallback Safari light-dismiss)
  useEffect(() => {
    const dialog = editProfileDialogRef.current;
    if (!dialog) return;
    if (editProfileOpen) {
      if (!dialog.open) {
        try {
          dialog.showModal();
        } catch {
          // Ignore if already open
        }
      }
    } else if (dialog.open) {
      dialog.close();
    }
  }, [editProfileOpen]);

  useEffect(() => {
    const dialog = connectionsDialogRef.current;
    if (!dialog) return;
    if (connectionsModalTab) {
      if (!dialog.open) {
        try {
          dialog.showModal();
        } catch {
          // Ignore if already open
        }
      }
    } else if (dialog.open) {
      dialog.close();
    }
  }, [connectionsModalTab]);

  // Index rapide de tous les athlètes connus pour afficher avatars, profils et scores 1v1
  const knownAthletesById = useMemo(() => {
    const map = new Map<string, OnlineAthlete>();
    map.set(myAthlete.id, myAthlete);
    for (const a of allAthletes) map.set(a.id, a);
    for (const a of following) map.set(a.id, a);
    for (const a of followers) map.set(a.id, a);
    for (const a of searchResults) map.set(a.id, a);
    return map;
  }, [myAthlete, allAthletes, following, followers, searchResults]);

  // Écoute connexion / déconnexion navigateur
  useEffect(() => {
    const refreshStatus = () => setOnlineStatus(getOnlineSocialStatus());
    window.addEventListener('online', refreshStatus);
    window.addEventListener('offline', refreshStatus);
    return () => {
      window.removeEventListener('online', refreshStatus);
      window.removeEventListener('offline', refreshStatus);
    };
  }, []);

  // Synchronise prefillShare si ouvert depuis fin de séance / Photo Finish
  useEffect(() => {
    if (prefillShare) {
      setSubTab('share');
      setSelectedSourceKey('prefill');
      setSelectedWorkoutId(prefillShare.workoutId);
      setPostType(prefillShare.postType);
      setPostTitle(prefillShare.title);
      setPostSummary(prefillShare.summary);
      setPostNote(prefillShare.note ?? '');
      setPostDateISO(
        prefillShare.dateISO ?? new Date().toISOString().slice(0, 10)
      );
      setPostMetrics(prefillShare.metrics);
      setShowPhotoStudio(Boolean(prefillShare.openPhotoStudio));
    }
  }, [prefillShare]);

  // Synchronisation volontaire du profil & chargement Fil / Abonnements
  const syncAndLoadOnlineData = useCallback(async () => {
    const st = getOnlineSocialStatus();
    setOnlineStatus(st);
    if (!st.ready) return;

    setLoading(true);
    setErrorNotice(null);
    try {
      // Ne bloque jamais la recherche d'amis ni le fil si la synchro profil échoue
      try {
        await socialOnlineService.syncMyAthleteProfile(myAthleteRef.current);
      } catch {
        // Ignore transient profile sync error here; explicit errors appear on manual save
      }

      const flushed = await socialOnlineService
        .flushPendingPosts(myId)
        .catch(() => [] as SharedPostRecord[]);
      const {
        following: loadedFollowing,
        followers: loadedFollowers,
        followingIds: ids,
      } = await socialOnlineService
        .getFollowingAndFollowers(myId)
        .catch(() => ({ following: [], followers: [], followingIds: [] }));

      setFollowing(loadedFollowing);
      setFollowers(loadedFollowers);
      setFollowingIds(new Set(ids));

      const [
        globalPosts,
        ownPosts,
        directoryAthletes,
        initialAthletes,
        unreadNotifs,
        loadedDuels,
      ] = await Promise.all([
        socialOnlineService.getGlobalFeedPosts(60).catch(() => []),
        socialOnlineService.getPostsByAuthor(myId).catch(() => []),
        socialOnlineService.getAllAthletes(200).catch(() => []),
        socialOnlineService.searchAthletes('', myId).catch(() => []),
        socialOnlineService.fetchUnreadNotifications(myId).catch(() => []),
        socialOnlineService.getWeeklyDuels(myId).catch(() => []),
      ]);

      setFeedPosts(globalPosts);
      setMyOwnPosts(ownPosts);
      setAllAthletes(directoryAthletes);
      setWeeklyDuels(loadedDuels);

      // Charge les commentaires courts en arrière-plan (fallback local silencieux)
      const postIds = Array.from(
        new Set([...globalPosts.map((p) => p.id), ...ownPosts.map((p) => p.id)])
      );
      if (postIds.length > 0) {
        void socialOnlineService
          .getCommentsForPosts(postIds)
          .then((map) => setCommentsByPost(map))
          .catch(() => {});
      }

      if (flushed.length > 0) {
        onNotify?.(
          `${flushed.length} publication${flushed.length > 1 ? 's' : ''} en attente synchronisée${flushed.length > 1 ? 's' : ''} !`
        );
      }

      setSearchResults(
        initialAthletes.length > 0
          ? initialAthletes
          : directoryAthletes.filter((a) => a.id !== myId)
      );
      setSearchError(null);
      setNotifications(unreadNotifs);
      onNotificationsChanged?.(unreadNotifs.length);
    } catch {
      // Fallback silencieux : jamais de bandeau rouge bloquant en production
      setErrorNotice(null);
    } finally {
      setLoading(false);
    }
  }, [myId, onNotify, onNotificationsChanged]);

  useEffect(() => {
    if (onlineStatus.ready) {
      void syncAndLoadOnlineData();
    }
  }, [onlineStatus.ready, syncAndLoadOnlineData]);

  // Synchronise automatiquement les vrais chiffres (score, séances, km) dès qu'ils évoluent
  useEffect(() => {
    if (!onlineStatus.ready) return;
    void socialOnlineService
      .syncMyAthleteProfile(myAthleteRef.current)
      .catch(() => {});
  }, [
    onlineStatus.ready,
    myWeeklyScore.score,
    safeWorkouts.length,
    safeCardioSessions.length,
    myTotalKm,
  ]);

  // Résolution immédiate de l'ami invité via ?invite=pseudo
  useEffect(() => {
    if (!inviteHandle) {
      setInvitedAthlete(null);
      return;
    }
    setSubTab('friends');
    setSearchQuery(`@${inviteHandle.replace(/^@+/, '')}`);
    if (!onlineStatus.ready) return;

    let active = true;
    setLoadingInvitedAthlete(true);
    void socialOnlineService
      .findAthleteByHandle(inviteHandle, myId)
      .then((found) => {
        if (active) setInvitedAthlete(found);
      })
      .catch(() => {
        if (active) setInvitedAthlete(null);
      })
      .finally(() => {
        if (active) setLoadingInvitedAthlete(false);
      });

    return () => {
      active = false;
    };
  }, [inviteHandle, onlineStatus.ready, myId]);

  // Écoute temps réel des nouveaux abonnés et réactions Respect
  useEffect(() => {
    if (!onlineStatus.ready) return;
    return socialOnlineService.subscribeToSocialNotifications(myId, () => {
      void socialOnlineService
        .fetchUnreadNotifications(myId)
        .then((unread) => {
          setNotifications(unread);
          onNotificationsChanged?.(unread.length);
        })
        .catch(() => {});
    });
  }, [onlineStatus.ready, myId, onNotificationsChanged]);

  // Écoute temps réel de toutes les nouvelles publications globales
  useEffect(() => {
    if (!onlineStatus.ready) return;
    return socialOnlineService.subscribeToFeedPosts(null, () => {
      void socialOnlineService
        .getGlobalFeedPosts(60)
        .then((posts) => setFeedPosts(posts))
        .catch(() => {});
    });
  }, [onlineStatus.ready]);

  // Recherche instantanée de potes + athlètes récemment inscrits par défaut (fallback mémoire silencieux)
  useEffect(() => {
    if (subTab !== 'friends') return;
    setSearchError(null);

    const filterLocalFallback = () => {
      const q = searchQuery.replace(/^@+/, '').trim().toLowerCase();
      const base = allAthletes.filter((a) => a && a.id !== myId);
      if (!q) return base;
      return base.filter(
        (a) =>
          (a.handle ?? '').toLowerCase().includes(q) ||
          (a.first_name ?? '').toLowerCase().includes(q) ||
          (a.last_name ?? '').toLowerCase().includes(q)
      );
    };

    if (!onlineStatus.isOnline) {
      setSearchResults(filterLocalFallback());
      return;
    }

    let active = true;
    const delay = searchQuery.trim().length === 0 ? 0 : 140;
    const timer = window.setTimeout(async () => {
      setSearching(true);
      try {
        const res = await socialOnlineService.searchAthletes(searchQuery, myId);
        if (active) {
          setSearchResults(res);
          setSearchError(null);
        }
      } catch {
        // Fallback silencieux sur le cache mémoire local (zéro bandeau rouge bloquant)
        if (active) {
          setSearchResults(filterLocalFallback());
          setSearchError(null);
        }
      } finally {
        if (active) setSearching(false);
      }
    }, delay);

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [
    searchQuery,
    onlineStatus.ready,
    onlineStatus.isOnline,
    subTab,
    myId,
    searchRetryTick,
    allAthletes,
  ]);

  // Mise à jour en direct si un pote crée son profil pendant que l'onglet Potes est ouvert
  useEffect(() => {
    if (!onlineStatus.ready || subTab !== 'friends') return;
    return socialOnlineService.subscribeToAthletesDirectory(() => {
      setSearchRetryTick((t) => t + 1);
    });
  }, [onlineStatus.ready, subTab]);

  // Ouverture de la vue Profil Public complète d'un athlète
  const handleOpenAthleteProfile = async (athlete: OnlineAthlete) => {
    if (athlete.id === myId) {
      setSelectedAthlete(null);
      setSubTab('profile');
      return;
    }
    setSelectedAthlete(athlete);
    const localKnownPosts = feedPosts.filter((p) => p.author_id === athlete.id);
    setSelectedAthletePosts(localKnownPosts);
    setSelectedAthleteCounts({ followersCount: 0, followingCount: 0 });
    if (!onlineStatus.ready) return;

    setLoadingAthletePosts(true);
    try {
      const [remotePosts, counts] = await Promise.all([
        socialOnlineService.getPostsByAuthor(athlete.id),
        socialOnlineService.getAthleteSocialCounts(athlete.id),
      ]);
      setSelectedAthletePosts(remotePosts);
      setSelectedAthleteCounts(counts);
      if (remotePosts.length > 0) {
        void socialOnlineService
          .getCommentsForPosts(remotePosts.map((p) => p.id))
          .then((map) =>
            setCommentsByPost((prev) => ({ ...prev, ...map }))
          )
          .catch(() => {});
      }
    } catch {
      // Garde les publications déjà connues localement
    } finally {
      setLoadingAthletePosts(false);
    }
  };

  const handleToggleFollow = async (target: OnlineAthlete) => {
    if (!onlineStatus.ready) {
      onNotify?.('Connecte-toi à internet pour t’abonner à tes potes.');
      return;
    }
    const isAlreadyFollowing = followingIds.has(target.id);
    const prevIds = new Set(followingIds);
    const prevFollowing = following;

    const nextIds = new Set(followingIds);
    if (isAlreadyFollowing) {
      nextIds.delete(target.id);
      setFollowingIds(nextIds);
      setFollowing((prev) => prev.filter((a) => a.id !== target.id));
    } else {
      nextIds.add(target.id);
      setFollowingIds(nextIds);
      setFollowing((prev) =>
        prev.some((a) => a.id === target.id) ? prev : [target, ...prev]
      );
      setJustFollowedIds((prev) => new Set(prev).add(target.id));
      window.setTimeout(() => {
        setJustFollowedIds((prev) => {
          const copy = new Set(prev);
          copy.delete(target.id);
          return copy;
        });
      }, 650);
    }

    try {
      if (isAlreadyFollowing) {
        await socialOnlineService.unfollowAthlete(myId, target.id);
      } else {
        await socialOnlineService.followAthlete(
          myId,
          target.id,
          myAthleteRef.current
        );
        setNotifications((prev) =>
          prev.map((n) =>
            n.type === 'follow' && n.actor?.id === target.id
              ? { ...n, isFollowingBack: true }
              : n
          )
        );
        onNotify?.(`Tu suis maintenant ${formatDisplayHandle(target.handle)} ✓`);
      }

      // Met à jour le compteur d'abonnés si le profil public de cet athlète est ouvert
      if (selectedAthlete?.id === target.id) {
        setSelectedAthleteCounts((prev) => ({
          ...prev,
          followersCount: Math.max(
            0,
            prev.followersCount + (isAlreadyFollowing ? -1 : 1)
          ),
        }));
      }
    } catch (err) {
      // Annule la mise à jour optimiste et affiche l'erreur explicitement
      setFollowingIds(prevIds);
      setFollowing(prevFollowing);
      onNotify?.(
        err instanceof Error && err.message
          ? `Erreur d’abonnement : ${err.message}`
          : 'Impossible de mettre à jour l’abonnement pour le moment.'
      );
    }
  };

  const handleDismissNotification = (item: SocialNotificationItem) => {
    socialOnlineService.markNotificationRead(myId, item);
    setNotifications((prev) => {
      const next = prev.filter((n) => n.id !== item.id);
      onNotificationsChanged?.(next.length);
      return next;
    });
  };

  const handleDismissAllNotifications = () => {
    socialOnlineService.markAllNotificationsRead(myId, notifications);
    setNotifications([]);
    onNotificationsChanged?.(0);
  };

  const handleFollowBackFromNotif = async (item: SocialNotificationItem) => {
    if (!item.actor) return;
    if (!followingIds.has(item.actor.id)) {
      await handleToggleFollow(item.actor);
      onNotify?.(`Tu suis maintenant ${item.actorHandle} !`);
    }
    handleDismissNotification(item);
  };

  const handleRespectPost = async (post: SharedPostRecord) => {
    if (!onlineStatus.ready || respectedPostIds.has(post.id)) return;
    const nextCount = (post.respect_count ?? 0) + 1;
    setRespectedPostIds((prev) => new Set(prev).add(post.id));
    setFeedPosts((prev) =>
      prev.map((p) => (p.id === post.id ? { ...p, respect_count: nextCount } : p))
    );
    setMyOwnPosts((prev) =>
      prev.map((p) => (p.id === post.id ? { ...p, respect_count: nextCount } : p))
    );
    setSelectedAthletePosts((prev) =>
      prev.map((p) => (p.id === post.id ? { ...p, respect_count: nextCount } : p))
    );
    try {
      await socialOnlineService.incrementRespect(post.id, nextCount);
    } catch {
      // Ignore quietly
    }
  };

  const handleSelectLocalActivity = (value: string) => {
    setSelectedSourceKey(value);
    if (value === 'prefill' && prefillShare) {
      setSelectedWorkoutId(prefillShare.workoutId);
      setPostType(prefillShare.postType);
      setPostTitle(prefillShare.title);
      setPostSummary(prefillShare.summary);
      setPostDateISO(
        prefillShare.dateISO ?? new Date().toISOString().slice(0, 10)
      );
      setPostMetrics(prefillShare.metrics);
      return;
    }
    if (value === 'note') {
      setSelectedWorkoutId(undefined);
      setPostType('note');
      setPostTitle('');
      setPostSummary('');
      setPostDateISO(new Date().toISOString().slice(0, 10));
      setPostMetrics({ weeklyScore: myWeeklyScore.score });
      return;
    }
    if (value.startsWith('w:')) {
      const idx = Number(value.slice(2));
      const w = safeWorkouts[idx];
      if (!w) return;
      setSelectedWorkoutId(w.id);
      const exList = Array.isArray(w.exercices) ? w.exercices : [];
      const setsCount = exList.reduce(
        (acc, ex) =>
          acc +
          (Array.isArray(ex?.series) ? ex.series : []).filter((s) => s?.validee)
            .length,
        0
      );
      const totalReps =
        typeof w.totalReps === 'number'
          ? w.totalReps
          : exList.reduce(
              (acc, ex) =>
                acc +
                (Array.isArray(ex?.series) ? ex.series : []).reduce(
                  (sAcc, s) =>
                    sAcc + (s?.validee ? Number(s?.completedReps) || 0 : 0),
                  0
                ),
              0
            );
      const volKg = Number(w.volumeTotalKg) || 0;
      const durSec = Number(w.durationSeconds) || (Number(w.dureeMinutes) || 0) * 60;
      const durMin = Number(w.dureeMinutes) || Math.max(1, Math.round(durSec / 60));
      const durLabel =
        durSec > 0
          ? `${String(Math.floor(durSec / 60)).padStart(2, '0')}:${String(durSec % 60).padStart(2, '0')}`
          : `${durMin} min`;
      const isRealistic = w.antiCheatStatus !== 'unrealistic_time';
      setPostType('workout');
      setPostTitle(w.programmeNom || 'Séance Musculation');
      setPostDateISO(w.dateISO || new Date().toISOString().slice(0, 10));
      setPostSummary(
        `${exList.length} exos · ${setsCount} séries · ${totalReps} reps · ${durLabel}`
      );
      setPostMetrics({
        volumeKg: volKg,
        setsCount,
        exercisesCount: exList.length,
        totalReps,
        durationSeconds: durSec,
        durationLabel: durLabel,
        weeklyScore: myWeeklyScore.score,
        musclesWorked: w.musclesWorked,
        verified: isRealistic,
      });
      return;
    }
    if (value.startsWith('c:')) {
      setSelectedWorkoutId(undefined);
      const idx = Number(value.slice(2));
      const c = safeCardioSessions[idx];
      if (!c) return;
      const meta = CARDIO_ACTIVITIES[c.activity] ?? {
        label: 'Cardio',
        shortLabel: 'Cardio',
      };
      const distKm = Number(c.distanceKm) || 0;
      const durSec = Number(c.durationSeconds) || 0;
      const paceOrSpeed =
        c.activity === 'velo_exterieur'
          ? `${c.avgSpeedKmh ?? 0} km/h`
          : c.avgPaceFormatted || '--:-- /km';
      setPostType('cardio');
      setPostTitle(`${meta.label} · ${distKm.toFixed(2)} km`);
      setPostDateISO(c.dateISO || new Date().toISOString().slice(0, 10));
      setPostSummary(
        `${formatCardioDuration(durSec, false)} · ${paceOrSpeed} · ${c.caloriesKcal ?? 0} kcal`
      );
      setPostMetrics({
        distanceKm: distKm,
        durationLabel: formatCardioDuration(durSec, false),
        paceOrSpeed,
        weeklyScore: myWeeklyScore.score,
        routePoints: Array.isArray(c.routePoints)
          ? c.routePoints.map((p) => ({ lat: p.lat, lon: p.lon }))
          : [],
      });
    }
  };

  const handleAttachmentChange = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 200_000) {
      onNotify?.('Fichier trop volumineux (max 200 Ko).');
      e.target.value = '';
      return;
    }
    try {
      const text = await file.text();
      setAttachmentName(file.name);
      setAttachmentData(text);
      if (postType === 'note' && !postTitle.trim()) {
        setPostType('file');
        setPostTitle(`Fichier partagé · ${file.name}`);
      }
    } catch {
      onNotify?.('Impossible de lire ce fichier.');
    } finally {
      e.target.value = '';
    }
  };

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (publishing) return;
    const cleanTitle = postTitle.trim() || 'Mise à jour d’entraînement';
    const payload = {
      author_id: myId,
      author_name: fullName,
      author_handle: myHandle,
      post_type: (attachmentData && postType === 'note'
        ? 'file'
        : postType) as SharedPostType,
      title: cleanTitle,
      summary: postSummary.trim(),
      note: postNote.trim(),
      metrics_json: {
        ...postMetrics,
        weeklyScore: myWeeklyScore.score,
      },
      attachment_name: attachmentName,
      attachment_data: attachmentData,
    };

    if (!onlineStatus.ready) {
      socialOnlineService.queuePendingPost(payload);
      setPostNote('');
      setAttachmentName(null);
      setAttachmentData(null);
      onClearPrefillShare?.();
      onNotify?.(
        'Hors-ligne : publication enregistrée et prête à être envoyée au retour du réseau !'
      );
      return;
    }

    setPublishing(true);
    try {
      const created = await socialOnlineService.publishSharedPost(payload);

      if (created) {
        setFeedPosts((prev) => [created, ...prev]);
        setMyOwnPosts((prev) => [created, ...prev]);
        setPostNote('');
        setAttachmentName(null);
        setAttachmentData(null);
        onClearPrefillShare?.();
        setSubTab('feed');
        onNotify?.('Publication partagée avec tes abonnés !');
      }
    } catch {
      socialOnlineService.queuePendingPost(payload);
      onNotify?.(
        'Réseau instable : publication mise en attente pour envoi automatique.'
      );
    } finally {
      setPublishing(false);
    }
  };

  const handlePublishPhotoFinish = async (payload: {
    imageDataUrl: string;
    note: string;
  }) => {
    const cleanTitle = postTitle.trim() || 'Photo Finish REPZY';
    const postPayload = {
      author_id: myId,
      author_name: fullName,
      author_handle: myHandle,
      post_type: (postType === 'note' ? 'workout' : postType) as SharedPostType,
      title: cleanTitle,
      summary: postSummary.trim(),
      note: payload.note || postNote.trim(),
      metrics_json: {
        ...postMetrics,
        weeklyScore: myWeeklyScore.score,
      },
      image_data: payload.imageDataUrl,
    };

    if (selectedWorkoutId !== undefined && postMetrics.verified) {
      try {
        await storageService.markWorkoutPhotoFinishVerified(selectedWorkoutId);
        await onWorkoutVerified?.();
      } catch {
        // Ignore quietly
      }
    }

    if (!onlineStatus.ready) {
      socialOnlineService.queuePendingPost(postPayload);
      setShowPhotoStudio(false);
      setPostNote('');
      onClearPrefillShare?.();
      onNotify?.(
        'Hors-ligne : Photo Finish sauvegardée et prête à être publiée dès le retour d’internet !'
      );
      return;
    }

    const created = await socialOnlineService.publishSharedPost(postPayload);

    if (created) {
      setFeedPosts((prev) => [created, ...prev]);
      setMyOwnPosts((prev) => [created, ...prev]);
      setShowPhotoStudio(false);
      setPostNote('');
      onClearPrefillShare?.();
      setSubTab('feed');
      onNotify?.(
        postMetrics.verified
          ? 'Photo Finish publiée · Séance Vérifiée (100 % des points) !'
          : 'Photo Finish publiée sur REPZY !'
      );
    }
  };

  const handleDeletePinChange = (idx: number, rawValue: string) => {
    const digits = rawValue.replace(/\D/g, '');
    if (deletePinError) setDeletePinError(null);
    if (!digits) {
      setDeletePinDigits((prev) => {
        const next = [...prev] as [string, string, string, string];
        next[idx] = '';
        return next;
      });
      return;
    }
    const chars = digits.slice(0, 4 - idx).split('');
    setDeletePinDigits((prev) => {
      const next = [...prev] as [string, string, string, string];
      chars.forEach((ch, offset) => {
        if (idx + offset < 4) next[idx + offset] = ch;
      });
      return next;
    });
    const nextIdx = Math.min(3, idx + chars.length);
    deletePinRefs.current[nextIdx]?.focus();
  };

  const handleDeletePinKeyDown = (
    idx: number,
    e: React.KeyboardEvent<HTMLInputElement>
  ) => {
    if (e.key === 'Backspace') {
      if (deletePinDigits[idx]) {
        e.preventDefault();
        setDeletePinDigits((prev) => {
          const next = [...prev] as [string, string, string, string];
          next[idx] = '';
          return next;
        });
      } else if (idx > 0) {
        e.preventDefault();
        setDeletePinDigits((prev) => {
          const next = [...prev] as [string, string, string, string];
          next[idx - 1] = '';
          return next;
        });
        deletePinRefs.current[idx - 1]?.focus();
      }
      if (deletePinError) setDeletePinError(null);
    } else if (e.key === 'ArrowLeft' && idx > 0) {
      e.preventDefault();
      deletePinRefs.current[idx - 1]?.focus();
    } else if (e.key === 'ArrowRight' && idx < 3) {
      e.preventDefault();
      deletePinRefs.current[idx + 1]?.focus();
    }
  };

  const handleDeletePinPaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    e.preventDefault();
    const pasted = e.clipboardData
      .getData('text')
      .replace(/\D/g, '')
      .slice(0, 4);
    if (!pasted) return;
    if (deletePinError) setDeletePinError(null);
    setDeletePinDigits([
      pasted[0] ?? '',
      pasted[1] ?? '',
      pasted[2] ?? '',
      pasted[3] ?? '',
    ]);
    deletePinRefs.current[Math.min(3, pasted.length)]?.focus();
  };

  const handleConfirmDeleteAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (deletingAccount) return;
    const enteredPin = deletePinDigits.join('');
    if (enteredPin.length !== 4) {
      setDeletePinError('Entre les 4 chiffres de ton code PIN.');
      return;
    }

    const expectedPin = (profile?.pinCode ?? '').trim();
    if (expectedPin.length === 4 && enteredPin !== expectedPin) {
      setDeletePinError(
        'Code PIN incorrect. Vérifie tes 4 chiffres et réessaie.'
      );
      return;
    }

    setDeletingAccount(true);
    setDeletePinError(null);
    try {
      try {
        await socialOnlineService.deleteUserAccountData(myId);
      } catch {
        // Suppression cloud best-effort (ne bloque jamais la suppression locale)
      }
      try {
        window.localStorage.clear();
        window.sessionStorage.clear();
      } catch {
        // Ignore storage errors
      }
      setDeleteAccountOpen(false);
      await onAccountDeleted?.();
    } catch {
      setDeleteAccountOpen(false);
      await onAccountDeleted?.();
    } finally {
      setDeletingAccount(false);
    }
  };

  const handleDeleteOwnPost = async (post: SharedPostRecord) => {
    if (post.author_id !== myId || !onlineStatus.ready) return;
    if (
      typeof window !== 'undefined' &&
      !window.confirm('Supprimer cette publication ?')
    ) {
      return;
    }
    try {
      await socialOnlineService.deleteOwnPost(post.id, myId);
      setFeedPosts((prev) => prev.filter((p) => p.id !== post.id));
      setMyOwnPosts((prev) => prev.filter((p) => p.id !== post.id));
      setSelectedAthletePosts((prev) => prev.filter((p) => p.id !== post.id));
      onNotify?.('Publication supprimée.');
    } catch (err) {
      onNotify?.(formatSocialError(err));
    }
  };

  const handleToggleComments = (postId: string) => {
    setOpenCommentsPostIds((prev) => {
      const next = new Set(prev);
      if (next.has(postId)) {
        next.delete(postId);
      } else {
        next.add(postId);
      }
      return next;
    });
  };

  const handleSubmitComment = async (postId: string) => {
    const content = (commentDrafts[postId] ?? '').trim();
    if (!content || sendingCommentPostId === postId) return;
    setSendingCommentPostId(postId);
    try {
      const added = await socialOnlineService.addPostComment({
        post_id: postId,
        author_id: myId,
        author_name: fullName,
        author_handle: myHandle,
        content,
      });
      setCommentsByPost((prev) => ({
        ...prev,
        [postId]: [...(prev[postId] ?? []), added],
      }));
      setCommentDrafts((prev) => ({ ...prev, [postId]: '' }));
    } finally {
      setSendingCommentPostId(null);
    }
  };

  const handleCreateDuel = async (
    opponent: OnlineAthlete,
    metric: DuelMetricType
  ) => {
    if (creatingDuel || opponent.id === myId) return;
    setCreatingDuel(true);
    try {
      const mondayISO = getMondayISO(new Date().toISOString().slice(0, 10));
      const sundayDate = new Date(`${mondayISO}T00:00:00Z`);
      sundayDate.setUTCDate(sundayDate.getUTCDate() + 6);
      const endsAtISO = sundayDate.toISOString().slice(0, 10);

      const title =
        metric === 'weekly_score'
          ? 'Meilleur score REPZY d’ici dimanche'
          : 'Plus de séances cette semaine';

      const created = await socialOnlineService.createWeeklyDuel({
        challenger_id: myId,
        challenger_name: fullName,
        challenger_handle: myHandle,
        opponent_id: opponent.id,
        opponent_name: `${opponent.first_name} ${opponent.last_name}`.trim(),
        opponent_handle: formatDisplayHandle(opponent.handle),
        metric,
        title,
        week_start_iso: mondayISO,
        ends_at_iso: endsAtISO,
      });

      setWeeklyDuels((prev) => [
        created,
        ...prev.filter((d) => d.id !== created.id),
      ]);
      setDuelTargetAthlete(null);
      onNotify?.(
        `Défi 1v1 lancé contre ${formatDisplayHandle(opponent.handle)} !`
      );
    } finally {
      setCreatingDuel(false);
    }
  };

  const handleShareExternalPost = async (post: SharedPostRecord) => {
    const shareUrl = 'https://repzy-rho.vercel.app/';
    const text = `${post.title}${post.summary ? ` — ${post.summary}` : ''}${post.note ? ` · "${post.note}"` : ''} sur REPZY (${formatDisplayHandle(post.author_handle)})`;

    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: `REPZY · ${post.title}`,
          text,
          url: shareUrl,
        });
        return;
      } catch {
        // Fallback clipboard
      }
    }

    try {
      await navigator.clipboard.writeText(`${text} ${shareUrl}`);
      onNotify?.('Résumé prêt à être collé sur WhatsApp / Instagram !');
    } catch {
      onNotify?.(`Partage ton exploit sur ${shareUrl}`);
    }
  };

  const handleAvatarUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    autoSave = false
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error('Lecture impossible'));
        reader.readAsDataURL(file);
      });
      setCropperAutoSave(autoSave);
      setCropperSource(dataUrl);
    } catch {
      onNotify?.('Impossible de charger cette photo de profil.');
    } finally {
      e.target.value = '';
    }
  };

  const handleCropConfirm = async (croppedDataUrl: string) => {
    setCropperSource(null);
    setAvatarDraft(croppedDataUrl);

    if (cropperAutoSave && isProfileActivated) {
      try {
        const nextProfile: ProfilUtilisateur = {
          ...profile,
          avatarDataUrl: croppedDataUrl,
          socialProfileActivated: true,
        };
        if (onSaveProfile) {
          await onSaveProfile(nextProfile);
        }
        if (onlineStatus.ready) {
          await socialOnlineService.syncMyAthleteProfile({
            ...myAthleteRef.current,
            avatar_data: croppedDataUrl,
          });
        }
        onNotify?.('Photo de profil mise à jour !');
      } catch (err) {
        onNotify?.(
          err instanceof Error && err.message
            ? `Échec de synchronisation de l’avatar : ${err.message}`
            : 'Avatar enregistré localement, mais synchronisation cloud impossible.'
        );
      }
    }
    setCropperAutoSave(false);
  };

  const handleSaveSocialProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setHandleError(null);
    setProfileSaveError(null);

    const formatted = formatCustomHandle(handleDraft);
    if (formatted.length < 4) {
      setHandleError('Choisis un @pseudo d’au moins 3 caractères.');
      return;
    }

    setSavingProfile(true);
    try {
      if (onlineStatus.ready && formatted !== myHandle) {
        const available = await socialOnlineService.isHandleAvailable(
          formatted,
          myId
        );
        if (!available) {
          setHandleError(
            `Le pseudo ${formatted} est déjà utilisé par un autre athlète.`
          );
          setSavingProfile(false);
          return;
        }
      }

      const nextProfile: ProfilUtilisateur = {
        ...profile,
        socialHandle: formatted,
        socialBio: bioDraft.trim().slice(0, 160),
        avatarDataUrl: avatarDraft ?? undefined,
        socialProfileActivated: true,
      };

      if (onlineStatus.ready) {
        await socialOnlineService.syncMyAthleteProfile(
          {
            ...myAthleteRef.current,
            handle: formatted,
            bio: nextProfile.socialBio ?? '',
            avatar_data: nextProfile.avatarDataUrl ?? null,
          },
          { strictHandle: true }
        );
      }

      if (onSaveProfile) {
        await onSaveProfile(nextProfile);
      }

      setHandleDraft(formatted);
      setEditProfileOpen(false);
      onNotify?.(
        onlineStatus.ready
          ? `Profil activé et synchronisé (${formatted}) !`
          : `Profil enregistré hors-ligne (${formatted}). Il sera visible par tes potes dès le retour du réseau.`
      );
    } catch (err) {
      const msg = formatSocialError(err);
      if (msg.toLowerCase().includes('pseudo') || msg.includes('[23505]')) {
        setHandleError(msg);
      } else {
        setProfileSaveError(msg);
      }
      onNotify?.(msg);
    } finally {
      setSavingProfile(false);
    }
  };

  const handleDownloadAttachment = (post: SharedPostRecord) => {
    if (!post.attachment_data || !post.attachment_name) return;
    const blob = new Blob([post.attachment_data], {
      type: 'application/json;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = post.attachment_name;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleInviteFriend = async () => {
    const cleanHandle = myHandle.replace(/^@+/, '').trim() || 'athlete';
    const inviteUrl = `https://repzy-rho.vercel.app/?invite=${encodeURIComponent(cleanHandle)}`;
    const whatsappMessage = `Rejoins-moi sur REPZY pour suivre nos séances, nos km et notre score hebdo ! Clique sur ce lien pour m’ajouter (${myHandle}) :\n${inviteUrl}`;
    const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(whatsappMessage)}`;

    try {
      await navigator.clipboard.writeText(whatsappMessage);
    } catch {
      // Ignore clipboard denial on mobile
    }

    const popup = window.open(whatsappUrl, '_blank', 'noopener,noreferrer');
    if (popup) {
      onNotify?.(`Invitation WhatsApp prête pour ${myHandle} !`);
      return;
    }

    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: 'REPZY — Rejoins-moi sur le suivi sportif',
          text: `Rejoins-moi sur REPZY (${myHandle}) !`,
          url: inviteUrl,
        });
        return;
      } catch {
        // Fallback already copied
      }
    }

    onNotify?.(`Lien d’invitation copié : ${inviteUrl}`);
  };

  // Classement général hebdomadaire (100 % des athlètes inscrits sur REPZY)
  const leaderboard = useMemo(() => {
    const map = new Map<string, OnlineAthlete>();
    map.set(myAthlete.id, myAthlete);
    for (const a of allAthletes) {
      if (a?.id && a.id !== myAthlete.id) map.set(a.id, a);
    }
    for (const f of following) {
      if (f?.id && !map.has(f.id)) map.set(f.id, f);
    }
    return Array.from(map.values()).sort((a, b) => {
      if ((b.weekly_score ?? 0) !== (a.weekly_score ?? 0)) {
        return (b.weekly_score ?? 0) - (a.weekly_score ?? 0);
      }
      if ((b.total_workouts ?? 0) !== (a.total_workouts ?? 0)) {
        return (b.total_workouts ?? 0) - (a.total_workouts ?? 0);
      }
      return (Number(b.total_km) || 0) - (Number(a.total_km) || 0);
    });
  }, [myAthlete, allAthletes, following]);

  // Fil filtré : Tous (global par défaut) ou Abonnements uniquement
  const visibleFeedPosts = useMemo(() => {
    if (feedFilter === 'all') return feedPosts;
    return feedPosts.filter(
      (p) => p.author_id === myId || followingIds.has(p.author_id)
    );
  }, [feedPosts, feedFilter, myId, followingIds]);

  const safeNotifications = useMemo(() => {
    if (!Array.isArray(notifications)) return [];
    return notifications.filter(
      (item) =>
        Boolean(item?.id) &&
        (item?.type !== 'follow' || Boolean(item?.actorHandle?.trim()))
    );
  }, [notifications]);

  // Mes photos (en ligne + sauvegardes locales hors-ligne)
  const myPhotoPosts = useMemo(() => {
    const items: Array<{
      key: string;
      title: string;
      dateISO: string;
      imageDataUrl: string;
    }> = [];
    const seen = new Set<string>();

    for (const p of feedPosts) {
      if (p.author_id === myId && p.image_data) {
        items.push({
          key: `online-${p.id}`,
          title: p.title,
          dateISO: p.created_at.slice(0, 10),
          imageDataUrl: p.image_data,
        });
        seen.add(p.image_data.slice(0, 120));
      }
    }

    for (const o of offlinePhotos) {
      const sig = o.imageDataUrl.slice(0, 120);
      if (seen.has(sig)) continue;
      items.push({
        key: `offline-${o.id ?? o.createdAtISO}`,
        title: o.title,
        dateISO: o.dateISO,
        imageDataUrl: o.imageDataUrl,
      });
      seen.add(sig);
    }

    return items;
  }, [feedPosts, myId, offlinePhotos]);

  return (
    <div className="fixed inset-0 z-40 flex flex-col w-full h-dvh overflow-hidden bg-[var(--bg-main)] text-[var(--text-primary)]">
      {/* En-tête plein écran avec retour */}
      <header className="shrink-0 z-30 border-b border-[var(--border-subtle)] bg-[var(--bg-main)] pt-[max(0.75rem,env(safe-area-inset-top))]">
        <div className="max-w-2xl mx-auto px-4 h-12 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1.5 min-h-10 px-2.5 rounded-xl bg-[var(--bg-card)] border border-[var(--border-subtle)] text-xs font-bold hover:border-[var(--accent)] transition cursor-pointer shrink-0"
          >
            <ArrowLeft className="w-4 h-4 text-[var(--accent)]" />
            Retour
          </button>

          <div className="text-center min-w-0">
            <h1 className="text-sm font-extrabold truncate">
              Partenaires &amp; Compétition
            </h1>
            <p className="text-[10px] font-bold text-[var(--accent)] truncate">
              {myHandle}
            </p>
          </div>

          <button
            type="button"
            onClick={() => void syncAndLoadOnlineData()}
            disabled={!onlineStatus.ready || loading}
            aria-label="Actualiser"
            className="w-10 h-10 rounded-xl bg-[var(--bg-card)] border border-[var(--border-subtle)] flex items-center justify-center text-[var(--accent)] disabled:opacity-40 cursor-pointer shrink-0"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </header>

      {/* Zone centrale défilante */}
      <main className="flex-1 overflow-y-auto overflow-x-hidden overscroll-y-contain pb-[max(2rem,env(safe-area-inset-bottom))]">
        <div className="max-w-2xl w-full mx-auto px-4 pt-4 space-y-4">
          {/* Bandeau mobile d'invitation WhatsApp si ouvert dans le navigateur plutôt que la PWA */}
          {!isStandalone && inviteHandle && (
            <div className="p-3.5 rounded-2xl bg-[#080808] border border-[#4EE388]/60 flex items-start justify-between gap-2.5 text-xs animate-repzy-enter shadow-[0_0_20px_rgba(78,227,136,0.12)]">
              <p className="text-white leading-snug">
                Tu as déjà installé REPZY ? Ouvre directement l’application sur
                ton écran d’accueil pour retrouver{' '}
                <strong className="text-[#4EE388]">
                  @{inviteHandle.replace(/^@+/, '')}
                </strong>
                .
              </p>
              {onClearInviteHandle && (
                <button
                  type="button"
                  onClick={onClearInviteHandle}
                  aria-label="Fermer le bandeau d’invitation"
                  className="w-7 h-7 rounded-lg bg-[#121212] border border-[#1C1C1C] text-[#A1A1AA] hover:text-white flex items-center justify-center shrink-0 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          )}

          {/* Badge discret uniquement lorsque l'appareil est hors-ligne */}
          {!onlineStatus.isOnline && (
            <div className="px-3.5 py-2.5 rounded-2xl bg-[var(--bg-elevated)] border border-[var(--warning)]/40 flex items-center gap-2.5 text-xs">
              <WifiOff className="w-4 h-4 text-[var(--warning)] shrink-0" />
              <p className="font-semibold text-[var(--text-primary)]">
                Hors-ligne — Connecte-toi à internet pour synchroniser avec tes
                potes
              </p>
            </div>
          )}

          {errorNotice && (
            <div className="p-3 rounded-xl bg-[var(--danger)]/10 border border-[var(--danger)]/40 text-xs text-[var(--danger)]">
              <p className="font-semibold">{errorNotice}</p>
            </div>
          )}

          {/* Centre de notifications sociales (Nouveaux abonnés & Respects) */}
          {safeNotifications.length > 0 && (
            <section
              aria-label="Notifications sociales récentes"
              className="rounded-2xl bg-[#000000] border border-[#4EE388] p-3.5 space-y-2.5 animate-repzy-enter shadow-[0_0_24px_rgba(78,227,136,0.12)]"
            >
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-extrabold text-[#4EE388] flex items-center gap-1.5">
                  <Bell className="w-3.5 h-3.5" />
                  Notifications ({safeNotifications.length})
                </p>
                {safeNotifications.length > 1 && (
                  <button
                    type="button"
                    onClick={handleDismissAllNotifications}
                    className="text-[11px] font-bold text-[#A1A1AA] hover:text-white transition cursor-pointer"
                  >
                    Tout marquer comme lu
                  </button>
                )}
              </div>

              <div className="space-y-2">
                {safeNotifications.map((item) => (
                  <div
                    key={item?.id}
                    className="p-2.5 rounded-xl bg-[#080808] border border-[#1C1C1C] flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0 flex-1">
                      {item?.type === 'follow' ? (
                        <p className="text-xs text-white leading-snug">
                          🎉{' '}
                          <strong className="text-[#4EE388]">
                            {item?.actorHandle}
                          </strong>{' '}
                          s’est abonné à toi !
                        </p>
                      ) : (
                        <p className="text-xs text-white leading-snug">
                          🔥{' '}
                          <strong className="text-[#4EE388]">
                            +{item?.respectDelta ?? 1} Respect
                          </strong>{' '}
                          sur « {item?.postTitle ?? 'ta séance'} »
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {item?.type === 'follow' &&
                        item?.actor?.id &&
                        !item?.isFollowingBack &&
                        !followingIds.has(item.actor.id) && (
                          <button
                            type="button"
                            onClick={() => void handleFollowBackFromNotif(item)}
                            className="px-2.5 py-1.5 rounded-lg bg-[#4EE388] text-black text-[11px] font-black repzy-press cursor-pointer whitespace-nowrap"
                          >
                            Suivre en retour
                          </button>
                        )}
                      <button
                        type="button"
                        onClick={() => handleDismissNotification(item)}
                        aria-label="Marquer comme lu"
                        title="Marquer comme lu"
                        className="w-7 h-7 rounded-lg bg-[#121212] border border-[#1C1C1C] text-[#A1A1AA] hover:text-white flex items-center justify-center repzy-press cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* 4 Sous-onglets style iOS */}
          <div
            role="tablist"
            aria-label="Sections Partenaires"
            className="grid grid-cols-4 p-1 rounded-2xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)]"
          >
            {(
              [
                { key: 'feed', label: 'Fil' },
                { key: 'friends', label: `Potes (${following.length})` },
                { key: 'share', label: 'Partager' },
                { key: 'profile', label: 'Mon Profil' },
              ] as Array<{ key: PartnersTab; label: string }>
            ).map((tab) => {
              const active = subTab === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setSubTab(tab.key)}
                  className={`min-h-10 px-1 rounded-xl text-[11px] sm:text-xs font-extrabold repzy-press cursor-pointer truncate ${
                    active
                      ? 'bg-[var(--bg-card)] text-[var(--accent)] border border-[var(--border-subtle)] shadow-sm'
                      : 'text-[var(--text-secondary)]'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {/* ================================================================
           * ONGLET 1 : FIL GLOBAL & CLASSEMENT GÉNÉRAL HEBDOMADAIRE
           * ================================================================ */}
          {subTab === 'feed' && (
            <div className="space-y-4">
              {/* Classement général hebdomadaire (tous les athlètes REPZY) */}
              <section className="repzy-card p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-sm font-extrabold flex items-center gap-2">
                    <Trophy className="w-4 h-4 text-[var(--accent)]" />
                    Classement Général
                  </h2>
                  <span className="text-[11px] font-bold text-[var(--text-secondary)] tabular-nums">
                    {leaderboard.length} athlète{leaderboard.length > 1 ? 's' : ''} · Score / 100
                  </span>
                </div>

                <div className="space-y-2 tabular-nums">
                  {leaderboard.map((athlete, idx) => {
                    const isMe = athlete.id === myId;
                    const isFollowing = followingIds.has(athlete.id);
                    const justFollowed = justFollowedIds.has(athlete.id);
                    const podiumRowClass =
                      idx === 0
                        ? 'border-amber-400/55 bg-amber-400/[0.08]'
                        : idx === 1
                          ? 'border-zinc-300/45 bg-zinc-300/[0.06]'
                          : idx === 2
                            ? 'border-amber-600/55 bg-amber-700/[0.08]'
                            : isMe
                              ? 'bg-[var(--accent-soft)] border-[var(--accent)]/45'
                              : 'bg-[var(--bg-elevated)] border-[var(--border-subtle)] hover:border-[var(--accent)]/50';
                    const rankBadgeClass =
                      idx === 0
                        ? 'bg-amber-400/20 border border-amber-400/60 text-base'
                        : idx === 1
                          ? 'bg-zinc-300/15 border border-zinc-300/50 text-base'
                          : idx === 2
                            ? 'bg-amber-700/25 border border-amber-600/60 text-base'
                            : 'bg-[var(--bg-main)] text-[var(--text-secondary)] border border-[var(--border-subtle)] text-xs font-black';
                    const rankLabel =
                      idx === 0
                        ? '🥇'
                        : idx === 1
                          ? '🥈'
                          : idx === 2
                            ? '🥉'
                            : `#${idx + 1}`;
                    return (
                      <div
                        key={athlete.id}
                        className={`p-3 rounded-xl border flex items-center justify-between gap-2 animate-repzy-enter stagger-${Math.min(5, idx + 1)} ${podiumRowClass}`}
                      >
                        <button
                          type="button"
                          onClick={() => void handleOpenAthleteProfile(athlete)}
                          className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer"
                        >
                          <span
                            aria-label={`Rang ${idx + 1}`}
                            className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${rankBadgeClass}`}
                          >
                            {rankLabel}
                          </span>
                          <AthleteAvatar
                            firstName={athlete.first_name}
                            lastName={athlete.last_name}
                            avatarData={athlete.avatar_data}
                            sizeClass="w-9 h-9 text-[11px]"
                          />
                          <div className="min-w-0">
                            <p className="text-xs sm:text-sm font-extrabold truncate">
                              {athlete.first_name} {athlete.last_name}{' '}
                              {isMe && (
                                <span className="text-[10px] text-[var(--accent)]">
                                  (Toi)
                                </span>
                              )}
                            </p>
                            <p className="text-[11px] text-[var(--text-secondary)] truncate">
                              <span className="text-[#4EE388] font-semibold">
                                {formatDisplayHandle(athlete.handle)}
                              </span>{' '}
                              · {athlete.total_workouts} séances ·{' '}
                              {Number(athlete.total_km).toFixed(1)} km
                            </p>
                          </div>
                        </button>

                        <div className="flex items-center gap-2 shrink-0">
                          {!isMe && (
                            <button
                              type="button"
                              onClick={() => void handleToggleFollow(athlete)}
                              className={`px-2.5 py-1.5 rounded-lg text-[10px] font-black repzy-press cursor-pointer whitespace-nowrap ${
                                justFollowed ? 'repzy-set-checked' : ''
                              } ${
                                isFollowing
                                  ? 'bg-[var(--bg-main)] border border-[#4EE388]/60 text-[#4EE388]'
                                  : 'bg-[#4EE388] text-black'
                              }`}
                            >
                              {isFollowing ? 'Abonné ✓' : '+ S’abonner'}
                            </button>
                          )}
                          <span className="text-base font-black text-[var(--accent)]">
                            {athlete.weekly_score}
                            <span className="text-[10px] text-[var(--text-secondary)] font-bold">
                              /100
                            </span>
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>

              {/* Fil d'actualité global + sélecteur Tous / Abonnements */}
              <section className="space-y-3">
                <div className="flex items-center justify-between gap-2 px-1">
                  <h2 className="text-xs font-extrabold uppercase tracking-wider text-[var(--text-secondary)]">
                    Fil d’actualité ({visibleFeedPosts.length})
                  </h2>

                  <div
                    role="tablist"
                    aria-label="Filtre du fil d’actualité"
                    className="inline-flex p-0.5 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)]"
                  >
                    <button
                      type="button"
                      role="tab"
                      aria-selected={feedFilter === 'all'}
                      onClick={() => setFeedFilter('all')}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold transition cursor-pointer ${
                        feedFilter === 'all'
                          ? 'bg-[var(--bg-card)] text-[#4EE388] shadow-xs'
                          : 'text-[var(--text-secondary)]'
                      }`}
                    >
                      Tous
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={feedFilter === 'following'}
                      onClick={() => setFeedFilter('following')}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold transition cursor-pointer ${
                        feedFilter === 'following'
                          ? 'bg-[var(--bg-card)] text-[#4EE388] shadow-xs'
                          : 'text-[var(--text-secondary)]'
                      }`}
                    >
                      Abonnements
                    </button>
                  </div>
                </div>

                {visibleFeedPosts.length === 0 ? (
                  <div className="p-5 rounded-2xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-center space-y-2">
                    <p className="text-xs font-bold">
                      {feedFilter === 'following'
                        ? 'Aucune séance publiée par tes abonnements'
                        : 'Aucune séance partagée pour le moment'}
                    </p>
                    <p className="text-xs text-[var(--text-secondary)]">
                      {feedFilter === 'following'
                        ? 'Passe sur « Tous » pour découvrir les séances de la communauté REPZY ou abonne-toi à tes potes.'
                        : 'Publie ta première séance ou Photo Finish dans « Partager » !'}
                    </p>
                  </div>
                ) : (
                  visibleFeedPosts.map((post, postIdx) => {
                    const respected = respectedPostIds.has(post.id);
                    const isMine = post.author_id === myId;
                    const isFollowingAuthor = followingIds.has(post.author_id);
                    const justFollowedAuthor = justFollowedIds.has(
                      post.author_id
                    );
                    const knownAuthor = knownAthletesById.get(post.author_id);
                    const authorNameSafe = post.author_name || 'Athlète REPZY';
                    const authorFirst =
                      knownAuthor?.first_name ??
                      authorNameSafe.split(' ')[0] ??
                      'Athlète';
                    const authorLast =
                      knownAuthor?.last_name ??
                      authorNameSafe.split(' ').slice(1).join(' ');
                    const authorObj: OnlineAthlete = knownAuthor ?? {
                      id: post.author_id,
                      first_name: authorFirst,
                      last_name: authorLast,
                      handle: post.author_handle,
                      morphology: 'ectomorphe',
                      weekly_score: post.metrics_json?.weeklyScore ?? 0,
                      total_workouts: 1,
                      total_km: post.metrics_json?.distanceKm ?? 0,
                    };
                    const postComments = commentsByPost[post.id] ?? [];
                    const commentsOpen = openCommentsPostIds.has(post.id);

                    return (
                      <article
                        key={post.id}
                        className={`p-4 rounded-2xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] space-y-3 animate-repzy-enter stagger-${Math.min(5, postIdx + 1)}`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2.5 min-w-0 flex-1">
                            <button
                              type="button"
                              onClick={() =>
                                void handleOpenAthleteProfile(authorObj)
                              }
                              className="flex items-center gap-2.5 min-w-0 text-left cursor-pointer"
                            >
                              <AthleteAvatar
                                firstName={authorFirst}
                                lastName={authorLast}
                                avatarData={knownAuthor?.avatar_data}
                                sizeClass="w-9 h-9 text-[11px]"
                              />
                              <div className="min-w-0">
                                <p className="text-xs font-extrabold truncate">
                                  {post.author_name}
                                </p>
                                <p className="text-[11px] truncate">
                                  <span className="text-[#4EE388] font-semibold">
                                    {formatDisplayHandle(post.author_handle)}
                                  </span>{' '}
                                  <span className="text-[10px] text-[var(--text-muted)] tabular-nums">
                                    · {(post.created_at ?? '').slice(0, 10)}
                                  </span>
                                </p>
                              </div>
                            </button>

                            {!isMine && (
                              <button
                                type="button"
                                onClick={() => void handleToggleFollow(authorObj)}
                                className={`px-2.5 py-1 rounded-lg text-[10px] font-black shrink-0 repzy-press cursor-pointer ${
                                  justFollowedAuthor ? 'repzy-set-checked' : ''
                                } ${
                                  isFollowingAuthor
                                    ? 'bg-[var(--bg-main)] border border-[#4EE388]/60 text-[#4EE388]'
                                    : 'bg-[#4EE388] text-black'
                                }`}
                              >
                                {isFollowingAuthor ? 'Abonné ✓' : '+ S’abonner'}
                              </button>
                            )}
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            {post.metrics_json?.verified && (
                              <span
                                title="Séance vérifiée (chrono réaliste + Photo Finish)"
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#4EE388]/15 border border-[#4EE388]/50 text-[10px] font-black text-[#4EE388]"
                              >
                                <ShieldCheck className="w-3 h-3" />
                                Vérifié
                              </span>
                            )}
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[var(--bg-main)] border border-[var(--border-subtle)] text-[10px] font-bold text-[var(--accent)]">
                              {post.post_type === 'cardio' ? (
                                <Activity className="w-3 h-3" />
                              ) : (
                                <Dumbbell className="w-3 h-3" />
                              )}
                              {post.post_type === 'cardio'
                                ? 'Cardio'
                                : post.post_type === 'workout'
                                  ? 'Muscu'
                                  : post.post_type === 'file'
                                    ? 'Fichier'
                                    : 'Note'}
                            </span>

                            {isMine && (
                              <button
                                type="button"
                                onClick={() => void handleDeleteOwnPost(post)}
                                aria-label="Supprimer cette publication"
                                title="Supprimer cette publication"
                                className="w-7 h-7 rounded-lg bg-[var(--bg-main)] border border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[var(--danger)] hover:border-[var(--danger)]/50 flex items-center justify-center repzy-press cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>

                        {/* Photo Finish grand format */}
                        {post.image_data && (
                          <div className="rounded-2xl overflow-hidden border border-[var(--border-subtle)] bg-black">
                            <img
                              src={post.image_data}
                              alt={post.title}
                              loading="lazy"
                              className="w-full max-h-[540px] object-contain mx-auto block"
                            />
                          </div>
                        )}

                        <div>
                          <h3 className="text-sm font-extrabold">{post.title}</h3>
                          {post.summary && (
                            <p className="text-xs font-semibold text-[var(--accent)] mt-0.5 tabular-nums">
                              {post.summary}
                            </p>
                          )}
                          {post.note && (
                            <p className="text-xs text-[var(--text-secondary)] mt-1.5 leading-relaxed">
                              {post.note}
                            </p>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--border-subtle)]">
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => void handleRespectPost(post)}
                              disabled={respected || !onlineStatus.ready}
                              className={`px-3 py-1.5 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 border repzy-press cursor-pointer ${
                                respected
                                  ? 'bg-[var(--accent-soft)] border-[var(--accent)] text-[var(--accent)] repzy-respect-active'
                                  : 'bg-[var(--bg-main)] border-[var(--border-subtle)] text-[var(--text-primary)] hover:border-[var(--accent)]'
                              }`}
                            >
                              <Flame
                                className={`w-3.5 h-3.5 text-[var(--accent)] ${
                                  respected ? 'fill-current' : ''
                                }`}
                              />
                              Respect ({post.respect_count ?? 0})
                            </button>

                            <button
                              type="button"
                              onClick={() => handleToggleComments(post.id)}
                              className={`px-3 py-1.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 border repzy-press cursor-pointer ${
                                commentsOpen
                                  ? 'bg-[var(--accent-soft)] border-[var(--accent)] text-[var(--accent)]'
                                  : 'bg-[var(--bg-main)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                              }`}
                            >
                              <MessageCircle className="w-3.5 h-3.5" />
                              Commenter ({postComments.length})
                            </button>

                            <button
                              type="button"
                              onClick={() => void handleShareExternalPost(post)}
                              aria-label="Partager à l’extérieur"
                              className="px-2.5 py-1.5 rounded-xl bg-[var(--bg-main)] border border-[var(--border-subtle)] text-xs font-bold text-[var(--text-secondary)] hover:text-[var(--accent)] inline-flex items-center gap-1 repzy-press cursor-pointer"
                            >
                              <Share2 className="w-3.5 h-3.5" />
                            </button>
                          </div>

                          {post.attachment_name && post.attachment_data && (
                            <button
                              type="button"
                              onClick={() => handleDownloadAttachment(post)}
                              className="px-3 py-1.5 rounded-xl bg-[var(--bg-main)] border border-[var(--border-subtle)] text-xs font-bold text-[var(--accent)] inline-flex items-center gap-1.5 cursor-pointer"
                            >
                              <Download className="w-3.5 h-3.5" />
                              {post.attachment_name}
                            </button>
                          )}
                        </div>

                        {/* Section commentaires courts dépliable */}
                        {commentsOpen && (
                          <div className="pt-2.5 border-t border-[var(--border-subtle)] space-y-2.5 animate-repzy-enter">
                            {postComments.length === 0 ? (
                              <p className="text-[11px] text-[var(--text-muted)]">
                                Sois le premier à envoyer un encouragement !
                              </p>
                            ) : (
                              <div className="space-y-1.5 max-h-44 overflow-y-auto">
                                {postComments.map((cmt) => (
                                  <div
                                    key={cmt.id}
                                    className="px-3 py-2 rounded-xl bg-[var(--bg-main)] border border-[var(--border-subtle)] text-xs"
                                  >
                                    <span className="font-extrabold text-[#4EE388]">
                                      {formatDisplayHandle(cmt.author_handle)}
                                    </span>{' '}
                                    <span className="text-[var(--text-primary)]">
                                      {cmt.content}
                                    </span>
                                  </div>
                                ))}
                              </div>
                            )}

                            <form
                              onSubmit={(e) => {
                                e.preventDefault();
                                void handleSubmitComment(post.id);
                              }}
                              className="flex items-center gap-2"
                            >
                              <input
                                type="text"
                                maxLength={240}
                                value={commentDrafts[post.id] ?? ''}
                                onChange={(e) =>
                                  setCommentDrafts((prev) => ({
                                    ...prev,
                                    [post.id]: e.target.value,
                                  }))
                                }
                                placeholder="Envoie un encouragement…"
                                aria-label="Écrire un commentaire"
                                className="repzy-input text-sm py-2 min-h-10 flex-1"
                              />
                              <button
                                type="submit"
                                disabled={
                                  !(commentDrafts[post.id] ?? '').trim() ||
                                  sendingCommentPostId === post.id
                                }
                                aria-label="Envoyer le commentaire"
                                className="w-10 h-10 rounded-xl bg-[#4EE388] text-black flex items-center justify-center shrink-0 repzy-press cursor-pointer disabled:opacity-40"
                              >
                                <Send className="w-4 h-4" />
                              </button>
                            </form>
                          </div>
                        )}
                      </article>
                    );
                  })
                )}
              </section>
            </div>
          )}

          {/* ================================================================
           * ONGLET 2 : RECHERCHER, DÉFIS 1V1 & S'ABONNER (POTES)
           * ================================================================ */}
          {subTab === 'friends' && (
            <div className="space-y-4">
              {/* Duels 1v1 actifs de la semaine */}
              {weeklyDuels.length > 0 && (
                <section className="repzy-card p-4 space-y-3 animate-repzy-enter">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-xs font-extrabold uppercase tracking-wider text-[#4EE388] flex items-center gap-1.5">
                      <Swords className="w-4 h-4" />
                      Défis 1v1 en cours ({weeklyDuels.length})
                    </h2>
                  </div>

                  <div className="space-y-2.5">
                    {weeklyDuels.map((duel) => {
                      const challenger = knownAthletesById.get(
                        duel.challenger_id
                      );
                      const opponent = knownAthletesById.get(duel.opponent_id);
                      const leftVal =
                        duel.metric === 'weekly_score'
                          ? challenger?.weekly_score ?? 0
                          : challenger?.total_workouts ?? 0;
                      const rightVal =
                        duel.metric === 'weekly_score'
                          ? opponent?.weekly_score ?? 0
                          : opponent?.total_workouts ?? 0;
                      const total = Math.max(1, leftVal + rightVal);
                      const leftPct = Math.round((leftVal / total) * 100);
                      const unit =
                        duel.metric === 'weekly_score' ? 'pts' : 'séances';

                      return (
                        <div
                          key={duel.id}
                          className="p-3 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] space-y-2"
                        >
                          <div className="flex items-center justify-between gap-2 text-[11px]">
                            <span className="font-bold text-[var(--text-primary)] truncate">
                              {duel.title}
                            </span>
                            <span className="text-[10px] text-[var(--text-muted)] shrink-0 tabular-nums">
                              Fin {duel.ends_at_iso}
                            </span>
                          </div>

                          <div className="flex items-center justify-between text-xs font-extrabold tabular-nums">
                            <span className="text-[#4EE388] truncate">
                              {formatDisplayHandle(duel.challenger_handle)} ·{' '}
                              {leftVal} {unit}
                            </span>
                            <span className="text-[var(--text-primary)] truncate">
                              {rightVal} {unit} ·{' '}
                              {formatDisplayHandle(duel.opponent_handle)}
                            </span>
                          </div>

                          <div className="h-2 rounded-full bg-[var(--bg-main)] overflow-hidden flex border border-[var(--border-subtle)]">
                            <div
                              style={{ width: `${leftPct}%` }}
                              className="h-full bg-[#4EE388] transition-all duration-300"
                            />
                            <div
                              style={{ width: `${100 - leftPct}%` }}
                              className="h-full bg-[#3F3F46] transition-all duration-300"
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>
              )}

              {/* Carte mise en avant si arrivé depuis un lien d'invitation ?invite=pseudo */}
              {inviteHandle && (
                <section className="p-4 rounded-2xl bg-[#080808] border border-[#4EE388] space-y-3 animate-repzy-enter shadow-[0_0_24px_rgba(78,227,136,0.14)]">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-extrabold text-[#4EE388] flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5" />
                      Invitation reçue de @{inviteHandle.replace(/^@+/, '')}
                    </p>
                    {onClearInviteHandle && (
                      <button
                        type="button"
                        onClick={onClearInviteHandle}
                        aria-label="Fermer"
                        className="w-7 h-7 rounded-lg bg-[#121212] border border-[#1C1C1C] text-[#A1A1AA] hover:text-white flex items-center justify-center cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  {loadingInvitedAthlete ? (
                    <p className="text-xs text-[var(--text-secondary)]">
                      Recherche du profil @{inviteHandle.replace(/^@+/, '')}…
                    </p>
                  ) : invitedAthlete ? (
                    <div className="flex items-center justify-between gap-2.5">
                      <button
                        type="button"
                        onClick={() => void handleOpenAthleteProfile(invitedAthlete)}
                        className="flex items-center gap-2.5 min-w-0 text-left flex-1 cursor-pointer"
                      >
                        <AthleteAvatar
                          firstName={invitedAthlete.first_name}
                          lastName={invitedAthlete.last_name}
                          avatarData={invitedAthlete.avatar_data}
                          sizeClass="w-11 h-11 text-xs"
                        />
                        <div className="min-w-0">
                          <p className="text-sm font-extrabold truncate text-white">
                            {invitedAthlete.first_name} {invitedAthlete.last_name}
                          </p>
                          <p className="text-[11px] text-[#A1A1AA] truncate tabular-nums">
                            <span className="text-[#4EE388] font-bold">
                              {formatDisplayHandle(invitedAthlete.handle)}
                            </span>{' '}
                            · Score <strong>{invitedAthlete.weekly_score}/100</strong>
                          </p>
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => void handleToggleFollow(invitedAthlete)}
                        className={`min-h-10 px-3.5 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 shrink-0 repzy-press cursor-pointer ${
                          justFollowedIds.has(invitedAthlete.id)
                            ? 'repzy-set-checked'
                            : ''
                        } ${
                          followingIds.has(invitedAthlete.id)
                            ? 'bg-[var(--bg-main)] border border-[var(--accent)] text-[var(--accent)]'
                            : 'bg-[#4EE388] text-black'
                        }`}
                      >
                        {followingIds.has(invitedAthlete.id) ? (
                          <>
                            <Check className="w-3.5 h-3.5 stroke-[2.8]" />
                            Abonné ✓
                          </>
                        ) : (
                          <>
                            <UserPlus className="w-3.5 h-3.5" />
                            S’abonner
                          </>
                        )}
                      </button>
                    </div>
                  ) : (
                    <p className="text-xs text-[var(--text-secondary)]">
                      Profil{' '}
                      <strong className="text-white">
                        @{inviteHandle.replace(/^@+/, '')}
                      </strong>{' '}
                      introuvable pour le moment. Vérifie ci-dessous ou demande-lui
                      d’activer son profil sur REPZY.
                    </p>
                  )}
                </section>
              )}

              {/* Barre de recherche hybride instantanée (@pseudo, Prénom ou Nom) */}
              <div className="relative">
                <Search className="w-4 h-4 text-[var(--text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  autoComplete="off"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Rechercher par @pseudo, Prénom ou Nom"
                  aria-label="Rechercher un partenaire REPZY par @pseudo, prénom ou nom"
                  className={`repzy-input text-base pl-11 ${searchQuery ? 'pr-10' : 'pr-4'}`}
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="Effacer"
                    className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 flex items-center justify-center text-[var(--text-muted)] cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>

              {searchError && (
                <div className="p-3 rounded-xl bg-[var(--danger)]/10 border border-[var(--danger)]/40 flex items-center justify-between gap-2 text-xs text-[var(--danger)]">
                  <p className="font-semibold">{searchError}</p>
                  <button
                    type="button"
                    onClick={() => setSearchRetryTick((t) => t + 1)}
                    className="px-2.5 py-1 rounded-lg bg-[var(--bg-main)] border border-[var(--danger)]/40 font-bold shrink-0 cursor-pointer"
                  >
                    Réessayer
                  </button>
                </div>
              )}

              {/* Suggestions instantanées / Athlètes récemment inscrits */}
              <section
                aria-label="Suggestions d’athlètes REPZY"
                className="space-y-2"
              >
                <p className="text-[11px] font-extrabold uppercase tracking-wider text-[var(--text-secondary)]">
                  {searching
                    ? 'Recherche en cours…'
                    : searchQuery.trim().length > 0
                      ? `Suggestions (${searchResults.length})`
                      : `Athlètes récemment inscrits sur REPZY (${searchResults.length})`}
                </p>

                {searchResults.length === 0 ? (
                  <div className="p-4 rounded-2xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-xs text-[var(--text-secondary)] text-center">
                    {onlineStatus.ready
                      ? searchQuery.trim().length > 0
                        ? `Aucun athlète trouvé pour « ${searchQuery.trim()} ». Essaie son @pseudo, son prénom ou invite-le ci-dessous !`
                        : 'Aucun autre athlète inscrit pour le moment. Invite tes potes sur WhatsApp !'
                      : 'Connecte-toi à internet pour rechercher des athlètes REPZY.'}
                  </div>
                ) : (
                  <div className="rounded-2xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] divide-y divide-[var(--border-subtle)] overflow-hidden">
                    {searchResults.map((athlete) => {
                      const isFollowing = followingIds.has(athlete.id);
                      const justFollowed = justFollowedIds.has(athlete.id);
                      return (
                        <div
                          key={athlete.id}
                          className="p-3.5 flex items-center justify-between gap-2.5 animate-repzy-enter hover:bg-[var(--bg-card)]/60 transition"
                        >
                          <button
                            type="button"
                            onClick={() => void handleOpenAthleteProfile(athlete)}
                            className="flex items-center gap-3 min-w-0 text-left flex-1 cursor-pointer"
                          >
                            <AthleteAvatar
                              firstName={athlete.first_name}
                              lastName={athlete.last_name}
                              avatarData={athlete.avatar_data}
                              sizeClass="w-11 h-11 text-xs"
                            />
                            <div className="min-w-0">
                              <p className="text-sm font-extrabold truncate text-[var(--text-primary)]">
                                {athlete.first_name} {athlete.last_name}
                              </p>
                              <p className="text-xs font-bold text-[#4EE388] truncate">
                                {formatDisplayHandle(athlete.handle)}
                              </p>
                              <p className="text-[10px] text-[var(--text-secondary)] truncate tabular-nums">
                                {athlete.morphology} · Score{' '}
                                <strong>{athlete.weekly_score}/100</strong>
                              </p>
                            </div>
                          </button>

                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => setDuelTargetAthlete(athlete)}
                              aria-label={`Défier ${athlete.first_name} en 1v1`}
                              title="Défier en 1v1"
                              className="w-10 h-10 rounded-xl bg-[var(--bg-main)] border border-[var(--border-subtle)] hover:border-[#4EE388] text-[#4EE388] flex items-center justify-center repzy-press cursor-pointer"
                            >
                              <Swords className="w-4 h-4" />
                            </button>

                            <button
                              type="button"
                              onClick={() => void handleToggleFollow(athlete)}
                              className={`min-h-10 px-3.5 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 shrink-0 repzy-press cursor-pointer ${
                                justFollowed ? 'repzy-set-checked' : ''
                              } ${
                                isFollowing
                                  ? 'bg-[var(--bg-main)] border border-[#4EE388] text-[#4EE388]'
                                  : 'bg-[#4EE388] text-black'
                              }`}
                            >
                              {isFollowing ? (
                                <>
                                  <Check className="w-3.5 h-3.5 stroke-[2.8]" />
                                  Abonné ✓
                                </>
                              ) : (
                                <>
                                  <UserPlus className="w-3.5 h-3.5" />
                                  S’abonner
                                </>
                              )}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>

              {/* Mes Abonnements & Mes Abonnés */}
              <div className="grid grid-cols-2 gap-2.5 tabular-nums">
                <div className="p-3.5 rounded-2xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] space-y-1.5">
                  <p className="text-[11px] font-bold text-[var(--text-secondary)] flex items-center gap-1.5">
                    <Users className="w-3.5 h-3.5 text-[var(--accent)]" />
                    Mes Abonnements ({following.length})
                  </p>
                  {following.length === 0 ? (
                    <p className="text-[11px] text-[var(--text-muted)]">
                      Aucun abonnement
                    </p>
                  ) : (
                    <ul className="space-y-1 text-xs">
                      {following.map((a) => (
                        <li key={a.id}>
                          <button
                            type="button"
                            onClick={() => void handleOpenAthleteProfile(a)}
                            className="font-semibold truncate hover:text-[var(--accent)] transition cursor-pointer text-left w-full"
                          >
                            {a.first_name} ({a.weekly_score}/100)
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                <div className="p-3.5 rounded-2xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] space-y-1.5">
                  <p className="text-[11px] font-bold text-[var(--text-secondary)] flex items-center gap-1.5">
                    <Users className="w-3.5 h-3.5 text-[var(--accent)]" />
                    Mes Abonnés ({followers.length})
                  </p>
                  {followers.length === 0 ? (
                    <p className="text-[11px] text-[var(--text-muted)]">
                      Aucun abonné
                    </p>
                  ) : (
                    <ul className="space-y-1 text-xs">
                      {followers.map((a) => (
                        <li key={a.id}>
                          <button
                            type="button"
                            onClick={() => void handleOpenAthleteProfile(a)}
                            className="font-semibold truncate hover:text-[var(--accent)] transition cursor-pointer text-left w-full"
                          >
                            {a.first_name} ({a.weekly_score}/100)
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>

              <button
                type="button"
                onClick={() => void handleInviteFriend()}
                className="repzy-btn-secondary w-full py-3 text-xs flex items-center justify-center gap-2 cursor-pointer"
              >
                <Share2 className="w-4 h-4 text-[var(--accent)]" />
                Inviter un pote sur REPZY ({myHandle})
              </button>
            </div>
          )}

          {/* ================================================================
           * ONGLET 3 : PARTAGER (STUDIO PHOTO FINISH + NOTES & FICHIERS)
           * ================================================================ */}
          {subTab === 'share' && (
            <div className="space-y-4">
              {/* Sélecteur de séance locale (partagé entre Photo Finish et post texte) */}
              <div className="repzy-card p-4 space-y-3">
                <div>
                  <label
                    htmlFor="share-source-select"
                    className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5"
                  >
                    Choisis une séance à partager
                  </label>
                  <select
                    id="share-source-select"
                    value={selectedSourceKey}
                    onChange={(e) => handleSelectLocalActivity(e.target.value)}
                    className="repzy-input text-base"
                  >
                    {prefillShare && (
                      <option value="prefill">
                        Séance qui vient de se terminer ({prefillShare.title})
                      </option>
                    )}
                    <option value="note">Note libre / Fichier</option>
                    {safeWorkouts.slice(0, 12).map((w, idx) => (
                      <option key={`w-${w.id ?? idx}`} value={`w:${idx}`}>
                        Muscu · {w.dateISO ?? ''} · {w.programmeNom || 'Séance'} (
                        {Number(w.volumeTotalKg) || 0} kg)
                      </option>
                    ))}
                    {safeCardioSessions.slice(0, 12).map((c, idx) => (
                      <option key={`c-${c.id ?? idx}`} value={`c:${idx}`}>
                        Cardio · {c.dateISO ?? ''} ·{' '}
                        {CARDIO_ACTIVITIES[c.activity]?.shortLabel ?? 'Cardio'} (
                        {(Number(c.distanceKm) || 0).toFixed(2)} km)
                      </option>
                    ))}
                  </select>
                </div>

                {/* Bouton Studio Photo Finish style Strava */}
                <button
                  type="button"
                  onClick={() => setShowPhotoStudio((prev) => !prev)}
                  className={`w-full min-h-12 px-4 rounded-xl text-sm font-extrabold flex items-center justify-center gap-2 transition cursor-pointer ${
                    showPhotoStudio
                      ? 'bg-[var(--bg-elevated)] border border-[var(--accent)] text-[var(--accent)]'
                      : 'bg-[#4EE388] text-black'
                  }`}
                >
                  <Camera className="w-4 h-4" />
                  {showPhotoStudio
                    ? 'Masquer le Studio Photo Finish'
                    : 'Photo Finish avec mes stats'}
                </button>
              </div>

              {/* Studio Photo Finish Canvas */}
              {showPhotoStudio && (
                <ActivityPhotoComposer
                  activity={{
                    postType,
                    title: postTitle.trim() || 'Séance REPZY',
                    summary: postSummary.trim(),
                    dateISO: postDateISO,
                    handle: myHandle,
                    metrics: {
                      ...postMetrics,
                      weeklyScore: myWeeklyScore.score,
                    },
                  }}
                  canPublishOnline={onlineStatus.ready}
                  onPublishPhoto={handlePublishPhotoFinish}
                  onSavedOffline={() => void loadOfflinePhotos()}
                  onClose={() => setShowPhotoStudio(false)}
                  onNotify={onNotify}
                />
              )}

              {/* Publication rapide (sans photo) */}
              <form onSubmit={handlePublish} className="repzy-card p-4 space-y-3.5">
                <h2 className="text-sm font-extrabold">
                  Publication texte ou fichier
                </h2>

                <div>
                  <label
                    htmlFor="share-post-title"
                    className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5"
                  >
                    Titre
                  </label>
                  <input
                    id="share-post-title"
                    type="text"
                    required
                    placeholder="ex. Séance Pectoraux + Jambes validée !"
                    value={postTitle}
                    onChange={(e) => setPostTitle(e.target.value)}
                    className="repzy-input text-base"
                  />
                </div>

                {postSummary && (
                  <div className="p-2.5 rounded-xl bg-[var(--accent-soft)] border border-[var(--accent)]/35 text-xs font-bold text-[var(--accent)] tabular-nums">
                    {postSummary}
                  </div>
                )}

                <div>
                  <label
                    htmlFor="share-post-note"
                    className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5"
                  >
                    Note personnelle
                  </label>
                  <textarea
                    id="share-post-note"
                    rows={3}
                    placeholder="ex. Record au développé couché, super énergie aujourd'hui !"
                    value={postNote}
                    onChange={(e) => setPostNote(e.target.value)}
                    className="repzy-input text-base min-h-24"
                  />
                </div>

                {/* Pièce jointe optionnelle */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="repzy-btn-secondary px-3 py-2 text-xs inline-flex items-center gap-1.5 cursor-pointer">
                    <Paperclip className="w-3.5 h-3.5 text-[var(--accent)]" />
                    {attachmentName
                      ? `Pièce jointe : ${attachmentName}`
                      : 'Joindre un programme ou une note'}
                    <input
                      type="file"
                      accept=".json,.txt,.csv,.md,application/json,text/plain"
                      onChange={handleAttachmentChange}
                      className="hidden"
                    />
                  </label>
                  {attachmentName && (
                    <button
                      type="button"
                      onClick={() => {
                        setAttachmentName(null);
                        setAttachmentData(null);
                      }}
                      className="text-xs text-[var(--danger)] font-semibold cursor-pointer"
                    >
                      Retirer
                    </button>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={publishing}
                  className="repzy-btn-primary w-full min-h-12 text-sm flex items-center justify-center gap-2 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                >
                  <Send className="w-4 h-4" />
                  {publishing
                    ? 'Publication…'
                    : onlineStatus.ready
                      ? 'Publier pour mes abonnés'
                      : 'Publier dès le retour du réseau'}
                </button>
              </form>

              <button
                type="button"
                onClick={() => void handleInviteFriend()}
                className="repzy-btn-secondary w-full py-3.5 text-xs flex items-center justify-center gap-2 cursor-pointer"
              >
                <Share2 className="w-4 h-4 text-[var(--accent)]" />
                Inviter un pote sur REPZY ({myHandle})
              </button>
            </div>
          )}

          {/* ================================================================
           * ONGLET 4 : MON PROFIL ATHLÈTE (ÉTAT 1 CONFIG vs ÉTAT 2 DYNAMIQUE)
           * ================================================================ */}
          {subTab === 'profile' && (
            <div className="space-y-4 animate-repzy-enter">
              {!isProfileActivated ? (
                /* ÉTAT 1 : CONFIGURATION INITIALE (disparaît dès que le profil est activé) */
                <form
                  onSubmit={handleSaveSocialProfile}
                  className="repzy-card p-5 space-y-4"
                >
                  <div className="space-y-1">
                    <h2 className="text-base font-black">
                      Configure ton profil public REPZY
                    </h2>
                    <p className="text-xs text-[var(--text-secondary)]">
                      Choisis ta photo, ton @pseudo unique et ta bio pour que tes
                      potes puissent te retrouver instantanément.
                    </p>
                  </div>

                  {/* Avatar + déclencheur rognage circulaire */}
                  <div className="flex items-center gap-4">
                    <div className="relative shrink-0">
                      <AthleteAvatar
                        firstName={firstName}
                        lastName={lastName}
                        avatarData={avatarDraft}
                        sizeClass="w-20 h-20 text-xl"
                      />
                      <label
                        aria-label="Choisir une photo de profil"
                        className="absolute -bottom-1 -right-1 w-8 h-8 rounded-full bg-[#4EE388] text-black flex items-center justify-center shadow-lg cursor-pointer repzy-press"
                      >
                        <Camera className="w-4 h-4" />
                        <input
                          type="file"
                          accept="image/*"
                          onChange={(e) => void handleAvatarUpload(e, false)}
                          className="hidden"
                        />
                      </label>
                    </div>
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <p className="text-sm font-extrabold truncate">{fullName}</p>
                      <div className="flex flex-wrap items-center gap-2">
                        <label className="px-3 py-1.5 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer hover:border-[var(--accent)] transition">
                          <Camera className="w-3.5 h-3.5 text-[var(--accent)]" />
                          {avatarDraft ? 'Recadrer / Changer' : 'Ajouter une photo'}
                          <input
                            type="file"
                            accept="image/*"
                            onChange={(e) => void handleAvatarUpload(e, false)}
                            className="hidden"
                          />
                        </label>
                        {avatarDraft && (
                          <button
                            type="button"
                            onClick={() => setAvatarDraft(null)}
                            className="px-2 py-1.5 rounded-lg text-[11px] font-bold text-[var(--danger)] inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            Retirer
                          </button>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* @pseudo avec vérification en direct */}
                  <div>
                    <label
                      htmlFor="social-handle-setup"
                      className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5"
                    >
                      Mon @pseudo unique
                    </label>
                    <input
                      id="social-handle-setup"
                      type="text"
                      required
                      value={handleDraft}
                      onChange={(e) => {
                        setHandleError(null);
                        setProfileSaveError(null);
                        setHandleDraft(e.target.value);
                      }}
                      placeholder="@monpseudo"
                      className="repzy-input text-base"
                    />
                    <div className="flex items-center justify-between gap-2 mt-1 text-[11px]">
                      <span className="text-[var(--text-muted)]">
                        Aperçu :{' '}
                        <strong className="text-[var(--accent)]">
                          {formatCustomHandle(handleDraft) || '@...'}
                        </strong>
                      </span>
                      {handleAvailability === 'checking' && (
                        <span className="text-[var(--text-muted)] font-semibold">
                          Vérification…
                        </span>
                      )}
                      {handleAvailability === 'available' && (
                        <span className="text-[#4EE388] font-bold">
                          ✓ Disponible
                        </span>
                      )}
                      {handleAvailability === 'taken' && (
                        <span className="text-[var(--danger)] font-bold">
                          ✗ Déjà pris
                        </span>
                      )}
                    </div>
                    {handleError && (
                      <p className="text-xs font-semibold text-[var(--danger)] mt-1">
                        {handleError}
                      </p>
                    )}
                  </div>

                  {/* Biographie courte */}
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label
                        htmlFor="social-bio-setup"
                        className="text-xs font-semibold text-[var(--text-secondary)]"
                      >
                        Biographie sportive (optionnel)
                      </label>
                      <span className="text-[10px] text-[var(--text-muted)] tabular-nums">
                        {bioDraft.length}/160
                      </span>
                    </div>
                    <textarea
                      id="social-bio-setup"
                      rows={2}
                      maxLength={160}
                      placeholder="ex. Objectif 10 km sous 45 min & prise de masse propre"
                      value={bioDraft}
                      onChange={(e) => setBioDraft(e.target.value)}
                      className="repzy-input text-base min-h-20"
                    />
                  </div>

                  {profileSaveError && (
                    <div className="p-3 rounded-xl bg-[var(--danger)]/10 border border-[var(--danger)]/40 text-xs font-semibold text-[var(--danger)]">
                      {profileSaveError}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={savingProfile || handleAvailability === 'taken'}
                    className="repzy-btn-primary w-full min-h-12 text-sm flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                  >
                    <Sparkles className="w-4 h-4" />
                    {savingProfile ? 'Activation…' : 'Activer mon profil'}
                  </button>
                </form>
              ) : (
                /* ÉTAT 2 : VUE PROFIL ATHLÈTE DYNAMIQUE (façon Instagram / Strava) */
                <>
                  <section className="repzy-card p-5 space-y-4">
                    {/* En-tête : Avatar circulaire net + Identité + Bio */}
                    <div className="flex items-start gap-4">
                      <div className="relative shrink-0">
                        <AthleteAvatar
                          firstName={firstName}
                          lastName={lastName}
                          avatarData={profile.avatarDataUrl ?? avatarDraft}
                          sizeClass="w-20 h-20 text-xl"
                        />
                        <label
                          aria-label="Changer ma photo de profil"
                          title="Changer ma photo de profil"
                          className="absolute -bottom-1 -right-1 w-7 h-7 rounded-full bg-[#4EE388] text-black flex items-center justify-center shadow-md cursor-pointer repzy-press"
                        >
                          <Camera className="w-3.5 h-3.5" />
                          <input
                            type="file"
                            accept="image/*"
                            onChange={(e) => void handleAvatarUpload(e, true)}
                            className="hidden"
                          />
                        </label>
                      </div>

                      <div className="min-w-0 flex-1 space-y-1">
                        <h2 className="text-lg font-black truncate leading-tight">
                          {fullName}
                        </h2>
                        <p className="text-xs font-extrabold text-[var(--accent)] truncate">
                          {myHandle}
                        </p>
                        <p className="text-[11px] text-[var(--text-secondary)] tabular-nums">
                          Score semaine{' '}
                          <strong className="text-[var(--accent)]">
                            {myWeeklyScore.score}/100
                          </strong>{' '}
                          · {myTotalKm.toFixed(1)} km
                        </p>
                        {profile.socialBio ? (
                          <p className="text-xs text-[var(--text-primary)] leading-relaxed pt-1">
                            {profile.socialBio}
                          </p>
                        ) : (
                          <p className="text-xs text-[var(--text-muted)] italic pt-1">
                            Ajoute une bio sportive dans « Modifier le profil ».
                          </p>
                        )}
                      </div>
                    </div>

                    {/* 3 compteurs dynamiques cliquables : Séances publiées, Abonnés, Abonnements */}
                    <div className="grid grid-cols-3 gap-2 tabular-nums">
                      <button
                        type="button"
                        onClick={() =>
                          myPostsSectionRef.current?.scrollIntoView({
                            behavior: 'smooth',
                            block: 'start',
                          })
                        }
                        className="p-3 rounded-2xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] hover:border-[var(--accent)]/60 text-center repzy-press cursor-pointer"
                      >
                        <p className="text-lg font-black text-[var(--text-primary)]">
                          {myOwnPosts.length}
                        </p>
                        <p className="text-[11px] font-semibold text-[var(--text-secondary)]">
                          Séances publiées
                        </p>
                      </button>

                      <button
                        type="button"
                        onClick={() => setConnectionsModalTab('followers')}
                        className="p-3 rounded-2xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] hover:border-[var(--accent)]/60 text-center repzy-press cursor-pointer"
                      >
                        <p className="text-lg font-black text-[var(--accent)]">
                          {followers.length}
                        </p>
                        <p className="text-[11px] font-semibold text-[var(--text-secondary)]">
                          Abonnés
                        </p>
                      </button>

                      <button
                        type="button"
                        onClick={() => setConnectionsModalTab('following')}
                        className="p-3 rounded-2xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] hover:border-[var(--accent)]/60 text-center repzy-press cursor-pointer"
                      >
                        <p className="text-lg font-black text-[var(--text-primary)]">
                          {following.length}
                        </p>
                        <p className="text-[11px] font-semibold text-[var(--text-secondary)]">
                          Abonnements
                        </p>
                      </button>
                    </div>

                    {/* Actions discrètes : Modifier le profil + Inviter un pote */}
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setHandleDraft(myHandle);
                          setBioDraft(profile.socialBio ?? '');
                          setAvatarDraft(profile.avatarDataUrl ?? null);
                          setHandleError(null);
                          setProfileSaveError(null);
                          setEditProfileOpen(true);
                        }}
                        className="flex-1 min-h-10 px-3 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] hover:border-[var(--accent)] text-xs font-bold inline-flex items-center justify-center gap-1.5 repzy-press cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5 text-[var(--accent)]" />
                        Modifier le profil
                      </button>

                      <button
                        type="button"
                        onClick={() => void handleInviteFriend()}
                        className="min-h-10 px-3.5 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] hover:border-[var(--accent)] text-xs font-bold inline-flex items-center justify-center gap-1.5 repzy-press cursor-pointer"
                      >
                        <Share2 className="w-3.5 h-3.5 text-[var(--accent)]" />
                        Inviter
                      </button>
                    </div>
                  </section>

                  {/* Flux dynamique des publications de l'athlète */}
                  <section ref={myPostsSectionRef} className="space-y-3">
                    <div className="flex items-center justify-between gap-2 px-1">
                      <h3 className="text-xs font-extrabold uppercase tracking-wider text-[var(--text-secondary)]">
                        Mes publications ({myOwnPosts.length})
                      </h3>
                      <button
                        type="button"
                        onClick={() => setSubTab('share')}
                        className="px-3 py-1.5 rounded-xl bg-[#4EE388] text-black text-[11px] font-black inline-flex items-center gap-1 repzy-press cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5 stroke-[2.8]" />
                        Publier
                      </button>
                    </div>

                    {myOwnPosts.length === 0 ? (
                      <div className="p-6 rounded-2xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-center space-y-3">
                        <p className="text-xs font-bold">
                          Aucune séance publiée sur ton profil pour le moment
                        </p>
                        <p className="text-xs text-[var(--text-secondary)]">
                          Partage ta dernière séance ou une Photo Finish avec tes
                          abonnés en 1 clic.
                        </p>
                        <button
                          type="button"
                          onClick={() => setSubTab('share')}
                          className="repzy-btn-primary px-4 py-2 text-xs inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <Plus className="w-4 h-4" />
                          Publier ma première séance
                        </button>
                      </div>
                    ) : (
                      <div className="space-y-3">
                        {myOwnPosts.map((post, idx) => (
                          <article
                            key={post.id}
                            className={`p-3.5 rounded-2xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] space-y-2.5 animate-repzy-enter stagger-${Math.min(5, idx + 1)}`}
                          >
                            {post.image_data && (
                              <div className="rounded-xl overflow-hidden border border-[var(--border-subtle)] bg-black">
                                <img
                                  src={post.image_data}
                                  alt={post.title}
                                  loading="lazy"
                                  className="w-full max-h-80 object-contain mx-auto block"
                                />
                              </div>
                            )}

                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <h4 className="text-sm font-extrabold truncate">
                                  {post.title}
                                </h4>
                                <p className="text-[10px] text-[var(--text-muted)] tabular-nums">
                                  {(post.created_at ?? '').slice(0, 10)}
                                </p>
                              </div>
                              <div className="flex items-center gap-1.5 shrink-0">
                                {post.metrics_json?.verified && (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#4EE388]/15 border border-[#4EE388]/50 text-[10px] font-black text-[#4EE388]">
                                    <ShieldCheck className="w-3 h-3" />
                                    Vérifié
                                  </span>
                                )}
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[var(--bg-main)] border border-[var(--border-subtle)] text-[10px] font-bold text-[var(--accent)]">
                                  {post.post_type === 'cardio' ? (
                                    <Activity className="w-3 h-3" />
                                  ) : (
                                    <Dumbbell className="w-3 h-3" />
                                  )}
                                  {post.post_type === 'cardio'
                                    ? 'Cardio'
                                    : post.post_type === 'workout'
                                      ? 'Muscu'
                                      : post.post_type === 'file'
                                        ? 'Fichier'
                                        : 'Note'}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => void handleDeleteOwnPost(post)}
                                  aria-label="Supprimer cette publication"
                                  title="Supprimer cette publication"
                                  className="w-7 h-7 rounded-lg bg-[var(--bg-main)] border border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[var(--danger)] hover:border-[var(--danger)]/50 flex items-center justify-center repzy-press cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>

                            {post.summary && (
                              <p className="text-xs font-semibold text-[var(--accent)] tabular-nums">
                                {post.summary}
                              </p>
                            )}
                            {post.note && (
                              <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                                {post.note}
                              </p>
                            )}

                            <div className="flex items-center justify-between gap-2 pt-2 border-t border-[var(--border-subtle)]">
                              <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[var(--accent)] tabular-nums">
                                <Flame className="w-3.5 h-3.5 fill-current" />
                                {post.respect_count ?? 0} Respect
                              </span>

                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => void handleShareExternalPost(post)}
                                  aria-label="Partager"
                                  className="px-2.5 py-1.5 rounded-xl bg-[var(--bg-main)] border border-[var(--border-subtle)] text-xs text-[var(--text-secondary)] hover:text-[var(--accent)] repzy-press cursor-pointer"
                                >
                                  <Share2 className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void handleDeleteOwnPost(post)}
                                  aria-label="Supprimer ma publication"
                                  className="px-2.5 py-1.5 rounded-xl bg-[var(--bg-main)] border border-[var(--border-subtle)] text-xs text-[var(--danger)] inline-flex items-center gap-1 repzy-press cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                          </article>
                        ))}
                      </div>
                    )}
                  </section>

                  {/* Galerie hors-ligne si l'utilisateur a des Photos Finish sauvegardées localement */}
                  {myPhotoPosts.length > 0 && (
                    <section className="space-y-2.5">
                      <h3 className="text-xs font-extrabold uppercase tracking-wider text-[var(--text-secondary)] px-1">
                        Galerie Photo Finish ({myPhotoPosts.length})
                      </h3>
                      <div className="grid grid-cols-2 gap-2.5">
                        {myPhotoPosts.map((p) => (
                          <div
                            key={p.key}
                            className="rounded-2xl overflow-hidden bg-[var(--bg-elevated)] border border-[var(--border-subtle)]"
                          >
                            <img
                              src={p.imageDataUrl}
                              alt={p.title}
                              loading="lazy"
                              className="w-full h-40 object-cover"
                            />
                            <div className="p-2">
                              <p className="text-[11px] font-bold truncate">
                                {p.title}
                              </p>
                              <p className="text-[10px] text-[var(--text-muted)] tabular-nums">
                                {p.dateISO}
                              </p>
                            </div>
                          </div>
                        ))}
                      </div>
                    </section>
                  )}
                </>
              )}

              {/* Zone dangereuse discrète tout en bas de Mon Profil : Suppression définitive sécurisée par Code PIN */}
              <div className="pt-4 border-t border-[var(--border-subtle)] flex justify-center">
                <button
                  type="button"
                  onClick={() => {
                    setDeletePinDigits(['', '', '', '']);
                    setDeletePinError(null);
                    setDeleteAccountOpen(true);
                    window.setTimeout(() => {
                      deletePinRefs.current[0]?.focus();
                    }, 60);
                  }}
                  className="px-4 py-2.5 rounded-xl text-xs font-bold text-[var(--danger)] hover:bg-[var(--danger)]/10 border border-transparent hover:border-[var(--danger)]/35 inline-flex items-center gap-1.5 transition cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Supprimer mon compte
                </button>
              </div>
            </div>
          )}
        </div>
      </main>

      {/* ================================================================
       * VUE DÉDIÉE : PAGE PROFIL PUBLIQUE COMPLÈTE D'UN ATHLÈTE
       * ================================================================ */}
      {selectedAthlete && (
        <div className="fixed inset-0 z-[55] flex flex-col w-full h-dvh overflow-hidden bg-[var(--bg-main)] text-[var(--text-primary)] animate-repzy-enter">
          <header className="shrink-0 z-30 border-b border-[var(--border-subtle)] bg-[var(--bg-main)] pt-[max(0.75rem,env(safe-area-inset-top))]">
            <div className="max-w-2xl mx-auto px-4 h-12 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setSelectedAthlete(null)}
                className="inline-flex items-center gap-1.5 min-h-10 px-2.5 rounded-xl bg-[var(--bg-card)] border border-[var(--border-subtle)] text-xs font-bold hover:border-[var(--accent)] transition cursor-pointer shrink-0"
              >
                <ArrowLeft className="w-4 h-4 text-[var(--accent)]" />
                Retour
              </button>

              <div className="text-center min-w-0">
                <h1 className="text-sm font-extrabold truncate">
                  {selectedAthlete.first_name} {selectedAthlete.last_name}
                </h1>
                <p className="text-[10px] font-bold text-[#4EE388] truncate">
                  {formatDisplayHandle(selectedAthlete.handle)}
                </p>
              </div>

              <div className="w-16 shrink-0" aria-hidden="true" />
            </div>
          </header>

          <main className="flex-1 overflow-y-auto overflow-x-hidden overscroll-y-contain pb-[max(2rem,env(safe-area-inset-bottom))]">
            <div className="max-w-2xl w-full mx-auto px-4 pt-4 space-y-4">
              <section className="repzy-card p-5 space-y-4">
                <div className="flex items-start gap-4">
                  <AthleteAvatar
                    firstName={selectedAthlete.first_name}
                    lastName={selectedAthlete.last_name}
                    avatarData={selectedAthlete.avatar_data}
                    sizeClass="w-20 h-20 text-xl"
                  />
                  <div className="min-w-0 flex-1 space-y-1">
                    <h2 className="text-lg font-black truncate leading-tight">
                      {selectedAthlete.first_name} {selectedAthlete.last_name}
                    </h2>
                    <p className="text-xs font-extrabold text-[#4EE388] truncate">
                      {formatDisplayHandle(selectedAthlete.handle)}
                    </p>
                    <p className="text-[11px] text-[var(--text-secondary)] tabular-nums">
                      {selectedAthlete.morphology} · Score{' '}
                      <strong className="text-[#4EE388]">
                        {selectedAthlete.weekly_score}/100
                      </strong>{' '}
                      · {Number(selectedAthlete.total_km).toFixed(1)} km
                    </p>
                    {selectedAthlete.bio && (
                      <p className="text-xs text-[var(--text-primary)] leading-relaxed pt-1">
                        {selectedAthlete.bio}
                      </p>
                    )}
                  </div>
                </div>

                {/* 3 compteurs publics : Séances publiées, Abonnés, Abonnements */}
                <div className="grid grid-cols-3 gap-2 text-center tabular-nums">
                  <div className="p-3 rounded-2xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)]">
                    <p className="text-lg font-black">
                      {selectedAthletePosts.length}
                    </p>
                    <p className="text-[11px] font-semibold text-[var(--text-secondary)]">
                      Séances publiées
                    </p>
                  </div>
                  <div className="p-3 rounded-2xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)]">
                    <p className="text-lg font-black text-[#4EE388]">
                      {selectedAthleteCounts.followersCount}
                    </p>
                    <p className="text-[11px] font-semibold text-[var(--text-secondary)]">
                      Abonnés
                    </p>
                  </div>
                  <div className="p-3 rounded-2xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)]">
                    <p className="text-lg font-black">
                      {selectedAthleteCounts.followingCount}
                    </p>
                    <p className="text-[11px] font-semibold text-[var(--text-secondary)]">
                      Abonnements
                    </p>
                  </div>
                </div>

                {/* Boutons principaux : S'abonner + Défier en 1v1 */}
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => void handleToggleFollow(selectedAthlete)}
                    disabled={!onlineStatus.ready}
                    className={`min-h-11 rounded-xl text-xs font-extrabold inline-flex items-center justify-center gap-1.5 repzy-press cursor-pointer ${
                      justFollowedIds.has(selectedAthlete.id)
                        ? 'repzy-set-checked'
                        : ''
                    } ${
                      followingIds.has(selectedAthlete.id)
                        ? 'bg-[var(--bg-main)] border border-[#4EE388] text-[#4EE388]'
                        : 'bg-[#4EE388] text-black'
                    }`}
                  >
                    {followingIds.has(selectedAthlete.id) ? (
                      <>
                        <Check className="w-4 h-4 stroke-[2.8]" />
                        Abonné ✓
                      </>
                    ) : (
                      <>
                        <UserPlus className="w-4 h-4" />
                        S’abonner
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => setDuelTargetAthlete(selectedAthlete)}
                    className="min-h-11 rounded-xl bg-[var(--bg-elevated)] border border-[#4EE388]/60 hover:border-[#4EE388] text-xs font-extrabold text-[#4EE388] inline-flex items-center justify-center gap-1.5 repzy-press cursor-pointer"
                  >
                    <Swords className="w-4 h-4" />
                    Défier en 1v1
                  </button>
                </div>
              </section>

              {/* Publications complètes de cet athlète */}
              <section className="space-y-3">
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-[var(--text-secondary)] px-1">
                  Publications ({selectedAthletePosts.length})
                </h3>
                {loadingAthletePosts ? (
                  <p className="text-xs text-[var(--text-muted)] text-center py-6">
                    Chargement des séances…
                  </p>
                ) : selectedAthletePosts.length === 0 ? (
                  <p className="text-xs text-[var(--text-muted)] text-center py-6 bg-[var(--bg-elevated)] rounded-2xl border border-[var(--border-subtle)]">
                    Aucune publication partagée pour le moment.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {selectedAthletePosts.map((post) => {
                      const respected = respectedPostIds.has(post.id);
                      const postComments = commentsByPost[post.id] ?? [];
                      const commentsOpen = openCommentsPostIds.has(post.id);
                      return (
                        <article
                          key={post.id}
                          className="p-4 rounded-2xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] space-y-2.5"
                        >
                          {post.image_data && (
                            <img
                              src={post.image_data}
                              alt={post.title}
                              loading="lazy"
                              className="w-full max-h-96 object-contain rounded-xl bg-black border border-[var(--border-subtle)]"
                            />
                          )}
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-sm font-extrabold truncate">
                              {post.title}
                            </p>
                            <div className="flex items-center gap-1.5 shrink-0">
                              {post.metrics_json?.verified && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#4EE388]/15 border border-[#4EE388]/50 text-[10px] font-black text-[#4EE388]">
                                  <ShieldCheck className="w-3 h-3" />
                                  Vérifié
                                </span>
                              )}
                              <span className="text-[10px] text-[var(--text-muted)] tabular-nums">
                                {(post.created_at ?? '').slice(0, 10)}
                              </span>
                            </div>
                          </div>
                          {post.summary && (
                            <p className="text-xs font-semibold text-[#4EE388] tabular-nums">
                              {post.summary}
                            </p>
                          )}
                          {post.note && (
                            <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                              {post.note}
                            </p>
                          )}

                          <div className="flex items-center gap-2 pt-2 border-t border-[var(--border-subtle)]">
                            <button
                              type="button"
                              onClick={() => void handleRespectPost(post)}
                              disabled={respected || !onlineStatus.ready}
                              className={`px-3 py-1.5 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 border repzy-press cursor-pointer ${
                                respected
                                  ? 'bg-[var(--accent-soft)] border-[var(--accent)] text-[var(--accent)]'
                                  : 'bg-[var(--bg-main)] border-[var(--border-subtle)] text-[var(--text-primary)]'
                              }`}
                            >
                              <Flame
                                className={`w-3.5 h-3.5 text-[var(--accent)] ${
                                  respected ? 'fill-current' : ''
                                }`}
                              />
                              Respect ({post.respect_count ?? 0})
                            </button>

                            <button
                              type="button"
                              onClick={() => handleToggleComments(post.id)}
                              className="px-3 py-1.5 rounded-xl bg-[var(--bg-main)] border border-[var(--border-subtle)] text-xs font-bold text-[var(--text-secondary)] inline-flex items-center gap-1.5 repzy-press cursor-pointer"
                            >
                              <MessageCircle className="w-3.5 h-3.5" />
                              Commenter ({postComments.length})
                            </button>
                          </div>

                          {commentsOpen && (
                            <div className="pt-2 border-t border-[var(--border-subtle)] space-y-2">
                              {postComments.map((cmt) => (
                                <div
                                  key={cmt.id}
                                  className="px-3 py-2 rounded-xl bg-[var(--bg-main)] border border-[var(--border-subtle)] text-xs"
                                >
                                  <span className="font-extrabold text-[#4EE388]">
                                    {formatDisplayHandle(cmt.author_handle)}
                                  </span>{' '}
                                  <span>{cmt.content}</span>
                                </div>
                              ))}
                              <form
                                onSubmit={(e) => {
                                  e.preventDefault();
                                  void handleSubmitComment(post.id);
                                }}
                                className="flex items-center gap-2"
                              >
                                <input
                                  type="text"
                                  maxLength={240}
                                  value={commentDrafts[post.id] ?? ''}
                                  onChange={(e) =>
                                    setCommentDrafts((prev) => ({
                                      ...prev,
                                      [post.id]: e.target.value,
                                    }))
                                  }
                                  placeholder="Envoie un encouragement…"
                                  className="repzy-input text-sm py-2 min-h-10 flex-1"
                                />
                                <button
                                  type="submit"
                                  disabled={
                                    !(commentDrafts[post.id] ?? '').trim() ||
                                    sendingCommentPostId === post.id
                                  }
                                  className="w-10 h-10 rounded-xl bg-[#4EE388] text-black flex items-center justify-center shrink-0 cursor-pointer disabled:opacity-40"
                                >
                                  <Send className="w-4 h-4" />
                                </button>
                              </form>
                            </div>
                          )}
                        </article>
                      );
                    })}
                  </div>
                )}
              </section>
            </div>
          </main>
        </div>
      )}

      {/* ================================================================
       * MODAL : LANCER UN DÉFI 1V1 DE LA SEMAINE
       * ================================================================ */}
      {duelTargetAthlete && (
        <div
          className="fixed inset-0 z-[70] bg-black/85 flex items-center justify-center p-4"
          onClick={() => setDuelTargetAthlete(null)}
        >
          <div
            className="w-full max-w-sm rounded-3xl bg-[#080808] border border-[#4EE388]/50 p-5 space-y-4 shadow-2xl animate-repzy-enter"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="space-y-0.5">
                <h2 className="text-base font-black text-white flex items-center gap-2">
                  <Swords className="w-4 h-4 text-[#4EE388]" />
                  Défier en 1v1
                </h2>
                <p className="text-xs text-[#A1A1AA]">
                  Choisis le défi de la semaine contre{' '}
                  <strong className="text-[#4EE388]">
                    {formatDisplayHandle(duelTargetAthlete.handle)}
                  </strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDuelTargetAthlete(null)}
                aria-label="Fermer"
                className="w-8 h-8 rounded-xl bg-[#121212] border border-[#1C1C1C] flex items-center justify-center text-[#A1A1AA] hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2.5">
              <button
                type="button"
                disabled={creatingDuel}
                onClick={() =>
                  void handleCreateDuel(duelTargetAthlete, 'weekly_score')
                }
                className="w-full p-3.5 rounded-2xl bg-[#121212] border border-[#1C1C1C] hover:border-[#4EE388] text-left space-y-1 repzy-press cursor-pointer disabled:opacity-50"
              >
                <p className="text-xs font-extrabold text-white flex items-center gap-1.5">
                  <Trophy className="w-3.5 h-3.5 text-[#4EE388]" />
                  Meilleur score REPZY d’ici dimanche
                </p>
                <p className="text-[11px] text-[#A1A1AA]">
                  Compare votre score hebdomadaire sur 100 en temps réel.
                </p>
              </button>

              <button
                type="button"
                disabled={creatingDuel}
                onClick={() =>
                  void handleCreateDuel(duelTargetAthlete, 'total_workouts')
                }
                className="w-full p-3.5 rounded-2xl bg-[#121212] border border-[#1C1C1C] hover:border-[#4EE388] text-left space-y-1 repzy-press cursor-pointer disabled:opacity-50"
              >
                <p className="text-xs font-extrabold text-white flex items-center gap-1.5">
                  <Dumbbell className="w-3.5 h-3.5 text-[#4EE388]" />
                  Plus de séances cette semaine
                </p>
                <p className="text-[11px] text-[#A1A1AA]">
                  Celui qui valide le plus d’entraînements remporte le duel.
                </p>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================
       * MODAL : MODIFIER LE PROFIL (À LA DEMANDE DEPUIS ÉTAT 2)
       * ================================================================ */}
      <dialog
        ref={editProfileDialogRef}
        aria-labelledby="edit-profile-dialog-title"
        onClose={() => setEditProfileOpen(false)}
        onClick={(e) => {
          const dialog = editProfileDialogRef.current;
          if (!dialog || e.target !== dialog) return;
          const r = dialog.getBoundingClientRect();
          const inside =
            e.clientX >= r.left &&
            e.clientX <= r.right &&
            e.clientY >= r.top &&
            e.clientY <= r.bottom;
          if (!inside) setEditProfileOpen(false);
        }}
        {...({ closedby: 'any' } as Record<string, unknown>)}
        className="m-auto w-[calc(100%-2rem)] max-w-md bg-transparent p-0 border-0 text-[var(--text-primary)] outline-none"
      >
        {editProfileOpen && (
          <form
            onSubmit={handleSaveSocialProfile}
            className="rounded-3xl bg-[#080808] border border-[var(--border-subtle)] p-5 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between gap-2">
              <h1
                id="edit-profile-dialog-title"
                className="text-base font-black text-white"
              >
                Modifier le profil
              </h1>
              <button
                type="button"
                onClick={() => setEditProfileOpen(false)}
                aria-label="Fermer"
                className="w-9 h-9 rounded-xl bg-[#121212] border border-[#1C1C1C] flex items-center justify-center text-[#A1A1AA] hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex items-center gap-3.5">
              <AthleteAvatar
                firstName={firstName}
                lastName={lastName}
                avatarData={avatarDraft}
                sizeClass="w-16 h-16 text-lg"
              />
              <div className="flex flex-wrap items-center gap-2">
                <label className="px-3 py-1.5 rounded-xl bg-[#121212] border border-[#1C1C1C] hover:border-[#4EE388] text-xs font-bold text-white inline-flex items-center gap-1.5 cursor-pointer">
                  <Camera className="w-3.5 h-3.5 text-[#4EE388]" />
                  Recadrer / Changer
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => void handleAvatarUpload(e, false)}
                    className="hidden"
                  />
                </label>
                {avatarDraft && (
                  <button
                    type="button"
                    onClick={() => setAvatarDraft(null)}
                    className="px-2 py-1.5 rounded-lg text-[11px] font-bold text-[var(--danger)] inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Retirer
                  </button>
                )}
              </div>
            </div>

            <div>
              <label
                htmlFor="edit-profile-handle"
                className="block text-xs font-semibold text-[#A1A1AA] mb-1.5"
              >
                Mon @pseudo unique
              </label>
              <input
                id="edit-profile-handle"
                type="text"
                required
                value={handleDraft}
                onChange={(e) => {
                  setHandleError(null);
                  setProfileSaveError(null);
                  setHandleDraft(e.target.value);
                }}
                placeholder="@monpseudo"
                className="repzy-input text-base"
              />
              <div className="flex items-center justify-between gap-2 mt-1 text-[11px]">
                <span className="text-[#71717A]">
                  Aperçu :{' '}
                  <strong className="text-[#4EE388]">
                    {formatCustomHandle(handleDraft) || '@...'}
                  </strong>
                </span>
                {handleAvailability === 'checking' && (
                  <span className="text-[#A1A1AA]">Vérification…</span>
                )}
                {handleAvailability === 'available' && (
                  <span className="text-[#4EE388] font-bold">✓ Disponible</span>
                )}
                {handleAvailability === 'taken' && (
                  <span className="text-[var(--danger)] font-bold">
                    ✗ Déjà pris
                  </span>
                )}
              </div>
              {handleError && (
                <p className="text-xs font-semibold text-[var(--danger)] mt-1">
                  {handleError}
                </p>
              )}
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label
                  htmlFor="edit-profile-bio"
                  className="text-xs font-semibold text-[#A1A1AA]"
                >
                  Bio / Objectif sportif
                </label>
                <span className="text-[10px] text-[#71717A] tabular-nums">
                  {bioDraft.length}/160
                </span>
              </div>
              <textarea
                id="edit-profile-bio"
                rows={3}
                maxLength={160}
                placeholder="ex. Objectif 10 km sous 45 min & prise de masse propre"
                value={bioDraft}
                onChange={(e) => setBioDraft(e.target.value)}
                className="repzy-input text-base min-h-20"
              />
            </div>

            {profileSaveError && (
              <div className="p-3 rounded-xl bg-[var(--danger)]/10 border border-[var(--danger)]/40 text-xs font-semibold text-[var(--danger)]">
                {profileSaveError}
              </div>
            )}

            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => setEditProfileOpen(false)}
                className="flex-1 min-h-11 rounded-xl bg-[#121212] border border-[#1C1C1C] text-xs font-bold text-white cursor-pointer"
              >
                Annuler
              </button>
              <button
                type="submit"
                disabled={savingProfile || handleAvailability === 'taken'}
                className="flex-1 min-h-11 rounded-xl bg-[#4EE388] text-black text-xs font-black inline-flex items-center justify-center gap-1.5 repzy-press cursor-pointer disabled:opacity-50"
              >
                <Save className="w-4 h-4" />
                {savingProfile ? 'Enregistrement…' : 'Enregistrer'}
              </button>
            </div>
          </form>
        )}
      </dialog>

      {/* ================================================================
       * MODAL : LISTE ABONNÉS / ABONNEMENTS (COMPTEURS CLIQUABLES)
       * ================================================================ */}
      <dialog
        ref={connectionsDialogRef}
        aria-labelledby="connections-dialog-title"
        onClose={() => setConnectionsModalTab(null)}
        onClick={(e) => {
          const dialog = connectionsDialogRef.current;
          if (!dialog || e.target !== dialog) return;
          const r = dialog.getBoundingClientRect();
          const inside =
            e.clientX >= r.left &&
            e.clientX <= r.right &&
            e.clientY >= r.top &&
            e.clientY <= r.bottom;
          if (!inside) setConnectionsModalTab(null);
        }}
        {...({ closedby: 'any' } as Record<string, unknown>)}
        className="m-auto w-[calc(100%-2rem)] max-w-md bg-transparent p-0 border-0 text-[var(--text-primary)] outline-none"
      >
        {connectionsModalTab && (
          <div className="rounded-3xl bg-[#080808] border border-[var(--border-subtle)] p-5 space-y-4 max-h-[80dvh] flex flex-col shadow-2xl">
            <div className="flex items-center justify-between gap-2 shrink-0">
              <h1
                id="connections-dialog-title"
                className="text-base font-black text-white"
              >
                {connectionsModalTab === 'followers'
                  ? `Abonnés (${followers.length})`
                  : `Abonnements (${following.length})`}
              </h1>
              <button
                type="button"
                onClick={() => setConnectionsModalTab(null)}
                aria-label="Fermer"
                className="w-9 h-9 rounded-xl bg-[#121212] border border-[#1C1C1C] flex items-center justify-center text-[#A1A1AA] hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 p-1 rounded-xl bg-[#121212] border border-[#1C1C1C] shrink-0">
              <button
                type="button"
                onClick={() => setConnectionsModalTab('followers')}
                className={`min-h-9 rounded-lg text-xs font-extrabold cursor-pointer ${
                  connectionsModalTab === 'followers'
                    ? 'bg-[#080808] text-[#4EE388]'
                    : 'text-[#A1A1AA]'
                }`}
              >
                Abonnés ({followers.length})
              </button>
              <button
                type="button"
                onClick={() => setConnectionsModalTab('following')}
                className={`min-h-9 rounded-lg text-xs font-extrabold cursor-pointer ${
                  connectionsModalTab === 'following'
                    ? 'bg-[#080808] text-[#4EE388]'
                    : 'text-[#A1A1AA]'
                }`}
              >
                Abonnements ({following.length})
              </button>
            </div>

            <div className="overflow-y-auto space-y-2 pr-0.5">
              {(connectionsModalTab === 'followers' ? followers : following)
                .length === 0 ? (
                <p className="text-xs text-[#A1A1AA] text-center py-6">
                  {connectionsModalTab === 'followers'
                    ? 'Aucun abonné pour le moment.'
                    : 'Tu ne suis encore aucun athlète.'}
                </p>
              ) : (
                (connectionsModalTab === 'followers'
                  ? followers
                  : following
                ).map((athlete) => {
                  const isFollowing = followingIds.has(athlete.id);
                  return (
                    <div
                      key={athlete.id}
                      className="p-3 rounded-2xl bg-[#121212] border border-[#1C1C1C] flex items-center justify-between gap-2"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setConnectionsModalTab(null);
                          void handleOpenAthleteProfile(athlete);
                        }}
                        className="flex items-center gap-2.5 min-w-0 text-left flex-1 cursor-pointer"
                      >
                        <AthleteAvatar
                          firstName={athlete.first_name}
                          lastName={athlete.last_name}
                          avatarData={athlete.avatar_data}
                          sizeClass="w-9 h-9 text-[11px]"
                        />
                        <div className="min-w-0">
                          <p className="text-xs font-extrabold text-white truncate">
                            {athlete.first_name} {athlete.last_name}
                          </p>
                          <p className="text-[11px] text-[#A1A1AA] truncate">
                            <span className="text-[#4EE388]">
                              {formatDisplayHandle(athlete.handle)}
                            </span>{' '}
                            · {athlete.weekly_score}/100
                          </p>
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => void handleToggleFollow(athlete)}
                        className={`min-h-9 px-3 rounded-xl text-[11px] font-extrabold shrink-0 repzy-press cursor-pointer ${
                          isFollowing
                            ? 'bg-[#080808] border border-[#4EE388] text-[#4EE388]'
                            : 'bg-[#4EE388] text-black'
                        }`}
                      >
                        {isFollowing ? 'Abonné ✓' : 'S’abonner'}
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}
      </dialog>

      {/* ================================================================
       * MODAL : SUPPRESSION DÉFINITIVE DU COMPTE SÉCURISÉE PAR CODE PIN
       * ================================================================ */}
      {deleteAccountOpen && (
        <div
          className="fixed inset-0 z-[75] bg-black/85 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => {
            if (!deletingAccount) setDeleteAccountOpen(false);
          }}
        >
          <form
            onSubmit={handleConfirmDeleteAccount}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-3xl bg-[#080808] border border-[var(--danger)]/60 p-5 space-y-4 shadow-2xl animate-repzy-enter"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="space-y-1">
                <h2 className="text-base font-black text-[var(--danger)] flex items-center gap-2">
                  <ShieldAlert className="w-4 h-4 shrink-0" />
                  Supprimer mon compte
                </h2>
                <p className="text-xs text-[#A1A1AA] leading-relaxed">
                  Cette action est définitive. Ton profil, tes publications, tes
                  abonnements, tes duels et ton score seront définitivement
                  effacés.
                </p>
              </div>
              <button
                type="button"
                disabled={deletingAccount}
                onClick={() => setDeleteAccountOpen(false)}
                aria-label="Annuler"
                className="w-8 h-8 rounded-xl bg-[#121212] border border-[#1C1C1C] flex items-center justify-center text-[#A1A1AA] hover:text-white cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2">
              <label
                htmlFor="delete-account-pin-0"
                className="block text-xs font-bold text-white text-center"
              >
                Entre ton code PIN à 4 chiffres pour confirmer
              </label>

              <div className="flex items-center justify-center gap-3 tabular-nums">
                {[0, 1, 2, 3].map((idx) => {
                  const digit = deletePinDigits[idx];
                  const filled = digit.length === 1;
                  return (
                    <input
                      key={idx}
                      ref={(el) => {
                        deletePinRefs.current[idx] = el;
                      }}
                      id={`delete-account-pin-${idx}`}
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      maxLength={1}
                      autoComplete="off"
                      aria-label={`Chiffre ${idx + 1} du code PIN de suppression`}
                      value={digit}
                      onChange={(e) =>
                        handleDeletePinChange(idx, e.target.value)
                      }
                      onKeyDown={(e) => handleDeletePinKeyDown(idx, e)}
                      onPaste={handleDeletePinPaste}
                      onFocus={(e) => e.currentTarget.select()}
                      className={`w-13 h-13 rounded-2xl bg-[#000000] text-center text-xl font-black text-white transition-all outline-none border-2 focus:border-[#4EE388] focus:ring-2 focus:ring-[#4EE388]/30 ${
                        filled
                          ? 'border-[#4EE388]/80 text-[#4EE388]'
                          : 'border-[#1C1C1C]'
                      }`}
                    />
                  );
                })}
              </div>

              {deletePinError && (
                <p
                  role="alert"
                  className="text-xs font-semibold text-[var(--danger)] text-center pt-1"
                >
                  {deletePinError}
                </p>
              )}
            </div>

            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                disabled={deletingAccount}
                onClick={() => setDeleteAccountOpen(false)}
                className="flex-1 min-h-11 rounded-xl bg-[#121212] border border-[#1C1C1C] text-xs font-bold text-white cursor-pointer disabled:opacity-50"
              >
                Annuler
              </button>
              <button
                type="submit"
                disabled={deletingAccount || deletePinDigits.join('').length !== 4}
                className="flex-1 min-h-11 rounded-xl bg-[var(--danger)] text-white text-xs font-black inline-flex items-center justify-center gap-1.5 repzy-press cursor-pointer disabled:opacity-45"
              >
                <Trash2 className="w-3.5 h-3.5" />
                {deletingAccount ? 'Suppression…' : 'Confirmer'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ================================================================
       * MODAL : ROGNAGE CIRCULAIRE INTERACTIF DE LA PHOTO DE PROFIL
       * ================================================================ */}
      <AvatarCropperModal
        imageSrc={cropperSource}
        onConfirm={(cropped) => void handleCropConfirm(cropped)}
        onCancel={() => {
          setCropperSource(null);
          setCropperAutoSave(false);
        }}
      />
    </div>
  );
};
