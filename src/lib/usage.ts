/**
 * App-side Firestore usage meter (estimate).
 *
 * Real usage numbers live in Google Cloud Monitoring, which a client app cannot read without
 * server credentials (and Cloud Functions need the paid Blaze plan). So every TripLog client
 * counts the billable operations it performs, and every few minutes adds them to one shared
 * daily document with `increment()` — a single write per flush, shared by all users.
 *
 * Counting rules (following Firestore billing):
 *  - A listener's first server snapshot costs one read per document (at least 1 for an empty result).
 *  - Later server snapshots cost one read per added/changed document.
 *  - Snapshots served from the local cache are free.
 *  - Every security-rule `get()` costs a read; we add 1 per sub-collection listener and per write.
 *  - Each document set/update is a write, each delete is a delete.
 */

export const SPARK_LIMITS = {
  reads: 50_000,
  writes: 20_000,
  deletes: 20_000,
  storageBytes: 1024 ** 3,
} as const;

export interface UsageCounts {
  reads: number;
  writes: number;
  deletes: number;
}

export interface UsageDay extends UsageCounts {
  day: string;
  updatedAt: number;
}

const FLUSH_INTERVAL_MS = 3 * 60 * 1000;

/** Firestore quotas reset at midnight Pacific time. Returns that day as YYYY-MM-DD. */
export function quotaDay(now = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Los_Angeles',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '';
  return `${get('year')}-${get('month')}-${get('day')}`;
}

/** The next quota reset (midnight Pacific) as a Date. */
export function nextQuotaReset(now = new Date()): Date {
  const today = quotaDay(now);
  // Walk forward in 15-minute steps until the Pacific date changes (handles DST without a tz library).
  const t = new Date(now);
  t.setSeconds(0, 0);
  t.setMinutes(Math.ceil(t.getMinutes() / 15) * 15);
  for (let i = 0; i < 24 * 4 + 8; i++) {
    if (quotaDay(t) !== today) {
      // Step back to the exact minute.
      const back = new Date(t);
      while (quotaDay(new Date(back.getTime() - 60_000)) !== today) back.setTime(back.getTime() - 60_000);
      return back;
    }
    t.setTime(t.getTime() + 15 * 60_000);
  }
  return t;
}

type Flusher = (day: string, delta: UsageCounts) => Promise<void>;

class UsageMeter {
  private pending: UsageCounts = { reads: 0, writes: 0, deletes: 0 };
  private pendingDay = quotaDay();
  /** What this device has counted today, including what was already flushed. */
  local: UsageCounts = { reads: 0, writes: 0, deletes: 0 };
  private flusher: Flusher | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;
  private listeners = new Set<() => void>();

  /** Counted on this device but not yet added to the shared document. */
  get unsent(): UsageCounts {
    return { ...this.pending };
  }

  read(n = 1) {
    this.add('reads', n);
  }
  write(n = 1) {
    this.add('writes', n);
  }
  remove(n = 1) {
    this.add('deletes', n);
  }

  private add(key: keyof UsageCounts, n: number) {
    if (n <= 0) return;
    const day = quotaDay();
    if (day !== this.pendingDay) {
      // Day rolled over: send what belongs to the old day first.
      void this.flush();
      this.pendingDay = day;
      this.local = { reads: 0, writes: 0, deletes: 0 };
    }
    this.pending[key] += n;
    this.local[key] += n;
    this.listeners.forEach((l) => l());
  }

  subscribe(l: () => void) {
    this.listeners.add(l);
    return () => {
      this.listeners.delete(l);
    };
  }

  start(flusher: Flusher) {
    this.flusher = flusher;
    if (this.timer) clearInterval(this.timer);
    this.timer = setInterval(() => void this.flush(), FLUSH_INTERVAL_MS);
    const onHide = () => {
      if (document.visibilityState === 'hidden') void this.flush();
    };
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('beforeunload', () => void this.flush());
  }

  stop() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    this.flusher = null;
  }

  async flush() {
    const delta = this.pending;
    if (!this.flusher || delta.reads + delta.writes + delta.deletes === 0) return;
    const day = this.pendingDay;
    this.pending = { reads: 0, writes: 0, deletes: 0 };
    // The flush itself is one write.
    delta.writes += 1;
    this.local.writes += 1;
    try {
      await this.flusher(day, delta);
    } catch {
      // Put it back and try again next time.
      this.pending.reads += delta.reads;
      this.pending.writes += delta.writes - 1;
      this.pending.deletes += delta.deletes;
    }
  }
}

export const usage = new UsageMeter();
