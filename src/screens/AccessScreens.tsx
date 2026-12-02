import { useEffect, useState } from 'react';
import type { Repo } from '../data/repo';
import type { AppConfig, Me, UserAccount } from '../data/types';

function Frame({ icon, title, children, onSignOut }: { icon: string; title: string; children: React.ReactNode; onSignOut: () => void }) {
  return (
    <div className="h-screen flex items-center justify-center px-4">
      <div className="w-full max-w-[420px] text-center space-y-5">
        <div className="text-[40px]">{icon}</div>
        <h1 className="text-[20px] font-bold tracking-[-0.02em]">{title}</h1>
        <div className="text-[13px] leading-relaxed space-y-3" style={{ color: 'var(--text-secondary)' }}>
          {children}
        </div>
        <button onClick={onSignOut} className="text-[12.5px] px-3 py-1.5 rounded hover-bg" style={{ color: 'var(--text-muted)' }}>
          ← 로그인 화면으로 (다른 계정으로 로그인)
        </button>
      </div>
    </div>
  );
}

/** Shown once, to the very first person who signs in after the Firebase project is set up. */
export function ClaimOwnerScreen({ repo, me, onSignOut }: { repo: Repo; me: Me; onSignOut: () => void }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  return (
    <Frame icon="🔑" title="이 TripLog의 관리자 등록" onSignOut={onSignOut}>
      <p>
        아직 관리자가 없어요. Firebase 프로젝트를 만든 분이라면 <b>{me.email}</b> 계정을 관리자로 등록하세요.
      </p>
      <p>관리자가 승인한 사람만 TripLog를 쓸 수 있어서, 허락 없이 무료 사용량을 쓰는 걸 막을 수 있어요. 관리자는 나중에 바꿀 수 없습니다.</p>
      <button
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          setErr(null);
          try {
            await repo.claimOwner(me);
          } catch (e) {
            setErr((e as Error).message);
            setBusy(false);
          }
        }}
        className="btn-primary text-[13.5px] px-4 py-2 w-full"
      >
        내가 관리자입니다
      </button>
      {err && <p style={{ color: 'var(--danger)' }}>{err}</p>}
    </Frame>
  );
}

/** Signed in but not approved yet. Updates live when the owner approves. */
export function PendingScreen({
  repo,
  me,
  config,
  account,
  onSignOut,
}: {
  repo: Repo;
  me: Me;
  config: AppConfig;
  account: UserAccount | null;
  onSignOut: () => void;
}) {
  const [err, setErr] = useState<string | null>(null);

  // First visit: register the request (auto-approved if a pending invite exists and the owner allows it).
  useEffect(() => {
    if (account) return;
    repo.requestAccess(me, config).catch((e: Error) => setErr(e.message));
  }, [repo, me, config, account]);

  // While waiting, watch my invites live: as soon as a Manager invites this email,
  // approve automatically (when the owner allows it). Invites are readable before approval.
  const [checking, setChecking] = useState(false);
  const tryInvite = async () => {
    setChecking(true);
    try {
      const ok = await repo.approveViaInvite(me, config);
      if (!ok) setErr(null);
      return ok;
    } catch (e) {
      setErr((e as Error).message);
      return false;
    } finally {
      setChecking(false);
    }
  };
  useEffect(() => {
    if (!account || account.status !== 'pending' || !config.autoApproveInvited) return;
    return repo.watchMyInvites(
      me,
      (invites) => {
        if (invites.length > 0) void tryInvite();
      },
      (e) => setErr(e.message),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [repo, me, config.autoApproveInvited, account?.status]);

  if (account?.status === 'blocked') {
    return (
      <Frame icon="🚫" title="사용이 허용되지 않았어요" onSignOut={onSignOut}>
        <p>
          <b>{me.email}</b> 계정은 관리자가 사용을 허용하지 않았어요. 필요하면 관리자에게 직접 문의해 주세요.
        </p>
      </Frame>
    );
  }

  return (
    <Frame icon="⏳" title="관리자 승인을 기다리고 있어요" onSignOut={onSignOut}>
      <p>
        <b>{me.email}</b> 계정으로 사용 신청을 보냈어요. 관리자가 승인하면 이 화면이 자동으로 바뀝니다.
      </p>
      {config.autoApproveInvited && (
        <p style={{ color: 'var(--text-muted)' }}>여행에 초대받은 계정이라면 자동으로 승인돼요. 초대를 받았는데 계속 이 화면이면 초대받은 이메일과 같은 계정인지 확인해 주세요.</p>
      )}
      {config.autoApproveInvited && (
        <button
          onClick={() => void tryInvite()}
          disabled={checking}
          className="text-[12.5px] px-3 py-1.5 rounded hover-bg"
          style={{ color: 'var(--accent)', border: '1px solid var(--border)' }}
        >
          {checking ? '확인 중...' : '초대 받았는지 다시 확인'}
        </button>
      )}
      {err && <p style={{ color: 'var(--danger)' }}>문제가 생겼어요: {err}</p>}
    </Frame>
  );
}
