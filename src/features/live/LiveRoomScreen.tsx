import {
    router,
    useLocalSearchParams,
} from "expo-router";

import {
    isAxiosError,
} from "axios";

import {
    setAudioModeAsync,
    useAudioPlayer,
} from "expo-audio";

import {
    useEffect,
    useMemo,
    useRef,
    useState,
    useCallback,
} from "react";

import {
    Alert,
    AppState,
    BackHandler,
    Keyboard,
    Platform,
    Pressable,
    StyleSheet,
    Text,
    View,
} from "react-native";

import {
    useSafeAreaInsets,
} from "react-native-safe-area-context";

import {
    enterLive,
    resolveLiveMediaUrl,
} from "@/api/live/live";

import {
    useAcceptCoHostUpgradeMutation,
    useCloseLiveMutation,
    useEnterLiveMutation,
    useLeaveLiveMutation,
    useRequestCoHostUpgradeMutation,
    useRespondCoHostInvitationMutation,
} from "@/hooks/api/live/useLive";

import {
    useCoPublisherPlayback,
} from "@/hooks/api/live/useCoPublisherPlayback";

import {
    useLiveChatSocket,
    type LiveChatSystemError,
} from "@/hooks/api/live/useLiveChatSocket";

import {
    useLiveEvents,
} from "@/hooks/api/live/useLiveEvents";

import {
    LiveRtcError,
    startWhepPlayback,
    startWhipBroadcast,
    type LiveRtcHandle,
} from "@/shared/services/liveRtc";

import {
    logLiveDiagnostic,
} from "@/shared/utils/liveDiagnostics";

import {
    createLiveMediaAuthorization,
    hasUrlAuthorization,
    sanitizeMediaUrlForLog,
} from "@/shared/utils/liveMediaAuth";

import {
    secureTokenStorage,
} from "@/shared/utils/secureTokenStorage";

import {
    createClientMsgId,
} from "@/shared/utils/createClientMsgId";

import {
    LIVE_CHAT_AREA_BACKGROUND,
    LiveRoomActionBar,
    LiveRoomBanner,
    LiveRoomChatList,
    LiveRoomComposer,
    LiveRoomHeader,
    LiveRoomMemberSheet,
    LiveRoomMessageActions,
    LiveRoomMicButton,
    LiveRoomPill,
    LiveRoomReportModal,
    LiveRoomSoundIndicator,
    LiveRoomStage,
} from "@/features/live/LiveRoomParts";

import {
    LiveRoomGuide,
    useLiveRoomGuide,
} from "@/features/live/LiveRoomGuide";

import { LiveRoomStartGuide } from "@/features/live/LiveRoomStartGuide";

import {
    getLiveDurationSec,
    LiveEndResult,
    type LiveEndSummary,
} from "@/features/live/LiveEndResult";

import {
    liveDesignPreviewMessages,
    liveDesignPreviewRoom,
} from "@/features/live/liveDesignPreview";

import { AppHeader } from "@/shared/components/AppHeader";
import { ConfirmModal } from "@/shared/components/ConfirmModal";
import { Screen } from "@/shared/components/Screen";

import {
    colors,
    shadows,
    textStyles,
} from "@/shared/constants/theme";

import {
    useAuthStore,
} from "@/stores/useAuthStore";

import {
    useDesignPreviewStore,
} from "@/stores/useDesignPreviewStore";

import type {
    EnterLiveResponse,
    LiveChatLocalMessage,
    LiveChatMessage,
    LiveCoHostRequester,
    LiveCoPublisher,
} from "@/types/live/live";

const RTC_RETRY_DELAY_MS =
  3000;

const MAX_RTC_RETRY_ATTEMPTS =
  5;

// HLS: play() 호출 후 이 시간 안에 실제 재생(재생 위치 증가)이 확인되지 않으면 다시 불러온다.
const HLS_START_TIMEOUT_MS =
  15_000;

// HLS: 재생 중 재생 위치가 이 시간 이상 멈추면 끊긴 것으로 보고 다시 불러온다.
const HLS_STALL_TIMEOUT_MS =
  12_000;

const HLS_CHECK_INTERVAL_MS =
  1_000;

// 청취자 입장 시 아직 믹서 출력(HLS)이 준비되지 않아 playback 이 비어 있으면 입장 API 를 다시 호출한다.
const PLAYBACK_WAIT_INTERVAL_MS =
  3_000;

const MAX_PLAYBACK_WAIT_ATTEMPTS =
  20;

// 송출 통계 확인 주기와, 마이크 ON 상태에서 문제를 판단하기까지 연속 횟수
const SEND_STATS_INTERVAL_MS =
  5_000;

const SEND_STATS_ALERT_COUNT =
  2;

// iOS: 마이크 테스트(expo-audio)가 끝나면 세션이 재생 전용(.playback)으로 남는다.
// WebRTC 송출 전 녹음 가능 세션으로 되돌린다. Android 에는 영향이 없다.
const prepareAudioSessionForBroadcast =
  async () => {
    try {
      await setAudioModeAsync({
        allowsRecording: true,
        playsInSilentMode: true,
        interruptionMode: "doNotMix",
        shouldPlayInBackground: false,
      });
    } catch (error) {
      logLiveDiagnostic("audio-session.broadcast.failed", {
        message: error instanceof Error ? error.message : "unknown",
      });
    }
  };

// iOS: 기본값(playsInSilentMode=false)이면 무음 스위치가 켜진 기기에서 라이브 소리가 나지 않는다.
const prepareAudioSessionForListening =
  async () => {
    try {
      await setAudioModeAsync({
        allowsRecording: false,
        playsInSilentMode: true,
        interruptionMode: "doNotMix",
        shouldPlayInBackground: false,
      });
    } catch (error) {
      logLiveDiagnostic("audio-session.listen.failed", {
        message: error instanceof Error ? error.message : "unknown",
      });
    }
  };

const getMediaErrorMessage = (
  error: unknown,
) => {
  if (error instanceof LiveRtcError) {
    return error.message;
  }

  return error instanceof Error
    ? error.message
    : "라이브 오디오 연결에 실패했어요.";
};

const CO_HOST_APPROVAL_POLL_MS =
  3000;

// 방장이 이 시간 안에 승인하지 않으면 대기를 멈춘다.
const CO_HOST_APPROVAL_MAX_WAIT_MS =
  3 * 60 * 1000;

// 서버 확인(echo)이 이 시간 안에 오지 않으면 전송 실패로 표시한다.
const CHAT_SEND_TIMEOUT_MS =
  10_000;

const CHAT_NOT_CONNECTED_MESSAGE =
  "채팅 서버에 연결 중이에요. 잠시 후 다시 보내 주세요.";

const setPlayerVolume = (
  player: ReturnType<typeof useAudioPlayer>,
  volume: number,
) => {
  player.volume = volume;
};

const getApiErrorCode = (
  error: unknown,
) =>
  isAxiosError<{
    code?: string;
  }>(error)
    ? error.response?.data
        ?.code
    : undefined;

const getApiErrorStatus = (
  error: unknown,
) =>
  isAxiosError(error)
    ? error.response?.status
    : undefined;

// 라이브 방 진입(POST /lives/{liveId}) 실패 코드별 안내 문구
const getLiveEntryErrorMessage = (
  error: unknown,
) => {
  const code =
    getApiErrorCode(
      error,
    );

  if (
    code ===
    "LIVE404_1"
  ) {
    return "라이브를 찾을 수 없어요. 이미 종료된 라이브일 수 있어요.";
  }

  if (
    code ===
    "LIVE404_2"
  ) {
    return "지금 방송 중인 라이브가 아니에요. 이미 종료됐거나 아직 시작 전이에요.";
  }

  if (
    code ===
    "LIVE403_1"
  ) {
    return "지금 선택된 밴드로는 이 라이브에 입장할 수 없어요.";
  }

  if (
    code ===
    "LIVE409_5"
  ) {
    return "다른 진행자가 입장하는 중이에요. 잠시 후 다시 시도해 주세요.";
  }

  if (
    getApiErrorStatus(
      error,
    ) === 403
  ) {
    return "이 라이브에 입장할 권한이 없어요.";
  }

  return "라이브에 입장하지 못했어요.";
};

