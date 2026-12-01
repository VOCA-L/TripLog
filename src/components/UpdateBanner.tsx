import { useEffect, useState } from 'react';
import { isTauri } from '../lib/env';

type Update = Awaited<ReturnType<typeof import('@tauri-apps/plugin-updater').check>>;

type State =
  | { kind: 'idle' }
  | { kind: 'available'; update: NonNullable<Update> }
  | { kind: 'downloading'; version: string; pct: number | null }
  | { kind: 'error'; message: string };

/** Checks GitHub Releases for a newer signed version (every 6 hours while the app stays open, or on demand). */
export async function checkForUpdate(): Promise<Update> {
  if (!isTauri()) return null;
  const { check } = await import('@tauri-apps/plugin-updater');
  return check();
}

let manualCheck: (() => Promise<'none' | 'found'>) | null = null;
/** Used by Settings → 일반 → "업데이트 확인". */
export const runManualUpdateCheck = () => (manualCheck ? manualCheck() : Promise.resolve('none' as const));

export function UpdateBanner() {
  const [state, setState] = useState<State>({ kind: 'idle' });
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    if (!isTauri()) return;
    const run = async () => {
      try {
        const u = await checkForUpdate();
        if (u) {
          setDismissed(false);
          setState({ kind: 'available', update: u });
          return 'found' as const;
        }
      } catch (e) {
        console.warn('[updater]', e);
      }
      return 'none' as const;
    };
    manualCheck = run;
    // The launch check is done by UpdateGate; this banner covers apps left open for hours.
    const t = setInterval(run, 6 * 60 * 60 * 1000);
    return () => {
      clearInterval(t);
      manualCheck = null;
    };
  }, []);

  const install = async (update: NonNullable<Update>) => {
    let total = 0;
    let got = 0;
    setState({ kind: 'downloading', version: update.version, pct: null });
    try {
      await update.downloadAndInstall((ev) => {
        if (ev.event === 'Started') total = ev.data.contentLength ?? 0;
        if (ev.event === 'Progress') {
          got += ev.data.chunkLength;
          setState({ kind: 'downloading', version: update.version, pct: total ? Math.round((got / total) * 100) : null });
        }
      });
      // On Windows the installer closes the app itself; relaunch covers the other cases.
      const { relaunch } = await import('@tauri-apps/plugin-process');
      await relaunch();
    } catch (e) {
      setState({ kind: 'error', message: (e as Error).message ?? String(e) });
    }
  };

  if (state.kind === 'idle' || dismissed) return null;

  return (
    <div
      className="fixed bottom-4 right-4 z-[70] w-[320px] rounded-xl p-4 space-y-3 text-[13px]"
      style={{ backgroundColor: 'var(--bg-canvas)', boxShadow: 'var(--modal-shadow)' }}
    >
      {state.kind === 'available' && (
        <>
          <div>
            <div className="font-semibold">🎉 새 버전 {state.update.version}이 나왔어요</div>
            {state.update.body && (
              <p className="mt-1 text-[12px] whitespace-pre-wrap max-h-28 overflow-y-auto" style={{ color: 'var(--text-secondary)' }}>
                {state.update.body}
              </p>
            )}
            <p className="mt-1 text-[11.5px]" style={{ color: 'var(--text-muted)' }}>
              업데이트하면 앱이 잠깐 닫혔다가 다시 열려요. 여행 데이터는 그대로예요.
            </p>
          </div>
          <div className="flex justify-end gap-2">
            <button onClick={() => setDismissed(true)} className="px-2.5 py-1 rounded hover-bg text-[12.5px]" style={{ color: 'var(--text-secondary)' }}>
              나중에
            </button>
            <button onClick={() => void install(state.update)} className="btn-primary px-3 py-1 text-[12.5px]">
              지금 업데이트
            </button>
          </div>
        </>
      )}
      {state.kind === 'downloading' && (
        <div className="space-y-2">
          <div className="font-semibold">{state.version} 받는 중...</div>
          <div className="h-1.5 rounded-full overflow-hidden" style={{ backgroundColor: 'var(--bg-active)' }}>
            <div
              className="h-full rounded-full transition-all"
              style={{ width: `${state.pct ?? 30}%`, backgroundColor: 'var(--accent)' }}
            />
          </div>
          <div className="text-[11.5px]" style={{ color: 'var(--text-muted)' }}>
            {state.pct !== null ? `${state.pct}%` : '준비 중'} · 끝나면 자동으로 설치돼요
          </div>
        </div>
      )}
      {state.kind === 'error' && (
        <div className="space-y-2">
          <div className="font-semibold">업데이트하지 못했어요</div>
          <p className="text-[12px]" style={{ color: 'var(--text-secondary)' }}>
            {state.message}
          </p>
          <div className="flex justify-end">
            <button onClick={() => setDismissed(true)} className="px-2.5 py-1 rounded hover-bg text-[12.5px]">
              닫기
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
