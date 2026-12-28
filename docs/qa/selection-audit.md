# 선택 UI 전수 점검 (Selection Audit)

- 기준: `origin/main` `929aad5` (bscene-fe-mobile)
- 범위: 단일/복수 선택이 있는 화면·시트 11곳. 담당은 재범(라이브 공동 진행, 밴드/세션 모집), 서윤(가입·온보딩, 프로필/마이페이지)으로 나눴어요.
- 방법: 코드 정적 분석으로만 확인했어요. 앱 소스는 수정하지 않았고, 실서버에는 요청(지원·초대 포함)을 보내지 않았어요. `node --test tests/*.test.cjs`는 기존 62개 테스트가 모두 통과했어요.
- 서버 근거: 백엔드 shallow clone을 읽기 전용으로 `git grep` 했어요. `origin/main`(0ed3a64, 2026-11-23)과 dev(`FETCH_HEAD` 3f18a0e, 2026-12-23)를 따로 적었어요. 실제 배포 서버가 어느 쪽인지는 **미확인**이에요.
- 표기: **확인한 사실** = 코드로 확인 / **제안** = 개선안 / **미확인** = 실기기·실서버·권한이 필요해요.

---

## 0. 요약

### 주요 버그·위험 (우선순위순)

| # | 심각도 | 내용 | 근거 | 구분 |
|---|---|---|---|---|
| B1 | 높음 | 세션 모집 공고는 파트를 **복수 선택**한 뒤 `parts.join(", ")`(예: `"보컬, 기타"`)로 보내요. 그런데 서버 DTO는 단일 `Part` enum이에요. 2개 이상 고르면 역직렬화가 실패할 가능성이 커요 | `src/features/band/BandSessionRecruitmentFormScreen.tsx` `submit()` L229-233, 시트 L571-578 / 서버 `SessionRecruitmentCreateRequest.part`(main·dev 모두 `Part part`), `Part.fromValue`가 일치하지 않으면 `IllegalArgumentException` | 코드 대조: 확인한 사실 / 실제 응답: 미확인 |
| B2 | 높음 | 공동 진행자 수에 클라이언트 상한이 없어요. 서버는 `@Size(max = 10)`이라 멤버가 11명 이상일 때 "모두 초대"를 누르고 제출하면 400이 날 수 있어요 | `src/features/live/LiveCoHostSelector.tsx` L77-80, L172-178 / 서버 `StreamCreateRequest`·`ReservationPatchRequest` `coHost @Size(max=10)`(main·dev) | 확인한 사실(서버 코드 근거) / 실제 400 응답: 미확인 |
| B3 | 중간 | 제출할 공동 진행자 ID는 `userId`를 쓰고, 없으면 `bandMemberProfileId`로 대체해요. 서버 주석은 "사용자 ID 목록"이라 엉뚱한 사용자가 초대되거나 오류가 날 수 있어요 | `src/features/live/LiveCreateScreen.tsx` `getSubmitCoHostIds` L290-305 (수정 모드 후보는 `userId?` 옵셔널, `src/types/live/live.ts` L231-245) | 확인한 사실 / 실제 발생 여부: 미확인 |
| B4 | 중간 | 세션 공고 필터의 장르는 `includes`로 부분 일치를 해요. 그래서 "팝"을 고르면 "팝록" 공고도 나와요. 파트 필터 옵션은 `"etc."`인데 공고에 저장되는 값은 `"etc"`라서 클라이언트 필터에서 매칭되지 않아요 | `src/features/session/SessionHomeParts.tsx` `matchesRecruitmentFilters` L144-157, 옵션 L50-80 / 공고 폼 `PART_OPTIONS` L45(`"etc"`) | 확인한 사실(`"팝록".includes("팝") === true`를 node로 확인) |
| B5 | 중간 | 지원서 선택 모달 안내 문구는 "선택 즉시 지원이 완료돼요"인데, 실제로는 **지원 버튼을 눌러야** 요청이 나가요. 문구와 동작이 달라요 | `src/features/session/ApplicationSelectModal.tsx` L124, L188-196 | 확인한 사실 |
| B6 | 중간 | 온보딩 모드 화면에서 `initialMode === null`이어도 `getModeOption`이 `"fan"`을 돌려줘요. 그래서 첫 진입 때 '팬' 카드는 선택된 것처럼 보이는데 '다음' 버튼은 비활성이에요 | `src/features/onboarding/OnboardingStepScreen.tsx` `getModeOption` L131-139, L528, L542 | 확인한 사실 / 실제 화면 모습: 미확인 |
| B7 | 낮음 | 온보딩에서 모드를 '둘 다'→'밴드'로 바꿔도 앞에서 고른 genres/regions가 store에 남아 있다가 저장 요청에 그대로 실려요 | `src/stores/useOnboardingDraftStore.ts` `setModes`, `OnboardingStepScreen.tsx` L307-317 | 확인한 사실 / 서버 처리: 미확인 |
| B8 | 낮음 | 밴드 프로필 수정에서 라벨 맵에 없는 장르·지역 코드는 `pickKnownTags`가 조용히 버려요. 그래서 저장하면 해당 값이 사라질 수 있어요 | `src/features/band/BandProfileEditScreen.tsx` L66-67, L139-155 | 확인한 사실 |
| B9 | 확인 필요 | 밴드 생성·수정은 `genres[]`/`regions[]` 배열을 보내요. 서버 main은 단일 `genre`/`region`이고 dev만 배열(최대 3/2)이에요 | `BandCreateScreen.tsx` L113-116, `BandProfileEditScreen.tsx` L215-222 / 서버 `BandCreateRequest`·`BandUpdateRequest`(main 단일, dev `List` `@Size(max=3/2)`) | 미확인(배포 서버 버전) |
| B10 | 낮음 | 지원 버튼 연타는 `applyMutation.isPending`으로만 막아요. 리렌더 전에 두 번 눌리면 중복 요청이 나갈 여지가 있어요 (라이브 생성은 `submittingRef`로 막는 것과 대조돼요) | `ApplicationSelectModal.tsx` L188-196, `BandSessionRecruitmentDetailScreen.tsx` `applyApplication` L175-195 | 확인한 사실(가드 부재) / 실제 재현: 미확인 |

