import { useId, useState } from 'react';
import { ParkingFilters, type ParkingFiltersSnapshot } from '@domain/search/parking-filters';
import { Button } from '../../components/button';
import { ChoiceChips } from '../../components/choice-chips';
import { Sheet } from '../../components/sheet';
import { Switch } from '../../components/switch';
import { MIN_SPOTS_CHOICES, PRICING_CHOICES, RADIUS_CHOICES, SORT_CHOICES } from './filter-labels';
import styles from './search.module.css';

interface FiltersSheetProps {
  open: boolean;
  filters: ParkingFilters;
  onClose: () => void;
  onApply: (filters: ParkingFilters) => void;
  /** « Réinitialiser » revient aux valeurs par défaut de la personne. */
  defaults?: ParkingFilters;
}

/** Panneau « Filtres » : les choix restent un brouillon jusqu'à « Appliquer ». */
export function FiltersSheet({
  open,
  filters,
  onClose,
  onApply,
  defaults = ParkingFilters.DEFAULT,
}: FiltersSheetProps) {
  const formId = useId();
  const [draft, setDraft] = useState(() => filters.toSnapshot());
  // Chaque ouverture repart des filtres en cours (ajusté pendant le rendu, sans effet).
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setDraft(filters.toSnapshot());
  }

  return (
    <Sheet
      open={open}
      title="Filtres"
      onClose={onClose}
      footer={
        <div className={styles.filtersActions}>
          <Button variant="secondary" onClick={() => setDraft(defaults.toSnapshot())}>
            Réinitialiser
          </Button>
          <Button type="submit" form={formId}>
            Appliquer
          </Button>
        </div>
      }
    >
      {open && (
        <FiltersForm
          id={formId}
          draft={draft}
          onChange={(changes) => setDraft((current) => ({ ...current, ...changes }))}
          onApply={() => {
            onApply(ParkingFilters.fromSnapshot(draft));
            onClose();
          }}
        />
      )}
    </Sheet>
  );
}

function FiltersForm({
  id,
  draft,
  onChange: change,
  onApply,
}: {
  id: string;
  draft: ParkingFiltersSnapshot;
  onChange: (changes: Partial<ParkingFiltersSnapshot>) => void;
  onApply: () => void;
}) {
  return (
    <form
      id={id}
      className={styles.filtersForm}
      onSubmit={(event) => {
        event.preventDefault();
        onApply();
      }}
    >
      <ChoiceChips
        legend="Rayon de recherche"
        options={RADIUS_CHOICES}
        value={draft.radiusMeters}
        onChange={(radiusMeters) => change({ radiusMeters })}
      />
      <ChoiceChips
        legend="Gratuité"
        options={PRICING_CHOICES}
        value={draft.pricing}
        onChange={(pricing) => change({ pricing })}
      />
      <ChoiceChips
        legend="Places au total"
        options={MIN_SPOTS_CHOICES}
        value={draft.minSpots}
        onChange={(minSpots) => change({ minSpots })}
      />
      <ChoiceChips
        legend="Trier par"
        options={SORT_CHOICES}
        value={draft.sort}
        onChange={(sort) => change({ sort })}
      />
      <div className={styles.switches}>
        <Switch
          label="Places disponibles uniquement"
          hint="Signalement de moins de 15 min avec au moins une place"
          checked={draft.availableOnly}
          onChange={(availableOnly) => change({ availableOnly })}
        />
        <Switch
          label="Parkings vérifiés uniquement"
          hint="Validés par la communauté"
          checked={draft.verifiedOnly}
          onChange={(verifiedOnly) => change({ verifiedOnly })}
        />
      </div>
    </form>
  );
}
