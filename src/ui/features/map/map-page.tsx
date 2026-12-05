import { Link } from '@tanstack/react-router';
import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Coordinates, type CoordinatesSnapshot } from '@domain/geo/coordinates';
import { DEFAULT_MAP_CENTER } from '@domain/geo/default-map-center';
import type { ParkingId } from '@domain/parking/parking-summary';
import { useContainer, useUseCases } from '../../app/container-context';
import { IconButton } from '../../components/icon-button';
import { LocateIcon, PlusIcon } from '../../components/icons';
import { useDebouncedValue } from '../../hooks/use-debounced-value';
import { useHeightCssVariable } from '../../hooks/use-height-css-variable';
import { ParkingFilters } from '@domain/search/parking-filters';
import { useNow } from '../../hooks/use-now';
import { LazyMapView as MapView } from '../../map/lazy-map-view';
import type { MapViewHandle } from '../../map/map-view';
import { ParkingFeaturePresenter } from '../../map/parking-feature.presenter';
import { locationFallbackMessage } from '../location/messages';
import { useLivePosition } from '../location/use-live-position';
import { ActiveFilterChips } from '../search/active-filter-chips';
import { parkingsCountLabel } from '../search/filter-labels';
import { FiltersButton } from '../search/filters-button';
import { FiltersSheet } from '../search/filters-sheet';
import type { SearchPageProps } from '../search/list-page';
import { nearbyErrorMessage } from '../search/messages';
import { useNearbyParkings } from '../search/use-nearby-parkings';
import { ParkingPreviewCard } from './parking-preview-card';
import { DestinationSheet } from '../destination/destination-sheet';
import { AutoSwitchBanner } from './auto-switch-banner';
import { QuickSettings } from './quick-settings';
import { useTheme } from '../../theme/theme-provider';
import styles from './map-page.module.css';

/**
 * Hauteur du panneau du bas (aperçu, feuille, boutons), pour cadrer la carte au-dessus. La liste
 * de la feuille est peut-être encore en train de se déplier : on compte sa hauteur finale.
 */
const bottomPanelHeight = () => {
  const panel = document.querySelector<HTMLElement>('[data-map-bottom-panel]');
  if (!panel) return 0;
  const region = panel.querySelector<HTMLElement>('[data-expandable-region][aria-hidden="false"]');
  const content = region?.firstElementChild as HTMLElement | null | undefined;
  if (!region || !content) return panel.offsetHeight;
  const cap = Number.parseFloat(getComputedStyle(region).maxHeight);
  const full = Number.isFinite(cap) ? Math.min(content.scrollHeight, cap) : content.scrollHeight;
  return panel.offsetHeight + Math.max(0, full - region.offsetHeight);
};

/** Au premier point GPS, on recentre seulement si la carte en est loin (dernière position périmée). */
const FIRST_FIX_RECENTER_METERS = 30;

/**
 * Onglet « Carte » : les parkings autour du centre de la carte, avec les mêmes filtres que la liste.
 * La carte s'affiche tout de suite, sur la dernière position connue ou sur Reims, sans attendre le
 * GPS ; le point suit ensuite la personne (decisions.md, 2026-12-02), la caméra ne la suit pas.
 */
