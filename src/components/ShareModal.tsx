import { useEffect, useState } from 'react';
import { useSession } from '../data/RepoContext';
import type { Invite, InviteRole, Role, Trip } from '../data/types';
import { ROLE_DESC, ROLE_LABEL, roleOf } from '../data/types';
import { formatTripPeriod } from '../lib/dates';
import { isValidEmail } from '../lib/format';
import { useUi } from '../state/ui';
import { Avatar } from './Avatar';
import { IconLock } from './Icons';
import { Modal } from './Modal';
import { RolePill } from './Pill';

interface Props {
  trip: Trip;
  role: Role | null;
  onLeft: () => void;
}

const copy = async (text: string) => {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
};

export function ShareModal({ trip, role, onLeft }: Props) {
  const { repo, me } = useSession();
  const ui = useUi();
  const isManager = role === 'manager';
  const [email, setEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<InviteRole>('editor');
  const [pending, setPending] = useState<Invite[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (!ui.shareOpen || !isManager) return;
    return repo.watchTripInvites(me, trip.id, setPending);
  }, [repo, me, trip.id, isManager, ui.shareOpen]);

  const inviteText = (to: string) =>
    `${me.name}님이 TripLog 여행 "${trip.emoji} ${trip.title}"(${formatTripPeriod(trip.startDate, trip.endDate)})에 초대했어요.\n` +
    `TripLog 앱에서 ${to} Google 계정으로 로그인하면 "받은 초대"에서 수락할 수 있어요.`;

  const act = async (fn: () => Promise<unknown>, ok?: string) => {
    setErr(null);
    setBusy(true);
    try {
      await fn();
      if (ok) ui.toast(ok);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const submitInvite = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = email.trim().toLowerCase();
    if (!isValidEmail(clean)) return setErr('이메일 주소를 확인해 주세요.');
    if (Object.values(trip.members).some((m) => m.email === clean)) return setErr('이미 이 여행의 멤버입니다.');
    void act(async () => {
      await repo.inviteMember(me, trip, clean, inviteRole);
      setEmail('');
      const copied = await copy(inviteText(clean));
      ui.toast(copied ? '초대했어요. 안내 메시지를 복사했으니 메신저로 보내 주세요.' : '초대했어요.');
    });
  };

  const members = [...trip.memberUids].sort((a, b) => {
    const rank = (u: string) => ({ manager: 0, editor: 1, viewer: 2 })[roleOf(trip, u) ?? 'viewer'];
    return rank(a) - rank(b);
  });

  return (
    <Modal open={ui.shareOpen} onClose={() => ui.setShare(false)} width={480}>
      <div className="flex items-center justify-between px-5 pt-5 pb-3">
        <span className="text-[14px] font-semibold">멤버 및 초대</span>
        <button onClick={() => ui.setShare(false)} className="text-[13px] px-1.5 py-0.5 rounded hover-bg" style={{ color: 'var(--text-muted)' }}>
          ✕
        </button>
      </div>

      <div className="px-5 pb-5 overflow-y-auto space-y-5">
        <p className="text-[12.5px] leading-relaxed flex gap-1.5" style={{ color: 'var(--text-secondary)' }}>
          <span className="mt-0.5 shrink-0">
            <IconLock />
          </span>
          초대받은 멤버만 이 여행을 볼 수 있습니다. 링크가 있어도 초대받지 않은 계정은 열 수 없어요.
        </p>

        {isManager && (
          <form onSubmit={submitInvite} className="space-y-2">
            <div className="flex gap-2">
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="초대할 Google 계정 이메일"
                className="field flex-1"
              />
              <select value={inviteRole} onChange={(e) => setInviteRole(e.target.value as InviteRole)} className="field w-auto">
                <option value="editor">Editor</option>
                <option value="viewer">Viewer</option>
              </select>
              <button type="submit" disabled={busy || !email.trim()} className="btn-primary text-[12.5px] px-3 shrink-0">
                초대
              </button>
            </div>
            <p className="text-[11.5px]" style={{ color: 'var(--text-muted)' }}>
              {ROLE_LABEL[inviteRole]}: {ROLE_DESC[inviteRole]}
            </p>
          </form>
        )}

        {err && (
          <div className="text-[12px] px-2.5 py-1.5 rounded" style={{ backgroundColor: 'var(--pill-amber-bg)', color: 'var(--pill-amber-text)' }}>
            {err}
          </div>
        )}

        <div>
          <div className="text-[11px] font-semibold mb-1.5" style={{ color: 'var(--text-muted)' }}>
            멤버 {members.length}명
          </div>
          <div className="space-y-0.5">
            {members.map((uid) => {
              const m = trip.members[uid];
              const r = roleOf(trip, uid);
              if (!m || !r) return null;
              const self = uid === me.uid;
              return (
                <div key={uid} className="flex items-center gap-2.5 px-2 py-1.5 rounded-md hover-bg">
                  <Avatar name={m.name} color={m.color} size={26} />
                  <div className="flex-1 min-w-0">
                    <div className="text-[13px] font-medium truncate">
                      {m.name} {self && <span style={{ color: 'var(--text-muted)' }}>(나)</span>}
                    </div>
                    <div className="text-[11.5px] truncate" style={{ color: 'var(--text-muted)' }}>
                      {m.email}
                    </div>
                  </div>
                  {isManager && r !== 'manager' ? (
                    <div className="flex items-center gap-1">
                      <select
                        value={r}
                        disabled={busy}
                        onChange={(e) => act(() => repo.setMemberRole(trip, uid, e.target.value as InviteRole), '역할을 바꿨어요.')}
                        className="field w-auto text-[12px] py-1"
                      >
                        <option value="editor">Editor</option>
                        <option value="viewer">Viewer</option>
                      </select>
                      <MemberMenu
                        onTransfer={() => {
                          if (confirm(`${m.name}님에게 Manager를 넘길까요?\nManager는 한 명뿐이라, 넘기면 나는 Editor가 됩니다.`)) {
                            void act(() => repo.transferManager(trip, uid), `${m.name}님이 이제 Manager입니다.`);
                          }
                        }}
                        onRemove={() => {
                          if (confirm(`${m.name}님을 이 여행에서 내보낼까요?`)) {
                            void act(() => repo.removeMember(trip, uid), '멤버를 내보냈어요.');
                          }
                        }}
                      />
                    </div>
                  ) : (
                    <RolePill role={r} />
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {isManager && pending.length > 0 && (
          <div>
            <div className="text-[11px] font-semibold mb-1.5" style={{ color: 'var(--text-muted)' }}>
              수락 대기 중인 초대
            </div>
            <div className="space-y-0.5">
              {pending.map((inv) => (
                <div key={inv.id} className="flex items-center gap-2 px-2 py-1.5 rounded-md hover-bg text-[12.5px]">
                  <span className="flex-1 truncate">{inv.email}</span>
                  <RolePill role={inv.role} />
                  <button
                    onClick={async () => ui.toast((await copy(inviteText(inv.email))) ? '안내 메시지를 복사했어요.' : '복사하지 못했어요.')}
                    className="text-[11.5px] px-1.5 py-0.5 rounded hover-bg"
                    style={{ color: 'var(--accent)' }}
                  >
                    안내 복사
                  </button>
                  <button
                    onClick={() => act(() => repo.revokeInvite(inv.id), '초대를 취소했어요.')}
                    className="text-[11.5px] px-1.5 py-0.5 rounded hover-bg"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    취소
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="pt-3 flex justify-end" style={{ borderTop: '1px solid var(--border)' }}>
          {isManager ? (
            <button
              disabled={busy}
              onClick={() => {
                if (confirm(`"${trip.title}" 여행을 완전히 삭제할까요?\n모든 일정, 댓글, 후보지가 함께 삭제되고 되돌릴 수 없습니다.`)) {
                  void act(async () => {
                    await repo.deleteTrip(trip);
                    ui.setShare(false);
                    onLeft();
                  }, '여행을 삭제했어요.');
                }
              }}
              className="text-[12px] px-2 py-1 rounded hover-bg"
              style={{ color: 'var(--danger)' }}
            >
              여행 삭제
            </button>
          ) : (
            <button
              disabled={busy}
              onClick={() => {
                if (confirm('이 여행에서 나갈까요? 다시 들어오려면 Manager의 초대가 필요합니다.')) {
                  void act(async () => {
                    await repo.leaveTrip(me, trip);
                    ui.setShare(false);
                    onLeft();
                  }, '여행에서 나왔어요.');
                }
              }}
              className="text-[12px] px-2 py-1 rounded hover-bg"
              style={{ color: 'var(--danger)' }}
            >
              여행에서 나가기
            </button>
          )}
        </div>
      </div>
    </Modal>
  );
}

function MemberMenu({ onTransfer, onRemove }: { onTransfer: () => void; onRemove: () => void }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="relative">
      <button
        onClick={() => setOpen((v) => !v)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        className="px-1.5 py-1 rounded hover-bg text-[13px]"
        style={{ color: 'var(--text-muted)' }}
        title="더 보기"
      >
        ⋯
      </button>
      {open && (
        <div
          className="absolute right-0 top-full mt-1 z-10 w-40 rounded-md p-1 text-[12.5px]"
          style={{ backgroundColor: 'var(--bg-canvas)', boxShadow: 'var(--modal-shadow)' }}
        >
          <button onMouseDown={onTransfer} className="w-full text-left px-2 py-1.5 rounded hover-bg">
            👑 Manager 넘기기
          </button>
          <button onMouseDown={onRemove} className="w-full text-left px-2 py-1.5 rounded hover-bg" style={{ color: 'var(--danger)' }}>
            내보내기
          </button>
        </div>
      )}
    </div>
  );
}
