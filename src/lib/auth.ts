import {
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithCredential,
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  signOut as fbSignOut,
  type User,
} from 'firebase/auth';
import { firebaseAuth } from './firebase';
import { isTauri } from './env';
import { isPhoneBrowser } from '../hooks/useIsMobile';
import type { Me } from '../data/types';

const SCOPES = ['openid', 'email', 'profile'];

export function toMe(user: User): Me {
  return {
    uid: user.uid,
    name: user.displayName || user.email?.split('@')[0] || '이름 없음',
    email: (user.email || '').toLowerCase(),
    photoURL: user.photoURL,
  };
}

export function watchAuth(cb: (me: Me | null) => void) {
  return onAuthStateChanged(firebaseAuth(), (user) => cb(user ? toMe(user) : null));
}

export async function signOut() {
  await fbSignOut(firebaseAuth());
}

/**
 * Google sign-in.
 *  - Browser (npm run dev): Firebase popup.
 *  - Desktop (Tauri): the system browser opens Google's page, Google redirects to a one-shot
 *    localhost server inside the app (OAuth "loopback" flow with PKCE), and the ID token is
 *    handed to Firebase. Popups do not work inside the desktop webview, hence the two paths.
 */
export async function signInWithGoogle(): Promise<void> {
  if (!isTauri()) {
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    try {
      await signInWithPopup(firebaseAuth(), provider);
    } catch (e) {
      // Phone browsers sometimes block the popup: fall back to a full-page redirect.
      if (isPhoneBrowser() && /popup-blocked|operation-not-supported/.test(String((e as Error).message))) {
        await signInWithRedirect(firebaseAuth(), provider);
        return;
      }
      throw e;
    }
    return;
  }
  const { idToken, accessToken } = await desktopGoogleLogin();
  await signInWithCredential(firebaseAuth(), GoogleAuthProvider.credential(idToken, accessToken));
}

// ---------------------------------------------------------------------------
// Desktop loopback flow
// ---------------------------------------------------------------------------

/** Thrown when the user presses "취소" while the browser sign-in is open. */
export class LoginCancelled extends Error {
  constructor() {
    super('로그인을 취소했어요.');
  }
}
let cancelPending: (() => void) | null = null;
/** Stops waiting for the browser sign-in (desktop) so the user can go back. */
export function cancelSignIn() {
  cancelPending?.();
}

const DONE_PAGE = `<!doctype html><html lang="ko"><meta charset="utf-8"><title>TripLog</title>
<body style="font-family:system-ui,sans-serif;display:grid;place-items:center;height:100vh;margin:0;color:#37352F">
<div style="text-align:center"><div style="font-size:40px">✅</div>
<p style="font-size:15px">로그인되었습니다. 이 창을 닫고 TripLog로 돌아가세요.</p></div></body></html>`;

function base64url(bytes: Uint8Array): string {
  let s = '';
  bytes.forEach((b) => (s += String.fromCharCode(b)));
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function randomString(len = 64): string {
  const bytes = new Uint8Array(len);
  crypto.getRandomValues(bytes);
  return base64url(bytes).slice(0, len);
}

async function pkceChallenge(verifier: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
  return base64url(new Uint8Array(digest));
}

async function desktopGoogleLogin(): Promise<{ idToken: string; accessToken: string }> {
  const clientId = import.meta.env.VITE_GOOGLE_DESKTOP_CLIENT_ID as string | undefined;
  const clientSecret = import.meta.env.VITE_GOOGLE_DESKTOP_CLIENT_SECRET as string | undefined;
  if (!clientId || !clientSecret) {
    throw new Error(
      '데스크톱 로그인용 Google OAuth 클라이언트가 설정되지 않았습니다. .env의 VITE_GOOGLE_DESKTOP_CLIENT_ID / SECRET을 채워 주세요.',
    );
  }

  const [{ start, cancel, onUrl }, { openUrl }, { fetch: tauriFetch }] = await Promise.all([
    import('@fabianlars/tauri-plugin-oauth'),
    import('@tauri-apps/plugin-opener'),
    import('@tauri-apps/plugin-http'),
  ]);

  const port = await start({ response: DONE_PAGE });
  const redirectUri = `http://127.0.0.1:${port}`;
  const verifier = randomString(64);
  const state = randomString(24);

  let unlisten: (() => void) | undefined;
  try {
    const codePromise = new Promise<string>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('로그인 시간이 초과되었습니다. 다시 시도해 주세요.')), 5 * 60_000);
      cancelPending = () => {
        clearTimeout(timer);
        reject(new LoginCancelled());
      };
      onUrl((url) => {
        clearTimeout(timer);
        const params = new URL(url).searchParams;
        if (params.get('error')) return reject(new Error(`Google 로그인 취소 또는 실패: ${params.get('error')}`));
        if (params.get('state') !== state) return reject(new Error('로그인 응답이 올바르지 않습니다 (state 불일치).'));
        const code = params.get('code');
        if (!code) return reject(new Error('로그인 코드가 없습니다.'));
        resolve(code);
      }).then((fn) => (unlisten = fn));
    });

    const authUrl = new URL('https://accounts.google.com/o/oauth2/v2/auth');
    authUrl.search = new URLSearchParams({
      client_id: clientId,
      redirect_uri: redirectUri,
      response_type: 'code',
      scope: SCOPES.join(' '),
      code_challenge: await pkceChallenge(verifier),
      code_challenge_method: 'S256',
      state,
      prompt: 'select_account',
    }).toString();
    await openUrl(authUrl.toString());

    const code = await codePromise;
    const res = await tauriFetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: redirectUri,
        grant_type: 'authorization_code',
        code_verifier: verifier,
      }).toString(),
    });
    const json = (await res.json()) as { id_token?: string; access_token?: string; error_description?: string };
    if (!res.ok || !json.id_token || !json.access_token) {
      throw new Error(`토큰 교환 실패: ${json.error_description ?? res.status}`);
    }
    return { idToken: json.id_token, accessToken: json.access_token };
  } finally {
    cancelPending = null;
    unlisten?.();
    cancel(port).catch(() => undefined);
  }
}

/** After a redirect sign-in, surfaces any error (the user itself arrives via onAuthStateChanged). */
export async function finishRedirectSignIn(): Promise<string | null> {
  if (isTauri()) return null;
  try {
    await getRedirectResult(firebaseAuth());
    return null;
  } catch (e) {
    return (e as Error).message;
  }
}
