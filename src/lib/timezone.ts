/**
 * Time zones for trips. Schedule times are always stored as the destination's local time;
 * the app can show them in Korea time (KST) instead, per trip or per item.
 */

export const KOREA_TZ = 'Asia/Seoul';

/** Common destinations for travellers from Korea. */
export const TIME_ZONES: { tz: string; label: string }[] = [
  { tz: 'Asia/Seoul', label: '한국 · 서울' },
  { tz: 'Asia/Tokyo', label: '일본 · 도쿄 / 오사카' },
  { tz: 'Asia/Shanghai', label: '중국 · 베이징 / 상하이' },
  { tz: 'Asia/Hong_Kong', label: '홍콩 · 마카오' },
  { tz: 'Asia/Taipei', label: '대만 · 타이베이' },
  { tz: 'Asia/Manila', label: '필리핀 · 마닐라 / 세부' },
  { tz: 'Asia/Ho_Chi_Minh', label: '베트남 · 다낭 / 호치민 / 하노이' },
  { tz: 'Asia/Bangkok', label: '태국 · 방콕 / 푸켓' },
  { tz: 'Asia/Singapore', label: '싱가포르' },
  { tz: 'Asia/Kuala_Lumpur', label: '말레이시아 · 쿠알라룸푸르' },
  { tz: 'Asia/Jakarta', label: '인도네시아 · 자카르타' },
  { tz: 'Asia/Makassar', label: '인도네시아 · 발리' },
  { tz: 'Asia/Kolkata', label: '인도' },
  { tz: 'Asia/Dubai', label: '아랍에미리트 · 두바이' },
  { tz: 'Europe/Istanbul', label: '튀르키예 · 이스탄불' },
  { tz: 'Europe/London', label: '영국 · 런던' },
  { tz: 'Europe/Paris', label: '프랑스 · 파리' },
  { tz: 'Europe/Berlin', label: '독일 · 베를린' },
  { tz: 'Europe/Rome', label: '이탈리아 · 로마' },
  { tz: 'Europe/Madrid', label: '스페인 · 마드리드 / 바르셀로나' },
  { tz: 'Europe/Prague', label: '체코 · 프라하' },
  { tz: 'Europe/Zurich', label: '스위스 · 취리히' },
  { tz: 'America/New_York', label: '미국 동부 · 뉴욕' },
  { tz: 'America/Chicago', label: '미국 중부 · 시카고' },
  { tz: 'America/Denver', label: '미국 산악 · 덴버' },
  { tz: 'America/Los_Angeles', label: '미국 서부 · LA / 샌프란시스코' },
  { tz: 'America/Vancouver', label: '캐나다 · 밴쿠버' },
  { tz: 'America/Toronto', label: '캐나다 · 토론토' },
  { tz: 'Pacific/Honolulu', label: '미국 · 하와이' },
  { tz: 'Pacific/Guam', label: '괌 · 사이판' },
  { tz: 'Australia/Sydney', label: '호주 · 시드니 / 멜버른' },
  { tz: 'Australia/Brisbane', label: '호주 · 브리즈번' },
  { tz: 'Pacific/Auckland', label: '뉴질랜드 · 오클랜드' },
];

/** UTC offset of a time zone at a given instant, in minutes (e.g. Seoul → 540). */
export function offsetMinutes(tz: string, at: Date): number {
  try {
    const parts = new Intl.DateTimeFormat('en-US', { timeZone: tz, timeZoneName: 'shortOffset' }).formatToParts(at);
    const name = parts.find((p) => p.type === 'timeZoneName')?.value ?? 'GMT';
    const m = name.match(/GMT([+-])(\d{1,2})(?::(\d{2}))?/);
    if (!m) return 0;
    const sign = m[1] === '-' ? -1 : 1;
    return sign * (Number(m[2]) * 60 + Number(m[3] ?? 0));
  } catch {
    return 0;
  }
}

/** Korea time minus local time, in minutes, on that date (handles daylight saving). */
export function diffToKorea(tz: string, isoDate?: string | null): number {
  const at = isoDate ? new Date(`${isoDate}T12:00:00Z`) : new Date();
  return offsetMinutes(KOREA_TZ, at) - offsetMinutes(tz, at);
}

/** "시차 없음", "한국보다 14시간 느림", "한국보다 1시간 빠름" */
export function diffLabel(tz: string, isoDate?: string | null): string {
  const d = -diffToKorea(tz, isoDate); // local minus Korea
  if (d === 0) return '한국과 시차 없음';
  const h = Math.abs(d) / 60;
  const txt = Number.isInteger(h) ? `${h}시간` : `${Math.floor(h)}시간 ${Math.abs(d) % 60}분`;
  return d < 0 ? `한국보다 ${txt} 느림` : `한국보다 ${txt} 빠름`;
}

export function zoneLabel(tz: string): string {
  return TIME_ZONES.find((z) => z.tz === tz)?.label ?? tz;
}

/**
 * Converts a local "HH:MM" on a trip day to Korea time.
 * Returns the time and a day shift (-1, 0, +1) relative to the local date.
 */
export function toKorea(hhmm: string, tz: string, isoDate?: string | null): { time: string; dayShift: number } {
  if (!hhmm) return { time: '', dayShift: 0 };
  const [h, m] = hhmm.split(':').map(Number);
  let total = (h || 0) * 60 + (m || 0) + diffToKorea(tz, isoDate);
  let dayShift = 0;
  while (total < 0) {
    total += 1440;
    dayShift -= 1;
  }
  while (total >= 1440) {
    total -= 1440;
    dayShift += 1;
  }
  return { time: `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`, dayShift };
}

/** Current local time at the destination, "HH:MM". */
export function nowIn(tz: string): string {
  try {
    return new Intl.DateTimeFormat('ko-KR', { timeZone: tz, hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date());
  } catch {
    return '';
  }
}
