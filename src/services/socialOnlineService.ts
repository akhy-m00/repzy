/**
 * REPZY — Service Cloud Isolé « Partenaires & Compétition »
 * ---------------------------------------------------------
 * Module 100 % isolé du reste de l'application (qui reste strictement Local-First).
 * Utilise les variables d'environnement optionnelles :
 *   - VITE_SUPABASE_URL
 *   - VITE_SUPABASE_ANON_KEY
 *
 * Si l'appareil est hors-ligne ou si les clés Supabase ne sont pas configurées,
 * aucune erreur bloquante n'est levée et l'interface affiche un mode dégradé propre.
 */

import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { Morphologie, ProfilUtilisateur } from '../lib/fitnessEngine';

export interface OnlineAthlete {
  id: string;
  first_name: string;
  last_name: string;
  handle: string;
  morphology: Morphologie | string;
  weekly_score: number;
  total_workouts: number;
  total_km: number;
  bio?: string;
  avatar_data?: string | null;
  updated_at?: string;
}

export type SharedPostType = 'workout' | 'cardio' | 'note' | 'file';

export interface SharedPostMetrics {
  volumeKg?: number;
  setsCount?: number;
  exercisesCount?: number;
  totalReps?: number;
  durationSeconds?: number;
  distanceKm?: number;
  durationLabel?: string;
  paceOrSpeed?: string;
  weeklyScore?: number;
  musclesWorked?: string[];
  routePoints?: Array<{ lat: number; lon: number }>;
  verified?: boolean;
}

export interface SharedPostRecord {
  id: string;
  author_id: string;
  author_name: string;
  author_handle: string;
  post_type: SharedPostType;
  title: string;
  summary: string;
  note: string;
  metrics_json: SharedPostMetrics;
  attachment_name: string | null;
  attachment_data: string | null;
  image_data?: string | null;
  respect_count: number;
  created_at: string;
}

export interface PublishPostInput {
  author_id: string;
  author_name: string;
  author_handle: string;
  post_type: SharedPostType;
  title: string;
  summary: string;
  note: string;
  metrics_json: SharedPostMetrics;
  attachment_name?: string | null;
  attachment_data?: string | null;
  image_data?: string | null;
}

export interface OnlineSocialStatus {
  isOnline: boolean;
  isConfigured: boolean;
  ready: boolean;
}

export interface SocialNotificationItem {
  id: string;
  type: 'follow' | 'respect';
  actorHandle: string;
  actorName: string;
  actor?: OnlineAthlete;
  postId?: string;
  postTitle?: string;
  respectCount?: number;
  respectDelta?: number;
  isFollowingBack?: boolean;
}

export interface PostCommentRecord {
  id: string;
  post_id: string;
  author_id: string;
  author_name: string;
  author_handle: string;
  content: string;
  created_at: string;
}

export type DuelMetricType = 'weekly_score' | 'total_workouts';

export interface WeeklyDuelRecord {
  id: string;
  challenger_id: string;
  challenger_name: string;
  challenger_handle: string;
  opponent_id: string;
  opponent_name: string;
  opponent_handle: string;
  metric: DuelMetricType;
  title: string;
  week_start_iso: string;
  ends_at_iso: string;
  status: 'active' | 'completed';
  created_at: string;
}

const LOCAL_COMMENTS_KEY = 'repzy_local_post_comments_v1';
const LOCAL_DUELS_KEY = 'repzy_local_weekly_duels_v1';