### 권장 공통화 범위 (요약)
1. **순수 로직 `selectionRules.ts`**: toggle(최대·해제), clamp, 비교, ID 정규화. 근거가 강하고 테스트하기 쉬워서 1순위예요.
2. **`useDraftSelection` 훅**: 시트를 열 때 초안을 복사하고, 확정할 때 커밋하고, 취소할 때 버려요. 이미 4가지 방식으로 따로 구현돼 있어서 통일 효과가 커요.
3. **보류**: 아이템 UI 통합(칩/체크박스/라디오/초대 버튼은 디자인이 달라요), 필터 시트 통합(탐색·세션 필터의 옵션 체계가 달라요).
4. 공수: 1단계(로직 + 테스트 + B1~B6 수정) **약 3.5~4.5인일**, 2단계(훅 적용) **약 2인일** → 합계 **5.5~6.5인일**이에요(9절).

---

## 1. 재범 담당: 라이브 공동 진행 · 밴드/세션 모집

### 1-1. 라이브 공동 진행 선택 (`LiveCoHostSelector` + `LiveCreateScreen`)

| 항목 | 내용 | 구분 |
|---|---|---|
| 선택 대상과 ID | 밴드 멤버. 선택 상태 키는 `bandMemberId`이고, 제출할 때 `userId`로 바꿔요(없으면 `bandMemberProfileId`로 대체). `LiveCreateScreen.tsx` L224, L290-305 | 확인한 사실 |
| 단일/복수 | 복수. `toggleCoHost` L307-313 | 확인한 사실 |
| 재탭 해제 | 돼요. "초대 완료"를 다시 누르면 해제돼요(`CandidateRow` → `onToggle`) | 확인한 사실 |
| 전체 선택·해제 | "모두 초대"만 있어요(미선택·비OWNER만 대상, L77-80, L172-178). **전체 해제는 없어요** | 확인한 사실 |
| 비활성 대상 | OWNER(본인)는 버튼 대신 "진행자" 배지로 보여요(L217-221). 생성 모드에서는 `INACTIVE_MEMBER_STATUSES`(PENDING/INVITED/REJECTED 등)와 id·userId·닉네임이 없는 멤버를 후보에서 빼요(`toCoHostCandidate` L72-107) | 확인한 사실 |
| 최소·최대 | 최소 0(선택 사항). 최대는 **코드에 없음**. 서버 코드 근거(main·dev)는 `@Size(max = 10)`, dev는 `CoHostPolicy.MAX_CO_HOSTS` | 확인한 사실 |
| 취소 | 모달의 닫기·뒤로·확인이 모두 `close`만 호출해요(L136, L208). 선택은 부모 상태에 **바로 반영**되고 되돌리기는 없어요 | 확인한 사실 |
| 확정(제출) | 생성: `coHost: getSubmitCoHostIds()`(L533). 수정: 초기값과 같으면 `null`(변경 없음), 다르면 전체 목록(L510-512). 서버 주석: null=유지, []=전체 해제 | 확인한 사실 |
| 재진입 | 모달을 다시 열면 부모 `selectedCoHostIds`가 그대로 유지돼요 | 확인한 사실 |
| 수정 화면 초기화 | `reservation.cohostCandidates` 중 `APPROVED`/`INVITED`만 선택 상태로 복원해요(`getInitialCoHostIds` L109-115, `useEffect` L315-349). `REJECTED`는 미선택으로 보여서 다시 초대할 수 있어요 | 확인한 사실 / 서버 재초대 정책: 미확인 |
| 새로고침 | 수정 모드에서 `reservationQuery.data`가 바뀌면 `useEffect`가 편집 중인 선택을 덮어써요. 다만 RN에서 `focusManager`/`onlineManager`를 연결하지 않았고(`src/providers/AppProviders.tsx`), 이 쿼리는 무효화될 때만 다시 받아오기 때문에 실제 발생 빈도는 낮아요 | 확인한 사실 / 빈도: 미확인 |

