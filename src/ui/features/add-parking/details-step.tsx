import { PARKING_SPOTS_MAX, PARKING_SPOTS_MIN } from '@domain/parking/new-parking';
import type { ParkingKind } from '@domain/parking/parking-kind';
import type { FreeConditions } from '@domain/parking/free-conditions';
import { FreeConditionsFields } from './free-conditions-fields';
import { Stepper } from '../../components/stepper';
import { TextField } from '../../components/text-field';
import styles from './add-parking.module.css';

interface DetailsStepProps {
  kind: ParkingKind;
  name: string;
  totalSpots: number;
  nameError: string | null;
  spotsError: string | null;
  freeConditions: FreeConditions;
  conditionsError: string | null;
  onFreeConditionsChange: (value: FreeConditions) => void;
  onNameChange: (name: string) => void;
  onTotalSpotsChange: (spots: number) => void;
}

/** Étape 2 : nom (3 à 100 caractères), nombre de places (1 à 1000) et gratuité. */
export function DetailsStep({
  kind,
  name,
  totalSpots,
  nameError,
  spotsError,
  freeConditions,
  conditionsError,
  onFreeConditionsChange,
  onNameChange,
  onTotalSpotsChange,
}: DetailsStepProps) {
  return (
    <div className={styles.formStep}>
      <TextField
        label={kind === 'street' ? 'Nom de la rue' : 'Nom du parking'}
        placeholder={kind === 'street' ? 'Ex. Rue de Vesle' : 'Ex. Parking de la médiathèque'}
        autoComplete="off"
        maxLength={120}
        value={name}
        onChange={(event) => onNameChange(event.target.value)}
        error={nameError}
        hint="Un nom que les autres reconnaîtront sur place."
      />
      <div className={styles.spots}>
        <Stepper
          label={kind === 'street' ? 'Nombre de places' : 'Nombre total de places'}
          value={totalSpots}
          min={PARKING_SPOTS_MIN}
          max={PARKING_SPOTS_MAX}
          onChange={onTotalSpotsChange}
        />
        {spotsError && <p className={styles.fieldError}>{spotsError}</p>}
      </div>
      <FreeConditionsFields
        value={freeConditions}
        error={conditionsError}
        onChange={onFreeConditionsChange}
      />
    </div>
  );
}
