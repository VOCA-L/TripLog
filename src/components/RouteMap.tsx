import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { useEffect, useRef } from 'react';
import type { Item } from '../data/types';
import type { DayGroup } from '../hooks/useTripData';
import { googleMapsRouteUrl } from '../lib/geocode';
import { openExternal } from '../lib/openExternal';
import { useUi } from '../state/ui';

/**
 * Day route on a real map: OpenStreetMap tiles (free, no key; attribution required).
 * Tiles are shown in grayscale (and inverted in dark mode) to match the Notion-like design.
 * Stops are numbered in time order and joined by a dashed line, like the design reference.
 */

const TILE_URL = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
const ATTRIBUTION = '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>';

function pinIcon(n: number, selected: boolean) {
  const size = selected ? 24 : 20;
  return L.divIcon({
    className: 'triplog-pin',
    html: `<div style="width:${size}px;height:${size}px;border-radius:999px;display:flex;align-items:center;justify-content:center;
      font:600 ${selected ? 11 : 10}px Pretendard,system-ui,sans-serif;
      background:${selected ? 'var(--accent)' : 'var(--map-pin)'};color:${selected ? '#fff' : 'var(--map-pin-text)'};
      box-shadow:0 0 0 ${selected ? 5 : 2}px ${selected ? 'var(--accent-soft)' : 'rgba(0,0,0,0.08)'}">${n}</div>`,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
  });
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
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const tiles = useRef<L.TileLayer | null>(null);
  const layer = useRef<L.LayerGroup | null>(null);
  const lastFitKey = useRef('');
  const lastBounds = useRef<L.LatLngBounds | null>(null);

  const stops: Item[] = (day?.items ?? []).filter((i) => i.place);
  const routeUrl = googleMapsRouteUrl(stops.map((s) => s.place!));

  // Create the map once.
  useEffect(() => {
    if (!el.current || map.current) return;
    map.current = L.map(el.current, { zoomControl: false, attributionControl: true }).setView([37.5665, 126.978], 11);
    L.control.zoom({ position: 'bottomright' }).addTo(map.current);
    // Basemap (light/dark look comes from CSS filters on .triplog-tiles).
    tiles.current = L.tileLayer(TILE_URL, { attribution: ATTRIBUTION, maxZoom: 19, className: 'triplog-tiles' }).addTo(map.current);
    layer.current = L.layerGroup().addTo(map.current);
    // The side panel animates its width; recompute size afterwards.
    // When the panel or map is resized, keep the whole day's route in view.
    let t: ReturnType<typeof setTimeout> | undefined;
    const ro = new ResizeObserver(() => {
      map.current?.invalidateSize();
      clearTimeout(t);
      t = setTimeout(() => {
        if (map.current && lastBounds.current) map.current.fitBounds(lastBounds.current, { padding: [28, 28], maxZoom: 15 });
      }, 150);
    });
    ro.observe(el.current);
    return () => {
      ro.disconnect();
      map.current?.remove();
      map.current = null;
      tiles.current = null;
      layer.current = null;
      lastFitKey.current = '';
    };
  }, []);


  // Pins + route line, redrawn whenever the day's order, places or selection change.
  const stopsKey = stops.map((s) => `${s.id}:${s.place!.lat},${s.place!.lng}`).join('|');
  useEffect(() => {
    const m = map.current;
    const g = layer.current;
    if (!m || !g) return;
    g.clearLayers();
    const latlngs = stops.map((s) => L.latLng(s.place!.lat, s.place!.lng));
    if (latlngs.length > 1) {
      L.polyline(latlngs, { color: getComputedStyle(document.documentElement).getPropertyValue('--text-muted').trim() || '#9B9A97', weight: 2, dashArray: '5 6' }).addTo(g);
    }
    stops.forEach((s, i) => {
      L.marker([s.place!.lat, s.place!.lng], { icon: pinIcon(i + 1, s.id === selectedId), zIndexOffset: s.id === selectedId ? 1000 : 0 })
        .bindTooltip(`${i + 1}. ${s.title}`, { direction: 'top', offset: [0, -10] })
        .on('click', () => onPick(s.id))
        .addTo(g);
    });

    // Fit to the whole day when the day or its stops change; otherwise just pan to the selected stop.
    const fitKey = `${day?.key}|${stopsKey}`;
    if (fitKey !== lastFitKey.current) {
      lastFitKey.current = fitKey;
      lastBounds.current = latlngs.length ? L.latLngBounds(latlngs) : null;
      if (latlngs.length === 1) m.setView(latlngs[0], 15);
      else if (latlngs.length > 1) m.fitBounds(lastBounds.current!, { padding: [28, 28], maxZoom: 15 });
    } else {
      const sel = stops.find((s) => s.id === selectedId);
      if (sel) m.panTo([sel.place!.lat, sel.place!.lng]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stopsKey, selectedId, day?.key, theme]);

  const missing = (day?.items.length ?? 0) - stops.length;

  return (
    <div className="w-full shrink-0 relative" style={{ height, backgroundColor: 'var(--map-bg)' }}>
      <div ref={el} className="absolute inset-0" />
      <div className="absolute top-2.5 left-3 z-[500] flex items-center gap-1.5">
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
          className="absolute top-2.5 right-3 z-[500] text-[11px] font-medium px-2 py-0.5 rounded hover-bg"
          style={{ backgroundColor: 'var(--bg-canvas)', border: '1px solid var(--border)', color: 'var(--accent)' }}
          title="이 날의 동선을 Google 지도 길찾기로 열기"
        >
          Google 길찾기 ↗
        </button>
      )}
      {stops.length === 0 && (
        <div className="absolute inset-0 z-[400] flex items-center justify-center pointer-events-none">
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
