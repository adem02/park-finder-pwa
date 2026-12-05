import { Link } from '@tanstack/react-router';
import type {
  DefaultPricing,
  DisplayPreferences,
  FreeSchema,
  PinStyle,
  TextSize,
  ThemePreference,
} from '@application/ports/preferences.port';
import { civilTwilight } from '@domain/geo/daylight';
import { DEFAULT_MAP_CENTER } from '@domain/geo/default-map-center';
import { SEARCH_RADIUS_VALUES } from '@domain/geo/search-radius';
import { parisClock } from '@domain/parking/free-conditions';
import type { CurrentUser } from '@domain/user/current-user';
import { BackButton } from '../../components/back-button';
import { Button } from '../../components/button';
import { ChoiceChips, type Choice } from '../../components/choice-chips';
import { ChevronRightIcon } from '../../components/icons';
import { Switch } from '../../components/switch';
import { useToast } from '../../components/toast';
import { formatDistance } from '../../format/format-distance';
import { useNow } from '../../hooks/use-now';
import { useTheme } from '../../theme/theme-provider';
import { useLogout } from '../auth/use-session';
import { readLastKnownPosition } from '../location/last-position';
import { DeleteAccount } from '../profile/delete-account';
import { EditProfile } from '../profile/edit-profile';
import { ChoiceCards, type CardChoice } from './choice-cards';
import { useNavAppChoices } from './nav-apps';
import styles from './settings.module.css';

const mini = (variant: string) => <span className={`${styles.mini} ${styles[variant] ?? ''}`} />;

const THEMES: readonly CardChoice<ThemePreference>[] = [
  { value: 'auto', label: 'Soleil et lune', picture: mini('miniAuto') },
  { value: 'soleil', label: 'Soleil', picture: mini('miniSoleil') },
  { value: 'lune', label: 'Lune', picture: mini('miniLune') },
  { value: 'systeme', label: 'Comme le téléphone', picture: mini('miniSysteme') },
];
const PIN_STYLES: readonly CardChoice<PinStyle>[] = [
  { value: 'halo', label: 'Halo', picture: mini('miniHalo') },
  { value: 'bulles', label: 'Bulles', picture: mini('miniBulles') },
];
const FREE_SCHEMAS: readonly CardChoice<FreeSchema>[] = [
  { value: 'cadran', label: 'Cadran', picture: mini('miniCadran') },
  { value: 'frise', label: 'Frise', picture: mini('miniFrise') },
];
const TEXT_SIZES: readonly Choice<TextSize>[] = [
  { value: 'normale', label: 'Normale' },
  { value: 'grande', label: 'Grande' },
  { value: 'tres-grande', label: 'Très grande' },
];
const PRICINGS: readonly Choice<DefaultPricing>[] = [
  { value: 'free', label: 'Totalement gratuit' },
  { value: 'all', label: 'Toutes' },
];
const RADII: readonly Choice<number>[] = SEARCH_RADIUS_VALUES.map((meters) => ({
  value: meters,
  label: formatDistance(meters),
}));

const clock = (date: Date) => {
  const { minutes } = parisClock(date);
  const rest = minutes % 60;
  return `${Math.floor(minutes / 60)} h${rest === 0 ? '' : ` ${String(rest).padStart(2, '0')}`}`;
};

/** « Ce soir, Lune à 17 h 23 · demain, Soleil à 7 h 44 », ou null sans crépuscule (jour polaire…). */
function nextSwitches(now: Date): string | null {
  const position = readLastKnownPosition() ?? DEFAULT_MAP_CENTER.toSnapshot();
  const today = civilTwilight(now, position);
  const tomorrow = civilTwilight(new Date(now.getTime() + 86_400_000), position);
  if (today.kind !== 'normal' || tomorrow.kind !== 'normal') return null;
  return `Ce soir, Lune à ${clock(today.dusk)} · demain, Soleil à ${clock(tomorrow.dawn)}`;
}

/**
 * Réglages (docs/specs/2026-12-05-reglages-design.md), ouverts depuis la carte du profil : apparence,
 * carte, conduite, position, compte, à propos.
 */
