import { useEffect, useState } from 'react';
import { useSession } from '../data/RepoContext';
import type { Item, Presence, Role, Trip } from '../data/types';
import { CATEGORIES, canEdit } from '../data/types';
import type { DayGroup } from '../hooks/useTripData';
import { PREPAID, UNDATED } from '../hooks/useTripData';
import { prepaidParticipants } from '../lib/split';
import { formatKRW, memberColor } from '../lib/format';
import { diffToKorea, toKorea } from '../lib/timezone';
import { orderAtEnd, orderBetween } from '../lib/order';
import { useUi } from '../state/ui';
import { Avatar } from './Avatar';
import { IconGrip } from './Icons';
import { Pill, StatusPill } from './Pill';
import { askConfirm } from './ConfirmDialog';

interface Props {
  trip: Trip;
  days: DayGroup[];
  role: Role | null;
  online: Presence[];
}

type DropHint = { itemId: string; after: boolean } | null;

const toMin = (t: string) => {
  const [h, m] = (t || '0:0').split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
};
const toHHMM = (n: number) => `${String(Math.floor(n / 60)).padStart(2, '0')}:${String(n % 60).padStart(2, '0')}`;

export function TimelineView({ trip, days, role, online }: Props) {
  const { repo, me } = useSession();
  const ui = useUi();
  const editable = canEdit(role);
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const [drag, setDrag] = useState<{ itemId: string } | null>(null);
  const [hint, setHint] = useState<DropHint>(null);
  // Items whose time is shown in the other zone than the global Local/Korea setting.
  const [flipped, setFlipped] = useState<Set<string>>(new Set());
  const hasDiff = diffToKorea(trip.timeZone, trip.startDate) !== 0;
  const toggleTime = (id: string) =>
    setFlipped((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const editingBy = (itemId: string) => online.find((p) => p.editingItemId === itemId);

  const addItem = async (day: DayGroup) => {
    const isPre = day.key === PREPAID;
    const id = await repo.addItem(me, trip.id, {
      date: day.key === UNDATED || isPre ? null : day.key,
      order: orderAtEnd(day.items.map((i) => i.order)),
      start: isPre ? '' : '15:00',
      end: isPre ? '' : '16:30',
      category: isPre ? 'stay' : 'spot',
      title: isPre ? '새 사전결제' : '새 일정',
      memo: '',
      status: '검토중',
      cost: 0,
      assigneeUid: me.uid,
      mapPos: null,
      address: '',
      place: null,
      cancelled: false,
      cancelReason: '',
      prepaid: isPre,
      participants: isPre ? [...trip.memberUids] : [],
    });
    setCollapsed((c) => ({ ...c, [day.key]: false }));
    ui.select(id, day.key);
    if (!ui.peekOpen) ui.togglePeek();
    setTimeout(() => document.getElementById('in-title')?.focus(), 60);
  };

  const removeItem = async (id: string, title: string) => {
    if (!(await askConfirm(`"${title || '제목 없음'}" 일정을 삭제할까요?
댓글도 함께 삭제되고 되돌릴 수 없어요.`))) return;
    try {
      await repo.deleteItem(trip.id, id);
      if (ui.selectedItemId === id) ui.select(null);
      ui.toast('일정을 삭제했어요.');
    } catch (e) {
      ui.toast(`삭제하지 못했어요: ${(e as Error).message}`);
    }
  };

  // Delete key removes the selected item (when not typing in a field).
  useEffect(() => {
    if (!editable) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Delete') return;
      const t = e.target as HTMLElement;
      if (t.closest('input, textarea, select, [contenteditable="true"]')) return;
      const st = useUi.getState();
      if (st.cmdOpen || st.shareOpen || st.settingsOpen || !st.selectedItemId) return;
      const it = days.flatMap((d) => d.items).find((i) => i.id === st.selectedItemId);
      if (it) {
        e.preventDefault();
        void removeItem(it.id, it.title);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  /**
   * Days are sorted by time, so dropping an item between two others moves its time there:
   * it starts when the previous stop ends (keeping its duration). Still one write.
   */
  const moveTo = async (day: DayGroup, targetId: string | null, after: boolean) => {
    if (!drag) return;
    // Pre-payments stay in their own section; schedule items can't be dropped into it.
    const dragged = days.flatMap((d) => d.items).find((i) => i.id === drag.itemId);
    if (day.key === PREPAID || dragged?.prepaid) return;
    const moved = days.flatMap((d) => d.items).find((i) => i.id === drag.itemId);
    if (!moved) return;
    const list = day.items.filter((i) => i.id !== drag.itemId);
    let idx = targetId ? list.findIndex((i) => i.id === targetId) : list.length;
    if (targetId && after) idx += 1;
    const prev = list[idx - 1];
    const next = list[idx];
    const order = orderBetween(prev?.order, next?.order);
    const date = day.key === UNDATED ? null : day.key;

    const dur = Math.max(15, toMin(moved.end) - toMin(moved.start) || 60);
    let start = toMin(moved.start);
    if (prev?.end) start = toMin(prev.end);
    else if (next?.start) start = Math.max(0, toMin(next.start) - dur);
    start = Math.min(start, 23 * 60 + 45);
    const end = Math.min(start + dur, 23 * 60 + 59);
    const patch = { date, order, start: toHHMM(start), end: toHHMM(end) };
    await repo.updateItem(me, trip.id, drag.itemId, patch);
    ui.select(drag.itemId, day.key);
    if (patch.start !== moved.start) ui.toast(`시간을 ${patch.start} - ${patch.end}(으)로 옮겼어요`);
  };

  return (
    <div>
      {days.map((day) => {
        const subtotal = day.items.reduce((a, i) => a + (i.cancelled ? 0 : Number(i.cost) || 0), 0);
        const isCollapsed = collapsed[day.key];
        return (
          <section key={day.key} id={`section-${day.key}`} className="mb-7 scroll-mt-4">
            <div className="flex items-center justify-between py-1.5 mb-1" style={{ borderBottom: '1px solid var(--border)' }}>
              <button
                onClick={() => {
                  setCollapsed((c) => ({ ...c, [day.key]: !c[day.key] }));
                  ui.setActiveDay(day.key);
                }}
                className="flex items-center gap-1.5 text-[15px] font-semibold tracking-[-0.015em] px-1.5 py-0.5 -ml-1.5 rounded hover-bg"
              >
                <span
                  className={`text-[11px] inline-block transition-transform ${isCollapsed ? '-rotate-90' : ''}`}
                  style={{ color: 'var(--text-muted)' }}
                >
                  ▼
                </span>
                <span>
                  {day.key === PREPAID ? '💳 사전결제' : day.key === UNDATED ? day.label : `${day.short} · ${day.label}`}
                </span>
              </button>
              <span className="text-[12px] tabular-nums" style={{ color: 'var(--text-muted)' }}>
                소계 {formatKRW(subtotal)}
              </span>
            </div>

            {!isCollapsed && (
              <div className="space-y-0.5 pt-1">
                {day.items.map((item) => (
                  <Block
                    key={item.id}
                    item={item}
                    trip={trip}
                    selected={item.id === ui.selectedItemId}
                    editor={editingBy(item.id)}
                    editable={editable}
                    dragging={drag?.itemId === item.id}
                    hint={hint?.itemId === item.id ? (hint.after ? 'bottom' : 'top') : null}
                    showKorea={hasDiff && (ui.timeView === 'korea') !== flipped.has(item.id)}
                    timeToggle={hasDiff ? () => toggleTime(item.id) : undefined}
                    onClick={() => {
                      ui.select(item.id, day.key);
                      if (!ui.peekOpen) ui.togglePeek();
                    }}
                    onDragStart={() => setDrag({ itemId: item.id })}
                    onDragEnd={() => {
                      setDrag(null);
                      setHint(null);
                    }}
                    onDragOver={(after) => drag && drag.itemId !== item.id && setHint({ itemId: item.id, after })}
                    onDrop={(after) => {
                      setHint(null);
                      if (drag && drag.itemId !== item.id) void moveTo(day, item.id, after);
                      setDrag(null);
                    }}
                  />
                ))}

                {day.items.length === 0 && (
                  <div
                    className="px-6 py-2 text-[12.5px] rounded-md"
                    style={{
                      color: 'var(--text-muted)',
                      outline: drag ? '1px dashed var(--accent)' : undefined,
                    }}
                    onDragOver={(e) => editable && drag && e.preventDefault()}
                    onDrop={(e) => {
                      e.preventDefault();
                      void moveTo(day, null, true);
                      setDrag(null);
                    }}
                  >
                    {day.key === PREPAID
                      ? '항공권, 숙소처럼 여행 전에 미리 결제한 항목을 넣어 두세요. 항목마다 함께 낸 사람을 고를 수 있어요.'
                      : drag
                        ? '여기에 놓기'
                        : '아직 일정이 없습니다.'}
                  </div>
                )}

                {editable && (
                  <button
                    onClick={() => addItem(day)}
                    onDragOver={(e) => drag && e.preventDefault()}
                    onDrop={(e) => {
                      e.preventDefault();
                      void moveTo(day, null, true);
                      setDrag(null);
                    }}
                    className="w-full text-left px-6 py-1.5 rounded-md text-[13px] hover-bg"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    {day.key === PREPAID ? '+ 사전결제 추가' : '+ 새 일정 추가'}
                  </button>
                )}
              </div>
            )}
          </section>
        );
      })}
      {days.length === 0 && (
        <div className="py-10 text-center text-[13px]" style={{ color: 'var(--text-muted)' }}>
          위의 "기간"에서 여행 날짜를 정하면 일차별 타임라인이 만들어집니다.
        </div>
      )}
    </div>
  );
}

interface BlockProps {
  item: Item;
  trip: Trip;
  selected: boolean;
  editor: Presence | undefined;
  editable: boolean;
  dragging: boolean;
  hint: 'top' | 'bottom' | null;
  onClick: () => void;
  onDragStart: () => void;
  onDragEnd: () => void;
  onDragOver: (after: boolean) => void;
  onDrop: (after: boolean) => void;
  /** Show this item's time in Korea time instead of local time. */
  showKorea: boolean;
  timeToggle?: () => void;
}

function Block({ item, trip, selected, editor, editable, dragging, hint, showKorea, timeToggle, ...h }: BlockProps) {
  const cat = CATEGORIES[item.category] ?? CATEGORIES.spot;
  const assignee = item.assigneeUid ? trip.members[item.assigneeUid] : undefined;
  const isAfter = (e: React.DragEvent) => {
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    return e.clientY >= r.top + r.height / 2;
  };

  const cls = [
    'notion-block flex items-start gap-2 px-1.5 py-2 cursor-pointer',
    selected && 'is-selected',
    editor && 'is-collab-editing',
    dragging && 'is-dragging',
    hint === 'top' && 'drag-over-top',
    hint === 'bottom' && 'drag-over-bottom',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div
      className={cls}
      style={editor ? ({ '--collab-color': memberColor(editor.color) } as React.CSSProperties) : undefined}
      draggable={editable && !item.prepaid}
      onClick={h.onClick}
      onDragStart={(e) => {
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', item.id);
        h.onDragStart();
      }}
      onDragEnd={h.onDragEnd}
      onDragOver={(e) => {
        if (!editable) return;
        e.preventDefault();
        h.onDragOver(isAfter(e));
      }}
      onDrop={(e) => {
        if (!editable) return;
        e.preventDefault();
        e.stopPropagation();
        h.onDrop(isAfter(e));
      }}
    >
      {editor && (
        <span
          className="absolute top-1.5 right-2 text-[10px] font-medium px-1.5 py-0.5 rounded"
          style={{ backgroundColor: 'var(--pill-purple-bg)', color: 'var(--pill-purple-text)' }}
        >
          {editor.name} 수정 중
        </span>
      )}

      <div
        className="drag-grip mt-0.5 shrink-0 px-0.5 hidden md:block"
        style={{ color: 'var(--text-muted)', cursor: editable ? 'grab' : 'default', visibility: editable ? undefined : 'hidden' }}
        title="드래그하여 이동"
      >
        <IconGrip />
      </div>

      {item.prepaid ? (
        <ParticipantsCell item={item} trip={trip} />
      ) : (
        <TimeCell item={item} tz={trip.timeZone} showKorea={showKorea} onToggle={timeToggle} />
      )}

      <div className="flex-1 min-w-0 pr-2" style={item.cancelled ? { opacity: 0.6 } : undefined}>
        <div className="flex items-center gap-1.5">
          <span className="text-[13px] shrink-0">{cat.emoji}</span>
          <span className={`text-[14px] font-medium truncate ${item.cancelled ? 'line-through' : ''}`}>{item.title || '제목 없음'}</span>
          <span className="hidden md:inline-flex">
            {item.cancelled ? <Pill tone="red">취소됨</Pill> : <StatusPill status={item.status} />}
          </span>
        </div>
        <div className="text-[12.5px] truncate mt-0.5 pl-5" style={{ color: 'var(--text-secondary)' }}>
          {item.cancelled ? `취소 사유: ${item.cancelReason || '없음'}` : item.memo || '메모 없음'}
        </div>
        {/* Phone: status, cost and assignee on one line under the title */}
        <div className="md:hidden flex items-center gap-2 mt-1 pl-5 text-[11.5px]">
          {item.cancelled ? <Pill tone="red">취소됨</Pill> : <StatusPill status={item.status} />}
          <span className={`tabular-nums ${item.cancelled ? 'line-through' : ''}`} style={{ color: 'var(--text-secondary)' }}>
            {formatKRW(item.cost)}
          </span>
          {item.commentCount > 0 && <span style={{ color: 'var(--text-muted)' }}>💬 {item.commentCount}</span>}
          {assignee && <Avatar name={assignee.name} color={assignee.color} size={16} />}
        </div>
      </div>

      <div className="shrink-0 hidden md:flex flex-col items-end gap-1">
        <div className={`flex items-center gap-2.5 ${editor ? 'mt-4' : ''}`}>
        {item.commentCount > 0 && (
          <span className="text-[11px] tabular-nums" style={{ color: 'var(--text-muted)' }}>
            💬 {item.commentCount}
          </span>
        )}
        <span
          className={`text-[12px] tabular-nums ${item.cancelled ? 'line-through' : ''}`}
          style={{ color: item.cancelled ? 'var(--text-muted)' : 'var(--text-secondary)' }}
          title={item.cancelled ? '취소된 일정은 예산에서 빠져요' : undefined}
        >
          {formatKRW(item.cost)}
        </span>
        {assignee ? (
          <Avatar name={assignee.name} color={assignee.color} size={20} title={`담당: ${assignee.name}`} />
        ) : (
          <span className="w-5 h-5" />
        )}
        </div>
      </div>
    </div>
  );
}

/** Time range; click to switch this item between local and Korea time. */
function TimeCell({ item, tz, showKorea, onToggle }: { item: Item; tz: string; showKorea: boolean; onToggle?: () => void }) {
  let start = item.start;
  let end = item.end;
  let shift = 0;
  if (showKorea) {
    const s = toKorea(item.start, tz, item.date);
    const e = toKorea(item.end, tz, item.date);
    start = s.time;
    end = e.time;
    shift = s.dayShift;
  }
  return (
    <div
      role={onToggle ? 'button' : undefined}
      onClick={(e) => {
        if (!onToggle) return;
        e.stopPropagation();
        onToggle();
      }}
      title={onToggle ? (showKorea ? '한국 시간 · 누르면 현지 시간' : '현지 시간 · 누르면 한국 시간') : undefined}
      className={`w-[52px] md:w-[92px] shrink-0 text-[12px] tabular-nums pt-0.5 rounded ${onToggle ? 'cursor-pointer hover-bg -ml-1 pl-1' : ''}`}
      style={{ color: 'var(--text-muted)' }}
    >
      <div className={item.cancelled ? 'line-through' : ''}>
        {start}
        <span className="hidden md:inline"> - </span>
        <br className="md:hidden" />
        <span className="md:hidden" style={{ opacity: 0.7 }}>~</span>
        {end}
      </div>
      {onToggle && (
        <div className="text-[10px] mt-0.5" style={{ color: showKorea ? 'var(--accent)' : 'var(--text-muted)' }}>
          {showKorea ? `한국 시간${shift ? ` (${shift > 0 ? '+' : ''}${shift}일)` : ''}` : '현지 시간'}
        </div>
      )}
    </div>
  );
}

/** Pre-paid items: who shares the cost, instead of a time. */
function ParticipantsCell({ item, trip }: { item: Item; trip: Trip }) {
  const people = prepaidParticipants(trip, item);
  const each = Math.round((Number(item.cost) || 0) / Math.max(1, people.length));
  return (
    <div className="w-[64px] md:w-[92px] shrink-0 pt-0.5" title={people.map((u) => trip.members[u]?.name ?? '?').join(', ')}>
      <div className="flex -space-x-1">
        {people.slice(0, 5).map((u) => {
          const m = trip.members[u];
          return m ? <Avatar key={u} name={m.name} color={m.color} size={18} ring /> : null;
        })}
      </div>
      <div className="text-[10.5px] mt-0.5 tabular-nums" style={{ color: 'var(--text-muted)' }}>
        {people.length}명 · 1인 {formatKRW(each)}
      </div>
    </div>
  );
}
