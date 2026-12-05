import type { Place } from '@domain/destination/place';
import { ok, type Result } from '@domain/shared/result';
import type { GatewayError } from '../errors/gateway.errors';
import type { GeocodingGateway } from '../ports/geocoding.gateway';

const MIN_QUERY_LENGTH = 3;

/** Suggestions de destination pendant la saisie (rien sous 3 lettres : trop de bruit). */
export class SearchPlaces {
  constructor(private readonly geocoding: GeocodingGateway) {}

  async execute(query: string): Promise<Result<Place[], GatewayError>> {
    const text = query.trim();
    if (text.length < MIN_QUERY_LENGTH) return ok([]);
    return this.geocoding.search(text);
  }
}
