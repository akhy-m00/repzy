import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  ArrowLeft,
  Bell,
  Camera,
  Check,
  Download,
  Dumbbell,
  Flame,
  Paperclip,
  RefreshCw,
  Save,
  Search,
  Send,
  Share2,
  Trash2,
  Trophy,
  User,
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
  getOnlineSocialStatus,
  resolveAthleteNames,
  resolveAthleteOnlineId,
  socialOnlineService,
  type OnlineAthlete,
  type SharedPostMetrics,
  type SharedPostRecord,
  type SharedPostType,
  type SocialNotificationItem,
} from '../services/socialOnlineService';
import { ActivityPhotoComposer } from './ActivityPhotoComposer';

export interface ShareDraftPayload {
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
  onClearPrefillShare?: () => void;
  onSaveProfile?: (next: ProfilUtilisateur) => Promise<void>;
  onNotificationsChanged?: (count: number) => void;
  onClose: () => void;
  onNotify?: (msg: string) => void;
}

async function compressAvatarFile(file: File): Promise<string> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Lecture impossible'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Image invalide'));
    el.src = dataUrl;
  });

  const size = 320;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return dataUrl;

  const minSide = Math.min(img.naturalWidth, img.naturalHeight);
  const sx = (img.naturalWidth - minSide) / 2;
  const sy = (img.naturalHeight - minSide) / 2;
  ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
  for (const q of [0.8, 0.65, 0.5]) {
    const out = canvas.toDataURL('image/jpeg', q);
    if (out.length <= 150_000) return out;
  }
  return canvas.toDataURL('image/jpeg', 0.4);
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
  onClearPrefillShare,
  onSaveProfile,
  onNotificationsChanged,
  onClose,
  onNotify,
}) => {
  const [subTab, setSubTab] = useState<PartnersTab>(() =>
    prefillShare ? 'share' : initialTab ?? 'feed'
  );
  const [onlineStatus, setOnlineStatus] = useState(() =>
    getOnlineSocialStatus()
  );

  const [loading, setLoading] = useState(false);
  const [errorNotice, setErrorNotice] = useState<string | null>(null);

  // Données cloud (isolées)
  const [following, setFollowing] = useState<OnlineAthlete[]>([]);
  const [followers, setFollowers] = useState<OnlineAthlete[]>([]);
  const [followingIds, setFollowingIds] = useState<Set<string>>(new Set());
  const [feedPosts, setFeedPosts] = useState<SharedPostRecord[]>([]);
  const [respectedPostIds, setRespectedPostIds] = useState<Set<string>>(
    new Set()
  );
  const [notifications, setNotifications] = useState<SocialNotificationItem[]>(
    []
  );

  // Recherche potes
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<OnlineAthlete[]>([]);
  const [searching, setSearching] = useState(false);

  // Fiche profil athlète (modal)
  const [selectedAthlete, setSelectedAthlete] = useState<OnlineAthlete | null>(
    null
  );
  const [selectedAthletePosts, setSelectedAthletePosts] = useState<
    SharedPostRecord[]
  >([]);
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

  // Édition "Mon Profil"
  const [handleDraft, setHandleDraft] = useState<string>(myHandle);
  const [bioDraft, setBioDraft] = useState<string>(profile.socialBio ?? '');
  const [avatarDraft, setAvatarDraft] = useState<string | null>(
    profile.avatarDataUrl ?? null
  );
  const [savingProfile, setSavingProfile] = useState(false);
  const [handleError, setHandleError] = useState<string | null>(null);

  useEffect(() => {
    setHandleDraft(myHandle);
  }, [myHandle]);

  useEffect(() => {
    setBioDraft(profile.socialBio ?? '');
    setAvatarDraft(profile.avatarDataUrl ?? null);
  }, [profile.socialBio, profile.avatarDataUrl]);

  // Index rapide des athlètes connus pour afficher les avatars dans le fil
  const knownAthletesById = useMemo(() => {
    const map = new Map<string, OnlineAthlete>();
    map.set(myAthlete.id, myAthlete);
    for (const a of following) map.set(a.id, a);
    for (const a of followers) map.set(a.id, a);
    for (const a of searchResults) map.set(a.id, a);
    return map;
  }, [myAthlete, following, followers, searchResults]);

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
      await socialOnlineService.syncMyAthleteProfile(myAthlete);
      const flushed = await socialOnlineService.flushPendingPosts(myId);
      const {
        following: loadedFollowing,
        followers: loadedFollowers,
        followingIds: ids,
      } = await socialOnlineService.getFollowingAndFollowers(myId);

      setFollowing(loadedFollowing);
      setFollowers(loadedFollowers);
      setFollowingIds(new Set(ids));

      const posts = await socialOnlineService.getFeedPosts([myId, ...ids]);
      setFeedPosts(posts);
      if (flushed.length > 0) {
        onNotify?.(
          `${flushed.length} publication${flushed.length > 1 ? 's' : ''} en attente synchronisée${flushed.length > 1 ? 's' : ''} !`
        );
      }

      const [initialAthletes, unreadNotifs] = await Promise.all([
        socialOnlineService.searchAthletes('', myId),
        socialOnlineService.fetchUnreadNotifications(myId),
      ]);
      setSearchResults(initialAthletes);
      setNotifications(unreadNotifs);
      onNotificationsChanged?.(unreadNotifs.length);
    } catch {
      setErrorNotice(
        'Synchronisation momentanément indisponible. Vérifie ta connexion et réessaie.'
      );
    } finally {
      setLoading(false);
    }
  }, [myAthlete, myId, onNotify, onNotificationsChanged]);

  useEffect(() => {
    if (onlineStatus.ready) {
      void syncAndLoadOnlineData();
    }
  }, [onlineStatus.ready, syncAndLoadOnlineData]);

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

  // Écoute temps réel des nouvelles publications & Photos Finish des potes suivis
  useEffect(() => {
    if (!onlineStatus.ready) return;
    const ids = [myId, ...Array.from(followingIds)];
    return socialOnlineService.subscribeToFeedPosts(ids, () => {
      void socialOnlineService
        .getFeedPosts(ids)
        .then((posts) => setFeedPosts(posts))
        .catch(() => {});
    });
  }, [onlineStatus.ready, myId, followingIds]);

  // Recherche instantanée de potes
  useEffect(() => {
    if (!onlineStatus.ready || subTab !== 'friends') return;
    let active = true;
    const timer = window.setTimeout(async () => {
      setSearching(true);
      try {
        const res = await socialOnlineService.searchAthletes(searchQuery, myId);
        if (active) setSearchResults(res);
      } catch {
        // Ignore transient search error
      } finally {
        if (active) setSearching(false);
      }
    }, 300);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [searchQuery, onlineStatus.ready, subTab, myId]);

  // Ouverture de la fiche profil d'un athlète
  const handleOpenAthleteProfile = async (athlete: OnlineAthlete) => {
    if (athlete.id === myId) {
      setSubTab('profile');
      return;
    }
    setSelectedAthlete(athlete);
    const localKnownPosts = feedPosts.filter((p) => p.author_id === athlete.id);
    setSelectedAthletePosts(localKnownPosts);
    if (!onlineStatus.ready) return;

    setLoadingAthletePosts(true);
    try {
      const remotePosts = await socialOnlineService.getPostsByAuthor(athlete.id);
      setSelectedAthletePosts(remotePosts);
    } catch {
      // Garde les publications déjà connues localement
    } finally {
      setLoadingAthletePosts(false);
    }
  };

  const handleToggleFollow = async (target: OnlineAthlete) => {
    if (!onlineStatus.ready) return;
    const isAlreadyFollowing = followingIds.has(target.id);
    try {
      const nextIds = new Set(followingIds);
      if (isAlreadyFollowing) {
        await socialOnlineService.unfollowAthlete(myId, target.id);
        nextIds.delete(target.id);
        setFollowingIds(nextIds);
        setFollowing((prev) => prev.filter((a) => a.id !== target.id));
      } else {
        await socialOnlineService.followAthlete(myId, target.id);
        nextIds.add(target.id);
        setFollowingIds(nextIds);
        setFollowing((prev) =>
          prev.some((a) => a.id === target.id) ? prev : [target, ...prev]
        );
        setNotifications((prev) =>
          prev.map((n) =>
            n.type === 'follow' && n.actor?.id === target.id
              ? { ...n, isFollowingBack: true }
              : n
          )
        );
      }

      // Recharge immédiatement le fil pour faire remonter les séances du pote suivi
      const updatedFeed = await socialOnlineService.getFeedPosts([
        myId,
        ...Array.from(nextIds),
      ]);
      setFeedPosts(updatedFeed);
    } catch {
      onNotify?.('Impossible de mettre à jour l’abonnement pour le moment.');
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
      const exList = Array.isArray(w.exercices) ? w.exercices : [];
      const setsCount = exList.reduce(
        (acc, ex) =>
          acc +
          (Array.isArray(ex?.series) ? ex.series : []).filter((s) => s?.validee)
            .length,
        0
      );
      const volKg = Number(w.volumeTotalKg) || 0;
      const durMin = Number(w.dureeMinutes) || 0;
      setPostType('workout');
      setPostTitle(w.programmeNom || 'Séance Musculation');
      setPostDateISO(w.dateISO || new Date().toISOString().slice(0, 10));
      setPostSummary(
        `${exList.length} exos · ${setsCount} séries · ${volKg.toLocaleString('fr-FR')} kg · ${durMin} min`
      );
      setPostMetrics({
        volumeKg: volKg,
        setsCount,
        exercisesCount: exList.length,
        durationLabel: `${durMin} min`,
        weeklyScore: myWeeklyScore.score,
        musclesWorked: w.musclesWorked,
      });
      return;
    }
    if (value.startsWith('c:')) {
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
      setShowPhotoStudio(false);
      setPostNote('');
      onClearPrefillShare?.();
      setSubTab('feed');
      onNotify?.('Photo Finish publiée sur REPZY !');
    }
  };

  const handleDeleteOwnPost = async (post: SharedPostRecord) => {
    if (post.author_id !== myId || !onlineStatus.ready) return;
    try {
      await socialOnlineService.deleteOwnPost(post.id, myId);
      setFeedPosts((prev) => prev.filter((p) => p.id !== post.id));
      onNotify?.('Publication supprimée.');
    } catch {
      onNotify?.('Impossible de supprimer cette publication pour le moment.');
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

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressAvatarFile(file);
      setAvatarDraft(compressed);
    } catch {
      onNotify?.('Impossible de charger cette photo de profil.');
    } finally {
      e.target.value = '';
    }
  };

  const handleSaveSocialProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setHandleError(null);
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
      };

      if (onSaveProfile) {
        await onSaveProfile(nextProfile);
      }

      if (onlineStatus.ready) {
        await socialOnlineService.syncMyAthleteProfile({
          ...myAthlete,
          handle: formatted,
          bio: nextProfile.socialBio ?? '',
          avatar_data: nextProfile.avatarDataUrl ?? null,
        });
      }

      setHandleDraft(formatted);
      onNotify?.(`Profil mis à jour (${formatted}) !`);
    } catch {
      onNotify?.('Impossible d’enregistrer les modifications.');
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
    const shareText = `Rejoins-moi sur REPZY pour suivre nos séances, nos km et notre score hebdo ! Ajoute-moi avec mon pseudo : ${myHandle}`;
    const shareUrl = 'https://repzy-rho.vercel.app/';

    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: 'REPZY — Rejoins-moi sur le suivi sportif',
          text: shareText,
          url: shareUrl,
        });
        return;
      } catch {
        // Fallback clipboard
      }
    }

    try {
      await navigator.clipboard.writeText(`${shareText} ${shareUrl}`);
      onNotify?.(`Lien d’invitation + ${myHandle} copiés !`);
    } catch {
      onNotify?.(`Partage ton pseudo : ${myHandle} sur ${shareUrl}`);
    }
  };

  // Classement hebdomadaire (Moi + mes abonnements, borné au Top 50)
  const leaderboard = useMemo(() => {
    const map = new Map<string, OnlineAthlete>();
    map.set(myAthlete.id, myAthlete);
    for (const f of following) {
      map.set(f.id, f);
    }
    return Array.from(map.values())
      .sort((a, b) => {
        if (b.weekly_score !== a.weekly_score) {
          return b.weekly_score - a.weekly_score;
        }
        if (b.total_workouts !== a.total_workouts) {
          return b.total_workouts - a.total_workouts;
        }
        return b.total_km - a.total_km;
      })
      .slice(0, 50);
  }, [myAthlete, following]);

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
           * ONGLET 1 : FIL & CLASSEMENT HEBDOMADAIRE
           * ================================================================ */}
          {subTab === 'feed' && (
            <div className="space-y-4">
              {/* Mini-classement hebdomadaire entre potes */}
              <section className="repzy-card p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-sm font-extrabold flex items-center gap-2">
                    <Trophy className="w-4 h-4 text-[var(--accent)]" />
                    Classement de la Semaine
                  </h2>
                  <span className="text-[11px] font-bold text-[var(--text-secondary)] tabular-nums">
                    Score / 100
                  </span>
                </div>

                <div className="space-y-2 tabular-nums">
                  {leaderboard.map((athlete, idx) => {
                    const isMe = athlete.id === myId;
                    return (
                      <button
                        key={athlete.id}
                        type="button"
                        onClick={() => void handleOpenAthleteProfile(athlete)}
                        className={`w-full text-left p-3 rounded-xl border flex items-center justify-between gap-2 repzy-press animate-repzy-enter stagger-${Math.min(5, idx + 1)} cursor-pointer ${
                          isMe
                            ? 'bg-[var(--accent-soft)] border-[var(--accent)]/45'
                            : 'bg-[var(--bg-elevated)] border-[var(--border-subtle)] hover:border-[var(--accent)]/50'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span
                            className={`w-7 h-7 rounded-lg text-xs font-black flex items-center justify-center shrink-0 ${
                              idx === 0
                                ? 'bg-[#4EE388] text-black'
                                : 'bg-[var(--bg-main)] text-[var(--text-secondary)] border border-[var(--border-subtle)]'
                            }`}
                          >
                            #{idx + 1}
                          </span>
                          <AthleteAvatar
                            firstName={athlete.first_name}
                            lastName={athlete.last_name}
                            avatarData={athlete.avatar_data}
                            sizeClass="w-8 h-8 text-[11px]"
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
                              {formatDisplayHandle(athlete.handle)} ·{' '}
                              {athlete.total_workouts} séances ·{' '}
                              {Number(athlete.total_km).toFixed(1)} km
                            </p>
                          </div>
                        </div>

                        <span className="text-base font-black text-[var(--accent)] shrink-0">
                          {athlete.weekly_score}
                          <span className="text-[10px] text-[var(--text-secondary)] font-bold">
                            /100
                          </span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* Fil d'actualité des potes */}
              <section className="space-y-3">
                <h2 className="text-xs font-extrabold uppercase tracking-wider text-[var(--text-secondary)] px-1">
                  Fil d’actualité ({feedPosts.length})
                </h2>

                {feedPosts.length === 0 ? (
                  <div className="p-5 rounded-2xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-center space-y-2">
                    <p className="text-xs font-bold">
                      Aucune séance partagée pour le moment
                    </p>
                    <p className="text-xs text-[var(--text-secondary)]">
                      Abonne-toi à tes potes dans « Potes » ou publie ta
                      première Photo Finish dans « Partager ».
                    </p>
                  </div>
                ) : (
                  feedPosts.map((post, postIdx) => {
                    const respected = respectedPostIds.has(post.id);
                    const author = knownAthletesById.get(post.author_id);
                    const authorNameSafe = post.author_name || 'Athlète REPZY';
                    const authorFirst =
                      author?.first_name ??
                      authorNameSafe.split(' ')[0] ??
                      'Athlète';
                    const authorLast =
                      author?.last_name ??
                      authorNameSafe.split(' ').slice(1).join(' ');

                    return (
                      <article
                        key={post.id}
                        className={`p-4 rounded-2xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] space-y-3 animate-repzy-enter stagger-${Math.min(5, postIdx + 1)}`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              if (author) {
                                void handleOpenAthleteProfile(author);
                              }
                            }}
                            className="flex items-center gap-2.5 min-w-0 text-left cursor-pointer"
                          >
                            <AthleteAvatar
                              firstName={authorFirst}
                              lastName={authorLast}
                              avatarData={author?.avatar_data}
                              sizeClass="w-9 h-9 text-[11px]"
                            />
                            <div className="min-w-0">
                              <p className="text-xs font-extrabold truncate">
                                {post.author_name}{' '}
                                <span className="text-[var(--accent)] font-semibold">
                                  {formatDisplayHandle(post.author_handle)}
                                </span>
                              </p>
                              <p className="text-[10px] text-[var(--text-muted)] tabular-nums">
                                {(post.created_at ?? '').slice(0, 10)}
                              </p>
                            </div>
                          </button>

                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[var(--bg-main)] border border-[var(--border-subtle)] text-[10px] font-bold text-[var(--accent)] shrink-0">
                            {post.post_type === 'cardio' ? (
                              <Activity className="w-3 h-3" />
                            ) : (
                              <Dumbbell className="w-3 h-3" />
                            )}
                            {post.post_type === 'cardio'
                              ? 'Cardio'
                              : post.post_type === 'workout'
                                ? 'Musculation'
                                : post.post_type === 'file'
                                  ? 'Fichier'
                                  : 'Note'}
                          </span>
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
                              onClick={() => void handleShareExternalPost(post)}
                              aria-label="Partager à l’extérieur"
                              className="px-2.5 py-1.5 rounded-xl bg-[var(--bg-main)] border border-[var(--border-subtle)] text-xs font-bold text-[var(--text-secondary)] hover:text-[var(--accent)] inline-flex items-center gap-1 repzy-press cursor-pointer"
                            >
                              <Share2 className="w-3.5 h-3.5" />
                            </button>

                            {post.author_id === myId && (
                              <button
                                type="button"
                                onClick={() => void handleDeleteOwnPost(post)}
                                aria-label="Supprimer ma publication"
                                className="px-2.5 py-1.5 rounded-xl bg-[var(--bg-main)] border border-[var(--border-subtle)] text-xs font-bold text-[var(--danger)] inline-flex items-center gap-1 repzy-press cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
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
                      </article>
                    );
                  })
                )}
              </section>
            </div>
          )}

          {/* ================================================================
           * ONGLET 2 : RECHERCHER & S'ABONNER (POTES)
           * ================================================================ */}
          {subTab === 'friends' && (
            <div className="space-y-4">
              {/* Barre de recherche instantanée (16px anti-zoom iOS) */}
              <div className="relative">
                <Search className="w-4 h-4 text-[var(--text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Rechercher par Prénom, Nom ou @pseudo"
                  aria-label="Rechercher un partenaire REPZY"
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

              {/* Résultats de recherche */}
              <section className="space-y-2">
                <p className="text-[11px] font-extrabold uppercase tracking-wider text-[var(--text-secondary)]">
                  {searching
                    ? 'Recherche…'
                    : `Athlètes REPZY (${searchResults.length})`}
                </p>

                {searchResults.length === 0 ? (
                  <div className="p-4 rounded-2xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-xs text-[var(--text-secondary)] text-center">
                    {onlineStatus.ready
                      ? 'Aucun athlète trouvé. Invite tes potes avec le bouton ci-dessous !'
                      : 'Connecte-toi à internet pour rechercher des athlètes REPZY.'}
                  </div>
                ) : (
                  searchResults.map((athlete) => {
                    const isFollowing = followingIds.has(athlete.id);
                    return (
                      <div
                        key={athlete.id}
                        className="p-3.5 rounded-2xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] flex items-center justify-between gap-2.5"
                      >
                        <button
                          type="button"
                          onClick={() => void handleOpenAthleteProfile(athlete)}
                          className="flex items-center gap-2.5 min-w-0 text-left flex-1 cursor-pointer"
                        >
                          <AthleteAvatar
                            firstName={athlete.first_name}
                            lastName={athlete.last_name}
                            avatarData={athlete.avatar_data}
                            sizeClass="w-10 h-10 text-xs"
                          />
                          <div className="min-w-0">
                            <p className="text-sm font-extrabold truncate">
                              {athlete.first_name} {athlete.last_name}
                            </p>
                            <p className="text-[11px] text-[var(--text-secondary)] truncate tabular-nums">
                              <span className="text-[var(--accent)] font-semibold">
                                {formatDisplayHandle(athlete.handle)}
                              </span>{' '}
                              · {athlete.morphology} · Score{' '}
                              <strong>{athlete.weekly_score}/100</strong>
                            </p>
                          </div>
                        </button>

                        <button
                          type="button"
                          onClick={() => void handleToggleFollow(athlete)}
                          className={`min-h-10 px-3.5 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 shrink-0 transition cursor-pointer ${
                            isFollowing
                              ? 'bg-[var(--bg-main)] border border-[var(--accent)] text-[var(--accent)]'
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
                    );
                  })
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
           * ONGLET 4 : MON PROFIL ATHLÈTE (@PSEUDO, AVATAR, BIO & GALERIE)
           * ================================================================ */}
          {subTab === 'profile' && (
            <div className="space-y-4">
              <form
                onSubmit={handleSaveSocialProfile}
                className="repzy-card p-4 space-y-4"
              >
                <div className="flex items-center gap-3.5">
                  <AthleteAvatar
                    firstName={firstName}
                    lastName={lastName}
                    avatarData={avatarDraft}
                    sizeClass="w-16 h-16 text-lg"
                  />
                  <div className="min-w-0 flex-1 space-y-1">
                    <h2 className="text-base font-black truncate">{fullName}</h2>
                    <p className="text-xs font-bold text-[var(--accent)] truncate">
                      {myHandle} · {profile.morphologie}
                    </p>
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <label className="px-2.5 py-1.5 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer hover:border-[var(--accent)] transition">
                        <Camera className="w-3.5 h-3.5 text-[var(--accent)]" />
                        Photo de profil
                        <input
                          type="file"
                          accept="image/*"
                          onChange={handleAvatarUpload}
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

                {/* Statistiques rapides de mon profil */}
                <div className="grid grid-cols-4 gap-2 text-center tabular-nums">
                  <div className="p-2.5 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)]">
                    <p className="text-sm font-black text-[var(--accent)]">
                      {myWeeklyScore.score}
                    </p>
                    <p className="text-[10px] text-[var(--text-secondary)]">
                      Score/100
                    </p>
                  </div>
                  <div className="p-2.5 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)]">
                    <p className="text-sm font-black">
                      {safeWorkouts.length + safeCardioSessions.length}
                    </p>
                    <p className="text-[10px] text-[var(--text-secondary)]">
                      Séances
                    </p>
                  </div>
                  <div className="p-2.5 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)]">
                    <p className="text-sm font-black">{myTotalKm.toFixed(1)}</p>
                    <p className="text-[10px] text-[var(--text-secondary)]">
                      Km
                    </p>
                  </div>
                  <div className="p-2.5 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)]">
                    <p className="text-sm font-black">{followers.length}</p>
                    <p className="text-[10px] text-[var(--text-secondary)]">
                      Abonnés
                    </p>
                  </div>
                </div>

                {/* Personnalisation du @pseudo */}
                <div>
                  <label
                    htmlFor="social-handle-input"
                    className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5"
                  >
                    Mon @pseudo unique
                  </label>
                  <input
                    id="social-handle-input"
                    type="text"
                    value={handleDraft}
                    onChange={(e) => {
                      setHandleError(null);
                      setHandleDraft(e.target.value);
                    }}
                    placeholder="@monpseudo"
                    className="repzy-input text-base"
                  />
                  <p className="text-[11px] text-[var(--text-muted)] mt-1">
                    Aperçu :{' '}
                    <span className="text-[var(--accent)] font-bold">
                      {formatCustomHandle(handleDraft)}
                    </span>
                  </p>
                  {handleError && (
                    <p className="text-xs font-semibold text-[var(--danger)] mt-1">
                      {handleError}
                    </p>
                  )}
                </div>

                {/* Bio / Devise */}
                <div>
                  <label
                    htmlFor="social-bio-input"
                    className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5"
                  >
                    Bio / Objectif sportif
                  </label>
                  <textarea
                    id="social-bio-input"
                    rows={2}
                    maxLength={160}
                    placeholder="ex. Objectif 10 km sous 45 min & prise de masse propre"
                    value={bioDraft}
                    onChange={(e) => setBioDraft(e.target.value)}
                    className="repzy-input text-base min-h-20"
                  />
                </div>

                <button
                  type="submit"
                  disabled={savingProfile}
                  className="repzy-btn-primary w-full min-h-12 text-sm flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  <Save className="w-4 h-4" />
                  {savingProfile
                    ? 'Enregistrement…'
                    : 'Enregistrer mon profil'}
                </button>
              </form>

              {/* Galerie de mes Photos Finish */}
              <section className="space-y-2.5">
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-[var(--text-secondary)] px-1 flex items-center gap-1.5">
                  <User className="w-3.5 h-3.5 text-[var(--accent)]" />
                  Ma Galerie Photo Finish ({myPhotoPosts.length})
                </h3>
                {myPhotoPosts.length === 0 ? (
                  <div className="p-4 rounded-2xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-xs text-[var(--text-secondary)] text-center">
                    Aucune Photo Finish publiée pour le moment. Va dans «
                    Partager » après ta séance !
                  </div>
                ) : (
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
                          className="w-full h-44 object-cover"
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
                )}
              </section>
            </div>
          )}
        </div>
      </main>

      {/* ================================================================
       * MODAL : FICHE PROFIL D'UN ATHLÈTE (POTE)
       * ================================================================ */}
      {selectedAthlete && (
        <div
          className="fixed inset-0 z-[60] bg-black/85 flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setSelectedAthlete(null)}
        >
          <div
            className="w-full max-w-lg max-h-[88dvh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-[#080808] border border-[var(--border-subtle)] p-5 space-y-4 pb-[max(1.5rem,env(safe-area-inset-bottom))]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <AthleteAvatar
                  firstName={selectedAthlete.first_name}
                  lastName={selectedAthlete.last_name}
                  avatarData={selectedAthlete.avatar_data}
                  sizeClass="w-14 h-14 text-base"
                />
                <div className="min-w-0">
                  <h2 className="text-base font-black truncate">
                    {selectedAthlete.first_name} {selectedAthlete.last_name}
                  </h2>
                  <p className="text-xs font-bold text-[var(--accent)] truncate">
                    {formatDisplayHandle(selectedAthlete.handle)}
                  </p>
                  <p className="text-[11px] text-[var(--text-secondary)]">
                    {selectedAthlete.morphology}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setSelectedAthlete(null)}
                aria-label="Fermer"
                className="w-9 h-9 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] flex items-center justify-center text-[var(--text-secondary)] cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {selectedAthlete.bio && (
              <p className="text-xs text-[var(--text-secondary)] leading-relaxed bg-[var(--bg-elevated)] border border-[var(--border-subtle)] rounded-xl p-3">
                {selectedAthlete.bio}
              </p>
            )}

            {/* Stats clés de l'athlète */}
            <div className="grid grid-cols-3 gap-2 text-center tabular-nums">
              <div className="p-3 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)]">
                <p className="text-base font-black text-[var(--accent)]">
                  {selectedAthlete.weekly_score}/100
                </p>
                <p className="text-[10px] text-[var(--text-secondary)]">
                  Score semaine
                </p>
              </div>
              <div className="p-3 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)]">
                <p className="text-base font-black">
                  {selectedAthlete.total_workouts}
                </p>
                <p className="text-[10px] text-[var(--text-secondary)]">
                  Séances
                </p>
              </div>
              <div className="p-3 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)]">
                <p className="text-base font-black">
                  {Number(selectedAthlete.total_km).toFixed(1)} km
                </p>
                <p className="text-[10px] text-[var(--text-secondary)]">
                  Distance
                </p>
              </div>
            </div>

            {/* Bouton S'abonner / Abonné */}
            <button
              type="button"
              onClick={() => void handleToggleFollow(selectedAthlete)}
              disabled={!onlineStatus.ready}
              className={`w-full min-h-11 rounded-xl text-xs font-extrabold inline-flex items-center justify-center gap-1.5 transition cursor-pointer ${
                followingIds.has(selectedAthlete.id)
                  ? 'bg-[var(--bg-main)] border border-[var(--accent)] text-[var(--accent)]'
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
                  S’abonner à {selectedAthlete.first_name}
                </>
              )}
            </button>

            {/* Galerie & publications récentes de cet athlète */}
            <div className="space-y-2.5">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-[var(--text-secondary)]">
                Séances &amp; Photos ({selectedAthletePosts.length})
              </h3>
              {loadingAthletePosts ? (
                <p className="text-xs text-[var(--text-muted)] text-center py-4">
                  Chargement des séances…
                </p>
              ) : selectedAthletePosts.length === 0 ? (
                <p className="text-xs text-[var(--text-muted)] text-center py-4 bg-[var(--bg-elevated)] rounded-xl border border-[var(--border-subtle)]">
                  Aucune publication partagée pour le moment.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {selectedAthletePosts.map((post) => (
                    <div
                      key={post.id}
                      className="p-3 rounded-2xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] space-y-2"
                    >
                      {post.image_data && (
                        <img
                          src={post.image_data}
                          alt={post.title}
                          loading="lazy"
                          className="w-full max-h-80 object-contain rounded-xl bg-black border border-[var(--border-subtle)]"
                        />
                      )}
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-extrabold truncate">
                          {post.title}
                        </p>
                        <span className="text-[10px] text-[var(--text-muted)] tabular-nums shrink-0">
                          {post.created_at.slice(0, 10)}
                        </span>
                      </div>
                      {post.summary && (
                        <p className="text-[11px] font-semibold text-[var(--accent)] tabular-nums">
                          {post.summary}
                        </p>
                      )}
                      {post.note && (
                        <p className="text-xs text-[var(--text-secondary)]">
                          {post.note}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
