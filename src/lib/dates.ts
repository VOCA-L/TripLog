const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];

/** Parses `YYYY-MM-DD` as a local calendar date (no timezone shift). */
export function parseISODate(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

export function toISODate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** Every date from start to end inclusive (capped at 60 days to protect the UI). */
export function dateRange(startISO: string, endISO: string): string[] {
  if (!startISO || !endISO) return [];
  const out: string[] = [];
  const cur = parseISODate(startISO);
  const end = parseISODate(endISO);
  while (cur <= end && out.length < 60) {
    out.push(toISODate(cur));
    cur.setDate(cur.getDate() + 1);
  }
  return out;
}

/** "10월 14일 (수)" */
export function formatDayLabel(iso: string): string {
  const d = parseISODate(iso);
  return `${d.getMonth() + 1}월 ${d.getDate()}일 (${WEEKDAYS[d.getDay()]})`;
}

/** "10월 14일" */
export function formatShortDay(iso: string): string {
  const d = parseISODate(iso);
  return `${d.getMonth() + 1}월 ${d.getDate()}일`;
}

/** "2026.10.14 - 10.17 (3박 4일)" */
export function formatTripPeriod(startISO: string, endISO: string): string {
  if (!startISO || !endISO) return '날짜 미정';
  const s = parseISODate(startISO);
  const e = parseISODate(endISO);
  const nights = Math.round((e.getTime() - s.getTime()) / 86_400_000);
  const pad = (n: number) => String(n).padStart(2, '0');
  const left = `${s.getFullYear()}.${pad(s.getMonth() + 1)}.${pad(s.getDate())}`;
  const right =
    s.getFullYear() === e.getFullYear()
      ? `${pad(e.getMonth() + 1)}.${pad(e.getDate())}`
      : `${e.getFullYear()}.${pad(e.getMonth() + 1)}.${pad(e.getDate())}`;
  const span = nights <= 0 ? '당일' : `${nights}박 ${nights + 1}일`;
  return `${left} - ${right} (${span})`;
}

export function relativeTime(ms: number, now = Date.now()): string {
  const diff = Math.max(0, now - ms);
  const min = Math.floor(diff / 60_000);
  if (min < 1) return '방금 전';
  if (min < 60) return `${min}분 전`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr}시간 전`;
  const day = Math.floor(hr / 24);
  if (day < 7) return `${day}일 전`;
  const d = new Date(ms);
  return `${d.getMonth() + 1}월 ${d.getDate()}일`;
}
