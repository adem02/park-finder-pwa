import { useEffect } from 'react';
import { useTheme } from '../../theme/theme-provider';
import styles from './map-page.module.css';

const VISIBLE_MS = 10_000;

/**
 * Annonce de la bascule automatique Soleil ↔ Lune (docs/specs/2026-12-05-reglages-design.md) :
 * « Garder Soleil » garde l'ancien thème jusqu'à la prochaine bascule. Disparaît seule après 10 s.
 */
export function AutoSwitchBanner() {
  const { autoSwitchedTo, keepPrevious, dismissAutoSwitch } = useTheme();

  useEffect(() => {
    if (!autoSwitchedTo) return;
    const timer = setTimeout(dismissAutoSwitch, VISIBLE_MS);
    return () => clearTimeout(timer);
  }, [autoSwitchedTo, dismissAutoSwitch]);

  if (!autoSwitchedTo) return null;
  const lune = autoSwitchedTo === 'lune';
  return (
    <div className={styles.autoSwitch} role="status">
      <p className={styles.autoSwitchText}>
        {lune ? 'Mode Lune · le soleil s’est couché' : 'Mode Soleil · le soleil s’est levé'}
      </p>
      <button type="button" className={styles.autoSwitchKeep} onClick={keepPrevious}>
        {lune ? 'Garder Soleil' : 'Garder Lune'}
      </button>
    </div>
  );
}
