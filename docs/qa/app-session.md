# 앱 사용 세션 측정 설계 (app_session)

- 기준: `origin/main` `929aad5`, 브랜치 `docs/mobile-analytics-selection-live-qa`
- 범위: 앱 사용 세션 정의, `AppState` 전이 규칙, 체류/상호작용 시간 계산, 예외 처리, 의사코드, 테스트 케이스, 공수
- 공통 분석 모듈(`src/shared/analytics/`)의 API와 SDK 선정은 `docs/qa/analytics.md`를 따라요. 이 문서는 그 위에 올라가는 `app_session_start` / `app_session_end`만 정의해요.
- 표기: **확인한 사실** = 코드나 공식 문서로 확인, **제안** = 이 문서의 설계안, **미확인** = 실기기, 외부 콘솔, 팀 결정이 필요한 항목

---

## 1. 정의

### 1.1 "앱 사용 세션"이란

**제안**: 사용자가 앱을 foreground로 연 시점부터 앱을 떠난 뒤 비활성 시간이 timeout(30분)에 도달하는 시점까지를 앱 사용 세션 하나로 봐요. timeout 안에 돌아오면 같은 세션을 이어가요.

**용어 구분 (필수)**

| 용어 | 의미 | 코드 위치 |
|---|---|---|
| 앱 사용 세션 (이 문서) | 앱 실행부터 이탈까지의 분석 단위 | 아직 없음 (`src/shared/analytics/` 신설 예정) |
| 세션 모집 / 세션 채팅 | 밴드 멤버(악기 파트)를 모집하는 음악 기능 | `src/features/session/`, `src/app/band/session/`, `src/hooks/api/session/useSessionChat.ts` |
| 인증 세션 | 로그인 토큰 상태 | `src/stores/useAuthStore.ts` `setSession` / `clearSession` / `restoreSession` |

**제안**: 코드와 이벤트에서는 `appSession`, `app_session_*`처럼 항상 `app` 접두어를 붙여요. 단독 `session` 이름은 쓰지 않아요. `useAuthStore.setSession`, `useSessionChat`과 헷갈리지 않게 하려는 거예요.

### 1.2 지표 구분: SDK 자동 수집 vs 커스텀 계측

**확인한 사실**: Firebase 공식 문서 기준으로 세션은 앱이 foreground로 열릴 때 `session_start`와 함께 시작하고, 기본 timeout은 **비활동 30분**이에요. 앱에서는 background로 전환된 시점부터 timeout을 세요. `setSessionTimeoutDuration`으로 바꿀 수 있어요.
- https://support.google.com/analytics/answer/9191807
- https://firebase.google.com/docs/reference/android/com/google/firebase/analytics/FirebaseAnalytics (`setSessionTimeoutDuration(long milliseconds)`, 기본값 1800000)

**미확인**: RN Firebase JS 래퍼에 `setSessionTimeoutDuration`이 있는지와 그 시그니처는 reference.rnfirebase.io 페이지에서 확인하지 못했어요. 패키지를 설치한 뒤 타입 정의로 확인해야 해요.

**확인한 사실**: `@react-native-firebase/analytics`는 아직 설치되지 않았어요. `package.json`에는 `app`과 `messaging`만 있어요.

| 지표 | 담당 | 비고 |
|---|---|---|
| 세션 수, 사용자당 세션 수 | SDK 자동 (`session_start`) | 커스텀 불필요 |
| 평균 참여 시간 (engagement time) | SDK 자동 (`user_engagement`) | foreground 기준. 세부 정의는 SDK에 따름(**미확인**) |
| DAU/WAU, 첫 실행 | SDK 자동 (`first_open`) | |
| 세션 종료 사유 (timeout, 로그아웃, 강제 종료 복구) | **커스텀** `app_session_end.end_reason` | SDK에는 종료 이벤트가 없어요 |
| background를 뺀 foreground 체류 ms (세션 단위) | **커스텀** `fg_duration_ms` | SDK 수치와 교차 검증용 |
| 실제 상호작용 시간 / 터치 수 | **커스텀** `interaction_ms`, `touch_count` | |
| background 라이브 청취 시간 | **커스텀**, 별도 지표 (3.2) | 현재 코드상 발생 가능성 낮음 |
| 계정 전환 시 세션 분리 | **커스텀** + `setAnalyticsUserId` | |

