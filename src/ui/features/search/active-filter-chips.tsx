import { ParkingFilters } from '@domain/search/parking-filters';
import { CloseIcon } from '../../components/icons';
import { criterionLabel } from './filter-labels';
import styles from './search.module.css';

interface ActiveFilterChipsProps {
  filters: ParkingFilters;
  onChange: (filters: ParkingFilters) => void;
  /** Valeurs par défaut de la personne : un critère égal à son défaut n'a pas de pastille. */
  defaults?: ParkingFilters;
}

/** Critères actifs en pastilles : toucher une pastille retire ce critère. */
export function ActiveFilterChips({
  filters,
  onChange,
  defaults = ParkingFilters.DEFAULT,
}: ActiveFilterChipsProps) {
  const criteria = filters.activeCriteria(defaults);
  if (criteria.length === 0) return null;

  return (
    <ul className={styles.activeChips} aria-label="Filtres actifs">
      {criteria.map((criterion) => {
        const label = criterionLabel(criterion, filters);
        return (
          <li key={criterion}>
            <button
              type="button"
              className={styles.activeChip}
              aria-label={`Retirer le filtre ${label}`}
              onClick={() => onChange(filters.reset(criterion, defaults))}
            >
              {label}
              <CloseIcon width={14} height={14} />
            </button>
          </li>
        );
      })}
    </ul>
  );
}