// 재시도해도 소용없는 오디오 연결 오류(권한 거부, Expo Go 미지원, 로그인 만료)
const isNonRetryableMediaError = (
  error: unknown,
) => {
  if (
    !(error instanceof Error)
  ) {
    return false;
  }

  if (
    error.name ===
      "NotAllowedError" ||
    error.name ===
      "PermissionDeniedError" ||
    error.name ===
      "SecurityError"
  ) {
    return true;
  }

  return /permission|denied|not allowed|Expo Go|로그인이 필요/i.test(
    error.message,
  );
};

const isMicPermissionError = (
  error: unknown,
) =>
  error instanceof Error &&
  (error.name ===
    "NotAllowedError" ||
    error.name ===
      "PermissionDeniedError" ||
    /permission|denied|not allowed/i.test(
      error.message,
    ));

// 방장 라이브 종료 실패 시 다시 시도할지 묻는다.
// 종료 API 가 실패한 상태이므로 어떤 선택이든 종료 결과 화면은 보여 주지 않는다.
const askCloseRetry = () =>
  new Promise<
    "retry" | "leave" | "stay"
  >((resolve) => {
    Alert.alert(
      "라이브 종료",
      "라이브를 종료하지 못했어요. 그냥 나가면 라이브가 계속 진행 중으로 남을 수 있어요.",
      [
        {
          text: "방송 계속하기",

          style:
            "cancel",

          onPress: () =>
            resolve(
              "stay",
            ),
        },
        {
          text: "그냥 나가기",

          style:
            "destructive",

          onPress: () =>
            resolve(
              "leave",
            ),
        },
        {
          text: "다시 시도",

          onPress: () =>
            resolve(
              "retry",
            ),
        },
      ],
      {
        cancelable: false,
      },
    );
  });

const parseId = (
  value?: string | string[],
) => {
  const raw =
    Array.isArray(value)
      ? value[0]
      : value;

  const parsed =
    Number(raw);

  return Number.isFinite(
    parsed,
  ) && parsed > 0
    ? parsed
    : 0;
};

const isCoHostInviteParam = (
  value?: string,
) =>
  value === "1" ||
  value === "accept";

