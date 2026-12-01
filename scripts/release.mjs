// One-command release:  npm run release -- 0.1.3 "바뀐 점 설명"
//   1. sets the version (package.json, tauri.conf.json, Cargo.toml)
//   2. builds and signs the Windows installer with the updater key (kept outside the repo)
//   3. writes latest.json (what installed apps read to find updates)
//   4. copies everything to ./Release
//   5. publishes a GitHub Release with the installer + latest.json (needs `gh` logged in)
// Use --no-publish to build and sign without uploading.
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const root = process.cwd();
const args = process.argv.slice(2);
const publish = !args.includes('--no-publish');
const positional = args.filter((a) => !a.startsWith('--'));
const pkgPath = join(root, 'package.json');
const pkg = JSON.parse(readFileSync(pkgPath, 'utf8'));
const repo = pkg.release?.repo;

const bump = (v) => v.split('.').map(Number).map((n, i) => (i === 2 ? n + 1 : n)).join('.');
const version = positional[0] ?? bump(pkg.version);
const notes = positional[1] ?? `TripLog ${version}`;
if (!/^\d+\.\d+\.\d+$/.test(version)) throw new Error(`버전 형식이 이상해요: ${version} (예: 0.1.3)`);

const keyPath = process.env.TRIPLOG_UPDATER_KEY ?? join(homedir(), '.tauri', 'triplog-updater.key');
if (!existsSync(keyPath)) throw new Error(`업데이트 서명 키가 없어요: ${keyPath}`);

const run = (cmd, extraEnv = {}) => {
  console.log(`\n> ${cmd}`);
  const r = spawnSync(cmd, { shell: true, stdio: 'inherit', env: { ...process.env, ...extraEnv } });
  if (r.status !== 0) throw new Error(`실패: ${cmd}`);
};

// 1. Version + update endpoint
pkg.version = version;
writeFileSync(pkgPath, JSON.stringify(pkg, null, 2) + '\n');
const confPath = join(root, 'src-tauri', 'tauri.conf.json');
const conf = JSON.parse(readFileSync(confPath, 'utf8'));
conf.version = version;
if (repo) conf.plugins.updater.endpoints = [`https://github.com/${repo}/releases/latest/download/latest.json`];
writeFileSync(confPath, JSON.stringify(conf, null, 2) + '\n');
const cargoPath = join(root, 'src-tauri', 'Cargo.toml');
writeFileSync(cargoPath, readFileSync(cargoPath, 'utf8').replace(/^version = ".*"$/m, `version = "${version}"`));
console.log(`버전 ${version}`);

// 2. Build + sign
run('npx tauri build', {
  TAURI_SIGNING_PRIVATE_KEY: readFileSync(keyPath, 'utf8'),
  TAURI_SIGNING_PRIVATE_KEY_PASSWORD: process.env.TRIPLOG_UPDATER_KEY_PASSWORD ?? '',
});

// 3. latest.json
const exeName = `TripLog_${version}_x64-setup.exe`;
const nsisDir = join(root, 'src-tauri', 'target', 'release', 'bundle', 'nsis');
const sig = readFileSync(join(nsisDir, `${exeName}.sig`), 'utf8').trim();
const msiName = `TripLog_${version}_x64_en-US.msi`;
const msiDir = join(root, 'src-tauri', 'target', 'release', 'bundle', 'msi');
const msiSig = readFileSync(join(msiDir, `${msiName}.sig`), 'utf8').trim();
const asset = (name) => `https://github.com/${repo}/releases/download/v${version}/${name}`;
const latest = {
  version,
  notes,
  pub_date: new Date().toISOString(),
  platforms: {
    // Installed with the .exe (default) → updates with the .exe; installed with the .msi → updates with the .msi.
    'windows-x86_64': { signature: sig, url: asset(exeName) },
    'windows-x86_64-nsis': { signature: sig, url: asset(exeName) },
    'windows-x86_64-msi': { signature: msiSig, url: asset(msiName) },
  },
};
writeFileSync(join(nsisDir, 'latest.json'), JSON.stringify(latest, null, 2));

// 4. Release folder
run('node scripts/copy-release.mjs');

// 5. GitHub Release
const hasGh = spawnSync('gh --version', { shell: true }).status === 0;
if (publish && !hasGh) {
  console.log(`
GitHub CLI(gh)가 없어서 업로드는 직접 해 주세요:
  1. https://github.com/${repo}/releases/new 열기
  2. Tag: v${version}  /  Title: TripLog ${version}
  3. Release 폴더의 ${exeName}, ${msiName}, latest.json 세 파일을 끌어다 놓기
  4. "Set as the latest release" 체크 → Publish release`);
} else if (publish) {
  if (!repo) throw new Error('package.json에 "release": { "repo": "계정/저장소" }가 없어요.');
  const notesFile = join(nsisDir, 'notes.txt');
  writeFileSync(notesFile, notes);
  run(
    `gh release create v${version} "${join(nsisDir, exeName)}" "${join(msiDir, msiName)}" "${join(nsisDir, 'latest.json')}" ` +
      `--repo ${repo} --title "TripLog ${version}" --notes-file "${notesFile}" --latest`,
  );
  console.log(`\n완료: https://github.com/${repo}/releases/tag/v${version}`);
} else {
  console.log('\n(--no-publish) GitHub에는 올리지 않았어요.');
}
