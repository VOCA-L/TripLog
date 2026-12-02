import maplibregl, { type LngLatBoundsLike, type Map as MlMap, type Marker } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { useEffect, useRef } from 'react';
import type { Item } from '../data/types';
import type { DayGroup } from '../hooks/useTripData';
import { googleMapsRouteUrl } from '../lib/geocode';
import { openExternal } from '../lib/openExternal';
import { useUi } from '../state/ui';

/**
 * Day route on a vector map: OpenFreeMap (free, no API key, no usage limits) rendered with MapLibre GL.
 * Colorful "liberty" (Google-Maps-like, in both themes) or minimal grey (positron / dark), chosen in Settings.
 * Stops are numbered in time order and joined by a dashed line, like the design reference.
 */

const BASE = 'https://tiles.openfreemap.org/styles/';
const STYLE = {
  // Google-Maps-like colors in both app themes (the user wants color even in dark mode).
  color: { light: `${BASE}liberty`, dark: `${BASE}liberty` },
  minimal: { light: `${BASE}positron`, dark: `${BASE}dark` }, // quiet grey, Notion-like
} as const;

const DEFAULT_CENTER: [number, number] = [126.978, 37.5665]; // Seoul
const FIT = { padding: { top: 48, bottom: 60, left: 40, right: 56 }, maxZoom: 15, duration: 400 };

const cssVar = (name: string, fallback: string) =>
  getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback;

/** Prefer Korean place names when the map data has them. */
function localizeLabels(map: MlMap) {
  for (const layer of map.getStyle().layers ?? []) {
    if (layer.type !== 'symbol') continue;
    if (!map.getLayoutProperty(layer.id, 'text-field')) continue;
    map.setLayoutProperty(layer.id, 'text-field', ['coalesce', ['get', 'name:ko'], ['get', 'name']]);
  }
}

