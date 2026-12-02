/**
 * REPZY — Couche de Stockage Local-First
 * --------------------------------------
 * Zéro configuration requise : fonctionne 100 % hors ligne dès le premier lancement.
 */

import Dexie, { type EntityTable } from 'dexie';
import type {
  EntreePesee,
  ProfilUtilisateur,
  SerieRealisee,
  ZoneCorps,
} from '../lib/fitnessEngine';
import type {
  CardioActivityType,
  KmSplit,
} from '../lib/cardioEngine';

export interface ProfilRecord extends ProfilUtilisateur {
  id: number; // Toujours 1 (profil local principal)
}

/**
 * Série enrichie avec la déclaration "Annoncé vs Réalisé".
 * Conserve la compatibilité avec `SerieRealisee` (repsPrevues, repsRealisees, chargeKg, validee).
 */
export interface SerieDeclaree extends SerieRealisee {
  plannedReps: number;
  plannedWeight: number;
  completedReps: number;
  completedWeight: number;
}

export interface ExerciceSeanceRecord {
  exerciceId: string;
  nom: string;
  groupeMusculaire: string;
  zoneCorps: ZoneCorps;
  seriesPrevues: number;
  series: SerieDeclaree[];
  meilleur1RM: number;
  surchargeSuggereeKg: number;
  disciplineRatePct?: number;
}

export interface SeanceEnregistree {
  id?: number;
  dateISO: string; // YYYY-MM-DD
  horodatageISO: string; // ISO complet (fin de séance)
  startedAt?: string; // ISO exact de début ("Commencer la séance")
  endedAt?: string; // ISO exact de fin ("Fini")
  durationSeconds?: number; // Durée réelle en secondes
  dureeMinutes: number;
  programmeId: string;
  programmeNom: string;
  volumeTotalKg: number;
  totalBodyweightReps?: number;
  totalReps?: number;
  hasPhotoFinish?: boolean;
  antiCheatStatus?: 'verified_photo' | 'realistic_no_photo' | 'unrealistic_time';
  pointsMultiplier?: number; // 1 (Photo Finish + chrono réaliste), 0.6 (sans photo), 0 (chrono irréaliste)
  disciplineRatePct?: number;
  plannedSessionId?: number;
  musclesWorked?: string[];
  exercices: ExerciceSeanceRecord[];
}

export type StatutSeancePlanifiee =
  | 'planifiee'
  | 'terminee'
  | 'reportee'
  | 'repos';

export interface SeancePlanifiee {
  id?: number;
  dateISO: string; // YYYY-MM-DD
  plannedTime: string; // ex. "18:30"
  programmeId: string;
  programmeNom: string;
  status: StatutSeancePlanifiee;
  rescheduledFromISO?: string; // Trace du jour d'origine en cas de report
  rescheduledToISO?: string; // Trace du jour cible sur l'entrée marquée "reportee"
  completedWorkoutId?: number;
  note?: string;
}

export interface MensurationRecord {
  id?: number;
  dateISO: string; // YYYY-MM-DD
  poitrineCm?: number;
  tailleCm?: number;
  brasCm?: number;
  cuisseCm?: number;
  epaulesCm?: number;
  note?: string;
}

export interface PhotoProgressionRecord {
  id?: number;
  dateISO: string; // YYYY-MM-DD
  dataUrl: string; // Compressée WebP/JPEG via <canvas> max 1080px
  poidsKg?: number;
  note?: string;
}

export interface CardioRouteCoord {
  lat: number;
  lon: number;
}

export interface CardioSessionRecord {
  id?: number;
  dateISO: string; // YYYY-MM-DD
  startedAt: string; // ISO
  endedAt: string; // ISO
  activity: CardioActivityType;
  distanceKm: number;
  durationSeconds: number;
  avgSpeedKmh: number;
  avgPaceFormatted: string;
  caloriesKcal: number;
  splits: KmSplit[];
  routePoints: CardioRouteCoord[];
  isManualMode: boolean;
}

export interface OfflineActivityPhotoRecord {
  id?: number;
  dateISO: string; // YYYY-MM-DD
  createdAtISO: string;
  activityType: 'workout' | 'cardio' | 'note' | 'file';
  title: string;
  summary: string;
  note?: string;
  imageDataUrl: string;
}

