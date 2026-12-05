import { useEffect, useRef, useState } from 'react';
import { useSession } from '../data/RepoContext';
import type { Category, Comment, Item, ItemStatus, Role, Trip } from '../data/types';
import { CATEGORIES, STATUSES, canEdit } from '../data/types';
import type { DayGroup } from '../hooks/useTripData';
import { PREPAID, UNDATED } from '../hooks/useTripData';
import { prepaidParticipants } from '../lib/split';
import { formatKRW } from '../lib/format';
import { useSyncedField } from '../hooks/useSyncedField';
import { relativeTime } from '../lib/dates';
import { useUi } from '../state/ui';
import { Avatar } from './Avatar';
import { AddressField } from './AddressField';
import { RouteMap } from './RouteMap';
import { askConfirm } from './ConfirmDialog';

interface Props {
  trip: Trip;
  days: DayGroup[];
  role: Role | null;
}

export function SidePeek({ trip, days, role }: Props) {
  const ui = useUi();
  const selected = days.flatMap((d) => d.items.map((item) => ({ day: d, item }))).find((r) => r.item.id === ui.selectedItemId);
  const realDays = days.filter((d) => d.key !== PREPAID);
  const mapDay =
    (selected && selected.day.key !== PREPAID ? selected.day : undefined) ??
    realDays.find((d) => d.key === ui.activeDay) ??
    realDays[0];

  const [dragging, setDragging] = useState<'width' | 'height' | null>(null);
  const panelRef = useRef<HTMLElement>(null);

  // Drag the left edge to resize the panel, or the bar under the map to resize the map.
  const startDrag = (kind: 'width' | 'height') => (e: React.MouseEvent) => {
    e.preventDefault();
    setDragging(kind);
    const onMove = (ev: MouseEvent) => {
      if (kind === 'width') {
        const max = Math.min(960, window.innerWidth - 520);
        ui.setPeekWidth(Math.round(Math.max(320, Math.min(max, window.innerWidth - ev.clientX))));
      } else {
        const top = panelRef.current?.getBoundingClientRect().top ?? 0;
        const total = panelRef.current?.clientHeight ?? window.innerHeight;
        ui.setMapHeight(Math.round(Math.max(160, Math.min(total - 140, ev.clientY - top))));
      }
    };
    const onUp = () => {
      setDragging(null);
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
    };
    document.body.style.cursor = kind === 'width' ? 'col-resize' : 'row-resize';
    document.body.style.userSelect = 'none';
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  return (
    <aside
      ref={panelRef}
      className={`shrink-0 flex flex-col overflow-hidden relative ${dragging ? '' : 'transition-[width] duration-200'}`}
      style={{
        width: ui.peekOpen ? ui.peekWidth : 0,
        backgroundColor: 'var(--bg-canvas)',
        borderLeft: ui.peekOpen ? '1px solid var(--border)' : '0',
      }}
    >
      {ui.peekOpen && (
        <div
          onMouseDown={startDrag('width')}
          onDoubleClick={() => ui.setPeekWidth(440)}
          title="끌어서 패널 너비 조절 (더블클릭: 기본 크기)"
          className="resize-handle-x absolute top-0 bottom-0 left-0 w-[8px] z-[600] cursor-col-resize select-none"
          style={{ backgroundColor: dragging === 'width' ? 'var(--accent)' : undefined }}
        />
      )}
      <div className="flex flex-col h-full" style={{ width: ui.peekWidth, minWidth: ui.peekWidth }}>
        <RouteMap day={mapDay} selectedId={ui.selectedItemId} onPick={(id) => ui.select(id, mapDay?.key)} height={ui.mapHeight} />
        <div
          onMouseDown={startDrag('height')}
          onDoubleClick={() => ui.setMapHeight(ui.mapHeight > 420 ? 360 : Math.round((panelRef.current?.clientHeight ?? 800) * 0.7))}
          title="끌어서 지도 높이 조절 (더블클릭: 크게 / 기본)"
          className="resize-handle-y h-[7px] shrink-0 cursor-row-resize flex items-center justify-center"
          style={{
            borderTop: '1px solid var(--border)',
            borderBottom: '1px solid var(--border)',
            backgroundColor: dragging === 'height' ? 'var(--accent-soft)' : 'var(--bg-sidebar)',
          }}
        >
          <span className="w-8 h-[3px] rounded-full" style={{ backgroundColor: 'var(--border)' }} />
        </div>
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {selected ? (
            <Inspector key={selected.item.id} trip={trip} day={selected.day} item={selected.item} days={days} role={role} />
          ) : (
            <div className="text-[13px] py-10 text-center" style={{ color: 'var(--text-muted)' }}>
              일정을 선택하면 상세 내용을 편집할 수 있습니다.
            </div>
          )}
        </div>
      </div>
    </aside>
  );
}

// ---------------------------------------------------------------------------
// Inspector: borderless properties + comment thread
// ---------------------------------------------------------------------------

function Inspector({ trip, day, item, days, role }: { trip: Trip; day: DayGroup; item: Item; days: DayGroup[]; role: Role | null }) {
  const { repo, me } = useSession();
  const ui = useUi();
  const editable = canEdit(role);
  const save = (patch: Parameters<typeof repo.updateItem>[3]) =>
    repo.updateItem(me, trip.id, item.id, patch).catch((e: Error) => ui.toast(`저장 실패: ${e.message}`));

  const title = useSyncedField(item.title, (v) => save({ title: v }));
  const memo = useSyncedField(item.memo, (v) => save({ memo: v }));
  const cost = useSyncedField(String(item.cost), (v) => save({ cost: Math.max(0, Number(v) || 0) }));
  const reason = useSyncedField(item.cancelReason, (v) => save({ cancelReason: v }));
  const [cancelling, setCancelling] = useState(false);
  const [reasonDraft, setReasonDraft] = useState('');

  // Tell others which item I'm editing while any field here has focus.
  const focusCount = useRef(0);
  const onFocus = () => {
    if (focusCount.current++ === 0 && editable) void repo.setPresence(me, trip, item.id);
  };
  const onBlur = () => {
    setTimeout(() => {
      if (--focusCount.current === 0 && editable) void repo.setPresence(me, trip, null);
    }, 0);
  };
  const wrap = <T extends { onFocus: () => void; onBlur: () => void }>(f: T) => ({
    ...f,
    onFocus: () => {
      f.onFocus();
      onFocus();
    },
    onBlur: () => {
      f.onBlur();
      onBlur();
    },
  });
  const t = wrap(title);
  const m = wrap(memo);
  const c = wrap(cost);

  const remove = async () => {
    if (!(await askConfirm(`"${item.title || '제목 없음'}" 일정을 삭제할까요?
댓글도 함께 삭제되고 되돌릴 수 없어요.`))) return;
    await repo.deleteItem(trip.id, item.id);
    ui.select(null);
    ui.toast('일정이 삭제되었습니다.');
  };

  return (
    <>
      <div>
        <div className="flex items-center justify-between mb-2">
          <span className="text-[11px] font-medium" style={{ color: 'var(--text-muted)' }}>
            {day.short} · 상세 속성
          </span>
          {editable && (
            <div className="flex items-center gap-1.5">
              {!item.cancelled && (
                <button
                  onClick={() => setCancelling(true)}
                  className="text-[12px] font-medium px-2.5 py-1 rounded hover-bg"
                  style={{ color: 'var(--text-secondary)', border: '1px solid var(--border)' }}
                  title="일정을 지우지 않고 취소 표시 (취소선)"
                >
                  ⊘ 일정 취소
                </button>
              )}
              <button
                onClick={() => void remove()}
                className="inspector-delete text-[12px] font-medium px-2.5 py-1 rounded"
                title="이 일정 삭제 (Delete 키)"
              >
                🗑 일정 삭제
              </button>
            </div>
          )}
        </div>

        {/* Cancel flow: write a reason, then confirm. Cancelled plans stay visible but leave the budget and route. */}
        {cancelling && !item.cancelled && (
          <div className="mb-3 p-3 rounded-md space-y-2" style={{ border: '1px solid var(--border)', backgroundColor: 'var(--bg-sidebar)' }}>
            <div className="text-[12.5px] font-medium">이 일정을 취소할까요?</div>
            <textarea
              autoFocus
              rows={2}
              maxLength={500}
              value={reasonDraft}
              onChange={(e) => setReasonDraft(e.target.value)}
              placeholder="취소 사유 (예: 현지 휴무, 일정 변경)"
              className="field resize-none text-[12.5px]"
            />
            <div className="text-[11.5px]" style={{ color: 'var(--text-muted)' }}>
              취소한 일정은 지워지지 않고 취소선으로 남아요. 예산 합계와 지도 동선에서는 빠져요.
            </div>
            <div className="flex justify-end gap-1.5">
              <button onClick={() => setCancelling(false)} className="text-[12px] px-2.5 py-1 rounded hover-bg" style={{ color: 'var(--text-secondary)' }}>
                닫기
              </button>
              <button
                onClick={async () => {
                  try {
                    await repo.updateItem(me, trip.id, item.id, { cancelled: true, cancelReason: reasonDraft.trim() });
                    setCancelling(false);
                    ui.toast('일정을 취소했어요.');
                  } catch (e) {
                    ui.toast(
                      /permission/i.test((e as Error).message)
                        ? '저장 권한이 없어요. Firebase에 최신 firestore.rules를 게시해 주세요.'
                        : `취소하지 못했어요: ${(e as Error).message}`,
                    );
                  }
                }}
                className="btn-primary text-[12px] px-3 py-1"
              >
                일정 취소하기
              </button>
            </div>
          </div>
        )}

        {item.cancelled && (
          <div className="mb-3 p-3 rounded-md space-y-2" style={{ backgroundColor: 'var(--pill-red-bg)', color: 'var(--pill-red-text)' }}>
            <div className="flex items-center justify-between gap-2">
              <span className="text-[12.5px] font-semibold">⊘ 취소된 일정</span>
              {editable && (
                <button
                  onClick={async () => {
                    try {
                      await repo.updateItem(me, trip.id, item.id, { cancelled: false });
                      ui.toast('일정 취소를 되돌렸어요.');
                    } catch (e) {
                      ui.toast(`되돌리지 못했어요: ${(e as Error).message}`);
                    }
                  }}
                  className="text-[11.5px] px-2 py-0.5 rounded"
                  style={{ border: '1px solid currentColor' }}
                >
                  취소 되돌리기
                </button>
              )}
            </div>
            <div className="text-[12px]">
              <span className="opacity-80">취소 사유</span>
              <textarea
                rows={2}
                maxLength={500}
                disabled={!editable}
                value={reason.value}
                onChange={(e) => reason.onChange(e.target.value)}
                onFocus={reason.onFocus}
                onBlur={reason.onBlur}
                placeholder={editable ? '취소 사유를 적어 주세요' : '사유 없음'}
                className="notion-inline-input resize-none mt-1"
                style={{ color: 'inherit', backgroundColor: 'transparent' }}
              />
            </div>
          </div>
        )}

        <input
          id="in-title"
          disabled={!editable}
          value={t.value}
          onChange={(e) => t.onChange(e.target.value)}
          onFocus={t.onFocus}
          onBlur={t.onBlur}
          maxLength={300}
          className="notion-inline-input text-[17px] font-semibold -ml-1.5 mb-3"
        />

        <div className="space-y-1.5 text-[12.5px]">
          <AddressField
            key={item.id}
            address={item.address}
            place={item.place}
            editable={editable}
            onSave={(address, place) => save({ address, place })}
            onFocus={onFocus}
            onBlur={onBlur}
          />
          {item.prepaid ? (
            <ParticipantsRow trip={trip} item={item} editable={editable} onChange={(participants) => save({ participants })} />
          ) : (
            <>
          <Row label="날짜">
            <select
              disabled={!editable}
              value={item.date ?? UNDATED}
              onChange={(e) => {
                const date = e.target.value === UNDATED ? null : e.target.value;
                const target = days.find((d) => d.key === e.target.value);
                const maxOrder = Math.max(0, ...(target?.items ?? []).map((i) => i.order));
                void save({ date, order: maxOrder + 1000 });
                ui.setActiveDay(e.target.value);
              }}
              className="notion-inline-input flex-1"
            >
              {days
                .filter((d) => d.key !== UNDATED && d.key !== PREPAID)
                .map((d) => (
                  <option key={d.key} value={d.key}>
                    {d.short} · {d.label}
                  </option>
                ))}
              <option value={UNDATED}>날짜 미정</option>
            </select>
          </Row>
          <Row label={trip.timeZone === 'Asia/Seoul' ? '시간' : '시간 (현지)'}>
            <div className="flex items-center gap-1 flex-1">
              <input
                type="time"
                disabled={!editable}
                value={item.start}
                onChange={(e) => save(shiftStart(item.start, item.end, e.target.value))}
                className="notion-inline-input tabular-nums w-auto"
              />
              <span style={{ color: 'var(--text-muted)' }}>-</span>
              <input
                type="time"
                disabled={!editable}
                value={item.end}
                onChange={(e) => save({ end: e.target.value })}
                className="notion-inline-input tabular-nums w-auto"
              />
            </div>
          </Row>
            </>
          )}
          <Row label="카테고리">
            <select
              disabled={!editable}
              value={item.category}
              onChange={(e) => save({ category: e.target.value as Category })}
              className="notion-inline-input flex-1"
            >
              {Object.entries(CATEGORIES).map(([k, v]) => (
                <option key={k} value={k}>
                  {v.emoji} {v.label}
                </option>
              ))}
            </select>
          </Row>
          <Row label="상태">
            <select
              disabled={!editable}
              value={item.status}
              onChange={(e) => save({ status: e.target.value as ItemStatus })}
              className="notion-inline-input flex-1"
            >
              {STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </Row>
          <Row label="담당">
            <select
              disabled={!editable}
              value={item.assigneeUid ?? ''}
              onChange={(e) => save({ assigneeUid: e.target.value || null })}
              className="notion-inline-input flex-1"
            >
              <option value="">없음</option>
              {trip.memberUids.map((uid) => (
                <option key={uid} value={uid}>
                  {uid === me.uid ? '나' : trip.members[uid]?.name ?? '알 수 없음'}
                </option>
              ))}
            </select>
          </Row>
          <Row label="예상 비용">
            <input
              type="number"
              step={1000}
              min={0}
              disabled={!editable}
              value={c.value}
              onChange={(e) => c.onChange(e.target.value)}
              onFocus={c.onFocus}
              onBlur={c.onBlur}
              className="notion-inline-input tabular-nums flex-1"
            />
          </Row>
          <div className="flex items-start pt-1">
            <span className="w-20 shrink-0 pt-1" style={{ color: 'var(--text-muted)' }}>
              메모
            </span>
            <textarea
              rows={3}
              disabled={!editable}
              value={m.value}
              onChange={(e) => m.onChange(e.target.value)}
              onFocus={m.onFocus}
              onBlur={m.onBlur}
              maxLength={5000}
              placeholder={editable ? '메모 입력...' : ''}
              className="notion-inline-input flex-1 resize-none"
            />
          </div>
        </div>
        {!editable && (
          <p className="text-[11.5px] mt-3" style={{ color: 'var(--text-muted)' }}>
            Viewer 권한이라 일정은 볼 수만 있어요. 댓글은 남길 수 있습니다.
          </p>
        )}
      </div>

      <Comments trip={trip} item={item} />
    </>
  );
}

/** Changing the start keeps the duration, so the end time moves along with it. */
function shiftStart(oldStart: string, oldEnd: string, start: string) {
  const toMin = (t: string) => {
    const [h, m] = (t || '').split(':').map(Number);
    return (h || 0) * 60 + (m || 0);
  };
  if (!start || !oldStart || !oldEnd) return { start };
  const dur = toMin(oldEnd) - toMin(oldStart);
  if (dur <= 0) return { start };
  const end = Math.min(toMin(start) + dur, 23 * 60 + 59);
  return { start, end: `${String(Math.floor(end / 60)).padStart(2, '0')}:${String(end % 60).padStart(2, '0')}` };
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center">
      <span className="w-20 shrink-0" style={{ color: 'var(--text-muted)' }}>
        {label}
      </span>
      {children}
    </div>
  );
}

/** Comments are fetched only for the selected item (keeps reads low). */
function Comments({ trip, item }: { trip: Trip; item: Item }) {
  const { repo, me } = useSession();
  const ui = useUi();
  const [comments, setComments] = useState<Comment[] | null>(null);
  const [text, setText] = useState('');

  useEffect(() => repo.watchComments(trip.id, item.id, setComments), [repo, trip.id, item.id]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const v = text.trim();
    if (!v) return;
    setText('');
    await repo.addComment(me, trip.id, item.id, v).catch((err: Error) => ui.toast(`댓글 실패: ${err.message}`));
  };

  return (
    <div className="pt-4 space-y-3" style={{ borderTop: '1px solid var(--border)' }}>
      <div className="text-[11px] font-medium" style={{ color: 'var(--text-muted)' }}>
        댓글 ({comments?.length ?? item.commentCount})
      </div>
      <div className="space-y-2.5">
        {comments && comments.length === 0 && (
          <div className="text-[12px]" style={{ color: 'var(--text-muted)' }}>
            아직 댓글이 없습니다.
          </div>
        )}
        {comments?.map((c) => {
          const member = trip.members[c.authorUid];
          return (
            <div key={c.id} className="text-[12.5px] space-y-0.5">
              <div className="flex items-center gap-1.5">
                <Avatar name={member?.name ?? c.authorName} color={member?.color ?? 7} size={16} />
                <span className="font-medium">{c.authorUid === me.uid ? '나' : member?.name ?? c.authorName}</span>
                <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  {relativeTime(c.createdAt)}
                </span>
              </div>
              <p className="pl-5 leading-relaxed whitespace-pre-wrap break-words" style={{ color: 'var(--text-secondary)' }}>
                {c.text}
              </p>
            </div>
          );
        })}
      </div>
      <form onSubmit={submit} className="flex items-center gap-1.5 pt-1">
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          maxLength={2000}
          placeholder="댓글 추가..."
          className="notion-inline-input flex-1 text-[12.5px]"
          style={{ border: '1px solid var(--border)' }}
        />
        <button type="submit" className="px-2.5 py-1 rounded text-[12px] font-medium hover-bg" style={{ color: 'var(--accent)' }}>
          등록
        </button>
      </form>
    </div>
  );
}

/** Pre-paid item: choose who shares this cost. */
function ParticipantsRow({
  trip,
  item,
  editable,
  onChange,
}: {
  trip: Trip;
  item: Item;
  editable: boolean;
  onChange: (participants: string[]) => void;
}) {
  const chosen = prepaidParticipants(trip, item);
  const each = Math.round((Number(item.cost) || 0) / Math.max(1, chosen.length));
  const toggle = (uid: string) => {
    const next = chosen.includes(uid) ? chosen.filter((u) => u !== uid) : [...chosen, uid];
    if (next.length === 0) return; // at least one person pays
    onChange(next);
  };
  return (
    <div className="flex items-start pt-0.5">
      <span className="w-20 shrink-0 pt-1" style={{ color: 'var(--text-muted)' }}>
        함께 낸 사람
      </span>
      <div className="flex-1 space-y-1">
        <div className="flex flex-wrap gap-1">
          {trip.memberUids.map((uid) => {
            const m = trip.members[uid];
            if (!m) return null;
            const on = chosen.includes(uid);
            return (
              <button
                key={uid}
                disabled={!editable}
                onClick={() => toggle(uid)}
                className="flex items-center gap-1 text-[12px] px-2 py-0.5 rounded-full transition-colors"
                style={{
                  border: `1px solid ${on ? 'var(--accent)' : 'var(--border)'}`,
                  backgroundColor: on ? 'var(--accent-soft)' : 'transparent',
                  color: on ? 'var(--accent)' : 'var(--text-muted)',
                }}
              >
                {on ? '✓' : '+'} {m.name}
              </button>
            );
          })}
        </div>
        <div className="text-[11.5px] tabular-nums" style={{ color: 'var(--text-muted)' }}>
          {chosen.length}명이 나눠서 1인당 {formatKRW(each)}
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Mobile: item details as a full-screen sheet, and the map as its own tab
// ---------------------------------------------------------------------------

export function MobileItemSheet({ trip, days, role }: Props) {
  const ui = useUi();
  const selected = days.flatMap((d) => d.items.map((item) => ({ day: d, item }))).find((r) => r.item.id === ui.selectedItemId);
  if (!selected) return null;
  return (
    <div className="fixed inset-0 z-40 flex flex-col" style={{ backgroundColor: 'var(--bg-canvas)' }}>
      <div className="h-12 shrink-0 flex items-center justify-between px-3" style={{ borderBottom: '1px solid var(--border)' }}>
        <button onClick={() => ui.select(null)} className="px-2 py-1 rounded hover-bg text-[14px]" style={{ color: 'var(--text-secondary)' }}>
          ← 닫기
        </button>
        <span className="text-[13px] font-medium truncate px-2">{selected.day.key === PREPAID ? '사전결제' : selected.day.short}</span>
        <span className="w-14" />
      </div>
      <div className="flex-1 overflow-y-auto p-4 pb-10 space-y-5">
        <Inspector key={selected.item.id} trip={trip} day={selected.day} item={selected.item} days={days} role={role} />
      </div>
    </div>
  );
}

export function MobileMapView({ days }: { days: DayGroup[] }) {
  const ui = useUi();
  const realDays = days.filter((d) => d.key !== PREPAID);
  const day = realDays.find((d) => d.key === ui.activeDay) ?? realDays[0];
  const [h, setH] = useState(() => Math.max(300, window.innerHeight - 44 - 56 - 52));
  useEffect(() => {
    const on = () => setH(Math.max(300, window.innerHeight - 44 - 56 - 52));
    window.addEventListener('resize', on);
    return () => window.removeEventListener('resize', on);
  }, []);
  return (
    <div className="flex-1 min-h-0 flex flex-col">
      <div className="h-[52px] shrink-0 flex items-center gap-1.5 px-3 overflow-x-auto" style={{ borderBottom: '1px solid var(--border)' }}>
        {realDays.map((d) => (
          <button
            key={d.key}
            onClick={() => ui.setActiveDay(d.key)}
            className="shrink-0 text-[12.5px] px-3 py-1 rounded-full"
            style={{
              border: `1px solid ${d.key === day?.key ? 'var(--accent)' : 'var(--border)'}`,
              color: d.key === day?.key ? 'var(--accent)' : 'var(--text-secondary)',
              backgroundColor: d.key === day?.key ? 'var(--accent-soft)' : 'transparent',
            }}
          >
            {d.short}
          </button>
        ))}
      </div>
      <RouteMap day={day} selectedId={ui.selectedItemId} onPick={(id) => ui.select(id, day?.key)} height={h} />
    </div>
  );
}
