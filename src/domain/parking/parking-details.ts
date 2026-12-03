import {
  Availability,
  type AvailabilityLevel,
  type AvailabilitySnapshot,
} from '../availability/availability';
import { SpotCount, type InvalidReportError } from '../availability/spot-count';
import { Comment, type CommentSnapshot } from '../comment/comment';
import { Coordinates, type CoordinatesSnapshot } from '../geo/coordinates';
import type { ParkingVerification } from '../moderation/moderation';
import type { Result } from '../shared/result';
import { Author, type AuthorSnapshot } from '../user/author';
import { ParkingVotes, type ParkingVotesSnapshot } from '../vote/parking-votes';
import { PARKING_MAX_PHOTOS } from './new-parking';
import type { ParkingPhoto } from './parking-photo';
import type { ParkingId } from './parking-summary';
import type { PinState } from './pin-state';
import { DEFAULT_PARKING_KIND, type ParkingKind } from './parking-kind';
import { TOTALLY_FREE, type FreeConditions } from './free-conditions';

/** Nombre de commentaires montrés sur la page détail (docs/decisions.md). */
export const RECENT_COMMENTS_COUNT = 3;

export interface ParkingDetailsProps {
  readonly id: ParkingId;
  readonly name: string;
  readonly totalSpots: number;
  readonly photos: readonly ParkingPhoto[];
  readonly coordinates: Coordinates;
  readonly addedBy: Author;
  readonly availability: Availability;
  readonly votes: ParkingVotes;
  readonly recentComments: readonly Comment[];
  readonly createdAt: Date;
  /** Marqué « à vérifier » par l'équipe (bandeau pour tous) ; absent : non. */
  readonly verification?: ParkingVerification | null;
  /** Parking ou places en rue ; absent : parking. */
  readonly kind?: ParkingKind;
  /** Totalement ou partiellement gratuit ; absent : totalement gratuit. */
  readonly freeConditions?: FreeConditions;
}

export interface ParkingDetailsSnapshot {
  readonly id: ParkingId;
  readonly name: string;
  readonly totalSpots: number;
  readonly photos: readonly ParkingPhoto[];
  readonly coordinates: CoordinatesSnapshot;
  readonly addedBy: AuthorSnapshot;
  readonly availability: AvailabilitySnapshot;
  readonly votes: ParkingVotesSnapshot;
  readonly recentComments: readonly CommentSnapshot[];
  readonly createdAt: string;
  readonly verification?: ParkingVerification | null;
  readonly kind?: ParkingKind;
  readonly freeConditions?: FreeConditions;
}

/** Un parking vu en détail : photos, auteur, votes de l'utilisateur, derniers commentaires. */
export class ParkingDetails {
  private constructor(private readonly props: ParkingDetailsProps) {}

  static create(props: ParkingDetailsProps): ParkingDetails {
    return new ParkingDetails(props);
  }

  static fromSnapshot(snapshot: ParkingDetailsSnapshot): ParkingDetails {
    return new ParkingDetails({
      id: snapshot.id,
      name: snapshot.name,
      totalSpots: snapshot.totalSpots,
      photos: snapshot.photos,
      coordinates: Coordinates.fromSnapshot(snapshot.coordinates),
      addedBy: Author.fromSnapshot(snapshot.addedBy),
      availability: Availability.fromSnapshot(snapshot.availability),
      votes: ParkingVotes.fromSnapshot(snapshot.votes),
      recentComments: snapshot.recentComments.map((comment) => Comment.fromSnapshot(comment)),
      createdAt: new Date(snapshot.createdAt),
      verification: snapshot.verification ?? null,
      kind: snapshot.kind ?? DEFAULT_PARKING_KIND,
      freeConditions: snapshot.freeConditions ?? TOTALLY_FREE,
    });
  }

  get id(): ParkingId {
    return this.props.id;
  }

  get name(): string {
    return this.props.name;
  }

  get totalSpots(): number {
    return this.props.totalSpots;
  }

  get photos(): readonly ParkingPhoto[] {
    return this.props.photos;
  }

  /** Places libres pour de nouvelles photos (3 au plus par parking). */
  get remainingPhotoSlots(): number {
    // Seules les photos visibles comptent, comme côté API : l'auteur reçoit aussi sa photo masquée.
    const visible = this.props.photos.filter((photo) => !photo.moderation).length;
    return Math.max(0, PARKING_MAX_PHOTOS - visible);
  }

  get coordinates(): Coordinates {
    return this.props.coordinates;
  }

  get addedBy(): Author {
    return this.props.addedBy;
  }

  get availability(): Availability {
    return this.props.availability;
  }

  get votes(): ParkingVotes {
    return this.props.votes;
  }

  get recentComments(): readonly Comment[] {
    return this.props.recentComments;
  }

  /** « À vérifier » : le parking reste affiché, avec le motif et la note pour tous. */
  get kind(): ParkingKind {
    return this.props.kind ?? DEFAULT_PARKING_KIND;
  }

  get freeConditions(): FreeConditions {
    return this.props.freeConditions ?? TOTALLY_FREE;
  }

  get verification(): ParkingVerification | null {
    return this.props.verification ?? null;
  }

  isVerified(): boolean {
    return this.props.votes.score.isVerified();
  }

  availableSpotsAt(now: Date): number | null {
    return this.props.availability.spotsAt(now);
  }

  availabilityLevel(now: Date): AvailabilityLevel {
    return this.props.availability.level(this.props.totalSpots, now);
  }

  pinState(now: Date): PinState {
    return this.props.availability.pinState(now);
  }

  validateReportedSpots(spots: number): Result<SpotCount, InvalidReportError> {
    return SpotCount.create(spots, this.props.totalSpots);
  }

  withVotes(votes: ParkingVotes): ParkingDetails {
    return new ParkingDetails({ ...this.props, votes });
  }

  withReport(spots: SpotCount, reportedAt: Date): ParkingDetails {
    return new ParkingDetails({
      ...this.props,
      availability: Availability.reported(spots.value, reportedAt),
    });
  }

  toSnapshot(): ParkingDetailsSnapshot {
    const { props } = this;
    return {
      id: props.id,
      name: props.name,
      totalSpots: props.totalSpots,
      photos: props.photos,
      coordinates: props.coordinates.toSnapshot(),
      addedBy: props.addedBy.toSnapshot(),
      availability: props.availability.toSnapshot(),
      votes: props.votes.toSnapshot(),
      recentComments: props.recentComments.map((comment) => comment.toSnapshot()),
      createdAt: props.createdAt.toISOString(),
      verification: props.verification ?? null,
      kind: props.kind ?? DEFAULT_PARKING_KIND,
      freeConditions: props.freeConditions ?? TOTALLY_FREE,
    };
  }
}
