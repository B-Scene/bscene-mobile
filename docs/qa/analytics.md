# 모바일 이벤트 수집 설계: SDK 선택 · 이벤트 명세 · 구현 예시

- 기준: `origin/main` 929aad5 (브랜치 `docs/mobile-analytics-selection-live-qa`)
- 표기: **확인한 사실**(코드/공식 문서로 확인) · **제안**(팀 합의 필요) · **미확인**(실기기·콘솔 권한·실행이 필요해서 확인 못 함)
- 관련 문서: `docs/meeting-prep/2026-12-23-meeting-prep.md` 4장(추천 실노출 · request_id · 공연 퍼널 · 푸시 오픈 초안), `docs/qa/app-session.md`(앱 세션 규칙, 다른 담당자 작성)

---

## 1. 현재 상태

### 1-1. 패키지 · 설정

| 항목 | 내용 | 근거 | 구분 |
| --- | --- | --- | --- |
| Expo / RN | `expo ^58.0.0`, `react-native 0.88.1` | `package.json` | 확인한 사실 |
| Firebase | `@react-native-firebase/app`, `/messaging` `^27.2.0` (설치본 27.2.0) | `package.json`, `node_modules/@react-native-firebase/app/package.json:3` | 확인한 사실 |
| 분석 SDK | **없어요.** `@react-native-firebase/analytics`, amplitude, posthog, mixpanel 모두 없음. `node_modules/@react-native-firebase/`에도 `app`, `messaging`만 있음 | `package.json` | 확인한 사실 |
| Firebase 플러그인 | `plugins`에 `@react-native-firebase/app`만 있음 | `app.json` `expo.plugins` | 확인한 사실 |
| iOS 프레임워크 | `expo-build-properties` → `ios.useFrameworks: "dynamic"` | `app.json` `expo.plugins` | 확인한 사실 |
| 설정 파일 | `GoogleService-Info.plist`, `google-services.json`이 루트에 있음. `app.config.ts`에서 EAS 파일 환경변수 `GOOGLE_SERVICE_INFO_PLIST` / `GOOGLE_SERVICES_JSON`이 있으면 그 경로를 우선 사용 | `app.config.ts` 기본 export (googleServicesFile 분기) | 확인한 사실 |
| plist의 Analytics 플래그 | `IS_ANALYTICS_ENABLED` = `false` | `GoogleService-Info.plist:19-20` | 확인한 사실 |
| google-services.json | `client[].services`에 `appinvite_service`만 있고 `analytics_service`가 없어요 | `google-services.json` | 확인한 사실 |
| `firebase.json` | 없어요 (자동 수집·화면 자동 기록 설정 파일) | 루트 | 확인한 사실 |
| EAS | `cli.appVersionSource: "remote"`, 프로필 `development` / `preview` / `preview-dev` / `preview-dev-testflight` / `production` | `eas.json` | 확인한 사실 |
| 개발 API 판별 | `config.isDevelopmentApi` = API 주소가 `dev-api.bscene.app`인지 | `src/shared/constants/config.ts:5` | 확인한 사실 |

> **확인한 사실:** 현재 Firebase 프로젝트 설정 파일 2개 모두 Google Analytics가 연결되지 않은 상태로 내려받은 파일이에요. Analytics를 쓰려면 Firebase 콘솔에서 GA 연결 후 두 파일을 **다시 내려받아 교체**해야 해요. (콘솔 상태 자체는 **미확인**)

### 1-2. Firebase 초기화 · 메시징 · 분석

| 구분 | 상태 | 근거 | 구분 |
| --- | --- | --- | --- |
| Firebase app 초기화 | JS에서 `initializeApp` 호출 없음. 네이티브 설정 파일 + `@react-native-firebase/app` 플러그인으로 네이티브 자동 초기화 | `app.json` plugins, `src/` 전체 검색 | 확인한 사실 |
| 메시징 | **iOS만** `@react-native-firebase/messaging` 사용 (`getMessaging`, `getToken`, `onTokenRefresh`). Android는 `expo-notifications`의 디바이스 토큰을 FCM 토큰으로 사용 | `src/shared/utils/fcmToken.ios.ts` `getFcmToken`, `subscribeFcmTokenRefresh` / `src/shared/utils/fcmToken.ts` `getFcmToken` | 확인한 사실 |
| 분석 수집 | 없음. `src/`에 `analytics` 사용처 0건 | `src/` 검색 | 확인한 사실 |
| 기존 진단 로그 | `logAuthQaStep`, `logLiveDiagnostic`(개발 진단용, 분석 아님) | `src/features/auth/authDiagnostics.ts`, `src/shared/utils/liveDiagnostics.ts` | 확인한 사실 |

### 1-3. 앱 루트 · 인증 스토어

