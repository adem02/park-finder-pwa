import { useId, type ReactNode } from 'react';
import styles from './settings.module.css';

export interface CardChoice<T extends string> {
  readonly value: T;
  readonly label: string;
  /** Petite illustration au-dessus du libellé (aperçu du thème, du style de pin…). */
  readonly picture: ReactNode;
}

interface ChoiceCardsProps<T extends string> {
  legend: string;
  options: readonly CardChoice<T>[];
  value: T;
  onChange: (value: T) => void;
}

/** Choix illustré en grandes cartes (boutons radio natifs : clavier et lecteurs d'écran inclus). */
export function ChoiceCards<T extends string>({
  legend,
  options,
  value,
  onChange,
}: ChoiceCardsProps<T>) {
  const name = useId();
  return (
    <fieldset className={styles.cardGroup}>
      <legend className={styles.legend}>{legend}</legend>
      <div className={styles.cards}>
        {options.map((option) => (
          <label key={option.value} className={styles.choiceCard}>
            <input
              type="radio"
              className={styles.radio}
              name={name}
              checked={option.value === value}
              onChange={() => onChange(option.value)}
            />
            <span className={styles.picture} aria-hidden="true">
              {option.picture}
            </span>
            <span className={styles.cardLabel}>{option.label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
