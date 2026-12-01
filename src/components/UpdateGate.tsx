import { useEffect, useRef, useState, type ReactNode } from 'react';
import { isTauri } from '../lib/env';

type Update = NonNullable<Awaited<ReturnType<typeof import('@tauri-apps/plugin-updater').check>>>;

type Phase =
  | { kind: 'checking' }
  | { kind: 'ready' }
  | { kind: 'updating'; version: string }
  | { kind: 'installing'; version: string }
  | { kind: 'error'; message: string };

const MIN_SHOW_MS = 3000;
const CHECK_TIMEOUT_MS = 6000;

/**
 * On launch (desktop only): if a newer signed version is on GitHub Releases, show
 * "업데이트가 있습니다 / 업데이트를 진행합니다" with a filling progress bar, then install and restart.
 * The screen stays at least 3 seconds even if the download is instant; the bar never runs ahead of
 * the real download. If the check fails (offline, timeout), the app just starts.
 */
export function UpdateGate({ children }: { children: ReactNode }) {
  const [phase, setPhase] = useState<Phase>(isTauri() ? { kind: 'checking' } : { kind: 'ready' });
  const [shown, setShown] = useState(0); // displayed percentage
  const real = useRef(0); // real download percentage
  const started = useRef(0);

  useEffect(() => {
    if (!isTauri()) return;
    let cancelled = false;

    (async () => {
      let update: Update | null = null;
      try {
        const { check } = await import('@tauri-apps/plugin-updater');
        update = await Promise.race([
          check(),
          new Promise<null>((r) => setTimeout(() => r(null), CHECK_TIMEOUT_MS)),
        ]);
      } catch (e) {
        console.warn('[updater] check failed', e);
      }
      if (cancelled) return;
      if (!update) return setPhase({ kind: 'ready' });

      started.current = Date.now();
      setPhase({ kind: 'updating', version: update.version });
      try {
        let total = 0;
        let got = 0;
        await update.download((ev) => {
          if (ev.event === 'Started') total = ev.data.contentLength ?? 0;
          if (ev.event === 'Progress') {
            got += ev.data.chunkLength;
            real.current = total ? Math.min(99, (got / total) * 100) : Math.min(90, real.current + 2);
          }
          if (ev.event === 'Finished') real.current = 100;
        });
        real.current = 100;
        // Stay on screen until at least 3 seconds have passed and the bar has visibly filled.
        const wait = MIN_SHOW_MS - (Date.now() - started.current);
        if (wait > 0) await new Promise((r) => setTimeout(r, wait + 250));
        if (cancelled) return;
        setPhase({ kind: 'installing', version: update.version });
        await update.install(); // Windows: the installer closes and restarts the app.
        const { relaunch } = await import('@tauri-apps/plugin-process');
        await relaunch();
      } catch (e) {
        if (!cancelled) setPhase({ kind: 'error', message: (e as Error)?.message ?? String(e) });
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  // Smooth bar: time-based fill over 3 seconds, capped by the real download progress.
  useEffect(() => {
    if (phase.kind !== 'updating' && phase.kind !== 'installing') return;
    const t = setInterval(() => {
      const byTime = ((Date.now() - started.current) / MIN_SHOW_MS) * 100;
      setShown(phase.kind === 'installing' ? 100 : Math.min(real.current, byTime, 100));
    }, 50);
    return () => clearInterval(t);
  }, [phase.kind]);

  if (phase.kind === 'ready') return <>{children}</>;

  return (
    <div className="h-screen flex items-center justify-center px-6" style={{ backgroundColor: 'var(--bg-canvas)' }}>
      <div className="w-full max-w-[380px] text-center space-y-5">
        <div
          className="mx-auto w-12 h-12 rounded-xl flex items-center justify-center text-[22px] font-bold"
          style={{ backgroundColor: 'var(--text-primary)', color: 'var(--bg-canvas)' }}
        >
          T
        </div>

        {phase.kind === 'checking' && (
          <p className="text-[13px]" style={{ color: 'var(--text-muted)' }}>
            새 버전을 확인하고 있어요...
          </p>
        )}

        {(phase.kind === 'updating' || phase.kind === 'installing') && (
          <>
            <div className="space-y-1">
              <h1 className="text-[18px] font-bold tracking-[-0.02em]">업데이트가 있습니다</h1>
              <p className="text-[13px]" style={{ color: 'var(--text-secondary)' }}>
                {phase.kind === 'installing' ? '설치하고 다시 시작합니다...' : `업데이트를 진행합니다 (v${phase.version})`}
              </p>
            </div>
            <div className="space-y-1.5">
              <div className="h-2 rounded-full overflow-hidden" style={{ backgroundColor: 'var(--bg-active)' }}>
                <div
                  className="h-full rounded-full"
                  style={{ width: `${shown}%`, backgroundColor: 'var(--accent)', transition: 'width 80ms linear' }}
                />
              </div>
              <div className="text-[11.5px] tabular-nums" style={{ color: 'var(--text-muted)' }}>
                {Math.round(shown)}%
              </div>
            </div>
            <p className="text-[11.5px]" style={{ color: 'var(--text-muted)' }}>
              여행 데이터는 그대로 유지돼요. 잠시만 기다려 주세요.
            </p>
          </>
        )}

        {phase.kind === 'error' && (
          <div className="space-y-3">
            <h1 className="text-[16px] font-semibold">업데이트하지 못했어요</h1>
            <p className="text-[12.5px] break-words" style={{ color: 'var(--text-secondary)' }}>
              {phase.message}
            </p>
            <button onClick={() => setPhase({ kind: 'ready' })} className="btn-primary text-[13px] px-4 py-1.5">
              지금 버전으로 시작
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
