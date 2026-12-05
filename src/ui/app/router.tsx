import {
  Outlet,
  createRootRouteWithContext,
  lazyRouteComponent,
  createRoute,
  createRouter,
  redirect,
  useNavigate,
} from '@tanstack/react-router';
import { useCallback, useMemo } from 'react';
import { ParkingFilters } from '@domain/search/parking-filters';
import type { CurrentUser } from '@domain/user/current-user';
import { isOAuthErrorCode, type OAuthErrorCode } from '../features/auth/oauth-error';
import { validateRedirectSearch } from '../features/auth/redirect-search';
import { MapPage } from '../features/map/map-page';
import { OnboardingProgress } from '../features/onboarding/onboarding-progress';
import {
  filtersFromSearch,
  toFiltersSearch,
  validateFiltersSearch,
} from '../features/search/filters-search';
import { ListPage } from '../features/search/list-page';
import {
  destinationFromSearch,
  toDestinationSearch,
  validateDestinationSearch,
  withDestination,
  withoutDestination,
} from '../features/destination/destination-search';
import type { Place } from '@domain/destination/place';
import { useTheme } from '../theme/theme-provider';
import { PageLoading } from './page-loading';
import { NotFound, RootLayout } from './root-layout';
import { TabsLayout } from './tabs-layout';

/*
 * Pages chargées à la demande (audit Slow 4G, lot 2) : seuls la carte, la liste et leur cadre sont
 * dans le premier téléchargement. Le routeur précharge une page dès l'intention (survol, appui) ;
 * les enveloppes qui lisent l'URL ou la session reprennent le `preload` de leur page.
 */
const AddParkingPage = lazyRouteComponent(
  () => import('../features/add-parking/add-parking-page'),
  'AddParkingPage',
);
const LoginPage = lazyRouteComponent(() => import('../features/auth/login-page'), 'LoginPage');
const OAuthCallbackPage = lazyRouteComponent(
  () => import('../features/auth/oauth-callback-page'),
  'OAuthCallbackPage',
);
const RegisterPage = lazyRouteComponent(
  () => import('../features/auth/register-page'),
  'RegisterPage',
);
const PrivacyPage = lazyRouteComponent(
  () => import('../features/legal/privacy-page'),
  'PrivacyPage',
);
const DataSourcesPage = lazyRouteComponent(
  () => import('../features/legal/data-sources-page'),
  'DataSourcesPage',
);
const ModerationPage = lazyRouteComponent(
  () => import('../features/moderation/moderation-page'),
  'ModerationPage',
);
const WelcomePage = lazyRouteComponent(
  () => import('../features/onboarding/welcome-page'),
  'WelcomePage',
);
const ParkingCommentsPage = lazyRouteComponent(
  () => import('../features/parking/parking-comments-page'),
  'ParkingCommentsPage',
);
const ParkingDetailsPage = lazyRouteComponent(
  () => import('../features/parking/parking-details-page'),
  'ParkingDetailsPage',
);
const LeaderboardPage = lazyRouteComponent(
  () => import('../features/profile/leaderboard-page'),
  'LeaderboardPage',
);
const SettingsPage = lazyRouteComponent(
  () => import('../features/settings/settings-page'),
  'SettingsPage',
);
const ProfilePage = lazyRouteComponent(
  () => import('../features/profile/profile-page'),
  'ProfilePage',
);

/** Fourni par SessionGate ; les gardes des routes le lisent dans `beforeLoad`. */
export interface RouterContext {
  readonly session: CurrentUser | null;
}

export const rootRoute = createRootRouteWithContext<RouterContext>()({
  component: RootLayout,
  notFoundComponent: NotFound,
});

/* ---------- Pages publiques, avec ou sans session ---------- */

/** Politique de confidentialité : lien exigé par Google, lisible sans compte. */
const privacyRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/confidentialite',
  component: PrivacyPage,
});

