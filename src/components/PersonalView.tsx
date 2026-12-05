import { useState } from 'react';
import { useSession } from '../data/RepoContext';
import type { Expense, Item, Trip } from '../data/types';
import type { DayGroup } from '../hooks/useTripData';
import { PREPAID, UNDATED } from '../hooks/useTripData';
import { formatKRW } from '../lib/format';
import { prepaidParticipants, type TripTotals } from '../lib/split';
import { useUi } from '../state/ui';
import { Avatar } from './Avatar';
import { askConfirm } from './ConfirmDialog';

interface Props {
  trip: Trip;
  days: DayGroup[];
  totals: TripTotals;
  expenses: Expense[];
}

/**
 * 개인 소비 내역: members list → one member's page.
 * Schedule items are shared by everyone; here each person adds only their own spending,
 * which is added (+) to their own total.
 */
export function PersonalView({ trip, days, totals, expenses }: Props) {
  const { me } = useSession();
  const [who, setWho] = useState<string | null>(null);
  const members = [...trip.memberUids].sort((a, b) => (a === me.uid ? -1 : b === me.uid ? 1 : 0));

  if (who && trip.members[who]) {
    return <PersonPage trip={trip} days={days} totals={totals} expenses={expenses} uid={who} onBack={() => setWho(null)} />;
  }

  return (
    <div className="space-y-4">
      <p className="text-[12.5px] leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
        일정에 있는 비용은 모두 <b>공용</b>으로 나누고, 여기에는 각자 쓴 <b>개인 소비</b>만 적어요.
        이름을 누르면 그 사람의 내역을 볼 수 있고, 자기 내역만 추가·수정할 수 있어요.
      </p>
      {/* Phone: one card per member */}
      <div className="md:hidden rounded-md overflow-hidden" style={{ border: '1px solid var(--border)' }}>
        {members.map((uid, i) => {
          const m = trip.members[uid];
          const p = totals.byPerson.get(uid);
          if (!m || !p) return null;
          return (
            <button
              key={uid}
              onClick={() => setWho(uid)}
              className="w-full text-left px-3 py-2.5 hover-bg"
              style={{ borderTop: i ? '1px solid var(--border)' : undefined }}
            >
              <div className="flex items-center gap-2">
                <Avatar name={m.name} color={m.color} size={22} />
                <span className="font-medium text-[13.5px] flex-1 min-w-0 truncate">
                  {m.name}
                  {uid === me.uid && <span className="text-[11px] font-normal" style={{ color: 'var(--text-muted)' }}> (나)</span>}
                </span>
                <span className="text-[14px] font-bold tabular-nums">{formatKRW(p.total)}</span>
                <span style={{ color: 'var(--text-muted)' }}>›</span>
              </div>
              <div className="mt-1 pl-[30px] text-[11.5px] tabular-nums" style={{ color: 'var(--text-muted)' }}>
                공용 {formatKRW(p.shared)} · 사전결제 {formatKRW(p.prepaid)} · 개인 +{formatKRW(p.personal)}
              </div>
            </button>
          );
        })}
      </div>

      <div className="hidden md:block rounded-md overflow-hidden" style={{ border: '1px solid var(--border)' }}>
        <table className="w-full text-[13px] border-collapse">
          <thead>
            <tr style={{ backgroundColor: 'var(--bg-sidebar)', color: 'var(--text-muted)', borderBottom: '1px solid var(--border)' }}>
              <th className="py-2 px-3 text-left font-medium">이름</th>
              <th className="py-2 px-3 text-right font-medium">공용 분담</th>
              <th className="py-2 px-3 text-right font-medium">사전결제</th>
              <th className="py-2 px-3 text-right font-medium">+ 개인 소비</th>
              <th className="py-2 px-3 text-right font-medium">합계</th>
            </tr>
          </thead>
          <tbody>
            {members.map((uid) => {
              const m = trip.members[uid];
              const p = totals.byPerson.get(uid);
              if (!m || !p) return null;
              return (
                <tr
                  key={uid}
                  onClick={() => setWho(uid)}
                  className="cursor-pointer hover-bg"
                  style={{ borderBottom: '1px solid var(--border)' }}
                  title={`${m.name}의 개인 소비 내역 보기`}
                >
                  <td className="py-2 px-3">
                    <span className="flex items-center gap-2">
                      <Avatar name={m.name} color={m.color} size={20} />
                      <span className="font-medium">{m.name}</span>
                      {uid === me.uid && (
                        <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                          (나)
                        </span>
                      )}
                      <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                        ›
                      </span>
                    </span>
                  </td>
                  <td className="py-2 px-3 text-right tabular-nums" style={{ color: 'var(--text-secondary)' }}>
                    {formatKRW(p.shared)}
                  </td>
                  <td className="py-2 px-3 text-right tabular-nums" style={{ color: 'var(--text-secondary)' }}>
                    {formatKRW(p.prepaid)}
                  </td>
                  <td className="py-2 px-3 text-right tabular-nums" style={{ color: 'var(--text-secondary)' }}>
                    + {formatKRW(p.personal)}
                  </td>
                  <td className="py-2 px-3 text-right tabular-nums font-semibold">{formatKRW(p.total)}</td>
                </tr>
              );
            })}
          </tbody>
          <tfoot>
            <tr style={{ backgroundColor: 'var(--bg-sidebar)' }}>
              <td className="py-2 px-3 text-[12px]" style={{ color: 'var(--text-muted)' }}>
                전체 (공용 {totals.headcount}인 기준)
              </td>
              <td className="py-2 px-3 text-right tabular-nums text-[12px]">{formatKRW(totals.sharedTotal)}</td>
              <td className="py-2 px-3 text-right tabular-nums text-[12px]">{formatKRW(totals.prepaidTotal)}</td>
              <td className="py-2 px-3 text-right tabular-nums text-[12px]">+ {formatKRW(totals.personalTotal)}</td>
              <td className="py-2 px-3 text-right tabular-nums font-semibold">
                {formatKRW(totals.commonTotal + totals.personalTotal)}
              </td>
            </tr>
          </tfoot>
        </table>
      </div>
      {trip.headcount && trip.headcount !== trip.memberUids.length && (
        <p className="text-[11.5px]" style={{ color: 'var(--text-muted)' }}>
          공용 비용은 "총 예상 예산"의 인원 기준({trip.headcount}명)으로 나눴어요. 앱 멤버는 {trip.memberUids.length}명이에요.
        </p>
      )}
    </div>
  );
}