**제안**: SDK 세션과 커스텀 세션의 timeout을 같은 30분으로 맞춰서, 두 숫자가 크게 어긋나지 않게 해요.

---

## 2. AppState 현황과 전이 규칙

### 2.1 현재 코드 (확인한 사실)

| 위치 | 용도 | 리스너 수명 |
|---|---|---|
| `src/app/_layout.tsx` `RootLayout` | 앱 루트. `AppProviders` 안에 `NativeNotificationBridge`, `PushTokenSync`를 마운트 | 앱 전체 |
| `src/providers/AppProviders.tsx` | `QueryClientProvider`만 있음 | 앱 전체 |
| `src/shared/components/NativeNotificationBridge.tsx` L53 | `active`일 때 알림 쿼리 무효화 (`status === "authenticated"`일 때만) | 로그인 상태 동안 |
| `src/shared/components/useUiMotion.ts` L16-17 | 모듈 전역 구독자 Set으로 **리스너 1개를 공유**하고 `active` 여부를 확인 | 구독자가 있는 동안 |
| `src/features/live/LiveRoomScreen.tsx` L1102 | `active` 복귀 시 라이브 채팅 `reconnectChat()` | 라이브 방 화면 |
| `src/hooks/api/session/useSessionChat.ts` L511-513 | 세션 모집 채팅 WS 재연결 / ping (`previousState` 추적) | 채팅 화면 |
| `src/features/auth/SplashScreen.tsx` L24 | `restoreSession()` 호출 (인증 복원) | 최초 진입 |

- **확인한 사실**: 앱 전역에서 AppState로 세션이나 체류 시간을 추적하는 코드는 **없어요**. 분석 모듈도 없어요.
- **확인한 사실**: `src/shared/components/AppState.tsx`는 RN `AppState`와 이름이 같은 **UI 컴포넌트**예요. 예를 들어 `BandHomeScreen.tsx` L40에서 import해요. 잘못 import할 위험이 있어요.
- **제안**: 트래커에서는 `import { AppState as RNAppState } from "react-native"`처럼 별칭을 붙여 써요.
- **확인한 사실**: 저장소로는 `expo-secure-store`만 있어요 (`src/shared/utils/secureTokenStorage.ts`, 웹은 `localStorage`). AsyncStorage는 없고, zustand `persist`도 쓰지 않아요 (`src/stores` grep 결과 없음).

### 2.2 전이 표 (제안)

`T` = timeout(30분), `gap` = 마지막 background 진입부터 지금까지의 시간

| 상황 | AppState 흐름 | 처리 | 이유 |
|---|---|---|---|
| 최초 실행 / 콜드 스타트 | (없음) → `active` | 저장된 미종료 세션이 있으면 먼저 복구 종료하고, 새 세션 `start` | 강제 종료된 이전 세션의 end를 보정하려고 |
| active 유지 | `active` | foreground 시간 누적 | |
| inactive (iOS 전용) | `active` → `inactive` → `active` | **유지**. 체류 시간 누적만 멈춰요 | 제어 센터, 알림 센터, 앱 전환기, 전화 수신 등은 짧은 일시 상태예요. Android에는 이 상태가 없어요 |
| background 진입 | → `background` | 누적 시간을 확정하고 `lastBgAt`을 기록해 저장 | 강제 종료에 대비하려고 |
| 복귀, gap < T | `background` → `active` | **유지(갱신)**. 같은 `session_id`로 누적 재개 | SDK 규칙과 같아요 |
| 복귀, gap ≥ T | `background` → `active` | 이전 세션 `end(reason=timeout)`, 새 세션 `start` | |
| 로그아웃 | `signOut()` → `clearSession()` | `end(reason=logout)`, `setAnalyticsUserId(null)`, foreground면 새 비로그인 세션 `start` | 사용자 귀속이 바뀌어요 |
| 계정 전환 | `setSession(new)`, 이전과 다른 `userId` | `end(reason=account_switch)`, 새 세션 `start`, `setAnalyticsUserId(new)` | 세션 하나에 두 사용자가 섞이지 않게 해요 |
| 401 강제 로그아웃 | `setUnauthorizedHandler` → `clearSession` (`useAuthStore.ts` L179-181) | `end(reason=logout_forced)` | 사용자가 직접 로그아웃한 경우와 구분해요 |
| 강제 종료 / OS kill | `background` 이후 이벤트 없음 | end를 보낼 수 없어요. 다음 실행 때 `end(reason=recovered)` | JS가 실행되지 않아요 |
| 동의 철회 | `setAnalyticsConsent(false)` | 세션을 **조용히 폐기**하고 저장 레코드를 삭제해요. end를 보내지 않아요 | 철회 이후에는 전송하지 않아요 |

