import { isAxiosError } from "axios";
import {
  setAudioModeAsync,
  useAudioPlaylist,
  useAudioPlaylistStatus,
} from "expo-audio";
import { router, useLocalSearchParams, type Href } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  Pressable,
  StyleSheet,
  Text,
  View,
  type GestureResponderEvent,
} from "react-native";
import Svg, {
  Circle,
  Defs,
  LinearGradient,
  Rect,
  Stop,
} from "react-native-svg";

import { getReplayPlaylist } from "@/api/live/live";
import {
  isExpectedReplayPlaylistUrl,
  locateReplayPosition,
  parseReplayPlaylist,
  toReplayAudioSources,
  type ReplayPlaylist,
} from "@/features/live/replayPlaylist";
import { liveDesignPreviewReplay } from "@/features/live/liveDesignPreview";
import { LiveWaveform } from "@/features/live/LiveWaveform";
import {
  LiveReplayGuide,
  useLiveReplayGuide,
} from "@/features/live/LiveRoomGuide";
import { useReplayPlaybackQuery } from "@/hooks/api/live/useLive";
import { AppHeader } from "@/shared/components/AppHeader";
import { AppIcon } from "@/shared/components/AppIcon";
import { AppState } from "@/shared/components/AppState";
import { ProfileImage } from "@/shared/components/ProfileImage";
import { Screen } from "@/shared/components/Screen";
import { config } from "@/shared/constants/config";
import { colors, textStyles } from "@/shared/constants/theme";
import { useDesignPreviewStore } from "@/stores/useDesignPreviewStore";

const SEEK_SECONDS = 10;
const THUMB_SIZE = 14;
// Figma 다시보기 슬라이더 그라데이션 (theme 토큰 없음)
const PROGRESS_GRADIENT = [colors.primary400, "#F77694", "#FFB5B6"] as const;

const parseId = (value?: string | string[]) => {
  const raw = Array.isArray(value) ? value[0] : value;
  const parsed = Number(raw);

  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
};

const formatTime = (totalSeconds: number) => {
  const safeSeconds = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(safeSeconds / 3600);
  const minutes = Math.floor((safeSeconds % 3600) / 60);
  const seconds = safeSeconds % 60;
  const pad = (value: number) => String(value).padStart(2, "0");

  return hours > 0
    ? `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`
    : `${pad(minutes)}:${pad(seconds)}`;
};

const goToReplayList = () => router.replace("/fan/live/replays" as Href);

// 음원 불러오기가 이 시간 안에 끝나지 않으면 실패로 안내한다.
const REPLAY_LOAD_TIMEOUT_MS = 15_000;

// GET /lives/{liveId}/replay 실패 안내 (LIVE404_3: 업로드된 세그먼트가 아직 없거나 만료)
const getReplayQueryErrorTitle = (error: unknown) => {
  const code = isAxiosError<{ code?: string }>(error)
    ? error.response?.data?.code
    : undefined;

  return code === "LIVE404_3"
    ? "다시보기를 준비 중이거나 보관 기간이 지났어요"
    : "다시보기를 불러오지 못했어요";
};

