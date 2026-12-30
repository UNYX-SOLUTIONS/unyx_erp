// frontend/src/features/logistics/components/control-center/ControlCenterMapbox.tsx

'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import mapboxgl, {
  type GeoJSONSource,
  type Map as MapboxMap,
  type Marker,
  type MarkerOptions,
} from 'mapbox-gl';
import 'mapbox-gl/dist/mapbox-gl.css';
import { Store, Truck } from 'lucide-react';
import { cn } from '@/lib/utils';
import type {
  Dispatch,
  LogisticsRoute,
  PanelTab,
} from '../../types/logistics.types';
import {
  BODEGA_COORDINATES,
  getDispatchMarkerSpec,
  MAP_LEGEND,
} from '../../utils/map-markers';

interface Props {
  dispatches: Dispatch[];
  routes: LogisticsRoute[];
  activeTab: PanelTab;
  selectedDispatchId?: string | null;
  focusRoute?: { routeId: string; nonce: number } | null;
  onSelectDispatch: (dispatch: Dispatch) => void;
}

interface MarkerRecord {
  marker: Marker;
  root: Root;
}

function DispatchMarker({
  dispatch,
  selected,
  onSelect,
}: {
  dispatch: Dispatch;
  selected: boolean;
  onSelect: (dispatch: Dispatch) => void;
}) {
  const spec = getDispatchMarkerSpec(dispatch);
  const Icon = spec.icon;
  return (
    <button
      type="button"
      onClick={(event) => {
        event.stopPropagation();
        onSelect(dispatch);
      }}
      aria-label={`${dispatch.clientName} · ${dispatch.code}`}
      className={cn(
        'flex h-7 w-7 items-center justify-center rounded-full border-2 border-white shadow-md transition-transform hover:scale-110',
        spec.className,
        selected && 'ring-2 ring-blue-300 ring-offset-1'
      )}
    >
      {spec.label ? (
        <span className="text-xs font-bold leading-none text-white">
          {spec.label}
        </span>
      ) : Icon ? (
        <Icon className="h-3 w-3 text-white" />
      ) : null}
    </button>
  );
}

function RouteLabel({ route }: { route: LogisticsRoute }) {
  const outdated = Boolean(route.locationOutdatedAgo);
  return (
    <span
      className={cn(
        'pointer-events-none inline-flex items-center gap-1 whitespace-nowrap rounded-md border bg-white px-2 py-1 text-xs font-semibold shadow-sm',
        outdated
          ? 'border-amber-300 text-amber-700'
          : 'border-gray-200 text-gray-700'
      )}
    >
      <Truck
        className={cn(
          'h-3 w-3',
          outdated ? 'text-amber-600' : 'text-blue-600'
        )}
      />
      {route.vehicleName}
    </span>
  );
}

function UnassignedLabel({ dispatch }: { dispatch: Dispatch }) {
  return (
    <span className="pointer-events-none whitespace-nowrap rounded-md border border-gray-200 bg-white px-2 py-0.5 text-xs font-medium text-gray-700 shadow-sm">
      {dispatch.clientName} · {dispatch.zone}
    </span>
  );
}

function BodegaLabel() {
  return (
    <div className="pointer-events-none flex flex-col items-center">
      <span className="flex h-8 w-8 items-center justify-center rounded-md bg-slate-900 text-white shadow-lg ring-2 ring-white">
        <Store className="h-4 w-4" />
      </span>
      <span className="mt-1 rounded bg-slate-900 px-2 py-0.5 text-xs font-semibold text-white shadow">
        Bodega GYE
      </span>
    </div>
  );
}

function buildRoutesGeoJson(
  routes: LogisticsRoute[],
  focusedRouteId?: string | null
) {
  return {
    type: 'FeatureCollection' as const,
    features: routes
      .filter((route) => route.pathCoordinates.length >= 2)
      .map((route) => ({
        type: 'Feature' as const,
        properties: {
          id: route.id,
          outdated: route.locationOutdatedAgo ? 1 : 0,
          focused: focusedRouteId === route.id ? 1 : 0,
        },
        geometry: {
          type: 'LineString' as const,
          coordinates: route.pathCoordinates,
        },
      })),
  };
}

type RouteGeoJSON = Parameters<GeoJSONSource['setData']>[0];