- **확인한 사실:** `src/app/_layout.tsx` `RootLayout`은 폰트 로드 후 `AppProviders` 안에 `NativeNotificationBridge`, `PushTokenSync`, `Stack`을 렌더해요. 분석 초기화 컴포넌트를 둘 자리는 `PushTokenSync` 옆이에요.
- **확인한 사실:** `src/stores/useAuthStore.ts`
  - `setSession` (188행): 토큰·사용자 저장 후 `status: "authenticated"`
  - `restoreSession` (271행): 앱 재시작 시 세션 복원
  - `clearSession` (166행): 토큰 삭제 + 스토어 초기화. **401 처리기**(`setUnauthorizedHandler`, 179행)와 `signOut`(225행)이 모두 이 함수를 불러요
  - `completeOnboarding` (230행)
- **제안:** `resetAnalytics()`는 `clearSession` 안에 넣어요. 사용자 로그아웃과 토큰 만료 강제 로그아웃을 한 곳에서 처리할 수 있어요. `setAnalyticsUserId`는 `setSession`과 `restoreSession` 성공 지점에서 불러요.

### 1-4. "성공"이 실제로 확정되는 위치

버튼 클릭이 아니라 **서버 응답 성공 / 미디어 연결 성공**이 확정되는 줄이에요.

| 흐름 | 성공 확정 위치 | 비고 | 구분 |
| --- | --- | --- | --- |
| 로컬 로그인(개발 API 전용) | `src/features/auth/LoginScreen.tsx` `handleLocalLogin` 215행 `await setSession(session)` 직후 | `config.isDevelopmentApi`일 때만 동작(191행) | 확인한 사실 |
| 카카오 SDK 로그인 | `LoginScreen.tsx` `handleKakaoLogin` 270~273행 → `completeMobileLogin` 178행 `setSession` 직후 | 신규 회원이면 157~170행에서 `/signup`으로 이동하고 **로그인 성공 아님** | 확인한 사실 |
| Apple SDK 로그인 | `LoginScreen.tsx` `handleAppleLogin` 329~334행 → `completeMobileLogin` 178행 | 위와 같음 | 확인한 사실 |
| OAuth 웹 콜백 | `src/features/auth/OAuthCallbackScreen.tsx` `exchange`(useEffect 내부) 55행 `setSession` 직후 | 신규 회원은 43~51행에서 `/signup`. `hasExchanged` ref로 1회만 실행(25, 31행) | 확인한 사실 |
| 소셜 회원가입 | `src/features/auth/SignupScreen.tsx` `handleSignup` 119~125행 `onSuccess` (`setSession` 후 `/onboarding/agreement`) | 가입 + 로그인 동시 | 확인한 사실 |
| 일반 회원가입 | `SignupScreen.tsx` `handleSignup` 153행 `onSuccess` | 세션 없이 로그인 화면으로 | 확인한 사실 |
| 온보딩 완료 | `src/features/onboarding/OnboardingStepScreen.tsx` `handleSaveOnboarding` 324행 `completeOnboarding` 직후 | 321행에서 서버 완료 상태 확인 | 확인한 사실 |
| 라이브 생성/예약 | `src/features/live/LiveCreateScreen.tsx` `submit` 537행 `createMutation.mutateAsync` 성공 후. 예약이면 539행 분기, 바로 시작이면 547~555행 | 생성 성공 ≠ 실제 송출 | 확인한 사실 |
| 방장 실제 송출 시작 | `src/features/live/LiveRoomScreen.tsx` `connectMedia` WHIP 분기 724행 `startWhipBroadcast` → 750행 `setMediaConnected(true)`, `isFirstConnect`가 `true`였던 경우 | 첫 연결 시 마이크는 **꺼진 상태**(736~739행). 재연결도 같은 줄을 지나므로 `isFirstConnect`로 구분 | 확인한 사실 |
| 팬 입장(API) | `LiveRoomScreen.tsx` 입장 useEffect 454행 `enterMutation.mutateAsync` 성공 | `hasEnteredRef`로 화면당 1회(416, 420행) | 확인한 사실 |
| 팬 오디오 실제 재생 | HLS: `watchHlsPlayback` 575~587행(첫 진행 감지) / WHEP: 774행 | 끊김 후 재시도도 같은 줄을 지나요 | 확인한 사실 |
| 재생 주소 대기 재입장 | `waitForPlayback` 632행 `enterLive` | **새 입장 아님**(같은 화면의 폴링) | 확인한 사실 |
| 팬 퇴장 | `LiveRoomScreen.tsx` `exitLive` 비방장 분기 1443~1451행 `leaveMutation.mutateAsync` | 실패해도 무시(`catch {}`)하고 나감. 앱 강제 종료·화면 언마운트로 나가는 경로에는 leave 호출이 없음 | 확인한 사실 |
| 방장 종료 | `exitLive` → `closeAsOwner` 1464행 성공 → 1507행 `live.close.success` | 실패 시 재시도/나가기/머무르기 선택(1476~1499행) | 확인한 사실 |
| 라이브 종료 수신(팬) | `useLiveChatSocket`의 `onEnded` 1072~1090행 | 퇴장 이유 `live_ended`로 구분 가능 | 확인한 사실 |
| 공동 진행 참여: 초대 수락 | `respondInvite` 1647행 응답 성공 → 1716행 `enterMutation` 성공 → WHIP 연결(750행, role `CO_HOST`) | `LIVE409_7`(이미 처리됨)도 입장 시도 | 확인한 사실 |
| 공동 진행 참여: 요청 후 승인 | `requestCoHost` 1603행 → 승인 이벤트(1193~1195행) 또는 폴링(1205~1256행) → `enterAsCoHost` 1161~1173행 → WHIP 연결 | 폴링이 `enterLive`를 반복 호출 | 확인한 사실 |
| 다시보기 저장 | `src/features/live/LiveEndResult.tsx` `handleReplayConfirm` 127행 `replayMutation.mutateAsync` 성공 | **저장 요청 성공**이에요. 실제 업로드 완료는 서버 처리 | 확인한 사실 |
| 다시보기 재생 시작 | `src/features/live/FanLiveReplayScreen.tsx` `togglePlayback` 349행 `playlist.play()` | 실제 재생 확인은 `status.playing` 변화로 판단 | 확인한 사실 |
| 다시보기 완료 | 전용 처리 없음. 343행에서 `status.didJustFinish`를 "다시 처음부터" 판단에만 사용 | 완료 이벤트는 새로 감지 필요 | 확인한 사실 |
| 다시보기 실패 | `loadManifest` catch 171~177행 / 네이티브 오류 리스너 199~213행 / 로드 타임아웃 251행 / 조회 실패 271행 / `togglePlayback` catch 352행 | 171행은 `error.message`를 화면에 씀 → 분석에는 쓰면 안 됨 | 확인한 사실 |

