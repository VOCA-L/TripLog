import type { UsageCounts, UsageDay } from '../lib/usage';
import type {
  Expense,
  AccountStatus,
  AppConfig,
  UserAccount,
  Comment,
  Invite,
  InviteRole,
  Item,
  Me,
  Presence,
  Trip,
  Wish,
} from './types';

export type Unsubscribe = () => void;
export type ErrorHandler = (err: Error) => void;

export interface NewTripInput {
  title: string;
  emoji: string;
  startDate: string;
  endDate: string;
  timezoneNote: string;
  timeZone?: string;
}

export type TripPatch = Partial<
  Pick<Trip, 'title' | 'emoji' | 'startDate' | 'endDate' | 'timezoneNote' | 'headcount' | 'timeZone'>
>;

export type ItemDraft = Omit<Item, 'id' | 'updatedAt' | 'updatedBy' | 'commentCount'>;
export type ItemPatch = Partial<Omit<Item, 'id' | 'updatedAt' | 'updatedBy' | 'commentCount'>>;
export type WishDraft = Pick<Wish, 'title' | 'category' | 'cost'>;
export type ExpenseDraft = Pick<Expense, 'title' | 'amount' | 'date' | 'memo'>;

/**
 * Everything the UI needs from storage. Two implementations:
 *  - FirestoreRepo: the real app (Firebase Spark, free tier)
 *  - MemoryRepo: an offline demo with sample data, used when Firebase is not configured yet
 *
 * All `watch*` calls are real-time listeners. They are scoped to one trip (or one item for
 * comments) so Firestore only bills the documents that are actually on screen, and after the
 * first snapshot only changed documents are re-sent.
 */
export interface Repo {
  readonly kind: 'firestore' | 'memory';

  // Trips
  watchMyTrips(me: Me, cb: (trips: Trip[]) => void, onError?: ErrorHandler): Unsubscribe;
  watchTrip(tripId: string, cb: (trip: Trip | null) => void, onError?: ErrorHandler): Unsubscribe;
  createTrip(me: Me, input: NewTripInput): Promise<string>;
  updateTrip(tripId: string, patch: TripPatch): Promise<void>;
  /** Manager only. Deletes the trip and its sub-collections. */
  deleteTrip(trip: Trip): Promise<void>;

  // Schedule items
  watchItems(tripId: string, cb: (items: Item[]) => void, onError?: ErrorHandler): Unsubscribe;
  addItem(me: Me, tripId: string, draft: ItemDraft): Promise<string>;
  updateItem(me: Me, tripId: string, itemId: string, patch: ItemPatch): Promise<void>;
  deleteItem(tripId: string, itemId: string): Promise<void>;

  // Wishlist
  watchWishlist(tripId: string, cb: (wishes: Wish[]) => void, onError?: ErrorHandler): Unsubscribe;
  addWish(me: Me, tripId: string, draft: WishDraft): Promise<void>;
  toggleVote(me: Me, tripId: string, wish: Wish): Promise<void>;
  deleteWish(tripId: string, wishId: string): Promise<void>;
  /** Moves a wish into the schedule in one atomic write. */
  promoteWish(me: Me, tripId: string, wish: Wish, draft: ItemDraft): Promise<string>;

  // Personal expenses (each member adds only their own; all members can read)
  watchExpenses(tripId: string, cb: (e: Expense[]) => void, onError?: ErrorHandler): Unsubscribe;
  addExpense(me: Me, tripId: string, draft: ExpenseDraft): Promise<void>;
  updateExpense(tripId: string, id: string, patch: Partial<ExpenseDraft>): Promise<void>;
  deleteExpense(tripId: string, id: string): Promise<void>;

  // Comments (only for the selected item)
  watchComments(tripId: string, itemId: string, cb: (c: Comment[]) => void, onError?: ErrorHandler): Unsubscribe;
  addComment(me: Me, tripId: string, itemId: string, text: string): Promise<void>;

  // Invitations & members
  watchMyInvites(me: Me, cb: (invites: Invite[]) => void, onError?: ErrorHandler): Unsubscribe;
  watchTripInvites(me: Me, tripId: string, cb: (invites: Invite[]) => void, onError?: ErrorHandler): Unsubscribe;
  inviteMember(me: Me, trip: Trip, email: string, role: InviteRole): Promise<Invite>;
  revokeInvite(inviteId: string): Promise<void>;
  acceptInvite(me: Me, invite: Invite): Promise<void>;
  declineInvite(invite: Invite): Promise<void>;
  setMemberRole(trip: Trip, uid: string, role: InviteRole): Promise<void>;
  removeMember(trip: Trip, uid: string): Promise<void>;
  /** Hands the single Manager seat to another member; the old manager becomes an Editor. */
  transferManager(trip: Trip, newManagerUid: string): Promise<void>;
  leaveTrip(me: Me, trip: Trip): Promise<void>;

  // Presence
  watchPresence(tripId: string, cb: (p: Presence[]) => void, onError?: ErrorHandler): Unsubscribe;
  setPresence(me: Me, trip: Trip, editingItemId: string | null): Promise<void>;
  clearPresence(me: Me, tripId: string): Promise<void>;

  // Access approval (owner = whoever owns this Firebase project)
  watchAppConfig(cb: (c: AppConfig | null) => void, onError?: ErrorHandler): Unsubscribe;
  /** First person to set up the app becomes the owner. Fails once an owner exists. */
  claimOwner(me: Me): Promise<void>;
  setAutoApprove(on: boolean): Promise<void>;
  watchMyAccount(me: Me, cb: (a: UserAccount | null) => void, onError?: ErrorHandler): Unsubscribe;
  /** Creates my account doc: approved via a pending invite when allowed, otherwise pending. */
  requestAccess(me: Me, config: AppConfig): Promise<void>;
  /** Pending account with a newly arrived invite: approve myself if the owner allows it. */
  approveViaInvite(me: Me, config: AppConfig): Promise<boolean>;
  /** Owner only. */
  watchAccounts(cb: (a: UserAccount[]) => void, onError?: ErrorHandler): Unsubscribe;
  setAccountStatus(uid: string, status: AccountStatus): Promise<void>;
  /** App admin only: every trip (document only, not its schedule). */
  watchAllTrips(cb: (trips: Trip[]) => void, onError?: ErrorHandler): Unsubscribe;
  /** App admin only: delete any trip and its pending invites. */
  adminDeleteTrip(trip: Trip): Promise<void>;

  // Shared daily usage estimate (see lib/usage.ts)
  watchUsage(cb: (u: UsageDay | null) => void, onError?: ErrorHandler): Unsubscribe;
  addUsage(day: string, delta: UsageCounts): Promise<void>;
}

export const PRESENCE_TTL_MS = 3 * 60 * 1000;