**현재 설정 vs 제안**

| 항목 | 현재 설정 | 제안 |
|---|---|---|
| 세션 timeout | 없음 (분석 SDK 미설치) | 30분. `setSessionTimeoutDuration` 호출 없이 SDK 기본값을 쓰고, 커스텀 상수도 1800000으로 같게 둬요 |
| 세션 리스너 | 없음 | 루트에 1개 |

**timeout 후보 비교 (제안)**

| 후보 | 장점 | 단점 |
|---|---|---|
| **30분 (권장)** | SDK 기본값, 업계 표준. 공연이나 라이브 중간에 잠깐 다른 앱을 써도 세션이 이어져요 | 짧은 재방문이 합쳐져서 세션 수가 적게 잡혀요 |
| 5~10분 | 재방문 빈도를 세밀하게 볼 수 있어요 | SDK 세션 수와 어긋나서 커스텀 값도 SDK 값과 같이 바꿔야 해요. 라이브 도중 이탈이 과하게 분리돼요 |
| 60분 이상 | 긴 공연이나 라이브 시청 맥락이 보존돼요 | 하루 세션 수가 과소 집계되고, 표준과 비교하기 어려워요 |

---

## 3. 시간 계산

### 3.1 foreground 체류 vs 실제 상호작용 (제안)

- `fg_duration_ms`: `active` 상태로 있던 시간의 합이에요. background와 iOS inactive 시간은 빼요.
- `interaction_ms`: foreground 시간 중 **마지막 터치 후 60초 안**인 구간의 합이에요. 60초 이상 터치가 없으면 유휴로 봐요.
  - 터치 감지: 루트 `View`에 `onStartShouldSetResponderCapture={() => { mark(); return false; }}`를 달아요. 응답자를 가로채지 않아서 기존 제스처에 영향이 없어요.
  - **미확인**: 리스트 스크롤이나 Reanimated 제스처에서도 이 콜백이 호출되는지 실기기로 확인해야 해요.
  - 라이브 시청이나 리플레이처럼 손대지 않고 보는 화면을 상호작용으로 칠지는 팀이 결정해요 (6장).

**계산 예시 (제안)** — T = 30분, 유휴 기준 60초

| 시각 | 이벤트 | 누적 fg | 비고 |
|---|---|---|---|
| 10:00:00 | 콜드 스타트, `active`, `start` | 0 | |
| 10:00:00~10:04:00 | 계속 터치 | 4:00 | interaction 4:00 |
| 10:04:00~10:05:00 | 터치 없음 | 5:00 | 60초 이상 유휴라 interaction은 4:00 유지 |
| 10:05:00 | `background` | 5:00 | `lastBgAt` 저장 |
| 10:07:00 | `active` (gap 2분 < T) | 5:00 | 같은 세션. background 2분은 제외 |
| 10:07:00~10:10:00 | 계속 터치 | 8:00 | interaction 7:00 |
| 10:10:00 | `background` 후 강제 종료 | 8:00 | |
| 다음 날 실행 | 복구 | — | `end(reason=recovered, fg_duration_ms=480000, interaction_ms=420000)`를 보낸 뒤 새 `start` |

벽시계로는 10분이지만 `fg_duration_ms`는 8분이에요 (background 2분 제외).

### 3.2 background 라이브 청취는 별도 지표로

