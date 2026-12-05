import { useState } from 'react';
import type { DirectionsLink } from '@application/ports/directions.port';
import { useTheme } from '../../theme/theme-provider';

/**
 * « Y aller » : ouvre directement l'appli GPS choisie dans les Réglages ; sinon (« Demander à chaque
 * fois », ou appli absente ici, comme Plans hors Apple) ouvre la feuille des applis.
 */
export function useGoThere(links: readonly DirectionsLink[]) {
  const { preferences } = useTheme();
  const [sheetOpen, setSheetOpen] = useState(false);
  const chosen = links.find((link) => link.app === preferences.navApp);

  const go = () => {
    if (chosen) window.open(chosen.url, '_blank', 'noopener');
    else setSheetOpen(true);
  };
  return { go, sheetOpen, closeSheet: () => setSheetOpen(false) };
}