---

## 2. SDK 비교: React Native Firebase Analytics vs PostHog

| 기준 | RNFB Analytics (`@react-native-firebase/analytics`) | PostHog (`posthog-react-native`) |
| --- | --- | --- |
| Expo 네이티브 빌드 | 네이티브 모듈. Expo Go 불가, 개발 빌드 필요. `plugins`에 `@react-native-firebase/analytics`를 `@react-native-firebase/app` **뒤에** 추가. SDK 58+에서 iOS UIScene 링크 귀속을 플러그인이 처리 | 코어 SDK는 네이티브 모듈 없이 동작(문서 기준). 세션 리플레이·네이티브 크래시는 별도 `@posthog/react-native-plugin` 필요 |
| dynamic frameworks | RNFB 공식 문서가 `useFrameworks: "dynamic"`을 **필수 값**으로 안내하고 `static`은 실패한다고 명시. 현재 `app.json`과 일치 | 코어는 영향 없음. 플러그인 iOS는 CocoaPods 기본, SPM 경로는 Expo에서 미검증이라고 문서에 적혀 있음 |
| 유지보수 | 이미 `app`/`messaging` v27을 쓰고 있어 버전 맞추기만 하면 됨. 의존성 1개 추가 | 새 벤더·새 키·새 대시보드 추가 |
| 비용 | GA4 이벤트 수집은 무료(BigQuery 내보내기 시 GCP 비용 별도) — **미확인**(이번에 가격 문서는 열지 않음) | Product analytics 월 100만 이벤트 무료, 이후 이벤트당 $0.00005부터(구간별 할인) |
| 동의 제어 | `firebase.json`의 `analytics_auto_collection_enabled: false`로 시작 시 꺼 두고, 동의 후 `setAnalyticsCollectionEnabled(true)`. `setConsent`로 `analytics_storage` 등 변경 | `defaultOptIn: false` + `optIn()` / `optOut()` |
| 로그아웃 초기화 | `setUserId(null)` + `resetAnalyticsData()`(앱 인스턴스 ID 재발급) | `reset()` |
| 화면 자동 기록 | `google_analytics_automatic_screen_reporting_enabled: false`로 끌 수 있음 | expo-router에서는 자동 화면 기록이 안 되고 `posthog.screen()` 수동 호출 |
| 개발/운영 분리 | Firebase 프로젝트 분리(설정 파일 2벌) 또는 DebugView 필터. `app.config.ts`가 이미 EAS 파일 환경변수로 설정 파일을 바꿀 수 있음 | 프로젝트 API 키 2개를 `EXPO_PUBLIC_*` 환경변수로 분리 |
| 웹과의 일관성 | 웹이 Google Analytics 사용(meeting-prep 4-1) → 같은 GA4 속성/이벤트 이름 체계로 맞추기 쉬움 | 웹과 도구가 갈림 |