- **확인한 사실**: `app.json` `ios.infoPlist.UIBackgroundModes`에 `audio`가 있어요.
- **확인한 사실**: 라이브 방송과 청취 모두 `setAudioModeAsync({ shouldPlayInBackground: false })`를 써요 (`src/features/live/LiveRoomScreen.tsx` L135-140 `prepareAudioSessionForBroadcast`, L150-155 `prepareAudioSessionForListening`). 리플레이도 같아요 (`src/features/live/FanLiveReplayScreen.tsx` L156-161).
- **확인한 사실**: 라이브 오디오 수신은 `react-native-webrtc`(WHEP, `src/shared/services/liveRtc.native.ts`)로 처리하고, `expo-audio` 플레이어는 보조로 써요 (`LiveRoomScreen.tsx` L381).
- **미확인**: WebRTC 오디오가 background에서 계속 재생되는지는 iOS/Android 실기기에서 확인해야 해요. 설정만 보면 expo-audio 재생은 background에서 멈출 가능성이 높아요.
- **제안**: background 청취는 앱 세션 `fg_duration_ms`에 넣지 않아요. 라이브 화면이 `live_bg_listen_start` / `live_bg_listen_end`(`live_id`, `bg_listen_ms`)를 따로 보내요. 지금 설정에서 background 청취가 발생하지 않는다고 확인되면 구현을 보류해요.
- **제안**: background 청취 중에는 앱 세션 timeout을 연장할지(SDK의 `extend_session=1`)도 팀이 결정해요. 기본안은 연장하지 않는 거예요.

### 3.3 예외 처리 (제안)

| 문제 | 대응 |
|---|---|
| end 이벤트 누락 (강제 종료, 크래시) | background 진입 때 `{sessionId, startedAtWall, fgMs, interactionMs, lastBgAtWall, userKey}`를 저장해요. 다음 실행 때 미종료 레코드가 있으면 `end(reason=recovered)`를 보내요. 실제 종료 시각은 `ended_at_client=lastBgAtWall` 파라미터로 남겨요. SDK의 이벤트 시각은 전송 시각이 돼요 |
| 리스너 중복 (StrictMode, Fast Refresh, 재마운트) | `useUiMotion.ts`처럼 모듈 전역에 구독을 1개만 두고 `start()`를 멱등으로 만들어요. 같은 상태가 연속으로 와도 무시해요 (`useSessionChat.ts` L511 `previousState` 패턴) |
| 기기 시계 변경 | foreground 누적은 프로세스 안의 단조 시계 `performance.now()` 차이로 계산해요. 프로세스를 넘는 background gap은 벽시계(`Date.now()`)만 쓸 수 있어요. gap이 음수이거나 24시간을 넘으면 `clock_anomaly=1`을 붙이고 새 세션으로 처리해요. **미확인**: iOS/Android에서 앱이 suspend된 동안 `performance.now()`가 흐르는지 실기기 확인이 필요해요. 서버 시각 보정은 분석 SDK에 맡기고 앱에서 별도 호출은 하지 않아요 |
| 저장 / 복구 | 새 라이브러리는 추가하지 않아요. 기존 `expo-secure-store`에 키 `bscene.appSession` 하나만 두고 **background 진입 때만** 써요 (쓰기 빈도 최소화). `secureTokenStorage.clearTokens()`와는 분리해요. 로그아웃은 7장의 규칙대로 처리해요. **미확인**: iOS Keychain은 앱을 지웠다 다시 깔아도 남을 수 있어요. 첫 실행 때 timeout을 넘은 레코드는 end 없이 폐기해요 |
| 동의 철회 | `setAnalyticsConsent(false)`: 진행 중인 세션과 저장 레코드를 삭제하고, 리스너 콜백은 아무것도 하지 않게 해요. 다시 동의하면 그 시점부터 새 세션을 시작해요 |
| 웹 (`react-native-web`) | 범위 밖이에요. 트래커는 `Platform.OS === "web"`이면 no-op으로 둬요 (`NativeNotificationBridge.tsx` L34 패턴) |

---

## 4. 의사코드 (제안)

위치: `src/shared/analytics/appSession.ts`, 순수 로직은 `appSessionRules.ts`. `src/app/` 밖에 둬요.

