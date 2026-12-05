import { useEffect, useMemo } from 'react';
import { CommandPalette } from '../components/CommandPalette';
import { DocCanvas } from '../components/DocCanvas';
import { ShareModal } from '../components/ShareModal';
import { MobileItemSheet, MobileMapView, SidePeek } from '../components/SidePeek';
import { Sidebar } from '../components/Sidebar';
import { TopBar } from '../components/TopBar';
import { useSession } from '../data/RepoContext';
import { useTripData } from '../hooks/useTripData';
import { useIsMobile } from '../hooks/useIsMobile';
import { computeTotals } from '../lib/split';
import { useUi } from '../state/ui';

const HEARTBEAT_MS = 2 * 60 * 1000;

export function TripWorkspace({ tripId, onHome }: { tripId: string; onHome: () => void }) {
  const { repo, me } = useSession();
  const ui = useUi();
  const { trip, items, days, wishes, expenses, online, role, error } = useTripData(tripId);
  const isMobile = useIsMobile();

  useEffect(() => {
    ui.resetTripView();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tripId]);

  // Presence: one small write on open and every 2 minutes, removed on close.
  const isMember = Boolean(role);
  useEffect(() => {
    if (!trip || !isMember) return;
    void repo.setPresence(me, trip, null).catch(() => undefined);
    const t = setInterval(() => void repo.setPresence(me, trip, null).catch(() => undefined), HEARTBEAT_MS);
    return () => {
      clearInterval(t);
      void repo.clearPresence(me, tripId).catch(() => undefined);
    };
    // Only restart when the trip or my membership changes, not on every trip edit.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [repo, me, tripId, isMember]);

  // Back to the trip list: Alt+← or the mouse "back" side button (when no dialog is open).
  useEffect(() => {
    const canGoBack = () => {
      const st = useUi.getState();
      return !st.cmdOpen && !st.shareOpen && !st.settingsOpen;
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.altKey && e.key === 'ArrowLeft' && canGoBack()) {
        e.preventDefault();
        onHome();
      }
    };
    const onMouse = (e: MouseEvent) => {
      if (e.button === 3 && canGoBack()) {
        e.preventDefault();
        onHome();
      }
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('mouseup', onMouse);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('mouseup', onMouse);
    };
  }, [onHome]);

  // Ctrl+K / Cmd+K opens the quick find palette.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        ui.setCmd(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [ui]);

  const totals = useMemo(() => (trip ? computeTotals(trip, items, expenses) : null), [trip, items, expenses]);
  const totalCost = totals?.commonTotal ?? 0;
  const itemTitle = (id: string) => items.find((i) => i.id === id)?.title;

  if (trip === undefined) {
    return <Centered>{error ? `불러오지 못했습니다: ${error}` : '여행을 불러오는 중...'}</Centered>;
  }
  if (trip === null || !role) {
    return (
      <Centered>
        <div className="space-y-3 text-center">
          <p>이 여행을 볼 수 없습니다. 삭제되었거나 멤버에서 빠졌을 수 있어요.</p>
          <button onClick={onHome} className="btn-primary text-[13px] px-3 py-1.5">
            내 여행으로
          </button>
        </div>
      </Centered>
    );
  }

  const headcount = trip.headcount ?? trip.memberUids.length;

  if (isMobile) {
    const tabs = [
      ['timeline', '일정', '🗓'],
      ['table', '예산', '💰'],
      ['personal', '개인 소비', '👤'],
      ['map', '지도', '🗺'],
    ] as const;
    const current = ui.mobileMap ? 'map' : ui.dbView;
    return (
      <div className="flex flex-col h-[100dvh] w-screen overflow-hidden">
        <TopBar trip={trip} role={role} online={online} itemTitle={itemTitle} onHome={onHome} mobile />
        <Sidebar
          trip={trip}
          days={days}
          wishes={wishes}
          role={role}
          totalCost={totalCost}
          headcount={headcount}
          myTotal={totals?.byPerson.get(me.uid)?.total ?? 0}
          onHome={onHome}
          mobile
        />
        {ui.mobileMap ? (
          <MobileMapView days={days} />
        ) : (
          <DocCanvas
            trip={trip}
            days={days}
            role={role}
            online={online}
            totalCost={totalCost}
            headcount={headcount}
            totals={totals!}
            expenses={expenses}
            mobile
          />
        )}
        {/* Bottom tab bar */}
        <nav
          className="fixed bottom-0 left-0 right-0 z-30 grid grid-cols-4"
          style={{
            backgroundColor: 'var(--bg-canvas)',
            borderTop: '1px solid var(--border)',
            paddingBottom: 'env(safe-area-inset-bottom)',
          }}
        >
          {tabs.map(([key, label, icon]) => {
            const active = current === key;
            return (
              <button
                key={key}
                onClick={() => {
                  if (key === 'map') ui.setMobileMap(true);
                  else {
                    ui.setMobileMap(false);
                    ui.setDbView(key);
                  }
                }}
                className="h-14 flex flex-col items-center justify-center gap-0.5 text-[11px]"
                style={{ color: active ? 'var(--accent)' : 'var(--text-muted)', fontWeight: active ? 600 : 400 }}
              >
                <span className="text-[18px] leading-none">{icon}</span>
                {label}
              </button>
            );
          })}
        </nav>
        <MobileItemSheet trip={trip} days={days} role={role} />
        <ShareModal trip={trip} role={role} onLeft={onHome} />
      </div>
    );
  }

  return (
    <div className="flex h-screen w-screen">
      <Sidebar
        trip={trip}
        days={days}
        wishes={wishes}
        role={role}
        totalCost={totalCost}
        headcount={headcount}
        myTotal={totals?.byPerson.get(me.uid)?.total ?? 0}
        onHome={onHome}
      />
      <div className="flex-1 min-w-0 flex flex-col h-full overflow-hidden">
        <TopBar trip={trip} role={role} online={online} itemTitle={itemTitle} onHome={onHome} />
        <div className="flex-1 min-h-0 flex overflow-hidden">
          <DocCanvas
            trip={trip}
            days={days}
            role={role}
            online={online}
            totalCost={totalCost}
            headcount={headcount}
            totals={totals!}
            expenses={expenses}
          />
          <SidePeek trip={trip} days={days} role={role} />
        </div>
      </div>
      <CommandPalette trip={trip} days={days} role={role} onHome={onHome} />
      <ShareModal trip={trip} role={role} onLeft={onHome} />
    </div>
  );
}

function Centered({ children }: { children: React.ReactNode }) {
  return (
    <div className="h-screen flex items-center justify-center text-[13px]" style={{ color: 'var(--text-secondary)' }}>
      {children}
    </div>
  );
}