공식 문서(이번에 열어 본 것):
- RNFB 설치/Expo: https://rnfirebase.io/ (dynamic 필수, Expo Go 불가, iOS 15.0 / Xcode 26.2 이상, 테스트된 Expo 58.0.0)
- RNFB Analytics 사용법: https://rnfirebase.io/analytics/usage (firebase.json 키, `setConsent`, `resetAnalyticsData`, DebugView)
- PostHog RN: https://posthog.com/docs/libraries/react-native
- PostHog 가격: https://posthog.com/pricing
- 열지 않음(**미확인**): Expo 58 build-properties https://docs.expo.dev/versions/v58.0.0/sdk/build-properties/ , GA4 수집 한도 https://support.google.com/analytics/answer/9267744 , Firebase 가격 https://firebase.google.com/pricing

### 추천: **React Native Firebase Analytics** (제안)

1. 이미 RNFB v27과 `useFrameworks: "dynamic"`이 맞춰져 있어 네이티브 충돌 위험이 가장 낮아요.
2. 웹이 GA를 쓰고 있어 이벤트 이름·지표를 같이 볼 수 있어요.
3. 비용 부담이 없어요(미확인 항목 있음).

주의: 어느 SDK든 `src/shared/analytics/` 어댑터 뒤에 숨겨서 나중에 교체할 수 있게 해요(4장).

---

## 3. 이벤트 명세

### 3-1. 공통 규칙 (제안)

- 이름: `snake_case`, 40자 이하, 영문·숫자·`_`만. `firebase_`, `google_`, `ga_` 접두사 금지. 로그인·가입은 GA 권장 이벤트 `login`, `sign_up`(파라미터 `method`)을 그대로 써요. (GA 한도 문서는 **미확인**)
- 파라미터: **허용 목록에 있는 값만** 보내요. 이메일, 닉네임·이름, 채팅 내용, 토큰, 원본/서명 URL, 원본 에러 메시지는 금지.
- 에러는 `status`(HTTP 숫자)와 `code`(서버 코드 예: `LIVE409_5`)만. `src/shared/utils/getSafeErrorSummary.ts`는 axios 오류일 때만 `{status, code}`이고, 일반 `Error`면 `message`를 돌려줘요(9~10행) → 분석용으로는 **status/code만 뽑는 별도 함수**를 써야 해요.
- ID는 숫자 내부 ID(`live_id`, `performance_id`)만. 사용자 ID는 `setAnalyticsUserId`로만 설정하고 파라미터에 넣지 않아요.
- `live_session_id`: 라이브 방 화면이 마운트될 때 `createClientMsgId()`(`src/shared/utils/createClientMsgId.ts`)로 1개 만들어요. 같은 화면 안의 재연결·재입장 폴링은 같은 값을 유지해요.
- 공통 자동 파라미터(어댑터가 붙임): `app_mode`(`fan` / `band`), `env`(`dev` / `prod`).

### 3-2. 이벤트 표

