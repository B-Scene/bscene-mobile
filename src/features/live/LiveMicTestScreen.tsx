import {
    AudioModule,
    RecordingPresets,
    setAudioModeAsync,
    useAudioPlayer,
    useAudioPlayerStatus,
    useAudioRecorder,
    useAudioRecorderState,
} from "expo-audio";
import { Image } from "expo-image";
import {
    useEffect,
    useMemo,
    useState,
} from "react";
import {
    Pressable,
    StyleSheet,
    Text,
    View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { AppHeader } from "@/shared/components/AppHeader";
import { AppIcon } from "@/shared/components/AppIcon";
import { Screen } from "@/shared/components/Screen";
import {
    colors,
    shadows,
    textStyles,
} from "@/shared/constants/theme";

const micIcon = require("../../../assets/images/live/live-e-mic.svg");
const playCircleIcon = require("../../../assets/images/live/live-e-play-circle.svg");
const pauseCircleIcon = require("../../../assets/images/live/live-e-pause-circle.svg");

const TEST_DURATION_SECONDS =
  5;

// Figma F_마이크볼륨: 5x25 막대 25개, 12px 간격
const VOLUME_BAR_COUNT =
  25;

// Figma Union 그라데이션(0~197px)이 칠해지는 앞쪽 막대 수
const GRADIENT_BAR_COUNT =
  17;

const GRADIENT_STOPS: [number, [number, number, number]][] = [
  [0, [0xff, 0xf8, 0xe9]],
  [0.3, [0xff, 0xe9, 0xb8]],
  [0.7, [0xff, 0xd4, 0x5b]],
  [1, [0xfb, 0xb1, 0x0e]],
];

const interpolateGradient = (
  t: number,
) => {
  for (
    let i = 1;
    i < GRADIENT_STOPS.length;
    i += 1
  ) {
    const [endOffset, end] =
      GRADIENT_STOPS[i];

    if (t <= endOffset) {
      const [startOffset, start] =
        GRADIENT_STOPS[i - 1];
      const ratio =
        (t - startOffset) /
        (endOffset - startOffset);
      const channel = (
        index: number,
      ) =>
        Math.round(
          start[index] +
            (end[index] -
              start[index]) *
              ratio,
        );

      return `rgb(${channel(0)}, ${channel(1)}, ${channel(2)})`;
    }
  }

  return colors.secondary500;
};

const ACTIVE_BAR_COLORS =
  Array.from({
    length: VOLUME_BAR_COUNT,
  }).map((_, index) =>
    index < GRADIENT_BAR_COUNT
      ? interpolateGradient(
          (2.5 + index * 12) / 197,
        )
      : colors.secondary500,
  );

const recorderOptions = {
  ...RecordingPresets.HIGH_QUALITY,
  isMeteringEnabled: true,
};

const formatSeconds = (
  seconds: number,
) => {
  const safeSeconds =
    Math.max(
      0,
      Math.floor(seconds),
    );

  return `${Math.floor(
    safeSeconds / 60,
  )}:${String(
    safeSeconds % 60,
  ).padStart(2, "0")}`;
};

const getVolumeLevel = (
  metering?: number,
) => {
  if (
    typeof metering !==
    "number"
  ) {
    return 0;
  }

  const normalized =
    Math.max(
      0,
      Math.min(
        1,
        (metering + 60) / 60,
      ),
    );

  return Math.round(
    normalized *
      VOLUME_BAR_COUNT,
  );
};

export function LiveMicTestScreen({
  onBack,
  onClose,
  onComplete,
}: {
  onBack: () => void;
  onClose: () => void;
  onComplete: () => void;
}) {
  const insets =
    useSafeAreaInsets();

  const player =
    useAudioPlayer(null);

  const [
    recordingUri,
    setRecordingUri,
  ] = useState<string | null>(
    null,
  );

  // 녹음이 끝나면 녹음 파일을 재생기에 연결
  const recorder =
    useAudioRecorder(
      recorderOptions,
      (status) => {
        if (
          !status.isFinished ||
          !status.url
        ) {
          return;
        }

        player.replace({
          uri: status.url,
        });
        setRecordingUri(
          status.url,
        );
      },
    );

  const recorderState =
    useAudioRecorderState(
      recorder,
      100,
    );

  const playerStatus =
    useAudioPlayerStatus(
      player,
    );

  const [
    errorMessage,
    setErrorMessage,
  ] = useState("");

  const elapsedSeconds =
    Math.min(
      TEST_DURATION_SECONDS,
      Math.floor(
        recorderState.durationMillis /
          1000,
      ),
    );

  const volumeLevel =
    useMemo(
      () =>
        recorderState.isRecording
          ? getVolumeLevel(
              recorderState.metering,
            )
          : 0,
      [
        recorderState.isRecording,
        recorderState.metering,
      ],
    );

  const isCompleted =
    !recorderState.isRecording &&
    recorderState.durationMillis >=
      TEST_DURATION_SECONDS * 1000;

  const hasRecording =
    !recorderState.isRecording &&
    recordingUri !== null;

  useEffect(() => {
    if (!isCompleted) {
      return;
    }

    void setAudioModeAsync({
      allowsRecording:
        false,
      playsInSilentMode:
        true,
    });
  }, [isCompleted]);

  useEffect(() => {
    return () => {
      const status =
        recorder.getStatus();

      if (
        status.isRecording
      ) {
        void recorder.stop();
      }

      void setAudioModeAsync({
        allowsRecording:
          false,
        playsInSilentMode:
          true,
      });
    };
  }, [recorder]);

  const startTest =
    async () => {
      try {
        setErrorMessage("");

        if (playerStatus.playing) {
          player.pause();
        }

        const permission =
          await AudioModule.requestRecordingPermissionsAsync();

        if (
          !permission.granted
        ) {
          setErrorMessage(
            "마이크 권한을 허용해야 테스트할 수 있어요.",
          );
          return;
        }

        await setAudioModeAsync(
          {
            allowsRecording:
              true,
            playsInSilentMode:
              true,
          },
        );

        await recorder.prepareToRecordAsync();

        recorder.record({
          forDuration:
            TEST_DURATION_SECONDS,
        });
      } catch {
        setErrorMessage(
          "마이크 테스트를 시작하지 못했어요.",
        );

        await setAudioModeAsync(
          {
            allowsRecording:
              false,
            playsInSilentMode:
              true,
          },
        ).catch(
          () => {},
        );
      }
    };

  const stopTest =
    async () => {
      try {
        if (
          recorderState.isRecording
        ) {
          await recorder.stop();
        }
      } finally {
        await setAudioModeAsync(
          {
            allowsRecording:
              false,
            playsInSilentMode:
              true,
          },
        ).catch(
          () => {},
        );
      }
    };

  const toggleTest =
    async () => {
      if (
        recorderState.isRecording
      ) {
        await stopTest();
        return;
      }

      await startTest();
    };

  const togglePlayback =
    async () => {
      if (!hasRecording) {
        return;
      }

      if (playerStatus.playing) {
        player.pause();
        return;
      }

      if (
        playerStatus.duration > 0 &&
        playerStatus.currentTime >=
          playerStatus.duration - 0.05
      ) {
        await player.seekTo(0);
      }

      player.play();
    };

  const leaveScreen =
    async (
      callback: () => void,
    ) => {
      if (playerStatus.playing) {
        player.pause();
      }

      await stopTest();
      callback();
    };

  const playbackDuration =
    playerStatus.duration > 0
      ? playerStatus.duration
      : TEST_DURATION_SECONDS;

  const playbackProgress =
    Math.max(
      0,
      Math.min(
        1,
        playerStatus.currentTime /
          playbackDuration,
      ),
    );

  const timerSeconds =
    recorderState.isRecording
      ? elapsedSeconds
      : TEST_DURATION_SECONDS;

  const rightContent = (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="닫기"
      hitSlop={12}
      onPress={() =>
        void leaveScreen(
          onClose,
        )
      }
    >
      <AppIcon
        name="closeHeader"
        size={24}
      />
    </Pressable>
  );

  return (
    <Screen
      scroll={false}
      edges={["top"]}
      contentStyle={
        styles.container
      }
    >
      <AppHeader
        title="마이크 테스트"
        showBack
        style={styles.header}
        rightContent={
          rightContent
        }
        onBack={() =>
          void leaveScreen(
            onBack,
          )
        }
      />

      <View
        style={[
          styles.content,
          {
            paddingBottom:
              insets.bottom + 46,
          },
        ]}
      >
        <View
          style={
            styles.descriptionWrap
          }
        >
          <Text
            style={
              styles.title
            }
          >
            마이크 볼륨을 테스트해 보세요
          </Text>

          <Text
            style={
              styles.description
            }
          >
            말하기 버튼을 누르고,{"\n"}
            아래 레벨이 움직이는지 확인해 주세요
          </Text>
        </View>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={
            recorderState.isRecording
              ? "마이크 테스트 멈춤"
              : "마이크 테스트 시작"
          }
          style={
            styles.micButton
          }
          onPress={() =>
            void toggleTest()
          }
        >
          <Image
            source={micIcon}
            style={styles.micIcon}
            contentFit="contain"
          />
        </Pressable>

        <Text
          style={
            styles.timer
          }
        >
          {formatSeconds(
            timerSeconds,
          )}
        </Text>

        <View
          style={
            styles.meterCard
          }
        >
          <View
            style={
              styles.meterBars
            }
          >
            {ACTIVE_BAR_COLORS.map(
              (activeColor, index) => (
                <View
                  key={index}
                  style={[
                    styles.meterBar,
                    {
                      backgroundColor:
                        index <
                        volumeLevel
                          ? activeColor
                          : colors.neutral300,
                    },
                  ]}
                />
              ),
            )}
          </View>

          <View
            style={
              styles.meterLabels
            }
          >
            <Text
              style={
                styles.meterLabel
              }
            >
              너무 작아요
            </Text>
            <Text
              style={[
                styles.meterLabel,
                styles.meterLabelActive,
              ]}
            >
              적정
            </Text>
            <Text
              style={
                styles.meterLabel
              }
            >
              너무 커요
            </Text>
          </View>
        </View>

        {hasRecording ? (
          <View
            style={
              styles.playbackCard
            }
          >
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={
                playerStatus.playing
                  ? "녹음 일시정지"
                  : "녹음 듣기"
              }
              hitSlop={8}
              onPress={() =>
                void togglePlayback()
              }
            >
              <Image
                source={
                  playerStatus.playing
                    ? pauseCircleIcon
                    : playCircleIcon
                }
                style={
                  styles.playIcon
                }
                contentFit="contain"
              />
            </Pressable>

            <Text
              style={
                styles.playbackTime
              }
            >
              {formatSeconds(
                playerStatus.currentTime,
              )}{" "}
              /{" "}
              {formatSeconds(
                playbackDuration,
              )}
            </Text>

            <View
              style={
                styles.sliderTrack
              }
            >
              <View
                style={[
                  styles.sliderFill,
                  {
                    width: `${playbackProgress * 100}%`,
                  },
                ]}
              />
            </View>
          </View>
        ) : null}

        {errorMessage ? (
          <Text
            style={
              styles.error
            }
          >
            {errorMessage}
          </Text>
        ) : null}

        <Pressable
          accessibilityRole="button"
          accessibilityState={{
            disabled:
              !hasRecording,
          }}
          disabled={
            !hasRecording
          }
          style={[
            styles.completeButton,
            !hasRecording &&
              styles.completeButtonDisabled,
          ]}
          onPress={() =>
            void leaveScreen(
              onComplete,
            )
          }
        >
          <Text
            style={[
              styles.completeText,
              !hasRecording &&
                styles.completeTextDisabled,
            ]}
          >
            테스트 완료
          </Text>
        </Pressable>
      </View>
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

    header: {
      paddingLeft: 15,
      paddingRight: 20,
    },

    content: {
      flex: 1,
      alignItems: "center",
      paddingHorizontal: 20,
      // Figma: App bar 하단 ~ Heading 상단 32px
      paddingTop: 32,
    },

    descriptionWrap: {
      alignItems: "center",
      gap: 8,
    },

    title: {
      ...textStyles.label1,
      color: "#000000",
      textAlign: "center",
    },

    description: {
      ...textStyles.caption2,
      color:
        colors.neutral600,
      textAlign: "center",
    },

    micButton: {
      width: 135,
      height: 135,
      alignItems: "center",
      justifyContent: "center",
      borderRadius: 67.5,
      backgroundColor:
        colors.secondary0,
      boxShadow:
        "0px 0px 35px rgba(252, 193, 63, 0.8)",
      marginTop: 55,
    },

    micIcon: {
      width: 77,
      height: 77,
    },

    timer: {
      ...textStyles.body4,
      color:
        colors.secondary500,
      marginTop: 24,
    },

    meterCard: {
      ...shadows.card,
      width: "100%",
      maxWidth: 330,
      minHeight: 90,
      justifyContent: "center",
      gap: 12,
      borderRadius: 12,
      backgroundColor:
        colors.white,
      marginTop: 24,
      paddingHorizontal: 18,
      paddingVertical: 20,
    },

    meterBars: {
      height: 25,
      flexDirection: "row",
      justifyContent: "space-between",
    },

    meterBar: {
      width: 5,
      height: 25,
      borderRadius: 2.5,
    },

    meterLabels: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
    },

    meterLabel: {
      ...textStyles.body4,
      color:
        colors.neutral600,
    },

    meterLabelActive: {
      color:
        colors.secondary500,
    },

    playbackCard: {
      width: "100%",
      maxWidth: 330,
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
      borderRadius: 12,
      backgroundColor:
        colors.secondary0,
      marginTop: 24,
      paddingHorizontal: 18,
      paddingVertical: 22,
    },

    playIcon: {
      width: 24,
      height: 24,
    },

    playbackTime: {
      ...textStyles.body4,
      color:
        colors.secondary500,
    },

    sliderTrack: {
      flex: 1,
      height: 4,
      overflow: "hidden",
      borderRadius: 2,
      backgroundColor:
        colors.neutral400,
    },

    sliderFill: {
      height: "100%",
      borderRadius: 2,
      backgroundColor:
        colors.secondary500,
    },

    error: {
      ...textStyles.caption2,
      color:
        colors.error,
      marginTop: 16,
      textAlign: "center",
    },

    completeButton: {
      width: "100%",
      height: 52,
      alignItems: "center",
      justifyContent: "center",
      borderRadius: 12,
      backgroundColor:
        colors.secondary500,
      marginTop: "auto",
    },

    completeButtonDisabled: {
      backgroundColor:
        colors.neutral300,
    },

    completeText: {
      ...textStyles.label1,
      color:
        colors.white,
    },

    completeTextDisabled: {
      color:
        colors.neutral600,
    },
  });