**OWNER 제외**
- **확인한 사실**: 세 겹으로 막혀 있어요. 행 UI에서 버튼을 숨기고(L217), "모두 초대"에서 필터링하고(L78), 제출할 때 `status !== "OWNER"`로 걸러요(L296).
- **확인한 사실**: 생성 모드의 OWNER 판정은 `member.userId === currentUserId`예요(L104). `currentUserId`가 `null`이면(인증 store가 비었을 때) 본인도 일반 후보가 되고 "모두 초대"에 들어가요.
- **확인한 사실**: 밴드 카드의 "멤버 N명"은 OWNER를 포함한 `candidates.length`예요(L170). 초대할 수 있는 인원과 달라요.

**이미 선택된 멤버 처리 / "모두 초대" 순차 호출 누락·중복 분석**
- "모두 초대"는 `unselectedCandidates.forEach(c => onToggle(c.bandMemberId))`로 같은 이벤트 안에서 N번 호출해요(L175).
- 부모 `toggleCoHost`는 **함수형 업데이트** `setSelectedCoHostIds(prev => ...)`를 써요(L307-313). React가 같은 tick의 업데이트를 큐에 쌓고 앞 결과를 이어서 적용하기 때문에 **누락은 없어요**. (**확인한 사실**: 코드 경로상)
- 대상은 렌더 시점 `selectedIds`에서 이미 선택된 사람을 뺀 목록이라서, toggle이 "해제"로 동작하는 일은 없어요. 즉 **이미 선택된 멤버가 반대로 해제되지 않아요.**
- 위험 1: 버튼을 아주 빠르게 두 번 누르면 두 번째 이벤트가 리렌더 전 `unselectedCandidates`(오래된 클로저)로 다시 toggle해요. 그러면 첫 번째에서 추가된 사람이 **해제**될 수 있어요. 두 번째 탭이 리렌더 전에 처리되는지는 **미확인**이에요(실기기 필요). 제안: "모두 초대"를 `selectAll(ids)`(합집합, 멱등)로 바꾸면 경합 자체가 사라져요.
- 위험 2: `candidates`에 같은 `bandMemberId`가 중복으로 들어오면 toggle이 두 번 일어나 추가 후 바로 해제돼요. 생성 모드는 서버 멤버 목록을 그대로 쓰고 중복 제거를 하지 않아요(L271-281). 실제로 중복 데이터가 오는지는 **미확인**이에요.
- 순차 "네트워크" 호출은 없어요. 초대는 생성·수정 요청 한 번에 `coHost` 배열로 함께 나가요.

### 1-2. 세션 모집 공고 등록·수정 (`BandSessionRecruitmentFormScreen`)

| 필드 | 컴포넌트 | 단일/복수 | 재탭 해제 | 최소·최대 | 취소·재진입 | 구분 |
|---|---|---|---|---|---|---|
| 모집 파트 | `SessionCheckboxSelectSheet` (`RecruitmentApplicationFormParts.tsx` L293-414) | 복수(라벨 문자열 그대로) | 돼요(`toggleValue`) | 최소 1(`canApply`), 최대 **코드에 없음** | 초안 `draftValues`가 시트 내부에 있고, 닫으면 언마운트돼서 버려져요(`BottomSheetModal` L73-95) | 확인한 사실 |
| 장르·활동 지역 | `SessionSelectSheet` (L254-291) | 단일 | 안 돼요(같은 값을 다시 고르면 유지) | 필수 1 | 취소하면 초안을 버려요 | 확인한 사실 |
| 실력대 | `SessionChips` | 단일(기본값 "중급", L188) | 안 돼요 | 필수 1 | 해당 없음 | 확인한 사실 |
| 전체 선택·해제 | 파트 시트에 "초기화"만 있어요(L360). 초기화한 뒤에는 "0개 선택 완료"가 비활성이라 **빈 값으로 확정할 수 없어요** | 확인한 사실 |
| 제출 | `part: parts.join(", ")`(L233), 장르·지역은 한글 라벨 문자열 | 확인한 사실 |
| 수정 초기화 | `splitSelectedParts(initialValue.part)`로 콤마를 분리해요(L89-95, L185) | 확인한 사실 |

- **B1**: 서버는 단일 `Part`라서 복수 선택이 서버 스펙과 맞지 않아요. 팀 결정이 필요해요(10절 D1). 서버가 단일을 유지한다면 파트 시트를 `SessionSelectSheet`(단일)로 바꾸는 걸 제안해요.
- **제안**: 수정 화면의 `parts` 초기값이 `PART_OPTIONS`에 없는 문자열(예: 서버 응답 `"VOCAL"`)이면 체크 표시가 되지 않아요. 응답 포맷은 **미확인**이에요.

### 1-3. 지원서 선택 → 지원 (`ApplicationSelectModal` + `BandSessionRecruitmentDetailScreen`)

