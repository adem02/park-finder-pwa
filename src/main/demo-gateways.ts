import type { Clock } from '@application/ports/clock.port';
import { FakeGeolocation } from '@infrastructure/in-memory/fake-geolocation';
import { InMemoryGeocodingGateway } from '@infrastructure/in-memory/in-memory-geocoding.gateway';
import {
  DEMO_ACCOUNT,
  InMemoryAuthGateway,
  neverExpires,
} from '@infrastructure/in-memory/in-memory-auth.gateway';
import { InMemoryCommentGateway } from '@infrastructure/in-memory/in-memory-comment.gateway';
import { InMemoryModerationGateway } from '@infrastructure/in-memory/in-memory-moderation.gateway';
import { InMemoryParkingGateway } from '@infrastructure/in-memory/in-memory-parking.gateway';
import { InMemoryProblemReportGateway } from '@infrastructure/in-memory/in-memory-problem-report.gateway';
import { InMemoryProfileGateway } from '@infrastructure/in-memory/in-memory-profile.gateway';
import { InMemoryTeamGateway } from '@infrastructure/in-memory/in-memory-team.gateway';
import { InMemoryVoteGateway } from '@infrastructure/in-memory/in-memory-vote.gateway';
import {
  REIMS_DEMO_POSITION,
  createReimsDemoStore,
} from '@infrastructure/in-memory/reims-demo-parkings';
import type { Gateways } from './gateways';

export { DEMO_ACCOUNT };

/**
 * Mode démo : parkings de Reims en mémoire, utilisateur placé au centre de Reims. Module chargé à
 * la demande par `createContainer` : absent du téléchargement d'un build branché sur l'API.
 */
export function createDemoGateways(clock: Clock): Gateways {
  const store = createReimsDemoStore(clock.now());
  return {
    auth: new InMemoryAuthGateway(),
    sessionExpiry: neverExpires,
    parkings: new InMemoryParkingGateway(store, clock),
    profiles: new InMemoryProfileGateway(store, clock, DEMO_ACCOUNT.email),
    votes: new InMemoryVoteGateway(store),
    comments: new InMemoryCommentGateway(store, clock),
    problemReports: new InMemoryProblemReportGateway(store),
    moderation: new InMemoryModerationGateway(store, clock),
    team: new InMemoryTeamGateway(store, clock),
    geolocation: FakeGeolocation.at(REIMS_DEMO_POSITION),
    geocoding: new InMemoryGeocodingGateway(),
  };
}
