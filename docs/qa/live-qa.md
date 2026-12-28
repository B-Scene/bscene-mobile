# 라이브(오디오 방송) QA 문서

> 기준: `origin/main` **929aad5** (PR #65 `2b5dd87`, PR #66 `6c26d73` 포함)
> 대상: Expo SDK 58 · React Native 0.88.1 · react-native-webrtc ^124 · expo-audio ~58 · Expo Router
> 담당: 라이브 QA (재범 담당 목록 기준)
> 작성 방식: 코드 검토만 직접 수행했어요. 실기기, 승인된 테스트 계정, Figma 접근이 없어서 기기·디자인 항목은 모두 **미실행**이에요.

## 0. 판정 기준과 검증 방법 태그

| 태그 | 뜻 |
|---|---|
| `[코드 검토]` | 저장소 코드를 읽고 판단했어요. 실제 동작은 보장하지 않아요. |
| `[자동 테스트]` | `tests/*.test.cjs`, `tsc`, `lint` 결과예요. |
| `[실기기 검증]` | 실제 iOS/Android 기기에서 직접 확인해야 해요. |

| 판정 | 뜻 |
|---|---|
| 통과 | 기대값과 일치해요 |
| 실패 | 기대값과 달라요. 코드 검토로 찾은 경우 `실패(코드 검토)`로 적어요 |
| 미실행 | 아직 확인하지 않았어요 (기기/계정/Figma 필요) |
| 코드상 수정됨-실기기 미검증 | 수정 코드는 있지만 기기에서 확인하지 않았어요 |

공통 전제:
- `react-native-webrtc`는 Expo Go에 없어서 **development build**(`eas build --profile development` 또는 `npx expo run:ios|android`)가 필요해요.
- 토큰, 계정 비밀번호, 개인정보는 이 문서와 증거 자료에 남기지 않아요. 스크린샷은 닉네임·프로필을 가려 주세요.

---

## 1. 원본 QA 목록 → 코드 상태 매핑 `[코드 검토]`

| ID | 원본 QA 항목 | 수정 위치 (2b5dd87) | 코드상 동작 | 판정 | 남은 위험 |
|---|---|---|---|---|---|
| A1 | 다시보기 시간이 0초로 나옴 (메인만, 더보기는 정상) | `src/features/live/LiveHomeScreen.tsx` L63-73 (`missingIds` + `getReplayList`), L93 `withReplayDurations`, L669 배지 조건 렌더 / `src/features/live/liveRoomRules.ts` `replaySeconds`, `withReplayDurations` | 홈 응답에 길이가 없거나 0 이하이면 `getReplayList({filter:"all", sort:"LATEST"})` 1페이지(기본 `size=10`, `src/api/live/live.ts` L361-366)에서 `liveId`로 길이를 채워요. 끝내 없으면 배지를 숨겨요(0초 표시 안 함). | 코드상 수정됨-실기기 미검증 | 최신 10개 밖 다시보기는 배지가 사라져요 → F2 |
| A2-a | 진행자(밴드) 표시 없음 — 무대 영역 | `src/features/live/LiveRoomParts.tsx` `LiveRoomStage` L212-214 (`진행자` 라벨), 스타일 `hostLabel` L1196-1201 | 밴드명·인증 배지 옆에 항상 `진행자` 라벨을 표시해요. 멤버 시트(`LiveRoomMemberSheet` L1028-1041)는 `/members`가 송출자·공동 진행자만 준다는 전제로 전원에게 `진행자` 배지를 붙여요. | 코드상 수정됨-실기기 미검증 | `/members` 응답에 일반 청취자가 섞이면 오표시 (서버 확인) |
| A2-b | 진행자(밴드) 표시 없음 — 채팅 강조 | `src/features/live/LiveRoomScreen.tsx` L1964-1972 `isHighlighted`, `LiveRoomParts.tsx` `ChatRow` L286 (`· 밴드`) | 강조 조건: ① 내가 송출 권한자이고 내 메시지, ② `coPublishers`에 있는 사용자, ③ 보낸 사람 프로필 URL이 밴드 프로필 URL과 같음 | **실패(코드 검토)** | 팬 기기에서 방장 채팅이 강조되지 않을 수 있어요 → F1 |
| A3 | 신고 안 됨 | `src/api/live/live.ts` L160 `reportLiveChat` (`POST /lives/{liveId}/reports`), `LiveRoomScreen.tsx` L2040 `setReportTarget`, L2060 호출, `LiveRoomParts.tsx` `LiveRoomReportModal` (이중 제출 방지 `pending` ref, 실패 시 Alert), 신고 사유 코드 `VIOLENCE`/`ETC`로 변경 | 다른 사람 메시지 길게 누르기 → 액션 시트 → 350ms 후 전체 화면 신고 모달 → API 성공 시에만 접수 완료 화면. 밴드 모드에서도 신고 가능해졌어요(`senderId > 0`, 같은 `liveId`, 본인 제외). | 코드상 수정됨-실기기 미검증 | 차단은 여전히 안내 Alert뿐이에요 → F4 |
| A4 | 채팅 바텀 모달 핸들 터치 시 동작 이상·바텀 내비 이상 | `LiveRoomParts.tsx` `LiveRoomChatList` L406 `hitSlop`, L417 `CHAT_DRAG_SLOP`(8pt), L428 `shouldToggleChat`, 핸들 영역 `chatHandleButton` minHeight 36 / `LiveRoomActionBar` bottom 8 | 8pt 미만 움직임은 탭(토글), 드래그는 반대 상태 방향으로 40pt 이상일 때만 토글. 드래그 중 위치는 `dragTop`으로만 보관하고 놓으면 초기화. 펼침 시 하단 액션 바(멤버/채팅/마이크)는 숨기고 입력창을 보여요. 앱 하단 탭 내비는 방/다시보기 화면에서 숨김(`src/features/navigation/BottomNavigation.tsx` L109-111). | 코드상 수정됨-실기기 미검증 | 시트 이동에 애니메이션이 없어 즉시 이동해요 (디자인 비교 U7) |
| A5 | 채팅 시트 끌어올렸을 때 opacity가 디자인과 다름 | `LiveRoomParts.tsx` `LIVE_CHAT_AREA_BACKGROUND` L96-99 (불투명 `#FEF5DF` 밴드 / `#FFF5F8` 팬), 딤 L379-394 `rgba(20,20,20, progress*0.5)`, zIndex 65(딤)/70(시트) | 시트 배경을 불투명으로 바꾸고 뒤쪽 딤을 따로 그려 메시지가 어두워지지 않게 했어요. 딤 투명도는 펼친 정도에 따라 0→0.5. | 코드상 수정됨-실기기 미검증 | Figma 값 미확인 (U8) |
| A6 | iOS/Android 다시보기 시간 여백 다름 | `LiveHomeScreen.tsx` 스타일 `replayDuration`/`replayDurationText` L1139-1158, `src/features/live/FanLiveListScreen.tsx` L645-664 | 고정 `height:18` → `minHeight:18` + `paddingHorizontal:5`, `paddingVertical:3`, `lineHeight:13`, `includeFontPadding:false`(Android 전용). | 코드상 수정됨-실기기 미검증 | 다시보기 **재생 화면** 시간 행(`FanLiveReplayScreen.tsx` `timeRow`/`elapsed`/`total` L713-731)은 수정되지 않았어요. 원래 지적이 어느 화면인지 확인 필요 (U3) |
| A7 | 라이브 시작 시 글 위치 다름 | `src/features/live/LiveRoomStartGuide.tsx` L13 `numberOfLines={1} adjustsFontSizeToFit`, L53 `bottom:121`, 말풍선 `width:266`, `content paddingRight:30` L71, 꼬리 `alignSelf:center` / `LiveRoomGuide.tsx` `bottomShift` 계산 변경 | 말풍선 꼬리 끝(121-17=104pt)이 마이크 버튼 상단(액션바 bottom 8 + 62 + 18 = 88pt)보다 16pt 위에 와요. 제목은 한 줄 고정. | 코드상 수정됨-실기기 미검증 | 본문이 오른쪽 30pt 여백 때문에 말풍선 중앙보다 15pt 왼쪽에 정렬돼요 (U6) |
| A8 | 다시보기 재생 시 밴드 프로필 이미지 최신화 안 됨 | `src/hooks/api/live/useLive.ts` `useReplayPlaybackQuery` L340-342 (`gcTime:0`, `refetchOnMount:"always"`), `FanLiveReplayScreen.tsx` L408 `bandProfileImageUrl`만 사용 | 화면에 들어올 때마다 재조회하고, 썸네일 등 다른 이미지로 대체하지 않아요. | 코드상 수정됨-실기기 미검증 | 서버가 라이브 당시 스냅샷 URL을 주거나, 같은 URL로 이미지만 바뀌면 `expo-image` 디스크 캐시 때문에 이전 이미지가 보일 수 있어요 (`src/shared/components/ProfileImage.tsx` L42, `cachePolicy` 미지정) → F9 |

---

## 2. 코드 검토 발견 사항 `[코드 검토]`

| ID | 내용 | 근거 (경로:줄) | 판정 | 우선순위 |
|---|---|---|---|---|
| F1 | **팬 기기에서 방장(밴드) 채팅이 진행자로 강조되지 않을 가능성.** 팬은 `canBroadcast`가 false이고, `coPublishers`는 공동 송출 재생용 목록(`useCoPublisherPlayback`)이라 방장 본인이 들어 있다는 보장이 없어요. 남는 조건은 `senderProfileImageUrl === live.bandProfileImageUrl`인데, 방장은 라이브 생성 시 멤버 프로필(`CreateLiveRequest.bandMemberProfileImageUrl`)을 쓰므로 밴드 프로필과 다를 수 있어요. 채팅 메시지 타입(`LiveChatMessage`, `src/types/live/live.ts` L329-343)에 역할/방장 여부 필드가 없어요. | `src/features/live/LiveRoomScreen.tsx` L1964-1972, `src/types/live/live.ts` L147-150, L329-343 | 실패(코드 검토) — 서버 응답 확인 필요 | 높음 |
| F2 | **홈 다시보기 길이 보완이 최신 10개로 한정.** 홈 항목이 최신 10개 밖이면 길이를 못 찾아 배지가 사라지고, 더보기 화면(`00:00:00` 또는 실제 값)과 표시가 달라져요. | `src/features/live/LiveHomeScreen.tsx` L63-73, `src/api/live/live.ts` L361-366 | 실패(코드 검토, 조건부) | 중간 |
| F3 | **더보기 화면의 0 처리 불일치.** `durationSeconds ?? durationSec ?? 0`은 `durationSeconds: 0`이면 `durationSec`로 넘어가지 않아요. 홈은 `replaySeconds`로 0 이하를 건너뛰어요. 서버가 0을 주면 더보기에서 `00:00:00`이 나와요. 홈 배지는 `numberOfLines={1}`이 있지만 더보기는 없어요. | `src/features/live/FanLiveListScreen.tsx` L435-440, `src/features/live/liveRoomRules.ts` `replaySeconds` | 실패(코드 검토, 조건부) | 낮음 |
| F4 | **사용자 차단 미연동.** 액션 시트·신고 완료 화면의 차단 버튼은 "서버 차단 API 연결 후 사용할 수 있어요" Alert만 띄워요. | `src/features/live/LiveRoomScreen.tsx` L2047, L2070 | 실패(코드 검토) — 기능 미구현 | 중간 (팀 결정) |
| F5 | Android 키보드 대응을 OS 기본값에 맡겨요. `Screen`의 `KeyboardAvoidingView`가 Android에서 `behavior: undefined`라 edge-to-edge 환경에서 입력창이 키보드에 가려질 수 있어요. | `src/shared/components/Screen.tsx` L52, `LiveRoomParts.tsx` `composerWrap` L1385-1391 | 미실행 (U9에서 확인) | 중간 |
| F6 | 채팅을 펼치면 딤(`top: -insets.top`, 전체 화면)이 헤더의 `나가기/라이브 종료` 버튼까지 덮어요. 나가려면 먼저 딤을 눌러 접어야 해요. 의도인지 확인이 필요해요. | `LiveRoomParts.tsx` L379-394 | 미실행 (U10) | 낮음 |
| F7 | 시작 안내 본문이 말풍선/꼬리 중앙보다 15pt 왼쪽에 놓여요 (`paddingRight:30`). | `src/features/live/LiveRoomStartGuide.tsx` L71 | 미실행 (U6) | 낮음 |
| F8 | 채팅 시트 펼침/접힘 전환에 애니메이션이 없어요 (`top` 값 즉시 변경). | `LiveRoomParts.tsx` L349-352, L396-400 | 미실행 (U7) | 낮음 |
| F9 | 다시보기 밴드 이미지는 서버 응답과 이미지 캐시에 의존해요. | `useLive.ts` L340-342, `ProfileImage.tsx` L42 | 미실행 (U4) | 중간 |

---

## 3. 실기기 검증 체크리스트 `[실기기 검증]`

공통 준비:
- 기기 A: 밴드(방장) 계정, 기기 B: 팬(청취자) 계정, 선택 기기 C: 같은 밴드의 다른 멤버(공동 진행자).
- 교차 조합 2회: ① iOS 송출 → Android 수신, ② Android 송출 → iOS 수신.
- `환경·빌드 SHA` 칸에는 `기기/OS 버전/빌드 프로필/커밋 SHA`를 적어 주세요. 예: `iPhone 15 · iOS 18.x · dev build · 929aad5`.
- 증거는 화면 녹화(소리 포함) 또는 스크린샷 파일명으로 적어 주세요.

| ID | 환경·빌드 SHA | 역할 | 재현 순서 | 기대값 | 실제 결과 | 판정 | 증거 | 우선순위 |
|---|---|---|---|---|---|---|---|---|
| D1 | iOS / Android · 929aad5 | 밴드 | 1) 앱 마이크 권한 초기화 2) 라이브 생성 → 입장 3) 권한 팝업에서 허용 | 권한 팝업 1회, 허용 후 마이크 버튼이 `마이크 켜기` 상태로 연결되고 시작 안내 말풍선이 보여요 (첫 연결은 음소거, `LiveRoomScreen.tsx` L736-740) | | 미실행 | | 높음 |
| D2 | iOS / Android · 929aad5 | 밴드 | 1) 권한 거부 2) 라이브 입장 | 배너 "마이크 권한이 필요해요. 설정에서 마이크 접근을 허용한 뒤 다시 입장해 주세요." 재시도 반복 없음 (`L795-799`) | | 미실행 | | 높음 |
| D3 | iOS / Android · 929aad5 | 밴드 + 팬 | 1) 밴드가 마이크 테스트 화면(`LiveMicTestScreen`, 5초 녹음)에서 녹음·재생 2) 실제 방송에서 같은 말로 송출 3) 팬 기기에서 청취 | 사전 테스트에서 들린 음량·음질과 팬 수신이 크게 다르지 않아요. 팬 기기에서 소리가 끊기지 않아요 | | 미실행 | | 높음 |
| D4 | iOS 송출 / Android 수신 · 929aad5 | 밴드 + 팬 | 1) iOS 밴드 방송 시작 → 마이크 켜기 2) Android 팬 입장 3) 1분 이상 청취 | 팬에게 소리가 들리고 파형이 움직여요. 지연은 체감 범위로 기록 | | 미실행 | | 높음 |
| D5 | Android 송출 / iOS 수신 · 929aad5 | 밴드 + 팬 | D4와 역할 기기 반대로 | 위와 같음. iOS 무음 모드에서도 들려요 | | 미실행 | | 높음 |
| D6 | 양 OS · 929aad5 | 밴드 + 팬 | 1) 송출 중 마이크 끄기 2) 10초 후 켜기 반복 3회 | 끄면 팬 쪽 무음, 켜면 즉시 재개. 공동 진행자 기기에는 음소거 배너 표시 (`L1891-1896`) | | 미실행 | | 높음 |
| D7 | 양 OS · 929aad5 | 팬 | 청취 중 가운데 스피커 버튼으로 소리 끄기/켜기 | 내 기기 소리만 꺼지고 방송에는 영향 없음 (`L409-410`) | | 미실행 | | 중간 |
| D8 | 3대 · 929aad5 | 밴드 + 공동 진행자 + 팬 | 1) 방송 중 기기 C가 `공동 진행 요청` 2) 방장 승인 3) C 말하기 | 승인 후 방장 소리가 끊기지 않고 팬이 두 사람 소리를 모두 들어요. 방장 기기에서도 C 소리가 들려요 | | 미실행 | | 높음 |
| D9 | 3대 · 929aad5 | 공동 진행자 | C가 방에서 나가기 | 방장 소리 유지, 팬 쪽 끊김 없음. 멤버 시트에서 C 제거 | | 미실행 | | 높음 |
| D10 | 양 OS · 929aad5 | 밴드 / 팬 | 1) 방송 중 Wi-Fi 끄기 10초 → 켜기 2) 30초 이상 끊기 | 짧은 끊김은 "오디오 연결이 끊겨 다시 연결하고 있어요." 후 자동 복구, 5회 실패 시 "나갔다가 다시 입장해 주세요" (`L494-526`, `MAX_RTC_RETRY_ATTEMPTS=5`). 복구 후 마이크 상태 유지 (`L742`) | | 미실행 | | 높음 |
| D11 | 양 OS · 929aad5 | 팬 | 청취 중 홈으로 나갔다가 복귀 | 채팅 재연결(`L1102-1105`), 끊김 길면 회색 배너. 소리 재개 여부 기록 | | 미실행 | | 중간 |
| D12 | 양 OS · 929aad5 | 밴드 + 팬 | 방장이 `라이브 종료` | 방장: 종료 결과 화면이 유지되고 탭 이동 전까지 사라지지 않아요 (`LiveEndResult`, `L1761-1771`). 팬: "라이브가 종료되었어요" Alert → 라이브 탭 이동 | | 미실행 | | 높음 |
| D13 | 양 OS · 929aad5 | 밴드 | 종료 결과 화면에서 `다시보기 허용` | "다시보기 저장을 요청했어요…" 안내, 버튼 완료 상태로 비활성 (`LiveEndResult.tsx` L111-134) | | 미실행 | | 높음 |
| D14 | 양 OS · 929aad5 | 밴드 + 팬 | 다시보기를 허용하지 않고 종료 | 팬 다시보기 목록·홈에 해당 방송이 나오지 않아요 | | 미실행 | | 중간 |
| D15 | 양 OS · 929aad5 | 팬 | D13 후 처리 시간 경과 뒤 목록 새로고침 | 처리 전 진입 시 "다시보기를 준비 중이거나 보관 기간이 지났어요"(`LIVE404_3`), 처리 후 홈·더보기 목록에 노출되고 시간 배지가 같아요 | | 미실행 | | 높음 |
| D16 | 양 OS · 929aad5 | 팬 | 다시보기 재생 → 10초 앞/뒤 → 진행바 드래그 → 끝까지 재생 → 다시 재생 | 소리 재생, 탐색 위치 정확, 끝에서 재생 누르면 처음부터 (`FanLiveReplayScreen.tsx` L346-351). 총 길이가 홈·더보기 배지와 일치 | | 미실행 | | 높음 |
| D17 | 양 OS · 929aad5 | 팬 | 서명 URL 만료 시간 이상 재생(또는 일시정지 후 대기) | 만료 60초 전 자동 갱신, 위치 유지 (`L228-238`) | | 미실행 | | 낮음 |
| D18 | 양 OS · 929aad5 | 팬 / 밴드 | 1) 상대 채팅 길게 누르기 2) `댓글 신고하기` 3) 사유 선택·상세 입력 4) `신고하기` | 접수 중 표시 → 성공 시 "신고가 접수됐어요". 서버(관리자) 쪽에 사유·메시지 내용이 기록돼요. 내 메시지·시스템 메시지는 시트가 열리지 않아요 | | 미실행 | | 높음 |
| D19 | 양 OS · 929aad5 | 밴드 + 팬 | 방장이 채팅 전송 → 팬 기기에서 확인 | 방장 채팅이 강조 말풍선 + 마이크 배지 + `이름 · 밴드`로 보여요 (F1 확인) | | 미실행 | | 높음 |

