import type { Expense, Item, Trip } from '../data/types';

/**
 * Who pays what.
 *  - Schedule items (공용): split equally by the trip's headcount (or member count).
 *  - Pre-paid items (사전결제): split equally among the chosen participants (empty = everyone).
 *  - Personal expenses (개인 소비): belong only to the person who added them.
 * Cancelled items count for nobody.
 */
export interface PersonShare {
  uid: string;
  shared: number;
  prepaid: number;
  personal: number;
  total: number;
}

export interface TripTotals {
  sharedTotal: number;
  prepaidTotal: number;
  /** Shared + pre-paid: the group's common budget. */
  commonTotal: number;
  personalTotal: number;
  headcount: number;
  byPerson: Map<string, PersonShare>;
}

export function prepaidParticipants(trip: Trip, item: Item): string[] {
  const valid = item.participants.filter((u) => trip.memberUids.includes(u));
  return valid.length ? valid : trip.memberUids;
}

export function computeTotals(trip: Trip, items: Item[], expenses: Expense[]): TripTotals {
  const headcount = Math.max(1, trip.headcount ?? trip.memberUids.length);
  const byPerson = new Map<string, PersonShare>(
    trip.memberUids.map((uid) => [uid, { uid, shared: 0, prepaid: 0, personal: 0, total: 0 }]),
  );

  let sharedTotal = 0;
  let prepaidTotal = 0;
  for (const it of items) {
    if (it.cancelled) continue;
    const cost = Number(it.cost) || 0;
    if (it.prepaid) {
      prepaidTotal += cost;
      const people = prepaidParticipants(trip, it);
      people.forEach((u) => {
        const p = byPerson.get(u);
        if (p) p.prepaid += cost / people.length;
      });
    } else {
      sharedTotal += cost;
    }
  }
  const sharedEach = sharedTotal / headcount;
  byPerson.forEach((p) => (p.shared = sharedEach));

  let personalTotal = 0;
  for (const e of expenses) {
    const amount = Number(e.amount) || 0;
    personalTotal += amount;
    const p = byPerson.get(e.ownerUid);
    if (p) p.personal += amount;
  }
  byPerson.forEach((p) => {
    p.shared = Math.round(p.shared);
    p.prepaid = Math.round(p.prepaid);
    p.total = p.shared + p.prepaid + p.personal;
  });

  return { sharedTotal, prepaidTotal, commonTotal: sharedTotal + prepaidTotal, personalTotal, headcount, byPerson };
}