```ts
import { AppState as RNAppState, Platform } from "react-native";
import { track, setAnalyticsUserId } from "@/shared/analytics"; // docs/qa/analytics.md 표면
export const APP_SESSION_TIMEOUT_MS = 30 * 60 * 1000;
const IDLE_MS = 60_000;

// 순수 함수: node --test로 검증 (tests/*.test.cjs 패턴)
export function decideOnActive(rec, nowWall, timeoutMs = APP_SESSION_TIMEOUT_MS) {
  if (!rec) return "start";
  const gap = nowWall - rec.lastBgAtWall;
  if (gap < 0 || gap > 24 * 3600_000) return "restart_anomaly";
  return gap >= timeoutMs ? "restart_timeout" : "resume";
}

let sub, cur, lastState, consent = false, fgSince = null, lastTouch = 0;

export function startAppSessionTracking() {          // 멱등
  if (sub || Platform.OS === "web") return;
  recoverOnLaunch();                                  // 미종료 레코드 → end(recovered)
  lastState = RNAppState.currentState;
  if (lastState === "active") onActive();
  sub = RNAppState.addEventListener("change", (next) => {
    if (next === lastState) return;
    if (next === "active") onActive();
    else pauseFg(next === "background");             // inactive: 누적만 멈춤
    lastState = next;
  });
}

function onActive() {
  if (!consent) return;
  // 복귀(background 이력 있음)일 때만 gap 판정, 진행 중 세션이 막 시작된 경우는 resume
  const d = cur?.lastBgAtWall != null ? decideOnActive(cur, Date.now()) : cur ? "resume" : "start";
  if (d !== "resume" && cur) end(d === "restart_timeout" ? "timeout" : "clock_anomaly");
  if (!cur) begin();
  fgSince = performance.now();
}
function pauseFg(toBackground) {
  if (!cur || fgSince == null) return;
  cur.fgMs += performance.now() - fgSince; flushIdle(); fgSince = null;
  if (toBackground) { cur.lastBgAtWall = Date.now(); persist(cur); } // SecureStore 1회
}
function begin() {
  cur = { id: uuid(), fgMs: 0, interactionMs: 0, touches: 0, startedAtWall: Date.now() };
  track("app_session_start", { app_session_id: cur.id, start_type: isFirstBeginInProcess() ? "cold" : "warm" });
}
function end(reason) {
  track("app_session_end", { app_session_id: cur.id, end_reason: reason,
    fg_duration_ms: Math.round(cur.fgMs), interaction_ms: Math.round(cur.interactionMs),
    touch_count: cur.touches, ended_at_client: cur.lastBgAtWall ?? Date.now() });
  cur = null; clearPersisted();
}
export function markTouch() { /* 마지막 터치 후 IDLE_MS 안의 구간만 interactionMs에 더함 */ }
export function onAuthChanged(prevUserId, nextUserId, reason) { // useAuthStore 구독
  if (prevUserId === nextUserId) return;
  if (cur) end(reason);                                // logout | account_switch | logout_forced
  setAnalyticsUserId(nextUserId);
  if (RNAppState.currentState === "active") { begin(); fgSince = performance.now(); }
}
export function onConsentChanged(granted) {
  consent = granted;
  if (!granted) { cur = null; clearPersisted(); }      // 전송 없이 폐기
  else if (RNAppState.currentState === "active") onActive();
}
```

연결 지점 (제안):
- `src/app/_layout.tsx` `RootLayout`의 `<PushTokenSync />` 옆에 `<AppSessionTracker />`(null을 반환하는 컴포넌트)를 둬요. 이 컴포넌트가 `useEffect`에서 `startAppSessionTracking()`을 호출하고, `useAuthStore`의 `user?.userId` 변화를 `onAuthChanged`로 전달해요.
- 로그아웃 사유 구분: `signOut()`(`useAuthStore.ts` L225)은 `logout`, `setUnauthorizedHandler`(L179)는 `logout_forced`로 넘겨요. 스토어를 직접 고치지 않으려면 트래커에서 "직전 signOut 호출 여부" 플래그를 두는 방법도 있어요.
- 이벤트 이름과 파라미터 타입은 `AnalyticsEvents`(analytics.md)에 추가해요. 파라미터에 토큰이나 이름 같은 개인정보는 넣지 않아요.

---

## 5. 테스트 케이스 (제안, T = 1800000ms)

순수 함수 `decideOnActive`와 누적 로직은 `node --test`로 검증할 수 있어요. 기존 `tests/notificationBridge.test.cjs`가 TS를 transpile해서 테스트하는 방식이에요. 실기기 항목은 따로 표시했어요.