| 항목 | 내용 | 구분 |
|---|---|---|
| 대상과 ID | 내 지원서 `sessionApplicationId` | 확인한 사실 |
| 단일/복수 | 단일(라디오, `accessibilityRole="radio"` L37) | 확인한 사실 |
| 재탭 해제 | 안 돼요 | 확인한 사실 |
| 기본 선택 | 사용자가 고르지 않았으면 `summary.sessionApplicationId`(대표) → 첫 항목 순서로 정해요(L94-100). 선택한 ID가 목록에서 사라지면 기본값으로 돌아가요 | 확인한 사실 |
| 비활성 | 목록이 비었으면 "지원서 작성하기"를 보여주고, `applying` 중이면 지원 버튼이 비활성이에요 | 확인한 사실 |
| **선택 시점 vs 실제 요청** | 카드를 탭하면 `setSelectedId`만 바뀌고 **요청은 없어요**. 실제 지원 요청(`applyMutation.mutateAsync({ sessionRecruitmentId, body: { sessionApplicationId } })`)은 **"지원" 버튼을 누를 때 한 번** 나가요(`ApplicationSelectModal.tsx` L192-194 → `BandSessionRecruitmentDetailScreen.tsx` L175-195) | 확인한 사실 |
| 취소·재진입 | 취소하거나 바깥을 탭하면 `onClose`만 호출돼요. 모달은 `visible` prop 방식이라 언마운트되지 않아서 **다시 열어도 이전 선택이 유지돼요**. 미리보기·수정으로 이동했다가 돌아와도 유지돼요 | 확인한 사실 |
| 실패 | Alert를 띄우고 모달은 열어 둬요 | 확인한 사실 |

- **B5** 문구 불일치, **B10** 연타 가드 부재. **제안**: 문구를 "지원서를 고른 뒤 지원 버튼을 누르면 지원돼요"로 바꾸고, `submittingRef` 가드를 추가해요.

### 1-4. 세션 지원서 작성 (`BandSessionApplicationFormScreen`)

| 필드 | 단일/복수 | 재탭 해제 | 최소·최대 | 구분 |
|---|---|---|---|---|
| 파트·선호 장르·활동 지역 | 단일(`SessionSelect`) | 안 돼요 | 필수 | 확인한 사실 |
| 실력대 | 단일 칩 | 안 돼요 | 필수 | 확인한 사실 |
| 가능한 활동 | 복수 칩(`toggleActivity` L540-552) | 돼요 | 최소 1(L498), 최대 **코드에 없음** / 서버 `@NotEmpty`(main) | 확인한 사실 |

- 표시용 정규화: `part === "etc" ? "etc." : part`(L897). 공고 폼은 `"etc"`, 필터·지원서 옵션은 `"etc."`로 표기가 섞여 있어요. B4와 같은 원인이에요.

### 1-5. 세션 필터 시트 (`SessionFilterSheet`, 호출처 3곳)

호출처: `BandSessionScreen.tsx` L268, `BandSessionFindScreen.tsx` L152, `SessionSearchView.tsx` L361

| 항목 | 내용 | 구분 |
|---|---|---|
| 대상 | 파트·실력대·장르·지역 4그룹, 값은 한글 라벨 | 확인한 사실 |
| 단일/복수 | 그룹마다 단일. "전체"가 기본값 | 확인한 사실 |
| 재탭 해제 | 안 돼요("전체"를 골라야 해제돼요) | 확인한 사실 |
| 전체 해제 | "초기화"로 `INITIAL_SESSION_FILTERS`로 돌아가요 | 확인한 사실 |
| 확정 | 초안과 적용값이 같으면 "적용하기"가 비활성이에요(`hasChanges`) | 확인한 사실 |
| 취소·재진입 | 시트 컴포넌트가 계속 마운트돼 있고, `open`이 바뀔 때 `values`로 초안을 다시 맞춰요(L505-515). 취소하면 초안을 버려요 | 확인한 사실 |
| 서버 반영 | 찾기·검색은 `getFilterParam`(`"etc."`→`"etc"`)으로 쿼리에 실어요. 공고 홈은 받아온 페이지를 클라이언트에서 `matchesRecruitmentFilters`로 걸러요 → **B4** | 확인한 사실 |

### 1-6. 밴드 단일 선택 시트 (`BandSelectField`, `BandFormParts.tsx` L73-203)
- 밴드 생성·수정의 "파트"에 써요. 초안 `draft`를 쓰고 `key={String(open)+value}`로 열 때마다 초기화해요. 재탭 해제는 안 돼요. "초기화" 후에는 "선택 완료"가 비활성이라 **빈 값으로 확정할 수 없어요**. 최대는 해당 없어요. (**확인한 사실**)
- 참고: `TagInput`(`MAX_TAGS = 8`, L17)은 선택이 아니라 입력이라서 범위에서 뺐어요.

---

## 2. 서윤 담당: 가입·온보딩 · 프로필/마이페이지

### 2-1. 온보딩 (`OnboardingStepScreen` + `useOnboardingDraftStore`)

