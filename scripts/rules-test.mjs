// Security-rules test against the local Firestore emulator. Mirrors the writes the app makes.
// Run:  npm run test:rules
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment } from '@firebase/rules-unit-testing';
import {
  arrayUnion,
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocs,
  increment,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';

const env = await initializeTestEnvironment({
  projectId: 'demo-triplog',
  firestore: { rules: readFileSync('firestore.rules', 'utf8'), host: '127.0.0.1', port: 9180 },
});

let failed = 0;
async function step(name, fn, expect = 'allow') {
  try {
    await fn();
    if (expect === 'deny') {
      failed++;
      console.log(`  ✗ ${name}  (expected DENY, was allowed)`);
    } else console.log(`  ✓ ${name}`);
  } catch (e) {
    if (expect === 'deny' && /permission|PERMISSION_DENIED/i.test(String(e))) console.log(`  ✓ ${name}  (denied as expected)`);
    else {
      failed++;
      console.log(`  ✗ ${name}  → ${e.message?.split('\n')[0]}`);
    }
  }
}

const OWNER = { uid: 'owner', email: 'owner@example.com', name: 'Owner' };
const FRIEND = { uid: 'friend', email: 'friend@example.com', name: 'Friend' };
const STRANGER = { uid: 'stranger', email: 'stranger@example.com', name: 'Stranger' };
const ctx = (u) => env.authenticatedContext(u.uid, { email: u.email, email_verified: true }).firestore();
const accountDoc = (u, status, viaInvite = null) => ({
  email: u.email,
  name: u.name,
  photoURL: null,
  status,
  viaInvite,
  requestedAt: serverTimestamp(),
  decidedAt: status === 'pending' ? null : serverTimestamp(),
});

const o = ctx(OWNER);
const f = ctx(FRIEND);
const s = ctx(STRANGER);
const day = '2026-12-01';

console.log('Owner setup');
await step('owner reads config (none yet)', () => getDoc(doc(o, 'config', 'app')));
await step('owner claims (config + approved account in one batch)', async () => {
  const b = writeBatch(o);
  b.set(doc(o, 'config', 'app'), { ownerUid: OWNER.uid, autoApproveInvited: true, createdAt: serverTimestamp() });
  b.set(doc(o, 'users', OWNER.uid), accountDoc(OWNER, 'approved'));
  await b.commit();
});
await step('stranger cannot claim again', () =>
  setDoc(doc(s, 'config', 'app'), { ownerUid: STRANGER.uid, autoApproveInvited: true, createdAt: serverTimestamp() }), 'deny');

console.log('Owner home + trip');
await step('owner lists my trips', () => getDocs(query(collection(o, 'trips'), where('memberUids', 'array-contains', OWNER.uid))));
await step('owner lists my invites', () =>
  getDocs(query(collection(o, 'invites'), where('email', '==', OWNER.email), where('status', '==', 'pending'))));
const tripRef = doc(collection(o, 'trips'));
const tripId = tripRef.id;
await step('owner creates trip', () =>
  setDoc(tripRef, {
    title: '테스트',
    emoji: '✈️',
    startDate: '2026-12-30',
    endDate: '2027-01-02',
    timezoneNote: '',
    headcount: null,
    managerUid: OWNER.uid,
    editors: [],
    viewers: [],
    memberUids: [OWNER.uid],
    members: { [OWNER.uid]: { name: OWNER.name, email: OWNER.email, photoURL: null, color: 0 } },
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  }));
await step('owner reads trip', () => getDoc(doc(o, 'trips', tripId)));
await step('owner lists items', () => getDocs(collection(o, 'trips', tripId, 'items')));
await step('owner lists wishlist', () => getDocs(collection(o, 'trips', tripId, 'wishlist')));
await step('owner lists presence', () => getDocs(collection(o, 'trips', tripId, 'presence')));
await step('owner sets presence', () =>
  setDoc(doc(o, 'trips', tripId, 'presence', OWNER.uid), { name: OWNER.name, color: 0, editingItemId: null, lastSeen: serverTimestamp() }));
const itemRef = doc(collection(o, 'trips', tripId, 'items'));
await step('owner adds item', () =>
  setDoc(itemRef, {
    date: '2026-12-30', order: 1000, start: '15:00', end: '16:30', category: 'spot', title: '새 일정', memo: '',
    status: '검토중', cost: 0, assigneeUid: OWNER.uid, mapPos: null, commentCount: 0, updatedBy: OWNER.uid, updatedAt: serverTimestamp(),
  }));
await step('owner sets item address + map place', () =>
  updateDoc(itemRef, { address: '센소지 도쿄', place: { lat: 35.7148, lng: 139.7967, label: '센소지, 도쿄' }, updatedBy: OWNER.uid, updatedAt: serverTimestamp() }));
await step('bad place is rejected', () =>
  updateDoc(itemRef, { place: { lat: 999, lng: 0, label: 'x' }, updatedBy: OWNER.uid, updatedAt: serverTimestamp() }), 'deny');
await step('owner cancels item with a reason', () =>
  updateDoc(itemRef, { cancelled: true, cancelReason: '현지 휴무', updatedBy: OWNER.uid, updatedAt: serverTimestamp() }));
await step('bad cancel flag is rejected', () =>
  updateDoc(itemRef, { cancelled: 'yes', updatedBy: OWNER.uid, updatedAt: serverTimestamp() }), 'deny');
await step('owner restores cancelled item', () =>
  updateDoc(itemRef, { cancelled: false, updatedBy: OWNER.uid, updatedAt: serverTimestamp() }));
await step('owner clears place', () => updateDoc(itemRef, { place: null, updatedBy: OWNER.uid, updatedAt: serverTimestamp() }));
await step('owner edits item', () => updateDoc(itemRef, { title: '수정', cost: 12000, updatedBy: OWNER.uid, updatedAt: serverTimestamp() }));
await step('owner comments', async () => {
  const b = writeBatch(o);
  b.set(doc(collection(itemRef, 'comments')), { authorUid: OWNER.uid, authorName: OWNER.name, text: 'hi', createdAt: serverTimestamp() });
  b.update(itemRef, { commentCount: increment(1) });
  await b.commit();
});
await step('owner sets trip time zone', () => updateDoc(doc(o, 'trips', tripId), { timeZone: 'Asia/Tokyo', updatedAt: serverTimestamp() }));
await step('owner updates trip title', () => updateDoc(doc(o, 'trips', tripId), { title: '새 제목', updatedAt: serverTimestamp() }));
await step('owner flushes usage', () =>
  setDoc(doc(o, 'usage', day), { reads: increment(10), writes: increment(3), deletes: increment(0), updatedAt: serverTimestamp() }, { merge: true }));
await step('owner flushes usage again', () =>
  setDoc(doc(o, 'usage', day), { reads: increment(5), writes: increment(1), deletes: increment(0), updatedAt: serverTimestamp() }, { merge: true }));
await step('owner reads usage', () => getDoc(doc(o, 'usage', day)));

console.log('Stranger (not approved)');
await step('stranger requests access (pending)', () => setDoc(doc(s, 'users', STRANGER.uid), accountDoc(STRANGER, 'pending')));
await step('stranger cannot self-approve', () => updateDoc(doc(s, 'users', STRANGER.uid), { status: 'approved', decidedAt: serverTimestamp() }), 'deny');
await step('stranger cannot list trips', () => getDocs(query(collection(s, 'trips'), where('memberUids', 'array-contains', STRANGER.uid))), 'deny');
await step('stranger cannot create trip', () => setDoc(doc(collection(s, 'trips')), { title: 'x' }), 'deny');
await step('stranger cannot write usage', () =>
  setDoc(doc(s, 'usage', day), { reads: increment(1), writes: increment(0), deletes: increment(0), updatedAt: serverTimestamp() }, { merge: true }), 'deny');
await step('owner lists accounts', () => getDocs(collection(o, 'users')));
await step('owner blocks stranger', () => updateDoc(doc(o, 'users', STRANGER.uid), { status: 'blocked', decidedAt: serverTimestamp() }));

console.log('Friend via invite (auto-approve)');
const inviteId = `${tripId}_${FRIEND.email}`;
await step('owner invites friend', () =>
  setDoc(doc(o, 'invites', inviteId), {
    tripId, tripTitle: '새 제목', tripEmoji: '✈️', email: FRIEND.email, role: 'editor', managerUid: OWNER.uid,
    invitedByUid: OWNER.uid, invitedByName: OWNER.name, status: 'pending', createdAt: serverTimestamp(),
  }));
await step('owner lists trip invites', () =>
  getDocs(query(collection(o, 'invites'), where('tripId', '==', tripId), where('managerUid', '==', OWNER.uid), where('status', '==', 'pending'))));
await step('friend (no account) sees own invites', () =>
  getDocs(query(collection(f, 'invites'), where('email', '==', FRIEND.email), where('status', '==', 'pending'))));
await step('friend auto-approved via invite', () => setDoc(doc(f, 'users', FRIEND.uid), accountDoc(FRIEND, 'approved', tripId)));
await step('friend reads trip before joining (pending invite)', () => getDoc(doc(f, 'trips', tripId)));
await step('friend accepts invite', async () => {
  const b = writeBatch(f);
  b.update(doc(f, 'trips', tripId), {
    memberUids: arrayUnion(FRIEND.uid),
    editors: arrayUnion(FRIEND.uid),
    [`members.${FRIEND.uid}`]: { name: FRIEND.name, email: FRIEND.email, photoURL: null, color: 1 },
    updatedAt: serverTimestamp(),
  });
  b.update(doc(f, 'invites', inviteId), { status: 'accepted', acceptedUid: FRIEND.uid });
  await b.commit();
});
await step('friend edits item', () => updateDoc(doc(f, 'trips', tripId, 'items', itemRef.id), { memo: 'by friend', updatedBy: FRIEND.uid, updatedAt: serverTimestamp() }));
await step('friend cannot delete trip', () => deleteDoc(doc(f, 'trips', tripId)), 'deny');

console.log('Pre-payments and personal expenses');
await step('owner adds pre-paid item for some members', () =>
  setDoc(doc(collection(o, 'trips', tripId, 'items')), {
    date: null, order: 1, start: '', end: '', category: 'move', title: '항공권', memo: '', status: '예약완료',
    cost: 900000, assigneeUid: OWNER.uid, mapPos: null, address: '', place: null, cancelled: false, cancelReason: '',
    prepaid: true, participants: [OWNER.uid, FRIEND.uid], commentCount: 0, updatedBy: OWNER.uid, updatedAt: serverTimestamp(),
  }));
const exRef = doc(collection(f, 'trips', tripId, 'expenses'));
await step('friend adds own personal expense', () =>
  setDoc(exRef, { ownerUid: FRIEND.uid, title: '기념품', amount: 12000, date: null, memo: '', createdAt: serverTimestamp() }));
await step('owner (member) can read all expenses', () => getDocs(collection(o, 'trips', tripId, 'expenses')));
await step('owner cannot add an expense as friend', () =>
  setDoc(doc(collection(o, 'trips', tripId, 'expenses')), { ownerUid: FRIEND.uid, title: 'x', amount: 1, date: null, memo: '', createdAt: serverTimestamp() }), 'deny');
await step('owner cannot edit the expense of friend', () => updateDoc(doc(o, 'trips', tripId, 'expenses', exRef.id), { amount: 1 }), 'deny');
await step('friend edits own expense', () => updateDoc(exRef, { amount: 15000 }));
await step('negative amount is rejected', () => updateDoc(exRef, { amount: -5 }), 'deny');
await step('stranger cannot read expenses', () => getDocs(collection(s, 'trips', tripId, 'expenses')), 'deny');

console.log('Manager deletes trip');
await step('owner deletes comments + item + presence + trip', async () => {
  const b = writeBatch(o);
  for (const c of (await getDocs(collection(o, 'trips', tripId, 'items', itemRef.id, 'comments'))).docs) b.delete(c.ref);
  b.delete(doc(o, 'trips', tripId, 'items', itemRef.id));
  for (const p of (await getDocs(collection(o, 'trips', tripId, 'presence'))).docs) b.delete(p.ref);
  for (const x of (await getDocs(collection(o, 'trips', tripId, 'expenses'))).docs) b.delete(x.ref);
  for (const x of (await getDocs(collection(o, 'trips', tripId, 'items'))).docs) b.delete(x.ref);
  await b.commit();
  await deleteDoc(doc(o, 'trips', tripId));
});

console.log('Friend is Manager of their own trip, invites the app owner as Editor');
const t2 = doc(collection(f, 'trips'));
await step('friend creates own trip (becomes Manager)', () =>
  setDoc(t2, {
    title: '친구 여행', emoji: '🏖️', startDate: '2027-02-01', endDate: '2027-02-03', timezoneNote: '', headcount: null,
    managerUid: FRIEND.uid, editors: [], viewers: [], memberUids: [FRIEND.uid],
    members: { [FRIEND.uid]: { name: FRIEND.name, email: FRIEND.email, photoURL: null, color: 0 } },
    createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
  }));
const inv2 = `${t2.id}_${OWNER.email}`;
await step('friend invites owner as Editor', () =>
  setDoc(doc(f, 'invites', inv2), {
    tripId: t2.id, tripTitle: '친구 여행', tripEmoji: '🏖️', email: OWNER.email, role: 'editor', managerUid: FRIEND.uid,
    invitedByUid: FRIEND.uid, invitedByName: FRIEND.name, status: 'pending', createdAt: serverTimestamp(),
  }));
await step('owner cannot read friend trip before accepting... except via pending invite', () => getDoc(doc(o, 'trips', t2.id)));
await step('owner accepts as Editor', async () => {
  const b = writeBatch(o);
  b.update(doc(o, 'trips', t2.id), {
    memberUids: arrayUnion(OWNER.uid),
    editors: arrayUnion(OWNER.uid),
    [`members.${OWNER.uid}`]: { name: OWNER.name, email: OWNER.email, photoURL: null, color: 1 },
    updatedAt: serverTimestamp(),
  });
  b.update(doc(o, 'invites', inv2), { status: 'accepted', acceptedUid: OWNER.uid });
  await b.commit();
});
await step('owner (Editor) cannot change roles in friend trip', () =>
  updateDoc(doc(o, 'trips', t2.id), { managerUid: OWNER.uid, editors: [FRIEND.uid], updatedAt: serverTimestamp() }), 'deny');
// (The owner is the app admin, who may delete any trip — tested separately below.)
await step('Editor changes trip time zone', () => updateDoc(doc(o, 'trips', t2.id), { timeZone: 'Europe/Paris', updatedAt: serverTimestamp() }));
await step('owner (Editor) edits friend trip title', () => updateDoc(doc(o, 'trips', t2.id), { title: '같이 수정', updatedAt: serverTimestamp() }));

console.log('Role separation: app admin vs trip Manager');
await step('Editor (app admin) cannot invite to friend trip', () =>
  setDoc(doc(o, 'invites', `${t2.id}_someone@example.com`), {
    tripId: t2.id, tripTitle: 'x', tripEmoji: 'x', email: 'someone@example.com', role: 'viewer', managerUid: OWNER.uid,
    invitedByUid: OWNER.uid, invitedByName: OWNER.name, status: 'pending', createdAt: serverTimestamp(),
  }), 'deny');
await step('Editor (app admin) cannot remove the Manager', () =>
  updateDoc(doc(o, 'trips', t2.id), { memberUids: [OWNER.uid], updatedAt: serverTimestamp() }), 'deny');
await step('stranger (blocked) cannot read friend trip', () => getDoc(doc(s, 'trips', t2.id)), 'deny');
await step('Manager (friend) removes the app admin from their trip', () =>
  updateDoc(doc(f, 'trips', t2.id), {
    memberUids: [FRIEND.uid], editors: [], [`members.${OWNER.uid}`]: deleteField(), updatedAt: serverTimestamp(),
  }));
await step('removed app admin can no longer edit that trip', () => updateDoc(doc(o, 'trips', t2.id), { title: 'x', updatedAt: serverTimestamp() }), 'deny');

console.log('App admin (root) deletes any trip completely, but cannot invite or edit');
const t4 = doc(collection(f, 'trips'));
await step('friend creates trip 4 (admin not a member)', () =>
  setDoc(t4, {
    title: 't4', emoji: '✈️', startDate: '2027-04-01', endDate: '2027-04-02', timezoneNote: '', headcount: null,
    managerUid: FRIEND.uid, editors: [], viewers: [], memberUids: [FRIEND.uid],
    members: { [FRIEND.uid]: { name: FRIEND.name, email: FRIEND.email, photoURL: null, color: 0 } },
    createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
  }));
await step('friend adds item to trip 4', () =>
  setDoc(doc(collection(f, 'trips', t4.id, 'items')), {
    date: '2027-04-01', order: 1, start: '10:00', end: '11:00', category: 'spot', title: 'secret', memo: '', status: '검토중',
    cost: 0, assigneeUid: null, mapPos: null, commentCount: 0, updatedBy: FRIEND.uid, updatedAt: serverTimestamp(),
  }));
await step('admin lists all trips', () => getDocs(collection(o, 'trips')));
await step('admin can read trip 4 schedule (to delete it)', () => getDocs(collection(o, 'trips', t4.id, 'items')));
await step('admin cannot invite to trip 4', () =>
  setDoc(doc(o, 'invites', `${t4.id}_x@example.com`), {
    tripId: t4.id, tripTitle: 't4', tripEmoji: 'x', email: 'x@example.com', role: 'viewer', managerUid: OWNER.uid,
    invitedByUid: OWNER.uid, invitedByName: OWNER.name, status: 'pending', createdAt: serverTimestamp(),
  }), 'deny');
await step('admin cannot edit trip 4', () => updateDoc(doc(o, 'trips', t4.id), { title: 'hacked', updatedAt: serverTimestamp() }), 'deny');
await step('friend invites someone to trip 4', () =>
  setDoc(doc(f, 'invites', `${t4.id}_y@example.com`), {
    tripId: t4.id, tripTitle: 't4', tripEmoji: 'x', email: 'y@example.com', role: 'viewer', managerUid: FRIEND.uid,
    invitedByUid: FRIEND.uid, invitedByName: FRIEND.name, status: 'pending', createdAt: serverTimestamp(),
  }));
await step('admin deletes trip 4 completely (items, invites, trip)', async () => {
  const b = writeBatch(o);
  for (const d of (await getDocs(collection(o, 'trips', t4.id, 'items'))).docs) b.delete(d.ref);
  for (const d of (await getDocs(query(collection(o, 'invites'), where('tripId', '==', t4.id)))).docs) b.delete(d.ref);
  b.delete(doc(o, 'trips', t4.id));
  await b.commit();
});
await step('non-admin, non-manager cannot list all trips', () => getDocs(collection(f, 'trips')), 'deny');
await step('non-admin cannot read a trip schedule they are not in', () => getDocs(collection(f, 'trips', tripRef.id, 'items')), 'deny');

console.log('Late invite: signed in first (pending), invited afterwards');
const LATE = { uid: 'late', email: 'late@example.com', name: 'Late' };
const l = ctx(LATE);
await step('late user requests access (pending)', () => setDoc(doc(l, 'users', LATE.uid), accountDoc(LATE, 'pending')));
const t3 = doc(collection(o, 'trips'));
await step('owner creates trip 3', () =>
  setDoc(t3, {
    title: 't3', emoji: '✈️', startDate: '2027-03-01', endDate: '2027-03-02', timezoneNote: '', headcount: null,
    managerUid: OWNER.uid, editors: [], viewers: [], memberUids: [OWNER.uid],
    members: { [OWNER.uid]: { name: OWNER.name, email: OWNER.email, photoURL: null, color: 0 } },
    createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
  }));
await step('owner invites late user', () =>
  setDoc(doc(o, 'invites', `${t3.id}_${LATE.email}`), {
    tripId: t3.id, tripTitle: 't3', tripEmoji: '✈️', email: LATE.email, role: 'editor', managerUid: OWNER.uid,
    invitedByUid: OWNER.uid, invitedByName: OWNER.name, status: 'pending', createdAt: serverTimestamp(),
  }));
await step('late user sees invite while pending', () =>
  getDocs(query(collection(l, 'invites'), where('email', '==', LATE.email), where('status', '==', 'pending'))));
await step('late user approves self via invite', () =>
  updateDoc(doc(l, 'users', LATE.uid), { status: 'approved', viaInvite: t3.id, decidedAt: serverTimestamp() }));

await env.cleanup();
console.log(failed ? `\n${failed} FAILED` : '\nALL PASSED');
process.exit(failed ? 1 : 0);