/** Sources des données : crédits exigés par les licences des lieux importés, lisibles sans compte. */
const dataSourcesRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/sources',
  component: DataSourcesPage,
});

/* ---------- Écrans sans compte : onboarding, connexion, inscription ---------- */

/** Déjà connecté : on file vers la page demandée (`?redirect=`) ou la carte. */
const guestRoute = createRoute({
  getParentRoute: () => rootRoute,
  id: 'guest',
  validateSearch: validateRedirectSearch,
  beforeLoad: ({ context, search }) => {
    if (context.session) throw redirect({ href: search.redirect ?? '/', replace: true });
  },
  component: Outlet,
});

const welcomeRoute = createRoute({
  getParentRoute: () => guestRoute,
  path: '/welcome',
  component: WelcomePage,
});

const loginRoute = createRoute({
  getParentRoute: () => guestRoute,
  path: '/login',
  // `?oauthError=` : posé par l'API quand la connexion Google n'aboutit pas.
  validateSearch: (raw: Record<string, unknown>): { oauthError?: OAuthErrorCode } =>
    isOAuthErrorCode(raw.oauthError) ? { oauthError: raw.oauthError } : {},
  component: Object.assign(
    function LoginRoute() {
      const { oauthError } = loginRoute.useSearch();
      return <LoginPage oauthError={oauthError} />;
    },
    { preload: LoginPage.preload },
  ),
});

/** Retour de Google : la session est restaurée avant l'affichage, puis la garde redirige vers la carte. */
const oauthCallbackRoute = createRoute({
  getParentRoute: () => guestRoute,
  path: '/auth/callback',
  component: OAuthCallbackPage,
});

const registerRoute = createRoute({
  getParentRoute: () => guestRoute,
  path: '/register',
  component: RegisterPage,
});

/* ---------- Écrans de l'app : connexion obligatoire ---------- */

/** Sans session : onboarding la première fois, sinon connexion, puis retour à la page demandée. */
const appRoute = createRoute({
  getParentRoute: () => rootRoute,
  id: 'app',
  beforeLoad: ({ context, location }) => {
    if (context.session) return { session: context.session };
    if (!OnboardingProgress.isDone()) throw redirect({ to: '/welcome', replace: true });
    throw redirect({ to: '/login', search: { redirect: location.href }, replace: true });
  },
  component: Outlet,
});

/** Carte, Liste et Profil partagent les filtres de l'URL (`?radius=5000&verified=true`). */
const tabsRoute = createRoute({
  getParentRoute: () => appRoute,
  id: 'tabs',
  // Filtres et destination (`?dest=…&destLabel=…`) partagés par la Carte et la Liste.
  validateSearch: (raw: Record<string, unknown>) => ({
    ...validateFiltersSearch(raw),
    ...validateDestinationSearch(raw),
  }),
  component: TabsLayout,
});

/** Filtres lus dans l'URL ; les modifier remplace l'entrée d'historique (le retour quitte l'écran). */
function useUrlFilters(from: '/' | '/list') {
  const search = tabsRoute.useSearch();
  const navigate = useNavigate({ from });
  // Rayon et gratuité par défaut choisis dans les Réglages : l'URL ne garde que ce qui s'en écarte.
  const { preferences } = useTheme();
  const defaults = useMemo(() => {
    const base = ParkingFilters.create({
      radiusMeters: preferences.defaultRadius,
      pricing: preferences.defaultPricing,
    });
    return base.ok ? base.value : ParkingFilters.DEFAULT;
  }, [preferences.defaultRadius, preferences.defaultPricing]);
  const filters = useMemo(() => filtersFromSearch(search, defaults), [search, defaults]);
  const setFilters = useCallback(
    (next: ParkingFilters) =>
      void navigate({
        search: withDestination(toFiltersSearch(next, defaults), search),
        replace: true,
      }),
    [navigate, defaults, search],
  );
  // Choisir une destination ajoute une entrée d'historique : le retour revient « autour de moi ».
  const destination = useMemo(() => destinationFromSearch(search), [search]);
  const setDestination = useCallback(
    (place: Place | null) => {
      const filtersOnly = withoutDestination(search);
      void navigate({
        search: place ? { ...filtersOnly, ...toDestinationSearch(place) } : filtersOnly,
        replace: place === null,
      });
    },
    [navigate, search],
  );
  return { filters, setFilters, defaults, destination, setDestination };
}

