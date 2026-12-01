# TripLog 구조와 보안

설정 방법은 [SETUP.ko.md](SETUP.ko.md), 배포는 [RELEASE.ko.md](RELEASE.ko.md)를 보세요.

## 기술 스택과 선택 이유

| 영역 | 사용 | 이유 |
|---|---|---|
| 데스크톱 앱 | Tauri 2 (Rust) | 설치 파일 약 4MB, 가벼움. 자동 업데이트와 서명 지원 |
| 화면 | React 18 + TypeScript + Tailwind CSS (Vite) | 목업(노션 스타일) 그대로 구현 |
| 로그인 | Firebase Authentication (Google) | 무료. 데스크톱은 OAuth 루프백 + PKCE |
| 데이터 / 실시간 | Cloud Firestore (Spark 무료) | 실시간 동기화, 오프라인 캐시, 서버에서 강제되는 보안 규칙 |
| 지도 | MapLibre GL + OpenFreeMap 벡터 지도 | 무료, 키 없음, 사용량 제한 없음. 컬러(liberty, 다크 모드에서도 동일) 기본, 설정에서 미니멀(positron / dark) 선택, 한국어 지명 우선 (Google Maps Platform은 결제 계정 필수라 제외) |
| 주소 검색 | OpenStreetMap Nominatim | 무료, 키 없음. 초당 1회 제한 준수, 결과 캐시 |
| Google 지도 연결 | Google Maps URL 링크 | 무료, 키 없음. 장소 열기 / 하루 경로 길찾기 |
| 자동 업데이트 | Tauri updater + GitHub Releases | 무료. 업데이트 파일은 개인 키로 서명 |

**처음 검토했던 대안**: Supabase(무료 한도는 있지만 사용자가 Firebase 선호), Google Drive 저장(실시간성과 권한 관리가 약함).
최종 선택은 "완전 무료 + 결제 계정 없음" 조건에서 실시간 편집과 서버 측 권한 검사가 가장 확실한 Firebase Spark입니다.

## 데이터 구조 (Firestore)

```
config/app                         관리자(ownerUid), 초대받은 사람 자동 승인 여부
users/{uid}                        계정 상태: pending / approved / blocked
usage/{YYYY-MM-DD}                 하루 사용량 추정치 (미국 태평양 시간 기준 날짜)
invites/{tripId}_{email}           초대 (이메일은 소문자)
trips/{tripId}                     여행: 제목, 기간, managerUid, editors[], viewers[], memberUids[], members{}
trips/{tripId}/items/{itemId}      일정: 날짜, 시간, 카테고리, 상태, 비용, 담당, 주소, 지도 위치(place)
trips/{tripId}/items/{id}/comments 댓글 (선택한 일정만 불러옴)
trips/{tripId}/wishlist/{wishId}   후보지와 투표
trips/{tripId}/presence/{uid}      접속 중 표시, 수정 중인 일정
```

## 역할

| 역할 | 범위 | 할 수 있는 것 |
|---|---|---|
| **앱 관리자** | 앱 전체 (1명) | 사용자 승인 / 거절 / 차단, 자동 승인 설정. Firebase 주인 |
| **Manager** | 여행마다 정확히 1명 | 모든 편집, 멤버 초대 / 역할 변경 / 내보내기, Manager 넘기기, 여행 삭제 |
| **Editor** | 여행 | 일정, 예산, 후보지, 여행 정보 편집 |
| **Viewer** | 여행 | 보기, 댓글, 후보지 투표 |

"Manager는 한 명"은 구조로 보장됩니다: `managerUid`는 하나의 필드이고, 규칙이 Manager가 `editors`/`viewers`에 동시에 들어가지 못하게 막습니다.

## 보안 모델

모든 권한은 앱이 아니라 **Firestore 보안 규칙**([`firestore.rules`](../firestore.rules))이 서버에서 강제합니다. 앱을 조작해도 우회할 수 없습니다.

