import type { Login } from '@application/auth/login.use-case';
import type { DeleteAccount } from '@application/auth/delete-account.use-case';
import type { Logout } from '@application/auth/logout.use-case';
import type { Register } from '@application/auth/register.use-case';
import type { RestoreSession } from '@application/auth/restore-session.use-case';
import type { ReportAvailability } from '@application/availability/report-availability.use-case';
import type { ListParkingComments } from '@application/comment/list-parking-comments.use-case';
import type { PostComment } from '@application/comment/post-comment.use-case';
import type { LocateUser } from '@application/location/locate-user.use-case';
import type { SearchPlaces } from '@application/destination/search-places.use-case';
import type { PlacesStore } from '@application/ports/places.store';
import type { WatchUserPosition } from '@application/location/watch-user-position.use-case';
import type { GetDirections } from '@application/navigation/get-directions.use-case';
import type { AddParking } from '@application/parking/add-parking.use-case';
import type { AddParkingPhotos } from '@application/parking/add-parking-photos.use-case';
import type { DeleteParking } from '@application/parking/delete-parking.use-case';
import type { RemoveParkingPhoto } from '@application/parking/remove-parking-photo.use-case';
import type { PreparePhoto } from '@application/parking/prepare-photo.use-case';
import type { GetLeaderboard } from '@application/profile/get-leaderboard.use-case';
import type { GetMyProfile } from '@application/profile/get-my-profile.use-case';
import type { UpdateProfile } from '@application/profile/update-profile.use-case';
import type { FindNearbyParkings } from '@application/parking/find-nearby-parkings.use-case';
import type { GetParkingDetails } from '@application/parking/get-parking-details.use-case';
import type { Clock } from '@application/ports/clock.port';
import type { PreferencesStore } from '@application/ports/preferences.port';
import type { SessionExpiryPort } from '@application/ports/session-expiry.port';
import type { ToggleVote } from '@application/vote/toggle-vote.use-case';
import type { ReportProblem } from '@application/report/report-problem.use-case';
import type {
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
import type {
  AppointTeamMember,
  ListTeam,
  RemoveTeamMember,
  SearchPeople,
  UpdateCapabilities,
} from '@application/moderation/team-management.use-cases';

/** Ce dont l'UI a besoin. main/ construit un objet conforme et le fournit via le contexte. */
export interface UseCases {
  readonly login: Login;
  readonly register: Register;
  readonly restoreSession: RestoreSession;
  readonly logout: Logout;
  readonly deleteAccount: DeleteAccount;
  readonly findNearbyParkings: FindNearbyParkings;
  readonly getParkingDetails: GetParkingDetails;
  readonly addParking: AddParking;
  readonly deleteParking: DeleteParking;
  readonly addParkingPhotos: AddParkingPhotos;
  readonly removeParkingPhoto: RemoveParkingPhoto;
  readonly getMyProfile: GetMyProfile;
  readonly updateProfile: UpdateProfile;
  readonly getLeaderboard: GetLeaderboard;
  readonly preparePhoto: PreparePhoto;
  readonly reportAvailability: ReportAvailability;
  readonly toggleVote: ToggleVote;
  readonly listParkingComments: ListParkingComments;
  readonly postComment: PostComment;
  readonly reportProblem: ReportProblem;
  readonly getParkingModeration: GetParkingModeration;
  readonly listReportQueue: ListReportQueue;
  readonly dismissReports: DismissReports;
  readonly moderateContent: ModerateContent;
  readonly undoModeration: UndoModeration;
  readonly sanctionPerson: SanctionPerson;
  readonly liftSanction: LiftSanction;
  readonly getUserSanctions: GetUserSanctions;
  readonly listActiveMutes: ListActiveMutes;
  readonly listModerationLog: ListModerationLog;
  readonly listTeam: ListTeam;
  readonly searchPeople: SearchPeople;
  readonly appointTeamMember: AppointTeamMember;
  readonly removeTeamMember: RemoveTeamMember;
  readonly updateCapabilities: UpdateCapabilities;
  readonly getDirections: GetDirections;
  readonly locateUser: LocateUser;
  readonly searchPlaces: SearchPlaces;
  readonly watchUserPosition: WatchUserPosition;
}

export interface AppContainer {
  readonly useCases: UseCases;
  readonly clock: Clock;
  readonly dataSource: 'demo' | 'api';
  readonly sessionExpiry: SessionExpiryPort;
  /** Préférences d'affichage (thème, taille du texte), gardées sur l'appareil. */
  readonly preferences: PreferencesStore;
  /** Maison, Travail et destinations récentes, gardées sur l'appareil. */
  readonly places: PlacesStore;
  /** Page de l'API qui lance la connexion Google (navigation complète), absente en démo. */
  readonly googleSignInUrl?: string;
  /** Identifiants affichés sur l'écran de connexion en mode démo. */
  readonly demoAccount?: { readonly email: string; readonly password: string };
}