| # | 시나리오 | 입력 | 기대 결과 |
|---|---|---|---|
| 1 | 짧은 복귀 | fg 60s → bg 5s → active → fg 30s → bg | 세션 1개, 같은 id, `fg_duration_ms` = 90000 (5s 제외), start 1회 / end 0회 |
| 2 | timeout 직전 | gap = 1799999 | `resume`, 세션 유지 |
| 3 | timeout 정확히 일치 | gap = 1800000 | `restart_timeout`: 이전 세션 `end(timeout)`, 새 start (규칙 `gap >= T`) |
| 4 | timeout 직후 | gap = 1800001 | `restart_timeout` |
| 5 | 강제 종료 후 재실행 | 저장 레코드 `{fgMs:480000, lastBgAtWall:X}`, 재실행 시각 X+10분 | 시작 시 `end(recovered, fg_duration_ms=480000, ended_at_client=X)` 1회, 그다음 새 start. 이전 세션을 이어가지 않아요 (콜드 스타트는 항상 새 세션) |
| 6 | 계정 전환 | user A 세션 중 → `setSession(B)` | `end(account_switch)` → `setAnalyticsUserId(B)` → 새 start. id 2개가 서로 달라요 |
| 7 | 로그아웃 | A 세션 중 `signOut()` | `end(logout)`, `setAnalyticsUserId(null)`, 로그인 화면에서 새 비로그인 세션 시작 |
| 8 | iOS inactive | active 10s → inactive 3s → active 10s | 세션 유지, `fg_duration_ms` = 20000 (**실기기**) |
| 9 | 리스너 중복 | `startAppSessionTracking()` 2회 / 같은 상태 이벤트 2회 | 구독 1개, start 1회 |
| 10 | 시계 역행 | `lastBgAtWall`이 미래 시각 (gap < 0) | 새 세션, `end_reason=clock_anomaly` |
| 11 | 동의 철회 | 세션 중 `setAnalyticsConsent(false)` | 이벤트 0건, 저장 레코드 삭제 |
| 12 | background 라이브 청취 | 라이브 청취 중 홈으로 나감 | 오디오 지속 여부를 기록. 지속되면 `live_bg_listen_*`만 증가하고 `fg_duration_ms`는 늘지 않아요 (**실기기**) |

---

## 6. 팀 결정 필요

1. timeout을 30분으로 확정할지 (SDK 기본값과 같게)
2. 정확히 일치하는 경계(`gap == T`)를 새 세션으로 볼지. SDK의 실제 경계 처리는 **미확인**이에요
3. 라이브/리플레이 시청 중에는 터치가 없어도 상호작용으로 칠지
4. background 라이브 청취를 지원할지 (현재 `shouldPlayInBackground: false`), 그리고 청취 중 세션을 연장할지
5. 로그아웃 직후 비로그인 세션을 바로 시작할지
6. 콜드 스타트를 무조건 새 세션으로 볼지 (제안), 아니면 gap < T일 때 이어갈지

## 7. 미확인 목록

- RN Firebase JS의 `setSessionTimeoutDuration` 존재 여부와 시그니처 (패키지 미설치)
- SDK `user_engagement`의 정확한 계산 규칙과 timeout 경계 처리
- background에서 WebRTC 라이브 오디오가 계속 재생되는지 (iOS/Android 실기기)
- suspend 중 `performance.now()` 동작
- 루트 터치 캡처가 스크롤이나 제스처에서도 호출되는지
- iOS Keychain(SecureStore)이 재설치 후에도 남는지와 그 영향
- 콘솔(GA4/Firebase)에서 커스텀 파라미터 등록 권한

## 8. 공수 추정 (제안)

**전제**: SDK 설치, development build, `track`/동의/`setAnalyticsUserId` 래퍼, `AnalyticsEvents` 타입 기반은 공통 분석 모듈 공수(analytics.md)에 이미 들어 있다고 보고 **제외**했어요.

| 작업 | 시간 |
|---|---|
| 규칙 순수 함수와 트래커 (AppState, 누적, 멱등성) | 4h |
| SecureStore 저장, 복구 종료, 시계 이상 처리 | 3h |
| 인증 연동 (로그아웃, 계정 전환, 강제 로그아웃 구분) | 2h |
| 터치 기반 상호작용 시간 | 2h |
| 단위 테스트 (`node --test`, 5장 #1~7, #9~11) | 3h |
| 실기기 QA (iOS/Android, #8, #12, 강제 종료) | 4h |
| background 라이브 청취 지표 (지원하기로 결정한 경우만) | +3h |
| **합계** | **18h (청취 지표 포함 시 21h)** |
