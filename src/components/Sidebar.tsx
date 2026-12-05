import { useState } from 'react';
import { useSession } from '../data/RepoContext';
import type { Category, Trip, Wish } from '../data/types';
import { CATEGORIES, canEdit, type Role } from '../data/types';
import type { DayGroup } from '../hooks/useTripData';
import { PREPAID, UNDATED } from '../hooks/useTripData';
import { formatKRW } from '../lib/format';
import { orderAtEnd } from '../lib/order';
import { useUi } from '../state/ui';
import { IconCollapse, IconGear, IconSearch } from './Icons';

interface Props {
  trip: Trip;
  days: DayGroup[];
  wishes: Wish[];
  role: Role | null;
  /** Group budget (shared + pre-paid) and my own total. */
  totalCost: number;
  headcount: number;
  myTotal: number;
  onHome: () => void;
  /** Mobile: shown as a slide-in drawer over the page. */
  mobile?: boolean;
}

export function Sidebar({ trip, days, wishes, role, totalCost, headcount, myTotal, onHome, mobile }: Props) {
  const { repo, me } = useSession();
  const ui = useUi();
  const editable = canEdit(role);
  const [adding, setAdding] = useState(false);
  const [newWish, setNewWish] = useState('');
  const [newCat, setNewCat] = useState<Category>('spot');

  const activeDay = ui.activeDay ?? days.find((d) => d.key !== PREPAID)?.key ?? null;

  const goDay = (key: string) => {
    ui.setActiveDay(key);
    if (ui.dbView !== 'timeline') ui.setDbView('timeline');
    if (mobile) ui.setMobileMap(false);
    requestAnimationFrame(() =>
      document.getElementById(`section-${key}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }),
    );
  };

  const promote = async (w: Wish) => {
    const isDay = (k: string) => k !== UNDATED && k !== PREPAID;
    const target = days.find((d) => d.key === activeDay && isDay(d.key)) ?? days.find((d) => isDay(d.key));
    const date = target?.key ?? null;
    const id = await repo.promoteWish(me, trip.id, w, {
      date,
      order: orderAtEnd((target?.items ?? []).map((i) => i.order)),
      start: '19:00',
      end: '20:30',
      category: w.category,
      title: w.title,
      memo: '후보지 보관함에서 추가됨',
      status: '검토중',
      cost: w.cost,
      assigneeUid: me.uid,
      mapPos: null,
      address: '',
      place: null,
      cancelled: false,
      cancelReason: '',
      prepaid: false,
      participants: [],
    });
    ui.select(id, date ?? UNDATED);
    ui.toast(`"${w.title}" → ${target?.short ?? '날짜 미정'}에 추가됨`);
  };

  const submitWish = async (e: React.FormEvent) => {
    e.preventDefault();
    const title = newWish.trim();
    if (!title) return;
    await repo.addWish(me, trip.id, { title, category: newCat, cost: 0 });
    setNewWish('');
    setAdding(false);
  };

  return (
    <>
    {mobile && ui.mobileMenuOpen && (
      <div className="fixed inset-0 z-40" style={{ backgroundColor: 'rgba(15,15,15,0.35)' }} onClick={() => ui.setMobileMenu(false)} />
    )}
    <aside
      className={
        mobile
          ? 'fixed top-0 bottom-0 left-0 z-50 flex flex-col overflow-hidden transition-transform duration-200'
          : 'shrink-0 flex flex-col overflow-hidden transition-all duration-200'
      }
      style={
        mobile
          ? {
              width: 280,
              transform: ui.mobileMenuOpen ? 'translateX(0)' : 'translateX(-100%)',
              backgroundColor: 'var(--bg-sidebar)',
              borderRight: '1px solid var(--border)',
            }
          : {
              width: ui.sidebarOpen ? 240 : 0,
              backgroundColor: 'var(--bg-sidebar)',
              borderRight: ui.sidebarOpen ? '1px solid var(--border)' : '0',
            }
      }
      onClick={(e) => {
        // On mobile, picking a day or adding from the wishlist closes the drawer.
        if (mobile && (e.target as HTMLElement).closest('nav button')) ui.setMobileMenu(false);
      }}
    >
      <div className="h-11 px-3 flex items-center justify-between shrink-0">
        {/* Inside a trip the top shows "트립로그" (the window title already says TripLog); click = back to my trips. */}
        <button
          onClick={onHome}
          className="min-w-0 rounded px-1 -ml-1 hover-bg text-left leading-tight"
          title="내 여행 목록으로"
        >
          <span className="block text-[14px] font-semibold">트립로그</span>
        </button>
        <div className="flex items-center gap-0.5">
          <button
            title="설정 · 사용량"
            onClick={() => ui.setSettings(true)}
            className="p-1 rounded hover-bg"
            style={{ color: 'var(--text-muted)' }}
          >
            <IconGear size={15} />
          </button>
          <button
            title="사이드바 접기"
            onClick={() => (mobile ? ui.setMobileMenu(false) : ui.setSidebar(false))}
            className="p-1 rounded hover-bg"
            style={{ color: 'var(--text-muted)' }}
          >
            <IconCollapse />
          </button>
        </div>
      </div>

      <div className={`px-2 pb-2 ${mobile ? 'hidden' : ''}`}>
        <button
          onClick={() => ui.setCmd(true)}
          className="w-full flex items-center justify-between px-2 py-1.5 rounded-md text-[13px] hover-bg"
          style={{ color: 'var(--text-secondary)' }}
        >
          <span className="flex items-center gap-2">
            <IconSearch />
            <span>검색</span>
          </span>
          <kbd className="text-[10.5px] tabular-nums" style={{ color: 'var(--text-muted)' }}>
            Ctrl+K
          </kbd>
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-2 py-1 space-y-5">
        <div>
          <div className="px-2 py-1 text-[11px] font-semibold" style={{ color: 'var(--text-muted)' }}>
            일정 페이지
          </div>
          <nav className="space-y-0.5 mt-0.5">
            {days.map((d) => {
              const active = d.key === activeDay;
              return (
                <button
                  key={d.key}
                  onClick={() => goDay(d.key)}
                  className="w-full flex items-center justify-between px-2 py-1.5 rounded-md text-[13px] transition-colors hover-bg"
                  style={{
                    backgroundColor: active ? 'var(--bg-active)' : undefined,
                    color: active ? 'var(--text-primary)' : 'var(--text-secondary)',
                    fontWeight: active ? 600 : 400,
                  }}
                >
                  <span className="flex items-center gap-2 truncate">
                    <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                      📄
                    </span>
                    <span className="truncate">
                      {d.key === PREPAID ? '💳 사전결제' : `${d.short} · ${d.key === UNDATED ? '날짜 미정' : d.label.replace(/ \(.\)$/, '')}`}
                    </span>
                  </span>
                  <span className="text-[11px] tabular-nums" style={{ color: 'var(--text-muted)' }}>
                    {d.items.length}
                  </span>
                </button>
              );
            })}
            {days.length === 0 && (
              <div className="px-2 py-1.5 text-[12px]" style={{ color: 'var(--text-muted)' }}>
                여행 기간을 설정하면 일차가 생깁니다.
              </div>
            )}
          </nav>
        </div>

        <div>
          <div className="flex items-center justify-between px-2 py-1">
            <span className="text-[11px] font-semibold" style={{ color: 'var(--text-muted)' }}>
              후보지 보관함
            </span>
            <span className="flex items-center gap-1">
              <span className="text-[11px] tabular-nums" style={{ color: 'var(--text-muted)' }}>
                {wishes.length}
              </span>
              {editable && (
                <button
                  title="후보지 추가"
                  onClick={() => setAdding((v) => !v)}
                  className="w-5 h-5 flex items-center justify-center rounded hover-bg text-[13px] font-semibold"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  +
                </button>
              )}
            </span>
          </div>

          {adding && (
            <form onSubmit={submitWish} className="px-1 pb-1 space-y-1">
              <input
                autoFocus
                value={newWish}
                onChange={(e) => setNewWish(e.target.value)}
                placeholder="가고 싶은 곳"
                className="field text-[12.5px]"
                maxLength={300}
              />
              <div className="flex gap-1">
                <select value={newCat} onChange={(e) => setNewCat(e.target.value as Category)} className="field text-[12px] flex-1">
                  {Object.entries(CATEGORIES).map(([k, c]) => (
                    <option key={k} value={k}>
                      {c.emoji} {c.label}
                    </option>
                  ))}
                </select>
                <button type="submit" className="btn-primary text-[12px] px-2.5">
                  추가
                </button>
              </div>
            </form>
          )}

          <div className="space-y-0.5 mt-0.5">
            {wishes.length === 0 && !adding && (
              <div className="px-2 py-2 text-[12px]" style={{ color: 'var(--text-muted)' }}>
                보관함이 비어 있습니다.
              </div>
            )}
            {wishes.map((w) => {
              const voted = w.voters.includes(me.uid);
              return (
                <div key={w.id} className="wish-item flex items-center justify-between gap-1.5 px-2 py-1.5 rounded-md hover-bg">
                  <span className="text-[12.5px] truncate flex-1" title={w.title}>
                    {CATEGORIES[w.category]?.emoji} {w.title}
                  </span>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      onClick={() => repo.toggleVote(me, trip.id, w)}
                      title={voted ? '투표 취소' : '가고 싶어요'}
                      className="text-[11px] px-1.5 py-0.5 rounded tabular-nums transition-colors"
                      style={{
                        color: voted ? 'var(--accent)' : 'var(--text-muted)',
                        backgroundColor: voted ? 'var(--accent-soft)' : 'transparent',
                      }}
                    >
                      ♥ {w.voters.length}
                    </button>
                    {editable && (
                      <button
                        onClick={() => promote(w)}
                        title="현재 일차에 추가"
                        className="wish-add-btn w-5 h-5 flex items-center justify-center rounded text-[13px] font-semibold hover-bg"
                        style={{ color: 'var(--text-secondary)' }}
                      >
                        +
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      <div className="p-3 shrink-0" style={{ borderTop: '1px solid var(--border)' }}>
        <div className="flex items-center justify-between text-[11px] mb-1" style={{ color: 'var(--text-muted)' }}>
          <span>총 예상 예산</span>
          <span>{headcount}인 기준</span>
        </div>
        <div className="text-[15px] font-semibold tabular-nums">{formatKRW(totalCost)}</div>
        <div className="text-[11px] tabular-nums mt-0.5" style={{ color: 'var(--text-secondary)' }}>
          내 부담 {formatKRW(myTotal)} <span style={{ color: 'var(--text-muted)' }}>(개인 소비 포함)</span>
        </div>
      </div>
    </aside>
    </>
  );
}
