import { newId } from '../lib/ids';
import type { ErrorHandler, ExpenseDraft, ItemDraft, ItemPatch, NewTripInput, Repo, TripPatch, WishDraft } from './repo';
import type {
  Expense,
  AccountStatus,
  AppConfig,
  Comment,
  Invite,
  InviteRole,
  Item,
  Me,
  Presence,
  Trip,
  UserAccount,
  Wish,
} from './types';
import { inviteId as makeInviteId } from './types';
import { DEMO_ME, demoSeed } from './demoSeed';
import { quotaDay, type UsageCounts, type UsageDay } from '../lib/usage';

type Listener<T> = (v: T) => void;

/**
 * In-memory implementation used for the offline demo (no Firebase project yet).
 * It mirrors the Firestore behaviour closely enough to exercise the whole UI.
 */
export class MemoryRepo implements Repo {
  readonly kind = 'memory' as const;

  private trips = new Map<string, Trip>();
  private items = new Map<string, Map<string, Item>>();
  private wishes = new Map<string, Map<string, Wish>>();
  private comments = new Map<string, Comment[]>(); // key: tripId/itemId
  private invites = new Map<string, Invite & { managerUid: string }>();
  private presence = new Map<string, Map<string, Presence>>();
  private listeners = new Set<() => void>();
  private expenses = new Map<string, Expense[]>();

  constructor() {
    const seed = demoSeed();
    seed.trips.forEach((t) => this.trips.set(t.id, t));
    Object.entries(seed.items).forEach(([tid, list]) => this.items.set(tid, new Map(list.map((i) => [i.id, i]))));
    Object.entries(seed.wishes).forEach(([tid, list]) => this.wishes.set(tid, new Map(list.map((w) => [w.id, w]))));
    Object.entries(seed.comments).forEach(([k, list]) => this.comments.set(k, list));
    seed.invites.forEach((i) => this.invites.set(i.id, i));
    Object.entries(seed.expenses).forEach(([tid, list]) => this.expenses.set(tid, list));
    Object.entries(seed.presence).forEach(([tid, list]) =>
      this.presence.set(tid, new Map(list.map((p) => [p.uid, p]))),
    );
  }

  // Every mutation notifies every watcher; each watcher recomputes its own slice.
  private emit() {
    queueMicrotask(() => this.listeners.forEach((l) => l()));
  }
  private watch<T>(compute: () => T, cb: Listener<T>) {
    const run = () => cb(structuredClone(compute()));
    this.listeners.add(run);
    queueMicrotask(run);
    return () => {
      this.listeners.delete(run);
    };
  }
  private trip(tripId: string) {
    const t = this.trips.get(tripId);
    if (!t) throw new Error('여행을 찾을 수 없습니다.');
    return t;
  }

  // ---------------------------------------------------------------- Trips
  watchMyTrips(me: Me, cb: (t: Trip[]) => void, _e?: ErrorHandler) {
    return this.watch(
      () => [...this.trips.values()].filter((t) => t.memberUids.includes(me.uid)).sort((a, b) => b.updatedAt - a.updatedAt),
      cb,
    );
  }
  watchTrip(tripId: string, cb: (t: Trip | null) => void, _e?: ErrorHandler) {
    return this.watch(() => this.trips.get(tripId) ?? null, cb);
  }
  async createTrip(me: Me, input: NewTripInput) {
    const id = newId();
    const now = Date.now();
    this.trips.set(id, {
      id,
      ...input,
      timeZone: input.timeZone ?? 'Asia/Seoul',
      headcount: null,
      managerUid: me.uid,
      editors: [],
      viewers: [],
      memberUids: [me.uid],
      members: { [me.uid]: { name: me.name, email: me.email, photoURL: me.photoURL, color: 0 } },
      createdAt: now,
      updatedAt: now,
    });
    this.emit();
    return id;
  }
  async updateTrip(tripId: string, patch: TripPatch) {
    Object.assign(this.trip(tripId), patch, { updatedAt: Date.now() });
    this.emit();
  }
  async deleteTrip(trip: Trip) {
    this.trips.delete(trip.id);
    this.items.delete(trip.id);
    this.wishes.delete(trip.id);
    this.presence.delete(trip.id);
    [...this.invites.values()].filter((i) => i.tripId === trip.id).forEach((i) => this.invites.delete(i.id));
    this.emit();
  }

