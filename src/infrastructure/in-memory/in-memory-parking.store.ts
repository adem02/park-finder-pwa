import type { ModerationLogEntry } from '@domain/moderation/log';
import type {
  ContentModeration,
  ModerationPanelSnapshot,
  ParkingVerification,
  TeamAccessSnapshot,
} from '@domain/moderation/moderation';
import type {
  PendingReportView,
  SanctionHistoryItem,
  TeamDecision,
} from '@domain/moderation/team';
import type { Availability } from '@domain/availability/availability';
import type { Comment } from '@domain/comment/comment';
import type { Coordinates } from '@domain/geo/coordinates';
import { ParkingDetails, RECENT_COMMENTS_COUNT } from '@domain/parking/parking-details';
import { ParkingSummary, type ParkingId } from '@domain/parking/parking-summary';
import { Author } from '@domain/user/author';
import { ParkingScore } from '@domain/vote/parking-score';
import { ParkingVotes, type VoteType } from '@domain/vote/parking-votes';

/** L'utilisateur de la démo : auteur des votes, signalements et commentaires faits dans l'app. */
export const DEMO_USER = Author.fromSnapshot({ id: 'demo-user', username: 'Vous', photoUrl: null });

export interface DemoParkingRecord {
  readonly id: ParkingId;
  readonly name: string;
  readonly totalSpots: number;
  readonly photos: readonly string[];
  /** Photos postées par DEMO_USER (retirables) ; les autres viennent de la communauté. */
  readonly myPhotos?: readonly string[];
  readonly coordinates: Coordinates;
  readonly addedBy: Author;
  readonly availability: Availability;
  readonly upvotes: number;
  readonly downvotes: number;
  /** Vote de DEMO_USER. */
  readonly userVote: VoteType | null;
  /** Du plus récent au plus ancien. */
  readonly comments: readonly Comment[];
  readonly createdAt: Date;
  /** Marqué « à vérifier » par l'équipe. */
  readonly verification?: ParkingVerification | null;
  /** Photos masquées par l'équipe (par URL, l'id d'une photo en démo). */
  readonly photoModeration?: Readonly<Record<string, ContentModeration>>;
  /**
   * Vue de l'équipe, par cible (`parking`, `comment:<id>`, `photo:<url>`) : signalements en attente
   * et décision prise (qui, avec quel rang).
   */
  readonly pendingReports?: Readonly<Record<string, readonly PendingReportView[]>>;
  readonly teamDecisions?: Readonly<Record<string, TeamDecision>>;
}

/** État partagé des gateways en mémoire (démo, tests). Seule pièce mutable de l'app. */
export class InMemoryParkingStore {
  private readonly records = new Map<ParkingId, DemoParkingRecord>();
  /** Signalements faits par DEMO_USER (pour son profil). */
  private reports = 0;
  /** Rôle de DEMO_USER et encart « Modération » de son profil (réglables pour les tests). */
  private access: TeamAccessSnapshot = { role: 'user', permissions: [] };
  private moderationPanel: ModerationPanelSnapshot = { sanctions: [], decisions: [] };
  /** Journal de démo, le plus récent d'abord. */
  private log: ModerationLogEntry[] = [];
  /** Sanctions de démo, par personne (la plus récente d'abord). */
  private readonly sanctionsByUser = new Map<string, SanctionHistoryItem[]>();

  constructor(records: readonly DemoParkingRecord[]) {
    for (const record of records) this.records.set(record.id, record);
  }

  /** Store construit à partir de résumés (tests) : sans auteur réel, commentaire ni vote. */
  static fromSummaries(parkings: readonly ParkingSummary[]): InMemoryParkingStore {
    return new InMemoryParkingStore(
      parkings.map((parking) => ({
        id: parking.id,
        name: parking.name,
        totalSpots: parking.totalSpots,
        photos: parking.coverPhoto ? [parking.coverPhoto] : [],
        coordinates: parking.coordinates,
        addedBy: DEMO_USER,
        availability: parking.availability,
        upvotes: parking.score.upvotes,
        downvotes: parking.score.downvotes,
        userVote: null,
        comments: [],
        createdAt: new Date(0),
      })),
    );
  }

  all(): DemoParkingRecord[] {
    return [...this.records.values()];
  }

  find(id: ParkingId): DemoParkingRecord | undefined {
    return this.records.get(id);
  }

  recordReport(): void {
    this.reports += 1;
  }

  get reportsCount(): number {
    return this.reports;
  }

  insert(record: DemoParkingRecord): void {
    this.records.set(record.id, record);
  }

  remove(id: ParkingId): void {
    this.records.delete(id);
  }

  get teamAccess(): TeamAccessSnapshot {
    return this.access;
  }

  setTeamAccess(access: TeamAccessSnapshot): void {
    this.access = access;
  }

  get moderation(): ModerationPanelSnapshot {
    return this.moderationPanel;
  }

  setModeration(panel: ModerationPanelSnapshot): void {
    this.moderationPanel = panel;
  }

  /** Signalements en attente, tous contenus confondus (compteur du bouton « Modération »). */
  pendingReportCount(): number {
    return this.all().reduce(
      (total, record) =>
        total +
        Object.values(record.pendingReports ?? {}).reduce((sum, list) => sum + list.length, 0),
      0,
    );
  }

  logEntries(): readonly ModerationLogEntry[] {
    return this.log;
  }

  appendLog(entry: ModerationLogEntry): void {
    this.log = [entry, ...this.log];
  }

  sanctionsOf(userId: string): SanctionHistoryItem[] {
    return this.sanctionsByUser.get(userId) ?? [];
  }

  allSanctions(): { userId: string; sanction: SanctionHistoryItem }[] {
    return [...this.sanctionsByUser.entries()].flatMap(([userId, list]) =>
      list.map((sanction) => ({ userId, sanction })),
    );
  }

  setSanctionsOf(userId: string, sanctions: SanctionHistoryItem[]): void {
    this.sanctionsByUser.set(userId, sanctions);
  }

  update(id: ParkingId, changes: Partial<Omit<DemoParkingRecord, 'id'>>): void {
    const record = this.records.get(id);
    if (record) this.records.set(id, { ...record, ...changes });
  }

  static toSummary(record: DemoParkingRecord, distanceMeters: number): ParkingSummary {
    return ParkingSummary.create({
      id: record.id,
      name: record.name,
      totalSpots: record.totalSpots,
      photos: record.photos,
      coordinates: record.coordinates,
      distanceMeters,
      availability: record.availability,
      score: ParkingScore.of(record.upvotes, record.downvotes),
      createdAt: record.createdAt,
      toVerify: Boolean(record.verification),
    });
  }

  static toDetails(record: DemoParkingRecord): ParkingDetails {
    return ParkingDetails.create({
      id: record.id,
      name: record.name,
      totalSpots: record.totalSpots,
      photos: record.photos.map((url) => ({
        id: url,
        url,
        isMine: record.myPhotos?.includes(url) ?? false,
        moderation: record.photoModeration?.[url] ?? null,
      })),
      coordinates: record.coordinates,
      addedBy: record.addedBy,
      availability: record.availability,
      votes: ParkingVotes.of(record.upvotes, record.downvotes, record.userVote),
      recentComments: record.comments.slice(0, RECENT_COMMENTS_COUNT),
      createdAt: record.createdAt,
      verification: record.verification ?? null,
    });
  }
}
