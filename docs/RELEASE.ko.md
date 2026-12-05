# 배포와 자동 업데이트

## 한 번에 배포하기

```powershell
npm run release -- 0.1.4 "이번 버전에서 바뀐 점"
```

이 명령이 하는 일:

1. 버전 올리기 (`package.json`, `src-tauri/tauri.conf.json`, `src-tauri/Cargo.toml`)
2. 설치 파일 두 종류(.exe, .msi) 빌드 + **업데이트 서명** (개인 키 사용)
3. `latest.json` 생성 (설치된 앱이 새 버전을 찾는 파일)
4. `Release/` 폴더에 `.exe`, `.msi`, `latest.json`, `설치 안내.txt` 복사
5. GitHub CLI(`gh`)가 로그인되어 있으면 GitHub Release에 자동 업로드

업로드 없이 빌드와 서명만 하려면 `--no-publish`를 붙입니다.

### GitHub CLI가 없을 때 (직접 업로드)

1. <https://github.com/VOCA-L/TripLog/releases/new>
2. Tag: `v0.1.4` (새 태그 생성), Title: `TripLog 0.1.4`
3. `Release/`의 `TripLog_0.1.4_x64-setup.exe`, `TripLog_0.1.4_x64_en-US.msi`, `latest.json` 세 파일을 끌어다 놓기
4. **Set as the latest release** 체크 → **Publish release**

## 자동 업데이트 동작

- 설치된 앱은 켤 때 `https://github.com/VOCA-L/TripLog/releases/latest/download/latest.json`을 확인합니다.
- 새 버전이 있으면 (0.1.5부터) **"업데이트가 있습니다 / 업데이트를 진행합니다" 화면과 차오르는 진행 막대**가 나오고, 최소 3초(다운로드가 길면 끝날 때까지) 뒤 설치하고 다시 시작합니다. 인터넷이 없거나 확인이 6초 넘게 걸리면 그냥 시작합니다.
- 앱을 켜 둔 채로 6시간마다 다시 확인하고, 새 버전이 있으면 오른쪽 아래에 알림을 띄웁니다.
- 받은 파일은 **서명을 공개 키로 검증**한 뒤에만 설치합니다.
- 설정 → 일반에서 현재 버전 확인과 수동 "업데이트 확인"이 가능합니다.
- `.exe`로 설치한 앱은 `.exe`로, `.msi`로 설치한 앱은 `.msi`로 업데이트됩니다.
- 저장소가 **공개**여야 로그인 없이 업데이트를 받을 수 있습니다.
- 0.1.2 이하를 쓰는 사람은 0.1.3을 한 번 직접 설치해야 하고, 그 뒤로는 자동입니다.

## 업데이트 서명 키 (가장 중요)

| 파일 | 위치 | 취급 |
|---|---|---|
| 개인 키 | `%USERPROFILE%\.tauri\triplog-updater.key` | **절대 공유 금지.** USB나 개인 클라우드에 백업 |
| 공개 키 | 같은 폴더 `.pub`, 그리고 `tauri.conf.json`의 `pubkey` | 공개해도 됨 |

- 개인 키를 **잃어버리면** 이미 설치된 앱에 더 이상 업데이트를 보낼 수 없습니다 (다시 수동 설치 필요).
- 개인 키가 **유출되면** 누군가 가짜 업데이트를 서명할 수 있습니다. 의심되면 새 키를 만들고 새 공개 키로 빌드한 버전을 수동 설치하도록 안내해야 합니다.
- 다른 위치의 키를 쓰려면 환경 변수 `TRIPLOG_UPDATER_KEY`(경로), 비밀번호가 있으면 `TRIPLOG_UPDATER_KEY_PASSWORD`.

## 커밋 / 푸시 전 보안 점검

저장소는 **공개**입니다. `.gitignore`가 다음을 막고 있습니다:
`.env`, `.env.*`(단 `.env.example` 제외), `*secret*`, `*OAuth*.txt`, `*.key`, `*.key.pub`, `*.pem`, `*.p12`, `*.pfx`, `Release/`, 빌드 폴더, 로그.

푸시 전에 스테이징된 내용에 비밀이 없는지 확인합니다:

```powershell
git status --short
```

```powershell
git grep --cached -n -I -E "AIza[0-9A-Za-z_-]{20,}|GOCSPX-|apps\.googleusercontent\.com|PRIVATE KEY|ghp_[A-Za-z0-9]{20,}" -- . ":!docs"
```

두 번째 명령의 결과가 **비어 있어야** 합니다 (이 문서 자체에 검사 패턴이 적혀 있어 `docs`는 제외). 무언가 나오면 커밋하지 말고 `.gitignore`에 추가하거나 값을 지우세요.
이미 푸시된 비밀은 커밋을 지워도 기록에 남으므로 **그 값을 새로 발급(교체)**해야 합니다.

## Windows SmartScreen 경고

코드 서명 인증서는 유료라 쓰지 않습니다. 그래서 처음 설치할 때 "Windows의 PC 보호" 경고가 뜹니다 → **추가 정보 → 실행**.
앱 안에서 받는 자동 업데이트는 보통 이 경고 없이 설치됩니다.

## 모바일 웹 배포 (0.4.0부터)

같은 코드를 휴대폰 브라우저에서도 쓸 수 있어요. 폭 768px 이하면 모바일 화면(아래 탭 바, ☰ 메뉴, 상세 시트, 지도 탭)으로 바뀌어요.

- 주소: `https://<Firebase 프로젝트 ID>.web.app` (Firebase Hosting, Spark 무료)
- 처음 한 번: PowerShell에서 `npx firebase login` (브라우저로 Google 로그인)
- 프로젝트 지정: 로컬 `.firebaserc`에 프로젝트 ID (Git에는 안 올라감)
- 배포: `npm run deploy:web` → 빌드 후 Firebase Hosting에 업로드
- 로그인: `*.web.app` 주소는 Firebase가 승인된 도메인에 기본으로 넣어 둬요. 폰에서 팝업이 막히면 페이지 이동 방식으로 자동 전환돼요
- 보안 규칙은 앱과 웹이 같아요. 웹이라고 따로 열리는 권한은 없어요
- **주의**: 이 PC는 공인 IP라서 개발 서버를 `--host`로 외부에 열지 마세요. 폰 확인은 Hosting 주소로 하세요
