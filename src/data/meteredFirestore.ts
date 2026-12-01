/**
 * Thin wrappers around the Firestore SDK calls TripLog uses, so every billable operation is
 * counted by the usage meter (see lib/usage.ts). The repo imports these instead of the SDK.
 */
import {
  deleteDoc as fbDeleteDoc,
  getDoc as fbGetDoc,
  getDocs as fbGetDocs,
  onSnapshot as fbOnSnapshot,
  setDoc as fbSetDoc,
  updateDoc as fbUpdateDoc,
  writeBatch as fbWriteBatch,
  type DocumentData,
  type DocumentReference,
  type DocumentSnapshot,
  type Firestore,
  type FirestoreError,
  type Query,
  type QuerySnapshot,
  type SetOptions,
  type UpdateData,
} from 'firebase/firestore';
import { usage } from '../lib/usage';

/**
 * Estimated reads done by the security rules themselves:
 *  +1 for the approval check (users/{me}) on all trip/invite/usage data,
 *  +1 for the trip membership check on sub-collections and invites.
 */
const ruleReads = (path: string) => {
  if (path.startsWith('users') || path.startsWith('config')) return 0;
  return 1 + (path.split('/').length > 2 || path.startsWith('invites') ? 1 : 0);
};

export function onQuerySnapshot(
  q: Query<DocumentData>,
  path: string,
  next: (snap: QuerySnapshot<DocumentData>) => void,
  error: (e: FirestoreError) => void,
) {
  let first = true;
  return fbOnSnapshot(
    q,
    { includeMetadataChanges: false },
    (snap) => {
      if (!snap.metadata.fromCache) {
        if (first) {
          usage.read(Math.max(1, snap.size) + ruleReads(path));
          first = false;
        } else {
          usage.read(snap.docChanges().filter((c) => c.type !== 'removed').length);
        }
      }
      next(snap);
    },
    error,
  );
}

export function onDocSnapshot(
  ref: DocumentReference<DocumentData>,
  next: (snap: DocumentSnapshot<DocumentData>) => void,
  error: (e: FirestoreError) => void,
) {
  return fbOnSnapshot(
    ref,
    (snap) => {
      if (!snap.metadata.fromCache) usage.read(1);
      next(snap);
    },
    error,
  );
}

export async function getDocs(q: Query<DocumentData>) {
  const snap = await fbGetDocs(q);
  if (!snap.metadata.fromCache) usage.read(Math.max(1, snap.size));
  return snap;
}

export async function getDoc(ref: DocumentReference<DocumentData>) {
  const snap = await fbGetDoc(ref);
  if (!snap.metadata.fromCache) usage.read(1);
  return snap;
}

export async function setDoc(ref: DocumentReference<DocumentData>, data: DocumentData, options?: SetOptions) {
  await (options ? fbSetDoc(ref, data, options) : fbSetDoc(ref, data));
  usage.write(1);
  usage.read(ruleReads(ref.path));
}

export async function updateDoc(ref: DocumentReference<DocumentData>, data: UpdateData<DocumentData>) {
  await fbUpdateDoc(ref, data);
  usage.write(1);
  usage.read(ruleReads(ref.path));
}

export async function deleteDoc(ref: DocumentReference<DocumentData>) {
  await fbDeleteDoc(ref);
  usage.remove(1);
  usage.read(ruleReads(ref.path));
}

/** A write batch that reports its writes/deletes once it commits. */
export function writeBatch(db: Firestore) {
  const b = fbWriteBatch(db);
  let writes = 0;
  let deletes = 0;
  let rules = 0;
  const wrapper = {
    set(ref: DocumentReference<DocumentData>, data: DocumentData) {
      b.set(ref, data);
      writes++;
      rules += ruleReads(ref.path);
      return wrapper;
    },
    update(ref: DocumentReference<DocumentData>, data: UpdateData<DocumentData>) {
      b.update(ref, data);
      writes++;
      rules += ruleReads(ref.path);
      return wrapper;
    },
    delete(ref: DocumentReference<DocumentData>) {
      b.delete(ref);
      deletes++;
      rules += ruleReads(ref.path);
      return wrapper;
    },
    async commit() {
      await b.commit();
      usage.write(writes);
      usage.remove(deletes);
      // Rule reads of the same document within one batch are billed once; cap the estimate.
      usage.read(Math.min(rules, 3));
    },
  };
  return wrapper;
}