| 단계 | 대상·ID | 단일/복수 | 재탭 해제 | 전체 | 최소·최대 근거 | 상태 보존 | 구분 |
|---|---|---|---|---|---|---|---|
| 약관 | `AgreementKey` | 복수 | 돼요 | "전체 동의"가 토글해요(L350-362) | 필수 약관(코드 상수) | 화면 로컬 state(이동하면 사라져요) | 확인한 사실 |
| 모드 | fan/band/both → `selectedModes`·`initialMode` | 단일 | 안 돼요 | 해당 없음 | 필수 | zustand(뒤로 가도 유지) | 확인한 사실, **B6** |
| 장르 | 서버 `genres` 코드(실패하면 `fallbackGenres`) | 복수 | 돼요 | 없음 | 최소 1(다음 비활성 L645), 최대 3 하드코딩(L635). 서버 `@Size(max=3)` 일치(main·dev) | zustand | 확인한 사실 |
| 지역 | 서버 `regions` 코드 | 복수 | 돼요 | 없음 | 최소 1, 최대 2(L686). 서버 `@Size(max=2)` 일치 | zustand | 확인한 사실 |

- 최대를 넘겨 탭하면 **아무 반응이 없어요**(안내 없이 return). **제안**: 토스트나 헬퍼 문구를 띄워요.
- 숫자 3/2가 `MAX_BAND_GENRES`/`MAX_BAND_REGIONS` 상수와 따로 하드코딩돼 있어요(L635, L686). **제안**: 공통 상수 `MAX_GENRES`/`MAX_REGIONS`로 합쳐요.
- 초기화 시점: 저장에 성공하면 `draft.reset()`(L325)하고, 로그아웃할 때 `useAuthStore.ts` L170에서 초기화해요. 저장에 실패하면 유지돼요. (**확인한 사실**)
- 팬 모드 재진입(`isFanStepReentry` L199-213)일 때 store에 남은 이전 값이 보일 수 있어요. 실제 진입 경로에서 재현되는지는 **미확인**이에요.

### 2-2. 밴드 생성 (`BandCreateScreen`)

| 항목 | 내용 | 구분 |
|---|---|---|
| 대상·ID | `BAND_GENRE_LABELS`/`BAND_REGION_LABELS`의 코드(예: `POP_ROCK`) | 확인한 사실 |
| 단일/복수 | 장르·지역은 복수 칩(`ChipGroup` + `toggleBandTag`, L154-178), 파트는 단일(`BandSelectField`) | 확인한 사실 |
| 재탭 해제 | 돼요(`toggleBandTag`) | 확인한 사실 |
| 최소·최대 | 최소 1(L71-72), 최대 `MAX_BAND_GENRES=3`/`MAX_BAND_REGIONS=2`. 넘기면 무반응이에요 | 확인한 사실 |
| 제출 | `genres`, `regions` 배열(L113-116) → **B9** 서버 버전 확인이 필요해요 | 미확인 |

### 2-3. 밴드 프로필 수정 (`BandProfileEditScreen`)
- 초기화: `getBandGenreCodes(band)`(배열이 비면 단일 필드로 대체) → `pickKnownTags`(L139-155) → **B8**. (**확인한 사실**)
- 변경 감지: `isSameTags`는 순서를 무시해요(L63-64, L185-186). 저장에 성공하면 `savedBand`를 갱신해요. (**확인한 사실**)
- 서버 dev의 `BandUpdateRequest` 주석: "null(장르·지역은 빈 목록 포함)이면 기존 값 유지". 클라이언트가 최소 1을 강제하므로 충돌은 없어요. (서버 코드 근거, dev)
- 새로고침: 폼 state는 마운트 시점의 `band`로만 초기화되고, 재조회해도 반영되지 않아요(편집 중 덮어쓰기 없음). (**확인한 사실**)

### 2-4. 팬 내 정보 수정 (`FanProfileEditScreen` + `ChipMultiSelectField`)

| 항목 | 내용 | 구분 |
|---|---|---|
| 대상·ID | 서버 `useGenres()`/`useRegions()` 코드 | 확인한 사실 |
| 단일/복수 | 복수(바텀시트) | 확인한 사실 |
| 재탭 해제 | 돼요(`MyFormParts.tsx` L193-197) | 확인한 사실 |
| 전체 해제 | "초기화"는 있지만, 0개면 "선택 완료"가 비활성이라 빈 값으로 확정할 수 없어요(L280-299) | 확인한 사실 |
| 최소·최대 | 최소 1(`isValid` L70-73), 최대 3/2(`max` prop L157, L168). 서버 `MyInfoUpdateRequest` `@NotEmpty` + `@Size(max=3/2)` 일치(main·dev) | 확인한 사실 |
| 취소·재진입 | 열 때 `openSheet`가 `values`를 복사해요. 닫으면 초안을 버려요 | 확인한 사실 |
| 수정 초기화 | `initialData.genres/regions`(L66-67) | 확인한 사실 |
| 위험 | 장르·지역 목록 조회가 실패하면 fallback이 없어서 `selected = options.filter(...)`가 비어요. 그러면 기존 선택이 **화면에 안 보이는데 저장은 그대로** 돼요(L61-62, `MyFormParts.tsx` L186) | 확인한 사실 / 실기기: 미확인 |

### 2-5. 탐색 필터 시트 (`ExploreFilterSheet`, 호출처 3곳)

호출처: `FanExploreScreen.tsx` L259, `explore/FanExploreResultScreen.tsx` L273, `explore/FanExploreMoreScreen.tsx` L257