export function SettingsPage({ user }: { user: CurrentUser }) {
  const { preferences, setPreferences } = useTheme();
  const navApps = useNavAppChoices('Demander à chaque fois');
  const logout = useLogout();
  const showToast = useToast();
  const now = useNow(60_000);
  const set = (changes: Partial<DisplayPreferences>) =>
    setPreferences({ ...preferences, ...changes });
  const switches = preferences.theme === 'auto' ? nextSwitches(now) : null;

  const checkForUpdate = async () => {
    const registration = await globalThis.navigator?.serviceWorker?.getRegistration();
    await registration?.update();
    showToast('Recherche de mise à jour lancée : un message s’affichera s’il y en a une.');
  };

  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <BackButton variant="plain" />
        <h1 className={styles.title}>Réglages</h1>
      </header>

      <section className={styles.section} aria-labelledby="settings-appearance">
        <h2 id="settings-appearance" className={styles.sectionTitle}>
          Apparence
        </h2>
        <ChoiceCards
          legend="Thème"
          options={THEMES}
          value={preferences.theme}
          onChange={(theme) => set({ theme })}
        />
        {switches && <p className={styles.hint}>{switches}</p>}
        <ChoiceChips
          legend="Taille du texte"
          options={TEXT_SIZES}
          value={preferences.textSize}
          onChange={(textSize) => set({ textSize })}
        />
        <p className={styles.preview}>
          <span className={styles.previewPlate}>GRATUIT</span> encore 1 h 20
        </p>
      </section>

      <section className={styles.section} aria-labelledby="settings-map">
        <h2 id="settings-map" className={styles.sectionTitle}>
          Carte
        </h2>
        <ChoiceCards
          legend="Style des pins"
          options={PIN_STYLES}
          value={preferences.pinStyle}
          onChange={(pinStyle) => set({ pinStyle })}
        />
        <ChoiceCards
          legend="Schéma de gratuité"
          options={FREE_SCHEMAS}
          value={preferences.freeSchema}
          onChange={(freeSchema) => set({ freeSchema })}
        />
      </section>

      <section className={styles.section} aria-labelledby="settings-driving">
        <h2 id="settings-driving" className={styles.sectionTitle}>
          Conduite
        </h2>
        <ChoiceChips
          legend="Appli GPS"
          options={navApps}
          value={preferences.navApp}
          onChange={(navApp) => set({ navApp })}
        />
        <ChoiceChips
          legend="Gratuité par défaut"
          options={PRICINGS}
          value={preferences.defaultPricing}
          onChange={(defaultPricing) => set({ defaultPricing })}
        />
        <ChoiceChips
          legend="Rayon par défaut"
          options={RADII}
          value={preferences.defaultRadius}
          onChange={(defaultRadius) => set({ defaultRadius })}
        />
      </section>

      <section className={styles.section} aria-labelledby="settings-position">
        <h2 id="settings-position" className={styles.sectionTitle}>
          Position
        </h2>
        <Switch
          label="Suivre ma position en direct"
          hint="Seulement quand l’app est à l’écran. Sinon, la carte part de votre dernière position et « Me localiser » la met à jour."
          checked={preferences.liveLocation}
          onChange={(liveLocation) => set({ liveLocation })}
        />
      </section>

      <section className={styles.section} aria-labelledby="settings-account">
        <h2 id="settings-account" className={styles.sectionTitle}>
          Compte
        </h2>
        <div className={styles.row}>
          <span>Mon profil</span>
          <EditProfile user={user} />
        </div>
        <Button
          variant="secondary"
          block
          loading={logout.isPending}
          onClick={() => logout.mutate()}
        >
          Se déconnecter
        </Button>
        <DeleteAccount />
      </section>

      <section className={styles.section} aria-labelledby="settings-about">
        <h2 id="settings-about" className={styles.sectionTitle}>
          À propos
        </h2>
        <Link to="/confidentialite" className={styles.link}>
          Confidentialité
          <ChevronRightIcon width={18} height={18} />
        </Link>
        <Link to="/sources" className={styles.link}>
          Sources des données
          <ChevronRightIcon width={18} height={18} />
        </Link>
        <p className={styles.version}>Version {__APP_VERSION__}</p>
        <Button variant="secondary" block onClick={() => void checkForUpdate()}>
          Rechercher une mise à jour
        </Button>
      </section>
    </main>
  );
}
