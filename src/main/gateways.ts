import type { GeocodingGateway } from '@application/ports/geocoding.gateway';
import type { AuthGateway } from '@application/ports/auth.gateway';
import type { CommentGateway } from '@application/ports/comment.gateway';
import type { GeolocationPort } from '@application/ports/geolocation.port';
import type { ParkingGateway } from '@application/ports/parking.gateway';
import type { ProfileGateway } from '@application/ports/profile.gateway';
import type { SessionExpiryPort } from '@application/ports/session-expiry.port';
import type { VoteGateway } from '@application/ports/vote.gateway';
import type { ProblemReportGateway } from '@application/ports/problem-report.gateway';
import type { ModerationGateway } from '@application/ports/moderation.gateway';
import type { TeamGateway } from '@application/ports/team.gateway';

/** Les passerelles d'une source de données (API ou démo), assemblées par `createContainer`. */
export interface Gateways {
  readonly auth: AuthGateway;
  readonly sessionExpiry: SessionExpiryPort;
  readonly parkings: ParkingGateway;
  readonly profiles: ProfileGateway;
  readonly votes: VoteGateway;
  readonly comments: CommentGateway;
  readonly problemReports: ProblemReportGateway;
  readonly moderation: ModerationGateway;
  readonly team: TeamGateway;
  readonly geolocation: GeolocationPort;
  readonly geocoding: GeocodingGateway;
}