export function FanLiveReplayScreen() {
  const params = useLocalSearchParams<{ liveId?: string }>();
  const liveId = parseId(params.liveId);
  const designPreviewEnabled = useDesignPreviewStore((state) => state.enabled);
  const isDesignPreview = __DEV__ && designPreviewEnabled;
  const query = useReplayPlaybackQuery(liveId, !isDesignPreview);
  const replay = isDesignPreview ? liveDesignPreviewReplay : query.data;
  const replayPlaybackUrl = replay?.playbackUrl;
  const [manifest, setManifest] = useState<ReplayPlaylist | null>(null);
  // Each source is a standalone S3 MP4 and intentionally has no headers.
  const playlist = useAudioPlaylist({
    sources: toReplayAudioSources(manifest),
  });
  const status = useAudioPlaylistStatus(playlist);
  const [playbackError, setPlaybackError] = useState("");
  const [isFetchingPlaylist, setIsFetchingPlaylist] = useState(false);
  const [isLoadTimedOut, setIsLoadTimedOut] = useState(false);
  const [dragSeconds, setDragSeconds] = useState<number | null>(null);
  const [trackWidth, setTrackWidth] = useState(0);
  const replayGuide = useLiveReplayGuide(Boolean(replay), isDesignPreview);
  const requestInFlight = useRef(false);
  const requestController = useRef<AbortController | null>(null);
  const mounted = useRef(false);
  const pendingSeek = useRef<{ index: number; seconds: number; play: boolean } | null>(null);
  const playbackSnapshot = useRef({ seconds: 0, playing: false });
  const elapsedFromStatus = (manifest?.segments ?? [])
    .slice(0, status.currentIndex)
    .reduce((sum, segment) => sum + segment.durationSec, 0) + status.currentTime;
  useEffect(() => {
    playbackSnapshot.current = { seconds: elapsedFromStatus, playing: status.playing };
  }, [elapsedFromStatus, status.playing]);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      requestController.current?.abort();
    };
  }, []);

  const loadManifest = useCallback(async (resumeSeconds = 0, play = false) => {
    if (!replayPlaybackUrl || isDesignPreview || requestInFlight.current) return;
    requestInFlight.current = true;
    const controller = new AbortController();
    requestController.current = controller;
    setIsFetchingPlaylist(true);
    setPlaybackError("");
    setIsLoadTimedOut(false);

    try {
      if (!isExpectedReplayPlaylistUrl(replayPlaybackUrl, liveId, config.apiBaseUrl)) {
        throw new Error("다시보기 재생 주소가 올바르지 않아요.");
      }

      await setAudioModeAsync({
        allowsRecording: false,
        playsInSilentMode: true,
        interruptionMode: "doNotMix",
        shouldPlayInBackground: false,
      });
      const parsed = parseReplayPlaylist(await getReplayPlaylist(liveId, controller.signal));
      if (!mounted.current) return;
      pendingSeek.current = {
        ...locateReplayPosition(parsed.segments, resumeSeconds),
        play,
      };
      setManifest(parsed);
    } catch (error) {
      if (!mounted.current) return;
      setPlaybackError(
        error instanceof Error && !isAxiosError(error)
          ? error.message
          : "다시보기 음원을 불러오지 못했어요. 잠시 후 다시 시도해 주세요.",
      );
    } finally {
      requestInFlight.current = false;
      if (requestController.current === controller) requestController.current = null;
      if (mounted.current) setIsFetchingPlaylist(false);
    }
  }, [isDesignPreview, liveId, replayPlaybackUrl]);

  useEffect(() => {
    const timer = setTimeout(() => void loadManifest(), 0);
    return () => clearTimeout(timer);
  }, [loadManifest]);

  // The playlist's own lifecycle releases the native player on unmount.
  useEffect(() => () => playlist.pause(), [playlist]);

  useEffect(() => {
    const subscription = playlist.addListener("playlistStatusUpdate", (nativeStatus) => {
      // Android Media3 includes an error field in this event, although Expo's
      // public AudioPlaylistStatus type omits it. Never display the native
      // message: it may contain the signed S3 URL.
      const error = (nativeStatus as typeof nativeStatus & { error?: unknown }).error;
      if (!error) return;
      if (manifest && manifest.expiresAt <= Date.now() + 30_000) {
        void loadManifest(playbackSnapshot.current.seconds, playbackSnapshot.current.playing);
      } else {
        setPlaybackError("다시보기 음원을 재생하지 못했어요. 다시 불러와 주세요.");
      }
    });
    return () => subscription.remove();
  }, [loadManifest, manifest, playlist]);

  useEffect(() => {
    const target = pendingSeek.current;
    if (!manifest || !target || !status.isLoaded) return;
    if (status.currentIndex !== target.index) {
      playlist.skipTo(target.index);
      return;
    }
    pendingSeek.current = null;
    void playlist.seekTo(target.seconds).then(() => {
      if (target.play) playlist.play();
    });
  }, [manifest, playlist, status.currentIndex, status.isLoaded]);

  useEffect(() => {
    if (!manifest || isDesignPreview) return;
    const remaining = manifest.expiresAt - Date.now();
    const timer = setTimeout(() => {
      void loadManifest(playbackSnapshot.current.seconds, playbackSnapshot.current.playing);
    }, Math.max(0, remaining - 60_000));
    return () => clearTimeout(timer);
  }, [isDesignPreview, loadManifest, manifest]);

  const isReplayLoaded = Boolean(manifest) && status.isLoaded;

  useEffect(() => {
    if (!manifest || isReplayLoaded || isDesignPreview || isFetchingPlaylist) return;

    const timer = setTimeout(() => {
      setIsLoadTimedOut(true);
    }, REPLAY_LOAD_TIMEOUT_MS);

    return () => clearTimeout(timer);
  }, [isDesignPreview, isFetchingPlaylist, isReplayLoaded, manifest, playlist]);

  // 늦게라도 음원이 로드되면 시간 초과 안내는 보이지 않는다.
  const visibleError =
    playbackError ||
    (isLoadTimedOut && !isReplayLoaded
      ? "다시보기 음원을 불러오지 못했어요. 잠시 후 다시 시도해 주세요."
      : "");

  if (!isDesignPreview && query.isLoading) {
    return (
      <Screen contentStyle={styles.stateContainer}>
        <AppHeader title="다시보기" style={styles.stateHeader} />
        <AppState loading title="다시보기를 준비하는 중이에요" />
      </Screen>
    );
  }

  if (!replay || (!isDesignPreview && query.isError)) {
    return (
      <Screen contentStyle={styles.stateContainer}>
        <AppHeader
          title="다시보기"
          style={styles.stateHeader}
          onBack={goToReplayList}
        />
        <AppState
          title={
            query.isError
              ? getReplayQueryErrorTitle(query.error)
              : "다시보기를 불러오지 못했어요"
          }
          actionLabel={query.isError ? "다시 시도" : "목록으로"}
          onAction={() => {
            if (query.isError) {
              void query.refetch();
              return;
            }

            goToReplayList();
          }}
        />
      </Screen>
    );
  }

  const totalSeconds = manifest?.durationSec ?? replay.durationSec ?? replay.durationSeconds ?? 0;
  const elapsedSeconds = dragSeconds ?? elapsedFromStatus;
  const progress =
    totalSeconds > 0
      ? Math.min(1, Math.max(0, elapsedSeconds / totalSeconds))
      : 0;

  const thumbX = Math.min(
    Math.max(trackWidth * progress, THUMB_SIZE / 2),
    Math.max(trackWidth - THUMB_SIZE / 2, THUMB_SIZE / 2),
  );

  const seekTo = (seconds: number, playAfterSeek = status.playing) => {
    if (!manifest || !isReplayLoaded || playbackError) return;
    const clamped = Math.min(totalSeconds, Math.max(0, seconds));
    if (manifest.expiresAt <= Date.now() + 30_000) {
      void loadManifest(clamped, playAfterSeek);
      return;
    }
    const target = locateReplayPosition(manifest.segments, clamped);
    if (target.index === status.currentIndex) {
      void playlist.seekTo(target.seconds).then(() => {
        if (playAfterSeek) playlist.play();
      });
    } else {
      pendingSeek.current = { ...target, play: playAfterSeek };
      playlist.skipTo(target.index);
    }
  };

  const togglePlayback = async () => {
    try {
      if (status.playing) {
        playlist.pause();
        return;
      }

      if (!manifest || !isReplayLoaded || playbackError) return;
      if (manifest.expiresAt <= Date.now() + 30_000) {
        await loadManifest(elapsedFromStatus, true);
        return;
      }
      // At the end, restart at the first independent MP4 segment.
      if (status.didJustFinish || (totalSeconds > 0 && elapsedFromStatus >= totalSeconds - 0.5)) {
        seekTo(0, true);
        return;
      }
      playlist.play();
      setPlaybackError("");
    } catch {
      setPlaybackError("다시보기를 재생하지 못했어요.");
    }
  };

  const getTouchSeconds = (event: GestureResponderEvent) => {
    if (trackWidth <= 0) return 0;

    const ratio = event.nativeEvent.locationX / trackWidth;

    return Math.min(1, Math.max(0, ratio)) * totalSeconds;
  };

  return (
    <Screen contentStyle={styles.container}>
      <View style={styles.header}>
        <View style={styles.headerInfo}>
          <View style={styles.replayBadge}>
            <Text style={styles.replayBadgeText}>REPLAY</Text>
          </View>
          <Text numberOfLines={1} style={styles.headerTitle}>
            {replay.title}
          </Text>
          <View style={styles.headerListeners}>
            <AppIcon name="headsetDark" size={16} />
            <Text style={styles.headerText}>
              {replay.viewCount.toLocaleString()}명 청취
            </Text>
          </View>
        </View>

        <Pressable
          accessibilityRole="button"
          style={styles.exitButton}
          onPress={goToReplayList}
        >
          <Text style={styles.exitText}>나가기</Text>
        </Pressable>
      </View>

      {visibleError ? (
        <Pressable
          accessibilityRole="button"
          disabled={isFetchingPlaylist}
          onPress={() => void loadManifest(elapsedFromStatus, false)}
        >
          <Text style={styles.error}>{visibleError} · 다시 불러오기</Text>
        </Pressable>
      ) : isFetchingPlaylist || !isReplayLoaded ? (
        <Text style={styles.error}>다시보기 음원을 준비하는 중이에요</Text>
      ) : null}

      <View style={styles.hero}>
        <View style={styles.stage}>
          <LiveWaveform isActive={status.playing} side="left" />
          <View style={styles.profile}>
            <ProfileImage
              imageUrl={
                replay.bandProfileImageUrl ??
                replay.thumbnailImageUrl ??
                replay.thumbnailUrl ??
                replay.liveThumbnailUrl ??
                replay.liveThumbnailImageUrl ??
                replay.imageUrl
              }
              size={156}
              variant="band"
            />
          </View>
          <LiveWaveform isActive={status.playing} side="right" />
        </View>

        <View style={styles.heroText}>
          <View style={styles.bandRow}>
            <Text style={styles.bandName}>{replay.bandName}</Text>
            <AppIcon name="verifiedBadge" />
          </View>
          <Text style={styles.title}>{replay.title}</Text>
        </View>
      </View>

      <View style={styles.controls}>
        <View
          accessibilityRole="adjustable"
          accessibilityLabel="재생 위치 조절"
          style={styles.track}
          onLayout={(event) => setTrackWidth(event.nativeEvent.layout.width)}
          onStartShouldSetResponder={() => totalSeconds > 0}
          onMoveShouldSetResponder={() => totalSeconds > 0}
          onResponderGrant={(event) => setDragSeconds(getTouchSeconds(event))}
          onResponderMove={(event) => setDragSeconds(getTouchSeconds(event))}
          onResponderRelease={(event) => {
            seekTo(getTouchSeconds(event));
            setDragSeconds(null);
          }}
          onResponderTerminate={() => setDragSeconds(null)}
        >
          <View pointerEvents="none" style={styles.trackBase} />
          <Svg
            pointerEvents="none"
            width={Math.max(trackWidth, 1)}
            height={THUMB_SIZE}
            style={styles.trackFill}
          >
            <Defs>
              <LinearGradient id="replayProgress" x1="0" y1="0" x2="1" y2="0">
                <Stop offset="0" stopColor={PROGRESS_GRADIENT[0]} />
                <Stop offset="0.5" stopColor={PROGRESS_GRADIENT[1]} />
                <Stop offset="1" stopColor={PROGRESS_GRADIENT[2]} />
              </LinearGradient>
              <LinearGradient
                id="replayThumb"
                gradientUnits="userSpaceOnUse"
                x1={thumbX + THUMB_SIZE / 2}
                y1={THUMB_SIZE / 2}
                x2={thumbX - THUMB_SIZE / 2}
                y2={THUMB_SIZE / 2}
              >
                <Stop offset="0" stopColor={PROGRESS_GRADIENT[0]} />
                <Stop offset="0.5" stopColor={PROGRESS_GRADIENT[1]} />
                <Stop offset="1" stopColor={PROGRESS_GRADIENT[2]} />
              </LinearGradient>
            </Defs>
            <Rect
              y={(THUMB_SIZE - 4) / 2}
              width={trackWidth * progress}
              height={4}
              rx={2}
              fill="url(#replayProgress)"
            />
            <Circle
              cx={thumbX}
              cy={THUMB_SIZE / 2}
              r={THUMB_SIZE / 2}
              fill="url(#replayThumb)"
            />
          </Svg>
        </View>

        <View style={styles.timeRow}>
          <Text style={styles.elapsed}>{formatTime(elapsedSeconds)}</Text>
          <Text style={styles.total}>{formatTime(totalSeconds)}</Text>
        </View>

        <View style={styles.buttons}>
          <SeekButton
            direction="backward"
            onPress={() => seekTo(elapsedFromStatus - SEEK_SECONDS)}
          />

          <Pressable
            accessibilityRole="button"
            accessibilityLabel={status.playing ? "일시 정지" : "재생"}
            disabled={!isReplayLoaded || isFetchingPlaylist || Boolean(playbackError)}
            style={[styles.playButton, (!isReplayLoaded || isFetchingPlaylist || Boolean(playbackError)) && styles.disabled]}
            onPress={() => void togglePlayback()}
          >
            {status.playing ? (
              <View style={styles.pauseIcon}>
                <View style={styles.pauseBar} />
                <View style={styles.pauseBar} />
              </View>
            ) : (
              <AppIcon name="playWhite" size={32} />
            )}
          </Pressable>

          <SeekButton
            direction="forward"
            onPress={() => seekTo(elapsedFromStatus + SEEK_SECONDS)}
          />
        </View>
      </View>

      {replayGuide.open ? (
        <LiveReplayGuide onClose={replayGuide.dismiss} />
      ) : null}
    </Screen>
  );
}

