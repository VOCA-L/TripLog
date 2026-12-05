import { useSession } from '../data/RepoContext';
import type { Expense, Presence, Role, Trip } from '../data/types';
import { canEdit, roleOf } from '../data/types';
import type { DayGroup } from '../hooks/useTripData';
import { useSyncedField } from '../hooks/useSyncedField';
import { formatTripPeriod } from '../lib/dates';
import { formatKRW, memberColor } from '../lib/format';
import type { TripTotals } from '../lib/split';
import { diffLabel, diffToKorea, nowIn, TIME_ZONES } from '../lib/timezone';
import { useUi } from '../state/ui';
import { IconCalendar, IconClock, IconDollar, IconList, IconTable, IconUsers } from './Icons';
import { PersonalView } from './PersonalView';
import { TableView } from './TableView';
import { TimelineView } from './TimelineView';

interface Props {
  trip: Trip;
  days: DayGroup[];
  role: Role | null;
  online: Presence[];
  totalCost: number;
  headcount: number;
  totals: TripTotals;
  expenses: Expense[];
}

function PropRow({ icon, label, children }: { icon: React.ReactNode; label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center py-1 min-h-[30px]">
      <div className="w-[88px] md:w-32 shrink-0 flex items-center gap-2" style={{ color: 'var(--text-muted)' }}>
        {icon}
        <span>{label}</span>
      </div>
      <div className="flex-1 min-w-0">{children}</div>
    </div>
  );
}

