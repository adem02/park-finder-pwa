import { Link } from '@tanstack/react-router';
import { Suspense, useMemo, useRef } from 'react';
import type { CoordinatesSnapshot } from '@domain/geo/coordinates';
import type { ParkingKind } from '@domain/parking/parking-kind';
import type { ParkingSummary } from '@domain/parking/parking-summary';
import { ChoiceChips } from '../../components/choice-chips';
import { IconButton } from '../../components/icon-button';
import { LocateIcon, ParkingIcon } from '../../components/icons';
import { formatDistance } from '../../format/format-distance';
import { useNow } from '../../hooks/use-now';
import { LazyMapView } from '../../map/lazy-map-view';
import type { MapViewHandle } from '../../map/map-view';
import { ParkingFeaturePresenter } from '../../map/parking-feature.presenter';
import { useTheme } from '../../theme/theme-provider';
import { useUserLocation } from '../location/use-user-location';
import type { useDuplicateCheck } from './use-duplicate-check';
import styles from './add-parking.module.css';

interface LocationStepProps {
  initialCenter: CoordinatesSnapshot;
  kind: ParkingKind;
  onKindChange: (kind: ParkingKind) => void;
  neighbours: readonly ParkingSummary[];
  duplicate: ReturnType<typeof useDuplicateCheck>['duplicate'];
  onCenterChange: (center: CoordinatesSnapshot) => void;
}

const KIND_OPTIONS = [
  { value: 'parking', label: 'Un parking' },
  { value: 'street', label: 'Des places en rue' },
] as const;

/** Étape 1 : on déplace la carte pour placer le repère central sur l'entrée du parking. Pas d'adresse (décision 5). */
export function LocationStep({
  initialCenter,
  kind,
  onKindChange,
  neighbours,
  duplicate,
  onCenterChange,
}: LocationStepProps) {
  const mapRef = useRef<MapViewHandle>(null);
  const { theme, preferences } = useTheme();
  const location = useUserLocation();
  const now = useNow();

  const pins = useMemo(
    () =>
      ParkingFeaturePresenter.toFeatureCollection(neighbours, now, duplicate?.parking.id ?? null),
    [neighbours, now, duplicate],
  );

  const recenter = async () => {
    const { data } = await location.refetch();
    if (data) mapRef.current?.flyTo(data.position.toSnapshot());
  };

  return (
    <div className={styles.locationStep}>
      <div className={styles.kindChoice}>
        <ChoiceChips
          legend="Que signalez-vous ?"
          options={KIND_OPTIONS}
          value={kind}
          onChange={onKindChange}
        />
      </div>
      <div className={styles.mapArea}>
        <Suspense fallback={<div className={styles.mapPlaceholder} aria-hidden="true" />}>
          <LazyMapView
            theme={theme}
            pinStyle={preferences.pinStyle}
            cluster={false}
            ref={mapRef}
            initialCenter={initialCenter}
            pins={pins}
            userPosition={
              location.data?.source === 'device' ? location.data.position.toSnapshot() : null
            }
            onMoveEnd={onCenterChange}
            onPinSelect={() => undefined}
          />
        </Suspense>
        <ParkingIcon className={styles.crosshair} width={40} height={40} aria-hidden="true" />
        <IconButton
          label="Ma position actuelle"
          className={styles.locate}
          onClick={() => void recenter()}
          disabled={location.isFetching}
        >
          <LocateIcon />
        </IconButton>
      </div>

      {duplicate ? (
        <p className={`${styles.notice} ${styles.noticeWarning}`} role="alert">
          « {duplicate.parking.name} » est déjà référencé à{' '}
          {formatDistance(duplicate.distanceMeters)}.{' '}
          <Link
            to="/parking/$parkingId"
            params={{ parkingId: duplicate.parking.id }}
            className={styles.noticeLink}
          >
            Voir ce parking
          </Link>
        </p>
      ) : (
        <p className={styles.notice}>
          {kind === 'street'
            ? 'Déplacez la carte pour placer le repère au milieu des places.'
            : 'Déplacez la carte pour placer le repère sur l’entrée du parking.'}
        </p>
      )}
    </div>
  );
}
