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
import { PinLegend } from './pin-legend';
import { AutoSwitchBanner } from './auto-switch-banner';
import { QuickSettings } from './quick-settings';
import { useTheme } from '../../theme/theme-provider';
import styles from './map-page.module.css';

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
}: SearchPageProps) {
  const { dataSource } = useContainer();
  const { theme, preferences } = useTheme();
  const { locateUser } = useUseCases();
  const live = useLivePosition();
  const [initialCenter] = useState<CoordinatesSnapshot>(
    () => live.position ?? DEFAULT_MAP_CENTER.toSnapshot(),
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
  const parkings = useNearbyParkings(debouncedCenter ?? initialCenter, filters);

  // Premier point GPS : on y va une fois, si la personne n'a pas encore déplacé la carte.
  useEffect(() => {
    if (!userPosition || recenteredOnFix.current) return;
    recenteredOnFix.current = true;
    const far =
      Coordinates.fromSnapshot(initialCenter).distanceTo(Coordinates.fromSnapshot(userPosition)) >
      FIRST_FIX_RECENTER_METERS;
    if (mapCenter === null && far) mapRef.current?.flyTo(userPosition);
  }, [userPosition, initialCenter, mapCenter]);

  const pins = useMemo(
    () => ParkingFeaturePresenter.toFeatureCollection(parkings.data ?? [], now, selectedId),
    [parkings.data, now, selectedId],
  );
  const found = parkings.data?.find((parking) => parking.id === selectedId) ?? null;
  // La distance de l'aperçu se mesure depuis la personne, pas depuis le centre de la carte.
  const selected =
    found && userPosition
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
        />
      </Suspense>

      <div className={styles.top}>
        <header className={styles.topBar}>
          <QuickSettings />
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

      <div ref={bottomPanelRef} className={styles.bottom}>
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
          <PinLegend />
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
