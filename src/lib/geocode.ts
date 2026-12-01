/**
 * Free address search with OpenStreetMap Nominatim (no API key, no billing).
 *
 * Usage policy (https://operations.osmfoundation.org/policies/nominatim/):
 *  - at most 1 request per second → requests are queued and spaced out
 *  - identify the application → User-Agent on desktop, Referer in the browser
 *  - cache results → in memory and localStorage, and the chosen coordinates are stored on the item
 *  - searches only run when the user presses search (no autocomplete-per-keystroke)
 */
import { isTauri } from './env';
import type { Place } from '../data/types';

export interface GeoResult extends Place {
  /** Short name (first part of the label), e.g. "센소지". */
  name: string;
}

const ENDPOINT = 'https://nominatim.openstreetmap.org/search';
const CACHE_KEY = 'triplog.geocache.v1';
const memory = new Map<string, GeoResult[]>();

function loadCache(): Record<string, GeoResult[]> {
  try {
    return JSON.parse(localStorage.getItem(CACHE_KEY) || '{}');
  } catch {
    return {};
  }
}
function saveCache(key: string, value: GeoResult[]) {
  try {
    const all = loadCache();
    const keys = Object.keys(all);
    if (keys.length > 300) delete all[keys[0]];
    all[key] = value;
    localStorage.setItem(CACHE_KEY, JSON.stringify(all));
  } catch {
    /* storage unavailable: memory cache still works */
  }
}

let last = 0;
async function politeDelay() {
  const wait = last + 1100 - Date.now();
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  last = Date.now();
}

async function httpGet(url: string): Promise<unknown> {
  if (isTauri()) {
    const { fetch: tauriFetch } = await import('@tauri-apps/plugin-http');
    const res = await tauriFetch(url, {
      headers: { 'User-Agent': 'TripLog/desktop (group trip planner)', 'Accept-Language': 'ko,en' },
    });
    if (!res.ok) throw new Error(`주소 검색 실패 (${res.status})`);
    return res.json();
  }
  const res = await fetch(url, { headers: { 'Accept-Language': 'ko,en' } });
  if (!res.ok) throw new Error(`주소 검색 실패 (${res.status})`);
  return res.json();
}

export async function searchAddress(query: string): Promise<GeoResult[]> {
  const q = query.trim();
  if (q.length < 2) return [];
  const key = q.toLowerCase();
  if (memory.has(key)) return memory.get(key)!;
  const cached = loadCache()[key];
  if (cached) {
    memory.set(key, cached);
    return cached;
  }

  await politeDelay();
  const url = `${ENDPOINT}?${new URLSearchParams({ q, format: 'jsonv2', limit: '6', 'accept-language': 'ko,en' })}`;
  const rows = (await httpGet(url)) as { lat: string; lon: string; display_name: string; name?: string }[];
  const results: GeoResult[] = rows.map((r) => ({
    lat: Math.round(Number(r.lat) * 1e6) / 1e6,
    lng: Math.round(Number(r.lon) * 1e6) / 1e6,
    label: r.display_name.slice(0, 300),
    name: r.name || r.display_name.split(',')[0],
  }));
  memory.set(key, results);
  saveCache(key, results);
  return results;
}

// ---------------------------------------------------------------------------
// Google Maps links (official "Maps URLs": free, no key, opens Google Maps app/site)
// ---------------------------------------------------------------------------

const point = (p: Place) => `${p.lat},${p.lng}`;

export function googleMapsPlaceUrl(place: Place | null, address: string): string {
  const query = place ? point(place) : address;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
}

/** Day route in order. Google allows up to 9 waypoints between origin and destination. */
export function googleMapsRouteUrl(places: Place[]): string | null {
  if (places.length < 2) return null;
  const list = places.slice(0, 11);
  const params = new URLSearchParams({
    api: '1',
    origin: point(list[0]),
    destination: point(list[list.length - 1]),
    travelmode: 'transit',
  });
  const mid = list.slice(1, -1);
  if (mid.length) params.set('waypoints', mid.map(point).join('|'));
  return `https://www.google.com/maps/dir/?${params}`;
}