function readLocalCommentsMap(): Record<string, PostCommentRecord[]> {
  try {
    const raw = window.localStorage.getItem(LOCAL_COMMENTS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    return parsed && typeof parsed === 'object'
      ? (parsed as Record<string, PostCommentRecord[]>)
      : {};
  } catch {
    return {};
  }
}

function writeLocalCommentsMap(map: Record<string, PostCommentRecord[]>): void {
  try {
    window.localStorage.setItem(LOCAL_COMMENTS_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage errors
  }
}

function readLocalDuels(): WeeklyDuelRecord[] {
  try {
    const raw = window.localStorage.getItem(LOCAL_DUELS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as WeeklyDuelRecord[]) : [];
  } catch {
    return [];
  }
}

function writeLocalDuels(duels: WeeklyDuelRecord[]): void {
  try {
    window.localStorage.setItem(
      LOCAL_DUELS_KEY,
      JSON.stringify(duels.slice(0, 30))
    );
  } catch {
    // Ignore storage errors
  }
}

interface LocalSocialNotifState {
  dismissedFollowIds: string[];
  seenRespectCounts: Record<string, number>;
}

function readLocalNotifState(myId: string): LocalSocialNotifState {
  try {
    const raw = window.localStorage.getItem(`repzy_social_notif_read_${myId}`);
    if (!raw) return { dismissedFollowIds: [], seenRespectCounts: {} };
    const parsed = JSON.parse(raw) as Partial<LocalSocialNotifState>;
    return {
      dismissedFollowIds: Array.isArray(parsed.dismissedFollowIds)
        ? parsed.dismissedFollowIds
        : [],
      seenRespectCounts:
        parsed.seenRespectCounts && typeof parsed.seenRespectCounts === 'object'
          ? parsed.seenRespectCounts
          : {},
    };
  } catch {
    return { dismissedFollowIds: [], seenRespectCounts: {} };
  }
}

function writeLocalNotifState(
  myId: string,
  state: LocalSocialNotifState
): void {
  try {
    window.localStorage.setItem(
      `repzy_social_notif_read_${myId}`,
      JSON.stringify(state)
    );
  } catch {
    // Ignore storage errors
  }
}

function triggerNativeBrowserNotification(
  myId: string,
  items: SocialNotificationItem[]
): void {
  try {
    if (
      typeof window === 'undefined' ||
      !('Notification' in window) ||
      typeof window.Notification !== 'function' ||
      window.Notification?.permission !== 'granted' ||
      !Array.isArray(items) ||
      items.length === 0
    ) {
      return;
    }

    const pushedKey = `repzy_social_notif_pushed_${myId}`;
    let pushedIds: string[] = [];
    try {
      const raw = window.localStorage.getItem(pushedKey);
      pushedIds = raw ? (JSON.parse(raw) as string[]) : [];
      if (!Array.isArray(pushedIds)) pushedIds = [];
    } catch {
      pushedIds = [];
    }

    const pushedSet = new Set(pushedIds);
    let changed = false;

    for (const item of items) {
      if (!item?.id || pushedSet.has(item.id)) continue;
      pushedSet.add(item.id);
      changed = true;
      try {
        const body =
          item.type === 'follow'
            ? `${item.actorHandle || '@athlete'} s’est abonné à ton profil !`
            : `+${item.respectDelta ?? 1} Respect sur « ${item.postTitle ?? 'ta séance'} »`;
        new window.Notification('REPZY · Partenaires', {
          body,
          icon: '/pwa-192x192.png',
        });
      } catch {
        // Ignore Notification constructor failures on restricted mobile browsers
      }
    }

    if (changed) {
      try {
        window.localStorage.setItem(
          pushedKey,
          JSON.stringify(Array.from(pushedSet).slice(-100))
        );
      } catch {
        // Ignore storage errors
      }
    }
  } catch {
    // Never allow Notification API probing to crash the app (e.g., iOS Safari)
  }
}

const FALLBACK_SUPABASE_URL = 'https://jwaksjgkauxzopzreoer.supabase.co';
const FALLBACK_SUPABASE_ANON_KEY =
  'sb_publishable_lNIX3wg5xbAlJxqtFXeY7Q_7uPj02KT';

function resolvePublicSupabaseUrl(): string {
  const raw = ((import.meta.env.VITE_SUPABASE_URL as string | undefined) ?? '')
    .trim()
    .replace(/^["']|["']$/g, '');
  if (raw.startsWith('https://') || raw.startsWith('http://')) {
    return raw;
  }
  return FALLBACK_SUPABASE_URL;
}

function resolvePublicSupabaseKey(): string {
  const raw = (
    (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined) ?? ''
  )
    .trim()
    .replace(/^["']|["']$/g, '');
  if (raw.length >= 20 && !raw.startsWith('sb_secret_')) {
    return raw;
  }
  return FALLBACK_SUPABASE_ANON_KEY;
}

const SUPABASE_URL = resolvePublicSupabaseUrl();
const SUPABASE_ANON_KEY = resolvePublicSupabaseKey();

let cachedClient: SupabaseClient | null = null;
let lastClientInitError: string | null = null;

export function getOnlineSocialStatus(): OnlineSocialStatus {
  const isOnline =
    typeof navigator !== 'undefined' ? navigator.onLine : false;
  const isConfigured = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);
  return {
    isOnline,
    isConfigured,
    ready: isOnline && isConfigured,
  };
}

function getSupabaseClient(): SupabaseClient | null {
  const { ready } = getOnlineSocialStatus();
  if (!ready || !SUPABASE_URL || !SUPABASE_ANON_KEY) return null;
  if (!cachedClient) {
    try {
      cachedClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
        auth: {
          persistSession: false,
          autoRefreshToken: false,
        },
      });
      lastClientInitError = null;
    } catch (err) {
      lastClientInitError =
        err instanceof Error ? err.message : String(err || 'Client init error');
      return null;
    }
  }
  return cachedClient;
}

function createMissingClientError(): SocialServiceError {
  const st = getOnlineSocialStatus();
  if (!st.isOnline) {
    return new SocialServiceError(
      'Appareil hors-ligne (navigator.onLine = false).',
      'OFFLINE'
    );
  }
  if (lastClientInitError) {
    return new SocialServiceError(lastClientInitError, 'INIT');
  }
  return new SocialServiceError(
    `Client Supabase non initialisé (url=${SUPABASE_URL ? 'ok' : 'empty'}, key=${SUPABASE_ANON_KEY ? 'ok' : 'empty'}).`,
    'CONFIG'
  );
}

export function resolveAthleteNames(
  profile?: ProfilUtilisateur | null
): {
  firstName: string;
  lastName: string;
  fullName: string;
} {
  const parts = (profile?.nom || 'Athlète REPZY').trim().split(/\s+/);
  const firstName = profile?.prenom?.trim() || parts[0] || 'Athlète';
  const lastName =
    profile?.nomFamille?.trim() || parts.slice(1).join(' ') || 'REPZY';
  const fullName = `${firstName} ${lastName}`.trim();
  return { firstName, lastName, fullName };
}

export class SocialServiceError extends Error {
  code: string;
  constructor(message: string, code?: string) {
    const resolvedCode = (code || 'NET').trim() || 'NET';
    const rawMsg = (message || 'Erreur réseau inconnue').trim();
    const formatted = rawMsg.startsWith('[')
      ? rawMsg
      : `[${resolvedCode}] ${rawMsg}`;
    super(formatted);
    this.name = 'SocialServiceError';
    this.code = resolvedCode;
  }
}

export function formatSocialError(err: unknown): string {
  if (err instanceof SocialServiceError) {
    return err.message;
  }
  if (err && typeof err === 'object') {
    const maybe = err as { code?: unknown; message?: unknown };
    const code =
      typeof maybe.code === 'string' && maybe.code.trim()
        ? maybe.code.trim()
        : 'NET';
    const msg =
      typeof maybe.message === 'string' && maybe.message.trim()
        ? maybe.message.trim()
        : String(err);
    return msg.startsWith('[') ? msg : `[${code}] ${msg}`;
  }
  return `[NET] ${String(err || 'Erreur inconnue')}`;
}

export function resolveAthleteOnlineId(
  profile?: ProfilUtilisateur | null
): string {
  if (profile?.athleteKey && profile.athleteKey.trim().length >= 4) {
    return profile.athleteKey.trim();
  }
  const storageKey = 'repzy_local_athlete_id';
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const saved = window.localStorage.getItem(storageKey);
      if (saved && saved.trim().length >= 4) {
        return saved.trim();
      }
    }
  } catch {
    // Ignore storage access errors
  }

  const clean = (profile?.nom || 'athlete')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
    .slice(0, 14);
  const rand = Math.random().toString(36).slice(2, 6);
  const generated = `repzy_${clean || 'athlete'}_${rand}`;

  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(storageKey, generated);
    }
  } catch {
    // Ignore storage access errors
  }

  return generated;
}

