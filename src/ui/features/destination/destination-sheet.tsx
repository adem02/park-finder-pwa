import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useRef, useState, type PointerEvent } from 'react';
import { NetworkError } from '@application/errors/gateway.errors';
import { walkingMinutes, type Place } from '@domain/destination/place';
import type { ParkingId, ParkingSummary } from '@domain/parking/parking-summary';
import { useContainer, useUseCases } from '../../app/container-context';
import { IconButton } from '../../components/icon-button';
import { CloseIcon } from '../../components/icons';
import { useToast } from '../../components/toast';
import { useDebouncedValue } from '../../hooks/use-debounced-value';
import { unwrap } from '../../query/unwrap';
import { PinLegend } from '../map/pin-legend';
import styles from './destination.module.css';

interface DestinationSheetProps {
  destination: Place | null;
  onDestinationChange: (place: Place | null) => void;
  /** Parkings autour de la destination (distance depuis elle), ou null pendant la recherche. */
  parkings: readonly ParkingSummary[] | null;
  now: Date;
  onParkingSelect: (id: ParkingId) => void;
}

const SWIPE_PX = 24;
const NEAREST = 4;

/**
 * Feuille « Où allez-vous ? » (docs/specs/2026-12-05-destination-design.md) : repliée sur un grand
 * champ-bouton, ouverte par un appui ou un glissé vers le haut (saisie, suggestions IGN, Maison,
 * Travail, récents, légende) ; en mode destination, la destination et les parkings les plus proches à pied.
 */
export function DestinationSheet({
  destination,
  onDestinationChange,
  parkings,
  onParkingSelect,
}: DestinationSheetProps) {
  const { places } = useContainer();
  const [open, setOpen] = useState(false);
  const pointerStart = useRef<number | null>(null);

  // Ouverte, la feuille défile : seul un glissé parti de la poignée la referme.
  const onPointerDown = (event: PointerEvent) => {
    const fromHandle = (event.target as Element).closest('[data-sheet-handle]') !== null;
    pointerStart.current = open && !fromHandle ? null : event.clientY;
  };
  const onPointerUp = (event: PointerEvent) => {
    if (pointerStart.current === null) return;
    const moved = event.clientY - pointerStart.current;
    pointerStart.current = null;
    if (moved < -SWIPE_PX) setOpen(true);
    else if (moved > SWIPE_PX) setOpen(false);
  };

  const choose = (place: Place) => {
    places.addRecent(place);
    setOpen(false);
    onDestinationChange(place);
  };

  return (
    <section
      className={`${styles.sheet} ${open ? styles.open : ''}`}
      data-destination-open={open}
      aria-label="Destination"
      onPointerDown={onPointerDown}
      onPointerUp={onPointerUp}
    >
      <span className={styles.handle} aria-hidden="true" data-sheet-handle />
      {open ? (
        <DestinationSearch onChoose={choose} onClose={() => setOpen(false)} />
      ) : destination ? (
        <DestinationResults
          destination={destination}
          parkings={parkings}
          onLeave={() => onDestinationChange(null)}
          onChangeDestination={() => setOpen(true)}
          onParkingSelect={onParkingSelect}
        />
      ) : (
        <button type="button" className={styles.field} onClick={() => setOpen(true)}>
          <SearchIcon />
          Où allez-vous ?
        </button>
      )}
    </section>
  );
}

function SearchIcon() {
  return (
    <svg
      width="22"
      height="22"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      aria-hidden="true"
    >
      <circle cx="11" cy="11" r="6.5" />
      <path d="M16 16l4 4" />
    </svg>
  );
}

function PlaceButton({
  place,
  prefix,
  onClick,
}: {
  place: Place;
  prefix?: string;
  onClick: () => void;
}) {
  return (
    <button type="button" className={styles.place} onClick={onClick}>
      <span className={styles.placeLabel}>
        {prefix ? `${prefix} · ${place.label}` : place.label}
      </span>
      {place.detail && <span className={styles.placeDetail}>{place.detail}</span>}
    </button>
  );
}

