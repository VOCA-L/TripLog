# TripLog 설정 가이드 (완전 무료)

TripLog를 처음부터 준비하는 순서를 모았습니다. 모두 무료이고 **카드(결제 계정) 등록이 전혀 필요 없습니다.**
Firebase 설정 전에도 `npm run dev`로 **데모 모드**(샘플 데이터, 저장 안 됨)를 둘러볼 수 있어요.

> 다른 사람(친구)은 이 문서의 작업을 할 필요가 없습니다. 모두가 **관리자의 Firebase 프로젝트 하나**를 함께 쓰고,
> 설치 파일로 앱을 설치한 뒤 Google로 로그인만 하면 됩니다.

관련 문서: [구조와 보안](ARCHITECTURE.ko.md) · [배포와 자동 업데이트](RELEASE.ko.md)

---

## 0. 무료로 유지하는 원칙

- Firebase 요금제는 **Spark(무료)** 그대로 둡니다. 콘솔 왼쪽 아래에 "Spark"로 보이면 정상입니다.
- 다음 버튼은 **누르지 않습니다**: "Blaze로 업그레이드", "결제 사용 설정", "무료 체험 시작(크레딧)".
- 결제 계정이 연결되어 있지 않으면 Google이 청구할 방법이 없고, 무료 한도를 넘으면 **그날만 멈춥니다**.
- 그래서 Cloud Functions, Cloud Storage, Google Maps Platform처럼 결제 계정이 필요한 기능은 쓰지 않습니다.

## 1. Firebase 프로젝트 만들기

1. <https://console.firebase.google.com> → **프로젝트 추가**
   - Google 애널리틱스: **사용 안 함**
2. **빌드 → Authentication → 시작하기 → 로그인 방법 → Google → 사용 설정**
   - 프로젝트 지원 이메일 선택 후 저장
   - **설정 → 승인된 도메인**에 `localhost`가 있는지 확인 (기본으로 들어 있음)
3. **빌드 → Firestore Database → 데이터베이스 만들기**
   - 위치: `asia-northeast3 (서울)` 추천 (나중에 못 바꿈)
   - **프로덕션 모드**로 시작
4. Firestore **규칙** 탭 → 이 저장소의 [`firestore.rules`](../firestore.rules) 내용을 통째로 붙여넣고 **게시**
5. 톱니바퀴 → **프로젝트 설정 → 일반 → 내 앱 → 웹 앱(</>) 추가**
   - 닉네임 예: `triplog-web`, Firebase 호스팅은 체크하지 않음
   - 화면의 `firebaseConfig` 값을 다음 단계에서 씁니다

> **규칙을 바꾼 버전이 나오면 4번을 다시 해야 합니다.** 앱이 "권한이 없어요(Missing or insufficient permissions)"를 띄우면 대부분 규칙이 최신이 아닌 경우예요.

## 2. `.env` 파일 만들기 (로컬에만 보관, GitHub에 올리지 않음)

```powershell
Copy-Item .env.example .env
```

| `.env` 항목 | 어디서 가져오나 |
|---|---|
| `VITE_FIREBASE_API_KEY` | firebaseConfig `apiKey` |
| `VITE_FIREBASE_AUTH_DOMAIN` | firebaseConfig `authDomain` |
| `VITE_FIREBASE_PROJECT_ID` | firebaseConfig `projectId` |
| `VITE_FIREBASE_STORAGE_BUCKET` | firebaseConfig `storageBucket` |
| `VITE_FIREBASE_MESSAGING_SENDER_ID` | firebaseConfig `messagingSenderId` |
| `VITE_FIREBASE_APP_ID` | firebaseConfig `appId` |
| `VITE_GOOGLE_DESKTOP_CLIENT_ID` | 3단계의 데스크톱 OAuth 클라이언트 ID |
| `VITE_GOOGLE_DESKTOP_CLIENT_SECRET` | 3단계의 클라이언트 보안 비밀번호 |

