import { useMemo, useState } from 'react';
import { Coordinates, type CoordinatesSnapshot } from '@domain/geo/coordinates';
import { DEFAULT_MAP_CENTER } from '@domain/geo/default-map-center';
import { shouldRefreshSearch } from '@domain/geo/live-position';
import type { Place } from '@domain/destination/place';
import { useContainer } from '../../app/container-context';
import { IconButton } from '../../components/icon-button';
import { CloseIcon } from '../../components/icons';
import { SkeletonList } from '../../components/skeleton';
import { ParkingFilters } from '@domain/search/parking-filters';
import { useNow } from '../../hooks/use-now';
import { locationFallbackMessage } from '../location/messages';
import { useLivePosition } from '../location/use-live-position';
import { ActiveFilterChips } from './active-filter-chips';
import { parkingsCountLabel } from './filter-labels';
import { FiltersButton } from './filters-button';
import { FiltersSheet } from './filters-sheet';
import { ListEmptyState } from './list-empty-state';
import { nearbyErrorMessage } from './messages';
import { ParkingRow } from './parking-row';
import { useNearbyParkings } from './use-nearby-parkings';
import styles from './search.module.css';

export interface SearchPageProps {
  /** Filtres en cours (lus dans l'URL par la route). */
  filters: ParkingFilters;
  onFiltersChange: (filters: ParkingFilters) => void;
  /** Valeurs par défaut de la personne (rayon et gratuité des Réglages) : base des filtres actifs. */
  defaults?: ParkingFilters;
  /** Destination choisie (mode « autour d'une adresse »), ou null : autour de moi. */
  destination?: Place | null;
  onDestinationChange?: (place: Place | null) => void;
}

const SKELETON_ROWS = 4;

/**
 * Onglet « Liste » : les parkings autour de l'utilisateur, filtrés et triés. La recherche ne repart
 * qu'après 500 m de déplacement (decisions.md, 2026-12-02) ; entre deux, les distances suivent la
 * position en direct, calculées sur l'appareil.
 */
export function ListPage({
  filters,
  onFiltersChange,
  defaults = ParkingFilters.DEFAULT,
  destination = null,
  onDestinationChange = () => undefined,
}: SearchPageProps) {
  const { dataSource } = useContainer();
  const live = useLivePosition();
  const now = useNow();
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [searchCenter, setSearchCenter] = useState<CoordinatesSnapshot | null>(live.position);

  // Ajusté pendant le rendu (pas d'effet) : nouvelle recherche seulement après 500 m.
  if (
    live.position &&
    shouldRefreshSearch(
      searchCenter ? Coordinates.fromSnapshot(searchCenter) : null,
      Coordinates.fromSnapshot(live.position),
    )
  ) {
    setSearchCenter(live.position);
  }

  // Sans aucune position (refus, appareil) : autour de Reims, avec le bandeau qui dit pourquoi.
  const center = searchCenter ?? (live.reason ? DEFAULT_MAP_CENTER.toSnapshot() : null);
  // Mode destination : autour de la destination, distances depuis elle.
  const parkings = useNearbyParkings(destination?.coordinates ?? center, filters);
  const results = useMemo(() => {
    // Mode destination : rien à montrer le temps de charger (pas les résultats « autour de moi »),
    // puis les distances depuis la destination exacte (le centre de la recherche est arrondi).
    if (destination) {
      if (!parkings.data || parkings.isPlaceholderData) return undefined;
      const target = Coordinates.fromSnapshot(destination.coordinates);
      return filters.sortParkings(
        parkings.data.map((parking) =>
          parking.withDistance(target.distanceTo(parking.coordinates)),
        ),
      );
    }
    if (!parkings.data || !live.live || !live.position) return parkings.data;
    const here = Coordinates.fromSnapshot(live.position);
    return filters.sortParkings(
      parkings.data.map((parking) => parking.withDistance(here.distanceTo(parking.coordinates))),
    );
  }, [parkings.data, parkings.isPlaceholderData, destination, live.live, live.position, filters]);
  const count = results?.length;

  return (
    <main className={styles.listPage}>
      <header className={styles.listHeader}>
        <div className={styles.listTitles}>
          <h1 className={styles.listTitle}>
            {destination ? `Autour de ${destination.label}` : 'Parkings à proximité'}
          </h1>
          <p className={styles.listCount} aria-live="polite">
            {count === undefined ? 'Chargement…' : parkingsCountLabel(count, filters.radius.meters)}
          </p>
        </div>
        {dataSource === 'demo' && <span className={styles.demo}>Démo</span>}
        {destination && (
          <IconButton
            label="Quitter la destination"
            variant="plain"
            onClick={() => onDestinationChange(null)}
          >
            <CloseIcon />
          </IconButton>
        )}
        <FiltersButton
          activeCount={filters.activeCount(defaults)}
          onClick={() => setFiltersOpen(true)}
        />
      </header>

      <div className={styles.listBody}>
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

        {results === undefined ? (
          !parkings.isError && (
            <SkeletonList label="Chargement des parkings" count={SKELETON_ROWS} />
          )
        ) : results.length === 0 ? (
          <ListEmptyState filters={filters} defaults={defaults} onFiltersChange={onFiltersChange} />
        ) : (
          <ul
            className={styles.results}
            aria-label="Résultats"
            aria-busy={parkings.isPlaceholderData || undefined}
            data-stale={parkings.isPlaceholderData || undefined}
          >
            {results.map((parking) => (
              <li key={parking.id}>
                <ParkingRow parking={parking} now={now} walking={destination !== null} />
              </li>
            ))}
          </ul>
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