export interface RepzyBackupSnapshot {
  app: 'REPZY';
  schemaVersion: number;
  exportedAtISO: string;
  profile: ProfilUtilisateur | null;
  weighIns: EntreePesee[];
  workouts: SeanceEnregistree[];
  plannedSessions?: SeancePlanifiee[];
  measurements?: MensurationRecord[];
  progressPhotos?: PhotoProgressionRecord[];
  cardioSessions?: CardioSessionRecord[];
  offlineActivityPhotos?: OfflineActivityPhotoRecord[];
}

class RepzyDatabase extends Dexie {
  profile!: EntityTable<ProfilRecord, 'id'>;
  weighIns!: EntityTable<EntreePesee, 'id'>;
  workouts!: EntityTable<SeanceEnregistree, 'id'>;
  plannedSessions!: EntityTable<SeancePlanifiee, 'id'>;
  measurements!: EntityTable<MensurationRecord, 'id'>;
  progressPhotos!: EntityTable<PhotoProgressionRecord, 'id'>;
  cardioSessions!: EntityTable<CardioSessionRecord, 'id'>;
  offlineActivityPhotos!: EntityTable<OfflineActivityPhotoRecord, 'id'>;

  constructor() {
    super('RepzyLocalDB');
    this.version(1).stores({
      profile: 'id',
      weighIns: '++id, dateISO',
      workouts: '++id, dateISO, programmeId',
    });
    this.version(2).stores({
      profile: 'id',
      weighIns: '++id, dateISO',
      workouts: '++id, dateISO, programmeId',
      plannedSessions: '++id, dateISO, status',
    });
    this.version(3).stores({
      profile: 'id',
      weighIns: '++id, dateISO',
      workouts: '++id, dateISO, programmeId',
      plannedSessions: '++id, dateISO, status',
      measurements: '++id, dateISO',
      progressPhotos: '++id, dateISO',
    });
    this.version(4).stores({
      profile: 'id',
      weighIns: '++id, dateISO',
      workouts: '++id, dateISO, programmeId',
      plannedSessions: '++id, dateISO, status',
      measurements: '++id, dateISO',
      progressPhotos: '++id, dateISO',
      cardioSessions: '++id, dateISO, activity',
    });
    this.version(5).stores({
      profile: 'id',
      weighIns: '++id, dateISO',
      workouts: '++id, dateISO, programmeId',
      plannedSessions: '++id, dateISO, status',
      measurements: '++id, dateISO',
      progressPhotos: '++id, dateISO',
      cardioSessions: '++id, dateISO, activity',
      offlineActivityPhotos: '++id, dateISO, activityType',
    });
  }
}

const db = new RepzyDatabase();

export function createDefaultProfile(firstName = ''): ProfilUtilisateur {
  const todayISO = new Date().toISOString().slice(0, 10);
  return {
    nom: firstName,
    sexe: 'homme',
    age: 0,
    tailleCm: 0,
    poidsInitialKg: 0,
    poidsActuelKg: 0,
    poidsCibleKg: 0,
    niveauActivite: 'modere',
    morphologie: 'ectomorphe',
    objectif: 'prise_de_masse',
    dateDebutISO: todayISO,
    ajustementCaloriqueActif: 0,
  };
}

export function isProfileComplete(profile: ProfilUtilisateur | null): boolean {
  if (!profile) return false;
  return (
    profile.age >= 14 &&
    profile.tailleCm >= 120 &&
    profile.poidsActuelKg >= 30 &&
    profile.poidsCibleKg >= 30
  );
}

export function hasPersonalizedName(profile: ProfilUtilisateur | null): boolean {
  const trimmed = profile?.nom?.trim() ?? '';
  return trimmed.length >= 2 && trimmed !== 'Athlète REPZY';
}

class StorageService {
  async getProfile(): Promise<ProfilUtilisateur | null> {
    const record = await db.profile.get(1);
    if (!record) return null;
    const { id: _ignored, ...profil } = record;
    return profil;
  }

  async saveProfile(profil: ProfilUtilisateur): Promise<ProfilUtilisateur> {
    await db.profile.put({ ...profil, id: 1 });
    return profil;
  }

  async getWeighIns(): Promise<EntreePesee[]> {
    return db.weighIns.orderBy('dateISO').toArray();
  }

