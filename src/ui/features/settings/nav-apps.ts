import { useMemo } from 'react';
import type { NavApp } from '@application/ports/preferences.port';
import { DEFAULT_MAP_CENTER } from '@domain/geo/default-map-center';
import { useUseCases } from '../../app/container-context';
import type { Choice } from '../../components/choice-chips';

/**
 * Applis GPS proposées sur cet appareil (Plans seulement sur Apple), précédées de « Demander » :
 * mêmes applis que la feuille « Y aller avec… ».
 */
export function useNavAppChoices(askLabel: string): readonly Choice<NavApp>[] {
  const { getDirections } = useUseCases();
  return useMemo(() => {
    const links = getDirections.execute({ destination: DEFAULT_MAP_CENTER, label: '' });
    return [
      { value: 'ask', label: askLabel },
      ...links.map((link) => ({ value: link.app, label: link.label })),
    ];
  }, [getDirections, askLabel]);
}
