import { Link } from '@tanstack/react-router';
import { useState } from 'react';
import type { TextSize, ThemePreference } from '@application/ports/preferences.port';
import { ChoiceChips, type Choice } from '../../components/choice-chips';
import { IconButton } from '../../components/icon-button';
import { ChevronRightIcon, GearIcon } from '../../components/icons';
import { Sheet } from '../../components/sheet';
import { useTheme } from '../../theme/theme-provider';
import { useNavAppChoices } from '../settings/nav-apps';
import styles from './map-page.module.css';

const THEMES: readonly Choice<ThemePreference>[] = [
  { value: 'soleil', label: 'Soleil' },
  { value: 'auto', label: 'Auto' },
  { value: 'lune', label: 'Lune' },
];
const TEXT_SIZES: readonly Choice<TextSize>[] = [
  { value: 'normale', label: 'Normale' },
  { value: 'grande', label: 'Grande' },
  { value: 'tres-grande', label: 'Très grande' },
];

/**
 * Réglages rapides, depuis la carte : seulement ce qu'on change en voiture (thème, taille du texte,
 * appli GPS) ; le reste est dans « Tous les réglages » (docs/specs/2026-12-05-reglages-design.md).
 */
export function QuickSettings({ className }: { className?: string }) {
  const { preferences, setPreferences } = useTheme();
  const navApps = useNavAppChoices('Demander');
  const [open, setOpen] = useState(false);

  return (
    <>
      <IconButton label="Réglages rapides" className={className} onClick={() => setOpen(true)}>
        <GearIcon />
      </IconButton>
      <Sheet open={open} title="Réglages rapides" onClose={() => setOpen(false)}>
        <div className={styles.quickSettings}>
          <ChoiceChips
            legend="Thème"
            options={THEMES}
            value={preferences.theme === 'systeme' ? null : preferences.theme}
            onChange={(theme) => setPreferences({ ...preferences, theme })}
          />
          <ChoiceChips
            legend="Taille du texte"
            options={TEXT_SIZES}
            value={preferences.textSize}
            onChange={(textSize) => setPreferences({ ...preferences, textSize })}
          />
          <ChoiceChips
            legend="Appli GPS"
            options={navApps}
            value={preferences.navApp}
            onChange={(navApp) => setPreferences({ ...preferences, navApp })}
          />
          <Link to="/reglages" className={styles.allSettings}>
            Tous les réglages
            <ChevronRightIcon width={18} height={18} />
          </Link>
        </div>
      </Sheet>
    </>
  );
}