- `.env`는 `.gitignore`로 막혀 있어 커밋되지 않습니다. 값을 문서, 이슈, 커밋 메시지에 붙여넣지 마세요.
- Firebase 웹 설정과 데스크톱 OAuth 값은 **설치 파일 안에 포함될 수밖에 없는 값**이라 Google도 비밀로 취급하지 않습니다.
  데이터는 보안 규칙과 관리자 승인이 지킵니다. ([자세히](ARCHITECTURE.ko.md#보안-모델))

## 3. 데스크톱 앱용 Google 로그인 클라이언트

데스크톱 창 안에서는 팝업 로그인이 안 되므로, 기본 브라우저로 로그인한 뒤 앱으로 돌아오는 방식(OAuth 루프백 + PKCE)을 씁니다.
Google Cloud 콘솔을 쓰지만 **무료**이고 결제 계정이 필요 없습니다.

1. <https://console.cloud.google.com> → 위쪽에서 **Firebase와 같은 프로젝트** 선택
2. **API 및 서비스 → OAuth 동의 화면** (또는 "Google 인증 플랫폼")
   - 게시 상태가 **테스트**면 **앱 게시 → 프로덕션**으로 전환
   - TripLog는 이메일, 프로필만 쓰므로 **Google 심사가 필요 없습니다**
3. **클라이언트(사용자 인증 정보) → OAuth 클라이언트 ID 만들기**
   - 애플리케이션 유형: **데스크톱 앱**, 이름 예: `TripLog Desktop`
   - 클라이언트 ID와 보안 비밀번호를 `.env`에 넣기
4. 로그인 시 `invalid audience` 오류가 나면: Firebase 콘솔 → Authentication → 로그인 방법 → Google →
   **외부 프로젝트의 클라이언트 ID 허용 목록**에 위 클라이언트 ID 추가

## 4. 개발 도구 (한 번만)

| 도구 | 용도 | 설치 |
|---|---|---|
| Node.js | 화면(React) 빌드 | <https://nodejs.org> |
| Rust (rustup) | 데스크톱 앱 껍데기(Tauri) | `winget install Rustlang.Rustup` |
| C++ 빌드 도구 | Rust 컴파일 | Visual Studio 또는 Build Tools의 "C++를 사용한 데스크톱 개발" |
| GitHub CLI (선택) | 릴리스 업로드 자동화 | `winget install GitHub.cli` → `gh auth login` |
| Java 11+ (선택) | 보안 규칙 테스트(에뮬레이터) | Microsoft OpenJDK 등 |

WebView2는 Windows 11에 기본 포함되어 있습니다. 새 PowerShell 창에서 확인:

```powershell
cargo --version
```

## 5. 실행

**가장 쉬운 방법: 프로젝트 폴더의 `dev.bat`을 더블클릭** → 데스크톱 창이 열립니다.
처음이면 `npm install`도 알아서 하고, 이전 개발 서버가 남아 있으면 정리한 뒤 시작해요. 끄려면 검은 창에서 `Ctrl+C`.

| 실행 | 열리는 것 |
|---|---|
| `dev.bat` (더블클릭) | 데스크톱 창, 실제 Firebase (`.env`) |
| `dev.bat web` | 브라우저 <http://localhost:1420>, 실제 Firebase |
| `dev.bat demo` | 브라우저 데모 (샘플 데이터, 저장 안 됨) |

직접 명령으로 하려면:

```powershell
npm install
```

| 명령 | 설명 |
|---|---|
| `npm run dev` | 브라우저 개발 모드 (<http://localhost:1420>) |
| `npm run app:dev` | 데스크톱 창으로 실행 (첫 실행은 Rust 컴파일로 몇 분) |
| `npm run app:build` | 설치 파일 만들기 → `Release/` |
| `npm run release -- 0.1.4 "변경 내용"` | 서명된 새 버전 배포 ([배포 문서](RELEASE.ko.md)) |
| `npm run test:rules` | 보안 규칙 자동 테스트 (Firestore 에뮬레이터) |
| `npm run typecheck` | 타입 검사 |

## 6. 처음 로그인과 관리자 등록

1. 규칙을 게시한 뒤 앱에서 **처음 로그인한 사람**에게 "이 TripLog의 관리자 등록" 화면이 나옵니다 → **내가 관리자입니다**
   (한 번만, 이후 변경 불가. 반드시 Firebase 주인이 가장 먼저 로그인하세요.)
2. 다른 사람이 로그인하면 "승인 대기" 화면에서 기다립니다.
3. 관리자: 왼쪽 위 톱니바퀴 → **설정 → 사용자 승인**에서 승인 / 거절 / 차단
4. "여행에 초대받은 사람은 자동 승인"(기본 켜짐): 승인된 Manager가 초대한 이메일로 로그인하면 바로 승인됩니다.

## 7. 초대하기

1. 여행을 열고 오른쪽 위 **공유**
2. 상대의 Google 계정 이메일 + 역할(Editor / Viewer) → **초대**
3. 안내 문구가 클립보드에 복사됨 → 카카오톡 등으로 전달
   (무료 요금제는 서버가 없어 앱이 메일을 직접 보내지 못합니다)
4. 상대가 **그 이메일의 Google 계정**으로 로그인 → "받은 초대" → **수락**

앱 관리자와 여행 Manager는 별개입니다. 승인된 누구나 여행을 만들면 그 여행의 Manager가 되고, 관리자를 Editor로 초대할 수도 있어요.

## 8. 문제 해결 (실제로 겪은 것들)

| 증상 | 원인 / 해결 |
|---|---|
| 브라우저 로그인 시 `auth/argument-error` | 팝업 로그인 설정 누락 버그 (0.1.0에서 수정됨) |
| `auth/popup-blocked` | 브라우저 주소창 오른쪽에서 localhost 팝업 허용 |
| "Missing or insufficient permissions" | 최신 `firestore.rules`를 다시 게시하고 새로고침(F5). 관리자 등록이 안 된 상태여도 발생 |
| 초대받았는데 "승인 대기"에서 멈춤 | 0.1.1부터 자동 해결. 급하면 관리자가 설정 → 사용자 승인에서 승인 |
| 주소 검색 결과가 안 나옴 | 도시 이름을 붙이거나(예: "센소지 도쿄") 더 짧게. 무료 검색(OpenStreetMap)이라 가게 이름에 약함 |
| Windows "PC 보호" 경고 | 코드 서명이 유료라서 생기는 정상 경고 → **추가 정보 → 실행** |
| `npm run test:rules`가 "port taken" | Windows가 7937~8580 포트를 예약해 둠. 에뮬레이터는 9180 포트를 쓰도록 설정되어 있음 |
| 개발 서버가 `EBUSY`로 꺼짐 | 프로젝트 폴더의 잠긴 파일을 감시하다 생긴 문제. `Release/`, `*.txt`, `*.log`는 감시에서 제외해 둠 |
