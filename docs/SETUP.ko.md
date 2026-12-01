# TripLog 설정 가이드 (완전 무료)

이 문서는 직접 손으로 해 주셔야 하는 준비 작업만 모았습니다. 모두 무료이고, 카드 등록이 필요 없습니다.
설정 전에도 `npm run dev`로 **데모 모드**(샘플 데이터, 저장 안 됨)를 둘러볼 수 있어요.

---

## 1. Firebase 프로젝트 만들기 (약 10분)

1. <https://console.firebase.google.com> 에서 **프로젝트 추가**
   - 이름: 예) `triplog`
   - Google 애널리틱스: **사용 안 함** (필요 없음)
   - 요금제는 기본값인 **Spark(무료)** 그대로 둡니다. **Blaze로 업그레이드하지 마세요.**
2. 왼쪽 메뉴 **빌드 → Authentication → 시작하기 → 로그인 방법 → Google → 사용 설정**
   - 프로젝트 지원 이메일을 고르고 저장
3. 왼쪽 메뉴 **빌드 → Firestore Database → 데이터베이스 만들기**
   - 위치: `asia-northeast3 (서울)` 추천 (나중에 못 바꿈)
   - 보안 규칙: **프로덕션 모드**로 시작
4. Firestore의 **규칙** 탭을 열고, 이 저장소의 [`firestore.rules`](../firestore.rules) 내용을 통째로 붙여넣은 뒤 **게시**
5. 톱니바퀴 → **프로젝트 설정 → 일반 → 내 앱 → 웹 앱(</>) 추가**
   - 앱 닉네임: `triplog-web` (Firebase 호스팅은 체크하지 않음)
   - 화면에 나오는 `firebaseConfig` 값을 다음 단계에서 씁니다

## 2. `.env` 파일 만들기

프로젝트 폴더에서 `.env.example`을 복사해 `.env`를 만들고 값을 채웁니다.

```powershell
Copy-Item .env.example .env
```

| `.env` 항목 | firebaseConfig 항목 |
|---|---|
| `VITE_FIREBASE_API_KEY` | `apiKey` |
| `VITE_FIREBASE_AUTH_DOMAIN` | `authDomain` |
| `VITE_FIREBASE_PROJECT_ID` | `projectId` |
| `VITE_FIREBASE_STORAGE_BUCKET` | `storageBucket` |
| `VITE_FIREBASE_MESSAGING_SENDER_ID` | `messagingSenderId` |
| `VITE_FIREBASE_APP_ID` | `appId` |

> Firebase 웹 설정 값은 비밀번호가 아닙니다. 데이터는 보안 규칙이 지킵니다. 그래도 `.env`는 GitHub에 올라가지 않도록 `.gitignore`에 들어 있어요.

이제 `npm run dev`로 브라우저에서 **실제 Google 로그인**이 됩니다.

## 3. 데스크톱 앱용 Google 로그인 클라이언트 (데스크톱 앱 실행 시 필요)

데스크톱 앱 안에서는 팝업 로그인이 안 되기 때문에, 시스템 브라우저로 로그인하고 앱으로 돌아오는 방식(OAuth 루프백)을 씁니다.

1. <https://console.cloud.google.com> 상단에서 **Firebase와 같은 프로젝트**를 선택
2. **API 및 서비스 → OAuth 동의 화면**
   - Firebase가 이미 만들어 둔 화면이 있을 거예요. 앱 이름/지원 이메일 확인
   - **게시 상태가 "테스트"면 "앱 게시"로 프로덕션 전환**: TripLog는 기본 범위(이메일, 프로필)만 쓰므로 Google 심사 없이 바로 됩니다
3. **API 및 서비스 → 사용자 인증 정보 → 사용자 인증 정보 만들기 → OAuth 클라이언트 ID**
   - 애플리케이션 유형: **데스크톱 앱**
   - 만들어진 **클라이언트 ID / 클라이언트 보안 비밀번호**를 `.env`의
     `VITE_GOOGLE_DESKTOP_CLIENT_ID`, `VITE_GOOGLE_DESKTOP_CLIENT_SECRET`에 넣기
4. 데스크톱 앱에서 로그인할 때 `invalid audience` 같은 오류가 나면:
   Firebase 콘솔 → Authentication → 로그인 방법 → Google → **외부 프로젝트의 클라이언트 ID 허용 목록**에 위 클라이언트 ID 추가

> 데스크톱 앱용 client secret은 Google 정책상 "비밀"로 취급되지 않습니다(앱 안에 포함될 수밖에 없음). 그래도 `.env`에만 두세요.

