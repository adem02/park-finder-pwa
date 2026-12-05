import type {
  FreeSchema,
  PinStyle,
  TextSize,
  ThemePreference,
} from '@application/ports/preferences.port';
import { ChoiceChips, type Choice } from '../../components/choice-chips';
import { useTheme } from '../../theme/theme-provider';
import styles from './profile.module.css';

const THEMES: readonly Choice<ThemePreference>[] = [
  { value: 'auto', label: 'Soleil et lune' },
  { value: 'soleil', label: 'Soleil' },
  { value: 'lune', label: 'Lune' },
  { value: 'systeme', label: 'Comme le téléphone' },
];

const TEXT_SIZES: readonly Choice<TextSize>[] = [
  { value: 'normale', label: 'Normale' },
  { value: 'grande', label: 'Grande' },
  { value: 'tres-grande', label: 'Très grande' },
];

const PIN_STYLES: readonly Choice<PinStyle>[] = [
  { value: 'halo', label: 'Halo' },
  { value: 'bulles', label: 'Bulles' },
];

const FREE_SCHEMAS: readonly Choice<FreeSchema>[] = [
  { value: 'cadran', label: 'Cadran' },
  { value: 'frise', label: 'Frise' },
];

/**
 * Thème, taille du texte, style des pins et schéma de gratuité, en attendant la page Réglages (chantier 6, docs/proposals.md P6) :
 * de quoi essayer Soleil et Lune dès les fondations.
 */
export function DisplaySettings() {
  const { preferences, setPreferences } = useTheme();

  return (
    <section className={styles.card} aria-labelledby="display-title">
      <h2 id="display-title" className={styles.cardTitle}>
        Affichage
      </h2>
      <ChoiceChips
        legend="Thème"
        options={THEMES}
        value={preferences.theme}
        onChange={(theme) => setPreferences({ ...preferences, theme })}
      />
      {preferences.theme === 'auto' && (
        <p className={styles.caption}>Lune entre le crépuscule et l’aube.</p>
      )}
      <ChoiceChips
        legend="Taille du texte"
        options={TEXT_SIZES}
        value={preferences.textSize}
        onChange={(textSize) => setPreferences({ ...preferences, textSize })}
      />
      <ChoiceChips
        legend="Style des pins"
        options={PIN_STYLES}
        value={preferences.pinStyle}
        onChange={(pinStyle) => setPreferences({ ...preferences, pinStyle })}
      />
      <ChoiceChips
        legend="Schéma de gratuité"
        options={FREE_SCHEMAS}
        value={preferences.freeSchema}
        onChange={(freeSchema) => setPreferences({ ...preferences, freeSchema })}
      />
    </section>
  );
}