  // ---------------------------------------------------------------- Items
  private itemMap(tripId: string) {
    if (!this.items.has(tripId)) this.items.set(tripId, new Map());
    return this.items.get(tripId)!;
  }
  watchItems(tripId: string, cb: (i: Item[]) => void, _e?: ErrorHandler) {
    return this.watch(() => [...this.itemMap(tripId).values()], cb);
  }
  async addItem(me: Me, tripId: string, draft: ItemDraft) {
    const id = newId();
    this.itemMap(tripId).set(id, { ...draft, id, commentCount: 0, updatedBy: me.uid, updatedAt: Date.now() });
    this.emit();
    return id;
  }
  async updateItem(me: Me, tripId: string, itemId: string, patch: ItemPatch) {
    const it = this.itemMap(tripId).get(itemId);
    if (!it) return;
    Object.assign(it, patch, { updatedBy: me.uid, updatedAt: Date.now() });
    this.emit();
  }
  async deleteItem(tripId: string, itemId: string) {
    this.itemMap(tripId).delete(itemId);
    this.comments.delete(`${tripId}/${itemId}`);
    this.emit();
  }

  // ---------------------------------------------------------------- Wishlist
  private wishMap(tripId: string) {
    if (!this.wishes.has(tripId)) this.wishes.set(tripId, new Map());
    return this.wishes.get(tripId)!;
  }
  watchWishlist(tripId: string, cb: (w: Wish[]) => void, _e?: ErrorHandler) {
    return this.watch(() => [...this.wishMap(tripId).values()].sort((a, b) => a.createdAt - b.createdAt), cb);
  }
  async addWish(me: Me, tripId: string, draft: WishDraft) {
    const id = newId();
    this.wishMap(tripId).set(id, { ...draft, id, voters: [me.uid], createdBy: me.uid, createdAt: Date.now() });
    this.emit();
  }
  async toggleVote(me: Me, tripId: string, wish: Wish) {
    const w = this.wishMap(tripId).get(wish.id);
    if (!w) return;
    w.voters = w.voters.includes(me.uid) ? w.voters.filter((v) => v !== me.uid) : [...w.voters, me.uid];
    this.emit();
  }
  async deleteWish(tripId: string, wishId: string) {
    this.wishMap(tripId).delete(wishId);
    this.emit();
  }
  async promoteWish(me: Me, tripId: string, wish: Wish, draft: ItemDraft) {
    this.wishMap(tripId).delete(wish.id);
    return this.addItem(me, tripId, draft);
  }

  // ---------------------------------------------------------------- Personal expenses
  watchExpenses(tripId: string, cb: (e: Expense[]) => void, _e?: ErrorHandler) {
    return this.watch(() => this.expenses.get(tripId) ?? [], cb);
  }
  async addExpense(me: Me, tripId: string, draft: ExpenseDraft) {
    const list = this.expenses.get(tripId) ?? [];
    list.push({ ...draft, id: newId(), ownerUid: me.uid, createdAt: Date.now() });
    this.expenses.set(tripId, list);
    this.emit();
  }
  async updateExpense(tripId: string, id: string, patch: Partial<ExpenseDraft>) {
    const e = (this.expenses.get(tripId) ?? []).find((x) => x.id === id);
    if (e) Object.assign(e, patch);
    this.emit();
  }
  async deleteExpense(tripId: string, id: string) {
    this.expenses.set(tripId, (this.expenses.get(tripId) ?? []).filter((x) => x.id !== id));
    this.emit();
  }

  // ---------------------------------------------------------------- Comments
  watchComments(tripId: string, itemId: string, cb: (c: Comment[]) => void, _e?: ErrorHandler) {
    return this.watch(() => this.comments.get(`${tripId}/${itemId}`) ?? [], cb);
  }
  async addComment(me: Me, tripId: string, itemId: string, text: string) {
    const key = `${tripId}/${itemId}`;
    const list = this.comments.get(key) ?? [];
    list.push({ id: newId(), authorUid: me.uid, authorName: me.name, text, createdAt: Date.now() });
    this.comments.set(key, list);
    const it = this.itemMap(tripId).get(itemId);
    if (it) it.commentCount += 1;
    this.emit();
  }

