import { Link } from '@tanstack/react-router';
import { useMemo } from 'react';
import type { ParkingSummary } from '@domain/parking/parking-summary';
import { useUseCases } from '../../app/container-context';
import { Button } from '../../components/button';
import { IconButton } from '../../components/icon-button';
import { CheckBadgeIcon, CloseIcon } from '../../components/icons';
import { formatDistance } from '../../format/format-distance';
import { formatTimeAgo } from '../../format/format-time-ago';
import { useTheme } from '../../theme/theme-provider';
import { DirectionsSheet } from '../parking/directions-sheet';
import { FreeNow } from '../parking/free-now/free-now';
import { PARKING_KIND_LABELS } from '../parking/parking-kind-labels';
import { useGoThere } from '../parking/use-go-there';
import { useDragDismiss } from '../../hooks/use-drag-dismiss';
import styles from './parking-preview-card.module.css';

interface ParkingPreviewCardProps {
  parking: ParkingSummary;
  now: Date;
  onClose: () => void;
}

/**
 * Aperçu flottant d'un pin, pour quelqu'un au volant : la gratuité à l'instant en grand, trois
 * chiffres, puis « Y aller » (docs/specs/2026-12-05-gratuite-maintenant-design.md).
 */
export function ParkingPreviewCard({ parking, now, onClose }: ParkingPreviewCardProps) {
  const { getDirections } = useUseCases();
  const { preferences } = useTheme();
  const { ref: cardRef, handlers: dragToClose } = useDragDismiss<HTMLElement>(onClose);
  const directions = useMemo(
    () => getDirections.execute({ destination: parking.coordinates, label: parking.name }),
    [getDirections, parking],
  );
  const goThere = useGoThere(directions);

  const spots = parking.availability.spotsAt(now);
  const reportedAt = parking.availability.reportedAt;
  let freeLabel = 'libres · pas d’info';
  if (spots === 0) freeLabel = 'Complet';
  else if (spots !== null && reportedAt) freeLabel = `libres · ${formatTimeAgo(reportedAt, now)}`;

  return (
    <article ref={cardRef} className={styles.card} aria-label={`Parking ${parking.name}`}>
      {/* On glisse l'aperçu vers le bas par son en-tête pour le fermer. */}
      <header className={styles.header} {...dragToClose}>
        <div className={styles.titles}>
          <h2 className={styles.name}>{parking.name}</h2>
          <p className={styles.meta}>
            {PARKING_KIND_LABELS[parking.kind]}
            {parking.isVerified() && (
              <span className={styles.verified}>
                <CheckBadgeIcon />
                Vérifié
              </span>
            )}
          </p>
        </div>
        <IconButton label="Fermer" variant="plain" onClick={onClose}>
          <CloseIcon />
        </IconButton>
      </header>

      <FreeNow
        conditions={parking.freeConditions}
        now={now}
        schema={preferences.freeSchema}
        size="compact"
      />

      <ul className={styles.figures} aria-label="En bref">
        <li className={styles.figure}>
          <strong>{formatDistance(parking.distanceMeters)}</strong>
          <span>distance</span>
        </li>
        <li className={styles.figure}>
          <strong>{spots === null ? '–' : spots}</strong>
          <span>{freeLabel}</span>
        </li>
        <li className={styles.figure}>
          <strong>{parking.totalSpots}</strong>
          <span>places</span>
        </li>
      </ul>

      <div className={styles.actions}>
        <Button block onClick={goThere.go}>
          Y aller
        </Button>
        <Link
          to="/parking/$parkingId"
          params={{ parkingId: parking.id }}
          className={styles.detailsLink}
        >
          Détails
        </Link>
      </div>

      <DirectionsSheet open={goThere.sheetOpen} links={directions} onClose={goThere.closeSheet} />
    </article>
  );
}