export function LiveRoomScreen({
  mode,
}: {
  mode: "fan" | "band";
}) {
  const params =
    useLocalSearchParams<{
      liveId?: string;

      requesterUserId?: string;

      coHostInvite?: string;
    }>();

  const liveId =
    parseId(
      params.liveId,
    );

  const designPreviewEnabled =
    useDesignPreviewStore(
      (state) => state.enabled,
    );

  const isDesignPreview =
    __DEV__ &&
    designPreviewEnabled;

  const requesterUserId =
    parseId(
      params.requesterUserId,
    );

  const enterMutation =
    useEnterLiveMutation();

  const leaveMutation =
    useLeaveLiveMutation();

  const closeMutation =
    useCloseLiveMutation();

  const requestCoHostMutation =
    useRequestCoHostUpgradeMutation();

  const acceptCoHostMutation =
    useAcceptCoHostUpgradeMutation();

  const respondInviteMutation =
    useRespondCoHostInvitationMutation();

  const currentUserId =
    useAuthStore(
      (state) =>
        state.user?.userId ??
        null,
    );

  const [live, setLive] =
    useState<EnterLiveResponse | null>(
      null,
    );

  const [
    coPublishers,
    setCoPublishers,
  ] =
    useState<LiveCoPublisher[]>(
      [],
    );

  const [
    viewerCount,
    setViewerCount,
  ] =
    useState<number | null>(
      null,
    );

  const [
    coHostRequests,
    setCoHostRequests,
  ] =
    useState<LiveCoHostRequester[]>(
      [],
    );

  const [
    isDeepLinkRequestHandled,
    setIsDeepLinkRequestHandled,
  ] = useState(false);

  const [
    isAwaitingCoHostApproval,
    setIsAwaitingCoHostApproval,
  ] = useState(false);

  const [
    isInvitePending,
    setIsInvitePending,
  ] = useState(
    isCoHostInviteParam(
      params.coHostInvite,
    ),
  );

  const shouldAutoAcceptInvite =
    params.coHostInvite ===
    "accept";

  const autoAcceptStartedRef =
    useRef(false);

  const isEnteringAsCoHostRef =
    useRef(false);

  const applyLive =
    useCallback(
      (
        result: EnterLiveResponse,
      ) => {
        setLive(result);

        setCoPublishers(
          result.coPublishers ??
            [],
        );
      },
      [],
    );

  const [
    messages,
    setMessages,
  ] =
    useState<LiveChatLocalMessage[]>(
      [],
    );

  const [
    messageText,
    setMessageText,
  ] = useState("");

  const [
    mediaError,
    setMediaError,
  ] = useState("");

  const [
    mediaConnected,
    setMediaConnected,
  ] = useState(false);

  const [
    isMicMuted,
    setIsMicMuted,
  ] = useState(true);

  const [
    isPlaybackMuted,
    setIsPlaybackMuted,
  ] = useState(false);

  const [
    isStartGuideVisible,
    setIsStartGuideVisible,
  ] = useState(true);

  const [
    endSummary,
    setEndSummary,
  ] = useState<LiveEndSummary | null>(
    null,
  );

  const hasShownEndSummaryRef =
    useRef(false);

  // 방장이 종료를 확정한 뒤(종료 API 요청 전부터) true.
  // 종료 중 들어오는 live-ended 이벤트·미디어 끊김이 화면 이동이나 재연결을 일으키지 않게 막는다.
  const isEndingRef =
    useRef(false);

  // 종료 중 끊긴 오디오를, 방장이 '방송 계속하기'를 고르면 다시 연결하기 위한 진입점
  const reconnectMediaRef =
    useRef<(() => void) | null>(
      null,
    );

  const isMicMutedRef =
    useRef(true);

  const rtcRef =
    useRef<LiveRtcHandle | null>(
      null,
    );

  const audioPlayer =
    useAudioPlayer(null);

  const safeAreaInsets =
    useSafeAreaInsets();

  // 키보드가 열리면 하단 Safe Area 채움 영역을 숨겨 입력창과 키보드 사이 틈을 없앤다.
  const [
    isKeyboardVisible,
    setIsKeyboardVisible,
  ] = useState(false);

  useEffect(() => {
    const showEvent =
      Platform.OS === "ios"
        ? "keyboardWillShow"
        : "keyboardDidShow";

    const hideEvent =
      Platform.OS === "ios"
        ? "keyboardWillHide"
        : "keyboardDidHide";

    const showSubscription =
      Keyboard.addListener(
        showEvent,
        () =>
          setIsKeyboardVisible(
            true,
          ),
      );

    const hideSubscription =
      Keyboard.addListener(
        hideEvent,
        () =>
          setIsKeyboardVisible(
            false,
          ),
      );

    return () => {
      showSubscription.remove();
      hideSubscription.remove();
    };
  }, []);

  useEffect(() => {
    setPlayerVolume(audioPlayer, isPlaybackMuted ? 0 : 1);
    rtcRef.current?.setPlaybackEnabled(!isPlaybackMuted);
  }, [audioPlayer, isPlaybackMuted]);

  const hasEnteredRef =
    useRef(false);

  useEffect(() => {
    if (
      !liveId ||
      hasEnteredRef.current ||
      isInvitePending
    ) {
      return;
    }

    hasEnteredRef.current =
      true;

    if (isDesignPreview) {
      let active = true;

      void Promise.resolve().then(
        () => {
          if (!active) {
            return;
          }

          applyLive({
            ...liveDesignPreviewRoom,
            liveId,
          });

          setMessages(
            liveDesignPreviewMessages.map(
              (message) => ({
                ...message,
                liveId,
              }),
            ),
          );

          setViewerCount(
            liveDesignPreviewRoom.viewerCount ??
              null,
          );

          setMediaConnected(true);
        },
      );

      return () => {
        active = false;
      };
    }

    void (async () => {
      try {
        const result =
          await enterMutation.mutateAsync(
            liveId,
          );

        applyLive(result);
      } catch (error) {
        Alert.alert(
          "라이브",
          getLiveEntryErrorMessage(
            error,
          ),
          [
            {
              text: "확인",

              onPress: () =>
                router.back(),
            },
          ],
        );
      }
    })();
  }, [
    applyLive,
    enterMutation,
    isInvitePending,
    isDesignPreview,
    liveId,
  ]);

  useEffect(() => {
    if (!live || isDesignPreview) {
      return;
    }

    let active = true;

    let isFirstConnect = true;

    let retryAttempts = 0;

    let retryTimer:
      | ReturnType<
          typeof setTimeout
        >
      | null = null;

    // HLS 실제 재생 여부를 확인하는 타이머
    let hlsWatchTimer:
      | ReturnType<
          typeof setInterval
        >
      | null = null;

    // 청취자 playback 대기(입장 API 재호출) 타이머
    let playbackWaitTimer:
      | ReturnType<
          typeof setTimeout
        >
      | null = null;

    const stopHlsWatch =
      () => {
        if (hlsWatchTimer) {
          clearInterval(
            hlsWatchTimer,
          );

          hlsWatchTimer = null;
        }
      };

    const scheduleRetry =
      (
        reason?: string,
      ) => {
        if (
          !active ||
          retryTimer ||
          isEndingRef.current
        ) {
          return;
        }

        if (
          retryAttempts >=
          MAX_RTC_RETRY_ATTEMPTS
        ) {
          logLiveDiagnostic(
            "media.retry.exhausted",
            {
              protocol:
                live.playback?.protocol,
              reason,
            },
          );

          setMediaError(
            reason
              ? `라이브 오디오 연결에 실패했어요. 나갔다가 다시 입장해 주세요. (${reason})`
              : "라이브 오디오 연결에 실패했어요. 나갔다가 다시 입장해 주세요.",
          );

          return;
        }

        retryAttempts += 1;

        setMediaError(
          isFirstConnect
            ? "오디오 연결에 실패해 다시 연결하고 있어요."
            : "오디오 연결이 끊겨 다시 연결하고 있어요.",
        );

        retryTimer =
          setTimeout(() => {
            retryTimer = null;

            void connectMedia();
          }, RTC_RETRY_DELAY_MS);
      };

    const handleConnectionLost =
      () => {
        if (!active) {
          return;
        }

        const rtc =
          rtcRef.current;

        rtcRef.current =
          null;

        if (rtc) {
          void rtc.close();
        }

        setMediaConnected(
          false,
        );

        scheduleRetry();
      };

    // play() 호출만으로 연결 성공 처리하지 않고, 재생 위치가 실제로 늘어나는지 확인한다.
    // 시작 후 일정 시간 재생되지 않거나 재생 중 멈추면 다시 불러온다.
    const watchHlsPlayback =
      () => {
        stopHlsWatch();

        const startedAt =
          Date.now();

        let lastTime =
          audioPlayer.currentTime;

        let lastProgressAt =
          startedAt;

        let isPlaying =
          false;

        hlsWatchTimer =
          setInterval(() => {
            if (!active) {
              stopHlsWatch();

              return;
            }

            const now =
              Date.now();

            const currentTime =
              audioPlayer.currentTime;

            if (
              currentTime >
              lastTime
            ) {
              lastTime =
                currentTime;

              lastProgressAt =
                now;

              if (!isPlaying) {
                isPlaying =
                  true;

                retryAttempts = 0;

                isFirstConnect = false;

                logLiveDiagnostic(
                  "hls.playing",
                  {
                    startMs:
                      now -
                      startedAt,
                  },
                );

                setMediaError("");

                setMediaConnected(
                  true,
                );
              }

              return;
            }

            const timeout =
              isPlaying
                ? HLS_STALL_TIMEOUT_MS
                : HLS_START_TIMEOUT_MS;

            if (
              now -
                lastProgressAt <
              timeout
            ) {
              return;
            }

            stopHlsWatch();

            logLiveDiagnostic(
              isPlaying
                ? "hls.stalled"
                : "hls.start-timeout",
              {
                isLoaded:
                  audioPlayer.isLoaded,
                isBuffering:
                  audioPlayer.isBuffering,
                playing:
                  audioPlayer.playing,
                currentTime,
              },
            );

            setMediaConnected(
              false,
            );

            scheduleRetry(
              audioPlayer.isLoaded
                ? "HLS 재생 멈춤"
                : "HLS 불러오기 실패",
            );
          }, HLS_CHECK_INTERVAL_MS);
      };

    // 믹서 출력(HLS)이 준비되기 전에 입장한 청취자는 playback 이 비어 있다.
    // 같은 live 로는 복구되지 않으므로 입장 API 를 다시 불러 playback 을 받는다.
    const waitForPlayback =
      (
        attempt: number,
      ) => {
        if (
          attempt >=
          MAX_PLAYBACK_WAIT_ATTEMPTS
        ) {
          setMediaError(
            "방송 오디오가 아직 준비되지 않았어요. 잠시 후 다시 입장해 주세요.",
          );

          return;
        }

        setMediaError(
          "방송 오디오를 준비하고 있어요.",
        );

        playbackWaitTimer =
          setTimeout(() => {
            playbackWaitTimer =
              null;

            void (async () => {
              try {
                const result =
                  await enterLive(
                    live.liveId,
                  );

                if (!active) {
                  return;
                }

                if (
                  result.playback?.playbackUrl
                ) {
                  logLiveDiagnostic(
                    "playback.ready",
                    {
                      attempt,
                      protocol:
                        result.playback.protocol,
                    },
                  );

                  applyLive(result);

                  return;
                }
              } catch (error) {
                logLiveDiagnostic(
                  "playback.wait.error",
                  {
                    status:
                      getApiErrorStatus(
                        error,
                      ),
                    code: getApiErrorCode(
                      error,
                    ),
                  },
                );
              }

              if (active) {
                waitForPlayback(
                  attempt + 1,
                );
              }
            })();
          }, PLAYBACK_WAIT_INTERVAL_MS);
      };

    const connectMedia =
      async () => {
        try {
          const playback =
            live.playback;

          if (
            !playback?.playbackUrl
          ) {
            logLiveDiagnostic(
              "playback.missing",
              {
                role:
                  playback?.role,
              },
            );

            waitForPlayback(0);

            return;
          }

          if (
            playback.protocol ===
            "HLS"
          ) {
            const token =
              await secureTokenStorage.getAccessToken();

            if (!token) {
              throw new Error(
                "로그인이 필요합니다.",
              );
            }

            await prepareAudioSessionForListening();

            if (!active) {
              return;
            }

            const uri =
              resolveLiveMediaUrl(
                playback.playbackUrl,
              );

            logLiveDiagnostic(
              "hls.load",
              {
                url: sanitizeMediaUrlForLog(
                  uri,
                ),
                signed:
                  hasUrlAuthorization(
                    uri,
                  ),
              },
            );

            // MediaMTX HLS 는 Basic 인증(비밀번호 = Access Token)만 허용한다. Bearer 는 401.
            audioPlayer.replace({
              uri,

              headers:
                hasUrlAuthorization(
                  uri,
                )
                  ? undefined
                  : {
                      Authorization:
                        createLiveMediaAuthorization(
                          token,
                        ),
                    },
            });

            audioPlayer.play();

            if (active) {
              setMediaError("");

              watchHlsPlayback();
            }

            return;
          }

          if (
            playback.protocol ===
            "WHIP"
          ) {
            await prepareAudioSessionForBroadcast();

            if (!active) {
              return;
            }

            const handle =
              await startWhipBroadcast(
                playback.playbackUrl,
                {
                  onConnectionLost:
                    handleConnectionLost,
                },
              );

            if (!active) {
              await handle.close();

              return;
            }

            rtcRef.current =
              handle;

            if (isFirstConnect) {
              isMicMutedRef.current =
                true;

              setIsMicMuted(
                true,
              );
            } else {
              handle.setMicEnabled(
                !isMicMutedRef.current,
              );
            }

            isFirstConnect = false;

            retryAttempts = 0;

            setMediaError("");

            setMediaConnected(
              true,
            );

            return;
          }

          if (
            playback.protocol ===
            "WHEP"
          ) {
            const handle =
              await startWhepPlayback(
                playback.playbackUrl,
                {
                  onConnectionLost:
                    handleConnectionLost,
                },
              );

            if (!active) {
              await handle.close();

              return;
            }

            rtcRef.current =
              handle;

            isFirstConnect = false;

            retryAttempts = 0;

            setMediaError("");

            setMediaConnected(
              true,
            );
          }
        } catch (error) {
          if (!active) {
            return;
          }

          logLiveDiagnostic(
            "media.connect.failed",
            {
              protocol:
                live.playback?.protocol,
              stage:
                error instanceof LiveRtcError
                  ? error.stage
                  : undefined,
              status:
                error instanceof LiveRtcError
                  ? error.status
                  : undefined,
            },
          );

          // 권한 거부 등 재시도해도 안 되는 오류만 바로 안내하고, 나머지는 재연결 경로로 보낸다.
          if (
            !isNonRetryableMediaError(
              error,
            )
          ) {
            scheduleRetry(
              error instanceof LiveRtcError
                ? error.message
                : undefined,
            );

            return;
          }

          setMediaError(
            isMicPermissionError(
              error,
            )
              ? "마이크 권한이 필요해요. 설정에서 마이크 접근을 허용한 뒤 다시 입장해 주세요."
              : getMediaErrorMessage(
                  error,
                ),
          );
        }
      };

    void connectMedia();

    reconnectMediaRef.current =
      () => {
        if (
          !active ||
          rtcRef.current ||
          retryTimer
        ) {
          return;
        }

        retryAttempts = 0;

        void connectMedia();
      };

    return () => {
      active = false;

      reconnectMediaRef.current =
        null;

      stopHlsWatch();

      if (retryTimer) {
        clearTimeout(
          retryTimer,
        );

        retryTimer = null;
      }

      if (playbackWaitTimer) {
        clearTimeout(
          playbackWaitTimer,
        );

        playbackWaitTimer = null;
      }

      if (
        live.playback?.protocol ===
        "HLS"
      ) {
        audioPlayer.pause();
      }

      const rtc =
        rtcRef.current;

      rtcRef.current =
        null;

      if (rtc) {
        void rtc.close();
      }

      setMediaConnected(
        false,
      );
    };
  }, [
    applyLive,
    audioPlayer,
    isDesignPreview,
    live,
  ]);

  // 송출 진단: 마이크가 켜진 상태에서 실제 오디오가 서버로 나가는지(packetsSent)와
  // 마이크 입력이 들어오는지(totalAudioEnergy)를 주기적으로 확인한다.
  const [
    sendWarning,
    setSendWarning,
  ] = useState("");

  const isWhipConnected =
    mediaConnected &&
    live?.playback?.protocol ===
      "WHIP";

  useEffect(() => {
    if (
      !isWhipConnected ||
      isDesignPreview
    ) {
      return;
    }

    let cancelled = false;

    let previousPackets:
      | number
      | null = null;

    let previousEnergy:
      | number
      | null = null;

    let noPacketCount = 0;

    let noEnergyCount = 0;

    const timer =
      setInterval(() => {
        void (async () => {
          const stats =
            await rtcRef.current?.getSendStats();

          if (
            cancelled ||
            !stats
          ) {
            return;
          }

          const packetsDelta =
            stats.packetsSent !== null &&
            previousPackets !== null
              ? stats.packetsSent -
                previousPackets
              : null;

          const energyDelta =
            stats.totalAudioEnergy !== null &&
            previousEnergy !== null
              ? stats.totalAudioEnergy -
                previousEnergy
              : null;

          previousPackets =
            stats.packetsSent;

          previousEnergy =
            stats.totalAudioEnergy;

          // 마이크 OFF(무음 송출)일 때는 판단하지 않는다.
          if (
            stats.trackEnabled !== true
          ) {
            noPacketCount = 0;
            noEnergyCount = 0;

            setSendWarning("");

            return;
          }

          noPacketCount =
            packetsDelta === 0
              ? noPacketCount + 1
              : 0;

          noEnergyCount =
            packetsDelta !== null &&
            packetsDelta > 0 &&
            energyDelta === 0
              ? noEnergyCount + 1
              : 0;

          if (
            noPacketCount ===
              SEND_STATS_ALERT_COUNT ||
            noEnergyCount ===
              SEND_STATS_ALERT_COUNT
          ) {
            logLiveDiagnostic(
              "rtc.send.warning",
              {
                connectionState:
                  stats.connectionState,
                iceConnectionState:
                  stats.iceConnectionState,
                packetsSent:
                  stats.packetsSent,
                bytesSent:
                  stats.bytesSent,
                packetsDelta,
                energyDelta,
                audioLevel:
                  stats.audioLevel,
              },
            );
          }

          if (
            noPacketCount >=
            SEND_STATS_ALERT_COUNT
          ) {
            setSendWarning(
              "음성이 서버로 전송되지 않고 있어요. 네트워크를 확인해 주세요. (송출 패킷 0)",
            );

            return;
          }

          if (
            noEnergyCount >=
            SEND_STATS_ALERT_COUNT
          ) {
            setSendWarning(
              "마이크 입력이 감지되지 않아요. 다른 앱이 마이크를 쓰고 있는지 확인한 뒤 다시 입장해 주세요. (마이크 입력 0)",
            );

            return;
          }

          setSendWarning("");
        })();
      }, SEND_STATS_INTERVAL_MS);

    return () => {
      cancelled = true;

      clearInterval(timer);
    };
  }, [
    isDesignPreview,
    isWhipConnected,
  ]);

  // 내가 보낸 메시지별 전송 실패 판정 타이머
  const pendingChatTimersRef =
    useRef(
      new Map<
        string,
        ReturnType<
          typeof setTimeout
        >
      >(),
    );

  const [
    chatSendError,
    setChatSendError,
  ] = useState("");

  const clearPendingChatTimer =
    useCallback(
      (
        clientMsgId: string,
      ) => {
        const timer =
          pendingChatTimersRef.current.get(
            clientMsgId,
          );

        if (timer) {
          clearTimeout(
            timer,
          );

          pendingChatTimersRef.current.delete(
            clientMsgId,
          );
        }
      },
      [],
    );

  const markChatFailed =
    useCallback(
      (
        clientMsgId: string,
      ) => {
        clearPendingChatTimer(
          clientMsgId,
        );

        setMessages(
          (previous) =>
            previous.map(
              (item) =>
                item.clientMsgId ===
                  clientMsgId &&
                item.sendStatus ===
                  "pending"
                  ? {
                      ...item,
                      sendStatus:
                        "failed",
                    }
                  : item,
            ),
        );
      },
      [
        clearPendingChatTimer,
      ],
    );

  useEffect(() => {
    const timers =
      pendingChatTimersRef.current;

    return () => {
      timers.forEach(
        (timer) =>
          clearTimeout(
            timer,
          ),
      );

      timers.clear();
    };
  }, []);

  const handleChatMessage =
    useCallback(
      (
        message: LiveChatMessage,
        clientMsgId:
          | string
          | null,
      ) => {
        if (clientMsgId) {
          clearPendingChatTimer(
            clientMsgId,
          );
        }

        setMessages(
          (previous) => {
            if (
              previous.some(
                (item) =>
                  item.messageId ===
                  message.messageId,
              )
            ) {
              return previous;
            }

            // 낙관적으로 띄운 내 메시지를 서버 메시지로 확정한다.
            const optimisticIndex =
              clientMsgId
                ? previous.findIndex(
                    (item) =>
                      item.clientMsgId ===
                      clientMsgId,
                  )
                : -1;

            if (
              optimisticIndex >= 0
            ) {
              return previous.map(
                (item, index) =>
                  index ===
                  optimisticIndex
                    ? {
                        ...message,
                        clientMsgId:
                          clientMsgId ??
                          undefined,
                      }
                    : item,
              );
            }

            return [
              ...previous,
              message,
            ].slice(-100);
          },
        );
      },
      [
        clearPendingChatTimer,
      ],
    );

  const handleChatError =
    useCallback(
      (
        error: LiveChatSystemError,
      ) => {
        if (
          error.clientMsgId
        ) {
          markChatFailed(
            error.clientMsgId,
          );
        }
      },
      [
        markChatFailed,
      ],
    );

  // 방장(밴드 모드)만 종료 결과 화면을 본다. 팬·공동 진행자는 기존처럼 안내 후 퇴장한다.
  // 결과 화면으로 한 번 전환되면 이후 어떤 종료 이벤트도 화면을 바꾸지 않는다.
  const showEndSummary =
    useCallback(
      (
        endedAt?: string | null,
      ) => {
        const isLiveOwner =
          live?.isBroadcaster ===
            true ||
          live?.playback?.role ===
            "BROADCASTER";

        if (
          mode !== "band" ||
          !isLiveOwner ||
          !live
        ) {
          return false;
        }

        if (
          hasShownEndSummaryRef.current
        ) {
          return true;
        }

        hasShownEndSummaryRef.current =
          true;

        setEndSummary({
          title: live.title,
          durationSec:
            getLiveDurationSec(
              live.startedAt,
              endedAt,
            ),
          // 누적 청취자 수는 LiveEndResult 에서 서버 요약(GET /lives/{id}/summary)으로 채운다.
          totalListeners: null,
        });

        // live 를 비우면 미디어·채팅·SSE 연결이 정리된다.
        setMediaConnected(false);
        setLive(null);

        return true;
      },
      [live, mode],
    );

  const chat =
    useLiveChatSocket({
      liveId:
        live?.liveId ??
        null,

      enabled:
        !isDesignPreview &&
        Boolean(
          live?.liveId,
        ),

      onMessage:
        handleChatMessage,

      onError:
        handleChatError,

      onEnded: () => {
        // 방장이 직접 종료 중이면 종료 API 결과를 기준으로 결과 화면을 띄우므로 무시한다.
        // (종료 API 응답보다 live-ended 가 먼저 오면 Alert 확인으로 결과 화면을 벗어나던 문제)
        if (
          hasShownEndSummaryRef.current ||
          isEndingRef.current
        ) {
          return;
        }

        // 방장이 종료하지 않았는데 서버가 종료한 경우에도 방장은 결과 화면을 본다.
        if (showEndSummary()) {
          return;
        }

        Alert.alert(
          "라이브 종료",
          "라이브가 종료되었어요.",
          [
            {
              text: "확인",
              onPress: () =>
                router.replace(
                  `/${mode}/live` as Parameters<
                    typeof router.replace
                  >[0],
                ),
            },
          ],
        );
      },
    });

  const reconnectChat =
    chat.reconnectNow;

  const hasLive =
    Boolean(live);

  // 앱이 다시 활성화되면 끊긴 채팅 소켓을 바로 재연결한다.
  // TODO(실기기 QA): 백그라운드 오디오/마이크 유지(UIBackgroundModes 등)는 실기기 검증 후 app.json 에서 설정한다.
  useEffect(() => {
    if (
      !hasLive ||
      isDesignPreview
    ) {
      return;
    }

    const subscription =
      AppState.addEventListener(
        "change",
        (state) => {
          if (
            state ===
            "active"
          ) {
            reconnectChat();
          }
        },
      );

    return () => {
      subscription.remove();
    };
  }, [
    hasLive,
    isDesignPreview,
    reconnectChat,
  ]);

  const isOwner =
    live?.isBroadcaster ===
      true ||
    live?.playback?.role ===
      "BROADCASTER";

  const canRequestCoHost =
    mode === "band" &&
    live?.playback?.role ===
      "LISTENER";

  const isBroadcastProtocol =
    live?.playback?.protocol ===
    "WHIP";

  const canBroadcast =
    isOwner ||
    live?.playback?.role ===
      "CO_HOST";

  const otherCoPublishers =
    useMemo(
      () =>
        coPublishers.filter(
          (publisher) =>
            publisher.userId !==
              currentUserId &&
            Boolean(
              publisher.whepUrl?.trim(),
            ),
        ),
      [
        coPublishers,
        currentUserId,
      ],
    );

  const handleCoHostRequested =
    useCallback(
      (
        requester: LiveCoHostRequester | null,
      ) => {
        if (!requester) {
          Alert.alert(
            "공동 진행 요청",
            "공동 진행 요청이 도착했지만 요청자 정보를 확인할 수 없어요. 알림에서 확인해 주세요.",
          );

          return;
        }

        setCoHostRequests(
          (previous) =>
            previous.some(
              (item) =>
                item.userId ===
                requester.userId,
            )
              ? previous
              : [
                  ...previous,
                  requester,
                ],
        );
      },
      [],
    );

  const enterAsCoHost =
    useCallback(async () => {
      if (
        !liveId ||
        isEnteringAsCoHostRef.current
      ) {
        return false;
      }

      isEnteringAsCoHostRef.current =
        true;

      try {
        const result =
          await enterLive(
            liveId,
          );

        if (
          result.playback?.role !==
            "CO_HOST" ||
          result.playback?.protocol !==
            "WHIP" ||
          !result.playback?.playbackUrl
        ) {
          return false;
        }

        setIsAwaitingCoHostApproval(
          false,
        );

        applyLive(result);

        return true;
      } finally {
        isEnteringAsCoHostRef.current =
          false;
      }
    }, [
      applyLive,
      liveId,
    ]);

  useLiveEvents({
    liveId:
      live?.liveId ??
      null,

    enabled:
      !isDesignPreview &&
      Boolean(
        live?.liveId,
      ),

    onViewerCount:
      setViewerCount,

    onCoPublishersChanged:
      setCoPublishers,

    onCoHostUpgradeRequested:
      handleCoHostRequested,

    onCoHostUpgradeAccepted:
      () => {
        if (
          isAwaitingCoHostApproval
        ) {
          void enterAsCoHost().catch(
            () => {},
          );
        }
      },
  });

  useCoPublisherPlayback({
    enabled:
      !isDesignPreview &&
      canBroadcast &&
      mediaConnected,

    publishers:
      otherCoPublishers,
  });

  useEffect(() => {
    if (
      !isAwaitingCoHostApproval
    ) {
      return;
    }

    let cancelled = false;

    const startedAt =
      Date.now();

    let pollTimer:
      | ReturnType<
          typeof setTimeout
        >
      | null = null;

    const checkApproval =
      async () => {
        try {
          if (
            await enterAsCoHost()
          ) {
            return;
          }
        } catch {
          // 방장이 승인하기 전에는 입장 API가 실패할 수 있다.
        }

        if (cancelled) {
          return;
        }

        // 일정 시간 승인되지 않으면 대기를 끝내고 다시 요청할 수 있게 한다.
        if (
          Date.now() -
            startedAt >=
          CO_HOST_APPROVAL_MAX_WAIT_MS
        ) {
          setIsAwaitingCoHostApproval(
            false,
          );

          Alert.alert(
            "공동 진행 요청",
            "공동 진행 요청이 수락되지 않았어요. 다시 요청할 수 있어요.",
          );

          return;
        }

        if (!cancelled) {
          pollTimer =
            setTimeout(() => {
              void checkApproval();
            }, CO_HOST_APPROVAL_POLL_MS);
        }
      };

    pollTimer =
      setTimeout(() => {
        void checkApproval();
      }, CO_HOST_APPROVAL_POLL_MS);

    return () => {
      cancelled = true;

      if (pollTimer) {
        clearTimeout(
          pollTimer,
        );
      }
    };
  }, [
    enterAsCoHost,
    isAwaitingCoHostApproval,
  ]);

  const currentCoHostRequest:
    | LiveCoHostRequester
    | null =
    !isOwner
      ? null
      : (coHostRequests[0] ??
        (requesterUserId > 0 &&
        !isDeepLinkRequestHandled
          ? {
              userId:
                requesterUserId,
              nickname: null,
            }
          : null));

  const dismissCoHostRequest =
    (userId: number) => {
      setCoHostRequests(
        (previous) =>
          previous.filter(
            (item) =>
              item.userId !==
              userId,
          ),
      );

      if (
        userId ===
        requesterUserId
      ) {
        setIsDeepLinkRequestHandled(
          true,
        );
      }
    };

  const toggleMic = () => {
    const rtc =
      rtcRef.current;

    if (
      !rtc ||
      !mediaConnected
    ) {
      return;
    }

    const nextMuted =
      !isMicMuted;

    rtc.setMicEnabled(
      !nextMuted,
    );

    isMicMutedRef.current =
      nextMuted;

    setIsMicMuted(
      nextMuted,
    );

    if (!nextMuted) {
      setIsStartGuideVisible(
        false,
      );
    }
  };

  // 소켓으로 보내고 서버 확인 전까지 pending 으로 표시한다. 실패하면 입력값을 지우지 않는다.
  const sendChat =
    (
      text: string,
      retryClientMsgId?: string,
    ) => {
      const content =
        text.trim();

      const clientMsgId =
        retryClientMsgId ??
        createClientMsgId();

      const result =
        chat.sendMessage(
          content,
          clientMsgId,
        );

      if (
        result ===
        "not-connected"
      ) {
        setChatSendError(
          CHAT_NOT_CONNECTED_MESSAGE,
        );

        chat.reconnectNow();

        return false;
      }

      if (
        result !== "sent"
      ) {
        return false;
      }

      setChatSendError("");

      setMessages(
        (previous) => {
          const existingIndex =
            previous.findIndex(
              (item) =>
                item.clientMsgId ===
                clientMsgId,
            );

          if (
            existingIndex >= 0
          ) {
            return previous.map(
              (item, index) =>
                index ===
                existingIndex
                  ? {
                      ...item,
                      sendStatus:
                        "pending",
                    }
                  : item,
            );
          }

          return [
            ...previous,
            {
              messageId:
                `local-${clientMsgId}`,
              liveId,
              senderId:
                currentUserId ??
                0,
              senderName:
                live?.myNickname ??
                "나",
              senderProfileImageUrl:
                live?.myProfileImageUrl ??
                null,
              content,
              sentAt:
                new Date().toISOString(),
              clientMsgId,
              sendStatus:
                "pending" as const,
            },
          ].slice(-100);
        },
      );

      clearPendingChatTimer(
        clientMsgId,
      );

      pendingChatTimersRef.current.set(
        clientMsgId,
        setTimeout(() => {
          markChatFailed(
            clientMsgId,
          );
        }, CHAT_SEND_TIMEOUT_MS),
      );

      return true;
    };

  const sendMessage =
    () => {
      const content =
        messageText.trim();

      if (
        isDesignPreview &&
        content
      ) {
        setMessages(
          (previous) => {
            const latestMessageTime =
              previous.reduce(
                (latest, message) =>
                  Math.max(
                    latest,
                    new Date(message.sentAt).getTime(),
                  ),
                0,
              );
            const sentAt = new Date(
              Math.max(Date.now(), latestMessageTime + 1),
            ).toISOString();

            return [
              ...previous,
              {
                messageId:
                  `preview-${Date.now()}`,
                liveId,
                senderId:
                  currentUserId ??
                  99999,
                senderName:
                  live?.myNickname ??
                  "디자인 확인",
                senderProfileImageUrl:
                  live?.myProfileImageUrl ??
                  null,
                content,
                sentAt,
              },
            ].slice(-100);
          },
        );

        setMessageText("");

        return;
      }

      if (
        sendChat(
          messageText,
        )
      ) {
        setMessageText("");
      }
    };

  const retryChatMessage =
    (
      message: LiveChatLocalMessage,
    ) => {
      if (
        message.sendStatus !==
          "failed" ||
        !message.clientMsgId
      ) {
        return;
      }

      sendChat(
        message.content,
        message.clientMsgId,
      );
    };

  const exitLive =
    useCallback(async () => {
      const goLiveTab = () =>
        router.replace(
          `/${mode}/live` as Parameters<
            typeof router.replace
          >[0],
        );

      if (isDesignPreview) {
        if (showEndSummary()) {
          return;
        }

        goLiveTab();

        return;
      }

      if (!liveId) {
        router.back();

        return;
      }

      const releaseMedia =
        async () => {
          const rtc =
            rtcRef.current;

          rtcRef.current =
            null;

          if (rtc) {
            await rtc.close();
          }

          if (
            live?.playback?.protocol ===
            "HLS"
          ) {
            audioPlayer.pause();
          }
        };

      if (!isOwner) {
        try {
          await leaveMutation.mutateAsync(
            liveId,
          );
        } catch {
          // 청취자/공동 진행자는 나가기 실패 시에도 이동을 허용
        }

        await releaseMedia();

        goLiveTab();

        return;
      }

      // 방장: 종료 API 요청 전부터 종료 중으로 표시한다.
      // 이 사이 도착하는 live-ended 이벤트·WHIP 끊김은 화면 이동이나 재연결을 일으키지 않는다.
      isEndingRef.current =
        true;

      logLiveDiagnostic(
        "live.close.start",
      );

      // 종료 API 성공 시 endedAt, 실패 후 사용자의 선택은 "leave" | "stay"
      const closeAsOwner =
        async (): Promise<
          | { ok: true; endedAt: string | null }
          | { ok: false; choice: "leave" | "stay" }
        > => {
          try {
            const closed =
              await closeMutation.mutateAsync(
                liveId,
              );

            return {
              ok: true,
              endedAt:
                closed?.endedAt ??
                null,
            };
          } catch (error) {
            logLiveDiagnostic(
              "live.close.failed",
              {
                status:
                  getApiErrorStatus(
                    error,
                  ),
                code: getApiErrorCode(
                  error,
                ),
              },
            );

            const choice =
              await askCloseRetry();

            if (
              choice ===
              "retry"
            ) {
              return closeAsOwner();
            }

            return {
              ok: false,
              choice,
            };
          }
        };

      const result =
        await closeAsOwner();

      if (!result.ok) {
        if (
          result.choice ===
          "stay"
        ) {
          // 방송을 계속한다. 종료 중 끊긴 오디오가 있으면 다시 연결한다.
          isEndingRef.current =
            false;

          reconnectMediaRef.current?.();

          return;
        }

        // 종료되지 않은 라이브를 종료된 것처럼 결과 화면에 보여 주지 않는다.
        await releaseMedia();

        goLiveTab();

        return;
      }

      logLiveDiagnostic(
        "live.close.success",
      );

      // 결과 화면을 먼저 확정한다. (live 를 비우면 미디어·채팅 연결도 정리된다)
      showEndSummary(
        result.endedAt,
      );

      await releaseMedia();
    }, [
      audioPlayer,
      closeMutation,
      isOwner,
      isDesignPreview,
      leaveMutation,
      live,
      liveId,
      mode,
      showEndSummary,
    ]);

  const [
    isExitConfirmOpen,
    setIsExitConfirmOpen,
  ] = useState(false);

  const [
    isCoHostModalOpen,
    setIsCoHostModalOpen,
  ] = useState(false);

  const [
    isComposerOpen,
    setIsComposerOpen,
  ] = useState(false);

  const [
    isChatExpanded,
    setIsChatExpanded,
  ] = useState(false);

  const [
    selectedMessage,
    setSelectedMessage,
  ] = useState<LiveChatMessage | null>(null);

  const [
    isReportOpen,
    setIsReportOpen,
  ] = useState(false);

  const [
    isMemberSheetOpen,
    setIsMemberSheetOpen,
  ] = useState(false);

  const liveRoomGuide =
    useLiveRoomGuide(
      Boolean(live) && (mode === "fan" || isOwner),
      isDesignPreview,
      mode,
    );

  // 채팅을 올리면 멤버·마이크 하단 바를 숨기고 채팅 목록과 입력창만 보여 준다.
  const expandChat =
    useCallback(() => {
      setIsChatExpanded(true);
      setIsComposerOpen(true);
    }, []);

  const collapseChat =
    useCallback(() => {
      Keyboard.dismiss();
      setIsComposerOpen(false);
      setIsChatExpanded(false);
    }, []);

  const confirmExitLive =
    useCallback(() => {
      if (
        leaveMutation.isPending ||
        closeMutation.isPending
      ) {
        return;
      }

      setIsExitConfirmOpen(
        true,
      );
    }, [
      closeMutation.isPending,
      leaveMutation.isPending,
    ]);

  useEffect(() => {
    const subscription =
      BackHandler.addEventListener(
        "hardwareBackPress",
        () => {
          if (endSummary) {
            router.replace(
              `/${mode}/live` as Parameters<
                typeof router.replace
              >[0],
            );

            return true;
          }

          if (!live) {
            return false;
          }

          if (isChatExpanded) {
            collapseChat();
            return true;
          }

          confirmExitLive();
          return true;
        },
      );

    return () => {
      subscription.remove();
    };
  }, [
    collapseChat,
    confirmExitLive,
    endSummary,
    isChatExpanded,
    live,
    mode,
  ]);

  const requestCoHost =
    async () => {
      try {
        await requestCoHostMutation.mutateAsync(
          liveId,
        );

        setIsAwaitingCoHostApproval(
          true,
        );

        Alert.alert(
          "공동 진행 요청",
          "방장에게 공동 진행 요청을 보냈어요. 승인되면 자동으로 송출로 전환돼요.",
        );
      } catch (error) {
        if (
          getApiErrorCode(
            error,
          ) === "LIVE409_8"
        ) {
          setIsAwaitingCoHostApproval(
            true,
          );

          Alert.alert(
            "공동 진행 요청",
            "이미 승인을 기다리는 요청이 있어요.",
          );

          return;
        }

        Alert.alert(
          "공동 진행 요청",
          "요청을 보내지 못했어요.",
        );
      }
    };

  const acceptRequester =
    async () => {
      if (
        !currentCoHostRequest
      ) {
        return;
      }

      try {
        await acceptCoHostMutation.mutateAsync(
          {
            liveId,
            userId:
              currentCoHostRequest.userId,
          },
        );

        dismissCoHostRequest(
          currentCoHostRequest.userId,
        );

        Alert.alert(
          "공동 진행",
          "공동 진행 요청을 수락했어요.",
        );
      } catch {
        Alert.alert(
          "공동 진행",
          "공동 진행 요청을 처리하지 못했어요.",
        );
      }
    };

  const respondInvite =
    async (
      accepted: boolean,
    ) => {
      let alreadyProcessed =
        false;

      try {
        await respondInviteMutation.mutateAsync(
          {
            liveId,
            isAccepted:
              accepted,
          },
        );
      } catch (error) {
        const code =
          getApiErrorCode(
            error,
          );

        // 예약 상태가 아닌 라이브(이미 시작/종료)는 초대를 처리할 수 없다.
        if (
          code ===
          "LIVE409_5"
        ) {
          Alert.alert(
            "공동 진행 초대",
            "이미 시작했거나 종료된 라이브라 초대를 처리할 수 없어요.",
            [
              {
                text: "확인",

                onPress: () =>
                  router.back(),
              },
            ],
          );

          return;
        }

        if (
          code ===
          "LIVE404_6"
        ) {
          Alert.alert(
            "공동 진행 초대",
            "초대를 찾을 수 없어요. 취소된 초대일 수 있어요.",
            [
              {
                text: "확인",

                onPress: () =>
                  router.back(),
              },
            ],
          );

          return;
        }

        alreadyProcessed =
          code === "LIVE409_7";

        if (
          code !== "LIVE409_7"
        ) {
          Alert.alert(
            "공동 진행 초대",
            "초대를 처리하지 못했어요.",
            shouldAutoAcceptInvite
              ? [
                  {
                    text: "확인",

                    onPress: () =>
                      router.back(),
                  },
                ]
              : undefined,
          );

          return;
        }
      }

      if (!accepted) {
        router.back();

        return;
      }

      hasEnteredRef.current =
        true;

      try {
        const result =
          await enterMutation.mutateAsync(
            liveId,
          );

        applyLive(result);

        setIsInvitePending(
          false,
        );
      } catch (error) {
        const code =
          getApiErrorCode(
            error,
          );

        // LIVE404_2: 방송 중이 아님. 수락이 방금 성공했다면 예약(시작 전) 상태다.
        // LIVE409_7(이미 처리된 초대)로 넘어온 경우는 종료 여부를 알 수 없어 함께 안내한다.
        const message =
          code ===
          "LIVE404_1"
            ? "이미 종료된 라이브예요."
            : code ===
                "LIVE404_2"
              ? alreadyProcessed
                ? "이미 처리된 초대예요. 라이브가 시작 전이거나 이미 종료됐어요."
                : "초대를 수락했어요. 라이브가 시작되면 입장 버튼으로 참여할 수 있어요."
              : "라이브에 입장하지 못했어요. 잠시 후 다시 시도해 주세요.";

        Alert.alert(
          "공동 진행 초대",
          message,
          [
            {
              text: "확인",

              onPress: () =>
                router.back(),
            },
          ],
        );
      }
    };

  useEffect(() => {
    if (
      !shouldAutoAcceptInvite ||
      autoAcceptStartedRef.current
    ) {
      return;
    }

    autoAcceptStartedRef.current =
      true;

    void respondInvite(
      true,
    );
  });

  const sortedMessages =
    useMemo(
      () =>
        [...messages].sort(
          (a, b) =>
            new Date(
              a.sentAt,
            ).getTime() -
            new Date(
              b.sentAt,
            ).getTime(),
        ),
      [messages],
    );

  if (endSummary) {
    return (
      <LiveEndResult
        liveId={liveId}
        summary={endSummary}
        onGoLiveTab={() =>
          router.replace(
            `/${mode}/live` as Parameters<
              typeof router.replace
            >[0],
          )
        }
      />
    );
  }

  if (
    isInvitePending &&
    shouldAutoAcceptInvite
  ) {
    return (
      <Screen
        contentStyle={
          styles.stateContainer
        }
      >
        <AppHeader
          title="라이브"
          style={styles.stateHeader}
        />
      </Screen>
    );
  }

  if (isInvitePending) {
    return (
      <Screen
        contentStyle={
          styles.stateContainer
        }
      >
        <AppHeader
          title="라이브"
          style={styles.stateHeader}
        />

        <View style={styles.inviteCard}>
          <Text style={styles.inviteTitle}>
            공동 진행 초대
          </Text>

          <Text style={styles.inviteDescription}>
            이 라이브의 공동 진행자로
            초대받았어요.
          </Text>

          <View style={styles.inviteActions}>
            <Pressable
              accessibilityRole="button"
              style={[
                styles.inviteButton,
                styles.inviteReject,
              ]}
              onPress={() =>
                void respondInvite(
                  false,
                )
              }
            >
              <Text style={styles.inviteRejectText}>
                거절
              </Text>
            </Pressable>

            <Pressable
              accessibilityRole="button"
              disabled={
                respondInviteMutation.isPending ||
                enterMutation.isPending
              }
              style={[
                styles.inviteButton,
                styles.inviteAccept,
              ]}
              onPress={() =>
                void respondInvite(
                  true,
                )
              }
            >
              <Text style={styles.inviteAcceptText}>
                수락
              </Text>
            </Pressable>
          </View>
        </View>
      </Screen>
    );
  }

  if (
    enterMutation.isPending &&
    !live
  ) {
    return (
      <Screen
        contentStyle={
          styles.stateContainer
        }
      >
        <AppHeader
          title="라이브"
          style={styles.stateHeader}
        />

        <Text style={styles.stateText}>
          라이브 방에 입장하는 중이에요.
        </Text>
      </Screen>
    );
  }

  if (!live) {
    return (
      <Screen
        contentStyle={
          styles.stateContainer
        }
      >
        <AppHeader
          title="라이브"
          style={styles.stateHeader}
        />

        <Text style={styles.stateText}>
          라이브 정보를 불러오지 못했어요.
        </Text>
      </Screen>
    );
  }

  const tone =
    mode;

  const isExitPending =
    leaveMutation.isPending ||
    closeMutation.isPending;

  const isAudioActive =
    isBroadcastProtocol
      ? mediaConnected &&
        !isMicMuted
      : mediaConnected;

  const coHostNickname =
    currentCoHostRequest?.nickname ??
    null;

  const togglePlaybackSound = () => {
    setIsPlaybackMuted((current) => !current);
  };

  return (
    // 하단 Safe Area 는 SafeAreaView(흰색) 대신 아래 채움 영역으로 처리해
    // 채팅 배경색이 홈 인디케이터 영역까지 끊김 없이 이어지게 한다.
    <Screen
      scroll={false}
      edges={[
        "top",
        "left",
        "right",
      ]}
      contentStyle={
        styles.container
      }
    >
      <View
        style={
          styles.roomBody
        }
      >
      <LiveRoomHeader
        tone={tone}
        startedAt={live.startedAt}
        viewerCount={
          viewerCount ??
          live.viewerCount ??
          live.viewCount ??
          0
        }
        exitLabel={
          isOwner
            ? "라이브 종료"
            : "나가기"
        }
        exitDisabled={isExitPending}
        onExit={confirmExitLive}
      />

      {mediaError ? (
        <LiveRoomBanner
          message={mediaError}
          backgroundColor={
            tone === "band"
              ? colors.error
              : colors.primary400
          }
        />
      ) : null}

      {isWhipConnected &&
      sendWarning &&
      !mediaError ? (
        <LiveRoomBanner
          message={sendWarning}
          backgroundColor={
            colors.error
          }
        />
      ) : null}

      {chat.isDisconnectedLong &&
      !isDesignPreview ? (
        <LiveRoomBanner
          message="채팅 연결이 끊겨 다시 연결하고 있어요."
          backgroundColor={
            colors.neutral600
          }
        />
      ) : null}

      {isBroadcastProtocol &&
      mediaConnected &&
      isMicMuted &&
      !isOwner ? (
        <LiveRoomBanner
          message="마이크가 음소거됐어요. 다시 누르면 송출돼요."
          backgroundColor={
            colors.secondary500
          }
        />
      ) : null}

      {currentCoHostRequest ? (
        <LiveRoomPill
          label={
            coHostRequests.length > 1
              ? `공동 진행 요청 ${coHostRequests.length}건 확인`
              : coHostNickname
                ? `${coHostNickname}님의 요청 확인`
                : "공동 진행 요청 확인"
          }
          onPress={() =>
            setIsCoHostModalOpen(
              true,
            )
          }
        />
      ) : null}

      {canRequestCoHost ? (
        <LiveRoomPill
          label={
            isAwaitingCoHostApproval
              ? "공동 진행 승인 대기 중"
              : "공동 진행 요청"
          }
          disabled={
            isAwaitingCoHostApproval ||
            requestCoHostMutation.isPending
          }
          onPress={() =>
            void requestCoHost()
          }
        />
      ) : null}

      <LiveRoomStage
        tone={tone}
        isAudioActive={
          isAudioActive
        }
        imageUrl={
          live.bandProfileImageUrl
        }
        bandName={live.bandName}
        title={live.title}
        description={
          live.description
        }
        onPress={() => {
          if (!isChatExpanded && !isComposerOpen) return;

          collapseChat();
        }}
      />

      <LiveRoomChatList
        tone={tone}
        messages={
          sortedMessages
        }
        composerOpen={
          isComposerOpen
        }
        expanded={isChatExpanded}
        onExpandedChange={(next) => {
          if (next) {
            expandChat();
          } else {
            collapseChat();
          }
        }}
        onMessageLongPress={
          mode === "fan"
            ? (message) => {
                if (message.senderId !== currentUserId) {
                  setSelectedMessage(message);
                }
              }
            : undefined
        }
        onRetryMessage={
          retryChatMessage
        }
        isHighlighted={(message) =>
          message.senderName ===
            live.bandName ||
          (Boolean(
            live.bandProfileImageUrl,
          ) &&
            message.senderProfileImageUrl ===
              live.bandProfileImageUrl)
        }
      />

      {isOwner &&
      isBroadcastProtocol &&
      mediaConnected &&
      isMicMuted &&
      isStartGuideVisible &&
      !isChatExpanded ? (
        <LiveRoomStartGuide
          onClose={() =>
            setIsStartGuideVisible(
              false,
            )
          }
        />
      ) : null}

      {isComposerOpen ? (
        <LiveRoomComposer
          tone={tone}
          value={messageText}
          errorMessage={
            (!chat.isConnected &&
              !isDesignPreview &&
              chatSendError) ||
            chat.lastError
          }
          onChangeText={
            setMessageText
          }
          onSend={sendMessage}
          onFocus={() =>
            setIsChatExpanded(true)
          }
        />
      ) : null}

      {isChatExpanded ? null : (
      <LiveRoomActionBar
        tone={tone}
        center={
          isBroadcastProtocol ? (
            <LiveRoomMicButton
              label={
                mediaConnected
                  ? isMicMuted
                    ? "마이크 켜기"
                    : "마이크 끄기"
                  : "마이크 연결 중"
              }
              isLive={
                mediaConnected &&
                !isMicMuted
              }
              isMuted={isMicMuted}
              disabled={
                !mediaConnected
              }
              onPress={toggleMic}
            />
          ) : (
            <LiveRoomSoundIndicator
              tone={tone}
              muted={isPlaybackMuted}
              onPress={togglePlaybackSound}
            />
          )
        }
        onOpenMembers={() =>
          setIsMemberSheetOpen(
            true,
          )
        }
        onToggleChat={
          expandChat
        }
      />
      )}

      <LiveRoomMemberSheet
        tone={tone}
        liveId={live.liveId}
        isDesignPreview={isDesignPreview}
        open={isMemberSheetOpen}
        onClose={() =>
          setIsMemberSheetOpen(
            false,
          )
        }
      />

      <LiveRoomMessageActions
        open={Boolean(selectedMessage)}
        onClose={() => setSelectedMessage(null)}
        onReport={() => {
          setSelectedMessage(null);
          setTimeout(() => {
            setIsReportOpen(true);
          }, 350);
        }}
        onBlock={() => {
          setSelectedMessage(null);
          Alert.alert(
            "사용자 차단",
            "차단 화면 디자인은 반영됐어요. 실제 차단은 서버 차단 API 연결 후 사용할 수 있어요.",
          );
        }}
      />

      <LiveRoomReportModal
        open={isReportOpen}
        onClose={() => setIsReportOpen(false)}
        onSubmit={() => undefined}
        onBlock={() => {
          Alert.alert(
            "사용자 차단",
            "실제 차단은 서버 차단 API 연결 후 사용할 수 있어요.",
          );
        }}
      />

      {liveRoomGuide.open ? (
        <LiveRoomGuide
          tone={mode}
          onClose={liveRoomGuide.dismiss}
        />
      ) : null}

      <ConfirmModal
        open={isExitConfirmOpen}
        tone={
          tone === "band"
            ? "orange"
            : "pink"
        }
        title={
          isOwner
            ? "라이브를 종료할까요?"
            : "라이브를 나갈까요?"
        }
        description={
          isOwner
            ? "라이브를 종료하면 청취자들이\n자동으로 퇴장해요"
            : "진행 중인 라이브에서 나가게 돼요.\n언제든 다시 입장할 수 있어요."
        }
        confirmLabel={
          isOwner
            ? "확인"
            : "나가기"
        }
        onCancel={() =>
          setIsExitConfirmOpen(
            false,
          )
        }
        onConfirm={() => {
          setIsExitConfirmOpen(
            false,
          );

          void exitLive();
        }}
      />

      <ConfirmModal
        open={
          isCoHostModalOpen &&
          Boolean(
            currentCoHostRequest,
          )
        }
        tone="orange"
        title={
          coHostNickname
            ? `${coHostNickname}님의 공동 송출 요청을 승인할까요?`
            : "공동 송출 요청을 승인할까요?"
        }
        description={
          coHostNickname
            ? `승인하면 ${coHostNickname}님이\n공동 진행자로 라이브에 참여해요.`
            : "승인하면 공동 진행자로\n라이브에 참여해요."
        }
        cancelLabel="닫기"
        confirmLabel={
          acceptCoHostMutation.isPending
            ? "승인 중"
            : "승인하기"
        }
        confirmDisabled={
          acceptCoHostMutation.isPending
        }
        onBackdropPress={() =>
          setIsCoHostModalOpen(
            false,
          )
        }
        onCancel={() => {
          setIsCoHostModalOpen(
            false,
          );

          if (
            currentCoHostRequest
          ) {
            dismissCoHostRequest(
              currentCoHostRequest.userId,
            );
          }
        }}
        onConfirm={() => {
          setIsCoHostModalOpen(
            false,
          );

          void acceptRequester();
        }}
      />
      </View>

      {isKeyboardVisible ? null : (
        <View
          pointerEvents="none"
          style={{
            height:
              safeAreaInsets.bottom,
            backgroundColor:
              LIVE_CHAT_AREA_BACKGROUND[
                tone
              ],
          }}
        />
      )}
    </Screen>
  );
}