function addRouteLayer(map: MlMap) {
  if (map.getSource('route')) return;
  map.addSource('route', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
  map.addLayer({
    id: 'route',
    type: 'line',
    source: 'route',
    layout: { 'line-cap': 'round', 'line-join': 'round' },
    paint: { 'line-color': cssVar('--text-secondary', '#787774'), 'line-width': 2.5, 'line-dasharray': [1.5, 2] },
  });
}

function pinElement(n: number, selected: boolean, title: string) {
  const el = document.createElement('div');
  const size = selected ? 26 : 22;
  el.className = 'triplog-pin';
  el.title = `${n}. ${title}`;
  el.textContent = String(n);
  Object.assign(el.style, {
    width: `${size}px`,
    height: `${size}px`,
    borderRadius: '999px',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    font: `600 ${selected ? 12 : 11}px Pretendard, system-ui, sans-serif`,
    background: selected ? 'var(--accent)' : 'var(--map-pin)',
    color: selected ? '#fff' : 'var(--map-pin-text)',
    boxShadow: selected ? '0 0 0 6px var(--accent-soft), 0 2px 6px rgba(0,0,0,0.25)' : '0 1px 4px rgba(0,0,0,0.25)',
    border: '2px solid var(--bg-canvas)',
    cursor: 'pointer',
  });
  return el;
}

export function RouteMap({
  day,
  selectedId,
  onPick,
  height,
}: {
  day: DayGroup | undefined;
  selectedId: string | null;
  onPick: (id: string) => void;
  height: number;
}) {
  const theme = useUi((s) => s.theme);
  const mapStyle = useUi((s) => s.mapStyle);
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<MlMap | null>(null);
  const markers = useRef<Marker[]>([]);
  const lastFitKey = useRef('');
  const lastBounds = useRef<LngLatBoundsLike | null>(null);
  const route = useRef<[number, number][]>([]);
  const onPickRef = useRef(onPick);
  onPickRef.current = onPick;

  const stops: Item[] = (day?.items ?? []).filter((i) => i.place && !i.cancelled);
  const routeUrl = googleMapsRouteUrl(stops.map((s) => s.place!));

  const drawRoute = () => {
    const src = map.current?.getSource('route') as maplibregl.GeoJSONSource | undefined;
    if (!src) return;
    src.setData({
      type: 'FeatureCollection',
      features:
        route.current.length > 1
          ? [{ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: route.current } }]
          : [],
    });
  };

  // Create the map once.
  useEffect(() => {
    if (!el.current || map.current) return;
    const m = new maplibregl.Map({
      container: el.current,
      style: STYLE[useUi.getState().mapStyle][useUi.getState().theme],
      center: DEFAULT_CENTER,
      zoom: 10,
      attributionControl: { compact: true },
      dragRotate: false,
      pitchWithRotate: false,
    });
    m.touchZoomRotate.disableRotation();
    m.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'bottom-right');
    // Runs on first load and after every light/dark style switch (setStyle drops custom layers).
    const setup = () => {
      if (!m.isStyleLoaded()) return;
      if (m.getSource('route')) return; // already set up for this style
      localizeLabels(m);
      addRouteLayer(m);
      drawRoute();
    };
    m.on('load', () => {
      setup();
      if (lastBounds.current) m.fitBounds(lastBounds.current, { ...FIT, duration: 0 });
    });
    m.on('styledata', setup);
    m.on('style.load', setup);
    m.on('idle', setup); // last resort: some style switches finish without a usable styledata event
    map.current = m;
    if (import.meta.env.DEV) (window as unknown as { __triplogMap?: MlMap }).__triplogMap = m;

    // Keep the whole day's route in view when the panel or map is resized.
    let t: ReturnType<typeof setTimeout> | undefined;
    const ro = new ResizeObserver(() => {
      m.resize();
      clearTimeout(t);
      t = setTimeout(() => {
        if (lastBounds.current) m.fitBounds(lastBounds.current, { ...FIT, duration: 0 });
      }, 150);
    });
    ro.observe(el.current);
    return () => {
      ro.disconnect();
      markers.current.forEach((mk) => mk.remove());
      markers.current = [];
      m.remove();
      map.current = null;
      lastFitKey.current = '';
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Light / dark map style.
  const firstTheme = useRef(true);
  useEffect(() => {
    if (firstTheme.current) {
      firstTheme.current = false;
      return;
    }
    map.current?.setStyle(STYLE[mapStyle][theme]);
  }, [theme, mapStyle]);

  // Pins + route line, redrawn whenever the day's order, places or selection change.
  const stopsKey = stops.map((s) => `${s.id}:${s.place!.lat},${s.place!.lng}`).join('|');
  useEffect(() => {
    const m = map.current;
    if (!m) return;
    markers.current.forEach((mk) => mk.remove());
    markers.current = stops.map((s, i) => {
      const elm = pinElement(i + 1, s.id === selectedId, s.title);
      elm.addEventListener('click', (e) => {
        e.stopPropagation();
        onPickRef.current(s.id);
      });
      return new maplibregl.Marker({ element: elm }).setLngLat([s.place!.lng, s.place!.lat]).addTo(m);
    });
    route.current = stops.map((s) => [s.place!.lng, s.place!.lat]);
    drawRoute();

    // Fit to the whole day when the day or its stops change; otherwise glide to the selected stop.
    const fitKey = `${day?.key}|${stopsKey}`;
    if (fitKey !== lastFitKey.current) {
      lastFitKey.current = fitKey;
      if (route.current.length === 0) {
        lastBounds.current = null;
      } else {
        const b = new maplibregl.LngLatBounds(route.current[0], route.current[0]);
        route.current.forEach((c) => b.extend(c));
        lastBounds.current = b;
        if (route.current.length === 1) m.jumpTo({ center: route.current[0], zoom: 14 });
        else m.fitBounds(b, { ...FIT, duration: 0 });
      }
    } else {
      const sel = stops.find((s) => s.id === selectedId);
      if (sel) m.easeTo({ center: [sel.place!.lng, sel.place!.lat], duration: 400 });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stopsKey, selectedId, day?.key]);

  const missing = (day?.items ?? []).filter((i) => !i.place && !i.cancelled).length;

  return (
    <div className="w-full shrink-0 relative" style={{ height, backgroundColor: 'var(--map-bg)' }}>
      <div ref={el} className="absolute inset-0" />
      <div className="absolute top-2.5 left-3 z-[5] flex items-center gap-1.5">
        <span
          className="text-[11px] font-medium px-2 py-0.5 rounded"
          style={{ backgroundColor: 'var(--bg-canvas)', border: '1px solid var(--border)', color: 'var(--text-secondary)' }}
        >
          {day ? `${day.short} 동선` : '동선'}
        </span>
        {missing > 0 && (
          <span
            className="text-[10.5px] px-1.5 py-0.5 rounded"
            style={{ backgroundColor: 'var(--bg-canvas)', border: '1px solid var(--border)', color: 'var(--text-muted)' }}
            title="주소를 검색해서 위치를 고르면 지도에 표시돼요"
          >
            위치 없음 {missing}
          </span>
        )}
      </div>
      {routeUrl && (
        <button
          onClick={() => void openExternal(routeUrl)}
          className="absolute top-2.5 right-3 z-[5] text-[11px] font-medium px-2 py-0.5 rounded hover-bg"
          style={{ backgroundColor: 'var(--bg-canvas)', border: '1px solid var(--border)', color: 'var(--accent)' }}
          title="이 날의 동선을 Google 지도 길찾기로 열기"
        >
          Google 길찾기 ↗
        </button>
      )}
      {stops.length === 0 && (
        <div className="absolute inset-0 z-[4] flex items-center justify-center pointer-events-none">
          <span
            className="text-[11.5px] px-2.5 py-1 rounded"
            style={{ backgroundColor: 'var(--bg-canvas)', border: '1px solid var(--border)', color: 'var(--text-muted)' }}
          >
            일정에 주소를 넣으면 지도에 표시돼요
          </span>
        </div>
      )}
    </div>
  );
}
