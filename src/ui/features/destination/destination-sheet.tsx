import { useMemo, useRef, useState, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { walkingMinutes, type Place } from '@domain/destination/place';
import type { ParkingId, ParkingSummary } from '@domain/parking/parking-summary';
import { useContainer } from '../../app/container-context';
import { IconButton } from '../../components/icon-button';
import { BriefcaseIcon, ClockIcon, CloseIcon, HomeIcon, SearchIcon } from '../../components/icons';
import { PinLegend } from '../map/pin-legend';
import { DestinationSearchScreen, PlaceRow, type SavedSlot } from './destination-search-screen';
import { useExpandable } from './use-expandable';
import styles from './destination.module.css';

interface DestinationSheetProps {
  destination: Place | null;
  onDestinationChange: (place: Place | null) => void;
  /** Parkings autour de la destination (distance depuis elle), ou null pendant la recherche. */
  parkings: readonly ParkingSummary[] | null;
  now: Date;
  onParkingSelect: (id: ParkingId) => void;
}

const NEAREST = 4;
const RECENTS_IN_SHEET = 3;

/**
 * Feuille « Où allez-vous ? » (docs/specs/2026-12-05-destination-design.md, retours du
 * 2026-12-05) : repliée sur un champ, elle se glisse vers le haut (ou d'un appui sur la poignée)
 * pour montrer Maison, Travail, les récents et la légende. Le champ ouvre la recherche en plein
 * écran. En mode destination : la destination, et les parkings les plus proches à pied.
 */
export function DestinationSheet({
  destination,
  onDestinationChange,
  parkings,
  onParkingSelect,
}: DestinationSheetProps) {
  const { places } = useContainer();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [search, setSearch] = useState<{ picking: SavedSlot | null } | null>(null);
  const [savedVersion, setSavedVersion] = useState(0);
  // Relu à chaque enregistrement (Maison, Travail, récents).
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const saved = useMemo(() => places.read(), [places, savedVersion]);

  // En mode destination, la liste des parkings est dépliée d'emblée ; sinon la feuille est repliée.
  // Chaque nouvelle destination redéplie la liste, même choisie depuis le mode destination.
  const destinationKey = destination
    ? `${destination.label}@${destination.coordinates.latitude},${destination.coordinates.longitude}`
    : null;
  const [expanded, setExpanded] = useState(destination !== null);
  const [trackedKey, setTrackedKey] = useState(destinationKey);
  if (trackedKey !== destinationKey) {
    setTrackedKey(destinationKey);
    setExpanded(destinationKey !== null);
  }
  const { regionRef, contentRef, handlers, onTransitionEnd, onTransitionCancel } = useExpandable(
    expanded,
    setExpanded,
  );

  const openSearch = (picking: SavedSlot | null) => {
    // Ouverte dans le geste même de l'appui : iOS n'ouvre le clavier qu'à cette condition.
    flushSync(() => {
      setSearch({ picking });
      if (!picking) setExpanded(false);
    });
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) dialog.showModal();
    dialog?.querySelector('input')?.focus();
  };

  const closeSearch = () => {
    setSearch(null);
    setSavedVersion((version) => version + 1);
  };

  const choose = (place: Place) => {
    places.addRecent(place);
    closeSearch();
    onDestinationChange(place);
  };

  return (
    <section className={styles.sheet} data-destination-expanded={expanded} aria-label="Destination">
      <div className={styles.top} data-sheet-drag {...handlers}>
        <button
          type="button"
          className={styles.handle}
          aria-label={expanded ? 'Réduire' : 'Agrandir'}
          aria-expanded={expanded}
          onClick={() => setExpanded(!expanded)}
        >
          <span className={styles.handleBar} aria-hidden="true" />
        </button>
        {destination ? (
          <div className={styles.resultsHeader}>
            <button type="button" className={styles.destination} onClick={() => openSearch(null)}>
              <span className={styles.destinationCaption}>Autour de</span>
              <h2 className={styles.destinationName}>{destination.label}</h2>
            </button>
            <IconButton
              label="Quitter la destination"
              variant="plain"
              className={styles.leave}
              onClick={() => onDestinationChange(null)}
            >
              <CloseIcon width={20} height={20} />
            </IconButton>
          </div>
        ) : (
          <button type="button" className={styles.field} onClick={() => openSearch(null)}>
            <SearchIcon width={20} height={20} className={styles.fieldIcon} />
            Où allez-vous ?
          </button>
        )}
      </div>

      <div
        ref={regionRef}
        className={styles.more}
        data-expandable-region
        aria-hidden={!expanded}
        inert={!expanded}
        onTransitionEnd={onTransitionEnd}
        onTransitionCancel={onTransitionCancel}
      >
        <div ref={contentRef} className={styles.moreContent}>
          {destination ? (
            <NearestParkings parkings={parkings} onParkingSelect={onParkingSelect} />
          ) : (
            <>
              <ul className={styles.group} aria-label="Mes lieux">
                <SavedPlace
                  name="Maison"
                  icon={<HomeIcon width={20} height={20} />}
                  place={saved.home}
                  onGo={choose}
                  onDefine={() => openSearch('home')}
                />
                <SavedPlace
                  name="Travail"
                  icon={<BriefcaseIcon width={20} height={20} />}
                  place={saved.work}
                  onGo={choose}
                  onDefine={() => openSearch('work')}
                />
              </ul>
              {saved.recents.length > 0 && (
                <section className={styles.groupSection} aria-labelledby="sheet-recents">
                  <h3 id="sheet-recents" className={styles.groupTitle}>
                    Récents
                  </h3>
                  <ul className={styles.group} aria-label="Récents">
                    {saved.recents.slice(0, RECENTS_IN_SHEET).map((place) => (
                      <li key={`${place.label}-${place.coordinates.latitude}`}>
                        <PlaceRow
                          icon={<ClockIcon width={20} height={20} />}
                          title={place.label}
                          detail={place.detail}
                          onClick={() => choose(place)}
                        />
                      </li>
                    ))}
                  </ul>
                </section>
              )}
              <PinLegend />
            </>
          )}
        </div>
      </div>

      <DestinationSearchScreen
        dialogRef={dialogRef}
        open={search !== null}
        initialPicking={search?.picking ?? null}
        onChoose={choose}
        onSaved={(close) => {
          setSavedVersion((version) => version + 1);
          if (close) setSearch(null);
        }}
        onClose={closeSearch}
      />
    </section>
  );
}