| 이벤트명 | 지표 목적 | 발생 조건 | 실제 호출 위치 | 파라미터(필수 · 선택) | 예시 | 중복 방지 기준 |
| --- | --- | --- | --- | --- | --- | --- |
| `app_session_start` | DAU, 세션 수 | `docs/qa/app-session.md` 규칙 | `docs/qa/app-session.md` 참고 | 같은 문서 참고 | – | 같은 문서 참고. SDK 자동 `session_start`와 이름이 달라 겹치지 않음 |
| `app_session_end` | 세션 길이 | `docs/qa/app-session.md` 규칙 | 같은 문서 | 같은 문서 | – | 같은 문서 |
| `login` | 로그인 전환율, 수단 비율 | 기존 회원 세션 저장 성공. 버튼 탭·SDK 인증 성공만으로는 안 보냄. 신규 회원(`isNewUser`)은 보내지 않음 | `LoginScreen.tsx` `completeMobileLogin` 178행 뒤(kakao/apple), `handleLocalLogin` 215행 뒤(local), `OAuthCallbackScreen.tsx` 55행 뒤(oauth_web) | 필수 `method: "kakao" \| "apple" \| "local"`, `flow: "sdk" \| "oauth_web"` · 선택 `needs_onboarding: boolean` | `{method:"kakao", flow:"sdk", needs_onboarding:false}` | 성공 1회 = 1건. `restoreSession`(자동 복원)에서는 **보내지 않음** |
| `login_fail` | 실패 원인 | 로그인 catch | 각 핸들러 catch | 필수 `method`, `flow` · 선택 `status: number`, `code: string` | `{method:"apple", flow:"sdk", status:401}` | 사용자 취소는 제외: 기존 `isSocialSdkCancellation`(`src/features/auth/socialSdk.native.ts:73`)으로 판별 |
| `sign_up` | 가입 수 | 가입 API 성공 | `SignupScreen.tsx` `handleSignup` 119행(소셜), 153행(일반) | 필수 `method: "kakao" \| "apple" \| "local"` | `{method:"apple"}` | mutation `onSuccess` 1회. 소셜 가입 후 따로 `login`을 보내지 않음 |
| `onboarding_complete` | 온보딩 완료율 | 온보딩 저장 성공 + 서버 완료 확인 | `OnboardingStepScreen.tsx` `handleSaveOnboarding` 324행 뒤 | 필수 `initial_mode: "fan" \| "band"` · 선택 `genre_count: number`, `region_count: number` | `{initial_mode:"fan", genre_count:3, region_count:1}` | 장르·지역 **값**은 보내지 않고 개수만 |
| `live_create` | 생성 수, 예약 비율 | 생성 API 성공(버튼 탭 아님) | `LiveCreateScreen.tsx` `submit` 537행 뒤 | 필수 `live_id: number`, `start_type: "now" \| "reserve"` · 선택 `co_host_count: number`, `has_thumbnail: boolean` | `{live_id:812, start_type:"now", co_host_count:1, has_thumbnail:true}` | `submittingRef`(489행)로 이미 이중 제출 차단. 예약 수정(504행)은 제외 |
| `live_broadcast_start` | 실제 방송 수, 생성→송출 전환 | 방장 WHIP **첫** 연결 성공 | `LiveRoomScreen.tsx` `connectMedia` 750행, `isOwner && isFirstConnect` | 필수 `live_id`, `live_session_id` · 선택 `connect_ms: number` | `{live_id:812, live_session_id:"…", connect_ms:1840}` | `isFirstConnect`가 `false`면 재연결 → `live_media_reconnect`로 보냄. `live_session_id`당 1회 |
| `live_media_reconnect` | 끊김 빈도 | 첫 연결 이후 재연결 성공 | 587행(HLS), 750행(WHIP), 774행(WHEP)에서 `!isFirstConnect` | 필수 `live_id`, `live_session_id`, `protocol: "HLS" \| "WHIP" \| "WHEP"`, `role` · 선택 `attempt: number` | `{live_id:812, protocol:"HLS", role:"LISTENER", attempt:2}` | 새 입장으로 세지 않음 |
| `live_enter` | 청취자 수, 진입 경로 | 입장 API 성공 | `LiveRoomScreen.tsx` 입장 effect 454행 뒤 | 필수 `live_id`, `live_session_id`, `role: "LISTENER" \| "BROADCASTER" \| "CO_HOST"` · 선택 `source: "live_tab" \| "push" \| "band_profile" \| "deep_link"` | `{live_id:812, role:"LISTENER", source:"push"}` | `hasEnteredRef`로 화면당 1회. `waitForPlayback` 632행, `enterAsCoHost` 폴링 1161행은 **제외** |
| `live_audio_ready` | 입장→실제 청취 전환, 연결 시간 | 청취자 첫 재생 성공 | 587행(HLS, 첫 진행), 774행(WHEP)에서 `isFirstConnect` | 필수 `live_id`, `live_session_id`, `protocol` · 선택 `connect_ms` | `{live_id:812, protocol:"HLS", connect_ms:2300}` | `live_session_id`당 1회 |
| `live_exit` | 체류 시간 | 비방장이 나가기 완료(leave 성공/실패 무관하게 화면 이탈 시) 또는 종료 수신 | `exitLive` 1443~1451행, `onEnded` 1072행 | 필수 `live_id`, `live_session_id`, `reason: "user_exit" \| "live_ended"` · 선택 `duration_sec: number`, `leave_api_ok: boolean` | `{live_id:812, reason:"user_exit", duration_sec:640, leave_api_ok:true}` | `live_session_id`당 1회. 앱 강제 종료는 잡히지 않음 → 서버 기록과 비교 |
| `live_end` | 방송 길이, 종료 성공률 | 방장 종료 API 성공 | `exitLive` → `closeAsOwner` 성공, 1507행 | 필수 `live_id`, `live_session_id` · 선택 `duration_sec`, `close_retry_count: number` | `{live_id:812, duration_sec:3610, close_retry_count:0}` | 재시도 성공은 1건으로만(재시도 횟수는 파라미터로) |
| `live_cohost_join` | 공동 진행 사용률 | 공동 진행자의 WHIP 첫 연결 성공 | 750행, `role === "CO_HOST" && isFirstConnect` | 필수 `live_id`, `live_session_id`, `path: "invite" \| "request"` · 선택 `wait_sec: number` | `{live_id:812, path:"request", wait_sec:12}` | 요청 버튼(1603행)·초대 수락 응답(1647행)만으로는 안 보냄. `live_session_id`당 1회 |
| `replay_save_request` | 다시보기 허용률 | 다시보기 저장 요청 API 성공 | `LiveEndResult.tsx` `handleReplayConfirm` 127행 뒤 | 필수 `live_id` | `{live_id:812}` | `isReplayRequested`(114행)로 1회. 실제 업로드 완료는 서버 지표 |
| `replay_play_start` | 다시보기 재생 수 | 화면 진입 후 첫 `status.playing === true` | `FanLiveReplayScreen.tsx` 새 effect(119~124행 근처), 버튼은 349행 | 필수 `live_id` · 선택 `start_sec: number` | `{live_id:812, start_sec:0}` | 화면 마운트당 1회. 일시정지 후 재개는 제외 |
| `replay_complete` | 완주율 | 마지막 구간에서 `didJustFinish` | 새 effect(`status.currentIndex === segments.length-1 && status.didJustFinish`) | 필수 `live_id` · 선택 `total_sec` | `{live_id:812, total_sec:3600}` | 마운트당 1회 |
| `replay_play_fail` | 재생 실패율 | 재생 실패 표시 | 171행, 209행, 251행, 271행, 352행 | 필수 `live_id`, `stage: "query" \| "manifest" \| "native" \| "timeout" \| "play"` · 선택 `status`, `code` | `{live_id:812, stage:"timeout"}` | 같은 `stage`는 마운트당 1회. 만료 전 자동 갱신(203~207행)은 실패 아님 |

