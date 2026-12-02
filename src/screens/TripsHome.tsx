import { useEffect, useState } from 'react';
import { Avatar } from '../components/Avatar';
import { IconGear, IconMoon, IconPlus, IconSun } from '../components/Icons';
import { Modal } from '../components/Modal';
import { RolePill } from '../components/Pill';
import { useSession } from '../data/RepoContext';
import type { Invite, Trip } from '../data/types';
import { ROLE_LABEL, roleOf } from '../data/types';
import { formatTripPeriod, relativeTime, toISODate } from '../lib/dates';
import { useUi } from '../state/ui';
import { askConfirm } from '../components/ConfirmDialog';

export function TripsHome({ onOpen }: { onOpen: (tripId: string) => void }) {
  const { repo, me, demo, signOut, isOwner } = useSession();
  const ui = useUi();
  const [trips, setTrips] = useState<Trip[] | null>(null);
  const [invites, setInvites] = useState<Invite[]>([]);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const onErr = (e: Error) =>
      setError(
        /permission/i.test(e.message)
          ? '권한이 없어 불러오지 못했어요. 최신 firestore.rules가 게시됐는지 확인한 뒤 새로고침(F5)해 주세요.'
          : e.message,
      );
    const a = repo.watchMyTrips(me, setTrips, onErr);
    const b = repo.watchMyInvites(me, setInvites, onErr);
    return () => {
      a();
      b();
    };
  }, [repo, me]);

  const removeTrip = async (t: Trip) => {
    const ok = await askConfirm(
      `"${t.title || '제목 없음'}" 여행을 삭제할까요?

모든 일정, 댓글, 후보지가 함께 지워지고 멤버 모두에게서 사라집니다. 되돌릴 수 없어요.`,
    );
    if (!ok) return;
    try {
      if (t.managerUid === me.uid) await repo.deleteTrip(t);
      else await repo.adminDeleteTrip(t);
      ui.toast('여행을 삭제했어요.');
    } catch (e) {
      setError(`삭제하지 못했어요: ${(e as Error).message}`);
    }
  };

  const respond = async (inv: Invite, accept: boolean) => {
    try {
      if (accept) {
        await repo.acceptInvite(me, inv);
        ui.toast(`"${inv.tripTitle}"에 참여했어요.`);
      } else {
        await repo.declineInvite(inv);
        ui.toast('초대를 거절했어요.');
      }
    } catch (e) {
      setError((e as Error).message);
    }
  };

  return (
    <div className="h-screen flex flex-col">
      <header className="h-11 shrink-0 flex items-center justify-between px-4" style={{ borderBottom: '1px solid var(--border)' }}>
        <div className="flex items-center gap-2">
          {/* Left empty on purpose: the window title bar already shows the logo and TripLog. */}
          {demo && (
            <span className="text-[11px] px-1.5 py-0.5 rounded" style={{ backgroundColor: 'var(--pill-amber-bg)', color: 'var(--pill-amber-text)' }}>
              데모 모드
            </span>
          )}
        </div>
        <div className="flex items-center gap-1.5">
          <button onClick={() => ui.setSettings(true)} className="p-1.5 rounded hover-bg" style={{ color: 'var(--text-secondary)' }} title="설정 · 사용량">
            <IconGear size={15} />
          </button>
          <button onClick={ui.toggleTheme} className="p-1.5 rounded hover-bg" style={{ color: 'var(--text-secondary)' }} title="라이트/다크 모드 전환">
            {ui.theme === 'light' ? <IconMoon /> : <IconSun />}
          </button>
          <span className="text-[12.5px] mx-1" style={{ color: 'var(--text-secondary)' }}>
            {me.email}
          </span>
          {!demo && (
            <button onClick={signOut} className="text-[12.5px] px-2 py-1 rounded hover-bg" style={{ color: 'var(--text-secondary)' }}>
              로그아웃
            </button>
          )}
        </div>
      </header>

      <main className="flex-1 overflow-y-auto px-6 sm:px-12 py-10 flex flex-col">
        <div className="max-w-[880px] w-full mx-auto space-y-10">
          {demo && (
            <div className="text-[12.5px] leading-relaxed px-3 py-2.5 rounded-md" style={{ backgroundColor: 'var(--bg-sidebar)', color: 'var(--text-secondary)' }}>
              Firebase가 아직 연결되지 않아 <b>데모 모드</b>로 실행 중입니다. 화면과 기능을 둘러볼 수 있지만 데이터는 저장되지 않고,
              다른 사람과 공유되지 않아요. <code>.env</code>에 Firebase 값을 넣으면 Google 로그인과 실시간 공유가 켜집니다.
            </div>
          )}

          {error && (
            <div className="text-[12.5px] px-3 py-2 rounded-md" style={{ backgroundColor: 'var(--pill-amber-bg)', color: 'var(--pill-amber-text)' }}>
              {error}
            </div>
          )}

          {invites.length > 0 && (
            <section>
              <h2 className="text-[15px] font-semibold mb-2">받은 초대</h2>
              <div className="space-y-1.5">
                {invites.map((inv) => (
                  <div
                    key={inv.id}
                    className="flex items-center gap-3 px-3 py-2.5 rounded-md"
                    style={{ border: '1px solid var(--border)' }}
                  >
                    <span className="text-[22px]">{inv.tripEmoji}</span>
                    <div className="flex-1 min-w-0">
                      <div className="text-[13.5px] font-medium truncate">{inv.tripTitle}</div>
                      <div className="text-[12px]" style={{ color: 'var(--text-muted)' }}>
                        {inv.invitedByName}님이 {ROLE_LABEL[inv.role]}(으)로 초대 · {relativeTime(inv.createdAt)}
                      </div>
                    </div>
                    <button onClick={() => respond(inv, false)} className="text-[12.5px] px-2.5 py-1 rounded hover-bg" style={{ color: 'var(--text-secondary)' }}>
                      거절
                    </button>
                    <button onClick={() => respond(inv, true)} className="btn-primary text-[12.5px] px-3 py-1">
                      수락
                    </button>
                  </div>
                ))}
              </div>
            </section>
          )}

          <section>
            <div className="flex items-end justify-between mb-3">
              <h1 className="text-[30px] font-bold tracking-[-0.025em]">내 여행</h1>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              <button
                onClick={() => setCreating(true)}
                className="h-[132px] rounded-lg flex flex-col items-center justify-center gap-1.5 text-[13px] hover-bg"
                style={{ border: '1px dashed var(--border)', color: 'var(--text-muted)' }}
              >
                <IconPlus size={18} />새 여행 만들기
              </button>
              {trips === null && (
                <div className="h-[132px] flex items-center justify-center text-[12.5px]" style={{ color: 'var(--text-muted)' }}>
                  불러오는 중...
                </div>
              )}
              {trips?.map((t) => {
                const r = roleOf(t, me.uid);
                return (
                  <div
                    key={t.id}
                    role="button"
                    tabIndex={0}
                    onClick={() => onOpen(t.id)}
                    onKeyDown={(e) => e.key === 'Enter' && onOpen(t.id)}
                    className="trip-card group h-[132px] text-left rounded-lg p-3.5 flex flex-col hover-bg cursor-pointer"
                    style={{ border: '1px solid var(--border)' }}
                  >
                    <div className="flex items-start justify-between">
                      <span className="text-[26px] leading-none">{t.emoji}</span>
                      <span className="flex items-center gap-1">
                        {(r === 'manager' || isOwner) && (
                          <button
                            title={r === 'manager' ? '여행 삭제 (Manager)' : '여행 삭제 (앱 관리자)'}
                            onClick={(e) => {
                              e.stopPropagation();
                              void removeTrip(t);
                            }}
                            className="opacity-0 group-hover:opacity-100 focus:opacity-100 text-[11.5px] px-1.5 py-0.5 rounded transition-opacity"
                            style={{ color: 'var(--danger)', backgroundColor: 'var(--bg-canvas)', border: '1px solid var(--border)' }}
                          >
                            삭제
                          </button>
                        )}
                        {r && <RolePill role={r} />}
                      </span>
                    </div>
                    <div className="mt-2 text-[14px] font-semibold truncate w-full">{t.title || '제목 없음'}</div>
                    <div className="text-[12px] tabular-nums" style={{ color: 'var(--text-muted)' }}>
                      {formatTripPeriod(t.startDate, t.endDate)}
                    </div>
                    <div className="mt-auto flex -space-x-1">
                      {t.memberUids.slice(0, 6).map((uid) => {
                        const m = t.members[uid];
                        return m ? <Avatar key={uid} name={m.name} color={m.color} size={20} ring /> : null;
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </div>

        {/* Tagline in the empty space below the trips */}
        <div className="flex-1 min-h-[160px] flex items-center justify-center py-10 select-none">
          <p
            className="text-center text-[26px] sm:text-[30px] font-bold tracking-[-0.02em] leading-snug"
            style={{ color: 'var(--text-muted)' }}
          >
            당신을 위한, 우리를 위한
            <br />
            트립로그
          </p>
        </div>
      </main>

      <NewTripModal
        open={creating}
        onClose={() => setCreating(false)}
        onCreate={async (input) => {
          const id = await repo.createTrip(me, input);
          setCreating(false);
          onOpen(id);
        }}
      />
    </div>
  );
}

function NewTripModal({
  open,
  onClose,
  onCreate,
}: {
  open: boolean;
  onClose: () => void;
  onCreate: (input: { title: string; emoji: string; startDate: string; endDate: string; timezoneNote: string }) => Promise<void>;
}) {
  const today = toISODate(new Date());
  const [title, setTitle] = useState('');
  const [emoji, setEmoji] = useState('✈️');
  const [startDate, setStart] = useState(today);
  const [endDate, setEnd] = useState(today);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return setErr('여행 이름을 입력해 주세요.');
    setBusy(true);
    setErr(null);
    try {
      await onCreate({
        title: title.trim(),
        emoji: emoji.trim() || '✈️',
        startDate,
        endDate: endDate < startDate ? startDate : endDate,
        timezoneNote: '',
      });
      setTitle('');
    } catch (e2) {
      setErr((e2 as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} width={420}>
      <form onSubmit={submit} className="p-5 space-y-4">
        <div className="text-[14px] font-semibold">새 여행 만들기</div>
        <div className="flex gap-2">
          <input value={emoji} onChange={(e) => setEmoji(e.target.value.slice(0, 8))} className="field w-14 text-center text-[18px]" aria-label="이모지" />
          <input autoFocus value={title} onChange={(e) => setTitle(e.target.value)} placeholder="예: 도쿄 3박 4일" className="field flex-1" maxLength={200} />
        </div>
        <div className="flex items-center gap-2 text-[12.5px]">
          <input type="date" value={startDate} onChange={(e) => setStart(e.target.value)} className="field" />
          <span style={{ color: 'var(--text-muted)' }}>-</span>
          <input type="date" value={endDate} min={startDate} onChange={(e) => setEnd(e.target.value)} className="field" />
        </div>
        <p className="text-[11.5px]" style={{ color: 'var(--text-muted)' }}>
          만든 사람이 이 여행의 Manager가 됩니다. 멤버는 만든 뒤 "공유"에서 초대할 수 있어요.
        </p>
        {err && (
          <div className="text-[12px]" style={{ color: 'var(--danger)' }}>
            {err}
          </div>
        )}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="text-[13px] px-3 py-1.5 rounded hover-bg" style={{ color: 'var(--text-secondary)' }}>
            취소
          </button>
          <button type="submit" disabled={busy} className="btn-primary text-[13px] px-3 py-1.5">
            만들기
          </button>
        </div>
      </form>
    </Modal>
  );
}
