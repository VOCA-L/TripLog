import { useEffect, useState } from 'react';
import { cancelSignIn, finishRedirectSignIn, LoginCancelled, signInWithGoogle } from '../lib/auth';
import { isTauri } from '../lib/env';

export function LoginScreen() {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  // Coming back from a redirect sign-in on a phone: show what went wrong, if anything.
  useEffect(() => {
    void finishRedirectSignIn().then((m) => m && setErr(m));
  }, []);

  const login = async () => {
    setBusy(true);
    setErr(null);
    try {
      await signInWithGoogle();
    } catch (e) {
      const msg = (e as Error).message;
      if (!(e instanceof LoginCancelled) && !/popup-closed|cancelled-popup/.test(msg)) setErr(msg);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="h-screen flex items-center justify-center px-4">
      <div className="w-full max-w-[360px] text-center space-y-6">
        <div className="flex flex-col items-center gap-3">
          <div
            className="w-12 h-12 rounded-xl flex items-center justify-center text-[22px] font-bold"
            style={{ backgroundColor: 'var(--text-primary)', color: 'var(--bg-canvas)' }}
          >
            T
          </div>
          <div>
            <h1 className="text-[24px] font-bold tracking-[-0.02em]">TripLog</h1>
            <p className="text-[13px] mt-1" style={{ color: 'var(--text-secondary)' }}>
              여럿이 함께 실시간으로 만드는 여행 계획
            </p>
          </div>
        </div>

        <button
          onClick={login}
          disabled={busy}
          className="w-full flex items-center justify-center gap-2.5 px-4 py-2.5 rounded-lg text-[14px] font-medium hover-bg disabled:opacity-60"
          style={{ border: '1px solid var(--border)' }}
        >
          <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden>
            <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
            <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
            <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
            <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
          </svg>
          {busy ? (isTauri() ? '브라우저에서 로그인을 마쳐 주세요...' : '로그인 중...') : 'Google로 계속하기'}
        </button>

        {busy && isTauri() && (
          <button
            onClick={cancelSignIn}
            className="text-[12.5px] px-3 py-1.5 rounded hover-bg"
            style={{ color: 'var(--text-secondary)' }}
          >
            ← 취소하고 돌아가기
          </button>
        )}

        {err && (
          <div className="text-[12.5px] text-left px-3 py-2 rounded-md" style={{ backgroundColor: 'var(--pill-amber-bg)', color: 'var(--pill-amber-text)' }}>
            {err}
          </div>
        )}

        <p className="text-[11.5px] leading-relaxed" style={{ color: 'var(--text-muted)' }}>
          초대받은 여행만 볼 수 있어요. 초대받은 이메일과 같은 Google 계정으로 로그인해 주세요.
        </p>
      </div>
    </div>
  );
}