export function ControlCenterMapbox({
  dispatches,
  routes,
  activeTab,
  selectedDispatchId,
  focusRoute,
  onSelectDispatch,
}: Props) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<MapboxMap | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);
  const routesRef = useRef(routes);
  const focusRouteIdRef = useRef<string | null>(
    focusRoute?.routeId ?? null
  );
  const onSelectRef = useRef(onSelectDispatch);
  routesRef.current = routes;
  focusRouteIdRef.current = focusRoute?.routeId ?? null;
  onSelectRef.current = onSelectDispatch;

  useEffect(() => {
    const container = containerRef.current;
    const token = process.env.NEXT_PUBLIC_MAPBOX_TOKEN;
    if (!container || !token) {
      return;
    }

    mapboxgl.accessToken = token;
    let map: MapboxMap;
    try {
      map = new mapboxgl.Map({
        container,
        style: 'mapbox://styles/mapbox/light-v11',
        center: [-79.93, -2.17],
        zoom: 11.7,
        attributionControl: false,
      });
    } catch {
      setFailed(true);
      return;
    }
    mapRef.current = map;

    map.addControl(
      new mapboxgl.NavigationControl({ showCompass: true }),
      'top-right'
    );
    map.addControl(
      new mapboxgl.ScaleControl({ maxWidth: 90, unit: 'metric' }),
      'bottom-left'
    );
    map.addControl(
      new mapboxgl.AttributionControl({ compact: true }),
      'bottom-right'
    );

    map.on('load', () => {
      map.addSource('logistics-routes', {
        type: 'geojson',
        data: buildRoutesGeoJson(
          routesRef.current,
          focusRouteIdRef.current
        ) as RouteGeoJSON,
      });
      map.addLayer({
        id: 'logistics-routes-casing',
        type: 'line',
        source: 'logistics-routes',
        paint: {
          'line-color': '#ffffff',
          'line-width': 7,
          'line-opacity': 0.9,
        },
      });
      map.addLayer({
        id: 'logistics-routes-solid',
        type: 'line',
        source: 'logistics-routes',
        filter: ['!=', ['get', 'outdated'], 1] as never,
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': '#2563eb',
          'line-width': 4,
        },
      });
      map.addLayer({
        id: 'logistics-routes-dashed',
        type: 'line',
        source: 'logistics-routes',
        filter: ['==', ['get', 'outdated'], 1] as never,
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': '#64748b',
          'line-width': 4,
          'line-dasharray': [1.5, 1.5],
        },
      });
      map.addLayer({
        id: 'logistics-routes-focused',
        type: 'line',
        source: 'logistics-routes',
        filter: ['==', ['get', 'focused'], 1] as never,
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': '#1d4ed8',
          'line-width': 6,
          'line-opacity': 0.9,
        },
      });
      setLoaded(true);
    });

    map.on('error', () => {
      setFailed(true);
    });

    return () => {
      map.remove();
      mapRef.current = null;
      setLoaded(false);
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!loaded || !map) {
      return;
    }
    const source = map.getSource('logistics-routes') as
      | GeoJSONSource
      | undefined;
    source?.setData(
      buildRoutesGeoJson(
        routes,
        focusRoute?.routeId ?? null
      ) as RouteGeoJSON
    );
  }, [focusRoute?.routeId, loaded, routes]);

  useEffect(() => {
    const map = mapRef.current;
    if (!loaded || !map) {
      return;
    }

    const records: MarkerRecord[] = [];

    const createMarkers = (
      element: HTMLElement,
      node: ReactNode,
      coordinates: [number, number],
      options?: MarkerOptions
    ) => {
      const root = createRoot(element);
      root.render(node);
      const marker = new mapboxgl.Marker({ element, ...options })
        .setLngLat(coordinates)
        .addTo(map);
      records.push({ marker, root });
    };

    const bodegaElement = document.createElement('div');
    createMarkers(bodegaElement, <BodegaLabel />, BODEGA_COORDINATES, {
      anchor: 'center',
    });

    for (const route of routes) {
      if (route.totalStops === 0) {
        continue;
      }
      const element = document.createElement('div');
      createMarkers(
        element,
        <RouteLabel route={route} />,
        route.labelCoordinates,
        { anchor: 'center' }
      );
    }

    for (const dispatch of dispatches) {
      const element = document.createElement('div');
      createMarkers(
        element,
        <DispatchMarker
          dispatch={dispatch}
          selected={selectedDispatchId === dispatch.id}
          onSelect={(value) => onSelectRef.current(value)}
        />,
        dispatch.coordinates,
        { anchor: 'center' }
      );

      if (activeTab === 'to-schedule' && dispatch.status === 'TO_SCHEDULE') {
        const labelElement = document.createElement('div');
        createMarkers(
          labelElement,
          <UnassignedLabel dispatch={dispatch} />,
          dispatch.coordinates,
          { anchor: 'bottom', offset: [0, -18] }
        );
      }
    }

    return () => {
      for (const record of records) {
        record.root.unmount();
        try {
          record.marker.remove();
        } catch {
          // El mapa ya pudo haber sido destruido en el cleanup principal.
        }
      }
    };
  }, [activeTab, dispatches, loaded, routes, selectedDispatchId]);

  useEffect(() => {
    const map = mapRef.current;
    if (!loaded || !map) {
      return;
    }
    const bounds = new mapboxgl.LngLatBounds();
    let hasPoint = false;
    const focusedRoute = focusRoute
      ? routes.find((route) => route.id === focusRoute.routeId) ?? null
      : null;

    if (focusedRoute && focusedRoute.pathCoordinates.length >= 2) {
      for (const coordinate of focusedRoute.pathCoordinates) {
        bounds.extend(coordinate);
        hasPoint = true;
      }
    } else {
      bounds.extend(BODEGA_COORDINATES);
      hasPoint = true;
      for (const dispatch of dispatches) {
        bounds.extend(dispatch.coordinates);
        hasPoint = true;
      }
      for (const route of routes) {
        for (const coordinate of route.pathCoordinates) {
          bounds.extend(coordinate);
          hasPoint = true;
        }
      }
    }
    if (!hasPoint) {
      return;
    }
    map.fitBounds(bounds, {
      padding: { top: 60, bottom: 80, left: 48, right: 72 },
      maxZoom: 13.2,
      duration: 450,
    });
  }, [dispatches, focusRoute, loaded, routes]);

  return (
    <div className="relative h-full min-h-[320px] overflow-hidden rounded-lg border border-gray-200 bg-slate-100 dark:border-slate-700">
      <div ref={containerRef} className="absolute inset-0 h-full w-full" />

      <div className="pointer-events-none absolute left-3 top-3 z-30 flex flex-wrap items-center gap-2">
        <span className="rounded-md border border-gray-200 bg-white/95 px-2.5 py-1.5 text-xs font-semibold text-gray-700 shadow-sm backdrop-blur">
          {dispatches.length}{' '}
          {dispatches.length === 1 ? 'despacho' : 'despachos'}
        </span>
        <span className="rounded-md border border-gray-200 bg-white/95 px-2.5 py-1.5 text-xs font-semibold text-gray-700 shadow-sm backdrop-blur">
          {routes.length} {routes.length === 1 ? 'ruta' : 'rutas'}
        </span>
      </div>

      {!loaded && !failed && (
        <div className="absolute inset-0 z-20 flex items-center justify-center bg-white/60 text-sm text-gray-500">
          Cargando mapa...
        </div>
      )}

      {failed && (
        <div className="absolute left-1/2 top-3 z-30 -translate-x-1/2 whitespace-nowrap rounded-md border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs text-amber-800 shadow-sm">
          No se pudo cargar Mapbox. Verifica NEXT_PUBLIC_MAPBOX_TOKEN.
        </div>
      )}

      <div className="absolute bottom-3 left-1/2 z-30 flex max-w-[calc(100%-24px)] -translate-x-1/2 flex-wrap items-center justify-center gap-x-4 gap-y-1.5 rounded-md border border-gray-200 bg-white/95 px-3.5 py-2 text-xs font-medium text-gray-600 shadow-sm backdrop-blur">
        {MAP_LEGEND.map((item) => (
          <span
            key={item.label}
            className="inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <span className={cn('h-1.5 w-1.5 rounded-full', item.className)} />
            {item.label}
          </span>
        ))}
      </div>
    </div>
  );
}