  // ---------------------------------------------------------------- Invites & members
  watchMyInvites(me: Me, cb: (i: Invite[]) => void, _e?: ErrorHandler) {
    return this.watch(
      () => [...this.invites.values()].filter((i) => i.email === me.email && i.status === 'pending'),
      cb,
    );
  }
  watchTripInvites(me: Me, tripId: string, cb: (i: Invite[]) => void, _e?: ErrorHandler) {
    return this.watch(
      () =>
        [...this.invites.values()].filter(
          (i) => i.tripId === tripId && i.managerUid === me.uid && i.status === 'pending',
        ),
      cb,
    );
  }
  async inviteMember(me: Me, trip: Trip, email: string, role: InviteRole) {
    const clean = email.trim().toLowerCase();
    const invite = {
      id: makeInviteId(trip.id, clean),
      tripId: trip.id,
      tripTitle: trip.title,
      tripEmoji: trip.emoji,
      email: clean,
      role,
      managerUid: trip.managerUid,
      invitedByUid: me.uid,
      invitedByName: me.name,
      status: 'pending' as const,
      createdAt: Date.now(),
    };
    this.invites.set(invite.id, invite);
    this.emit();
    return invite;
  }
  async revokeInvite(inviteId: string) {
    this.invites.delete(inviteId);
    this.emit();
  }
  async acceptInvite(me: Me, invite: Invite) {
    const t = this.trip(invite.tripId);
    const used = new Set(Object.values(t.members).map((m) => m.color));
    let color = 0;
    while (used.has(color)) color++;
    t.memberUids.push(me.uid);
    (invite.role === 'editor' ? t.editors : t.viewers).push(me.uid);
    t.members[me.uid] = { name: me.name, email: me.email, photoURL: me.photoURL, color };
    t.updatedAt = Date.now();
    const inv = this.invites.get(invite.id);
    if (inv) inv.status = 'accepted';
    this.emit();
  }
  async declineInvite(invite: Invite) {
    const inv = this.invites.get(invite.id);
    if (inv) inv.status = 'declined';
    this.emit();
  }
  async setMemberRole(trip: Trip, uid: string, role: InviteRole) {
    const t = this.trip(trip.id);
    if (uid === t.managerUid) throw new Error('Manager의 역할은 여기서 바꿀 수 없습니다.');
    t.editors = t.editors.filter((u) => u !== uid);
    t.viewers = t.viewers.filter((u) => u !== uid);
    (role === 'editor' ? t.editors : t.viewers).push(uid);
    this.emit();
  }
  async removeMember(trip: Trip, uid: string) {
    const t = this.trip(trip.id);
    if (uid === t.managerUid) throw new Error('Manager는 내보낼 수 없습니다.');
    t.memberUids = t.memberUids.filter((u) => u !== uid);
    t.editors = t.editors.filter((u) => u !== uid);
    t.viewers = t.viewers.filter((u) => u !== uid);
    delete t.members[uid];
    this.presence.get(trip.id)?.delete(uid);
    this.emit();
  }
  async transferManager(trip: Trip, newManagerUid: string) {
    const t = this.trip(trip.id);
    const old = t.managerUid;
    t.managerUid = newManagerUid;
    t.editors = [...t.editors.filter((u) => u !== newManagerUid), old];
    t.viewers = t.viewers.filter((u) => u !== newManagerUid);
    this.invites.forEach((i) => {
      if (i.tripId === t.id && i.managerUid === old) i.managerUid = newManagerUid;
    });
    this.emit();
  }
  async leaveTrip(me: Me, trip: Trip) {
    if (me.uid === trip.managerUid) throw new Error('Manager는 나가기 전에 다른 멤버에게 Manager를 넘겨야 합니다.');
    await this.removeMember(trip, me.uid);
  }

