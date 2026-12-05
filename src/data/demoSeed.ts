import type { Comment, Expense, Invite, Item, Me, Presence, Trip, Wish } from './types';

/** Sample data for the offline demo, based on the design reference (Tokyo trip). */

export const DEMO_ME: Me = { uid: 'demo-me', name: '나', email: 'me@example.com', photoURL: null };
const MINSU = { uid: 'demo-minsu', name: '민수', email: 'minsu@example.com' };
const JIEUN = { uid: 'demo-jieun', name: '지은', email: 'jieun@example.com' };

const p = (address: string, lat: number, lng: number) => ({ address, place: { lat, lng, label: address } });
const DEMO_PLACES: Record<string, { address: string; place: { lat: number; lng: number; label: string } }> = {
  'd1-1': p('하네다 공항 제3터미널, 오타구, 도쿄', 35.5442, 139.7681),
  'd1-2': p('호텔 그레이서리 신주쿠, 가부키초 1-19-1, 도쿄', 35.6951, 139.702),
  'd1-3': p('우동 신, 요요기 2-20-16, 시부야구, 도쿄', 35.6847, 139.6986),
  'd1-4': p('시부야 스크램블 스퀘어, 시부야 2-24-12, 도쿄', 35.6585, 139.7023),
  'd2-1': p('센소지, 아사쿠사 2-3-1, 다이토구, 도쿄', 35.7148, 139.7967),
  'd2-2': p('긴자 코리도 거리, 긴자 7-108, 주오구, 도쿄', 35.6694, 139.7604),
  'd2-3': p('긴자 이토야, 긴자 2-7-15, 주오구, 도쿄', 35.672, 139.7676),
  'd3-1': p('메이지 신궁, 요요기카미조노초 1-1, 시부야구, 도쿄', 35.6764, 139.6993),
  'd3-2': p('히키니쿠토 코메, 진구마에 4-29-3, 시부야구, 도쿄', 35.6608, 139.6983),
};

