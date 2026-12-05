import { SEARCH_RADIUS_VALUES } from '@domain/geo/search-radius';
import {
  ParkingFilters,
  isParkingSort,
  isPricingFilter,
  type PricingFilter,
  type ParkingFiltersInput,
  type ParkingSort,
} from '@domain/search/parking-filters';

/**
 * Filtres tels qu'ils vivent dans l'URL (`/?radius=5000&verified=true`), partagés par la carte et la liste.
 * Seuls les critères qui s'écartent des valeurs par défaut **de la personne** (rayon et gratuité choisis
 * dans les Réglages) y figurent : l'URL reste courte et partageable.
 */
export interface FiltersSearch {
  readonly radius?: number;
  readonly minSpots?: number;
  readonly available?: true;
  readonly verified?: true;
  readonly pricing?: PricingFilter;
  readonly sort?: Exclude<ParkingSort, 'distance'>;
}

const asNumber = (value: unknown): number | undefined => {
  const number = typeof value === 'string' && value.trim() !== '' ? Number(value) : value;
  return typeof number === 'number' && Number.isFinite(number) ? number : undefined;
};

const isTrue = (value: unknown): boolean => value === true || value === 'true' || value === 1;

/**
 * `validateSearch` des routes à onglets. Une URL bricolée ne casse jamais l'écran :
 * toute valeur inconnue est ignorée et le critère retombe sur sa valeur par défaut.
 */
export function validateFiltersSearch(raw: Record<string, unknown>): FiltersSearch {
  const radius = asNumber(raw.radius);
  const minSpots = asNumber(raw.minSpots);

  // Une valeur valide reste même si elle égale le défaut de l'app : celui de la personne peut différer.
  return {
    ...(radius !== undefined && (SEARCH_RADIUS_VALUES as readonly number[]).includes(radius)
      ? { radius }
      : {}),
    ...(minSpots !== undefined && Number.isInteger(minSpots) && minSpots > 0 ? { minSpots } : {}),
    ...(isTrue(raw.available) ? { available: true as const } : {}),
    ...(isTrue(raw.verified) ? { verified: true as const } : {}),
    ...(isPricingFilter(raw.pricing) ? { pricing: raw.pricing } : {}),
    ...(isParkingSort(raw.sort) && raw.sort !== 'distance' ? { sort: raw.sort } : {}),
  };
}

export const toFiltersInput = (search: FiltersSearch): ParkingFiltersInput => ({
  radiusMeters: search.radius,
  minSpots: search.minSpots,
  availableOnly: search.available,
  verifiedOnly: search.verified,
  pricing: search.pricing,
  sort: search.sort,
});

/**
 * Filtres de l'URL, déjà validés par `validateFiltersSearch` ; ce que l'URL ne dit pas vient de `base`
 * (les valeurs par défaut de la personne). La création ne peut pas échouer.
 */
export const filtersFromSearch = (
  search: FiltersSearch,
  base: ParkingFilters = ParkingFilters.DEFAULT,
): ParkingFilters => {
  const filters = ParkingFilters.create({
    ...toFiltersInput(search),
    radiusMeters: search.radius ?? base.radius.meters,
    pricing: search.pricing ?? base.pricing,
  });
  return filters.ok ? filters.value : base;
};

/** L'URL des filtres : seulement ce qui s'écarte de `base`. */
export const toFiltersSearch = (
  filters: ParkingFilters,
  base: ParkingFilters = ParkingFilters.DEFAULT,
): FiltersSearch => ({
  ...(filters.radius.meters !== base.radius.meters ? { radius: filters.radius.meters } : {}),
  ...(filters.minSpots > 0 ? { minSpots: filters.minSpots } : {}),
  ...(filters.availableOnly ? { available: true as const } : {}),
  ...(filters.verifiedOnly ? { verified: true as const } : {}),
  ...(filters.pricing !== base.pricing ? { pricing: filters.pricing } : {}),
  ...(filters.sort !== 'distance' ? { sort: filters.sort } : {}),
});
