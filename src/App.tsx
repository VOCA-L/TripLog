import { useEffect, useMemo, useState } from 'react';
import { ConfirmDialogHost } from './components/ConfirmDialog';
import { SettingsModal } from './components/SettingsModal';
import { Toasts } from './components/Toasts';
import { UpdateBanner } from './components/UpdateBanner';
import { UpdateGate } from './components/UpdateGate';
import { FirestoreRepo } from './data/firestoreRepo';
import { DEMO_ME, MemoryRepo } from './data/memoryRepo';
import { SessionContext, type Session } from './data/RepoContext';
import type { AppConfig, Me, UserAccount } from './data/types';
import { signOut, watchAuth } from './lib/auth';
import { isFirebaseConfigured } from './lib/firebase';
import { usage } from './lib/usage';
import { ClaimOwnerScreen, PendingScreen } from './screens/AccessScreens';
import { LoginScreen } from './screens/LoginScreen';
import { TripsHome } from './screens/TripsHome';
import { TripWorkspace } from './screens/TripWorkspace';

function Shell() {
  const [openTrip, setOpenTrip] = useState<string | null>(null);
  return (
    <>
      {openTrip ? <TripWorkspace tripId={openTrip} onHome={() => setOpenTrip(null)} /> : <TripsHome onOpen={setOpenTrip} />}
      <SettingsModal />
    </>
  );
}

function Loading() {
  return (
    <div className="h-screen flex items-center justify-center text-[13px]" style={{ color: 'var(--text-muted)' }}>
      불러오는 중...
    </div>
  );
}

/** Offline demo: no Firebase project yet, sample data only. The demo user is the owner. */
function DemoApp() {
  const session = useMemo<Session>(
    () => ({
      repo: new MemoryRepo(),
      me: DEMO_ME,
      demo: true,
      config: { ownerUid: DEMO_ME.uid, autoApproveInvited: true },
      isOwner: true,
      signOut: async () => undefined,
    }),
    [],
  );
  return (
    <SessionContext.Provider value={session}>
      <Shell />
    </SessionContext.Provider>
  );
}

function FirebaseApp() {
  const repo = useMemo(() => new FirestoreRepo(), []);
  const [me, setMe] = useState<Me | null | undefined>(undefined);
  const [config, setConfig] = useState<AppConfig | null | undefined>(undefined);
  const [account, setAccount] = useState<UserAccount | null | undefined>(undefined);
  const [gateError, setGateError] = useState<string | null>(null);

  useEffect(() => watchAuth(setMe), []);

  // Approval gate: who owns the app, and whether my account is approved.
  useEffect(() => {
    if (!me) {
      setConfig(undefined);
      setAccount(undefined);
      return;
    }
    const onErr = (e: Error) => setGateError(e.message);
    const a = repo.watchAppConfig(setConfig, onErr);
    const b = repo.watchMyAccount(me, setAccount, onErr);
    return () => {
      a();
      b();
    };
  }, [repo, me]);

  const approved = account?.status === 'approved';

  // Usage meter: only approved users touch data, so only they report usage.
  useEffect(() => {
    if (!approved) return;
    usage.start((day, delta) => repo.addUsage(day, delta));
    return () => {
      void usage.flush().finally(() => usage.stop());
    };
  }, [repo, approved]);

  const session = useMemo<Session | null>(
    () =>
      me && config && approved
        ? { repo, me, demo: false, config, isOwner: config.ownerUid === me.uid, signOut }
        : null,
    [repo, me, config, approved],
  );

  if (me === undefined) return <Loading />;
  if (me === null) return <LoginScreen />;
  if (gateError && (config === undefined || account === undefined)) {
    return (
      <div className="h-screen flex flex-col items-center justify-center gap-3 text-[13px] px-6 text-center" style={{ color: 'var(--text-secondary)' }}>
        <p>접근 권한을 확인하지 못했어요: {gateError}</p>
        <p style={{ color: 'var(--text-muted)' }}>Firestore 규칙이 최신인지 확인해 주세요 (firestore.rules를 다시 게시).</p>
        <button onClick={() => void signOut()} className="text-[12.5px] px-3 py-1.5 rounded hover-bg">
          로그아웃
        </button>
      </div>
    );
  }
  if (config === undefined || account === undefined) return <Loading />;
  if (config === null) return <ClaimOwnerScreen repo={repo} me={me} onSignOut={() => void signOut()} />;
  if (!session) {
    return <PendingScreen repo={repo} me={me} config={config} account={account} onSignOut={() => void signOut()} />;
  }
  return (
    <SessionContext.Provider value={session}>
      {/* Remount everything when the account changes. */}
      <Shell key={session.me.uid} />
    </SessionContext.Provider>
  );
}

export default function App() {
  return (
    <>
      {/* On launch: install a pending update first (with a progress screen), then start the app. */}
      <UpdateGate>{isFirebaseConfigured ? <FirebaseApp /> : <DemoApp />}</UpdateGate>
      <Toasts />
      <ConfirmDialogHost />
      <UpdateBanner />
    </>
  );
}
