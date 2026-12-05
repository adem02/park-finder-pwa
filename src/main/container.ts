import { Login } from '@application/auth/login.use-case';
import { DeleteAccount } from '@application/auth/delete-account.use-case';
import { Logout } from '@application/auth/logout.use-case';
import { Register } from '@application/auth/register.use-case';
import { RestoreSession } from '@application/auth/restore-session.use-case';
import { AddParking } from '@application/parking/add-parking.use-case';
import { AddParkingPhotos } from '@application/parking/add-parking-photos.use-case';
import { DeleteParking } from '@application/parking/delete-parking.use-case';
import { RemoveParkingPhoto } from '@application/parking/remove-parking-photo.use-case';
import { PreparePhoto } from '@application/parking/prepare-photo.use-case';
import { GetLeaderboard } from '@application/profile/get-leaderboard.use-case';
import { GetMyProfile } from '@application/profile/get-my-profile.use-case';
import { UpdateProfile } from '@application/profile/update-profile.use-case';
import { ReportAvailability } from '@application/availability/report-availability.use-case';
import { ListParkingComments } from '@application/comment/list-parking-comments.use-case';
import { PostComment } from '@application/comment/post-comment.use-case';
import { LocateUser } from '@application/location/locate-user.use-case';
import { WatchUserPosition } from '@application/location/watch-user-position.use-case';
import { GetDirections } from '@application/navigation/get-directions.use-case';
import { FindNearbyParkings } from '@application/parking/find-nearby-parkings.use-case';
import { GetParkingDetails } from '@application/parking/get-parking-details.use-case';
import { ReportProblem } from '@application/report/report-problem.use-case';
import { ToggleVote } from '@application/vote/toggle-vote.use-case';
import { BrowserGeolocation } from '@infrastructure/browser/browser-geolocation';
import { LocalPlacesStore } from '@infrastructure/browser/local-places.store';
import { HttpGeocodingGateway } from '@infrastructure/http/http-geocoding.gateway';
import { SearchPlaces } from '@application/destination/search-places.use-case';
import { LocalPreferencesStore } from '@infrastructure/browser/local-preferences.store';
import { StartupProfileCache } from '@infrastructure/http/startup-profile-cache';
import { CanvasPhotoProcessor } from '@infrastructure/browser/canvas-photo-processor';
import { UniversalDirections } from '@infrastructure/browser/universal-directions';
import { HttpAuthGateway } from '@infrastructure/http/http-auth.gateway';
import { HttpSession } from '@infrastructure/http/http-session';
import { HttpCommentGateway } from '@infrastructure/http/http-comment.gateway';
import { HttpParkingGateway } from '@infrastructure/http/http-parking.gateway';
import { HttpProfileGateway } from '@infrastructure/http/http-profile.gateway';
import { HttpVoteGateway } from '@infrastructure/http/http-vote.gateway';
import { HttpProblemReportGateway } from '@infrastructure/http/http-problem-report.gateway';
import { SystemClock } from '@infrastructure/time/system-clock';
import type { AppContainer } from '@ui/app/app-container';
import type { Env } from './env';
import type { Gateways } from './gateways';
import {
  GetParkingModeration,
  ListReportQueue,
  DismissReports,
  ModerateContent,
  UndoModeration,
  SanctionPerson,
  LiftSanction,
  GetUserSanctions,
  ListActiveMutes,
  ListModerationLog,
} from '@application/moderation/team-moderation.use-cases';
import {
  AppointTeamMember,
  ListTeam,
  RemoveTeamMember,
  SearchPeople,
  UpdateCapabilities,
} from '@application/moderation/team-management.use-cases';
import { HttpTeamGateway } from '@infrastructure/http/http-team.gateway';
import { HttpModerationGateway } from '@infrastructure/http/http-moderation.gateway';

/**
 * Composition root : le seul endroit qui connaît les implémentations concrètes.
 * En démo, les parkings de Reims sont en mémoire et l'utilisateur est placé au centre de Reims.
 */