  async addWeighIn(entry: Omit<EntreePesee, 'id'>): Promise<number> {
    const existing = await db.weighIns
      .where('dateISO')
      .equals(entry.dateISO)
      .first();
    let id: number;
    if (existing?.id !== undefined) {
      await db.weighIns.update(existing.id, {
        poidsKg: entry.poidsKg,
        note: entry.note,
      });
      id = existing.id;
    } else {
      id = (await db.weighIns.add(entry)) as number;
    }

    const all = await this.getWeighIns();
    const latest = all[all.length - 1];
    const currentProfile = await this.getProfile();
    if (currentProfile && latest) {
      await this.saveProfile({
        ...currentProfile,
        poidsActuelKg: latest.poidsKg,
      });
    }

    return id;
  }

  async deleteWeighIn(id: number): Promise<void> {
    await db.weighIns.delete(id);
  }

  async getWorkouts(): Promise<SeanceEnregistree[]> {
    return db.workouts.orderBy('dateISO').reverse().toArray();
  }

  async saveWorkout(workout: Omit<SeanceEnregistree, 'id'>): Promise<number> {
    if (workout.antiCheatStatus === 'unrealistic_time') {
      throw new Error('Séance non validée : chrono trop court.');
    }
    const workoutId = (await db.workouts.add(workout)) as number;

    // Si une séance était planifiée pour ce jour (ou liée par plannedSessionId), on la marque terminée
    if (workout.plannedSessionId !== undefined) {
      await db.plannedSessions.update(workout.plannedSessionId, {
        status: 'terminee',
        completedWorkoutId: workoutId,
      });
    } else {
      const plannedToday = await db.plannedSessions
        .where('dateISO')
        .equals(workout.dateISO)
        .filter((s) => s.status === 'planifiee')
        .first();
      if (plannedToday?.id !== undefined) {
        await db.plannedSessions.update(plannedToday.id, {
          status: 'terminee',
          completedWorkoutId: workoutId,
        });
      }
    }

    return workoutId;
  }

  async markWorkoutPhotoFinishVerified(workoutId: number): Promise<void> {
    const existing = await db.workouts.get(workoutId);
    if (!existing) return;
    if (existing.antiCheatStatus === 'unrealistic_time') return;
    await db.workouts.update(workoutId, {
      hasPhotoFinish: true,
      antiCheatStatus: 'verified_photo',
      pointsMultiplier: 1,
    });
  }

  async deleteWorkout(id: number): Promise<void> {
    await db.workouts.delete(id);
  }

  // ==========================================================================
  // CALENDRIER FLEXIBLE (SÉANCES PLANIFIÉES & REPORTS)
  // ==========================================================================

  async getPlannedSessions(): Promise<SeancePlanifiee[]> {
    return db.plannedSessions.orderBy('dateISO').toArray();
  }

  async addPlannedSession(
    session: Omit<SeancePlanifiee, 'id'>
  ): Promise<number> {
    return (await db.plannedSessions.add(session)) as number;
  }

  async updatePlannedSession(
    id: number,
    patch: Partial<SeancePlanifiee>
  ): Promise<void> {
    await db.plannedSessions.update(id, patch);
  }

  async deletePlannedSession(id: number): Promise<void> {
    await db.plannedSessions.delete(id);
  }

  /**
   * Reporte une séance planifiée vers un autre jour (ex. lendemain) tout en
   * conservant la trace "reportée" sur le jour initial dans l'historique.
   */
  async reschedulePlannedSession(
    id: number,
    newDateISO: string,
    newPlannedTime?: string
  ): Promise<number | null> {
    const original = await db.plannedSessions.get(id);
    if (!original) return null;

    let newId: number | null = null;
    await db.transaction('rw', db.plannedSessions, async () => {
      await db.plannedSessions.update(id, {
        status: 'reportee',
        rescheduledToISO: newDateISO,
      });

      newId = (await db.plannedSessions.add({
        dateISO: newDateISO,
        plannedTime: newPlannedTime || original.plannedTime,
        programmeId: original.programmeId,
        programmeNom: original.programmeNom,
        status: 'planifiee',
        rescheduledFromISO: original.dateISO,
        note: original.note,
      })) as number;
    });

    return newId;
  }

