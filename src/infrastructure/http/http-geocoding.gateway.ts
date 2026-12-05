import { z } from 'zod';
import {
  InvalidResponseError,
  NetworkError,
  ServerError,
  type GatewayError,
} from '@application/errors/gateway.errors';
import type { GeocodingGateway } from '@application/ports/geocoding.gateway';
import type { Place } from '@domain/destination/place';
import { err, ok, type Result } from '@domain/shared/result';

/** Service de géocodage de la Géoplateforme (IGN) : adresses et lieux de France, sans clé. */
const ENDPOINT = 'https://data.geopf.fr/geocodage/search';
const LIMIT = 6;
const TIMEOUT_MS = 8_000;

const text = z.union([z.string(), z.array(z.string())]).optional();
const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

const responseSchema = z.object({
  features: z.array(
    z.object({
      geometry: z.object({ coordinates: z.tuple([z.number(), z.number()]) }),
      properties: z.object({
        _type: z.string().optional(),
        name: text,
        label: z.string().optional(),
        postcode: text,
        city: text,
      }),
    }),
  ),
});

type Feature = z.infer<typeof responseSchema>['features'][number];

function toPlace(feature: Feature): Place | null {
  const { properties } = feature;
  const [longitude, latitude] = feature.geometry.coordinates;
  const name = first(properties.name) ?? properties.label;
  if (!name) return null;
  const city = first(properties.city) ?? null;
  // Une adresse dit son code postal, un lieu sa ville.
  const postcode = properties._type === 'address' ? first(properties.postcode) : undefined;
  const detail = postcode && city ? `${postcode} ${city}` : city;
  return { label: name, detail, coordinates: { latitude, longitude } };
}

export class HttpGeocodingGateway implements GeocodingGateway {
  constructor(private readonly fetchFn: typeof fetch = (...args) => fetch(...args)) {}

  async search(query: string): Promise<Result<Place[], GatewayError>> {
    const url = new URL(ENDPOINT);
    url.search = new URLSearchParams({
      q: query,
      limit: String(LIMIT),
      autocomplete: '1',
      index: 'address,poi',
    }).toString();

    let response: Response;
    try {
      response = await this.fetchFn(url.toString(), { signal: AbortSignal.timeout(TIMEOUT_MS) });
    } catch (error) {
      const timeout = error instanceof DOMException && error.name === 'TimeoutError';
      return err(new NetworkError(timeout ? 'timeout' : 'unreachable'));
    }
    if (!response.ok) return err(new ServerError(response.status));

    const parsed = responseSchema.safeParse(await response.json().catch(() => null));
    if (!parsed.success) return err(new InvalidResponseError('géocodage IGN'));

    const places: Place[] = [];
    for (const feature of parsed.data.features) {
      const place = toPlace(feature);
      const duplicate = places.some((p) => p.label === place?.label && p.detail === place?.detail);
      if (place && !duplicate) places.push(place);
    }
    return ok(places);
  }
}