export function DocCanvas({ trip, days, role, online, totalCost, headcount, totals, expenses, mobile }: Props & { mobile?: boolean }) {
  const { repo, me } = useSession();
  const ui = useUi();
  const editable = canEdit(role);
  const save = (patch: Parameters<typeof repo.updateTrip>[1]) =>
    repo.updateTrip(trip.id, patch).catch((e: Error) => ui.toast(`저장 실패: ${e.message}`));

  const title = useSyncedField(trip.title, (v) => save({ title: v }));
  const emoji = useSyncedField(trip.emoji, (v) => save({ emoji: v || '✈️' }));

  const setDates = (startDate: string, endDate: string) => {
    if (!startDate || !endDate) return;
    if (endDate < startDate) endDate = startDate;
    save({ startDate, endDate });
  };

  const perPerson = Math.round(totals.sharedTotal / Math.max(1, headcount));

  return (
    <main
      className={`flex-1 min-w-0 overflow-y-auto ${mobile ? 'px-4 pt-4 pb-24' : 'px-6 sm:px-12 py-10'}`}
      style={{ backgroundColor: 'var(--bg-canvas)' }}
    >
      <div className="max-w-[780px] mx-auto">
        <div className="mb-6">
          <input
            aria-label="여행 이모지"
            disabled={!editable}
            value={emoji.value}
            onChange={(e) => emoji.onChange(e.target.value.slice(0, 8))}
            onFocus={emoji.onFocus}
            onBlur={emoji.onBlur}
            className="text-[40px] leading-none mb-3 bg-transparent outline-none w-20 rounded hover-bg"
          />
          <input
            aria-label="여행 제목"
            disabled={!editable}
            value={title.value}
            placeholder="제목 없음"
            onChange={(e) => title.onChange(e.target.value)}
            onFocus={title.onFocus}
            onBlur={title.onBlur}
            maxLength={200}
            className="block w-full text-[30px] sm:text-[34px] font-bold tracking-[-0.025em] leading-tight bg-transparent outline-none"
            style={{ color: 'var(--text-primary)' }}
          />
        </div>

        <div className="space-y-0.5 mb-7 pb-6 text-[13px]" style={{ borderBottom: '1px solid var(--border)' }}>
          <PropRow icon={<IconCalendar />} label="기간">
            {editable ? (
              <div className="flex items-center gap-1 flex-wrap">
                <input
                  type="date"
                  value={trip.startDate}
                  onChange={(e) => setDates(e.target.value, trip.endDate || e.target.value)}
                  className="notion-inline-input tabular-nums w-auto"
                />
                <span style={{ color: 'var(--text-muted)' }}>-</span>
                <input
                  type="date"
                  value={trip.endDate}
                  min={trip.startDate}
                  onChange={(e) => setDates(trip.startDate || e.target.value, e.target.value)}
                  className="notion-inline-input tabular-nums w-auto"
                />
                <span className="text-[12px]" style={{ color: 'var(--text-muted)' }}>
                  {formatTripPeriod(trip.startDate, trip.endDate).replace(/^.*\(/, '(')}
                </span>
              </div>
            ) : (
              <span className="tabular-nums px-1.5">{formatTripPeriod(trip.startDate, trip.endDate)}</span>
            )}
          </PropRow>

          <PropRow icon={<IconUsers />} label="동행자">
            <div className="flex items-center gap-1.5 flex-wrap px-1.5">
              {trip.memberUids.map((uid) => {
                const m = trip.members[uid];
                if (!m) return null;
                const r = roleOf(trip, uid);
                const isOnline = uid === me.uid || online.some((p) => p.uid === uid);
                return (
                  <span
                    key={uid}
                    className="inline-flex items-center gap-1 text-[12px] px-1.5 py-0.5 rounded"
                    style={{ backgroundColor: 'var(--bg-hover)' }}
                    title={`${m.email} · ${r === 'manager' ? 'Manager' : r === 'editor' ? 'Editor' : 'Viewer'}${isOnline ? ' · 온라인' : ''}`}
                  >
                    <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: memberColor(m.color) }} />
                    {uid === me.uid ? '나' : m.name}
                    {r === 'manager' && <span style={{ color: 'var(--text-muted)' }}>👑</span>}
                  </span>
                );
              })}
              <button
                onClick={() => ui.setShare(true, role === 'manager' ? 'invites' : 'members')}
                className="text-[12px] px-1.5 py-0.5 rounded hover-bg"
                style={{ color: 'var(--text-muted)' }}
              >
                {role === 'manager' ? '+ 초대' : '멤버 보기'}
              </button>
            </div>
          </PropRow>

          <PropRow icon={<IconDollar />} label="총 예상 예산">
            <div className="flex items-center gap-2 px-1.5 flex-wrap">
              <span className="font-medium tabular-nums">
                {formatKRW(totalCost)}
                <span className="font-normal" style={{ color: 'var(--text-muted)' }}>
                  {' '}
                  (공용 1인당 {formatKRW(perPerson)} · 내 부담 {formatKRW(totals.byPerson.get(me.uid)?.total ?? 0)})
                </span>
              </span>
              {editable && (
                <label className="flex items-center gap-1 text-[12px]" style={{ color: 'var(--text-muted)' }}>
                  <input
                    type="number"
                    min={1}
                    max={100}
                    value={trip.headcount ?? ''}
                    placeholder={String(trip.memberUids.length)}
                    onChange={(e) => {
                      const n = parseInt(e.target.value, 10);
                      save({ headcount: Number.isFinite(n) && n > 0 ? Math.min(n, 100) : null });
                    }}
                    className="notion-inline-input w-14 tabular-nums text-[12px]"
                    title="비워 두면 멤버 수로 나눕니다"
                  />
                  인 기준
                </label>
              )}
            </div>
          </PropRow>

          <PropRow icon={<IconClock />} label="현지 시간대">
            <div className="flex items-center gap-2 flex-wrap">
              <select
                disabled={!editable}
                value={trip.timeZone}
                onChange={(e) => save({ timeZone: e.target.value })}
                className="notion-inline-input w-auto"
                title="여행지의 시간대. 일정 시간은 이 현지 시간 기준이에요."
              >
                {!TIME_ZONES.some((z) => z.tz === trip.timeZone) && <option value={trip.timeZone}>{trip.timeZone}</option>}
                {TIME_ZONES.map((z) => (
                  <option key={z.tz} value={z.tz}>
                    {z.label} ({diffLabel(z.tz, trip.startDate).replace('한국보다 ', '').replace('한국과 ', '')})
                  </option>
                ))}
              </select>
              <span className="text-[12px] tabular-nums" style={{ color: 'var(--text-muted)' }}>
                현지시간 : {nowIn(trip.timeZone)} · {diffLabel(trip.timeZone, trip.startDate)}
              </span>
            </div>
          </PropRow>
        </div>

        <div className="flex items-center gap-1 mb-6" style={{ borderBottom: '1px solid var(--border)' }}>
          {(
            [
              ['timeline', '타임라인', <IconList key="i" />],
              ['table', '예산 표', <IconTable key="t" />],
              ['personal', '개인 소비 내역', <IconUsers key="p" size={14} />],
            ] as const
          )
            .filter(() => !mobile)
            .map(([key, label, icon]) => {
            const active = ui.dbView === key;
            return (
              <button
                key={key}
                onClick={() => ui.setDbView(key)}
                className="flex items-center gap-1.5 px-3 py-2 text-[13px] font-medium transition-colors"
                style={{
                  borderBottom: `2px solid ${active ? 'var(--text-primary)' : 'transparent'}`,
                  color: active ? 'var(--text-primary)' : 'var(--text-muted)',
                }}
              >
                {icon}
                <span>{label}</span>
              </button>
            );
          })}
          {ui.dbView === 'timeline' && diffToKorea(trip.timeZone, trip.startDate) !== 0 && (
            <div className="ml-auto flex items-center gap-1 pb-1 text-[12px]" title="일정 시간을 현지 시간 또는 한국 시간으로 보기 (시간 칸을 누르면 그 일정만 바꿔 볼 수 있어요)">
              {(
                [
                  ['local', '현지 시간'],
                  ['korea', '한국 시간'],
                ] as const
              ).map(([k, label]) => (
                <button
                  key={k}
                  onClick={() => ui.setTimeView(k)}
                  className="px-2 py-0.5 rounded"
                  style={{
                    backgroundColor: ui.timeView === k ? 'var(--bg-active)' : 'transparent',
                    color: ui.timeView === k ? 'var(--text-primary)' : 'var(--text-muted)',
                    fontWeight: ui.timeView === k ? 600 : 400,
                  }}
                >
                  {label}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="pb-20">
          {ui.dbView === 'timeline' ? (
            <TimelineView trip={trip} days={days} role={role} online={online} />
          ) : ui.dbView === 'table' ? (
            <TableView trip={trip} days={days} />
          ) : (
            <PersonalView trip={trip} days={days} totals={totals} expenses={expenses} />
          )}
        </div>
      </div>
    </main>
  );
}
