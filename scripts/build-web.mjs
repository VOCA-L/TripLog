// Web build for Firebase Hosting: the desktop-only Google OAuth client (id + secret) is
// not needed in the browser (it signs in with Firebase's own popup/redirect), so it is
// left out of the public web bundle.
import { spawnSync } from 'node:child_process';

const env = { ...process.env, VITE_GOOGLE_DESKTOP_CLIENT_ID: '', VITE_GOOGLE_DESKTOP_CLIENT_SECRET: '' };
const r = spawnSync('npx vite build', { shell: true, stdio: 'inherit', env });
process.exit(r.status ?? 1);
