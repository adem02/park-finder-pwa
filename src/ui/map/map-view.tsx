import {
  MapLibreMap,
  Marker,
  setWorkerUrl,
  type GeoJSONSource,
  type MapMouseEvent,
} from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import maplibreWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import { useEffect, useEffectEvent, useImperativeHandle, useRef, useState, type Ref } from 'react';
import type { CoordinatesSnapshot } from '@domain/geo/coordinates';
import type { ParkingId } from '@domain/parking/parking-summary';
import type { PinStyle } from '@application/ports/preferences.port';
import type { Theme } from '../theme/theme';
import {
  CLICKABLE_LAYER_IDS,
  DEFAULT_ZOOM,
  PARKING_CLUSTERS_LAYER_ID,
  FOCUS_ZOOM,
  PARKINGS_SOURCE_ID,
  mapStyleUrl,
} from './map-style';
import {
  DESTINATION_SOURCE_ID,
  addDestinationLayers,
  circleBounds,
  destinationCollection,
} from './destination-layers';
import type { ParkingPinCollection } from './parking-feature.presenter';
import {
  addParkingLayers,
  removeParkingLayers,
  setParkingData,
  type MapLike,
} from './parking-layers';
import styles from './map-view.module.css';

// MapLibre 6 charge son worker depuis un fichier séparé : on lui donne l'URL émise par Vite.
setWorkerUrl(maplibreWorkerUrl);

export interface MapViewHandle {
  flyTo(center: CoordinatesSnapshot): void;
  /** Cadre tout le cercle du rayon autour de `center`, au-dessus du panneau du bas. */
  fitArea(center: CoordinatesSnapshot, radiusMeters: number, bottomPadding?: number): void;
}

interface MapViewProps {
  ref?: Ref<MapViewHandle>;
  /** Fond et pins en Soleil ou en Lune ; un changement remplace le fond sans recréer la carte. */
  theme: Theme;
  pinStyle: PinStyle;
  /** Regrouper les pins proches (non : choix de l'emplacement d'un nouveau parking). */
  cluster?: boolean;
  /** Destination (épingle et cercle du rayon), ou null. */
  destination?: CoordinatesSnapshot | null;
  radiusMeters?: number;
  initialCenter: CoordinatesSnapshot;
  pins: ParkingPinCollection;
  userPosition: CoordinatesSnapshot | null;
  onMoveEnd: (center: CoordinatesSnapshot) => void;
  onPinSelect: (id: ParkingId | null) => void;
}

/** Seul composant qui connaît MapLibre. Le reste de l'UI lui passe du GeoJSON. */
/** Ce que les couches des parkings utilisent de la carte. */
const asMapLike = (map: MapLibreMap): MapLike => ({
  hasImage: (name) => map.hasImage(name),
  addImage: (name, image, options) => map.addImage(name, image, options),
  getSource: (id) => map.getSource<GeoJSONSource>(id),
  addSource: (id, source) => map.addSource(id, source),
  getLayer: (id) => map.getLayer(id),
  addLayer: (layer, beforeId) => map.addLayer(layer, beforeId),
  removeLayer: (id) => map.removeLayer(id),
});

