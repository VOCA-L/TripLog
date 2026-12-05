# TripLog

여럿이 동시에 편집하는 여행 플래너 데스크톱 앱.

- **데스크톱**: Tauri 2 (Windows)
- **화면**: React 18 + TypeScript + Tailwind CSS (Vite)
- **백엔드**: Firebase **Spark(무료)** — Authentication(Google 로그인) + Cloud Firestore(실시간 DB)
- 서버 코드 없음. 권한은 [`firestore.rules`](firestore.rules)가 서버에서 강제합니다.

문서:

- [설정 가이드](docs/SETUP.ko.md): Firebase, Google 로그인, `.env`, 개발 도구, 문제 해결
- [구조와 보안](docs/ARCHITECTURE.ko.md): 기술 선택, 데이터 구조, 역할, 보안 규칙, 무료 한도 설계, 지도
- [배포와 자동 업데이트](docs/RELEASE.ko.md): `npm run release`, 서명 키, 공개 저장소 보안 점검

 Firebase 설정 전에는 샘플 데이터로 **데모 모드**가 실행됩니다.

## 역할

| 역할 | 할 수 있는 것 |
|---|---|
| **Manager** (1명, 여행을 만든 사람) | 모든 편집 + 멤버 초대/역할 변경/내보내기, Manager 넘기기, 여행 삭제 |
| **Editor** | 일정, 예산, 후보지, 여행 정보 편집 |
| **Viewer** | 보기, 댓글, 후보지 투표 |

Manager가 정확히 한 명인 것은 데이터 구조(`managerUid` 단일 필드)와 보안 규칙 양쪽에서 보장됩니다.
초대받지 않은 계정은 여행을 읽을 수 없고, 초대는 받은 사람의 **인증된 Google 이메일**과 일치해야 수락됩니다.

## 폴더 구조

```
src/
  data/          데이터 모델(types), 저장소 인터페이스(repo), Firestore 구현, 데모용 메모리 구현
  lib/           Firebase 초기화, Google 로그인(브라우저 팝업 / 데스크톱 루프백), 날짜·포맷 도우미
  hooks/         여행 실시간 구독, 동시 편집용 입력 동기화
  components/    사이드바, 상단 바, 문서 캔버스, 타임라인/예산 표, 사이드 피크(지도+속성+댓글), Ctrl+K, 공유
  screens/       로그인, 내 여행 목록, 여행 작업 공간
src-tauri/       데스크톱 앱 껍데기 (Rust)
firestore.rules  보안 규칙
```

## 명령어

| 명령 | 설명 |
|---|---|
| `dev.bat` (더블클릭) | 개발용 데스크톱 창 한 번에 실행 (`web`, `demo` 옵션) |
| `npm run dev` | 브라우저에서 개발 (http://localhost:1420) |
| `npm run app:dev` | 데스크톱 앱 창으로 개발 (Rust 필요) |
| `npm run app:build` | 설치 파일 만들기 → `Release/` 폴더에 설치 파일과 안내문 복사 |
| `npm run deploy:web` | 모바일 웹을 Firebase Hosting에 배포 |
| `npm run typecheck` | 타입 검사 |
