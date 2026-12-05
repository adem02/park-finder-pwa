import type { Place } from '@domain/destination/place';
import type { Result } from '@domain/shared/result';
import type { GatewayError } from '../errors/gateway.errors';

/** Adresses et lieux de France correspondant à un début de saisie (autocomplétion). */
export interface GeocodingGateway {
  search(query: string): Promise<Result<Place[], GatewayError>>;
}
