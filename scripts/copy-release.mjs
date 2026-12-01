// Copies the build outputs into ./Release after `tauri build` (run by `npm run app:build`).
// Release/ is cleared first so it always holds exactly the latest build.
import { cpSync, existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const root = process.cwd();
const out = join(root, 'Release');
const bundle = join(root, 'src-tauri', 'target', 'release', 'bundle');
const pkg = JSON.parse(await import('node:fs').then((fs) => fs.readFileSync(join(root, 'package.json'), 'utf8')));

rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });

const copied = [];
const copyAll = (dir, ext) => {
  if (!existsSync(dir)) return;
  for (const f of readdirSync(dir).filter((n) => n.endsWith(ext) && n.includes(`_${pkg.version}_`))) {
    cpSync(join(dir, f), join(out, f));
    copied.push(f);
  }
};
copyAll(join(bundle, 'nsis'), '.exe'); // installer (recommended)
copyAll(join(bundle, 'msi'), '.msi'); // alternative installer
if (existsSync(join(bundle, 'nsis', 'latest.json'))) {
  cpSync(join(bundle, 'nsis', 'latest.json'), join(out, 'latest.json'));
  copied.push('latest.json');
}

const guide = `TripLog ${pkg.version}

[설치]
1. TripLog_${pkg.version}_x64-setup.exe 실행
2. Windows "PC 보호" 경고가 뜨면 → "추가 정보" → "실행"
   (무료 배포라 코드 서명이 없어서 나오는 경고예요)
3. 설치 후 TripLog를 열고 Google로 로그인

[처음 쓰는 사람]
- 여행에 초대받았다면 초대받은 이메일과 같은 Google 계정으로 로그인하면 바로 쓸 수 있어요.
- 초대 없이 로그인했다면 관리자가 승인할 때까지 "승인 대기" 화면이 나와요.

[.msi 파일]
- 회사 PC 등에서 .exe 설치가 막혀 있을 때 쓰는 대체 설치 파일이에요. 둘 중 하나만 설치하세요.

[업데이트]
- 0.1.3부터는 앱을 켜면 새 버전을 자동으로 확인해요. "지금 업데이트"만 누르면 돼요.
`;
writeFileSync(join(out, '설치 안내.txt'), '﻿' + guide, 'utf8');
copied.push('설치 안내.txt');

console.log(`\nRelease 폴더에 복사했습니다: ${out}`);
copied.forEach((f) => console.log(`  - ${f}`));
