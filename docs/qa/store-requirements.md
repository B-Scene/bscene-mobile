# 앱 권한 및 스토어 메타데이터 요구사항 조사

- 작성: 2026-12-28
- 기준: origin/main `0a46223`
- 범위: 조사와 정리만 했어요. 앱 설정·코드는 바꾸지 않았고, 스토어 콘솔에도 접속하지 않았어요.
- 표기
  - **확인한 사실**: 코드, 설정, 공식 문서에서 직접 확인한 내용
  - **제안**: 이 문서에서 권하는 내용
  - **미확인**: 빌드, 콘솔, 실기기에서 확인이 필요한 내용
- 최종 권한 목록은 `npx expo config --type introspect`로 플러그인까지 반영해서 확인했어요. 라이브러리 manifest가 합쳐진 최종 결과는 실제 빌드 파일에서 다시 확인해야 해요(미확인).

---

## 0. 출시 전에 막히는 것 (먼저 보기)

| # | 우선순위 | 내용 | 근거 | 담당 |
|---|---|---|---|---|
| B1 | 높음 | **사용자 차단** 기능이 앱에 없어요. Apple 1.2, Google UGC 정책 모두 필수예요. 게시글·댓글 신고는 연결했어요(2026-12-29, `feat/post-comment-report`). | 신고: `src/api/fan/reports.ts`, `PostReportModal.tsx`, `PostCommentSheet.tsx` / 차단: 앱은 `LiveRoomScreen.tsx` 2047, 2070에서 안내 팝업만 띄움. 서버는 `POST`·`DELETE /users/blocks`만 있고 차단 목록 조회 API는 없음. 백엔드 답변: 차단한 사용자의 댓글은 서버가 빼고 주고, 게시글은 필터링 없음 | 프론트 + 디자인(차단 화면 요청함) + 서버(목록 API) |
| B2 | 높음 | **개인정보처리방침 공개 URL**이 없어요. 앱 안에도 링크가 없어요. 두 스토어 모두 필수이고, 앱 안과 스토어 양쪽에 링크해야 해요. | `src` 전체에 처리방침 URL 없음. 동의 화면 문구만 있음(`src/features/onboarding/agreementData.ts`) | 기획 + 프론트 |
| B3 | 높음 | **고객 문의 연락처**가 앱과 지원 URL에 없어요. Apple 1.2(UGC 앱), 1.5(지원 URL) 요구 사항이에요. | `src`에 문의 이메일·링크 없음 | 기획 |
| B4 | 높음 | Google Play는 **웹에서 계정 삭제를 요청하는 페이지**가 따로 있어야 해요. 앱 안 탈퇴만으로는 부족해요. | 앱 탈퇴는 있음: `src/features/my/WithdrawScreen.tsx`, `DELETE /users/me`(`src/api/user/withdraw.ts`). 웹 삭제 요청 페이지 없음 | 기획 + 웹 |
| B5 | 중간 | iOS `UIBackgroundModes`에 `audio`를 선언했는데, 코드는 모든 오디오를 `shouldPlayInBackground: false`로 써요. 실제로 쓰지 않는 백그라운드 모드는 Apple 2.5.4 반려 사유가 될 수 있어요. | `app.json` `ios.infoPlist.UIBackgroundModes` / `LiveRoomScreen.tsx` 139, 154, `FanLiveReplayScreen.tsx` 160 | 팀 결정 |
| B6 | 중간 | 약관 부칙 시행일이 `____년 __월 __일`로 비어 있어요. | `agreementData.ts` 서비스 약관 부칙 | 기획 |
| B7 | 중간 | 동의서의 수집 항목(휴대폰번호)과 실제 화면이 달라요. 스토어 개인정보 신고와 처리방침도 실제 수집 항목에 맞춰야 해요. | 회원가입 화면은 이메일·비밀번호·이름·생년월일·성별 코드만 받음(`src/features/auth/SignupScreen.tsx` 199~300). 휴대폰 인증 API(`src/api/auth/auth.ts` 61, 71)는 화면에서 쓰지 않음 | 기획 |
| B8 | 중간 | Google Play 개인 개발자 계정이면 **테스터 12명 이상이 14일 연속** 비공개 테스트에 참여해야 프로덕션을 신청할 수 있어요. 일정에 최소 3주를 잡아야 해요. | Play 정책(아래 3-2) / 계정 종류는 미확인 | 팀 |
| B9 | 낮음 | Apple 로그인 사용자가 탈퇴하면 Apple 토큰을 철회해야 해요. 서버 main·dev 모두 철회 코드가 있어요. 카카오 연결 끊기도 있어요. 백엔드 답변: dev가 운영 배포 브랜치예요. | 서버 `AppleCredentialService.revoke`, `OauthUserWithdrawalListener`의 `kakaoUnlinkClient.unlink` (dev) | 확인됨 |