meeting-prep 4-4의 `recommendation_impression`, `performance_*`, `push_open`, `push_landed`도 같은 `AnalyticsEvents` 타입에 추가해요.

---

## 4. TypeScript 예시 (문서용, 소스에 아직 없음)

경로(제안): `src/shared/analytics/`

```ts
// src/shared/analytics/events.ts
type LiveRole = "LISTENER" | "BROADCASTER" | "CO_HOST";
type LiveBase = { live_id: number; live_session_id: string };
type SafeError = { status?: number; code?: string };

export type AnalyticsEvents = {
  app_session_start: Record<string, never>; // 상세: docs/qa/app-session.md
  app_session_end: { duration_sec?: number };
  login: { method: "kakao" | "apple" | "local"; flow: "sdk" | "oauth_web"; needs_onboarding?: boolean };
  login_fail: { method: "kakao" | "apple" | "local"; flow: "sdk" | "oauth_web" } & SafeError;
  sign_up: { method: "kakao" | "apple" | "local" };
  onboarding_complete: { initial_mode: "fan" | "band"; genre_count?: number; region_count?: number };
  live_create: { live_id: number; start_type: "now" | "reserve"; co_host_count?: number; has_thumbnail?: boolean };
  live_broadcast_start: LiveBase & { connect_ms?: number };
  live_media_reconnect: LiveBase & { protocol: "HLS" | "WHIP" | "WHEP"; role: LiveRole; attempt?: number };
  live_enter: LiveBase & { role: LiveRole; source?: "live_tab" | "push" | "band_profile" | "deep_link" };
  live_audio_ready: LiveBase & { protocol: "HLS" | "WHEP"; connect_ms?: number };
  live_exit: LiveBase & { reason: "user_exit" | "live_ended"; duration_sec?: number; leave_api_ok?: boolean };
  live_end: LiveBase & { duration_sec?: number; close_retry_count?: number };
  live_cohost_join: LiveBase & { path: "invite" | "request"; wait_sec?: number };
  replay_save_request: { live_id: number };
  replay_play_start: { live_id: number; start_sec?: number };
  replay_complete: { live_id: number; total_sec?: number };
  replay_play_fail: { live_id: number; stage: "query" | "manifest" | "native" | "timeout" | "play" } & SafeError;
};
export type AnalyticsEventName = keyof AnalyticsEvents;
```

```ts
// src/shared/analytics/adapter.ts
export interface AnalyticsAdapter {
  logEvent(name: string, params: Record<string, string | number | boolean>): void | Promise<void>;
  setUserId(id: string | null): void | Promise<void>;
  setCollectionEnabled(enabled: boolean): void | Promise<void>;
  reset(): void | Promise<void>;
}

// 개발 기본값: 콘솔만 (네이티브 모듈이 없는 Expo Go·웹에서도 안전)
export const consoleAdapter: AnalyticsAdapter = {
  logEvent: (name, params) => { if (__DEV__) console.log("[analytics]", name, params); },
  setUserId: () => {},
  setCollectionEnabled: () => {},
  reset: () => {},
};
```

```ts
// src/shared/analytics/firebaseAdapter.native.ts (SDK 추가 후. 모듈식 API 이름은 rnfirebase.io 기준)
import {
  getAnalytics, logEvent, setUserId, setAnalyticsCollectionEnabled, resetAnalyticsData,
} from "@react-native-firebase/analytics";
import type { AnalyticsAdapter } from "./adapter";

export const firebaseAdapter: AnalyticsAdapter = {
  logEvent: (name, params) => logEvent(getAnalytics(), name, params),
  setUserId: (id) => setUserId(getAnalytics(), id),
  setCollectionEnabled: (on) => setAnalyticsCollectionEnabled(getAnalytics(), on),
  reset: () => resetAnalyticsData(getAnalytics()),
};
```

