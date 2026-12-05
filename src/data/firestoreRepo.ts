import {
  arrayRemove,
  arrayUnion,
  collection,
  deleteField,
  doc,
  increment,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc as rawSetDoc,
  where,
  type DocumentData,
  type DocumentReference,
  type DocumentSnapshot,
  type QueryDocumentSnapshot,
} from 'firebase/firestore';
import { firestore } from '../lib/firebase';
import { quotaDay, type UsageCounts, type UsageDay } from '../lib/usage';
import {
  deleteDoc,
  getDoc,
  getDocs,
  onDocSnapshot,
  onQuerySnapshot,
  setDoc,
  updateDoc,
  writeBatch,
} from './meteredFirestore';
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
  MemberInfo,
  Presence,
  Trip,
  UserAccount,
  Wish,
} from './types';
import { inviteId as makeInviteId } from './types';

type Snap = QueryDocumentSnapshot<DocumentData> | DocumentSnapshot<DocumentData>;

const millis = (v: unknown): number => {
  if (v && typeof v === 'object' && 'toMillis' in v && typeof (v as { toMillis: unknown }).toMillis === 'function') {
    return (v as { toMillis: () => number }).toMillis();
  }
  return typeof v === 'number' ? v : Date.now();
};

// Pending server timestamps are estimated locally so the UI never sees null.
const data = (s: Snap) => s.data({ serverTimestamps: 'estimate' }) as DocumentData;

const toTrip = (s: Snap): Trip => {
  const d = data(s);
  return {
    id: s.id,
    title: d.title ?? '',
    emoji: d.emoji ?? '✈️',
    startDate: d.startDate ?? '',
    endDate: d.endDate ?? '',
    timezoneNote: d.timezoneNote ?? '',
    timeZone: d.timeZone ?? 'Asia/Seoul',
    headcount: d.headcount ?? null,
    managerUid: d.managerUid,
    editors: d.editors ?? [],
    viewers: d.viewers ?? [],
    memberUids: d.memberUids ?? [],
    members: d.members ?? {},
    createdAt: millis(d.createdAt),
    updatedAt: millis(d.updatedAt),
  };
};

const toItem = (s: Snap): Item => {
  const d = data(s);
  return {
    id: s.id,
    date: d.date ?? null,
    order: d.order ?? 0,
    start: d.start ?? '',
    end: d.end ?? '',
    category: d.category ?? 'spot',
    title: d.title ?? '',
    memo: d.memo ?? '',
    status: d.status ?? '검토중',
    cost: d.cost ?? 0,
    assigneeUid: d.assigneeUid ?? null,
    commentCount: d.commentCount ?? 0,
    mapPos: d.mapPos ?? null,
    address: d.address ?? '',
    place: d.place ?? null,
    cancelled: d.cancelled ?? false,
    cancelReason: d.cancelReason ?? '',
    prepaid: d.prepaid ?? false,
    participants: d.participants ?? [],
    updatedBy: d.updatedBy ?? '',
    updatedAt: millis(d.updatedAt),
  };
};

const toWish = (s: Snap): Wish => {
  const d = data(s);
  return {
    id: s.id,
    title: d.title ?? '',
    category: d.category ?? 'spot',
    cost: d.cost ?? 0,
    voters: d.voters ?? [],
    createdBy: d.createdBy ?? '',
    createdAt: millis(d.createdAt),
  };
};

const toComment = (s: Snap): Comment => {
  const d = data(s);
  return { id: s.id, authorUid: d.authorUid, authorName: d.authorName ?? '', text: d.text ?? '', createdAt: millis(d.createdAt) };
};

const toInvite = (s: Snap): Invite => {
  const d = data(s);
  return {
    id: s.id,
    tripId: d.tripId,
    tripTitle: d.tripTitle ?? '',
    tripEmoji: d.tripEmoji ?? '✈️',
    email: d.email,
    role: d.role,
    invitedByUid: d.invitedByUid,
    invitedByName: d.invitedByName ?? '',
    status: d.status,
    createdAt: millis(d.createdAt),
  };
};

