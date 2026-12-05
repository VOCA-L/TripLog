import { useEffect, useMemo, useState } from 'react';
import { useSession } from '../data/RepoContext';
import { PRESENCE_TTL_MS } from '../data/repo';
import type { Expense, Item, Presence, Trip, Wish } from '../data/types';
import { roleOf } from '../data/types';
import { dateRange, formatDayLabel } from '../lib/dates';

export const UNDATED = 'undated';
/** Section above Day 1 for items paid before the trip. */
export const PREPAID = 'prepaid';

export interface DayGroup {
  key: string; // ISO date or UNDATED
  short: string; // "Day 1"
  label: string; // "10월 14일 (수)"
  items: Item[];
}

export function groupByDay(trip: Trip, items: Item[]): DayGroup[] {
  const dates = dateRange(trip.startDate, trip.endDate);
  const byDate = new Map<string, Item[]>(dates.map((d) => [d, []]));
  const undated: Item[] = [];
  const prepaid: Item[] = [];
  for (const it of items) {
    if (it.prepaid) prepaid.push(it);
    else if (it.date && byDate.has(it.date)) byDate.get(it.date)!.push(it);
    else undated.push(it);
  }
  // Within a day, time decides the order; items without a time go last, ties keep their manual order.
  const key = (i: Item) => i.start || '99:99';
  const sort = (list: Item[]) => list.sort((a, b) => key(a).localeCompare(key(b)) || a.order - b.order);
  const groups: DayGroup[] = dates.map((d, i) => ({
    key: d,
    short: `Day ${i + 1}`,
    label: formatDayLabel(d),
    items: sort(byDate.get(d)!),
  }));
  // Always shown first, even when empty, so people can add pre-payments.
  groups.unshift({ key: PREPAID, short: '사전결제', label: '사전결제', items: prepaid.sort((a, b) => a.order - b.order) });
  if (undated.length) groups.push({ key: UNDATED, short: '미정', label: '날짜 미정', items: sort(undated) });
  return groups;
}

/** Live trip state: one listener each for the trip doc, items, wishlist and presence. */
export function useTripData(tripId: string) {
  const { repo, me } = useSession();
  const [trip, setTrip] = useState<Trip | null | undefined>(undefined);
  const [items, setItems] = useState<Item[]>([]);
  const [wishes, setWishes] = useState<Wish[]>([]);
  const [presence, setPresence] = useState<Presence[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    const onErr = (e: Error) => setError(e.message);
    const unsubs = [
      repo.watchTrip(tripId, setTrip, onErr),
      repo.watchItems(tripId, setItems, onErr),
      repo.watchWishlist(tripId, setWishes, onErr),
      repo.watchPresence(tripId, setPresence, onErr),
      repo.watchExpenses(tripId, setExpenses, onErr),
    ];
    return () => unsubs.forEach((u) => u());
  }, [repo, tripId]);

  // Re-evaluate "online" every 30s without any extra reads.
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(t);
  }, []);

  const days = useMemo(() => (trip ? groupByDay(trip, items) : []), [trip, items]);
  const online = useMemo(
    () => presence.filter((p) => p.uid !== me.uid && now - p.lastSeen < PRESENCE_TTL_MS),
    [presence, me.uid, now],
  );
  const role = trip ? roleOf(trip, me.uid) : null;

  return { trip, items, days, wishes, expenses, online, role, error };
}