---

## 1. 실제 사용 권한

### 1-1. iOS (Info.plist 최종값)

| 권한 키 | 최종 문구 | 실제 사용 위치 | 요청 시점 | 판정 |
|---|---|---|---|---|
| NSMicrophoneUsageDescription | B:Scene 라이브 방송을 위해 마이크 접근 권한이 필요합니다. | `LiveMicTestScreen.tsx` 169 `requestRecordingPermissionsAsync`, `liveRtc.native.ts` 403 `getUserMedia` | 라이브 마이크 테스트·방송 시작 시 | 확인한 사실: 사용 중, 유지 |
| NSCameraUsageDescription | B:Scene에서 사진을 촬영하기 위해 카메라 권한이 필요합니다. | `useProfileImageSelection.ts`, `BandContentFormScreen.tsx`, `BandPerformanceFormScreen.tsx` `launchCameraAsync` | 사진 촬영 선택 시 | 확인한 사실: `app.json` infoPlist 문구가 `expo-image-picker` 플러그인 문구로 덮어써져요 |
| NSPhotoLibraryUsageDescription | B:Scene에서 이미지를 선택하기 위해 사진 접근 권한이 필요합니다. | 위 3곳과 `LiveCreateScreen.tsx` 363 `launchImageLibraryAsync` | 이미지 선택 시 | 확인한 사실: 위와 같이 플러그인 문구가 최종값 |
| NSFaceIDUsageDescription | Allow $(PRODUCT_NAME) to access your Face ID biometric data. | 사용 안 함(`requireAuthentication` 없음) | - | 확인한 사실: `expo-secure-store` 플러그인이 기본 영어 문구를 넣어요 |
| NSLocalNetworkUsageDescription | Expo Dev Launcher uses the local network... | 개발 빌드 전용 | - | 미확인: 배포 빌드에도 남는지 확인 필요 |
| UIBackgroundModes | audio, remote-notification | remote-notification은 푸시에 사용. audio는 실제로 쓰지 않음(B5) | - | 팀 결정 |
| ITSAppUsesNonExemptEncryption | false | HTTPS만 사용 | - | 확인한 사실: 수출 규정 질문이 자동으로 처리돼요 |
| 푸시 알림 | (문구 없음, 시스템 팝업) | `NativeNotificationBridge.tsx` 37, `pushNotifications.ts` 51 | **앱을 켜자마자** 요청(로그인 전) | 확인한 사실: QA 항목 "온보딩 마지막 전용 화면에서 요청"이 아직 반영 안 됨 |
| Sign in with Apple | entitlement `com.apple.developer.applesignin` | `expo-apple-authentication` | 로그인 시 | 확인한 사실: 카카오 로그인이 있어서 필요(Apple 4.8) |

### 1-2. Android (최종 권한)

| 권한 | 선언 위치 | 실제 사용 | 판정 |
|---|---|---|---|
| RECORD_AUDIO | `app.json` | 라이브 마이크 | 유지 |
| CAMERA | `app.json`, `expo-image-picker` | 사진 촬영 | 유지 |
| INTERNET, ACCESS_NETWORK_STATE | `app.json` | API·WebRTC | 유지 |
| MODIFY_AUDIO_SETTINGS | `app.json`, `expo-audio` | 라이브 오디오 경로 | 유지 |
| WAKE_LOCK | `app.json` | 라이브 중 화면 유지 가능성 | 유지(제안) |
| BLUETOOTH | `app.json` | 블루투스 이어폰 오디오(WebRTC) | 제안: 유지. API 31 이상은 `BLUETOOTH_CONNECT`가 필요한지 확인(미확인) |
| SYSTEM_ALERT_WINDOW | `app.json` | **사용처 없음**(화면 위 그리기 기능 없음) | 제안: 삭제 검토. Play 특수 권한이라 사유를 설명해야 할 수 있어요 |
| READ/WRITE_EXTERNAL_STORAGE | `expo-image-picker` (maxSdkVersion 32) | Android 12 이하 이미지 선택 | 확인한 사실: Android 13 이상에서는 적용 안 됨. `READ_MEDIA_IMAGES`는 없어서 사진 권한 선언서 대상이 아니에요 |
| VIBRATE | 플러그인 | 알림 | 유지 |
| POST_NOTIFICATIONS | `expo-notifications` 라이브러리 manifest | 푸시 | 확인한 사실: 라이브러리에 선언돼 있어요. 최종 병합 여부는 빌드 파일로 확인(미확인) |
| Foreground service (마이크·재생) | 없음 | - | 확인한 사실: 선언 없음. 진행자가 앱을 백그라운드로 보내면 Android가 마이크 송출을 막을 수 있어요(B5와 함께 결정) |