  // ---------------------------------------------------------------- Presence
  watchPresence(tripId: string, cb: (p: Presence[]) => void, _e?: ErrorHandler) {
    return this.watch(() => [...(this.presence.get(tripId)?.values() ?? [])], cb);
  }
  async setPresence(me: Me, trip: Trip, editingItemId: string | null) {
    if (!this.presence.has(trip.id)) this.presence.set(trip.id, new Map());
    this.presence.get(trip.id)!.set(me.uid, {
      uid: me.uid,
      name: me.name,
      color: trip.members[me.uid]?.color ?? 0,
      editingItemId,
      lastSeen: Date.now(),
    });
    this.emit();
  }
  async clearPresence(me: Me, tripId: string) {
    this.presence.get(tripId)?.delete(me.uid);
    this.emit();
  }

  // ---------------------------------------------------------------- Access approval (demo: I am the owner)
  private config: AppConfig = { ownerUid: DEMO_ME.uid, autoApproveInvited: true };
  private accounts = new Map<string, UserAccount>(
    demoAccounts().map((a) => [a.uid, a]),
  );
  watchAppConfig(cb: (c: AppConfig | null) => void, _e?: ErrorHandler) {
    return this.watch(() => this.config, cb);
  }
  async claimOwner(me: Me) {
    this.config = { ownerUid: me.uid, autoApproveInvited: true };
    this.emit();
  }
  async setAutoApprove(on: boolean) {
    this.config = { ...this.config, autoApproveInvited: on };
    this.emit();
  }
  watchMyAccount(me: Me, cb: (a: UserAccount | null) => void, _e?: ErrorHandler) {
    return this.watch(() => this.accounts.get(me.uid) ?? null, cb);
  }
  async requestAccess(me: Me, _config: AppConfig) {
    this.accounts.set(me.uid, {
      uid: me.uid, email: me.email, name: me.name, photoURL: me.photoURL,
      status: 'pending', viaInvite: null, requestedAt: Date.now(), decidedAt: null,
    });
    this.emit();
  }
  async approveViaInvite(_me: Me, _config: AppConfig) {
    return false;
  }
  watchAccounts(cb: (a: UserAccount[]) => void, _e?: ErrorHandler) {
    return this.watch(() => [...this.accounts.values()].sort((a, b) => b.requestedAt - a.requestedAt), cb);
  }
  async setAccountStatus(uid: string, status: AccountStatus) {
    const a = this.accounts.get(uid);
    if (a) Object.assign(a, { status, decidedAt: Date.now() });
    this.emit();
  }

  watchAllTrips(cb: (t: Trip[]) => void, _e?: ErrorHandler) {
    return this.watch(() => [...this.trips.values()].sort((a, b) => b.updatedAt - a.updatedAt), cb);
  }
  async adminDeleteTrip(trip: Trip) {
    await this.deleteTrip(trip);
  }

  // ---------------------------------------------------------------- Usage (demo numbers)
  private usageDay: UsageDay = { day: quotaDay(), reads: 3120, writes: 412, deletes: 9, updatedAt: Date.now() };
  watchUsage(cb: (u: UsageDay | null) => void, _e?: ErrorHandler) {
    return this.watch(() => this.usageDay, cb);
  }
  async addUsage(_day: string, delta: UsageCounts) {
    this.usageDay = {
      ...this.usageDay,
      reads: this.usageDay.reads + delta.reads,
      writes: this.usageDay.writes + delta.writes,
      deletes: this.usageDay.deletes + delta.deletes,
      updatedAt: Date.now(),
    };
    this.emit();
  }
}

export { DEMO_ME };

function demoAccounts(): UserAccount[] {
  const now = Date.now();
  const acc = (uid: string, name: string, email: string, status: AccountStatus, ago: number, viaInvite: string | null = null): UserAccount => ({
    uid, name, email, photoURL: null, status, viaInvite, requestedAt: now - ago, decidedAt: status === 'pending' ? null : now - ago + 60_000,
  });
  return [
    acc(DEMO_ME.uid, DEMO_ME.name, DEMO_ME.email, 'approved', 5 * 86_400_000),
    acc('demo-minsu', '민수', 'minsu@example.com', 'approved', 4 * 86_400_000),
    acc('demo-jieun', '지은', 'jieun@example.com', 'approved', 3 * 86_400_000, 'demo-tokyo'),
    acc('demo-hyun', '현우', 'hyunwoo@example.com', 'pending', 40 * 60_000),
    acc('demo-spam', 'unknown', 'random.person@example.com', 'blocked', 2 * 86_400_000),
  ];
}