export function demoSeed() {
  const now = Date.now();
  const min = 60_000;

  const tokyo: Trip = {
    id: 'demo-tokyo',
    title: '도쿄 3박 4일 미식 & 산책 여행',
    emoji: '🗼',
    startDate: '2026-10-14',
    endDate: '2026-10-17',
    timezoneNote: 'Tokyo JST · 시차 없음',
    timeZone: 'Asia/Tokyo',
    headcount: null,
    managerUid: DEMO_ME.uid,
    editors: [MINSU.uid, JIEUN.uid],
    viewers: [],
    memberUids: [DEMO_ME.uid, MINSU.uid, JIEUN.uid],
    members: {
      [DEMO_ME.uid]: { name: DEMO_ME.name, email: DEMO_ME.email, photoURL: null, color: 0 },
      [MINSU.uid]: { name: MINSU.name, email: MINSU.email, photoURL: null, color: 1 },
      [JIEUN.uid]: { name: JIEUN.name, email: JIEUN.email, photoURL: null, color: 2 },
    },
    createdAt: now - 3 * 86_400_000,
    updatedAt: now,
  };

  const busan: Trip = {
    id: 'demo-busan',
    title: '부산 바다 1박 2일',
    emoji: '🌊',
    startDate: '2026-12-20',
    endDate: '2026-12-21',
    timezoneNote: '',
    timeZone: 'Asia/Seoul',
    headcount: null,
    managerUid: MINSU.uid,
    editors: [],
    viewers: [DEMO_ME.uid],
    memberUids: [MINSU.uid, DEMO_ME.uid],
    members: {
      [MINSU.uid]: { name: MINSU.name, email: MINSU.email, photoURL: null, color: 0 },
      [DEMO_ME.uid]: { name: DEMO_ME.name, email: DEMO_ME.email, photoURL: null, color: 1 },
    },
    createdAt: now - 86_400_000,
    updatedAt: now - 86_400_000,
  };

  const jeju: Trip = {
    id: 'demo-jeju',
    title: '제주 오름 트레킹',
    emoji: '⛰️',
    startDate: '2027-03-05',
    endDate: '2027-03-07',
    timezoneNote: '',
    timeZone: 'Asia/Seoul',
    headcount: null,
    managerUid: JIEUN.uid,
    editors: [],
    viewers: [],
    memberUids: [JIEUN.uid],
    members: { [JIEUN.uid]: { name: JIEUN.name, email: JIEUN.email, photoURL: null, color: 0 } },
    createdAt: now - 2 * 3600_000,
    updatedAt: now - 2 * 3600_000,
  };

  let order = 0;
  const it = (
    id: string,
    date: string,
    start: string,
    end: string,
    category: Item['category'],
    title: string,
    memo: string,
    status: Item['status'],
    cost: number,
    assigneeUid: string,
    mapPos: { x: number; y: number },
    commentCount = 0,
  ): Item => ({
    id,
    date,
    order: (order += 1000),
    start,
    end,
    category,
    title,
    memo,
    status,
    cost,
    assigneeUid,
    commentCount,
    mapPos,
    address: DEMO_PLACES[id]?.address ?? '',
    place: DEMO_PLACES[id]?.place ?? null,
    cancelled: false,
    cancelReason: '',
    prepaid: false,
    participants: [],
    updatedBy: assigneeUid,
    updatedAt: now - 30 * min,
  });

  const items: Item[] = [
    it('d1-1', '2026-10-14', '10:00', '11:30', 'move', '하네다 공항 도착 및 리무진 이동', '제3터미널 1층 4번 승강장 · 예약번호 #HN-4092', '예약완료', 42000, DEMO_ME.uid, { x: 230, y: 192 }, 1),
    it('d1-2', '2026-10-14', '12:00', '13:00', 'stay', '호텔 그레이서리 신주쿠 짐 보관', '체크인은 14:00부터 가능, 8층 로비에 캐리어 먼저 맡기기', '예약완료', 390000, MINSU.uid, { x: 82, y: 92 }, 1),
    it('d1-3', '2026-10-14', '13:30', '15:00', 'food', '신주쿠 우동 신 (Udon Shin)', '현장 웨이팅 QR 등록 필수 · 까르보나라 우동 추천', '확정', 54000, JIEUN.uid, { x: 98, y: 112 }),
    it('d1-4', '2026-10-14', '17:30', '19:30', 'spot', '시부야 스카이 (SHIBUYA SKY) 일몰', '17:40 입장 슬롯 · 삼각대 및 모자 반입 제한', '결제필요', 75000, DEMO_ME.uid, { x: 112, y: 156 }),
    it('d2-1', '2026-10-15', '09:30', '11:30', 'spot', '아사쿠사 센소지 & 나카미세 산책', '오전 일찍 방문해 인파 피하기 · 말차 젤라또', '확정', 21000, JIEUN.uid, { x: 272, y: 60 }),
    it('d2-2', '2026-10-15', '13:00', '14:30', 'food', '긴자 미도리 스시 본점', '테이블체크 예약 완료 #MD-8821', '예약완료', 120000, DEMO_ME.uid, { x: 230, y: 126 }),
    it('d2-3', '2026-10-15', '16:00', '18:00', 'spot', '긴자 이토야 문구점 & 식스 옥상 정원', '디자인 문구 구경 및 커피 타임', '검토중', 45000, MINSU.uid, { x: 244, y: 140 }),
    it('d3-1', '2026-10-16', '10:00', '12:00', 'spot', '메이지 신궁 & 오모테산도 산책', '블루보틀 아오야마점 모닝 커피', '확정', 27000, MINSU.uid, { x: 106, y: 134 }),
    it('d3-2', '2026-10-16', '13:30', '15:00', 'food', '시부야 히키니쿠 토 코메 (함바그)', '당일 오전 9시 온라인 선착순 예약', '결제필요', 63000, JIEUN.uid, { x: 118, y: 162 }),
  ];

  // Pre-paid before the trip: who shares each cost.
  const pre = (id: string, title: string, category: Item['category'], cost: number, participants: string[], status: Item['status'], memo: string): Item => ({
    ...it(id, '', '', '', category, title, memo, status, cost, DEMO_ME.uid, { x: 0, y: 0 }),
    date: null,
    mapPos: null,
    address: '',
    place: null,
    prepaid: true,
    participants,
  });
  items.push(
    pre('p-1', '인천 ↔ 하네다 왕복 항공권', 'move', 1050000, [DEMO_ME.uid, MINSU.uid, JIEUN.uid], '예약완료', '대한항공 KE2101 / KE2102'),
    pre('p-2', '디즈니씨 입장권', 'spot', 190000, [DEMO_ME.uid, JIEUN.uid], '결제필요', '민수는 불참'),
  );

  const wish = (id: string, title: string, category: Wish['category'], cost: number, voters: string[], i: number): Wish => ({
    id,
    title,
    category,
    cost,
    voters,
    createdBy: voters[0],
    createdAt: now - (10 - i) * min,
  });
  const wishes: Wish[] = [
    wish('w1', '츠키지 장외시장 카이센동', 'food', 65000, [DEMO_ME.uid, MINSU.uid, JIEUN.uid], 1),
    wish('w2', '팀랩 플래닛 도쿄', 'spot', 105000, [DEMO_ME.uid, JIEUN.uid], 2),
    wish('w3', '나카메구로 강변 카페', 'food', 30000, [MINSU.uid, JIEUN.uid], 3),
    wish('w4', '롯폰기 모리 미술관', 'spot', 54000, [MINSU.uid], 4),
  ];

  const comments: Record<string, Comment[]> = {
    'demo-tokyo/d1-1': [
      { id: 'c1', authorUid: JIEUN.uid, authorName: JIEUN.name, text: '도착하자마자 스이카(Suica) 애플페이 충전해두자!', createdAt: now - 12 * min },
    ],
    'demo-tokyo/d1-2': [
      { id: 'c2', authorUid: MINSU.uid, authorName: MINSU.name, text: '트윈룸 고층으로 요청 메일 보내놨어요.', createdAt: now - 20_000 },
    ],
  };

  const invites: (Invite & { managerUid: string })[] = [
    {
      id: `demo-jeju_${DEMO_ME.email}`,
      tripId: jeju.id,
      tripTitle: jeju.title,
      tripEmoji: jeju.emoji,
      email: DEMO_ME.email,
      role: 'editor',
      managerUid: JIEUN.uid,
      invitedByUid: JIEUN.uid,
      invitedByName: JIEUN.name,
      status: 'pending',
      createdAt: now - 2 * 3600_000,
    },
    {
      id: `demo-tokyo_seoyeon@example.com`,
      tripId: tokyo.id,
      tripTitle: tokyo.title,
      tripEmoji: tokyo.emoji,
      email: 'seoyeon@example.com',
      role: 'viewer',
      managerUid: DEMO_ME.uid,
      invitedByUid: DEMO_ME.uid,
      invitedByName: DEMO_ME.name,
      status: 'pending',
      createdAt: now - 3600_000,
    },
  ];

  // In the demo, the other two collaborators stay "online" indefinitely.
  const forever = now + 365 * 86_400_000;
  const presence: Record<string, Presence[]> = {
    'demo-tokyo': [
      { uid: MINSU.uid, name: MINSU.name, color: 1, editingItemId: 'd1-2', lastSeen: forever },
      { uid: JIEUN.uid, name: JIEUN.name, color: 2, editingItemId: null, lastSeen: forever },
    ],
  };

  const expenses: Expense[] = [
    { id: 'e1', ownerUid: DEMO_ME.uid, title: '편의점 간식', amount: 8500, date: '2026-10-14', memo: '', createdAt: now - 5 * min },
    { id: 'e2', ownerUid: DEMO_ME.uid, title: '기념품 (손수건)', amount: 22000, date: '2026-10-15', memo: '엄마 선물', createdAt: now - 4 * min },
    { id: 'e3', ownerUid: MINSU.uid, title: '카메라 필름', amount: 15000, date: '2026-10-14', memo: '', createdAt: now - 3 * min },
  ];

  return {
    expenses: { [tokyo.id]: expenses },
    trips: [tokyo, busan, jeju],
    items: { [tokyo.id]: items, [busan.id]: [] as Item[] },
    wishes: { [tokyo.id]: wishes },
    comments,
    invites,
    presence,
  };
}
