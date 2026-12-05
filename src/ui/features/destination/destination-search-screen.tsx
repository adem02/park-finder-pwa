import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useEffect, useState, type ReactNode, type RefObject } from 'react';
import { NetworkError } from '@application/errors/gateway.errors';
import type { Place } from '@domain/destination/place';
import { useContainer, useUseCases } from '../../app/container-context';
import { IconButton } from '../../components/icon-button';
import {
  ArrowLeftIcon,
  BriefcaseIcon,
  ClockIcon,
  CloseIcon,
  HomeIcon,
  PinIcon,
  SearchIcon,
} from '../../components/icons';
import { useToast } from '../../components/toast';
import { useDebouncedValue } from '../../hooks/use-debounced-value';
import { unwrap } from '../../query/unwrap';
import styles from './destination.module.css';

export type SavedSlot = 'home' | 'work';

const SLOT_NAMES: Record<SavedSlot, string> = { home: 'Maison', work: 'Travail' };

interface DestinationSearchScreenProps {
  dialogRef: RefObject<HTMLDialogElement | null>;
  open: boolean;
  /** Ouverte pour enregistrer Maison ou Travail plutôt que pour choisir une destination. */
  initialPicking: SavedSlot | null;
  onChoose: (place: Place) => void;
  /** Maison ou Travail enregistré ; `close` : la recherche avait été ouverte pour ça seulement. */
  onSaved: (close: boolean) => void;
  onClose: () => void;
}

/**
 * Recherche de destination en plein écran (retour d'Ahmed, 2026-12-05) : le champ reste en haut,
 * visible au-dessus du clavier, et les suggestions ont tout l'écran. Sans saisie : Maison, Travail
 * et les récents. Construite sur <dialog> : focus piégé, Échap la ferme.
 */
export function DestinationSearchScreen({
  dialogRef,
  open,
  initialPicking,
  onChoose,
  onSaved,
  onClose,
}: DestinationSearchScreenProps) {
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open, dialogRef]);

  return (
    <dialog
      ref={dialogRef}
      className={styles.screen}
      aria-label="Rechercher une destination"
      onClose={onClose}
    >
      {/* Démonté à la fermeture : chaque ouverture repart d'une saisie vide. */}
      {open && (
        <SearchContent
          initialPicking={initialPicking}
          onChoose={onChoose}
          onSaved={onSaved}
          onClose={onClose}
        />
      )}
    </dialog>
  );
}

function SearchContent({
  initialPicking,
  onChoose,
  onSaved,
  onClose,
}: Omit<DestinationSearchScreenProps, 'dialogRef' | 'open'>) {
  const { places } = useContainer();
  const { searchPlaces } = useUseCases();
  const showToast = useToast();
  const [query, setQuery] = useState('');
  const [picking, setPicking] = useState<SavedSlot | null>(initialPicking);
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
  const prompt = picking ? `Adresse de ${SLOT_NAMES[picking]}` : 'Où allez-vous ?';

  const pick = (place: Place) => {
    if (!picking) {
      onChoose(place);
      return;
    }
    if (picking === 'home') places.saveHome(place);
    else places.saveWork(place);
    showToast(picking === 'home' ? 'Maison enregistrée.' : 'Travail enregistré.');
    setSaved(places.read());
    setQuery('');
    setPicking(null);
    onSaved(initialPicking !== null);
  };

  const slot = (name: SavedSlot, icon: ReactNode) => {
    const place = saved[name];
    if (!place) {
      return (
        <li>
          <button type="button" className={styles.row} onClick={() => setPicking(name)}>
            <span className={styles.rowIcon}>{icon}</span>
            <span className={`${styles.rowLabel} ${styles.rowAction}`}>
              Définir {SLOT_NAMES[name]}
            </span>
          </button>
        </li>
      );
    }
    return (
      <li className={styles.savedRow}>
        <PlaceRow
          icon={icon}
          title={SLOT_NAMES[name]}
          detail={place.label}
          onClick={() => onChoose(place)}
        />
        <button
          type="button"
          className={styles.edit}
          aria-label={`Modifier ${SLOT_NAMES[name]}`}
          onClick={() => setPicking(name)}
        >
          Modifier
        </button>
      </li>
    );
  };

  return (
    <div className={styles.screenBody}>
      <div className={styles.screenBar}>
        <IconButton label="Retour" variant="plain" className={styles.back} onClick={onClose}>
          <ArrowLeftIcon />
        </IconButton>
        <label className={styles.inputWrap}>
          <SearchIcon width={20} height={20} className={styles.inputIcon} />
          <span className={styles.visuallyHidden}>{prompt}</span>
          <input
            type="search"
            className={styles.input}
            placeholder={prompt}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            enterKeyHint="search"
            autoComplete="off"
            autoFocus
          />
        </label>
        {query && (
          <IconButton label="Effacer" variant="plain" onClick={() => setQuery('')}>
            <CloseIcon width={18} height={18} />
          </IconButton>
        )}
      </div>

      <div className={styles.screenScroll}>
        {searching && (
          <p className={styles.status} role="status">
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
        {typed.length >= 3 && suggestions.data && suggestions.data.length > 0 && (
          <ul className={styles.group} aria-label="Suggestions">
            {suggestions.data.map((place) => (
              <li key={`${place.label}-${place.coordinates.latitude}`}>
                <PlaceRow
                  icon={<PinIcon width={20} height={20} />}
                  title={place.label}
                  detail={place.detail}
                  onClick={() => pick(place)}
                />
              </li>
            ))}
          </ul>
        )}
        {suggestions.data?.length === 0 && debounced.length >= 3 && !searching && (
          <p className={styles.status}>Aucune adresse trouvée.</p>
        )}

        {!picking && typed.length < 3 && (
          <>
            <ul className={styles.group} aria-label="Mes lieux">
              {slot('home', <HomeIcon width={20} height={20} />)}
              {slot('work', <BriefcaseIcon width={20} height={20} />)}
            </ul>
            {saved.recents.length > 0 && (
              <section className={styles.groupSection} aria-labelledby="search-recents">
                <h2 id="search-recents" className={styles.groupTitle}>
                  Récents
                </h2>
                <ul className={styles.group} aria-label="Récents">
                  {saved.recents.map((place) => (
                    <li key={`${place.label}-${place.coordinates.latitude}`}>
                      <PlaceRow
                        icon={<ClockIcon width={20} height={20} />}
                        title={place.label}
                        detail={place.detail}
                        onClick={() => onChoose(place)}
                      />
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </>
        )}
      </div>
    </div>
  );
}

/** Une ligne de lieu : pastille d'icône, nom en gras, précision dessous. */
export function PlaceRow({
  icon,
  title,
  detail,
  onClick,
}: {
  icon: ReactNode;
  title: string;
  detail: string | null;
  onClick: () => void;
}) {
  return (
    <button type="button" className={styles.row} onClick={onClick}>
      <span className={styles.rowIcon}>{icon}</span>
      <span className={styles.rowText}>
        <span className={styles.rowLabel}>{title}</span>{' '}
        {detail && <span className={styles.rowDetail}>{detail}</span>}
      </span>
    </button>
  );
}
