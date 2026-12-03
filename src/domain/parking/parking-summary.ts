import {
  Availability,
  type AvailabilityLevel,
  type AvailabilitySnapshot,
} from '../availability/availability';
import { Coordinates, type CoordinatesSnapshot } from '../geo/coordinates';
import { ParkingScore } from '../vote/parking-score';
import { DEFAULT_PARKING_KIND, type ParkingKind } from './parking-kind';
import { TOTALLY_FREE, type FreeConditions } from './free-conditions';
import type { PinState } from './pin-state';

export type ParkingId = string;

export interface ParkingSummaryProps {
  readonly id: ParkingId;
  readonly name: string;
  readonly totalSpots: number;
  readonly photos: readonly string[];
  readonly coordinates: Coordinates;
  readonly distanceMeters: number;
  readonly availability: Availability;
  readonly score: ParkingScore;
  readonly createdAt: Date;
  /** Marqué « à vérifier » par l'équipe : pastille dans la liste. */
  readonly toVerify?: boolean;
  /** Parking ou places en rue ; absent : parking. */
  readonly kind?: ParkingKind;
  /** Totalement ou partiellement gratuit ; absent : totalement gratuit. */
  readonly freeConditions?: FreeConditions;
}

/** Forme sérialisable, stockée dans le cache TanStack Query (et sa persistance hors ligne). */
export interface ParkingSummarySnapshot {
  readonly id: ParkingId;
  readonly name: string;
  readonly totalSpots: number;
  readonly photos: readonly string[];
  readonly coordinates: CoordinatesSnapshot;
  readonly distanceMeters: number;
  readonly availability: AvailabilitySnapshot;
  readonly upvotes: number;
  readonly downvotes: number;
  readonly createdAt: string;
  readonly toVerify?: boolean;
  readonly kind?: ParkingKind;
  readonly freeConditions?: FreeConditions;
}

/** Un parking tel qu'il apparaît dans une recherche à proximité (carte, liste). */
export class ParkingSummary {
  private constructor(private readonly props: ParkingSummaryProps) {}

  static create(props: ParkingSummaryProps): ParkingSummary {
    return new ParkingSummary(props);
  }

  static fromSnapshot(snapshot: ParkingSummarySnapshot): ParkingSummary {
    return new ParkingSummary({
      id: snapshot.id,
      name: snapshot.name,
      totalSpots: snapshot.totalSpots,
      photos: snapshot.photos,
      coordinates: Coordinates.fromSnapshot(snapshot.coordinates),
      distanceMeters: snapshot.distanceMeters,
      availability: Availability.fromSnapshot(snapshot.availability),
      score: ParkingScore.of(snapshot.upvotes, snapshot.downvotes),
      createdAt: new Date(snapshot.createdAt),
      toVerify: snapshot.toVerify ?? false,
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

  get kind(): ParkingKind {
    return this.props.kind ?? DEFAULT_PARKING_KIND;
  }

  get freeConditions(): FreeConditions {
    return this.props.freeConditions ?? TOTALLY_FREE;
  }

  get coordinates(): Coordinates {
    return this.props.coordinates;
  }

  get distanceMeters(): number {
    return this.props.distanceMeters;
  }

  /** Marqué « à vérifier » : il reste dans la liste, avec une pastille. */
  isToVerify(): boolean {
    return this.props.toVerify ?? false;
  }

  get coverPhoto(): string | null {
    return this.props.photos[0] ?? null;
  }

  get availability(): Availability {
    return this.props.availability;
  }

  get score(): ParkingScore {
    return this.props.score;
  }

  get createdAt(): Date {
    return this.props.createdAt;
  }

  isVerified(): boolean {
    return this.props.score.isVerified();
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

  /** Copie du parking, vu depuis une autre position. */
  withDistance(distanceMeters: number): ParkingSummary {
    return new ParkingSummary({ ...this.props, distanceMeters });
  }

  toSnapshot(): ParkingSummarySnapshot {
    const { props } = this;
    return {
      id: props.id,
      name: props.name,
      totalSpots: props.totalSpots,
      photos: props.photos,
      coordinates: props.coordinates.toSnapshot(),
      distanceMeters: props.distanceMeters,
      availability: props.availability.toSnapshot(),
      upvotes: props.score.upvotes,
      downvotes: props.score.downvotes,
      createdAt: props.createdAt.toISOString(),
      toVerify: props.toVerify ?? false,
      kind: props.kind ?? DEFAULT_PARKING_KIND,
      freeConditions: props.freeConditions ?? TOTALLY_FREE,
    };
  }
}
