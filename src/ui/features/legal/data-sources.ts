/**
 * Sources des lieux importés par PlaceGratos (parkings-data/ dans le dépôt workspace, docs/data-sources.md).
 * Leurs licences exigent de les citer, avec la date des données : à tenir à jour à chaque import.
 */
export interface DataSource {
  readonly name: string;
  /** Ce que la source apporte, en une phrase. */
  readonly provides: string;
  readonly zones: string;
  readonly licence: string;
  readonly licenceUrl: string;
  readonly url: string;
  readonly dataDate: string;
}

const LICENCE_OUVERTE = {
  licence: 'Licence Ouverte 2.0 (Etalab)',
  licenceUrl: 'https://www.etalab.gouv.fr/licence-ouverte-open-licence/',
};
const ODBL = {
  licence: 'Open Database License (ODbL) 1.0',
  licenceUrl: 'https://opendatacommons.org/licenses/odbl/1-0/',
};
const PUBLIC_INFORMATION = {
  licence:
    'Information publique, réutilisation libre (code des relations entre le public et l’administration, art. L321-1)',
  licenceUrl:
    'https://www.legifrance.gouv.fr/codes/section_lc/LEGITEXT000031366350/LEGISCTA000031367685/',
};

export const DATA_SOURCES: readonly DataSource[] = [
  {
    name: '© contributeurs OpenStreetMap',
    provides: 'Parkings et places en rue, avec leur tarif et leur accès quand ils sont renseignés.',
    zones: 'Toutes les zones',
    ...ODBL,
    url: 'https://www.openstreetmap.org/copyright',
    dataDate: 'données du 4 décembre 2026 (premiers parkings de Reims : 22 novembre 2026)',
  },
  {
    name: 'IGN, Géoplateforme',
    provides: 'Noms de parkings (BD TOPO) et nom de la rue la plus proche (géocodage).',
    zones: 'Toutes les zones',
    ...LICENCE_OUVERTE,
    url: 'https://geoservices.ign.fr/',
    dataDate: 'consulté le 5 décembre 2026',
  },
  {
    name: 'Base nationale des lieux de stationnement (transport.data.gouv.fr)',
    provides: 'Parkings déclarés gratuits ou payants par leurs exploitants.',
    zones: 'Toutes les zones',
    ...LICENCE_OUVERTE,
    url: 'https://transport.data.gouv.fr/datasets/base-nationale-des-lieux-de-stationnement',
    dataDate: 'version de janvier 2024',
  },
  {
    name: 'Nantes Métropole',
    provides:
      'Places gratuites en rue, zones de stationnement payant, parkings et parkings-relais.',
    zones: 'Nantes',
    ...LICENCE_OUVERTE,
    url: 'https://data.nantesmetropole.fr/',
    dataDate: 'consulté le 5 décembre 2026',
  },
  {
    name: 'Toulouse Métropole',
    provides: 'Places gratuites en rue, aires de stationnement, zones payantes et zones bleues.',
    zones: 'Toulouse',
    ...LICENCE_OUVERTE,
    url: 'https://data.toulouse-metropole.fr/',
    dataDate: 'consulté le 5 décembre 2026',
  },
  {
    name: 'Ville de Reims',
    provides: 'Zones de stationnement réglementé (rues et parkings, nombre de places).',
    zones: 'Reims',
    ...PUBLIC_INFORMATION,
    url: 'https://www.reims.fr/qualite-de-vie-environnement/stationnement-et-deplacements/les-parkings-et-zones-de-stationnement',
    dataDate: 'consulté le 5 décembre 2026',
  },
  {
    name: 'Ville de Paris',
    provides: 'Emplacements de stationnement sur voie publique et marchés.',
    zones: 'Paris',
    ...ODBL,
    url: 'https://opendata.paris.fr/',
    dataDate: 'consulté le 5 décembre 2026',
  },
  {
    name: 'Grand Paris Seine Ouest, Ville de Montreuil, Plaine Commune',
    provides: 'Zones de stationnement payant et leurs horaires.',
    zones: 'Issy-les-Moulineaux, Boulogne-Billancourt, Montreuil, Aubervilliers',
    licence: 'Licence Ouverte 2.0 (GPSO, Montreuil) ; information publique (Plaine Commune)',
    licenceUrl: LICENCE_OUVERTE.licenceUrl,
    url: 'https://www.seineouest.fr/',
    dataDate: 'consulté le 5 décembre 2026',
  },
];