| 항목 | 내용 | 구분 |
|---|---|---|
| 대상 | 장르·지역·콘텐츠, 값은 한글 라벨(`FILTER_OPTIONS` L72-110) | 확인한 사실 |
| 단일/복수 | 섹션마다 단일, "전체"가 기본값 | 확인한 사실 |
| 재탭 해제 | 안 돼요 | 확인한 사실 |
| 비활성 | `selectableContent`에 없는 콘텐츠 옵션은 disabled(L412-420) | 확인한 사실 |
| 확정 | "적용하기"는 항상 활성이에요(세션 필터와 달라요) | 확인한 사실 |
| 취소·재진입 | 시트 body가 언마운트되면서 초안을 버려요(`key={initialSection}`) | 확인한 사실 |
| 새로고침·재마운트 | 탐색 홈의 적용 필터는 화면 `useState`라서 재마운트하면 초기화돼요. 반면 `registeredOnly`는 zustand에 보존돼요. 결과·더보기 화면은 라우트 파라미터로 유지돼요 | 확인한 사실 / 의도: 팀 결정(D5) |
| 서버 반영 | 결과 화면은 `findCodeByLabel`로 코드를 바꿔서 쿼리에 실어요(L113-120). 홈은 정확 일치(`genres.includes(label)`, 배열 includes)라 B4 같은 부분 일치 문제는 없어요 | 확인한 사실 |

---

## 3. 선택 구현 패턴 비교 (공통화 근거)

| 패턴 | 사용처 | 초안 보관 방식 |
|---|---|---|
| A. 부모 즉시 반영(초안 없음) | 공동 진행, 온보딩, 밴드 생성·수정 칩, 지원서 활동 칩 | 없음 |
| B. 시트 body 언마운트로 초안 리셋 | `SessionSelectSheet`, `SessionCheckboxSelectSheet`, `BandSelectField`, `ExploreFilterSheet` | `key` + `BottomSheetModal` 언마운트 |
| C. 열 때 복사 | `ChipMultiSelectField` | `openSheet`에서 `setDraft` |
| D. open 변화 감지 동기화 | `SessionFilterSheet` | `wasOpen` 비교 |
| E. 영속 모달 + 파생 기본값 | `ApplicationSelectModal` | 언마운트 안 함 |

- 토글 로직 중복: `toggleBandTag`(bandLabels L105-113), `useOnboardingDraftStore.toggle`, `ChipMultiSelectField.toggle`, `CheckboxSelectSheetBody.toggleValue`, `toggleCoHost`, `toggleActivity`, 온보딩 래퍼(L634-637, L685-688). 모두 같은 규칙(포함이면 제거, 아니면 max 검사 후 추가)인데 **6곳 이상에 따로** 구현돼 있어요. → 공통화 근거가 강해요.
- 아이템 UI: `ChipGroup`(MyFormParts), `SessionChips`, `CheckboxOption`, `FilterAccordion` 옵션, 세션 필터 체크박스, 초대 버튼, 라디오 카드 → 디자인이 서로 달라요. → **UI 통합은 보류**해요.

---

## 4. 분리 설계 (제안)

### 4-1. 레이어

| 레이어 | 위치(제안) | 책임 |
|---|---|---|
| 순수 규칙 | `src/shared/utils/selectionRules.ts` | toggle·selectAll·clear·clamp·isSame·normalize. React 의존성 없음 |
| 상태 훅 | `src/shared/hooks/useDraftSelection.ts` | 초안 복사·확정·취소, min/max 파생값 |
| 아이템 UI | 기존 유지(보류) | 칩·체크박스 디자인은 화면별로 둬요 |
| 시트 | 기존 `BottomSheetModal` 유지 | 열기·닫기·애니메이션만 |
| 화면 비즈니스 규칙 | 각 화면 | OWNER 제외, 서버 ID 변환, 공고 파트 단일/복수, 필터 "전체" |

### 4-2. 타입 예시 (문서용)

```ts
// src/shared/utils/selectionRules.ts (제안)
export type SelectionLimit = { min?: number; max?: number };

export type ToggleResult<T> = {
  values: T[];
  rejected: "max" | null; // 최대 초과로 막힌 경우 UI가 안내할 수 있게
};

export function toggleSelection<T>(
  values: readonly T[],
  value: T,
  { max = Infinity }: SelectionLimit = {},
): ToggleResult<T> {
  if (values.includes(value)) {
    return { values: values.filter((v) => v !== value), rejected: null };
  }
  if (values.length >= max) return { values: [...values], rejected: "max" };
  return { values: [...values, value], rejected: null };
}

// "모두 초대"용: 합집합 + 중복 제거 + 상한. 여러 번 호출해도 결과가 같아요(멱등).
export function selectAll<T>(
  values: readonly T[],
  candidates: readonly T[],
  { max = Infinity }: SelectionLimit = {},
): T[] {
  const merged = [...new Set([...values, ...candidates])];
  return merged.slice(0, max);
}

export const isSameSelection = <T>(a: readonly T[], b: readonly T[]) =>
  a.length === b.length && a.every((v) => b.includes(v));
```