const toPresence = (s: Snap): Presence => {
  const d = data(s);
  return {
    uid: s.id,
    name: d.name ?? '',
    color: d.color ?? 0,
    editingItemId: d.editingItemId ?? null,
    lastSeen: millis(d.lastSeen),
  };
};

const toAccount = (s: Snap): UserAccount => {
  const d = data(s);
  return {
    uid: s.id,
    email: d.email ?? '',
    name: d.name ?? '',
    photoURL: d.photoURL ?? null,
    status: d.status ?? 'pending',
    viaInvite: d.viaInvite ?? null,
    requestedAt: millis(d.requestedAt),
    decidedAt: d.decidedAt ? millis(d.decidedAt) : null,
  };
};

const toExpense = (s: Snap): Expense => {
  const d = data(s);
  return {
    id: s.id,
    ownerUid: d.ownerUid,
    title: d.title ?? '',
    amount: d.amount ?? 0,
    date: d.date ?? null,
    memo: d.memo ?? '',
    createdAt: millis(d.createdAt),
  };
};

const logError = (onError?: ErrorHandler) => (err: Error) => {
  console.error('[firestore]', err);
  onError?.(err);
};

/** Picks the lowest color index not used by current members. */
function nextColor(members: Record<string, MemberInfo>): number {
  const used = new Set(Object.values(members).map((m) => m.color));
  let i = 0;
  while (used.has(i)) i++;
  return i;
}

export class FirestoreRepo implements Repo {
  readonly kind = 'firestore' as const;

  private get db() {
    return firestore();
  }
  private tripRef(tripId: string) {
    return doc(this.db, 'trips', tripId);
  }
  private sub(tripId: string, name: 'items' | 'wishlist' | 'presence' | 'expenses') {
    return collection(this.db, 'trips', tripId, name);
  }

  // ---------------------------------------------------------------- Trips
  watchMyTrips(me: Me, cb: (trips: Trip[]) => void, onError?: ErrorHandler) {
    // Only trips where I am a member. The security rules reject any wider query.
    const q = query(collection(this.db, 'trips'), where('memberUids', 'array-contains', me.uid));
    return onQuerySnapshot(
      q,
      'trips',
      (snap) => cb(snap.docs.map(toTrip).sort((a, b) => b.updatedAt - a.updatedAt)),
      logError(onError),
    );
  }

  watchTrip(tripId: string, cb: (trip: Trip | null) => void, onError?: ErrorHandler) {
    return onDocSnapshot(this.tripRef(tripId), (s) => cb(s.exists() ? toTrip(s) : null), logError(onError));
  }