function SavedPlace({
  name,
  icon,
  place,
  onGo,
  onDefine,
}: {
  name: string;
  icon: ReactNode;
  place: Place | null;
  onGo: (place: Place) => void;
  onDefine: () => void;
}) {
  return (
    <li>
      {place ? (
        <PlaceRow icon={icon} title={name} detail={place.label} onClick={() => onGo(place)} />
      ) : (
        <button type="button" className={styles.row} onClick={onDefine}>
          <span className={styles.rowIcon}>{icon}</span>
          <span className={`${styles.rowLabel} ${styles.rowAction}`}>Définir {name}</span>
        </button>
      )}
    </li>
  );
}

function NearestParkings({
  parkings,
  onParkingSelect,
}: {
  parkings: readonly ParkingSummary[] | null;
  onParkingSelect: (id: ParkingId) => void;
}) {
  if (parkings === null) {
    return (
      <p className={styles.status} role="status">
        Recherche des parkings autour de cette destination…
      </p>
    );
  }
  const nearest = [...parkings]
    .sort((a, b) => a.distanceMeters - b.distanceMeters)
    .slice(0, NEAREST);
  if (nearest.length === 0) {
    return (
      <p className={styles.status}>Aucun parking gratuit trouvé autour de cette destination.</p>
    );
  }
  return (
    <ul className={styles.group} aria-label="Parkings les plus proches à pied">
      {nearest.map((parking) => (
        <li key={parking.id}>
          <button
            type="button"
            className={styles.parking}
            onClick={() => onParkingSelect(parking.id)}
          >
            <span className={styles.walk}>
              <strong>{walkingMinutes(parking.distanceMeters)} min</strong> à pied
            </span>
            <span className={styles.parkingName}>{parking.name}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}
