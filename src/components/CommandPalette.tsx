import { useEffect, useMemo, useState } from 'react';
import { useSession } from '../data/RepoContext';
import type { Role, Trip } from '../data/types';
import { CATEGORIES, canEdit } from '../data/types';
import type { DayGroup } from '../hooks/useTripData';
import { PREPAID, UNDATED } from '../hooks/useTripData';
import { orderAtEnd } from '../lib/order';
import { useUi } from '../state/ui';
import { IconSearch } from './Icons';
import { Modal } from './Modal';

type Row =
  | { kind: 'item'; id: string; day: string; label: string; meta: string }
  | { kind: 'day'; day: string; label: string }
  | { kind: 'theme' }
  | { kind: 'share' }
  | { kind: 'home' }
  | { kind: 'create'; title: string };

export function CommandPalette({ trip, days, role, onHome }: { trip: Trip; days: DayGroup[]; role: Role | null; onHome: () => void }) {
  const { repo, me } = useSession();
  const ui = useUi();
  const [q, setQ] = useState('');
  const [cursor, setCursor] = useState(0);

  useEffect(() => {
    if (ui.cmdOpen) {
      setQ('');
      setCursor(0);
    }
  }, [ui.cmdOpen]);

  const rows = useMemo<Row[]>(() => {
    const query = q.trim().toLowerCase();
    const out: Row[] = [];
    for (const d of days) {
      if (!query || d.short.toLowerCase().includes(query) || d.label.includes(query)) {
        out.push({ kind: 'day', day: d.key, label: `${d.short} · ${d.label}` });
      }
      for (const i of d.items) {
        if (!query || i.title.toLowerCase().includes(query) || i.memo.toLowerCase().includes(query)) {
          out.push({
            kind: 'item',
            id: i.id,
            day: d.key,
            label: `${CATEGORIES[i.category]?.emoji ?? '📍'} ${i.title}`,
            meta: `${d.short} · ${i.start}`,
          });
        }
      }
    }
    if (!query || ['다크모드', '라이트모드', '테마', 'theme'].some((k) => k.includes(query))) out.push({ kind: 'theme' });
    if (!query || ['공유', '초대', '멤버', '관리', 'share'].some((k) => k.includes(query))) out.push({ kind: 'share' });
    if (!query || ['내 여행', '홈', 'home'].some((k) => k.includes(query))) out.push({ kind: 'home' });
    if (query && canEdit(role)) out.push({ kind: 'create', title: q.trim() });
    return out.slice(0, 60);
  }, [q, days, role]);

  const run = async (r: Row) => {
    ui.setCmd(false);
    switch (r.kind) {
      case 'item':
        ui.select(r.id, r.day);
        if (!ui.peekOpen) ui.togglePeek();
        break;
      case 'day':
        ui.setActiveDay(r.day);
        ui.setDbView('timeline');
        requestAnimationFrame(() => document.getElementById(`section-${r.day}`)?.scrollIntoView({ behavior: 'smooth' }));
        break;
      case 'theme':
        ui.toggleTheme();
        break;
      case 'share':
        ui.setShare(true);
        break;
      case 'home':
        onHome();
        break;
      case 'create': {
        const real = days.filter((d) => d.key !== PREPAID);
        const day = real.find((d) => d.key === ui.activeDay) ?? real[0];
        const id = await repo.addItem(me, trip.id, {
          date: day && day.key !== UNDATED ? day.key : null,
          order: orderAtEnd((day?.items ?? []).map((i) => i.order)),
          start: '15:00',
          end: '16:30',
          category: 'spot',
          title: r.title,
          memo: '',
          status: '검토중',
          cost: 0,
          assigneeUid: me.uid,
          mapPos: null,
          address: '',
          place: null,
      cancelled: false,
      cancelReason: '',
      prepaid: false,
      participants: [],
        });
        ui.select(id, day?.key ?? UNDATED);
        if (!ui.peekOpen) ui.togglePeek();
        break;
      }
    }
  };

  const label = (r: Row) => {
    switch (r.kind) {
      case 'item':
        return [r.label, r.meta];
      case 'day':
        return [`📄 ${r.label}`, '일차 이동'];
      case 'theme':
        return ['🌓 라이트 / 다크 모드 전환', '설정'];
      case 'share':
        return [role === 'manager' ? '⚙ 여행 관리 (멤버·초대)' : '👥 멤버', '열기'];
      case 'home':
        return ['🏠 내 여행 목록', '이동'];
      case 'create':
        return [`+ "${r.title}" 새 일정으로 추가`, ''];
    }
  };

  return (
    <Modal open={ui.cmdOpen} onClose={() => ui.setCmd(false)} width={540} align="top">
      <div className="flex items-center gap-2.5 px-4 py-3" style={{ borderBottom: '1px solid var(--border)' }}>
        <span style={{ color: 'var(--text-muted)' }}>
          <IconSearch size={16} />
        </span>
        <input
          autoFocus
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setCursor(0);
          }}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') {
              e.preventDefault();
              setCursor((c) => Math.min(rows.length - 1, c + 1));
            } else if (e.key === 'ArrowUp') {
              e.preventDefault();
              setCursor((c) => Math.max(0, c - 1));
            } else if (e.key === 'Enter' && rows[cursor]) {
              e.preventDefault();
              void run(rows[cursor]);
            }
          }}
          placeholder="일정 검색, 일차 이동, 다크모드 전환 또는 새 일정 입력..."
          className="flex-1 bg-transparent text-[14px] outline-none"
        />
        <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
          ESC
        </span>
      </div>
      <div className="max-h-72 overflow-y-auto p-1.5 space-y-0.5">
        {rows.length === 0 && (
          <div className="py-6 text-center text-[12px]" style={{ color: 'var(--text-muted)' }}>
            일치하는 항목이 없습니다.
          </div>
        )}
        {rows.map((r, i) => {
          const [main, meta] = label(r);
          return (
            <button
              key={i}
              onMouseEnter={() => setCursor(i)}
              onClick={() => run(r)}
              className="w-full flex items-center justify-between px-3 py-2 rounded-md text-[13px] text-left"
              style={{
                backgroundColor: i === cursor ? 'var(--bg-hover)' : undefined,
                color: r.kind === 'create' ? 'var(--accent)' : 'var(--text-primary)',
                fontWeight: r.kind === 'create' ? 500 : 400,
              }}
            >
              <span className="truncate">{main}</span>
              {meta && (
                <span className="text-[11px] tabular-nums ml-2 shrink-0" style={{ color: 'var(--text-muted)' }}>
                  {meta}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </Modal>
  );
}