```ts
// src/shared/analytics/index.ts
import type { AnalyticsEventName, AnalyticsEvents } from "./events";
import { consoleAdapter, type AnalyticsAdapter } from "./adapter";

const ALLOWED_KEYS = new Set([
  "method", "flow", "needs_onboarding", "initial_mode", "genre_count", "region_count",
  "live_id", "live_session_id", "start_type", "co_host_count", "has_thumbnail",
  "connect_ms", "protocol", "role", "attempt", "source", "reason", "duration_sec",
  "leave_api_ok", "close_retry_count", "path", "wait_sec", "start_sec", "total_sec",
  "stage", "status", "code",
]);

let adapter: AnalyticsAdapter = consoleAdapter;
let consentGranted = false; // 동의 전에는 아무것도 보내지 않음

const runSafely = (fn: () => void | Promise<void>) => {
  try {
    const result = fn();
    if (result instanceof Promise) result.catch(() => {}); // UI 경로에서 await 하지 않음
  } catch {
    // 분석 실패가 앱 동작을 막지 않음
  }
};

const sanitize = (params: object) => {
  const out: Record<string, string | number | boolean> = {};
  for (const [key, value] of Object.entries(params)) {
    if (!ALLOWED_KEYS.has(key)) continue;
    if (typeof value === "number" && Number.isFinite(value)) out[key] = value;
    else if (typeof value === "boolean") out[key] = value;
    else if (typeof value === "string") out[key] = value.slice(0, 100);
  }
  return out;
};

export const setAnalyticsAdapter = (next: AnalyticsAdapter) => { adapter = next; };

export function track<N extends AnalyticsEventName>(name: N, params: AnalyticsEvents[N]): void {
  if (!consentGranted) return;
  runSafely(() => adapter.logEvent(name, sanitize(params)));
}

export const setAnalyticsConsent = (granted: boolean) => {
  consentGranted = granted;
  runSafely(() => adapter.setCollectionEnabled(granted));
};

export const setAnalyticsUserId = (id: string | null) => {
  if (!consentGranted && id !== null) return;
  runSafely(() => adapter.setUserId(id));
};

export const resetAnalytics = () => {
  runSafely(() => adapter.setUserId(null));
  runSafely(() => adapter.reset());
};

// 서버 오류 → status/code만 (getSafeErrorSummary의 message는 쓰지 않음)
export { toAnalyticsError } from "./toAnalyticsError";
export type { AnalyticsEvents } from "./events";
```

```ts
// 연결 예시 (제안)
// src/stores/useAuthStore.ts clearSession 안
resetAnalytics();               // signOut과 401 강제 로그아웃 둘 다 처리

// LiveRoomScreen connectMedia WHIP 분기 750행 근처
if (isFirstConnect) {
  track(isOwner ? "live_broadcast_start" : "live_cohost_join", /* ... */);
} else {
  track("live_media_reconnect", { live_id, live_session_id, protocol: "WHIP", role, attempt: retryAttempts });
}
// 주의: 현재 코드는 736행에서 isFirstConnect를 쓰고 744행에서 false로 바꿔요 → 바꾸기 전에 값을 저장해야 해요.
```

`firebase.json`(제안, 루트):

```json
{
  "react-native": {
    "analytics_auto_collection_enabled": false,
    "google_analytics_automatic_screen_reporting_enabled": false
  }
}
```

---

## 5. 자동 이벤트 · 중복 위험

| 항목 | 내용 | 구분 |
| --- | --- | --- |
| 자동 `screen_view` | 네이티브 화면(뷰 컨트롤러/액티비티) 기준이라 Expo Router 경로와 맞지 않아요. 수동 `screen_view`와 섞이면 중복 | 제안: `google_analytics_automatic_screen_reporting_enabled: false`, 필요하면 Expo Router 경로 변경 시 수동 기록 |
| 자동 `session_start` / `first_open` / `user_engagement` | 동의 전에 수집되면 안 됨 → `analytics_auto_collection_enabled: false`로 시작 | 제안 |
| `app_session_start` vs `session_start` | 정의가 달라 숫자가 다를 수 있음. 대시보드에서 어느 쪽을 공식으로 쓸지 정해야 해요 | 제안 (규칙은 `docs/qa/app-session.md`) |
| `notification_open` / `notification_receive` (FCM 자동) | meeting-prep의 `push_open`과 겹칠 수 있음. 자동 이벤트는 앱 상태·`notificationId`를 못 담으니 `push_open`을 공식으로 | 제안. 자동 수집 여부는 **미확인** |
| 로그인 중복 | `OAuthCallbackScreen`은 `hasExchanged`로 1회, `restoreSession`에서는 보내지 않음 | 확인한 사실 + 제안 |
| 라이브 재연결 | 같은 성공 줄(587/750/774행)을 재연결도 지나감 → `isFirstConnect`로 분리 | 확인한 사실 |
| 디자인 미리보기 | `isDesignPreview`(개발 전용) 경로에서는 `track`을 부르지 않음 | 제안 |