```ts
// src/shared/hooks/useDraftSelection.ts (제안)
export type DraftSelection<T> = {
  draft: T[];
  toggle: (value: T) => ToggleResult<T>["rejected"];
  clear: () => void;
  canConfirm: boolean;   // draft.length >= min
  isDirty: boolean;      // !isSameSelection(draft, committed)
  open: () => void;      // committed → draft 복사
  confirm: () => T[];    // 부모에게 커밋할 값
  cancel: () => void;    // 초안 폐기
};

export function useDraftSelection<T>(
  committed: readonly T[],
  limit: SelectionLimit,
): DraftSelection<T>;
```

```ts
// 화면별 규칙 예시: 공동 진행 (LiveCreateScreen 내부 또는 liveCoHostRules.ts)
export const LIVE_CO_HOST_MAX = 10; // 서버 CoHostPolicy.MAX_CO_HOSTS와 맞추기(D2)

export type CoHostSubmitResult =
  | { ok: true; userIds: number[] }
  | { ok: false; reason: "missing-user-id"; bandMemberIds: number[] };

export function toCoHostUserIds(
  selected: readonly number[],
  candidates: readonly LiveReservationCoHostCandidate[],
): CoHostSubmitResult; // userId가 없으면 bandMemberProfileId로 대체하지 않고 실패로 돌려줌
```

---

## 5. 우선순위 화면

| 순위 | 화면 | 이유 |
|---|---|---|
| P0 | 세션 모집 공고 파트(B1) | 서버 스펙과 맞지 않아 등록이 실패할 가능성. 팀 결정이 먼저예요 |
| P0 | 라이브 공동 진행(B2·B3) | 서버 상한 10 초과, ID 대체 오류 |
| P1 | 세션 필터 클라이언트 매칭(B4), 지원서 모달 문구·가드(B5·B10) | 결과 오표시, 사용자 오해 |
| P1 | 온보딩 모드 표시(B6) | 첫 진입 UX |
| P2 | 공통 `selectionRules` 적용(온보딩·밴드·팬 수정) + 최대 초과 안내 | 중복 제거 |
| P2 | 밴드 수정 알 수 없는 태그 유실(B8), 팬 수정 fallback | 데이터 보존 |
| 보류 | 아이템 UI·필터 시트 통합 | 디자인·옵션 체계가 달라서 근거가 약해요 |

---

## 6. 단계별 파일 변경 (제안)

| 단계 | 변경 파일 | 내용 |
|---|---|---|
| 1 | `src/shared/utils/selectionRules.ts`(신규), `tests/selectionRules.test.cjs`(신규) | 순수 규칙 + 테스트 |
| 2 | `src/shared/constants/bandLabels.ts` | `toggleBandTag`를 `toggleSelection` 래퍼로 바꾸고(호환 유지), `MAX_GENRES=3`/`MAX_REGIONS=2` 공통 상수 |
| 3 | `src/features/live/LiveCoHostSelector.tsx`, `LiveCreateScreen.tsx` | `selectAll` + 상한 10 + 상한 안내, `toCoHostUserIds`(대체 제거), "멤버 N명"에서 OWNER 제외 |
| 4 | `src/features/band/BandSessionRecruitmentFormScreen.tsx` | D1 결정에 따라 파트를 단일로 바꾸거나, 서버 변경에 맞춰요 |
| 5 | `src/features/session/SessionHomeParts.tsx` | `matchesRecruitmentFilters`를 정확 일치로 바꾸고 `"etc."`/`"etc"` 정규화 |
| 6 | `src/features/session/ApplicationSelectModal.tsx`, `BandSessionRecruitmentDetailScreen.tsx` | 문구 수정, `submittingRef` 가드 |
| 7 | `src/features/onboarding/OnboardingStepScreen.tsx`, `src/stores/useOnboardingDraftStore.ts` | 모드 미선택 표시 수정, 모드 변경 시 팬 선택 정리(D4), 공통 toggle·상수 |
| 8 | `src/features/my/MyFormParts.tsx`, `FanProfileEditScreen.tsx`, `BandProfileEditScreen.tsx` | `useDraftSelection` 적용, 목록 fallback, 알 수 없는 태그 보존 |

---

## 7. 회귀 테스트 (제안)

`tests/sessionProfile.test.cjs`처럼 `typescript.transpileModule` + `new Function(require, exports)` 로더로 **순수 로직만** 테스트해요. React·RN import가 없는 파일이어야 해요.

```js
// tests/selectionRules.test.cjs (제안 예시)
const test = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const ts = require("typescript");

const src = readFileSync(require.resolve("../src/shared/utils/selectionRules.ts"), "utf8");
const { outputText } = ts.transpileModule(src, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
});
const mod = {};
new Function("require", "exports", outputText)(require, mod);

test("max에 도달하면 추가를 막고 rejected를 알린다", () => {
  const r = mod.toggleSelection(["A", "B", "C"], "D", { max: 3 });
  assert.deepEqual(r, { values: ["A", "B", "C"], rejected: "max" });
});

test("선택된 값을 다시 누르면 해제된다", () => {
  assert.deepEqual(mod.toggleSelection(["A"], "A").values, []);
});

test("selectAll은 멱등이고 중복 후보를 합친다", () => {
  const once = mod.selectAll([1], [2, 2, 3], { max: 10 });
  assert.deepEqual(once, [1, 2, 3]);
  assert.deepEqual(mod.selectAll(once, [2, 3], { max: 10 }), once);
});

test("selectAll은 상한을 넘지 않는다", () => {
  const ids = Array.from({ length: 12 }, (_, i) => i + 1);
  assert.equal(mod.selectAll([], ids, { max: 10 }).length, 10);
});
```