export function MapPage({
  filters,
  onFiltersChange,
  defaults = ParkingFilters.DEFAULT,
  destination = null,
  onDestinationChange = () => undefined,
}: SearchPageProps) {
  const { dataSource } = useContainer();
  const { theme, preferences } = useTheme();
  const { locateUser } = useUseCases();
  const live = useLivePosition();
  const [initialCenter] = useState<CoordinatesSnapshot>(
    () => destination?.coordinates ?? live.position ?? DEFAULT_MAP_CENTER.toSnapshot(),
  );
  const recenteredOnFix = useRef(false);
  const [locating, setLocating] = useState(false);
  const [mapCenter, setMapCenter] = useState<CoordinatesSnapshot | null>(null);
  const debouncedCenter = useDebouncedValue(mapCenter, 400);
  const [selectedId, setSelectedId] = useState<ParkingId | null>(null);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const mapRef = useRef<MapViewHandle>(null);
  const bottomPanelRef = useHeightCssVariable<HTMLDivElement>('--bottom-panel-height');
  const now = useNow();

  const userPosition = live.live ? live.position : null;
  // Mode destination : la recherche reste ancrée sur la destination, même si l'on déplace la carte.
  const parkings = useNearbyParkings(
    destination?.coordinates ?? debouncedCenter ?? initialCenter,
    filters,
  );

  const destinationKey = destination
    ? `${destination.coordinates.latitude},${destination.coordinates.longitude}`
    : null;

  // Caméra : tout le cercle du rayon autour de la destination. En quittant la destination, la carte
  // reste où elle est et la recherche repart de la zone affichée (« Me localiser » ramène à soi).
  useEffect(() => {
    if (destination) {
      mapRef.current?.fitArea(destination.coordinates, filters.radius.meters, bottomPanelHeight());
    }
    // Seulement quand la destination ou le rayon changent (pas à chaque rendu).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [destinationKey, filters.radius.meters]);

  // Premier point GPS : on y va une fois, si la personne n'a pas encore déplacé la carte (jamais en
  // mode destination : la carte montre la destination).
  useEffect(() => {
    if (!userPosition || recenteredOnFix.current) return;
    if (destination) {
      recenteredOnFix.current = true;
      return;
    }
    recenteredOnFix.current = true;
    const far =
      Coordinates.fromSnapshot(initialCenter).distanceTo(Coordinates.fromSnapshot(userPosition)) >
      FIRST_FIX_RECENTER_METERS;
    if (mapCenter === null && far) mapRef.current?.flyTo(userPosition);
  }, [userPosition, initialCenter, mapCenter, destination]);

  // Mode destination : distances depuis la destination exacte (l'API arrondit le centre), et pas de
  // résultats « autour de moi » montrés le temps de charger.
  const destinationParkings = useMemo(() => {
    if (!destination || !parkings.data || parkings.isPlaceholderData) return null;
    const target = Coordinates.fromSnapshot(destination.coordinates);
    return parkings.data.map((parking) =>
      parking.withDistance(target.distanceTo(parking.coordinates)),
    );
  }, [destination, parkings.data, parkings.isPlaceholderData]);

  // Les parkings arrivés, la liste se déplie sous le cercle : on recadre une fois (par destination
  // et par rayon) pour que le cercle reste entier au-dessus d'elle.
  const resultsReady = destinationParkings !== null;
  const refittedFor = useRef<string | null>(null);
  useEffect(() => {
    if (!destination || !resultsReady) return;
    const key = `${destinationKey}|${filters.radius.meters}`;
    if (refittedFor.current === key) return;
    refittedFor.current = key;
    mapRef.current?.fitArea(destination.coordinates, filters.radius.meters, bottomPanelHeight());
    // Seulement à l'arrivée des résultats d'une nouvelle destination ou d'un nouveau rayon.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [destinationKey, filters.radius.meters, resultsReady]);

  const pins = useMemo(
    () => ParkingFeaturePresenter.toFeatureCollection(parkings.data ?? [], now, selectedId),
    [parkings.data, now, selectedId],
  );
  const found = parkings.data?.find((parking) => parking.id === selectedId) ?? null;
  // La distance de l'aperçu se mesure depuis la personne, pas depuis le centre de la carte.
  // En mode destination, la distance de l'aperçu reste celle depuis la destination.
  const selected =
    found && userPosition && !destination
      ? found.withDistance(Coordinates.fromSnapshot(userPosition).distanceTo(found.coordinates))
      : found;

  const recenter = async () => {
    if (userPosition) {
      mapRef.current?.flyTo(userPosition);
      return;
    }
    // Pas encore de point : on redemande la position (et l'autorisation) une fois.
    setLocating(true);
    const location = await locateUser.execute();
    setLocating(false);
    if (location.source === 'device') mapRef.current?.flyTo(location.position.toSnapshot());
  };

  const count = parkings.data?.length;

  return (
    <main className={styles.page}>
      <Suspense fallback={<div className={styles.mapPlaceholder} aria-hidden="true" />}>
        <MapView
          ref={mapRef}
          theme={theme}
          pinStyle={preferences.pinStyle}
          initialCenter={initialCenter}
          pins={pins}
          userPosition={userPosition}
          onMoveEnd={setMapCenter}
          onPinSelect={setSelectedId}
          destination={destination?.coordinates ?? null}
          radiusMeters={filters.radius.meters}
        />
      </Suspense>

      <div className={styles.top}>
        <header className={styles.topBar}>
          <QuickSettings className={styles.barButton} />
          <h1 className={styles.title}>PlaceGratos</h1>
          <p className={styles.count} aria-live="polite">
            {parkings.isFetching && count === undefined
              ? 'Chargement…'
              : parkingsCountLabel(count ?? 0, filters.radius.meters)}
          </p>
          {dataSource === 'demo' && <span className={styles.demo}>Démo</span>}
          <FiltersButton
            activeCount={filters.activeCount(defaults)}
            onClick={() => setFiltersOpen(true)}
          />
        </header>

        <AutoSwitchBanner />

        <ActiveFilterChips filters={filters} defaults={defaults} onChange={onFiltersChange} />

        {!live.live && live.reason && (
          <p className={styles.banner} role="status">
            {locationFallbackMessage(live.reason)}
          </p>
        )}

        {parkings.isError && (
          <p className={`${styles.banner} ${styles.bannerError}`} role="alert">
            {nearbyErrorMessage(parkings.error)}{' '}
            <button type="button" className={styles.retry} onClick={() => void parkings.refetch()}>
              Réessayer
            </button>
          </p>
        )}
      </div>

      <div ref={bottomPanelRef} className={styles.bottom} data-map-bottom-panel>
        <div className={styles.actions}>
          <Link
            to="/add"
            className={styles.fab}
            aria-label="Ajouter un parking"
            title="Ajouter un parking"
          >
            <PlusIcon width={26} height={26} />
          </Link>
          <IconButton label="Me localiser" onClick={() => void recenter()} disabled={locating}>
            <LocateIcon />
          </IconButton>
        </div>

        {selected ? (
          <ParkingPreviewCard parking={selected} now={now} onClose={() => setSelectedId(null)} />
        ) : (
          <DestinationSheet
            destination={destination}
            onDestinationChange={(place) => {
              setSelectedId(null);
              onDestinationChange(place);
            }}
            parkings={destinationParkings}
            now={now}
            onParkingSelect={setSelectedId}
          />
        )}
      </div>

      <FiltersSheet
        defaults={defaults}
        open={filtersOpen}
        filters={filters}
        onClose={() => setFiltersOpen(false)}
        onApply={onFiltersChange}
      />
    </main>
  );
}