  async createTrip(me: Me, input: NewTripInput) {
    const ref = doc(collection(this.db, 'trips'));
    await setDoc(ref, {
      ...input,
      timeZone: input.timeZone ?? 'Asia/Seoul',
      headcount: null,
      managerUid: me.uid,
      editors: [],
      viewers: [],
      memberUids: [me.uid],
      members: { [me.uid]: { name: me.name, email: me.email, photoURL: me.photoURL, color: 0 } },
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return ref.id;
  }

  async updateTrip(tripId: string, patch: TripPatch) {
    await updateDoc(this.tripRef(tripId), { ...patch, updatedAt: serverTimestamp() });
  }

  async deleteTrip(trip: Trip) {
    const refs: DocumentReference[] = [];
    const items = await getDocs(this.sub(trip.id, 'items'));
    for (const it of items.docs) {
      const comments = await getDocs(collection(it.ref, 'comments'));
      comments.docs.forEach((c) => refs.push(c.ref));
      refs.push(it.ref);
    }
    (await getDocs(this.sub(trip.id, 'wishlist'))).docs.forEach((d) => refs.push(d.ref));
    (await getDocs(this.sub(trip.id, 'presence'))).docs.forEach((d) => refs.push(d.ref));
    (await getDocs(this.sub(trip.id, 'expenses'))).docs.forEach((d) => refs.push(d.ref));
    const invites = await getDocs(
      query(collection(this.db, 'invites'), where('tripId', '==', trip.id), where('managerUid', '==', trip.managerUid)),
    );
    invites.docs.forEach((d) => refs.push(d.ref));

    // Batches hold at most 500 writes.
    for (let i = 0; i < refs.length; i += 450) {
      const batch = writeBatch(this.db);
      refs.slice(i, i + 450).forEach((r) => batch.delete(r));
      await batch.commit();
    }
    await deleteDoc(this.tripRef(trip.id));
  }

  // ---------------------------------------------------------------- Items
  watchItems(tripId: string, cb: (items: Item[]) => void, onError?: ErrorHandler) {
    return onQuerySnapshot(this.sub(tripId, 'items'), `trips/${tripId}/items`, (snap) => cb(snap.docs.map(toItem)), logError(onError));
  }

  async addItem(me: Me, tripId: string, draft: ItemDraft) {
    const ref = doc(this.sub(tripId, 'items'));
    await setDoc(ref, { ...draft, commentCount: 0, updatedBy: me.uid, updatedAt: serverTimestamp() });
    return ref.id;
  }

  async updateItem(me: Me, tripId: string, itemId: string, patch: ItemPatch) {
    await updateDoc(doc(this.sub(tripId, 'items'), itemId), {
      ...patch,
      updatedBy: me.uid,
      updatedAt: serverTimestamp(),
    });
  }

  async deleteItem(tripId: string, itemId: string) {
    const itemRef = doc(this.sub(tripId, 'items'), itemId);
    const comments = await getDocs(collection(itemRef, 'comments'));
    const batch = writeBatch(this.db);
    comments.docs.slice(0, 450).forEach((c) => batch.delete(c.ref));
    batch.delete(itemRef);
    await batch.commit();
  }

  // ---------------------------------------------------------------- Wishlist
  watchWishlist(tripId: string, cb: (w: Wish[]) => void, onError?: ErrorHandler) {
    return onQuerySnapshot(
      this.sub(tripId, 'wishlist'),
      `trips/${tripId}/wishlist`,
      (snap) => cb(snap.docs.map(toWish).sort((a, b) => a.createdAt - b.createdAt)),
      logError(onError),
    );
  }

  async addWish(me: Me, tripId: string, draft: WishDraft) {
    await setDoc(doc(this.sub(tripId, 'wishlist')), {
      ...draft,
      voters: [me.uid],
      createdBy: me.uid,
      createdAt: serverTimestamp(),
    });
  }

  async toggleVote(me: Me, tripId: string, wish: Wish) {
    const voted = wish.voters.includes(me.uid);
    await updateDoc(doc(this.sub(tripId, 'wishlist'), wish.id), {
      voters: voted ? arrayRemove(me.uid) : arrayUnion(me.uid),
    });
  }

  async deleteWish(tripId: string, wishId: string) {
    await deleteDoc(doc(this.sub(tripId, 'wishlist'), wishId));
  }

  async promoteWish(me: Me, tripId: string, wish: Wish, draft: ItemDraft) {
    const batch = writeBatch(this.db);
    const itemRef = doc(this.sub(tripId, 'items'));
    batch.set(itemRef, { ...draft, commentCount: 0, updatedBy: me.uid, updatedAt: serverTimestamp() });
    batch.delete(doc(this.sub(tripId, 'wishlist'), wish.id));
    await batch.commit();
    return itemRef.id;
  }

  // ---------------------------------------------------------------- Personal expenses
  watchExpenses(tripId: string, cb: (e: Expense[]) => void, onError?: ErrorHandler) {
    return onQuerySnapshot(
      this.sub(tripId, 'expenses'),
      `trips/${tripId}/expenses`,
      (snap) => cb(snap.docs.map(toExpense).sort((a, b) => a.createdAt - b.createdAt)),
      logError(onError),
    );
  }

  async addExpense(me: Me, tripId: string, draft: ExpenseDraft) {
    await setDoc(doc(this.sub(tripId, 'expenses')), { ...draft, ownerUid: me.uid, createdAt: serverTimestamp() });
  }

  async updateExpense(tripId: string, id: string, patch: Partial<ExpenseDraft>) {
    await updateDoc(doc(this.sub(tripId, 'expenses'), id), patch);
  }

  async deleteExpense(tripId: string, id: string) {
    await deleteDoc(doc(this.sub(tripId, 'expenses'), id));
  }

  // ---------------------------------------------------------------- Comments
  watchComments(tripId: string, itemId: string, cb: (c: Comment[]) => void, onError?: ErrorHandler) {
    const q = query(
      collection(this.db, 'trips', tripId, 'items', itemId, 'comments'),
      orderBy('createdAt', 'asc'),
      limit(100),
    );
    return onQuerySnapshot(q, `trips/${tripId}/items/${itemId}/comments`, (snap) => cb(snap.docs.map(toComment)), logError(onError));
  }

  async addComment(me: Me, tripId: string, itemId: string, text: string) {
    const itemRef = doc(this.sub(tripId, 'items'), itemId);
    const batch = writeBatch(this.db);
    batch.set(doc(collection(itemRef, 'comments')), {
      authorUid: me.uid,
      authorName: me.name,
      text,
      createdAt: serverTimestamp(),
    });
    batch.update(itemRef, { commentCount: increment(1) });
    await batch.commit();
  }

  // ---------------------------------------------------------------- Invites & members
  watchMyInvites(me: Me, cb: (i: Invite[]) => void, onError?: ErrorHandler) {
    const q = query(
      collection(this.db, 'invites'),
      where('email', '==', me.email),
      where('status', '==', 'pending'),
    );
    return onQuerySnapshot(q, 'invites', (snap) => cb(snap.docs.map(toInvite)), logError(onError));
  }

  watchTripInvites(me: Me, tripId: string, cb: (i: Invite[]) => void, onError?: ErrorHandler) {
    // Only the manager may list a trip's invites; `managerUid` on the invite lets the rules prove it.
    const q = query(
      collection(this.db, 'invites'),
      where('tripId', '==', tripId),
      where('managerUid', '==', me.uid),
      where('status', '==', 'pending'),
    );
    return onQuerySnapshot(q, 'invites', (snap) => cb(snap.docs.map(toInvite)), logError(onError));
  }

  async inviteMember(me: Me, trip: Trip, email: string, role: InviteRole) {
    const clean = email.trim().toLowerCase();
    const id = makeInviteId(trip.id, clean);
    const invite = {
      tripId: trip.id,
      tripTitle: trip.title,
      tripEmoji: trip.emoji,
      email: clean,
      role,
      managerUid: trip.managerUid,
      invitedByUid: me.uid,
      invitedByName: me.name,
      status: 'pending',
      createdAt: serverTimestamp(),
    };
    await setDoc(doc(this.db, 'invites', id), invite);
    return { ...invite, id, status: 'pending', createdAt: Date.now() } as Invite;
  }

  async revokeInvite(inviteId: string) {
    await deleteDoc(doc(this.db, 'invites', inviteId));
  }

  async acceptInvite(me: Me, invite: Invite) {
    // Rules allow a pending invitee to read the trip once, to pick a free color.
    const tripSnap = await getDoc(this.tripRef(invite.tripId));
    if (!tripSnap.exists()) throw new Error('여행이 삭제되었습니다.');
    const trip = toTrip(tripSnap);
    const batch = writeBatch(this.db);
    batch.update(this.tripRef(invite.tripId), {
      memberUids: arrayUnion(me.uid),
      [invite.role === 'editor' ? 'editors' : 'viewers']: arrayUnion(me.uid),
      [`members.${me.uid}`]: { name: me.name, email: me.email, photoURL: me.photoURL, color: nextColor(trip.members) },
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(this.db, 'invites', invite.id), { status: 'accepted', acceptedUid: me.uid });
    await batch.commit();
  }

  async declineInvite(invite: Invite) {
    await updateDoc(doc(this.db, 'invites', invite.id), { status: 'declined' });
  }

  async setMemberRole(trip: Trip, uid: string, role: InviteRole) {
    if (uid === trip.managerUid) throw new Error('Manager의 역할은 여기서 바꿀 수 없습니다. Manager 넘기기를 사용하세요.');
    await updateDoc(this.tripRef(trip.id), {
      editors: role === 'editor' ? arrayUnion(uid) : arrayRemove(uid),
      viewers: role === 'viewer' ? arrayUnion(uid) : arrayRemove(uid),
      updatedAt: serverTimestamp(),
    });
  }

  async removeMember(trip: Trip, uid: string) {
    if (uid === trip.managerUid) throw new Error('Manager는 내보낼 수 없습니다.');
    await updateDoc(this.tripRef(trip.id), {
      memberUids: arrayRemove(uid),
      editors: arrayRemove(uid),
      viewers: arrayRemove(uid),
      [`members.${uid}`]: deleteField(),
      updatedAt: serverTimestamp(),
    });
  }

  async transferManager(trip: Trip, newManagerUid: string) {
    if (!trip.memberUids.includes(newManagerUid)) throw new Error('멤버에게만 넘길 수 있습니다.');
    const old = trip.managerUid;
    const batch = writeBatch(this.db);
    batch.update(this.tripRef(trip.id), {
      managerUid: newManagerUid,
      editors: [...trip.editors.filter((u) => u !== newManagerUid), old],
      viewers: trip.viewers.filter((u) => u !== newManagerUid),
      updatedAt: serverTimestamp(),
    });
    // Pending invites follow the manager so the new manager can see and revoke them.
    const pending = await getDocs(
      query(collection(this.db, 'invites'), where('tripId', '==', trip.id), where('managerUid', '==', old)),
    );
    pending.docs.forEach((d) => batch.update(d.ref, { managerUid: newManagerUid }));
    await batch.commit();
  }

  async leaveTrip(me: Me, trip: Trip) {
    if (me.uid === trip.managerUid) throw new Error('Manager는 나가기 전에 다른 멤버에게 Manager를 넘겨야 합니다.');
    await deleteDoc(doc(this.sub(trip.id, 'presence'), me.uid)).catch(() => undefined);
    await updateDoc(this.tripRef(trip.id), {
      memberUids: arrayRemove(me.uid),
      editors: arrayRemove(me.uid),
      viewers: arrayRemove(me.uid),
      [`members.${me.uid}`]: deleteField(),
      updatedAt: serverTimestamp(),
    });
  }

  // ---------------------------------------------------------------- Presence
  watchPresence(tripId: string, cb: (p: Presence[]) => void, onError?: ErrorHandler) {
    return onQuerySnapshot(this.sub(tripId, 'presence'), `trips/${tripId}/presence`, (snap) => cb(snap.docs.map(toPresence)), logError(onError));
  }

  async setPresence(me: Me, trip: Trip, editingItemId: string | null) {
    await setDoc(doc(this.sub(trip.id, 'presence'), me.uid), {
      name: me.name,
      color: trip.members[me.uid]?.color ?? 0,
      editingItemId,
      lastSeen: serverTimestamp(),
    });
  }

  async clearPresence(me: Me, tripId: string) {
    await deleteDoc(doc(this.sub(tripId, 'presence'), me.uid));
  }

  // ---------------------------------------------------------------- Access approval
  private configRef() {
    return doc(this.db, 'config', 'app');
  }
  private accountRef(uid: string) {
    return doc(this.db, 'users', uid);
  }

  watchAppConfig(cb: (c: AppConfig | null) => void, onError?: ErrorHandler) {
    return onDocSnapshot(
      this.configRef(),
      (s) => {
        if (!s.exists()) return cb(null);
        const d = data(s);
        cb({ ownerUid: d.ownerUid, autoApproveInvited: d.autoApproveInvited ?? true });
      },
      logError(onError),
    );
  }

  async claimOwner(me: Me) {
    const batch = writeBatch(this.db);
    batch.set(this.configRef(), { ownerUid: me.uid, autoApproveInvited: true, createdAt: serverTimestamp() });
    batch.set(this.accountRef(me.uid), this.accountDoc(me, 'approved', null));
    await batch.commit();
  }

  async setAutoApprove(on: boolean) {
    await updateDoc(this.configRef(), { autoApproveInvited: on });
  }

  watchMyAccount(me: Me, cb: (a: UserAccount | null) => void, onError?: ErrorHandler) {
    return onDocSnapshot(this.accountRef(me.uid), (s) => cb(s.exists() ? toAccount(s) : null), logError(onError));
  }

  private accountDoc(me: Me, status: AccountStatus, viaInvite: string | null) {
    return {
      email: me.email,
      name: me.name,
      photoURL: me.photoURL,
      status,
      viaInvite,
      requestedAt: serverTimestamp(),
      decidedAt: status === 'pending' ? null : serverTimestamp(),
    };
  }

  private async pendingInviteTrip(me: Me): Promise<string | null> {
    const snap = await getDocs(
      query(collection(this.db, 'invites'), where('email', '==', me.email), where('status', '==', 'pending'), limit(1)),
    );
    return snap.docs[0]?.data().tripId ?? null;
  }

  async requestAccess(me: Me, config: AppConfig) {
    if (config.ownerUid === me.uid) {
      await setDoc(this.accountRef(me.uid), this.accountDoc(me, 'approved', null));
      return;
    }
    const tripId = config.autoApproveInvited ? await this.pendingInviteTrip(me) : null;
    await setDoc(this.accountRef(me.uid), this.accountDoc(me, tripId ? 'approved' : 'pending', tripId));
  }

  async approveViaInvite(me: Me, config: AppConfig) {
    if (!config.autoApproveInvited) return false;
    const tripId = await this.pendingInviteTrip(me);
    if (!tripId) return false;
    await updateDoc(this.accountRef(me.uid), { status: 'approved', viaInvite: tripId, decidedAt: serverTimestamp() });
    return true;
  }

  watchAccounts(cb: (a: UserAccount[]) => void, onError?: ErrorHandler) {
    return onQuerySnapshot(
      collection(this.db, 'users'),
      'users',
      (snap) => cb(snap.docs.map(toAccount).sort((a, b) => b.requestedAt - a.requestedAt)),
      logError(onError),
    );
  }

  async setAccountStatus(uid: string, status: AccountStatus) {
    await updateDoc(this.accountRef(uid), { status, decidedAt: serverTimestamp() });
  }

  watchAllTrips(cb: (trips: Trip[]) => void, onError?: ErrorHandler) {
    return onQuerySnapshot(
      collection(this.db, 'trips'),
      'trips',
      (snap) => cb(snap.docs.map(toTrip).sort((a, b) => b.updatedAt - a.updatedAt)),
      logError(onError),
    );
  }

  /** App admin (root): removes the trip and everything under it, like deleteTrip, for any trip. */
  async adminDeleteTrip(trip: Trip) {
    const refs: DocumentReference[] = [];
    const items = await getDocs(this.sub(trip.id, 'items'));
    for (const it of items.docs) {
      (await getDocs(collection(it.ref, 'comments'))).docs.forEach((c) => refs.push(c.ref));
      refs.push(it.ref);
    }
    (await getDocs(this.sub(trip.id, 'wishlist'))).docs.forEach((d) => refs.push(d.ref));
    (await getDocs(this.sub(trip.id, 'presence'))).docs.forEach((d) => refs.push(d.ref));
    (await getDocs(this.sub(trip.id, 'expenses'))).docs.forEach((d) => refs.push(d.ref));
    (await getDocs(query(collection(this.db, 'invites'), where('tripId', '==', trip.id)))).docs.forEach((d) =>
      refs.push(d.ref),
    );
    for (let i = 0; i < refs.length; i += 450) {
      const batch = writeBatch(this.db);
      refs.slice(i, i + 450).forEach((r) => batch.delete(r));
      await batch.commit();
    }
    await deleteDoc(this.tripRef(trip.id));
  }

  // ---------------------------------------------------------------- Usage (shared daily estimate)
  watchUsage(cb: (u: UsageDay | null) => void, onError?: ErrorHandler) {
    const day = quotaDay();
    return onDocSnapshot(
      doc(this.db, 'usage', day),
      (s) => {
        if (!s.exists()) return cb(null);
        const d = data(s);
        cb({ day, reads: d.reads ?? 0, writes: d.writes ?? 0, deletes: d.deletes ?? 0, updatedAt: millis(d.updatedAt) });
      },
      logError(onError),
    );
  }

  /** Unmetered on purpose: the meter already counts its own flush as one write. */
  async addUsage(day: string, delta: UsageCounts) {
    await rawSetDoc(
      doc(this.db, 'usage', day),
      {
        reads: increment(delta.reads),
        writes: increment(delta.writes),
        deletes: increment(delta.deletes),
        updatedAt: serverTimestamp(),
      },
      { merge: true },
    );
  }
}