| 테스트 케이스 | 대상 |
|---|---|
| toggle 추가·해제·최대 거부 | `selectionRules` |
| "모두 초대" 두 번 연속 = 한 번과 같은 결과, 11명이면 10명으로 제한 | `selectAll` |
| OWNER·userId 누락 후보 제외 | `toCoHostUserIds`(분리 후) |
| 장르 "팝" 필터가 "팝록"과 매칭되지 않음, 파트 "etc." ↔ "etc" 매칭 | `matchesRecruitmentFilters`(순수 함수로 분리하면 테스트 가능해요. 지금은 RN을 import하는 파일 안에 있어요) |
| 수정 초기 `isSameSelection` 순서 무시 | `selectionRules` |
| 공고 파트 직렬화 형식 | D1 결정 후 |

실기기 확인(**미확인**, QA 체크리스트): "모두 초대" 연타, 11명 이상 밴드에서 라이브 생성, 공고 파트 2개 등록, 온보딩 모드 첫 화면, 지원 버튼 연타.

---

## 8. 미확인 항목

| 항목 | 필요한 것 |
|---|---|
| 배포 서버가 main(단일 genre·region)인지 dev(배열)인지 → B9 | 백엔드 담당 확인 |
| 공고 파트 `"보컬, 기타"` 전송 시 실제 응답(400 여부) → B1 | 개발 서버 호출(이번에는 보내지 않았어요) |
| 공동 진행 11명 이상 전송 시 응답 → B2 | 개발 서버 + 11명 이상 밴드 |
| 수정 모드 `cohostCandidates`의 `userId` 누락 빈도 → B3 | 실서버 응답 샘플 |
| "모두 초대" 연타 경합, 지원 버튼 연타 | 실기기 |
| 온보딩 모드 첫 화면 표시, 팬 수정 목록 실패 시 화면 | 실기기 |
| BAND만 선택했을 때 남은 genres/regions의 서버 저장 여부 → B7 | 서버 동작 확인 |
| REJECTED 공동 진행자 재초대 허용 여부 | 서버·기획 |

---

## 9. 공수 추정 (인일 = 1인 1일 기준)

| 작업 | 담당(제안) | 공수 |
|---|---|---|
| `selectionRules.ts` + 테스트 | 공통(재범) | 0.5 |
| 공동 진행 상한·selectAll·ID 변환·인원 표시(B2·B3) | 재범 | 1.0 |
| 공고 파트 단일화 또는 직렬화 변경(B1, D1 이후) | 재범 | 0.5 |
| 세션 필터 매칭 수정 + 순수 함수 분리 + 테스트(B4) | 재범 | 0.5 |
| 지원서 모달 문구·연타 가드(B5·B10) | 재범 | 0.25 |
| 온보딩 모드 표시·팬 선택 정리·공통 상수(B6·B7) | 서윤 | 0.75 |
| 밴드 생성·수정 toggle 교체·태그 보존(B8) | 서윤 | 0.5 |
| 최대 초과 안내 UI(온보딩·밴드·팬 수정) | 서윤 | 0.5 |
| **1단계 소계** | | **약 3.5~4.5** (QA 포함) |
| `useDraftSelection` 훅 + 패턴 B·C·D 적용 | 공통 | 1.5 |
| 회귀 QA(실기기 iOS·Android) | 공통 | 0.5 |
| **2단계 소계** | | **약 2** |
| **합계** | | **약 5.5~6.5** |

아이템 UI·필터 시트 통합은 보류라서 추정에 넣지 않았어요.

---

## 10. 팀 결정 필요

| # | 질문 | 선택지 |
|---|---|---|
| D1 | 세션 모집 공고 파트: 단일 vs 복수? | (a) 앱을 단일로 변경 (b) 서버를 `List<Part>`로 변경 |
| D2 | 공동 진행 상한 10을 앱 상수로 둘지, 서버에서 받을지 | 상수 / 응답 필드 |
| D3 | 서버 기준 브랜치(main vs dev)와 밴드 genres/regions 배열 지원 시점 | 백엔드 일정 |
| D4 | 온보딩 모드를 '밴드'로 바꾸면 팬 선택(장르·지역)을 비울지 | 비움 / 유지 |
| D5 | 탐색 홈 필터를 재마운트 후에도 유지할지(zustand) | 유지 / 초기화 |
| D6 | 최대 초과 안내 방식 | 토스트 / 헬퍼 문구 / 무반응 유지 |
| D7 | "모두 초대"에 "전체 해제" 토글을 추가할지 | 기획 확인 |
