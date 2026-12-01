import { useEffect, useState } from 'react';
import type { Place } from '../data/types';
import { googleMapsPlaceUrl, searchAddress, type GeoResult } from '../lib/geocode';
import { openExternal } from '../lib/openExternal';

interface Props {
  address: string;
  place: Place | null;
  editable: boolean;
  onSave: (address: string, place: Place | null) => void;
  onFocus: () => void;
  onBlur: () => void;
}

/**
 * Address + map location for one schedule item.
 * Type an address or place name → 검색 → pick one result → its coordinates go on the map.
 */
export function AddressField({ address, place, editable, onSave, onFocus, onBlur }: Props) {
  const [text, setText] = useState(address);
  const [results, setResults] = useState<GeoResult[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => setText(address), [address]);

  const search = async () => {
    const q = text.trim();
    if (!q) return;
    setBusy(true);
    setErr(null);
    try {
      const r = await searchAddress(q);
      setResults(r);
      if (r.length === 0) setErr('검색 결과가 없어요. 도시 이름을 붙이거나(예: "센소지 도쿄") 더 짧게 입력해 보세요.');
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const pick = (r: GeoResult) => {
    const addr = text.trim() || r.label;
    setText(addr);
    setResults(null);
    onSave(addr, { lat: r.lat, lng: r.lng, label: r.label });
  };

  return (
    <div className="space-y-1">
      <div className="flex items-center">
        <span className="w-20 shrink-0" style={{ color: 'var(--text-muted)' }}>
          주소
        </span>
        <div className="flex-1 flex items-center gap-1 min-w-0">
          <input
            disabled={!editable}
            value={text}
            maxLength={300}
            placeholder={editable ? '주소나 장소 이름' : '-'}
            onChange={(e) => setText(e.target.value)}
            onFocus={onFocus}
            onBlur={() => {
              onBlur();
              if (text.trim() !== address) onSave(text.trim(), place);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                void search();
              } else if (e.key === 'Escape') setResults(null);
            }}
            className="notion-inline-input flex-1 min-w-0"
          />
          {editable && (
            <button
              onClick={() => void search()}
              disabled={busy || !text.trim()}
              className="text-[11.5px] px-2 py-1 rounded hover-bg shrink-0 disabled:opacity-40"
              style={{ color: 'var(--accent)' }}
              title="주소를 검색해서 지도 위치 고르기"
            >
              {busy ? '검색 중' : '검색'}
            </button>
          )}
        </div>
      </div>

      {results && results.length > 0 && (
        <div className="ml-20 rounded-md overflow-hidden" style={{ border: '1px solid var(--border)', backgroundColor: 'var(--bg-canvas)' }}>
          <div className="px-2 py-1 text-[11px]" style={{ color: 'var(--text-muted)', backgroundColor: 'var(--bg-sidebar)' }}>
            위치를 골라 주세요
          </div>
          {results.map((r, i) => (
            <button
              key={i}
              onClick={() => pick(r)}
              className="w-full text-left px-2 py-1.5 hover-bg block"
              style={{ borderTop: i ? '1px solid var(--border)' : undefined }}
            >
              <div className="text-[12.5px] font-medium truncate">📍 {r.name}</div>
              <div className="text-[11px] truncate" style={{ color: 'var(--text-muted)' }}>
                {r.label}
              </div>
            </button>
          ))}
          <button onClick={() => setResults(null)} className="w-full text-center text-[11px] py-1 hover-bg" style={{ color: 'var(--text-muted)' }}>
            닫기
          </button>
        </div>
      )}

      {err && (
        <div className="ml-20 text-[11.5px]" style={{ color: 'var(--pill-amber-text)' }}>
          {err}
        </div>
      )}

      {(place || address) && !results && (
        <div className="ml-20 flex items-center gap-2 text-[11.5px] min-w-0" style={{ color: 'var(--text-muted)' }}>
          <span className="truncate" title={place?.label}>
            {place ? '📍 지도에 표시됨' : '지도 위치 없음 · 검색해서 고르세요'}
          </span>
          <button
            onClick={() => void openExternal(googleMapsPlaceUrl(place, address))}
            className="shrink-0 hover:underline"
            style={{ color: 'var(--accent)' }}
          >
            Google 지도 ↗
          </button>
          {place && editable && (
            <button onClick={() => onSave(address, null)} className="shrink-0 hover:underline">
              위치 지우기
            </button>
          )}
        </div>
      )}
    </div>
  );
}