- targetSdk: Expo SDK 58 기본값이 36이에요(`node_modules/react-native/gradle/libs.versions.toml`). 2026-08-31부터 신규 앱·업데이트는 API 36 이상이 필요해서 **충족**해요(확인한 사실).

---

## 2. 권한별 사용 목적 및 안내 문구 (제안)

Apple 5.1.1(ii)는 문구가 데이터 사용 목적을 "명확하고 완전하게" 설명하라고 해요. 지금 문구는 "사진을 촬영하기 위해"처럼 어디에 쓰는지가 빠져 있어서 아래처럼 바꾸는 것을 제안해요. 바꿀 곳은 `app.json`의 `expo-image-picker` 플러그인 옵션이에요. infoPlist에 같은 키를 두면 플러그인 값이 이기므로 한 곳만 남겨요.

| 권한 | 현재 | 제안 |
|---|---|---|
| 마이크 | B:Scene 라이브 방송을 위해 마이크 접근 권한이 필요합니다. | 라이브 방송에서 내 목소리와 연주를 팬에게 들려주기 위해 마이크를 사용해요. |
| 카메라 | B:Scene에서 사진을 촬영하기 위해 카메라 권한이 필요합니다. | 프로필 사진, 밴드 게시글·공연 이미지를 직접 촬영할 때 카메라를 사용해요. |
| 사진 | B:Scene에서 이미지를 선택하기 위해 사진 접근 권한이 필요합니다. | 프로필 사진, 게시글·공연·라이브 썸네일에 쓸 사진을 고를 때 사진 보관함을 사용해요. |
| Face ID | (영어 기본 문구) | 사용하지 않으면 `expo-secure-store` 플러그인에서 `faceIDPermission`을 끄는 방법 검토(미확인: 옵션 동작) |
| 알림 | (시스템 팝업) | 온보딩 마지막 전용 화면에서 "밴드 라이브 시작, 공연 일정, 세션 지원 결과를 알려 드려요" 안내 후 요청 |

- Android는 권한 팝업 문구를 바꿀 수 없어요. 그래서 요청하기 직전에 앱 화면으로 이유를 먼저 보여 주는 방식을 제안해요(마이크 테스트 화면, 사진 선택 시트).

---

## 3. 스토어 등록 필수 항목

### 3-1. App Store (Apple)

| 항목 | 요구 사항 | 현재 상태 |
|---|---|---|
| 앱 이름 | 30자 이내 | "B:Scene" (`app.json` name) |
| 부제 | 선택, 30자로 알려져 있음(공식 페이지에서 글자 수 미확인) | 미작성 |
| 설명 | 4,000자, 일반 텍스트 | 미작성 |
| 키워드 | 총 100바이트, 앱 이름과 중복 금지 | 미작성 |
| 지원 URL | 필수, 실제 연락처 포함 | **없음**(B3) |
| 개인정보처리방침 URL | 필수, 앱 안에도 링크 | **없음**(B2) |
| 마케팅 URL | 선택 | - |
| 저작권 | 필수, 예: "2026 B:Scene" | 미작성 |
| 카테고리 | 가장 알맞은 것 1개 | 제안: 음악(Music), 보조 소셜 네트워킹 |
| 연령 등급 | 2026-01-31부터 새 등급 체계 질문에 답해야 업데이트 제출 가능 | 미작성. UGC·채팅·라이브가 있어 해당 질문에 "예"로 답해야 해요 |
| App Privacy(개인정보 라벨) | 앱과 포함된 SDK가 수집하는 데이터 모두 신고 | 4장 초안 참고 |
| 스크린샷 | iPhone 전용 앱은 iPhone 스크린샷만 필요. 크기별 1~10장, 알파 채널 금지. 로그인·스플래시만 보여 주면 안 됨(2.3.3) | 미작성 (`supportsTablet: false`라 iPad 불필요) |
| 심사 정보 | 데모 계정, 심사 메모, 연락처(국제 전화 형식) | 6장 참고 |
| 빌드 조건 | 2026-04-28부터 Xcode 26 이상, iOS 26 SDK 필수 | 미확인: EAS 빌드 이미지 버전 |
| 수출 규정 | `ITSAppUsesNonExemptEncryption: false` | 확인한 사실: 설정됨 |