export function normalizeHandleForDb(raw: string): string {
  const cleaned = (raw || '')
    .replace(/^@+/, '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, '')
    .slice(0, 20);
  if (cleaned.length >= 3) return cleaned;
  return `${cleaned || 'athlete'}repzy`.slice(0, 12);
}

export function formatCustomHandle(raw: string): string {
  const cleaned = (raw || '')
    .replace(/^@+/, '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, '')
    .slice(0, 20);
  return cleaned ? `@${cleaned}` : '';
}

export function formatDisplayHandle(raw: string): string {
  const clean = (raw || '').replace(/^@+/, '').trim();
  return clean ? `@${clean}` : '@athlete';
}

export function buildAthleteHandle(
  firstName: string,
  lastName: string,
  athleteId: string
): string {
  const base = `${firstName}${lastName}`
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
    .slice(0, 16);
  const suffix = athleteId.replace(/[^a-z0-9]/gi, '').slice(-3).toLowerCase();
  return `@${base || 'athlete'}${suffix ? suffix : ''}`;
}

function isOptionalColumnError(
  error: { message?: string; code?: string; details?: string } | null
): boolean {
  if (!error) return false;
  if (error.code === '42703' || error.code === 'PGRST204') return true;
  const hay = `${error.message ?? ''} ${error.details ?? ''}`.toLowerCase();
  return (
    hay.includes('bio') ||
    hay.includes('avatar_data') ||
    hay.includes('avatar_url') ||
    hay.includes('image_data') ||
    hay.includes('updated_at') ||
    hay.includes('schema cache') ||
    hay.includes('column')
  );
}

function isHandleConflictError(
  error: { message?: string; code?: string; details?: string } | null
): boolean {
  if (!error) return false;
  if (error.code === '23505') return true;
  const hay = `${error.message ?? ''} ${error.details ?? ''}`.toLowerCase();
  return (
    hay.includes('duplicate key') ||
    hay.includes('unique constraint') ||
    hay.includes('athletes_handle_key')
  );
}

function appendNumericHandleSuffix(handle: string, suffix: number): string {
  const normalized = normalizeHandleForDb(handle);
  const body = normalized.replace(/\d+$/, '').slice(0, 16) || 'athlete';
  return `${body}${suffix}`;
}

export const socialOnlineService = {
  getStatus: getOnlineSocialStatus,

  async isHandleAvailable(handle: string, myId: string): Promise<boolean> {
    const client = getSupabaseClient();
    if (!client) {
      throw createMissingClientError();
    }
    const dbHandle = normalizeHandleForDb(handle);
    if (dbHandle.length < 3) return false;

    const { data, error } = await client
      .from('athletes')
      .select('*')
      .or(`handle.ilike.${dbHandle},handle.ilike.@${dbHandle}`)
      .neq('id', myId)
      .limit(1);

    if (error) {
      throw new SocialServiceError(error.message, error.code);
    }
    return (data ?? []).length === 0;
  },

  async syncMyAthleteProfile(
    athlete: OnlineAthlete,
    options?: { strictHandle?: boolean }
  ): Promise<OnlineAthlete | null> {
    const client = getSupabaseClient();
    if (!client) {
      if (options?.strictHandle) {
        throw createMissingClientError();
      }
      return null;
    }

    let optionalLevel: 'full' | 'timestamp_only' | 'minimal' = 'full';
    const safeId =
      athlete.id && athlete.id.trim().length >= 4
        ? athlete.id.trim()
        : `repzy_${Math.random().toString(36).slice(2, 10)}`;
    const safeFirstName = athlete.first_name?.trim() || 'Athlète';
    const safeLastName = athlete.last_name?.trim() || 'REPZY';
    const safeMorphology = athlete.morphology?.trim() || 'ectomorphe';
    const safeWeeklyScore = Number.isFinite(Number(athlete.weekly_score))
      ? Math.max(0, Math.min(100, Math.round(Number(athlete.weekly_score))))
      : 0;
    const safeTotalWorkouts = Number.isFinite(Number(athlete.total_workouts))
      ? Math.max(0, Math.round(Number(athlete.total_workouts)))
      : 0;
    const safeTotalKm = Number.isFinite(Number(athlete.total_km))
      ? Math.round(Number(athlete.total_km) * 100) / 100
      : 0;

    let currentHandle = normalizeHandleForDb(athlete.handle);
    const nowISO = new Date().toISOString();

    for (let attempt = 0; attempt < 6; attempt++) {
      const basePayload = {
        id: safeId,
        first_name: safeFirstName,
        last_name: safeLastName,
        handle: currentHandle,
        morphology: safeMorphology,
        weekly_score: safeWeeklyScore,
        total_workouts: safeTotalWorkouts,
        total_km: safeTotalKm,
      };

      const payload =
        optionalLevel === 'full'
          ? {
              ...basePayload,
              bio: (athlete.bio ?? '').trim(),
              avatar_data: athlete.avatar_data ?? null,
              updated_at: nowISO,
            }
          : optionalLevel === 'timestamp_only'
            ? {
                ...basePayload,
                updated_at: nowISO,
              }
            : basePayload;

      const { data, error } = await client
        .from('athletes')
        .upsert(payload, { onConflict: 'id' })
        .select('*')
        .single();

      if (!error) {
        return data as OnlineAthlete;
      }

      if (optionalLevel !== 'minimal' && isOptionalColumnError(error)) {
        optionalLevel =
          optionalLevel === 'full' ? 'timestamp_only' : 'minimal';
        continue;
      }

      if (isHandleConflictError(error)) {
        if (options?.strictHandle) {
          throw new SocialServiceError(
            `Le pseudo @${currentHandle} est déjà utilisé par un autre athlète.`,
            '23505'
          );
        }
        const suffix =
          attempt === 0 ? 2 : Math.floor(10 + Math.random() * 989);
        currentHandle = appendNumericHandleSuffix(athlete.handle, suffix);
        continue;
      }

      throw new SocialServiceError(error.message, error.code);
    }

    return null;
  },

  async getRecentAthletes(
    excludeId: string,
    limit = 35
  ): Promise<OnlineAthlete[]> {
    const client = getSupabaseClient();
    if (!client) {
      throw createMissingClientError();
    }

    const runQuery = (orderCol: 'updated_at' | 'id') => {
      let req = client.from('athletes').select('*');
      if (excludeId) {
        req = req.neq('id', excludeId);
      }
      return req.order(orderCol, { ascending: false }).limit(limit);
    };

    let { data, error } = await runQuery('updated_at');
    if (error && isOptionalColumnError(error)) {
      const fallback = await runQuery('id');
      data = fallback.data;
      error = fallback.error;
    }

    if (error) {
      throw new SocialServiceError(error.message, error.code);
    }

    return ((data ?? []) as OnlineAthlete[]).filter((a) => a.id !== excludeId);
  },

  async searchAthletes(
    query: string,
    excludeId: string
  ): Promise<OnlineAthlete[]> {
    const cleaned = query
      .replace(/^@+/, '')
      .replace(/[%,()]/g, '')
      .trim();

    if (cleaned.length === 0) {
      return this.getRecentAthletes(excludeId, 35);
    }

    const client = getSupabaseClient();
    if (!client) {
      throw createMissingClientError();
    }

    const handleToken = cleaned
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9_]/g, '');

    const filters = [
      `handle.ilike.%${cleaned}%`,
      `first_name.ilike.%${cleaned}%`,
      `last_name.ilike.%${cleaned}%`,
    ];

    if (handleToken && handleToken !== cleaned.toLowerCase()) {
      filters.push(`handle.ilike.%${handleToken}%`);
    }

    const words = cleaned.split(/\s+/).filter((w) => w.length >= 2);
    if (words.length >= 2) {
      filters.push(`first_name.ilike.%${words[0]}%`);
      filters.push(`last_name.ilike.%${words[words.length - 1]}%`);
    }

    const orExpr = Array.from(new Set(filters)).join(',');

    const runQuery = (orderCol: 'updated_at' | 'id') => {
      let req = client.from('athletes').select('*');
      if (excludeId) {
        req = req.neq('id', excludeId);
      }
      return req
        .or(orExpr)
        .order(orderCol, { ascending: false })
        .limit(35);
    };

    let { data, error } = await runQuery('updated_at');
    if (error && isOptionalColumnError(error)) {
      const fallback = await runQuery('id');
      data = fallback.data;
      error = fallback.error;
    }

    if (error) {
      throw new SocialServiceError(error.message, error.code);
    }

    const rows = ((data ?? []) as OnlineAthlete[]).filter(
      (a) => a.id !== excludeId
    );

    const needle = cleaned.toLowerCase();
    const handleNeedle = needle.replace(/[^a-z0-9_]/g, '');

    return rows.sort((a, b) => {
      const aHandle = (a.handle ?? '').replace(/^@+/, '').toLowerCase();
      const bHandle = (b.handle ?? '').replace(/^@+/, '').toLowerCase();
      const aExact =
        aHandle === needle || (handleNeedle && aHandle === handleNeedle)
          ? 1
          : 0;
      const bExact =
        bHandle === needle || (handleNeedle && bHandle === handleNeedle)
          ? 1
          : 0;
      if (bExact !== aExact) return bExact - aExact;

      const aStarts =
        aHandle.startsWith(needle) ||
        (a.first_name ?? '').toLowerCase().startsWith(needle) ||
        (a.last_name ?? '').toLowerCase().startsWith(needle)
          ? 1
          : 0;
      const bStarts =
        bHandle.startsWith(needle) ||
        (b.first_name ?? '').toLowerCase().startsWith(needle) ||
        (b.last_name ?? '').toLowerCase().startsWith(needle)
          ? 1
          : 0;
      if (bStarts !== aStarts) return bStarts - aStarts;

      return (b.weekly_score ?? 0) - (a.weekly_score ?? 0);
    });
  },

  async findAthleteByHandle(
    rawHandle: string,
    excludeId?: string
  ): Promise<OnlineAthlete | null> {
    const client = getSupabaseClient();
    if (!client) return null;
    const clean = rawHandle
      .replace(/^@+/, '')
      .replace(/[%,()\s]/g, '')
      .trim()
      .toLowerCase();
    if (!clean) return null;

    const { data, error } = await client
      .from('athletes')
      .select('*')
      .or(
        `handle.ilike.${clean},handle.ilike.@${clean},handle.ilike.%${clean}%`
      )
      .limit(10);

    if (error || !data || data.length === 0) return null;
    const candidates = (data as OnlineAthlete[]).filter((a) =>
      excludeId ? a.id !== excludeId : true
    );
    if (candidates.length === 0) return null;

    const exact = candidates.find(
      (a) => (a.handle ?? '').replace(/^@+/, '').toLowerCase() === clean
    );
    return exact ?? candidates[0];
  },

  async getFollowingAndFollowers(myId: string): Promise<{
    following: OnlineAthlete[];
    followers: OnlineAthlete[];
    followingIds: string[];
  }> {
    const client = getSupabaseClient();
    if (!client) {
      return { following: [], followers: [], followingIds: [] };
    }

    const [followingRes, followersRes] = await Promise.all([
      client
        .from('follows')
        .select('following_id')
        .eq('follower_id', myId)
        .limit(100),
      client
        .from('follows')
        .select('follower_id')
        .eq('following_id', myId)
        .limit(100),
    ]);

    if (followingRes.error) {
      throw new SocialServiceError(
        followingRes.error.message,
        followingRes.error.code
      );
    }
    if (followersRes.error) {
      throw new SocialServiceError(
        followersRes.error.message,
        followersRes.error.code
      );
    }

    const followingIds = (followingRes.data ?? []).map(
      (r: { following_id: string }) => r.following_id
    );
    const followerIds = (followersRes.data ?? []).map(
      (r: { follower_id: string }) => r.follower_id
    );

    const uniqueIds = Array.from(new Set([...followingIds, ...followerIds]));
    if (uniqueIds.length === 0) {
      return { following: [], followers: [], followingIds: [] };
    }

    const { data: profilesData, error: profilesError } = await client
      .from('athletes')
      .select('*')
      .in('id', uniqueIds.slice(0, 150))
      .limit(150);

    if (profilesError) {
      throw new SocialServiceError(profilesError.message, profilesError.code);
    }

    const byId = new Map<string, OnlineAthlete>();
    for (const a of (profilesData ?? []) as OnlineAthlete[]) {
      byId.set(a.id, a);
    }

    const following = followingIds
      .map((id) => byId.get(id))
      .filter((a): a is OnlineAthlete => Boolean(a));
    const followers = followerIds
      .map((id) => byId.get(id))
      .filter((a): a is OnlineAthlete => Boolean(a));

    return { following, followers, followingIds };
  },

  async followAthlete(
    myId: string,
    targetId: string,
    myAthleteFallback?: OnlineAthlete
  ): Promise<void> {
    const client = getSupabaseClient();
    if (!client) {
      throw new SocialServiceError(
        'Connexion internet requise pour s’abonner.',
        'OFFLINE'
      );
    }
    if (myId === targetId) return;

    const { error } = await client.from('follows').upsert(
      { follower_id: myId, following_id: targetId },
      { onConflict: 'follower_id,following_id' }
    );

    if (!error) return;

    // Si notre ligne athlète n'avait pas encore été créée côté Supabase (FK 23503), on la crée puis on réessaie
    if (error.code === '23503' && myAthleteFallback) {
      await this.syncMyAthleteProfile(myAthleteFallback);
      const retry = await client.from('follows').upsert(
        { follower_id: myId, following_id: targetId },
        { onConflict: 'follower_id,following_id' }
      );
      if (!retry.error) return;
      throw new SocialServiceError(retry.error.message, retry.error.code);
    }

    throw new SocialServiceError(error.message, error.code);
  },

  async unfollowAthlete(myId: string, targetId: string): Promise<void> {
    const client = getSupabaseClient();
    if (!client) {
      throw new SocialServiceError(
        'Connexion internet requise pour modifier un abonnement.',
        'OFFLINE'
      );
    }

    const { error } = await client
      .from('follows')
      .delete()
      .eq('follower_id', myId)
      .eq('following_id', targetId);
    if (error) throw new SocialServiceError(error.message, error.code);
  },

  async getFeedPosts(authorIds: string[]): Promise<SharedPostRecord[]> {
    const client = getSupabaseClient();
    if (!client || authorIds.length === 0) return [];

    const { data, error } = await client
      .from('shared_posts')
      .select('*')
      .in('author_id', authorIds.slice(0, 100))
      .order('created_at', { ascending: false })
      .limit(50);

    if (error) throw new SocialServiceError(error.message, error.code);
    return (data ?? []) as SharedPostRecord[];
  },

  async getGlobalFeedPosts(limit = 60): Promise<SharedPostRecord[]> {
    const client = getSupabaseClient();
    if (!client) return [];

    const { data, error } = await client
      .from('shared_posts')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(limit);

    if (error) return [];
    return (data ?? []) as SharedPostRecord[];
  },

  async getAllAthletes(limit = 200): Promise<OnlineAthlete[]> {
    const client = getSupabaseClient();
    if (!client) return [];

    const sortAthletes = (list: OnlineAthlete[]) =>
      list.sort((a, b) => {
        if ((b.weekly_score ?? 0) !== (a.weekly_score ?? 0)) {
          return (b.weekly_score ?? 0) - (a.weekly_score ?? 0);
        }
        if ((b.total_workouts ?? 0) !== (a.total_workouts ?? 0)) {
          return (b.total_workouts ?? 0) - (a.total_workouts ?? 0);
        }
        return (Number(b.total_km) || 0) - (Number(a.total_km) || 0);
      });

    const { data, error } = await client
      .from('athletes')
      .select('*')
      .order('weekly_score', { ascending: false })
      .order('total_workouts', { ascending: false })
      .order('total_km', { ascending: false })
      .limit(limit);

    if (!error) {
      return sortAthletes((data ?? []) as OnlineAthlete[]);
    }

    const fallback = await client
      .from('athletes')
      .select('*')
      .order('id', { ascending: false })
      .limit(limit);
    return sortAthletes((fallback.data ?? []) as OnlineAthlete[]);
  },

  async getAthleteSocialCounts(
    athleteId: string
  ): Promise<{ followersCount: number; followingCount: number }> {
    const client = getSupabaseClient();
    if (!client || !athleteId) {
      return { followersCount: 0, followingCount: 0 };
    }
    try {
      const [followersRes, followingRes] = await Promise.all([
        client
          .from('follows')
          .select('follower_id', { count: 'exact', head: true })
          .eq('following_id', athleteId),
        client
          .from('follows')
          .select('following_id', { count: 'exact', head: true })
          .eq('follower_id', athleteId),
      ]);
      return {
        followersCount: followersRes.count ?? 0,
        followingCount: followingRes.count ?? 0,
      };
    } catch {
      return { followersCount: 0, followingCount: 0 };
    }
  },

  async getCommentsForPosts(
    postIds: string[]
  ): Promise<Record<string, PostCommentRecord[]>> {
    const localMap = readLocalCommentsMap();
    const merged: Record<string, PostCommentRecord[]> = {};
    for (const id of postIds) {
      if (Array.isArray(localMap[id]) && localMap[id].length > 0) {
        merged[id] = [...localMap[id]];
      }
    }

    const client = getSupabaseClient();
    if (!client || postIds.length === 0) return merged;

    try {
      const { data, error } = await client
        .from('post_comments')
        .select('*')
        .in('post_id', postIds.slice(0, 60))
        .order('created_at', { ascending: true })
        .limit(300);

      if (error || !Array.isArray(data)) {
        return merged;
      }

      const byPost: Record<string, PostCommentRecord[]> = {};
      const seenIds = new Set<string>();
      for (const row of data as PostCommentRecord[]) {
        if (!row?.post_id || !row?.id) continue;
        seenIds.add(row.id);
        if (!byPost[row.post_id]) byPost[row.post_id] = [];
        byPost[row.post_id].push(row);
      }
      // Conserve aussi d'éventuels commentaires créés localement en fallback
      for (const id of postIds) {
        for (const localItem of merged[id] ?? []) {
          if (!seenIds.has(localItem.id)) {
            if (!byPost[id]) byPost[id] = [];
            byPost[id].push(localItem);
          }
        }
      }
      return byPost;
    } catch {
      return merged;
    }
  },

  async addPostComment(input: {
    post_id: string;
    author_id: string;
    author_name: string;
    author_handle: string;
    content: string;
  }): Promise<PostCommentRecord> {
    const cleanContent = input.content.trim().slice(0, 280);
    const fallbackRecord: PostCommentRecord = {
      id: `local_cmt_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      post_id: input.post_id,
      author_id: input.author_id,
      author_name: input.author_name || 'Athlète REPZY',
      author_handle: normalizeHandleForDb(input.author_handle),
      content: cleanContent,
      created_at: new Date().toISOString(),
    };

    const client = getSupabaseClient();
    let finalRecord = fallbackRecord;

    if (client) {
      try {
        const { data, error } = await client
          .from('post_comments')
          .insert({
            post_id: input.post_id,
            author_id: input.author_id,
            author_name: fallbackRecord.author_name,
            author_handle: fallbackRecord.author_handle,
            content: cleanContent,
          })
          .select('*')
          .single();

        if (!error && data) {
          finalRecord = data as PostCommentRecord;
        }
      } catch {
        // Fallback silencieux local
      }
    }

    const map = readLocalCommentsMap();
    const existing = Array.isArray(map[input.post_id])
      ? map[input.post_id]
      : [];
    map[input.post_id] = [...existing, finalRecord].slice(-50);
    writeLocalCommentsMap(map);
    return finalRecord;
  },

  async getWeeklyDuels(myId: string): Promise<WeeklyDuelRecord[]> {
    const localDuels = readLocalDuels().filter(
      (d) => d.challenger_id === myId || d.opponent_id === myId
    );
    const client = getSupabaseClient();
    if (!client || !myId) return localDuels;

    try {
      const { data, error } = await client
        .from('duels')
        .select('*')
        .or(`challenger_id.eq.${myId},opponent_id.eq.${myId}`)
        .order('created_at', { ascending: false })
        .limit(20);

      if (error || !Array.isArray(data)) {
        return localDuels;
      }

      const remote = data as WeeklyDuelRecord[];
      const seen = new Set(remote.map((d) => d.id));
      return [...remote, ...localDuels.filter((d) => !seen.has(d.id))];
    } catch {
      return localDuels;
    }
  },

  async createWeeklyDuel(
    input: Omit<WeeklyDuelRecord, 'id' | 'created_at' | 'status'>
  ): Promise<WeeklyDuelRecord> {
    const fallbackDuel: WeeklyDuelRecord = {
      ...input,
      id: `local_duel_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      status: 'active',
      created_at: new Date().toISOString(),
    };

    const client = getSupabaseClient();
    let finalDuel = fallbackDuel;

    if (client) {
      try {
        const { data, error } = await client
          .from('duels')
          .insert({
            challenger_id: input.challenger_id,
            challenger_name: input.challenger_name,
            challenger_handle: normalizeHandleForDb(input.challenger_handle),
            opponent_id: input.opponent_id,
            opponent_name: input.opponent_name,
            opponent_handle: normalizeHandleForDb(input.opponent_handle),
            metric: input.metric,
            title: input.title,
            week_start_iso: input.week_start_iso,
            ends_at_iso: input.ends_at_iso,
            status: 'active',
          })
          .select('*')
          .single();

        if (!error && data) {
          finalDuel = data as WeeklyDuelRecord;
        }
      } catch {
        // Fallback silencieux local
      }
    }

    const existing = readLocalDuels().filter((d) => d.id !== finalDuel.id);
    writeLocalDuels([finalDuel, ...existing]);
    return finalDuel;
  },

  async publishSharedPost(input: PublishPostInput): Promise<SharedPostRecord | null> {
    const client = getSupabaseClient();
    if (!client) return null;

    const basePayload = {
      author_id: input.author_id,
      author_name: input.author_name || 'Athlète REPZY',
      author_handle: normalizeHandleForDb(input.author_handle),
      post_type: input.post_type,
      title: input.title || 'Séance REPZY',
      summary: input.summary ?? '',
      note: input.note ?? '',
      metrics_json: input.metrics_json ?? {},
      attachment_name: input.attachment_name ?? null,
      attachment_data: input.attachment_data ?? null,
      respect_count: 0,
    };

    const fullPayload = {
      ...basePayload,
      image_data: input.image_data ?? null,
    };

    const { data, error } = await client
      .from('shared_posts')
      .insert(fullPayload)
      .select()
      .single();

    if (!error) {
      return data as SharedPostRecord;
    }

    if (isOptionalColumnError(error)) {
      const retry = await client
        .from('shared_posts')
        .insert(basePayload)
        .select()
        .single();
      if (!retry.error) {
        return retry.data as SharedPostRecord;
      }
      throw new SocialServiceError(retry.error.message, retry.error.code);
    }

    throw new SocialServiceError(error.message, error.code);
  },

  async getPostsByAuthor(authorId: string): Promise<SharedPostRecord[]> {
    const client = getSupabaseClient();
    if (!client) return [];

    const { data, error } = await client
      .from('shared_posts')
      .select('*')
      .eq('author_id', authorId)
      .order('created_at', { ascending: false })
      .limit(40);

    if (error) throw new SocialServiceError(error.message, error.code);
    return (data ?? []) as SharedPostRecord[];
  },

  async incrementRespect(postId: string, nextCount: number): Promise<void> {
    const client = getSupabaseClient();
    if (!client) return;

    const { error } = await client
      .from('shared_posts')
      .update({ respect_count: nextCount })
      .eq('id', postId);
    if (error) throw new SocialServiceError(error.message, error.code);
  },

  async deleteOwnPost(postId: string, authorId: string): Promise<void> {
    const client = getSupabaseClient();
    if (!client || !postId || !authorId) return;

    const { error } = await client
      .from('shared_posts')
      .delete()
      .eq('id', postId)
      .eq('author_id', authorId);
    if (error) throw new SocialServiceError(error.message, error.code);
  },

  async deleteUserAccountData(myId: string): Promise<void> {
    if (!myId) return;
    const client = getSupabaseClient();
    if (client) {
      // Suppression résiliente table par table (aucune erreur bloquante si une table optionnelle n'existe pas)
      try {
        await client.from('shared_posts').delete().eq('author_id', myId);
      } catch {
        // Ignore
      }
      try {
        await client
          .from('follows')
          .delete()
          .or(`follower_id.eq.${myId},following_id.eq.${myId}`);
      } catch {
        // Ignore
      }
      try {
        await client.from('post_comments').delete().eq('author_id', myId);
      } catch {
        // Ignore
      }
      try {
        await client
          .from('duels')
          .delete()
          .or(`challenger_id.eq.${myId},opponent_id.eq.${myId}`);
      } catch {
        // Ignore
      }
      try {
        await client.from('athletes').delete().eq('id', myId);
      } catch {
        // Ignore
      }
    }
  },

  queuePendingPost(input: PublishPostInput): number {
    const key = 'repzy_pending_online_posts';
    try {
      const raw = window.localStorage.getItem(key);
      const list: PublishPostInput[] = raw ? JSON.parse(raw) : [];
      const next = [...list, input].slice(-10);
      window.localStorage.setItem(key, JSON.stringify(next));
      return next.length;
    } catch {
      return 0;
    }
  },

  getPendingPostsCount(): number {
    try {
      const raw = window.localStorage.getItem('repzy_pending_online_posts');
      const list: unknown = raw ? JSON.parse(raw) : [];
      return Array.isArray(list) ? list.length : 0;
    } catch {
      return 0;
    }
  },

  async flushPendingPosts(authorId: string): Promise<SharedPostRecord[]> {
    const client = getSupabaseClient();
    if (!client) return [];
    const key = 'repzy_pending_online_posts';
    let list: PublishPostInput[] = [];
    try {
      const raw = window.localStorage.getItem(key);
      list = raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
    if (!Array.isArray(list) || list.length === 0) return [];

    const published: SharedPostRecord[] = [];
    const remaining: PublishPostInput[] = [];

    for (const item of list) {
      if (item.author_id !== authorId) {
        remaining.push(item);
        continue;
      }
      try {
        const res = await this.publishSharedPost(item);
        if (res) published.push(res);
      } catch {
        remaining.push(item);
      }
    }

    try {
      if (remaining.length === 0) {
        window.localStorage.removeItem(key);
      } else {
        window.localStorage.setItem(key, JSON.stringify(remaining));
      }
    } catch {
      // Ignore storage write errors
    }

    return published;
  },

  async fetchUnreadNotifications(
    myId: string
  ): Promise<SocialNotificationItem[]> {
    const client = getSupabaseClient();
    if (!client || !myId) return [];

    const [{ followers, followingIds }, myPostsRes] = await Promise.all([
      this.getFollowingAndFollowers(myId),
      client
        .from('shared_posts')
        .select('id, title, respect_count, created_at')
        .eq('author_id', myId)
        .order('created_at', { ascending: false })
        .limit(25),
    ]);

    const state = readLocalNotifState(myId);
    const dismissedSet = new Set(state.dismissedFollowIds);
    const followingSet = new Set(followingIds);
    const items: SocialNotificationItem[] = [];

    for (const f of followers) {
      if (!f?.id || dismissedSet.has(f.id)) continue;
      const safeHandle = formatDisplayHandle(f.handle || f.first_name || 'athlete');
      if (!safeHandle) continue;
      items.push({
        id: `follow:${f.id}`,
        type: 'follow',
        actorHandle: safeHandle,
        actorName: `${f.first_name ?? ''} ${f.last_name ?? ''}`.trim() || 'Athlète REPZY',
        actor: f,
        isFollowingBack: followingSet.has(f.id),
      });
    }

    const myPosts = (myPostsRes.data ?? []) as Array<{
      id: string;
      title: string;
      respect_count: number;
    }>;

    for (const post of myPosts) {
      const current = Number(post.respect_count ?? 0);
      const seen = Number(state.seenRespectCounts[post.id] ?? 0);
      if (current > seen) {
        items.push({
          id: `respect:${post.id}:${current}`,
          type: 'respect',
          actorHandle: '',
          actorName: post.title,
          postId: post.id,
          postTitle: post.title,
          respectCount: current,
          respectDelta: current - seen,
        });
      }
    }

    triggerNativeBrowserNotification(myId, items);
    return items;
  },

  markNotificationRead(myId: string, item: SocialNotificationItem): void {
    const state = readLocalNotifState(myId);
    if (item.type === 'follow' && item.actor?.id) {
      if (!state.dismissedFollowIds.includes(item.actor.id)) {
        state.dismissedFollowIds.push(item.actor.id);
      }
    } else if (
      item.type === 'respect' &&
      item.postId &&
      typeof item.respectCount === 'number'
    ) {
      state.seenRespectCounts[item.postId] = Math.max(
        state.seenRespectCounts[item.postId] ?? 0,
        item.respectCount
      );
    }
    writeLocalNotifState(myId, state);
  },

  markAllNotificationsRead(
    myId: string,
    items: SocialNotificationItem[]
  ): void {
    const state = readLocalNotifState(myId);
    for (const item of items) {
      if (item.type === 'follow' && item.actor?.id) {
        if (!state.dismissedFollowIds.includes(item.actor.id)) {
          state.dismissedFollowIds.push(item.actor.id);
        }
      } else if (
        item.type === 'respect' &&
        item.postId &&
        typeof item.respectCount === 'number'
      ) {
        state.seenRespectCounts[item.postId] = Math.max(
          state.seenRespectCounts[item.postId] ?? 0,
          item.respectCount
        );
      }
    }
    writeLocalNotifState(myId, state);
  },

  subscribeToSocialNotifications(
    myId: string,
    onChange: () => void
  ): () => void {
    const client = getSupabaseClient();
    let channel: ReturnType<SupabaseClient['channel']> | null = null;
    try {
      if (client) {
        channel = client
          .channel(`repzy-notifs-${myId}`)
          .on(
            'postgres_changes',
            {
              event: '*',
              schema: 'public',
              table: 'follows',
              filter: `following_id=eq.${myId}`,
            },
            () => onChange()
          )
          .on(
            'postgres_changes',
            {
              event: 'UPDATE',
              schema: 'public',
              table: 'shared_posts',
              filter: `author_id=eq.${myId}`,
            },
            () => onChange()
          )
          .subscribe();
      }
    } catch {
      channel = null;
    }

    const handleFocusOrOnline = () => onChange();
    window.addEventListener('focus', handleFocusOrOnline);
    window.addEventListener('online', handleFocusOrOnline);
    const intervalId = window.setInterval(onChange, 45_000);

    return () => {
      window.removeEventListener('focus', handleFocusOrOnline);
      window.removeEventListener('online', handleFocusOrOnline);
      window.clearInterval(intervalId);
      if (channel && client) {
        try {
          void client.removeChannel(channel);
        } catch {
          // Ignore channel cleanup failure
        }
      }
    };
  },

  subscribeToFeedPosts(
    authorIds: string[] | null,
    onNewPost: () => void
  ): () => void {
    const client = getSupabaseClient();
    if (!client) return () => {};

    const allowed = authorIds ? new Set(authorIds) : null;
    let channel: ReturnType<SupabaseClient['channel']> | null = null;
    try {
      channel = client
        .channel(`repzy-feed-${authorIds?.[0] ?? 'global'}`)
        .on(
          'postgres_changes',
          {
            event: 'INSERT',
            schema: 'public',
            table: 'shared_posts',
          },
          (payload) => {
            const authorId = (payload.new as { author_id?: string } | null)
              ?.author_id;
            if (!allowed || (authorId && allowed.has(authorId))) {
              onNewPost();
            }
          }
        )
        .subscribe();
    } catch {
      channel = null;
    }

    return () => {
      if (channel) {
        try {
          void client.removeChannel(channel);
        } catch {
          // Ignore channel cleanup failure
        }
      }
    };
  },

  subscribeToAthletesDirectory(onChange: () => void): () => void {
    const client = getSupabaseClient();
    if (!client) return () => {};

    let channel: ReturnType<SupabaseClient['channel']> | null = null;
    try {
      channel = client
        .channel('repzy-athletes-directory')
        .on(
          'postgres_changes',
          {
            event: '*',
            schema: 'public',
            table: 'athletes',
          },
          () => onChange()
        )
        .subscribe();
    } catch {
      channel = null;
    }

    return () => {
      if (channel) {
        try {
          void client.removeChannel(channel);
        } catch {
          // Ignore channel cleanup failure
        }
      }
    };
  },
};