  /**
   * Retourne les meilleurs 1RM historiques par exercice (avant la séance en cours)
   * afin de détecter les nouveaux records personnels (PR) en fin de séance.
   */
  async getBest1RMMap(): Promise<Record<string, number>> {
    const workouts = await this.getWorkouts();
    const map: Record<string, number> = {};
    for (const w of workouts) {
      for (const ex of w.exercices) {
        const key = ex.nom.trim().toLowerCase();
        if (ex.meilleur1RM > (map[key] ?? 0)) {
          map[key] = ex.meilleur1RM;
        }
      }
    }
    return map;
  }

  async getRecommendedLoadForExercise(
    exerciceId: string,
    fallbackKg: number
  ): Promise<number> {
    const workouts = await this.getWorkouts();
    for (const workout of workouts) {
      const found = workout.exercices.find((ex) => ex.exerciceId === exerciceId);
      if (found) {
        return found.surchargeSuggereeKg;
      }
    }
    return fallbackKg;
  }

  // ==========================================================================
  // MENSURATIONS CORPORELLES & COFFRE-FORT PHOTO AVANT/APRÈS (100 % LOCAL)
  // ==========================================================================

  async getMeasurements(): Promise<MensurationRecord[]> {
    return db.measurements.orderBy('dateISO').toArray();
  }

  async addMeasurement(
    entry: Omit<MensurationRecord, 'id'>
  ): Promise<number> {
    const existing = await db.measurements
      .where('dateISO')
      .equals(entry.dateISO)
      .first();
    if (existing?.id !== undefined) {
      await db.measurements.update(existing.id, entry);
      return existing.id;
    }
    return (await db.measurements.add(entry)) as number;
  }

  async deleteMeasurement(id: number): Promise<void> {
    await db.measurements.delete(id);
  }

  async getProgressPhotos(): Promise<PhotoProgressionRecord[]> {
    return db.progressPhotos.orderBy('dateISO').toArray();
  }

  async addProgressPhoto(
    entry: Omit<PhotoProgressionRecord, 'id'>
  ): Promise<number> {
    return (await db.progressPhotos.add(entry)) as number;
  }

  async deleteProgressPhoto(id: number): Promise<void> {
    await db.progressPhotos.delete(id);
  }

  // ==========================================================================
  // SORTIES CARDIO (COURSE & VÉLO GPS / TAPIS)
  // ==========================================================================

  async getCardioSessions(): Promise<CardioSessionRecord[]> {
    return db.cardioSessions.orderBy('dateISO').reverse().toArray();
  }

  async saveCardioSession(
    session: Omit<CardioSessionRecord, 'id'>
  ): Promise<number> {
    return (await db.cardioSessions.add(session)) as number;
  }

  async deleteCardioSession(id: number): Promise<void> {
    await db.cardioSessions.delete(id);
  }

  async exportSnapshot(): Promise<RepzyBackupSnapshot> {
    const [
      profile,
      weighIns,
      workouts,
      plannedSessions,
      measurements,
      progressPhotos,
      cardioSessions,
      offlineActivityPhotos,
    ] = await Promise.all([
      this.getProfile(),
      this.getWeighIns(),
      this.getWorkouts(),
      this.getPlannedSessions(),
      this.getMeasurements(),
      this.getProgressPhotos(),
      this.getCardioSessions(),
      this.getOfflineActivityPhotos(),
    ]);

    return {
      app: 'REPZY',
      schemaVersion: 5,
      exportedAtISO: new Date().toISOString(),
      profile,
      weighIns,
      workouts,
      plannedSessions,
      measurements,
      progressPhotos,
      cardioSessions,
      offlineActivityPhotos,
    };
  }

  async exportToJSON(): Promise<string> {
    const snapshot = await this.exportSnapshot();
    return JSON.stringify(snapshot, null, 2);
  }