### 3-2. Google Play

| 항목 | 요구 사항 | 현재 상태 |
|---|---|---|
| 앱 이름 | 30자 | "B:Scene" |
| 짧은 설명 | 80자 | 미작성 |
| 전체 설명 | 4,000자 | 미작성 |
| 앱 아이콘 | 512×512 PNG(32비트), 1MB 이하 | 원본 `assets/images/icon.png` 1024×1024 RGBA → 512로 따로 만들어야 해요 |
| 그래픽 이미지 | 1024×500 JPEG 또는 24비트 PNG(알파 없음) | **없음** |
| 휴대폰 스크린샷 | 2~8장, 각 변 320~3840px, 긴 변이 짧은 변의 2.3배 이하 | 미작성 |
| 개인정보처리방침 | 공개 웹페이지(PDF 불가, 로그인 없이 열림), 스토어와 앱 안에 링크 | **없음**(B2) |
| 앱 액세스 | 로그인이 필요하면 심사용 계정 제공(최대 5세트) | 6장 참고 |
| 광고 | 광고 포함 여부 선언 | 광고 SDK 없음 → "아니요" (확인한 사실: package.json) |
| 콘텐츠 등급(IARC) | 설문 필수, 안 하면 "등급 없음"으로 삭제될 수 있음 | 미작성 |
| 타겟 연령 | 필수 | 제안: 만 14세 이상(약관 기준). 아동 대상 아님 |
| 데이터 보안(Data safety) | 수집·공유·목적·전송 중 암호화·삭제 요청 방법 | 4장 초안 참고 |
| 계정 삭제 | 앱 안 경로 + **웹 요청 링크** | 앱 안만 있음(B4) |
| 비공개 테스트 | 2023-11-13 이후 만든 개인 계정은 테스터 12명 × 14일 연속 | 미확인: 계정 종류(B8) |
| targetSdk | 신규·업데이트 API 36 이상 | 충족 |
| Foreground service 선언 | FGS를 쓰면 타입별 선언과 시연 영상 | 지금은 FGS 없음 → 선언 불필요 |

---

## 4. 개인정보 신고 초안 (App Privacy / Data safety)

실제 코드와 동의서를 기준으로 정리했어요. 서버에서 추가로 수집하는 항목(접속 IP, 로그 등)은 백엔드 확인이 필요해요.

| 데이터 | 앱에서 받는 곳 | 목적 | 사용자 연결 | 추적 | 근거 |
|---|---|---|---|---|---|
| 이메일 | 회원가입, 카카오·Apple 로그인 | 계정 관리 | 예 | 아니요 | `SignupScreen.tsx` 199, `LoginScreen.tsx` 163 `socialEmail` |
| 이름 | 회원가입 | 계정 관리 | 예 | 아니요 | `SignupScreen.tsx` 245 |
| 생년월일·성별 코드 | 회원가입 | 계정 관리(연령 확인) | 예 | 아니요 | `SignupScreen.tsx` 255~300, `birthDatePrefix`, `genderCode` |
| 사용자 ID | 로그인 응답 | 앱 기능 | 예 | 아니요 | `src/types/auth/auth.ts` |
| 사진 | 프로필·게시글·공연·썸네일 업로드 | 앱 기능 | 예 | 아니요 | `uploadMediaAsset`, 이미지 선택 3곳 |
| 오디오 | 라이브 송출, 다시보기 저장 | 앱 기능 | 예 | 아니요 | `liveRtc.native.ts` 403 / 다시보기 저장 여부는 서버 정책 |
| 사용자 콘텐츠(게시글·댓글·채팅·쪽지·지원서) | 각 작성 화면 | 앱 기능 | 예 | 아니요 | 게시글·댓글·라이브 채팅·세션 쪽지 |
| 관심 장르·지역, 팔로우·관심 공연 | 온보딩, 탐색 | 앱 기능, 맞춤 추천 | 예 | 아니요 | 온보딩·탐색 화면 |
| 기기 ID(푸시 토큰) | 알림 허용 시 | 앱 기능(알림) | 예 | 아니요 | `POST /notifications/tokens` (Firebase Messaging) |
| 진단·분석 | **현재 없음** | - | - | - | 분석 SDK 없음. 도입하면(`docs/qa/analytics.md`) 이 표에 추가 |

