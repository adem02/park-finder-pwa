import type { CoordinatesSnapshot } from './coordinates';

/**
 * Aube et crépuscule civils (soleil à 6° sous l'horizon) : avant l'aube et après le crépuscule,
 * il fait nuit (thème Lune, docs/specs/2026-12-05-fondations-design.md). Aux hautes latitudes,
 * le soleil peut ne jamais descendre assez (jour polaire) ou ne jamais remonter assez (nuit polaire).
 */
export type CivilTwilight =
  | { readonly kind: 'normal'; readonly dawn: Date; readonly dusk: Date }
  | { readonly kind: 'polar-day' }
  | { readonly kind: 'polar-night' };

const RAD = Math.PI / 180;
const DAY_MS = 86_400_000;
const J1970 = 2440587.5;
const J2000 = 2451545;
const CIVIL_DEPRESSION = -6;
const EARTH_TILT = 23.4397;

const toJulian = (ms: number) => ms / DAY_MS + J1970;
const fromJulian = (julian: number) => new Date((julian - J1970) * DAY_MS);

/**
 * Équation du lever du soleil (« sunrise equation »), précise à une ou deux minutes près,
 * largement assez pour choisir un thème. `day` : n'importe quel instant du jour UTC voulu.
 */
export function civilTwilight(day: Date, position: CoordinatesSnapshot): CivilTwilight {
  const noonUtc = Date.UTC(day.getUTCFullYear(), day.getUTCMonth(), day.getUTCDate(), 12);
  const n = Math.round(toJulian(noonUtc) - J2000 - 0.0008);
  const meanSolarTime = n - position.longitude / 360;

  const anomaly = (357.5291 + 0.98560028 * meanSolarTime) % 360;
  const m = anomaly * RAD;
  const center = 1.9148 * Math.sin(m) + 0.02 * Math.sin(2 * m) + 0.0003 * Math.sin(3 * m);
  const eclipticLongitude = ((anomaly + center + 180 + 102.9372) % 360) * RAD;
  const transit =
    J2000 + meanSolarTime + 0.0053 * Math.sin(m) - 0.0069 * Math.sin(2 * eclipticLongitude);

  const sinDeclination = Math.sin(eclipticLongitude) * Math.sin(EARTH_TILT * RAD);
  const cosDeclination = Math.cos(Math.asin(sinDeclination));
  const latitude = position.latitude * RAD;
  const cosHourAngle =
    (Math.sin(CIVIL_DEPRESSION * RAD) - Math.sin(latitude) * sinDeclination) /
    (Math.cos(latitude) * cosDeclination);

  if (cosHourAngle > 1) return { kind: 'polar-night' };
  if (cosHourAngle < -1) return { kind: 'polar-day' };

  const halfDay = Math.acos(cosHourAngle) / (2 * Math.PI);
  return {
    kind: 'normal',
    dawn: fromJulian(transit - halfDay),
    dusk: fromJulian(transit + halfDay),
  };
}