### DebugView 확인 절차 (미확인: 실행하지 않음)

1. Firebase 콘솔에서 GA 연결 → plist/json 재다운로드 → 개발 빌드(`development` 프로필) 설치
2. iOS: Xcode Scheme 실행 인자에 `-FIRDebugEnabled` (끌 때 `-FIRDebugDisabled`). EAS 빌드 앱은 Xcode로 실행할 수 없어서 로컬 `npx expo run:ios`가 필요할 수 있어요
3. Android: `adb shell setprop debug.firebase.analytics.app com.bscene.mobile` (끌 때 `.none.`)
4. 콘솔 → DebugView에서 확인: 동의 전 이벤트 0건 → 동의 후 `login` → 라이브 방 입장·송출·나가기 → 로그아웃 후 사용자 ID 초기화
5. 일반 업로드는 최대 약 1시간 걸릴 수 있어요(RNFB 문서)

---

## 6. 공수 (person-hour)

전제: RNFB Analytics 채택, 동의 화면 UI는 기존 약관/알림 권한 화면에 토글 1개 추가 수준, Firebase 콘솔 권한이 있는 사람이 설정, 앱 세션 이벤트 구현은 `docs/qa/app-session.md` 몫이라 제외.

| 구분 | 작업 | 시간 |
| --- | --- | --- |
| 구현 | `src/shared/analytics/`(타입, 어댑터, 허용 목록, 오류 변환) | 3h |
| 구현 | 로그인·가입·온보딩 연결 + `useAuthStore` 연결 | 1.5h |
| 구현 | 라이브 방(첫 연결/재연결 구분, `live_session_id`, 체류 시간) + 생성 | 4h |
| 구현 | 다시보기 저장/재생/완료/실패 | 2h |
| 구현 | 동의 토글 연결, lint·tsc | 1.5h |
| **구현 합계** | | **12h** |
| 설정 | Firebase 콘솔 GA 연결, 설정 파일 2개 교체 | 1h |
| 설정 | 패키지 추가(`npx expo install @react-native-firebase/analytics`), 플러그인, `firebase.json` | 1h |
| 설정 | 개발/운영 분리(프로젝트 분리 시 EAS 파일 환경변수 등록) | 1.5h |
| **설정 합계** | | **3.5h** |
| 검증 | DebugView iOS·Android 기본 흐름 | 3h |
| 검증 | 라이브 다기기 시나리오(방장·팬·공동 진행, 끊김·재연결·종료) | 3h |
| 검증 | 중복·동의 전 차단·로그아웃 초기화 확인 | 2h |
| **검증 합계** | | **8h** |
| **총합** | | **23.5h** |

EAS 빌드 대기(별도, 사람 시간 아님): iOS·Android 개발 빌드 1회당 약 30~60분 × 최소 2회(설정 반영, 수정 반영) = **약 2~4시간**. 무료 플랜 대기열이면 더 길어질 수 있어요(**미확인**).

---

## 7. 미확인 목록

- Firebase 콘솔의 GA 연결 여부, 웹 GA4 속성과 같은 속성을 쓸지
- 개발/운영 Firebase 프로젝트가 따로 있는지(현재 저장소에는 설정 파일 1벌)
- `@react-native-firebase/analytics` 27.x가 현재 dynamic frameworks + `react-native-webrtc` 조합에서 빌드되는지(문서는 dynamic 필수라고 함, 실제 빌드 미실행)
- 자동 `screen_view` 끄기 후 실제로 0건인지, FCM 자동 알림 이벤트 수집 여부
- `isSocialSdkCancellation`이 카카오·Apple 취소를 실제 기기에서 모두 잡는지
- GA4 이벤트/파라미터 한도, Firebase 가격 문서(링크만 기재)
- DebugView 절차 전체(실행 안 함)

## 8. 팀 결정 필요

1. 수집 도구: RNFB Analytics(추천) / PostHog / 서버 수집 API
2. 동의 방식: 옵트인(동의 전 차단, 이 문서 기본값) / 옵트아웃. 개인정보 처리방침 문구 추가 여부
3. 사용자 ID: 내부 `userId`를 그대로 넣을지, 넣지 않을지
4. 개발/운영 분리: Firebase 프로젝트 분리 / 한 프로젝트 + DebugView 필터
5. "실제 방송 시작" 기준: WHIP 첫 연결(이 문서) / 첫 마이크 켜기(`toggleMic`)
6. 세션 지표 공식값: `app_session_start` / SDK `session_start`
7. 팬 퇴장 누락(앱 강제 종료)을 서버 기록으로 보완할지