- 전송 중 암호화: 예 (API가 HTTPS. 미확인: 운영 서버 주소 전체가 HTTPS인지)
- 삭제 요청: 앱 안 탈퇴로 가능, 웹 요청 페이지는 없음(B4)
- 제3자 공유: 광고·데이터 판매 없음. 카카오·Apple은 로그인 제공자로, Firebase는 푸시 전송 처리자로 처리방침에 적어야 해요(제안)
- 동의서 정리(B7): 동의서의 휴대폰번호 항목을 빼거나, 휴대폰 인증을 실제로 쓸지 정해야 해요. 성별 코드(주민번호 뒤 첫 자리)를 왜 받는지 목적도 처리방침에 적어야 해요.

---

## 5. 필요 자료 목록

| 자료 | 규격 | 있음/없음 |
|---|---|---|
| iOS 앱 아이콘 | 1024×1024, 투명 영역 없음 | 원본 있음(`icon.png`, RGBA). 미확인: 투명 픽셀 여부와 Expo 빌드 시 처리 |
| Play 아이콘 | 512×512 PNG | 없음(원본에서 제작) |
| Android 적응형 아이콘 | 전경·배경·단색 | 있음(`android-icon-*.png`) |
| Play 그래픽 이미지 | 1024×500 | 없음 |
| iPhone 스크린샷 | Dynamic Island 기기 크기(예: 1290×2796), 3~5장 권장 | 없음 |
| Android 스크린샷 | 2~8장 | 없음 |
| 앱 설명(짧은·긴) | 한국어, Apple 4,000자 / Play 80자·4,000자 | 없음 |
| 키워드 | Apple 100바이트 | 없음 |
| 개인정보처리방침 웹페이지 | 공개 URL | 없음 |
| 이용약관 웹페이지 | 공개 URL(권장) | 앱 안 문구만 있음 |
| 계정 삭제 요청 웹페이지 | 공개 URL(Play 필수) | 없음 |
| 고객지원 페이지 또는 이메일 | 공개 | 없음 |
| 심사용 시연 영상 | FGS를 쓰게 되면 Play 필수 | 지금은 불필요 |

- 스크린샷 추천 화면: 팬 홈, 밴드 프로필, 라이브 방, 공연 상세, 밴드 홈, 세션 모집. 로그인 화면만 보여 주는 스크린샷은 반려 사유예요.

---

## 6. 심사용 테스트 계정 및 고객지원 정보

| 항목 | Apple | Google | 제안 |
|---|---|---|---|
| 테스트 계정 | 로그인 앱은 데모 계정 필수, 심사 기간 내내 서버가 켜져 있어야 함(2.1) | 로그인이 필요하면 계정 정보 필수(최대 5세트) | 이메일 로그인 계정 2개: ① 팬 전용 ② 밴드 소속(밴드 모드·라이브·세션 확인용). 카카오·Apple 로그인만으로는 심사자가 들어갈 수 없어요 |
| 계정 데이터 | 전체 기능을 볼 수 있어야 함 | 같음 | 밴드 1개, 공연 1개, 게시글, 다시보기 1개를 미리 준비 |
| 심사 메모 | 새 기능과 확인 방법을 구체적으로 | 추가 인증이 있으면 설명 | 라이브는 진행자 1명만으로 확인하기 어려워요. 다시보기와 방송 시작 화면 확인 방법을 적어요 |
| 연락처 | 이름, 이메일, 전화(+82 형식) | 개발자 연락처 이메일(공개) | 팀 공용 이메일 1개 |
| 고객지원 | 지원 URL에 실제 연락처 | 스토어에 공개 이메일 | 지원 페이지 1개(문의 이메일, 신고 처리 안내, 계정 삭제 링크) |

- 개인 계정 이메일·비밀번호는 문서에 적지 말고 콘솔에만 입력해요.

---

## 7. 팀 결정 사항