function DestinationSearch({
  onChoose,
  onClose,
}: {
  onChoose: (place: Place) => void;
  onClose: () => void;
}) {
  const { places } = useContainer();
  const { searchPlaces } = useUseCases();
  const showToast = useToast();
  const [query, setQuery] = useState('');
  const [picking, setPicking] = useState<'home' | 'work' | null>(null);
  const [saved, setSaved] = useState(() => places.read());
  const debounced = useDebouncedValue(query.trim(), 250);
  const suggestions = useQuery({
    queryKey: ['places', 'search', debounced],
    queryFn: () => unwrap(searchPlaces.execute(debounced)),
    enabled: debounced.length >= 3,
    retry: false,
    staleTime: 5 * 60_000,
    // Hors connexion, la passerelle répond « réseau indisponible » au lieu de mettre la requête en pause.
    networkMode: 'always',
    placeholderData: keepPreviousData,
  });
  const typed = query.trim();
  const searching = typed.length >= 3 && (typed !== debounced || suggestions.isFetching);

  const pick = (place: Place) => {
    if (!picking) {
      onChoose(place);
      return;
    }
    if (picking === 'home') places.saveHome(place);
    else places.saveWork(place);
    showToast(picking === 'home' ? 'Maison enregistrée.' : 'Travail enregistré.');
    setPicking(null);
    setQuery('');
    setSaved(places.read());
  };

  return (
    <div className={styles.search}>
      <div className={styles.searchHeader}>
        <label className={styles.searchLabel}>
          <span className={styles.visuallyHidden}>
            {picking
              ? `Adresse de ${picking === 'home' ? 'Maison' : 'Travail'}`
              : 'Où allez-vous ?'}
          </span>
          <input
            type="search"
            className={styles.input}
            placeholder={
              picking
                ? `Adresse de ${picking === 'home' ? 'Maison' : 'Travail'}`
                : 'Où allez-vous ?'
            }
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            enterKeyHint="search"
            autoComplete="off"
            autoFocus
          />
        </label>
        <IconButton label="Fermer" variant="plain" onClick={onClose}>
          <CloseIcon />
        </IconButton>
      </div>

      {searching && (
        <p className={styles.empty} role="status">
          Recherche…
        </p>
      )}
      {suggestions.isError && !searching && (
        <p className={styles.error} role="alert">
          {suggestions.error instanceof NetworkError
            ? 'Recherche indisponible : pas de réseau ou réseau trop lent.'
            : 'Le service de recherche d’adresses ne répond pas. Réessayez dans un instant.'}
        </p>
      )}
      {suggestions.data && suggestions.data.length > 0 && (
        <ul className={styles.list} aria-label="Suggestions">
          {suggestions.data.map((place) => (
            <li key={`${place.label}-${place.coordinates.latitude}`}>
              <PlaceButton place={place} onClick={() => pick(place)} />
            </li>
          ))}
        </ul>
      )}
      {suggestions.data?.length === 0 && debounced.length >= 3 && (
        <p className={styles.empty}>Aucune adresse trouvée.</p>
      )}

      {!picking && (
        <>
          <ul className={styles.shortcuts} aria-label="Mes lieux">
            <li>
              {saved.home ? (
                <div className={styles.savedRow}>
                  <PlaceButton
                    place={saved.home}
                    prefix="Maison"
                    onClick={() => onChoose(saved.home!)}
                  />
                  <button
                    type="button"
                    className={styles.edit}
                    aria-label="Modifier Maison"
                    onClick={() => setPicking('home')}
                  >
                    Modifier
                  </button>
                </div>
              ) : (
                <button type="button" className={styles.add} onClick={() => setPicking('home')}>
                  Définir Maison
                </button>
              )}
            </li>
            <li>
              {saved.work ? (
                <div className={styles.savedRow}>
                  <PlaceButton
                    place={saved.work}
                    prefix="Travail"
                    onClick={() => onChoose(saved.work!)}
                  />
                  <button
                    type="button"
                    className={styles.edit}
                    aria-label="Modifier Travail"
                    onClick={() => setPicking('work')}
                  >
                    Modifier
                  </button>
                </div>
              ) : (
                <button type="button" className={styles.add} onClick={() => setPicking('work')}>
                  Définir Travail
                </button>
              )}
            </li>
          </ul>

          {saved.recents.length > 0 && (
            <section aria-labelledby="destination-recents">
              <h3 id="destination-recents" className={styles.subtitle}>
                Récents
              </h3>
              <ul className={styles.list} aria-label="Récents">
                {saved.recents.map((place) => (
                  <li key={`${place.label}-${place.coordinates.latitude}`}>
                    <PlaceButton place={place} onClick={() => onChoose(place)} />
                  </li>
                ))}
              </ul>
            </section>
          )}

          <PinLegend />
        </>
      )}
    </div>
  );
}

function DestinationResults({
  destination,
  parkings,
  onLeave,
  onChangeDestination,
  onParkingSelect,
}: {
  destination: Place;
  parkings: readonly ParkingSummary[] | null;
  onLeave: () => void;
  onChangeDestination: () => void;
  onParkingSelect: (id: ParkingId) => void;
}) {
  const nearest = [...(parkings ?? [])]
    .sort((a, b) => a.distanceMeters - b.distanceMeters)
    .slice(0, NEAREST);

  return (
    <div className={styles.results}>
      <div className={styles.resultsHeader}>
        <button type="button" className={styles.destination} onClick={onChangeDestination}>
          <span className={styles.destinationCaption}>Autour de</span>
          <h2 className={styles.destinationName}>{destination.label}</h2>
        </button>
        <IconButton label="Revenir autour de moi" variant="plain" onClick={onLeave}>
          <CloseIcon />
        </IconButton>
      </div>
      {parkings === null ? (
        <p className={styles.empty} role="status">
          Recherche des parkings autour de cette destination…
        </p>
      ) : nearest.length === 0 ? (
        <p className={styles.empty}>Aucun parking gratuit trouvé autour de cette destination.</p>
      ) : (
        <ul className={styles.list} aria-label="Parkings les plus proches à pied">
          {nearest.map((parking) => (
            <li key={parking.id}>
              <button
                type="button"
                className={styles.row}
                onClick={() => onParkingSelect(parking.id)}
              >
                <span className={styles.walk}>
                  <strong>{walkingMinutes(parking.distanceMeters)} min</strong> à pied
                </span>
                <span className={styles.rowName}>{parking.name}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