const mapRoute = createRoute({
  getParentRoute: () => tabsRoute,
  path: '/',
  component: function MapRoute() {
    const { filters, setFilters, defaults, destination, setDestination } = useUrlFilters('/');
    return (
      <MapPage
        filters={filters}
        defaults={defaults}
        onFiltersChange={setFilters}
        destination={destination}
        onDestinationChange={setDestination}
      />
    );
  },
});

const listRoute = createRoute({
  getParentRoute: () => tabsRoute,
  path: '/list',
  component: function ListRoute() {
    const { filters, setFilters, defaults, destination, setDestination } = useUrlFilters('/list');
    return (
      <ListPage
        filters={filters}
        defaults={defaults}
        onFiltersChange={setFilters}
        destination={destination}
        onDestinationChange={setDestination}
      />
    );
  },
});

const profileRoute = createRoute({
  getParentRoute: () => tabsRoute,
  path: '/profile',
  component: Object.assign(
    function ProfileRoute() {
      const { session } = appRoute.useRouteContext();
      return <ProfilePage user={session} />;
    },
    { preload: ProfilePage.preload },
  ),
});

const leaderboardRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/leaderboard',
  component: Object.assign(
    function LeaderboardRoute() {
      const { session } = appRoute.useRouteContext();
      return <LeaderboardPage user={session} />;
    },
    { preload: LeaderboardPage.preload },
  ),
});

/** Réglages, ouverts depuis la carte du profil (hors onglets, bouton Retour). */
const settingsRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/reglages',
  component: Object.assign(
    function SettingsRoute() {
      const { session } = appRoute.useRouteContext();
      return <SettingsPage user={session} />;
    },
    { preload: SettingsPage.preload },
  ),
});

const addParkingRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/add',
  component: AddParkingPage,
});

const parkingRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/parking/$parkingId',
  component: Object.assign(
    function ParkingRoute() {
      const { parkingId } = parkingRoute.useParams();
      return <ParkingDetailsPage key={parkingId} parkingId={parkingId} />;
    },
    { preload: ParkingDetailsPage.preload },
  ),
});

const parkingCommentsRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/parking/$parkingId/comments',
  component: Object.assign(
    function ParkingCommentsRoute() {
      const { parkingId } = parkingCommentsRoute.useParams();
      return <ParkingCommentsPage parkingId={parkingId} />;
    },
    { preload: ParkingCommentsPage.preload },
  ),
});

/** File des signalements et sanctions en cours (admin et super-admin ; l'API revérifie). */
const moderationRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/moderation',
  component: ModerationPage,
});

export const routeTree = rootRoute.addChildren([
  privacyRoute,
  dataSourcesRoute,
  guestRoute.addChildren([welcomeRoute, loginRoute, registerRoute, oauthCallbackRoute]),
  appRoute.addChildren([
    tabsRoute.addChildren([mapRoute, listRoute, profileRoute]),
    addParkingRoute,
    leaderboardRoute,
    settingsRoute,
    parkingRoute,
    parkingCommentsRoute,
    moderationRoute,
  ]),
]);

export const createAppRouter = () =>
  createRouter({
    routeTree,
    context: { session: null },
    defaultPreload: 'intent',
    defaultPendingComponent: PageLoading,
    scrollRestoration: true,
  });

declare module '@tanstack/react-router' {
  interface Register {
    router: ReturnType<typeof createAppRouter>;
  }
}
