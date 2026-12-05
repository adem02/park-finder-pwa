import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  Outlet,
  RouterProvider,
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
} from '@tanstack/react-router';
import { render } from '@testing-library/react';
import type { ReactElement } from 'react';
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
import { GetDirections } from '@application/navigation/get-directions.use-case';
import { FindNearbyParkings } from '@application/parking/find-nearby-parkings.use-case';
import { GetParkingDetails } from '@application/parking/get-parking-details.use-case';
import { ToggleVote } from '@application/vote/toggle-vote.use-case';
import { UniversalDirections } from '@infrastructure/browser/universal-directions';
import { FakeGeolocation } from '@infrastructure/in-memory/fake-geolocation';
import { InMemoryGeocodingGateway } from '@infrastructure/in-memory/in-memory-geocoding.gateway';
import { InMemoryPlacesStore } from '@infrastructure/in-memory/in-memory-places.store';
import { SearchPlaces } from '@application/destination/search-places.use-case';
import { WatchUserPosition } from '@application/location/watch-user-position.use-case';
import {
  DEMO_ACCOUNT,
  InMemoryAuthGateway,
  neverExpires,
} from '@infrastructure/in-memory/in-memory-auth.gateway';
import { InMemoryCommentGateway } from '@infrastructure/in-memory/in-memory-comment.gateway';
import { InMemoryParkingGateway } from '@infrastructure/in-memory/in-memory-parking.gateway';
import { InMemoryPreferencesStore } from '@infrastructure/in-memory/in-memory-preferences.store';
import { InMemoryProfileGateway } from '@infrastructure/in-memory/in-memory-profile.gateway';
import {
  InMemoryParkingStore,
  type DemoParkingRecord,
} from '@infrastructure/in-memory/in-memory-parking.store';
import { InMemoryVoteGateway } from '@infrastructure/in-memory/in-memory-vote.gateway';
import { InMemoryProblemReportGateway } from '@infrastructure/in-memory/in-memory-problem-report.gateway';
import { ReportProblem } from '@application/report/report-problem.use-case';
import { FixedClock } from '@infrastructure/time/system-clock';
import type { AppContainer } from '@ui/app/app-container';
import { ContainerProvider } from '@ui/app/container-context';
import { ToastProvider } from '@ui/components/toast';
import { ThemeProvider } from '@ui/theme/theme-provider';
import { FakePhotoProcessor } from './fake-photo-processor';
import { ERLON, NOW } from './parking.builder';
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
import { InMemoryModerationGateway } from '@infrastructure/in-memory/in-memory-moderation.gateway';
import { InMemoryTeamGateway } from '@infrastructure/in-memory/in-memory-team.gateway';
import {
  AppointTeamMember,
  ListTeam,
  RemoveTeamMember,
  SearchPeople,
  UpdateCapabilities,
} from '@application/moderation/team-management.use-cases';

/** Container de test : vrais use cases, gateways en mémoire, heure figée. */
export function createTestContainer(
  records: readonly DemoParkingRecord[],
  options: { signedIn?: boolean } = {},
) {
  const clock = new FixedClock(NOW);
  const auth = new InMemoryAuthGateway({ signedIn: options.signedIn });
  const photos = new FakePhotoProcessor();
  const store = new InMemoryParkingStore(records);
  const geolocation = FakeGeolocation.at(ERLON);
  const profiles = new InMemoryProfileGateway(store, clock, DEMO_ACCOUNT.email);
  const parkings = new InMemoryParkingGateway(store, clock);
  const comments = new InMemoryCommentGateway(store, clock);
  const problemReports = new InMemoryProblemReportGateway(store);
  const moderation = new InMemoryModerationGateway(store, clock);
  const team = new InMemoryTeamGateway(store, clock);

  const container: AppContainer = {
    clock,
    dataSource: 'demo',
    sessionExpiry: neverExpires,
    preferences: new InMemoryPreferencesStore(),
    places: new InMemoryPlacesStore(),
    demoAccount: DEMO_ACCOUNT,
    useCases: {
      login: new Login(auth),
      register: new Register(auth),
      restoreSession: new RestoreSession(auth),
      logout: new Logout(auth),
      deleteAccount: new DeleteAccount(auth),
      findNearbyParkings: new FindNearbyParkings(parkings),
      getParkingDetails: new GetParkingDetails(parkings),
      addParking: new AddParking(parkings),
      deleteParking: new DeleteParking(parkings),
      addParkingPhotos: new AddParkingPhotos(parkings),
      removeParkingPhoto: new RemoveParkingPhoto(parkings),
      getMyProfile: new GetMyProfile(profiles),
      updateProfile: new UpdateProfile(profiles),
      getLeaderboard: new GetLeaderboard(profiles, clock),
      preparePhoto: new PreparePhoto(photos),
      reportAvailability: new ReportAvailability(parkings, clock),
      toggleVote: new ToggleVote(new InMemoryVoteGateway(store)),
      listParkingComments: new ListParkingComments(comments),
      postComment: new PostComment(comments),
      reportProblem: new ReportProblem(problemReports),
      getParkingModeration: new GetParkingModeration(moderation),
      listReportQueue: new ListReportQueue(moderation),
      dismissReports: new DismissReports(moderation),
      moderateContent: new ModerateContent(moderation),
      undoModeration: new UndoModeration(moderation),
      sanctionPerson: new SanctionPerson(moderation),
      liftSanction: new LiftSanction(moderation),
      getUserSanctions: new GetUserSanctions(moderation),
      listActiveMutes: new ListActiveMutes(moderation),
      listModerationLog: new ListModerationLog(moderation),
      listTeam: new ListTeam(team),
      searchPeople: new SearchPeople(team),
      appointTeamMember: new AppointTeamMember(team),
      removeTeamMember: new RemoveTeamMember(team),
      updateCapabilities: new UpdateCapabilities(team),
      getDirections: new GetDirections(new UniversalDirections('Linux')),
      locateUser: new LocateUser(geolocation),
      searchPlaces: new SearchPlaces(new InMemoryGeocodingGateway()),
      watchUserPosition: new WatchUserPosition(geolocation),
    },
  };
  return { container, store, clock, auth, photos, problemReports, geolocation };
}

/** Rend un écran avec tout ce dont il a besoin : container, cache, toasts, routeur en mémoire. */
export function renderInApp(ui: ReactElement, container: AppContainer) {
  const rootRoute = createRootRoute({ component: Outlet });
  const screenRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/',
    component: () => ui,
  });
  const otherRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '$',
    component: () => <p>Autre page</p>,
  });
  const router = createRouter({
    routeTree: rootRoute.addChildren([screenRoute, otherRoute]),
    history: createMemoryHistory({ initialEntries: ['/'] }),
  });
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });

  const result = render(
    <ContainerProvider container={container}>
      <QueryClientProvider client={queryClient}>
        <ThemeProvider>
          <ToastProvider>
            <RouterProvider router={router} />
          </ToastProvider>
        </ThemeProvider>
      </QueryClientProvider>
    </ContainerProvider>,
  );
  return { ...result, router, queryClient };
}