1. 사용자 차단(B1) 범위: 차단 목록·해제 화면을 출시 전에 넣을지 (서버 목록 API, 디자인 추가 필요)
2. 개인정보처리방침·이용약관·계정 삭제·고객지원 웹페이지를 어디에 올릴지(웹 프론트, 노션 공개 페이지 등)
3. 백그라운드 오디오(B5): 라이브·다시보기를 백그라운드에서 들을 수 있게 할지, `audio` 모드를 뺄지
4. `SYSTEM_ALERT_WINDOW` 권한을 뺄지
5. 동의서 수집 항목 정리: 휴대폰번호 제외 여부, 성별 코드 수집 목적
6. 알림 권한 요청 시점을 온보딩 마지막 화면으로 옮길지(알림 QA와 같은 항목)
7. Play 개발자 계정 종류(개인/조직)와 비공개 테스터 12명 모집
8. 스토어 카테고리, 연령 등급 답변, 공용 연락처

## 8. 미확인 (확인 방법)

| 항목 | 확인 방법 |
|---|---|
| 최종 병합 AndroidManifest의 권한 | EAS 빌드한 APK/AAB를 `aapt dump permissions`로 확인 |
| 배포 빌드 Info.plist(Face ID, 로컬 네트워크 문구) | production 빌드 .ipa의 Info.plist 확인 |
| EAS 빌드 이미지의 Xcode 26 사용 여부 | EAS 빌드 로그 |
| iOS 아이콘 투명 영역 | 이미지 편집기에서 알파 확인 |
| 서버가 추가로 수집하는 항목(IP, 로그 보관 기간) | 백엔드 확인 |
| Play 계정 종류와 생성일 | Play Console |
| `BLUETOOTH_CONNECT` 필요 여부 | Android 12 이상 실기기에서 블루투스 이어폰으로 라이브 |

## 9. 예상 시간 (인시)

| 작업 | 예상 | 비고 |
|---|---|---|
| 권한 문구·불필요 권한 정리(app.json) | 1~2h | 빌드 1회 포함 확인 필요 |
| 알림 권한 요청 시점 이동 | 3~4h | 알림 QA와 겹침 |
| 처리방침·약관·삭제·지원 페이지 링크(앱 안) | 2~3h | 웹페이지 제작은 별도 |
| 게시글·댓글 신고(프론트) | 완료 | 실기기 미검증 |
| 사용자 차단(프론트) | 6~8h | 디자인과 차단 목록 API가 전제 |
| 스토어 문구·스크린샷·그래픽 | 6~8h | 디자인 협업 |
| 개인정보 라벨·Data safety·등급 설문 작성 | 2~3h | 처리방침 확정이 전제 |
| **남은 합계** | **20~28h** | 게시글·댓글 신고 완료분 제외. 비공개 테스트 14일, 심사 대기 별도 |

## 참고 문서

- App Review Guidelines: https://developer.apple.com/app-store/review/guidelines/ (1.2, 1.5, 2.1, 2.3, 2.5.4, 4.8, 5.1.1)
- Apple 계정 삭제: https://developer.apple.com/support/offering-account-deletion-in-your-app/
- Apple 개인정보 라벨: https://developer.apple.com/app-store/app-privacy-details/
- Apple 메타데이터: https://developer.apple.com/help/app-store-connect/reference/app-information/platform-version-information
- Apple 스크린샷: https://developer.apple.com/help/app-store-connect/reference/app-information/screenshot-specifications
- Apple 제출 요건: https://developer.apple.com/news/upcoming-requirements/
- Play Data safety: https://support.google.com/googleplay/android-developer/answer/10787469
- Play 계정 삭제: https://support.google.com/googleplay/android-developer/answer/13327111
- Play 개인 계정 테스트: https://support.google.com/googleplay/android-developer/answer/14151465
- Play targetSdk: https://developer.android.com/google/play/requirements/target-sdk
- Play 그래픽 자산: https://support.google.com/googleplay/android-developer/answer/9866151
- Play 텍스트 길이: https://support.google.com/googleplay/android-developer/answer/9859152
- Play 앱 콘텐츠: https://support.google.com/googleplay/android-developer/answer/9859455
- Play UGC: https://support.google.com/googleplay/android-developer/answer/12923286
- Play 민감 권한: https://support.google.com/googleplay/android-developer/answer/9888170
- Play Foreground service: https://support.google.com/googleplay/android-developer/answer/13392821
- Android 알림 권한: https://developer.android.com/develop/ui/views/notifications/notification-permission