  async importFromJSON(rawJson: string): Promise<RepzyBackupSnapshot> {
    let parsed: unknown;
    try {
      parsed = JSON.parse(rawJson);
    } catch {
      throw new Error(
        'Fichier de sauvegarde invalide : impossible de lire le contenu.'
      );
    }

    if (
      !parsed ||
      typeof parsed !== 'object' ||
      (parsed as Partial<RepzyBackupSnapshot>).app !== 'REPZY'
    ) {
      throw new Error(
        'Ce fichier ne correspond pas à une sauvegarde REPZY valide.'
      );
    }

    const snapshot = parsed as RepzyBackupSnapshot;
    const weighIns = Array.isArray(snapshot.weighIns) ? snapshot.weighIns : [];
    const workouts = Array.isArray(snapshot.workouts) ? snapshot.workouts : [];
    const plannedSessions = Array.isArray(snapshot.plannedSessions)
      ? snapshot.plannedSessions
      : [];
    const measurements = Array.isArray(snapshot.measurements)
      ? snapshot.measurements
      : [];
    const progressPhotos = Array.isArray(snapshot.progressPhotos)
      ? snapshot.progressPhotos
      : [];
    const cardioSessions = Array.isArray(snapshot.cardioSessions)
      ? snapshot.cardioSessions
      : [];
    const offlineActivityPhotos = Array.isArray(snapshot.offlineActivityPhotos)
      ? snapshot.offlineActivityPhotos
      : [];

    await db.transaction(
      'rw',
      [
        db.profile,
        db.weighIns,
        db.workouts,
        db.plannedSessions,
        db.measurements,
        db.progressPhotos,
        db.cardioSessions,
        db.offlineActivityPhotos,
      ],
      async () => {
        await db.profile.clear();
        await db.weighIns.clear();
        await db.workouts.clear();
        await db.plannedSessions.clear();
        await db.measurements.clear();
        await db.progressPhotos.clear();
        await db.cardioSessions.clear();
        await db.offlineActivityPhotos.clear();

        if (snapshot.profile) {
          await db.profile.put({ ...snapshot.profile, id: 1 });
        }

        if (weighIns.length > 0) {
          const cleanWeighIns = weighIns.map(({ id: _id, ...rest }) => rest);
          await db.weighIns.bulkAdd(cleanWeighIns);
        }

        if (workouts.length > 0) {
          const cleanWorkouts = workouts.map(({ id: _id, ...rest }) => rest);
          await db.workouts.bulkAdd(cleanWorkouts);
        }

        if (plannedSessions.length > 0) {
          const cleanPlanned = plannedSessions.map(
            ({ id: _id, ...rest }) => rest
          );
          await db.plannedSessions.bulkAdd(cleanPlanned);
        }

        if (measurements.length > 0) {
          const cleanM = measurements.map(({ id: _id, ...rest }) => rest);
          await db.measurements.bulkAdd(cleanM);
        }

        if (progressPhotos.length > 0) {
          const cleanP = progressPhotos.map(({ id: _id, ...rest }) => rest);
          await db.progressPhotos.bulkAdd(cleanP);
        }

        if (cardioSessions.length > 0) {
          const cleanC = cardioSessions.map(({ id: _id, ...rest }) => rest);
          await db.cardioSessions.bulkAdd(cleanC);
        }

        if (offlineActivityPhotos.length > 0) {
          const cleanO = offlineActivityPhotos.map(
            ({ id: _id, ...rest }) => rest
          );
          await db.offlineActivityPhotos.bulkAdd(cleanO);
        }
      }
    );

    return this.exportSnapshot();
  }

  async getOfflineActivityPhotos(): Promise<OfflineActivityPhotoRecord[]> {
    return db.offlineActivityPhotos.orderBy('dateISO').reverse().toArray();
  }

  async saveOfflineActivityPhoto(
    photo: Omit<OfflineActivityPhotoRecord, 'id'>
  ): Promise<number> {
    const id = await db.offlineActivityPhotos.add(photo);
    return Number(id);
  }

  async deleteOfflineActivityPhoto(id: number): Promise<void> {
    await db.offlineActivityPhotos.delete(id);
  }

  async clearAllData(): Promise<void> {
    await db.transaction(
      'rw',
      [
        db.profile,
        db.weighIns,
        db.workouts,
        db.plannedSessions,
        db.measurements,
        db.progressPhotos,
        db.cardioSessions,
        db.offlineActivityPhotos,
      ],
      async () => {
        await db.profile.clear();
        await db.weighIns.clear();
        await db.workouts.clear();
        await db.plannedSessions.clear();
        await db.measurements.clear();
        await db.progressPhotos.clear();
        await db.cardioSessions.clear();
        await db.offlineActivityPhotos.clear();
      }
    );
  }
}

export const storageService = new StorageService();