export async function createContainer(env: Env): Promise<AppContainer> {
  const clock = new SystemClock();

  let gateways: Gateways;
  let demoAccount: AppContainer['demoAccount'];
  if (env.dataSource === 'api') {
    const session = new HttpSession({ baseUrl: env.apiUrl });
    const startupProfile = new StartupProfileCache();
    const { http } = session;
    gateways = {
      auth: new HttpAuthGateway(session, undefined, startupProfile),
      sessionExpiry: session.expiry,
      parkings: new HttpParkingGateway(http),
      profiles: new HttpProfileGateway(http, startupProfile),
      votes: new HttpVoteGateway(http),
      comments: new HttpCommentGateway(http),
      problemReports: new HttpProblemReportGateway(http),
      moderation: new HttpModerationGateway(http),
      team: new HttpTeamGateway(http),
      geolocation: new BrowserGeolocation(),
      geocoding: new HttpGeocodingGateway(),
    };
  } else {
    // Démo : les passerelles en mémoire et les parkings de Reims, chargés seulement ici. Un build
    // branché sur l'API ne les télécharge jamais (audit Slow 4G, lot 2).
    const demo = await import('./demo-gateways');
    gateways = demo.createDemoGateways(clock);
    demoAccount = demo.DEMO_ACCOUNT;
  }

  return {
    clock,
    dataSource: env.dataSource,
    sessionExpiry: gateways.sessionExpiry,
    preferences: new LocalPreferencesStore(),
    places: new LocalPlacesStore(),
    demoAccount,
    googleSignInUrl:
      env.dataSource === 'api' ? new URL('/auth/google', env.apiUrl).toString() : undefined,
    useCases: {
      login: new Login(gateways.auth),
      register: new Register(gateways.auth),
      restoreSession: new RestoreSession(gateways.auth),
      logout: new Logout(gateways.auth),
      deleteAccount: new DeleteAccount(gateways.auth),
      findNearbyParkings: new FindNearbyParkings(gateways.parkings),
      getParkingDetails: new GetParkingDetails(gateways.parkings),
      addParking: new AddParking(gateways.parkings),
      deleteParking: new DeleteParking(gateways.parkings),
      addParkingPhotos: new AddParkingPhotos(gateways.parkings),
      removeParkingPhoto: new RemoveParkingPhoto(gateways.parkings),
      getMyProfile: new GetMyProfile(gateways.profiles),
      updateProfile: new UpdateProfile(gateways.profiles),
      getLeaderboard: new GetLeaderboard(gateways.profiles, clock),
      preparePhoto: new PreparePhoto(new CanvasPhotoProcessor()),
      reportAvailability: new ReportAvailability(gateways.parkings, clock),
      toggleVote: new ToggleVote(gateways.votes),
      listParkingComments: new ListParkingComments(gateways.comments),
      postComment: new PostComment(gateways.comments),
      reportProblem: new ReportProblem(gateways.problemReports),
      getParkingModeration: new GetParkingModeration(gateways.moderation),
      listReportQueue: new ListReportQueue(gateways.moderation),
      dismissReports: new DismissReports(gateways.moderation),
      moderateContent: new ModerateContent(gateways.moderation),
      undoModeration: new UndoModeration(gateways.moderation),
      sanctionPerson: new SanctionPerson(gateways.moderation),
      liftSanction: new LiftSanction(gateways.moderation),
      getUserSanctions: new GetUserSanctions(gateways.moderation),
      listActiveMutes: new ListActiveMutes(gateways.moderation),
      listModerationLog: new ListModerationLog(gateways.moderation),
      listTeam: new ListTeam(gateways.team),
      searchPeople: new SearchPeople(gateways.team),
      appointTeamMember: new AppointTeamMember(gateways.team),
      removeTeamMember: new RemoveTeamMember(gateways.team),
      updateCapabilities: new UpdateCapabilities(gateways.team),
      getDirections: new GetDirections(new UniversalDirections()),
      locateUser: new LocateUser(gateways.geolocation),
      searchPlaces: new SearchPlaces(gateways.geocoding),
      watchUserPosition: new WatchUserPosition(gateways.geolocation),
    },
  };
}