1. **승인 게이트**: Google 로그인은 누구나 되지만, `users/{uid}.status == 'approved'`가 아니면 여행, 초대 생성, 사용량 기록 등 **어떤 데이터도 읽거나 쓸 수 없습니다.** 관리자의 무료 한도를 허락 없이 쓰는 것을 막습니다.
2. **관리자 등록은 한 번만**: `config/app`은 없을 때만 만들 수 있고 이후 변경 불가.
3. **초대받은 사람만 여행 열람**: 여행 문서는 `memberUids`에 있는 사람만 읽을 수 있습니다.
4. **초대 수락 검증**: 인증된 Google 이메일과 초대 문서의 이메일이 같아야 하고, 초대에 적힌 역할로만 들어갈 수 있습니다.
5. **자동 승인 검증**: "초대로 승인"은 관리자가 허용했고 실제로 대기 중인 초대가 있을 때만 통과합니다. 차단된 계정은 스스로 승인할 수 없습니다.
6. **입력값 검증**: 필드 목록, 길이, 좌표 범위, 상태 값 등을 규칙에서 확인합니다.
7. **사용량 문서**: 승인된 사용자만, 한 번에 일정량까지 **증가만** 가능 (줄이거나 초기화 불가).

규칙은 `npm run test:rules`(Firestore 에뮬레이터)로 실제 앱과 같은 순서의 동작 49가지를 자동 검사합니다.
규칙을 바꿀 때마다 이 테스트를 통과시킨 뒤 콘솔에 게시합니다.

### 공개 저장소에서 무엇이 공개되고 무엇이 비밀인가

| 항목 | 위치 | 공개 여부 |
|---|---|---|
| 소스 코드, 보안 규칙, 문서 | GitHub | 공개 |
| Firebase 웹 설정, 데스크톱 OAuth 클라이언트 ID/비밀번호 | 로컬 `.env` → 설치 파일 안 | 저장소에는 없음. 단, **설치 파일에서 꺼낼 수 있는 값**이라 Google도 비밀로 보지 않음 |
| 업데이트 서명 개인 키 | `%USERPROFILE%\.tauri\triplog-updater.key` | **절대 비공개**. 저장소, 설치 파일 어디에도 없음 |
| 업데이트 서명 공개 키 | `src-tauri/tauri.conf.json` | 공개 (검증용) |

## 무료 한도 안에서 쓰기 위한 설계

Spark 무료 한도: 하루 읽기 5만 / 쓰기 2만 / 삭제 2만, 저장 1GB. 넘으면 과금이 아니라 그날 초기화 시각(한국 시간 오후 4~5시)까지 멈춥니다.

- 지금 보고 있는 여행 하나만 실시간 구독. 처음 한 번 읽고 이후에는 **바뀐 문서만** 받음
- 댓글은 선택한 일정 것만, 최대 100개
- 입력은 타이핑이 멈춘 뒤 0.5초에 한 번 저장
- 순서 변경은 옮긴 일정 1개만 저장 (소수 정렬 키)
- 접속 표시는 열 때 + 2분마다 1번
- 로컬 캐시(IndexedDB)로 다시 열 때 빠르고 오프라인에서도 동작

### 사용량 화면 (설정 → 사용량)

무료 요금제의 클라이언트는 실제 사용량(Cloud Monitoring)을 읽을 수 없어서, **앱이 직접 센 추정치**를 보여 줍니다.
각 기기가 자기 읽기/쓰기/삭제 횟수를 세어 3분마다 `usage/{날짜}`에 한 번에 더합니다(쓰기 1회).
보안 규칙이 하는 읽기도 대략 포함합니다. 정확한 값은 Firebase 콘솔 → Firestore → 사용량에서 확인합니다.

## 지도와 동선

- 일정의 **주소** 칸에 입력 → 검색 → 후보 선택 → `place{lat, lng, label}` 저장
- 오른쪽 패널 지도에 그날 일정을 **시간순 번호**와 점선으로 표시
- 하루 안의 순서는 **시작 시간**으로 자동 정렬. 시작 시간을 바꾸면 끝 시간도 같이 이동
- 끌어서 순서를 바꾸면 앞 일정이 끝나는 시간으로 시간이 맞춰짐
- 장소별 "Google 지도 ↗", 하루 전체 "Google 길찾기 ↗" 링크 (무료 URL)
