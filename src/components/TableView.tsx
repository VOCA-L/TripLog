import type { Trip } from '../data/types';
import { CATEGORIES } from '../data/types';
import type { DayGroup } from '../hooks/useTripData';
import { formatKRW } from '../lib/format';
import { useUi } from '../state/ui';
import { Pill, StatusPill } from './Pill';

export function TableView({ trip, days }: { trip: Trip; days: DayGroup[] }) {
  const ui = useUi();
  const rows = days.flatMap((d) => d.items.map((item) => ({ day: d, item })));
  const total = rows.reduce((a, r) => a + (r.item.cancelled ? 0 : Number(r.item.cost) || 0), 0);

  // Per-status totals help spot what still needs paying.
  const unpaid = rows.filter((r) => !r.item.cancelled && r.item.status === '결제필요').reduce((a, r) => a + r.item.cost, 0);

  return (
    <div className="space-y-3">
      {/* Phone: one card per row, so titles never break into a vertical column */}
      <div className="md:hidden rounded-md overflow-hidden" style={{ border: '1px solid var(--border)' }}>
        {rows.length === 0 && (
          <div className="py-6 text-center text-[12.5px]" style={{ color: 'var(--text-muted)' }}>
            아직 일정이 없습니다.
          </div>
        )}
        {rows.map(({ day, item }, i) => {
          const assignee = item.assigneeUid ? trip.members[item.assigneeUid]?.name : undefined;
          return (
            <button
              key={item.id}
              onClick={() => ui.select(item.id, day.key)}
              className="w-full text-left flex items-start gap-3 px-3 py-2.5 hover-bg"
              style={{ borderTop: i ? '1px solid var(--border)' : undefined }}
            >
              <div className="flex-1 min-w-0">
                <div className={`text-[13.5px] font-medium leading-snug ${item.cancelled ? 'line-through opacity-60' : ''}`}>
                  {CATEGORIES[item.category]?.emoji} {item.title || '제목 없음'}
                </div>
                <div className="flex items-center flex-wrap gap-x-2 gap-y-1 mt-1 text-[11.5px]" style={{ color: 'var(--text-muted)' }}>
                  <span>{day.short}</span>
                  {item.cancelled ? <Pill tone="red">취소됨</Pill> : <StatusPill status={item.status} />}
                  {assignee && <span>· {assignee}</span>}
                </div>
              </div>
              <div className={`shrink-0 text-[13.5px] font-semibold tabular-nums pt-0.5 ${item.cancelled ? 'line-through opacity-50' : ''}`}>
                {formatKRW(item.cost)}
              </div>
            </button>
          );
        })}
        <div className="flex items-center justify-between px-3 py-2.5" style={{ backgroundColor: 'var(--bg-sidebar)', borderTop: '1px solid var(--border)' }}>
          <span className="text-[12px] font-medium" style={{ color: 'var(--text-muted)' }}>
            합계 (총 {rows.length}건)
          </span>
          <span className="text-[14px] font-bold tabular-nums">{formatKRW(total)}</span>
        </div>
      </div>

      <div className="hidden md:block overflow-x-auto rounded-md" style={{ border: '1px solid var(--border)' }}>
        <table className="w-full text-left border-collapse text-[13px]">
          <thead>
            <tr style={{ backgroundColor: 'var(--bg-sidebar)', color: 'var(--text-muted)', borderBottom: '1px solid var(--border)' }}>
              <th className="py-2 px-3 font-medium w-20">일차</th>
              <th className="py-2 px-3 font-medium">일정 / 장소</th>
              <th className="py-2 px-3 font-medium w-24">상태</th>
              <th className="py-2 px-3 font-medium w-20">담당</th>
              <th className="py-2 px-3 font-medium text-right w-28">예상 비용</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ day, item }) => {
              const active = item.id === ui.selectedItemId;
              const assignee = item.assigneeUid ? trip.members[item.assigneeUid]?.name : undefined;
              return (
                <tr
                  key={item.id}
                  onClick={() => {
                    ui.select(item.id, day.key);
                    if (!ui.peekOpen) ui.togglePeek();
                  }}
                  className="cursor-pointer hover-bg"
                  style={{ borderBottom: '1px solid var(--border)', backgroundColor: active ? 'var(--bg-active)' : undefined }}
                >
                  <td className="py-2 px-3 tabular-nums" style={{ color: 'var(--text-muted)' }}>
                    {day.short}
                  </td>
                  <td className="py-2 px-3 font-medium">
                    <span className={item.cancelled ? 'line-through opacity-60' : ''}>
                      {CATEGORIES[item.category]?.emoji} {item.title || '제목 없음'}
                    </span>
                  </td>
                  <td className="py-2 px-3">
                    {item.cancelled ? <Pill tone="red">취소됨</Pill> : <StatusPill status={item.status} />}
                  </td>
                  <td className="py-2 px-3" style={{ color: 'var(--text-secondary)' }}>
                    {assignee ?? '-'}
                  </td>
                  <td className={`py-2 px-3 text-right tabular-nums ${item.cancelled ? 'line-through opacity-50' : ''}`}>{formatKRW(item.cost)}</td>
                </tr>
              );
            })}
            {rows.length === 0 && (
              <tr>
                <td colSpan={5} className="py-6 text-center text-[12.5px]" style={{ color: 'var(--text-muted)' }}>
                  아직 일정이 없습니다.
                </td>
              </tr>
            )}
          </tbody>
          <tfoot>
            <tr style={{ backgroundColor: 'var(--bg-sidebar)' }}>
              <td colSpan={4} className="py-2 px-3 text-right text-[12px] font-medium" style={{ color: 'var(--text-muted)' }}>
                합계 (총 {rows.length}건)
              </td>
              <td className="py-2 px-3 text-right font-semibold tabular-nums">{formatKRW(total)}</td>
            </tr>
          </tfoot>
        </table>
      </div>
      {unpaid > 0 && (
        <div className="text-[12px] text-right" style={{ color: 'var(--text-muted)' }}>
          그중 결제 필요: <span className="tabular-nums font-medium" style={{ color: 'var(--pill-amber-text)' }}>{formatKRW(unpaid)}</span>
        </div>
      )}
    </div>
  );
}