function PersonPage({
  trip,
  days,
  totals,
  expenses,
  uid,
  onBack,
}: Props & { uid: string; onBack: () => void }) {
  const { repo, me } = useSession();
  const ui = useUi();
  const mine = uid === me.uid;
  const m = trip.members[uid];
  const p = totals.byPerson.get(uid);
  const list = expenses.filter((e) => e.ownerUid === uid);
  const prepaidItems: Item[] = (days.find((d) => d.key === PREPAID)?.items ?? []).filter(
    (it) => !it.cancelled && prepaidParticipants(trip, it).includes(uid),
  );
  const dayOptions = days.filter((d) => d.key !== PREPAID && d.key !== UNDATED);

  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState<string>(dayOptions[0]?.key ?? '');
  const [memo, setMemo] = useState('');
  const [busy, setBusy] = useState(false);

  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    const t = title.trim();
    const n = Math.max(0, Math.round(Number(amount.replace(/[^0-9.]/g, '')) || 0));
    if (!t || !n) return ui.toast('항목과 금액을 입력해 주세요.');
    setBusy(true);
    try {
      await repo.addExpense(me, trip.id, { title: t.slice(0, 200), amount: n, date: date || null, memo: memo.trim().slice(0, 500) });
      setTitle('');
      setAmount('');
      setMemo('');
    } catch (err) {
      ui.toast(`추가하지 못했어요: ${(err as Error).message}`);
    } finally {
      setBusy(false);
    }
  };

  const remove = async (x: Expense) => {
    if (!(await askConfirm(`"${x.title}" 내역을 삭제할까요?`))) return;
    await repo.deleteExpense(trip.id, x.id).catch((err: Error) => ui.toast(`삭제하지 못했어요: ${err.message}`));
  };

  const dayLabel = (iso: string | null) => {
    const d = days.find((x) => x.key === iso);
    return d ? `${d.short}` : '날짜 없음';
  };

  if (!m || !p) return null;

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-1.5 text-[13px]">
        <button onClick={onBack} className="px-1.5 py-0.5 rounded hover-bg" style={{ color: 'var(--text-secondary)' }}>
          ← 개인 소비 내역
        </button>
        <span style={{ color: 'var(--text-muted)' }}>/</span>
        <span className="flex items-center gap-1.5 font-semibold">
          <Avatar name={m.name} color={m.color} size={20} />
          {m.name}
          {mine && <span className="font-normal text-[12px]" style={{ color: 'var(--text-muted)' }}>(나)</span>}
        </span>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        {(
          [
            ['공용 분담', p.shared],
            ['사전결제', p.prepaid],
            ['+ 개인 소비', p.personal],
            ['합계', p.total],
          ] as const
        ).map(([label, v], i) => (
          <div
            key={label}
            className="rounded-md px-3 py-2"
            style={{ border: '1px solid var(--border)', backgroundColor: i === 3 ? 'var(--bg-sidebar)' : undefined }}
          >
            <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
              {label}
            </div>
            <div className={`tabular-nums ${i === 3 ? 'text-[16px] font-bold' : 'text-[14px] font-semibold'}`}>{formatKRW(v)}</div>
          </div>
        ))}
      </div>

      <div>
        <div className="text-[12.5px] font-semibold mb-1.5">개인 소비</div>
        {mine && (
          <form onSubmit={add} className="flex flex-wrap gap-1.5 mb-2">
            <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="무엇에 썼나요 (예: 기념품)" className="field flex-1 min-w-[160px]" maxLength={200} />
            <input
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              inputMode="numeric"
              placeholder="금액"
              className="field w-28 tabular-nums"
            />
            <select value={date} onChange={(e) => setDate(e.target.value)} className="field w-auto">
              {dayOptions.map((d) => (
                <option key={d.key} value={d.key}>
                  {d.short}
                </option>
              ))}
              <option value="">날짜 없음</option>
            </select>
            <input value={memo} onChange={(e) => setMemo(e.target.value)} placeholder="메모 (선택)" className="field w-40" maxLength={500} />
            <button type="submit" disabled={busy} className="btn-primary text-[12.5px] px-3">
              + 추가
            </button>
          </form>
        )}
        <div className="rounded-md overflow-hidden" style={{ border: '1px solid var(--border)' }}>
          {list.length === 0 && (
            <div className="px-3 py-4 text-[12.5px] text-center" style={{ color: 'var(--text-muted)' }}>
              {mine ? '아직 개인 소비 내역이 없어요. 위에서 추가해 보세요.' : '아직 개인 소비 내역이 없어요.'}
            </div>
          )}
          {list.map((x, i) => (
            <div
              key={x.id}
              className="flex items-center gap-3 px-3 py-2 text-[13px]"
              style={{ borderTop: i ? '1px solid var(--border)' : undefined }}
            >
              <span className="w-14 shrink-0 text-[11.5px]" style={{ color: 'var(--text-muted)' }}>
                {dayLabel(x.date)}
              </span>
              <span className="flex-1 min-w-0">
                <span className="font-medium">{x.title}</span>
                {x.memo && (
                  <span className="ml-2 text-[12px]" style={{ color: 'var(--text-muted)' }}>
                    {x.memo}
                  </span>
                )}
              </span>
              <span className="tabular-nums">{formatKRW(x.amount)}</span>
              {mine && (
                <button onClick={() => void remove(x)} className="text-[11.5px] px-1.5 py-0.5 rounded hover-bg" style={{ color: 'var(--danger)' }}>
                  삭제
                </button>
              )}
            </div>
          ))}
        </div>
      </div>

      {prepaidItems.length > 0 && (
        <div>
          <div className="text-[12.5px] font-semibold mb-1.5">참여한 사전결제</div>
          <div className="rounded-md overflow-hidden text-[13px]" style={{ border: '1px solid var(--border)' }}>
            {prepaidItems.map((it, i) => {
              const n = prepaidParticipants(trip, it).length;
              return (
                <div key={it.id} className="flex items-center gap-3 px-3 py-2" style={{ borderTop: i ? '1px solid var(--border)' : undefined }}>
                  <span className="flex-1 min-w-0 truncate">{it.title}</span>
                  <span className="text-[11.5px]" style={{ color: 'var(--text-muted)' }}>
                    {formatKRW(it.cost)} ÷ {n}명
                  </span>
                  <span className="tabular-nums font-medium">{formatKRW(Math.round(it.cost / n))}</span>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