## 4. 데스크톱 앱 빌드 도구 설치 (한 번만)

Tauri는 Rust로 앱 껍데기를 만듭니다.

1. **Microsoft C++ Build Tools**: <https://visualstudio.microsoft.com/visual-cpp-build-tools/>
   설치 프로그램에서 **"C++를 사용한 데스크톱 개발"** 체크 후 설치
2. **Rust**: <https://rustup.rs> 에서 `rustup-init.exe` 실행 → 기본값(1)으로 설치
3. 새 PowerShell 창에서 확인

```powershell
cargo --version
```

(WebView2는 Windows 11에 기본 포함되어 있어 따로 설치할 필요가 없습니다.)

## 5. 실행

```powershell
npm install
```

```powershell
npm run dev
```

브라우저 개발 모드: <http://localhost:1420>

```powershell
npm run app:dev
```

데스크톱 앱 창으로 실행 (첫 실행은 Rust 컴파일 때문에 몇 분 걸려요)

```powershell
npm run app:build
```

설치 파일 만들기 (`src-tauri/target/release/bundle/` 아래 생성)

---

## 무료 한도 안에서 쓰기 위한 설계

- Firestore 무료 한도: 하루 읽기 5만 / 쓰기 2만 / 삭제 2만, 저장 1GB. 넘으면 **과금이 아니라 그날 자정(태평양 시간)까지 멈춥니다**.
- 앱은 지금 보고 있는 여행 하나만 실시간 구독합니다. 처음 열 때만 전체를 읽고, 이후에는 **바뀐 문서만** 받습니다.
- 댓글은 선택한 일정의 것만 불러옵니다.
- 입력은 타이핑이 멈춘 뒤 0.5초에 한 번 저장합니다 (글자마다 저장하지 않음).
- 일정 순서 변경은 옮긴 일정 1개만 저장합니다.
- 접속 표시는 열 때 + 2분마다 1번만 씁니다.
- Cloud Functions, Cloud Storage 등 Blaze(유료) 전용 기능은 쓰지 않습니다.

## 초대는 어떻게 전달되나요?

Spark 요금제에서는 서버가 메일을 보낼 수 없어서, 지금은 이렇게 동작합니다.

1. Manager가 "공유"에서 상대 Google 이메일과 역할을 입력해 초대
2. 안내 메시지가 클립보드에 복사됨 → 카카오톡 등으로 전달
3. 상대가 그 이메일의 Google 계정으로 TripLog에 로그인하면 "받은 초대"에 뜸 → 수락

Google 캘린더 일정 초대(Google이 무료로 초대 메일 발송)는 다음 단계에서 붙일 예정입니다.
이 기능은 캘린더 권한이 필요해서, 공개 배포 시 Google의 무료 앱 검토를 받아야 할 수 있어요.

## 사용 승인 (내 무료 한도를 허락 없이 쓰지 못하게)

- 모든 사용자는 **이 Firebase 프로젝트 하나**를 함께 씁니다. 다른 사람은 Firebase를 만들 필요 없이 앱을 설치하고 Google로 로그인만 하면 됩니다.
- 대신 **관리자가 승인한 계정만** 데이터를 읽고 쓸 수 있습니다 (보안 규칙에서 차단). Google 로그인 자체는 막을 수 없지만, 승인 전에는 여행도 사용량도 아무것도 볼 수 없어요.
- Firestore 규칙이 바뀌면 [`firestore.rules`](../firestore.rules) 내용을 콘솔의 **규칙** 탭에 다시 붙여넣고 **게시**해야 합니다.

1. 규칙을 게시한 뒤 처음 로그인하면 "이 TripLog의 관리자 등록" 화면이 나옵니다 → **내가 관리자입니다** (한 번만, 이후 변경 불가)
2. 다른 사람이 로그인하면 "승인 대기" 화면에서 기다립니다
3. 관리자는 왼쪽 위 톱니바퀴 → **설정 → 사용자 승인**에서 승인 / 거절 / 차단
4. "여행에 초대받은 사람은 자동 승인"이 켜져 있으면(기본값), 승인된 Manager가 초대한 사람은 바로 쓸 수 있어요. 끄면 초대받은 사람도 직접 승인해야 합니다

## 사용량 보기

톱니바퀴 → **설정 → 사용량**: 오늘 읽기/쓰기/삭제 사용량과 하루 무료 한도. 승인된 모든 사용자가 볼 수 있어요.
앱이 직접 센 **추정치**이고(각 기기가 3분마다 모아서 올림), 정확한 값은 Firebase 콘솔 → Firestore → 사용량에서 볼 수 있습니다.