export function MapView({
  ref,
  theme,
  pinStyle,
  cluster = true,
  destination = null,
  radiusMeters = 2000,
  initialCenter,
  pins,
  userPosition,
  onMoveEnd,
  onPinSelect,
}: MapViewProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [map, setMap] = useState<MapLibreMap | null>(null);
  const userMarkerRef = useRef<Marker | null>(null);

  const handleMoveEnd = useEffectEvent((center: CoordinatesSnapshot) => onMoveEnd(center));
  const handlePinSelect = useEffectEvent((id: ParkingId | null) => onPinSelect(id));
  // Lus au moment où le fond (re)charge : pins, thème et style de pins courants.
  const readLayerState = useEffectEvent(() => ({
    pins,
    theme,
    pinStyle,
    cluster,
    destination: destinationCollection(destination, radiusMeters),
  }));
  const appliedTheme = useRef(theme);
  const appliedPinStyle = useRef(pinStyle);

  // Création de la carte, une seule fois.
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const instance = new MapLibreMap({
      container,
      style: mapStyleUrl(readLayerState().theme),
      center: [initialCenter.longitude, initialCenter.latitude],
      zoom: DEFAULT_ZOOM,
      // Les lieux importés viennent de données ouvertes (OSM sous ODbL, IGN et collectivités sous Licence
      // Ouverte) : crédit obligatoire à côté du fond de carte, détaillé sur la page /sources.
      attributionControl: {
        compact: true,
        customAttribution:
          'Parkings © contributeurs OpenStreetMap, IGN, collectivités · <a href="/sources">Sources</a>',
      },
    });

    // Crédits repliés par défaut, derrière le bouton (i). En mode compact, MapLibre crée la pastille
    // pendant le constructeur et l'ouvre aussitôt (classe `maplibregl-compact-show`), puis ne la
    // replie qu'au premier glissement. On la replie tout de suite, comme il le fait au glissement :
    // il ne la rouvre plus ensuite (il ne l'ouvre que si elle n'est pas encore « compacte »).
    container
      .querySelector('.maplibregl-ctrl-attrib.maplibregl-compact')
      ?.classList.remove('maplibregl-compact-show');

    // Au premier fond puis à chaque changement de fond (thème) : `setStyle` retire tout ce qui a été
    // ajouté, on remet sources, images et couches avec l'état courant.
    instance.on('style.load', () => {
      const state = readLayerState();
      addParkingLayers(asMapLike(instance), state.pins, state.theme, state.pinStyle, {
        cluster: state.cluster,
      });
      addDestinationLayers(
        asMapLike(instance),
        state.destination,
        state.theme,
        PARKING_CLUSTERS_LAYER_ID,
      );
      setMap(instance);
    });

    instance.on('moveend', () => {
      const { lat, lng } = instance.getCenter();
      handleMoveEnd({ latitude: lat, longitude: lng });
    });

    instance.on('click', (event: MapMouseEvent) => {
      const [feature] = instance.queryRenderedFeatures(event.point, {
        layers: CLICKABLE_LAYER_IDS.filter((id) => instance.getLayer(id)),
      });
      const clusterId: unknown = feature?.properties.cluster_id;
      if (typeof clusterId === 'number') {
        // Un groupe : on zoome jusqu'à ce qu'il se sépare.
        void instance
          .getSource<GeoJSONSource>(PARKINGS_SOURCE_ID)
          ?.getClusterExpansionZoom(clusterId)
          .then((zoom) => instance.easeTo({ center: event.lngLat, zoom }));
        return;
      }
      const id: unknown = feature?.properties.id;
      handlePinSelect(typeof id === 'string' ? id : null);
    });

    for (const layerId of CLICKABLE_LAYER_IDS) {
      instance.on('mouseenter', layerId, () => {
        instance.getCanvas().style.cursor = 'pointer';
      });
      instance.on('mouseleave', layerId, () => {
        instance.getCanvas().style.cursor = '';
      });
    }

    return () => {
      setMap(null);
      instance.remove();
    };
    // La carte est créée une fois ; le centre initial ne doit pas la recréer.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Mise à jour des pins.
  useEffect(() => {
    if (map) setParkingData(asMapLike(map), pins);
  }, [map, pins]);

  // Destination et rayon.
  useEffect(() => {
    void map
      ?.getSource<GeoJSONSource>(DESTINATION_SOURCE_ID)
      ?.setData(destinationCollection(destination, radiusMeters));
  }, [map, destination, radiusMeters]);

  // Soleil ↔ Lune : on remplace le fond ; « style.load » remet les pins dans le nouveau thème.
  useEffect(() => {
    if (!map || appliedTheme.current === theme) return;
    appliedTheme.current = theme;
    map.setStyle(mapStyleUrl(theme));
  }, [map, theme]);

  // Halo ↔ Bulles : seules les couches changent.
  useEffect(() => {
    if (!map || appliedPinStyle.current === pinStyle) return;
    appliedPinStyle.current = pinStyle;
    const target = asMapLike(map);
    removeParkingLayers(target);
    const state = readLayerState();
    addParkingLayers(target, state.pins, state.theme, pinStyle, { cluster: state.cluster });
  }, [map, pinStyle]);

  // Point bleu de l'utilisateur.
  useEffect(() => {
    if (!map) return;
    if (!userPosition) {
      userMarkerRef.current?.remove();
      userMarkerRef.current = null;
      return;
    }
    const lngLat: [number, number] = [userPosition.longitude, userPosition.latitude];
    if (userMarkerRef.current) {
      userMarkerRef.current.setLngLat(lngLat);
    } else {
      const element = document.createElement('div');
      element.className = styles.userDot ?? '';
      userMarkerRef.current = new Marker({ element }).setLngLat(lngLat).addTo(map);
    }
  }, [map, userPosition]);

  // Un mouvement demandé avant que la carte soit prête (MapLibre se charge à la demande) attend.
  const pendingCamera = useRef<((ready: MapLibreMap) => void) | null>(null);
  useEffect(() => {
    if (!map || !pendingCamera.current) return;
    pendingCamera.current(map);
    pendingCamera.current = null;
  }, [map]);

  useImperativeHandle(ref, () => {
    const move = (action: (ready: MapLibreMap) => void) => {
      if (map) action(map);
      else pendingCamera.current = action;
    };
    return {
      flyTo(center) {
        move((ready) =>
          ready.flyTo({ center: [center.longitude, center.latitude], zoom: FOCUS_ZOOM }),
        );
      },
      fitArea(center, radiusMeters, bottomPadding = 0) {
        move((ready) =>
          ready.fitBounds(circleBounds(center, radiusMeters), {
            padding: { top: 140, bottom: bottomPadding + 24, left: 24, right: 24 },
            duration: 800,
          }),
        );
      },
    };
  }, [map]);

  return (
    <div ref={containerRef} className={styles.map} role="region" aria-label="Carte des parkings" />
  );
}
