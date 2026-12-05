import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from 'react';
import type { DisplayPreferences } from '@application/ports/preferences.port';
import { useContainer } from '../app/container-context';
import { readLastKnownPosition } from '../features/location/last-position';
import { ThemeController } from './theme-controller';
import type { Theme } from './theme';

interface ThemeContextValue {
  readonly theme: Theme;
  readonly preferences: DisplayPreferences;
  readonly setPreferences: (next: DisplayPreferences) => void;
  readonly hold: () => () => void;
  /** Le thème vient de basculer tout seul : `Theme`, sinon null. */
  readonly autoSwitchedTo: Theme | null;
  readonly keepPrevious: () => void;
  readonly dismissAutoSwitch: () => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

/** Thème Soleil ou Lune et taille du texte, pour toute l'app (racine, au-dessus du routeur). */
export function ThemeProvider({ children }: { children: ReactNode }) {
  const { preferences: store, clock } = useContainer();
  const [controller] = useState(() => new ThemeController(store, clock, readLastKnownPosition));
  useEffect(() => controller.start(), [controller]);
  const snapshot = useSyncExternalStore(controller.subscribe, controller.getSnapshot);

  const value = useMemo(
    () => ({
      ...snapshot,
      setPreferences: controller.setPreferences,
      hold: controller.hold,
      keepPrevious: controller.keepPrevious,
      dismissAutoSwitch: controller.dismissAutoSwitch,
    }),
    [snapshot, controller],
  );
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): Omit<ThemeContextValue, 'hold'> {
  const context = useContext(ThemeContext);
  if (!context) throw new Error('useTheme doit être utilisé sous <ThemeProvider>.');
  return context;
}

/** Tant que l'écran qui l'appelle est affiché (une fiche), le thème ne bascule pas tout seul. */
export function useHoldThemeSwitch(): void {
  const hold = useContext(ThemeContext)?.hold;
  useEffect(() => hold?.(), [hold]);
}