const styles =
  StyleSheet.create({
    container: {
      flex: 1,
      paddingHorizontal: 0,
      paddingVertical: 0,
      backgroundColor:
        colors.white,
    },

    roomBody: {
      flex: 1,
    },

    stateContainer: {
      paddingHorizontal: 0,
      paddingVertical: 0,
      backgroundColor:
        colors.white,
    },

    stateHeader: {
      paddingHorizontal: 15,
    },

    stateText: {
      ...textStyles.caption2,
      color:
        colors.neutral500,
      paddingVertical: 40,
      textAlign: "center",
    },

    inviteCard: {
      ...shadows.card,
      gap: 12,
      borderRadius: 12,
      backgroundColor:
        colors.white,
      marginHorizontal: 20,
      marginTop: 16,
      padding: 20,
    },

    inviteTitle: {
      ...textStyles.label1,
      color:
        colors.neutral900,
    },

    inviteDescription: {
      ...textStyles.caption1,
      color:
        colors.neutral600,
    },

    inviteActions: {
      flexDirection: "row",
      gap: 8,
      marginTop: 8,
    },

    inviteButton: {
      flex: 1,
      height: 42,
      alignItems: "center",
      justifyContent: "center",
      borderRadius: 12,
      borderWidth: 1.5,
      borderColor:
        colors.secondary500,
    },

    inviteReject: {
      backgroundColor:
        colors.white,
    },

    inviteAccept: {
      backgroundColor:
        colors.secondary500,
    },

    inviteRejectText: {
      ...textStyles.label2,
      color:
        colors.secondary500,
    },

    inviteAcceptText: {
      ...textStyles.label2,
      color:
        colors.white,
    },
  });