---

## 4. 디자인/UX 비교 (팬·밴드) `[실기기 검증]` + Figma

Figma: `B-Scene` 파일 node `8416-37370` — 이번 작업에서는 접근 권한이 없어 **미확인**이에요. 아래 "현재 코드 값"을 Figma 수치와 비교해 주세요.

| ID | 환경·빌드 SHA | 역할 | 재현 순서 | 기대값 (Figma 비교 포인트) | 현재 코드 값 | 판정 | 증거 | 우선순위 |
|---|---|---|---|---|---|---|---|---|
| U1 | 양 OS · 929aad5 | 팬 | 홈 다시보기 카드와 `더보기` 목록에서 같은 방송 시간 비교 | 두 화면 시간이 같고 0초가 나오지 않아요 | 홈: 값 없으면 배지 숨김 / 더보기: 값 없으면 `00:00:00` (F2, F3) | 미실행 | | 높음 |
| U2 | iOS vs Android · 929aad5 | 팬 | 홈·더보기 시간 배지 확대 캡처 비교 | 위아래 여백이 두 OS에서 같아요 | `minHeight 18`, 패딩 5/3, `fontSize 11`, `lineHeight 13`, 배경 `neutral900`, radius 2, 우7/하5 | 미실행 | | 중간 |
| U3 | iOS vs Android · 929aad5 | 팬 | 다시보기 재생 화면 진행바 아래 시간 비교 | 여백 동일 | `timeRow marginTop 5`, `body5` 11/700, 총 시간 opacity 0.4 (수정 안 됨) | 미실행 | | 중간 |
| U4 | 양 OS · 929aad5 | 팬 | 1) 밴드가 프로필 이미지 변경 2) 팬이 기존 다시보기 재진입 | 최신 밴드 이미지 | `bandProfileImageUrl`만 사용, 재진입마다 재조회, `expo-image` 기본 캐시 | 미실행 | | 중간 |
| U5 | 양 OS · 929aad5 | 팬·밴드 | 방 무대·멤버 시트·채팅에서 진행자 표시 확인 | Figma의 진행자 라벨 위치·색·크기 | 무대: `caption3`, 색 = 톤 accent, 배경 `neutral100`, radius 10, 좌우 패딩 6, 상하 패딩 없음, 행 gap 10 / 채팅: `이름 · 밴드` | 미실행 | | 높음 |
| U6 | 양 OS · 여러 화면 크기 · 929aad5 | 밴드 | 방장 입장 직후 시작 안내 말풍선 위치·정렬 | 꼬리가 마이크 버튼 중앙을 가리키고 글이 디자인 위치와 같아요 | bottom 121, width 266(max 94%), 패딩 18/12, 본문 우측 30pt 여백(F7), 제목 한 줄 자동 축소 | 미실행 | | 중간 |
| U7 | 양 OS · 929aad5 | 팬·밴드 | 핸들 탭 / 살짝 흔들며 탭 / 위로 끌기 / 아래로 끌기 / 반대로 되돌리기 | 탭은 토글, 반대 방향 40pt 이상 드래그만 토글, 하단 액션 바가 겹치지 않아요 | 탭 허용 8pt, 토글 임계 40pt, 핸들 44×4, 터치 영역 최소 36 + 위 10, 애니메이션 없음(F8) | 미실행 | | 높음 |
| U8 | 양 OS · 929aad5 | 팬·밴드 | 채팅을 끝까지 끌어올린 상태 캡처 | 시트·딤 색과 투명도가 Figma와 같아요 | 시트 `#FFF5F8`(팬) / `#FEF5DF`(밴드) 불투명, 딤 `rgba(20,20,20,0~0.5)` | 미실행 | | 중간 |
| U9 | iOS vs Android(제스처·3버튼 내비) · 929aad5 | 팬·밴드 | 채팅 펼침 → 입력창 탭 → 키보드 → 전송 → 키보드 닫기 | 입력창이 키보드 바로 위, 가려지지 않음. 닫은 뒤 하단 안전 영역 색이 채팅 배경과 이어져요 | iOS `padding` KAV, Android 기본값(F5), 입력창 bottom 16(밴드)/26(팬, 비포커스), 안전 영역 띠는 키보드 표시 중 숨김 (`LiveRoomScreen.tsx` L2130-2138) | 미실행 | | 높음 |
| U10 | 양 OS · 929aad5 | 팬·밴드 | 채팅 펼친 상태에서 `나가기` 누르기 | 팀 결정에 따름 | 딤이 헤더까지 덮어 먼저 접혀요 (F6) | 미실행 | | 낮음 |

