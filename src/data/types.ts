/**
 * Core data model.
 *
 * Firestore layout (all reads are scoped so a client only listens to what it shows):
 *
 *   trips/{tripId}                         Trip       – one doc per trip, holds members & roles
 *   trips/{tripId}/items/{itemId}          Item       – schedule entries (all days in one collection)
 *   trips/{tripId}/wishlist/{wishId}       Wish       – candidate places with votes
 *   trips/{tripId}/items/{itemId}/comments Comment    – loaded only for the selected item
 *   trips/{tripId}/presence/{uid}          Presence   – who is online / editing what
 *   invites/{tripId}_{email}               Invite     – pending invitations, keyed deterministically
 *
 * Roles: exactly one Manager is guaranteed by structure – `managerUid` is a single field,
 * and `editors` / `viewers` never contain the manager.
 */

export type Role = 'manager' | 'editor' | 'viewer';
export type InviteRole = Exclude<Role, 'manager'>;

export interface MemberInfo {
  name: string;
  email: string;
  photoURL: string | null;
  /** Index into the collaborator color palette, fixed at join time. */
  color: number;
}

export interface Trip {
  id: string;
  title: string;
  emoji: string;
  /** ISO date `YYYY-MM-DD`. */
  startDate: string;
  endDate: string;
  /** Free text such as "Tokyo JST · 시차 없음" (older trips). */
  timezoneNote: string;
  /** Destination time zone (IANA, e.g. "Asia/Tokyo"). Schedule times are in this zone. */
  timeZone: string;
  /** People to split the budget by; null = member count. */
  headcount: number | null;
  managerUid: string;
  editors: string[];
  viewers: string[];
  /** Every member including the manager. Used for the `array-contains` membership query. */
  memberUids: string[];
  members: Record<string, MemberInfo>;
  createdAt: number;
  updatedAt: number;
}

export type Category = 'move' | 'stay' | 'food' | 'spot';
export type ItemStatus = '예약완료' | '확정' | '결제필요' | '검토중';

export interface MapPos {
  x: number;
  y: number;
}

/** A geocoded location chosen from address search results. */
export interface Place {
  lat: number;
  lng: number;
  /** Full name returned by the geocoder, e.g. "新宿, 東京都, 日本". */
  label: string;
}

export interface Item {
  id: string;
  /** ISO date of the day this item belongs to, or null for "날짜 미정". */
  date: string | null;
  /** Sort key within a day. Fractional so a move rewrites only the moved item. */
  order: number;
  start: string;
  end: string;
  category: Category;
  title: string;
  memo: string;
  status: ItemStatus;
  cost: number;
  assigneeUid: string | null;
  commentCount: number;
  mapPos: MapPos | null;
  /** Free-text address the user typed. */
  address: string;
  /** Map location picked from search results; null = not on the map. */
  place: Place | null;
  /** Cancelled plans stay visible (struck through) but leave the budget and the route. */
  cancelled: boolean;
  cancelReason: string;
  /** Pre-paid before the trip (flights, hotels...). Shown in the "사전결제" section, not on a day. */
  prepaid: boolean;
  /** Who shares a pre-paid item's cost. Empty = every member. */
  participants: string[];
  updatedBy: string;
  updatedAt: number;
}

export interface Wish {
  id: string;
  title: string;
  category: Category;
  cost: number;
  voters: string[];
  createdBy: string;
  createdAt: number;
}

export interface Comment {
  id: string;
  authorUid: string;
  authorName: string;
  text: string;
  createdAt: number;
}

export type InviteStatus = 'pending' | 'accepted' | 'declined';

export interface Invite {
  id: string;
  tripId: string;
  tripTitle: string;
  tripEmoji: string;
  email: string;
  role: InviteRole;
  invitedByUid: string;
  invitedByName: string;
  status: InviteStatus;
  createdAt: number;
}

export interface Presence {
  uid: string;
  name: string;
  color: number;
  editingItemId: string | null;
  lastSeen: number;
}

export interface Me {
  uid: string;
  name: string;
  email: string;
  photoURL: string | null;
}

export const CATEGORIES: Record<Category, { label: string; emoji: string }> = {
  move: { label: '이동', emoji: '🚌' },
  stay: { label: '숙소', emoji: '🏨' },
  food: { label: '식사', emoji: '🍜' },
  spot: { label: '산책/관광', emoji: '🗼' },
};

export const STATUSES: ItemStatus[] = ['예약완료', '확정', '결제필요', '검토중'];

export const ROLE_LABEL: Record<Role, string> = {
  manager: 'Manager',
  editor: 'Editor',
  viewer: 'Viewer',
};

export const ROLE_DESC: Record<Role, string> = {
  manager: '여행을 만든 사람. 멤버 초대와 역할 변경, 여행 삭제 가능',
  editor: '일정, 예산, 후보지를 수정할 수 있음',
  viewer: '보기, 댓글, 후보지 투표만 가능',
};

export function roleOf(trip: Pick<Trip, 'managerUid' | 'editors' | 'viewers'>, uid: string): Role | null {
  if (trip.managerUid === uid) return 'manager';
  if (trip.editors.includes(uid)) return 'editor';
  if (trip.viewers.includes(uid)) return 'viewer';
  return null;
}

export function canEdit(role: Role | null): boolean {
  return role === 'manager' || role === 'editor';
}

export function inviteId(tripId: string, email: string): string {
  return `${tripId}_${email.trim().toLowerCase()}`;
}

// ---------------------------------------------------------------------------
// Access approval
//
//   config/app        AppConfig    – who owns this Firebase project (claimed once by the first user)
//   users/{uid}       UserAccount  – every signed-in person; data access needs status 'approved'
// ---------------------------------------------------------------------------

export interface AppConfig {
  ownerUid: string;
  /** People with a pending trip invite are approved automatically (an approved Manager vouched for them). */
  autoApproveInvited: boolean;
}

export type AccountStatus = 'pending' | 'approved' | 'blocked';

export interface UserAccount {
  uid: string;
  email: string;
  name: string;
  photoURL: string | null;
  status: AccountStatus;
  /** Trip whose invite auto-approved this account, if any. */
  viaInvite: string | null;
  requestedAt: number;
  decidedAt: number | null;
}

/** A personal expense: each member adds only their own; every member can see them. */
export interface Expense {
  id: string;
  ownerUid: string;
  title: string;
  amount: number;
  /** ISO date of a trip day, or null. */
  date: string | null;
  memo: string;
  createdAt: number;
}