function SeekButton({
  direction,
  onPress,
}: {
  direction: "backward" | "forward";
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${direction === "backward" ? "10초 전" : "10초 후"} 이동`}
      hitSlop={8}
      style={styles.seekButton}
      onPress={onPress}
    >
      <View style={styles.seekIcon}>
        <AppIcon
          name={direction === "backward" ? "moveLeft" : "moveRight"}
          width={24}
          height={27.42}
        />
      </View>
      <Text style={styles.seekLabel}>10</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  stateContainer: {
    paddingHorizontal: 0,
    paddingVertical: 0,
    backgroundColor: colors.white,
  },
  stateHeader: {
    paddingHorizontal: 15,
  },
  container: {
    paddingHorizontal: 0,
    paddingVertical: 0,
    paddingBottom: 24,
    backgroundColor: colors.white,
  },
  header: {
    height: 48,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    marginTop: 10,
    paddingLeft: 31,
    paddingRight: 20,
  },
  headerInfo: {
    flex: 1,
    minWidth: 0,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  replayBadge: {
    minWidth: 61,
    height: 22,
    flexShrink: 0,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 8,
    backgroundColor: colors.primary400,
    paddingHorizontal: 4,
    paddingVertical: 2,
  },
  replayBadgeText: {
    ...textStyles.caption3,
    color: colors.white,
  },
  headerTitle: {
    ...textStyles.caption2,
    maxWidth: 115,
    flexShrink: 1,
    color: colors.neutral900,
  },
  headerListeners: {
    flexShrink: 0,
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  headerText: {
    ...textStyles.caption2,
    color: colors.neutral900,
  },
  exitButton: {
    flexShrink: 0,
    borderRadius: 999,
    backgroundColor: colors.white,
    paddingHorizontal: 8,
    paddingVertical: 4,
    boxShadow: "0px 0px 8px 0px rgba(198, 40, 40, 0.25)",
  },
  exitText: {
    ...textStyles.caption3,
    color: colors.error,
  },
  error: {
    ...textStyles.caption3,
    overflow: "hidden",
    borderRadius: 8,
    backgroundColor: colors.primary400,
    color: colors.white,
    marginHorizontal: 20,
    marginTop: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    textAlign: "center",
  },
  hero: {
    marginTop: 114,
  },
  stage: {
    height: 160,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
  },
  profile: {
    width: 160,
    height: 160,
    flexShrink: 0,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 2,
    borderColor: colors.white,
    borderRadius: 80,
    backgroundColor: colors.white,
    boxShadow:
      "0px 0px 11px 0px rgba(252, 213, 224, 0.9), 0px 0px 12px 0px rgba(240, 69, 121, 0.45)",
  },
  heroText: {
    // Figma F_title 높이(80) 고정: 밴드명 24 + 제목 28 + 부제 18 + 간격
    minHeight: 80,
    alignItems: "center",
    gap: 5,
    marginTop: 32,
    paddingHorizontal: 20,
  },
  bandRow: {
    height: 24,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
  },
  bandName: {
    ...textStyles.label1,
    color: colors.neutral900,
  },
  title: {
    ...textStyles.h4,
    color: colors.neutral900,
    textAlign: "center",
  },
  controls: {
    marginTop: 45,
    paddingHorizontal: 20,
  },
  track: {
    height: THUMB_SIZE,
    justifyContent: "center",
  },
  trackBase: {
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.neutral300,
  },
  trackFill: {
    position: "absolute",
    left: 0,
    top: 0,
  },
  timeRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 5,
  },
  elapsed: {
    ...textStyles.body5,
    fontSize: 11,
    fontWeight: "700",
    color: colors.neutral600,
  },
  total: {
    ...textStyles.body5,
    fontSize: 11,
    fontWeight: "700",
    color: colors.neutral600,
    opacity: 0.4,
  },
  buttons: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 40,
    marginTop: 9,
  },
  seekButton: {
    width: 32,
    height: 32,
    alignItems: "center",
  },
  seekIcon: {
    position: "absolute",
    top: 1.92,
    left: 4,
  },
  seekLabel: {
    position: "absolute",
    top: 12,
    color: colors.neutral800,
    fontSize: 10,
    fontWeight: "900",
    lineHeight: 12,
  },
  playButton: {
    width: 62,
    height: 62,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 31,
    backgroundColor: colors.primary400,
  },
  disabled: {
    opacity: 0.5,
  },
  pauseIcon: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2.67,
  },
  pauseBar: {
    width: 8,
    height: 26.67,
    borderRadius: 4,
    backgroundColor: colors.white,
  },
});