---

## 5. 관련 자동 테스트 파일 `[자동 테스트]`

| 파일 | 다루는 내용 |
|---|---|
| `tests/liveRoomRules.test.cjs` | 홈 다시보기 길이 보완(`withReplayDurations`: 순서·썸네일 유지, 0/음수 무시), 채팅 핸들 탭/드래그 판정(`shouldToggleChat`) |
| `tests/replayPlaylist.test.cjs` | 다시보기 매니페스트 파싱, 다중 세그먼트 전역 탐색 위치, 서명 URL 만료·외부/비보안 URL 거부, 재생 주소 검증 |
| `tests/uiMotionRules.test.cjs` | 공통 `MarqueeText`(방 제목·밴드명) 스크롤 규칙, 바텀시트 핸들 탭 오차·아래로 스와이프 판정 (PR #66) |

## 자동 검증 결과

- 실행 환경: Windows 11, 워크트리 `docs/mobile-analytics-selection-live-qa`, 기준 SHA `929aad5` (origin/main, PR #65·#66 포함)
- 실기기·서버 연결 없이 정적 검사와 Node 단위 테스트만 실행했어요.

| 명령 | 결과 |
|---|---|
| `npx tsc --noEmit` | 통과 (exit 0) |
| `npx expo lint` | 통과 (exit 0, 오류·경고 0) |
| `node --test tests/*.test.cjs` | 62개 중 62개 통과, 실패 0 (라이브 관련 `liveRoomRules`·`replayPlaylist`·`uiMotionRules` 포함) |
| `npm run qa:notifications` | 알림 이동 경로 19/19 통과 (라이브 시작·다시보기·공동 진행 초대 포함) |

- 자동 테스트는 순수 로직(길이 보완, 핸들 판정, 재생 목록 파싱)만 확인해요. 실제 음성 송수신·화면 표시는 실기기 항목(D·U)으로 남아 있어요.

---

## 6. 실기기·계정이 필요한 항목

- 테스트 계정: 밴드 방장 1, 같은 밴드 멤버 1(공동 진행), 팬 1. 승인된 테스트 계정으로만 진행해요.
- 기기: iOS 1대 이상, Android 1대 이상 (3대면 공동 진행 D8·D9 가능).
- development build (Expo Go 불가).
- 서버 확인: 신고 접수 기록(D18), `/members` 응답 범위(A2-a), 채팅 메시지에 방장 식별 정보 여부·`coPublishers`에 방장 포함 여부(F1), 다시보기 응답의 `bandProfileImageUrl`이 최신 값인지(A8), 홈 다시보기 정렬 기준(F2).
- Figma 열람 권한 (U1-U10 디자인 비교).

## 7. 팀 결정이 필요한 사항

1. 채팅 진행자 식별 방식: 서버가 채팅 메시지에 역할(방장/공동 진행자)을 내려줄지, 클라이언트가 방장 `userId`를 받아 비교할지 (F1).
2. 홈 다시보기 길이: 홈 응답에 길이를 포함해 달라고 서버에 요청할지, 현재처럼 최신 10개로 보완하고 없으면 숨길지 (F2). 더보기의 `00:00:00` 대체 표시도 맞출지 (F3).
3. 사용자 차단 기능 범위와 일정 (F4).
4. 채팅 펼침 중 나가기 버튼 접근 허용 여부, 시트 전환 애니메이션 필요 여부 (F6, F8).
5. "다시보기 시간 여백" 지적 대상이 목록 배지인지 재생 화면 시간 행인지 (A6/U3).

---

## 8. 집계

| 검증 방법 | 통과 | 실패 | 미실행 | 코드상 수정됨-실기기 미검증 |
|---|---|---|---|---|
| 코드 검토 (A1-A8, F1-F9) | 0 | 4 (A2-b·F1 동일 건, F2, F3, F4) | 5 (F5-F9, 기기 확인 대기) | 8 (A1, A2-a, A3-A8) |
| 자동 테스트 (tsc·lint·Node 62·알림 경로 19) | 4개 명령 모두 통과 | 0 | 0 | - |
| 실기기 검증 (D1-D19, U1-U10) | 0 | 0 | 29 | 0 |

- A2-b와 F1은 같은 문제라 실패 건수는 F1 하나로 셌어요 (F1, F2, F3, F4 = 4건).
- 실기기 항목은 기기·계정·Figma 접근이 없어 전부 미실행이에요.
