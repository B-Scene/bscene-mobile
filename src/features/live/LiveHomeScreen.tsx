import { useQuery } from "@tanstack/react-query";
import { Image } from "expo-image";
import { router } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";

import { getReplayList } from "@/api/live/live";
import { BandLiveStartCard } from "@/features/live/BandLiveStartCard";
import {
  FanLiveNowCard,
  FanScheduledCard,
  formatReplayDuration,
  formatScheduledAt,
} from "@/features/live/LiveCards";
import {
  findReplayDurations,
  replaySeconds,
  withReplayDurations,
} from "@/features/live/liveRoomRules";
import { liveDesignPreviewHome } from "@/features/live/liveDesignPreview";
import {
  useLiveHomeQuery,
  useToggleLiveAlarmMutation,
} from "@/hooks/api/live/useLive";
import { usePullToRefresh } from "@/hooks/usePullToRefresh";
import { MarqueeText } from "@/shared/components/MarqueeText";
import { ApiSkeleton } from "@/shared/components/ApiSkeleton";
import { AppHeader } from "@/shared/components/AppHeader";
import { AppIcon } from "@/shared/components/AppIcon";
import { ProfileImage } from "@/shared/components/ProfileImage";
import { Screen } from "@/shared/components/Screen";
import { TabHeader } from "@/shared/components/TabHeader";
import { colors, shadows, textStyles } from "@/shared/constants/theme";
import { useDesignPreviewStore } from "@/stores/useDesignPreviewStore";
import type {
  LiveNowItem,
  LiveReplayItem,
  ScheduledLiveItem,
} from "@/types/live/live";

type LiveMode = "fan" | "band";

type LiveHomeScreenProps = {
  mode: LiveMode;
};

type BandLiveListKind = "now" | "scheduled";

export function LiveHomeScreen({ mode }: LiveHomeScreenProps) {
  const designPreviewEnabled = useDesignPreviewStore((state) => state.enabled);
  const isDesignPreview = __DEV__ && designPreviewEnabled;
  const query = useLiveHomeQuery(!isDesignPreview);
  const data = isDesignPreview ? liveDesignPreviewHome : query.data;
  const pullToRefresh = usePullToRefresh([query]);

  // 홈 응답에는 길이가 없다. 상세 조회는 조회수를 올리므로 목록에서 필요한 항목만 찾는다.
  const missingIds =
    data?.replays
      .filter((item) => !replaySeconds(item))
      .map((item) => item.liveId) ?? [];
  const durations = useQuery({
    queryKey: ["live", "replays", "homeDurations", missingIds],
    enabled: mode === "fan" && !isDesignPreview && missingIds.length > 0,
    queryFn: ({ signal }) => findReplayDurations(
      missingIds,
      (cursor) => getReplayList({ filter: "all", sort: "LATEST", size: 15, cursor }),
      signal,
    ),
    staleTime: 60_000,
    retry: false,
  });

  if (mode === "band") {
    return (
      <BandLiveHome
        data={data}
        isLoading={!isDesignPreview && query.isLoading}
        isError={!isDesignPreview && (query.isError || !data)}
        onRetry={() => void query.refetch()}
        refreshing={pullToRefresh.refreshing}
        onRefresh={() => void pullToRefresh.onRefresh()}
      />
    );
  }

  return (
    <FanLiveHome
      data={
        data && {
          ...data,
          replays: withReplayDurations(data.replays, durations.data),
        }
      }
      isLoading={!isDesignPreview && query.isLoading}
      isError={!isDesignPreview && (query.isError || !data)}
      onRetry={() => void query.refetch()}
      refreshing={pullToRefresh.refreshing}
      onRefresh={() => void pullToRefresh.onRefresh()}
    />
  );
}

function BandLiveHome({
  data,
  isLoading,
  isError,
  onRetry,
  refreshing,
  onRefresh,
}: {
  data: ReturnType<typeof useLiveHomeQuery>["data"];
  isLoading: boolean;
  isError: boolean;
  onRetry: () => void;
  refreshing: boolean;
  onRefresh: () => void;
}) {
  const now = useScheduledLiveNow();

  const handleScheduledAction = (live: ScheduledLiveItem) => {
    if (isScheduledLiveStartable(live.scheduledAt, now)) {
      router.push(
        `/band/live/room/${live.liveId}` as Parameters<typeof router.push>[0],
      );
      return;
    }

    router.push(
      `/band/live/create?reservationLiveId=${live.liveId}` as Parameters<
        typeof router.push
      >[0],
    );
  };

  return (
    <Screen
      edges={["top"]}
      contentStyle={styles.bandContainer}
      header={<TabHeader title="라이브" />}
      refreshing={refreshing}
      onRefresh={onRefresh}
    >

      <View style={styles.bandContent}>
        <BandLiveStartCard />

        {isLoading ? (
          <ApiSkeleton label="라이브를 불러오는 중이에요." />
        ) : null}

        {!isLoading && isError ? (
          <View style={styles.bandStateCard}>
            <Text style={styles.bandStateCardText}>
              라이브 정보를 불러오지 못했어요.
            </Text>
            <Pressable
              accessibilityRole="button"
              style={styles.retryButton}
              onPress={onRetry}
            >
              <Text style={styles.retryButtonText}>다시 불러오기</Text>
            </Pressable>
          </View>
        ) : null}

        {!isLoading && !isError && data ? (
          <>
            <View style={styles.bandSection}>
              <BandSectionHeader
                title="진행 중인 라이브"
                onMorePress={() =>
                  router.push(
                    "/band/live/now" as Parameters<typeof router.push>[0],
                  )
                }
              />
              <View style={styles.bandCardList}>
                {data.liveNow.length > 0 ? (
                  data.liveNow.map((live) => (
                    <BandLiveNowCard key={live.liveId} live={live} />
                  ))
                ) : (
                  <Text style={styles.bandEmptyText}>
                    진행 중인 라이브가 없어요.
                  </Text>
                )}
              </View>
            </View>

            <View style={styles.bandSection}>
              <BandSectionHeader
                title="예정된 라이브"
                onMorePress={() =>
                  router.push(
                    "/band/live/scheduled" as Parameters<typeof router.push>[0],
                  )
                }
              />
              <View style={styles.bandCardList}>
                {data.scheduled.length > 0 ? (
                  data.scheduled.map((live) => (
                    <BandScheduledLiveCard
                      key={live.liveId}
                      live={live}
                      actionLabel={
                        isScheduledLiveStartable(live.scheduledAt, now)
                          ? "라이브 시작"
                          : "수정"
                      }
                      onAction={() => handleScheduledAction(live)}
                    />
                  ))
                ) : (
                  <Text style={styles.bandEmptyText}>
                    예정된 라이브가 없어요.
                  </Text>
                )}
              </View>
            </View>
          </>
        ) : null}
      </View>
    </Screen>
  );
}

export function BandLiveListScreen({ kind }: { kind: BandLiveListKind }) {
  const query = useLiveHomeQuery();
  const now = useScheduledLiveNow();

  const title = kind === "now" ? "진행 중인 라이브" : "예정된 라이브";

  const items = useMemo(() => {
    if (!query.data) {
      return [];
    }

    return kind === "now" ? query.data.liveNow : query.data.scheduled;
  }, [kind, query.data]);

  const handleScheduledAction = (live: ScheduledLiveItem) => {
    if (isScheduledLiveStartable(live.scheduledAt, now)) {
      router.push(
        `/band/live/room/${live.liveId}` as Parameters<typeof router.push>[0],
      );
      return;
    }

    router.push(
      `/band/live/create?reservationLiveId=${live.liveId}` as Parameters<
        typeof router.push
      >[0],
    );
  };

  return (
    <Screen contentStyle={styles.bandListContainer}>
      <AppHeader title={title} style={styles.bandListHeader} />

      {query.isLoading ? (
        <ApiSkeleton label="라이브 목록을 불러오는 중이에요." />
      ) : null}

      {!query.isLoading && query.isError ? (
        <View style={styles.listMessageBox}>
          <Text style={styles.listMessageText}>
            라이브 목록을 불러오지 못했어요.
          </Text>
          <Pressable
            accessibilityRole="button"
            style={styles.retryButton}
            onPress={() => void query.refetch()}
          >
            <Text style={styles.retryButtonText}>다시 불러오기</Text>
          </Pressable>
        </View>
      ) : null}

      {!query.isLoading && !query.isError ? (
        <View style={styles.bandListContent}>
          {items.length > 0 ? (
            items.map((live) =>
              kind === "now" ? (
                <BandLiveNowCard
                  key={(live as LiveNowItem).liveId}
                  live={live as LiveNowItem}
                />
              ) : (
                <BandScheduledLiveCard
                  key={(live as ScheduledLiveItem).liveId}
                  live={live as ScheduledLiveItem}
                  actionLabel={
                    isScheduledLiveStartable(
                      (live as ScheduledLiveItem).scheduledAt,
                      now,
                    )
                      ? "라이브 시작"
                      : "수정"
                  }
                  onAction={() =>
                    handleScheduledAction(live as ScheduledLiveItem)
                  }
                />
              ),
            )
          ) : (
            <Text style={styles.listMessage}>
              {kind === "now"
                ? "현재 진행 중인 라이브가 없어요."
                : "예정된 라이브가 없어요."}
            </Text>
          )}
        </View>
      ) : null}
    </Screen>
  );
}

function FanLiveHome({
  data,
  isLoading,
  isError,
  onRetry,
  refreshing,
  onRefresh,
}: {
  data: ReturnType<typeof useLiveHomeQuery>["data"];
  isLoading: boolean;
  isError: boolean;
  onRetry: () => void;
  refreshing: boolean;
  onRefresh: () => void;
}) {
  const toggleAlarmMutation = useToggleLiveAlarmMutation();
  const [notificationOverrides, setNotificationOverrides] = useState<
    Record<number, boolean>
  >({});

  const toggleNotification = async (live: ScheduledLiveItem) => {
    if (toggleAlarmMutation.isPending) {
      return;
    }

    const previousValue =
      notificationOverrides[live.liveId] ??
      live.isAlarmSet ??
      live.alarmSet ??
      live.notificationEnabled ??
      false;

    setNotificationOverrides((current) => ({
      ...current,
      [live.liveId]: !previousValue,
    }));

    try {
      const result = await toggleAlarmMutation.mutateAsync(live.liveId);

      setNotificationOverrides((current) => ({
        ...current,
        [live.liveId]: result.alarmSet,
      }));
    } catch {
      setNotificationOverrides((current) => ({
        ...current,
        [live.liveId]: previousValue,
      }));

      Alert.alert("라이브 알림", "라이브 알림을 변경하지 못했어요.");
    }
  };

  return (
    <Screen
      edges={["top"]}
      contentStyle={styles.fanContainer}
      header={<TabHeader title="라이브" />}
      refreshing={refreshing}
      onRefresh={onRefresh}
    >

      {isLoading ? (
        <ApiSkeleton label="라이브를 불러오는 중이에요." />
      ) : isError || !data ? (
        <View style={styles.fanErrorCard}>
          <Text style={styles.bandStateCardText}>
            라이브 정보를 불러오지 못했어요.
          </Text>
          <Pressable
            accessibilityRole="button"
            style={styles.fanRetryButton}
            onPress={onRetry}
          >
            <Text style={styles.retryButtonText}>다시 불러오기</Text>
          </Pressable>
        </View>
      ) : (
        <View style={styles.fanContent}>
          <View style={styles.fanFirstSection}>
            <FanSectionHeader
              title="진행 중인 라이브"
              onMorePress={() =>
                router.push(
                  "/fan/live/now" as Parameters<typeof router.push>[0],
                )
              }
            />

            <View style={styles.fanCardList}>
              {data.liveNow.length === 0 ? (
                <Text style={styles.fanEmpty}>진행 중인 라이브가 없어요.</Text>
              ) : (
                data.liveNow.map((live) => (
                  <FanLiveNowCard
                    key={live.liveId}
                    live={live}
                    listenerLabel={`${(
                      live.viewerCount ??
                      live.viewCount ??
                      0
                    ).toLocaleString()}명 청취 중`}
                  />
                ))
              )}
            </View>
          </View>

          <View style={styles.fanSection}>
            <FanSectionHeader
              title="다시보기"
              onMorePress={() =>
                router.push(
                  "/fan/live/replays" as Parameters<typeof router.push>[0],
                )
              }
            />

            {data.replays.length > 0 ? (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                style={styles.replayScroll}
                contentContainerStyle={styles.replayRow}
              >
                {data.replays.map((replay) => (
                  <ReplayPreviewCard key={replay.liveId} replay={replay} />
                ))}
              </ScrollView>
            ) : (
              <Text style={styles.fanEmpty}>다시보기가 없어요.</Text>
            )}
          </View>

          <View style={styles.fanSection}>
            <FanSectionHeader
              title="예정된 라이브"
              onMorePress={() =>
                router.push(
                  "/fan/live/scheduled" as Parameters<typeof router.push>[0],
                )
              }
            />

            <View style={styles.fanCardList}>
              {data.scheduled.length === 0 ? (
                <Text style={styles.fanEmpty}>예정된 라이브가 없어요.</Text>
              ) : (
                data.scheduled.map((live) => {
                  const notified =
                    notificationOverrides[live.liveId] ??
                    live.isAlarmSet ??
                    live.alarmSet ??
                    live.notificationEnabled ??
                    false;

                  return (
                    <FanScheduledCard
                      key={live.liveId}
                      live={live}
                      notified={notified}
                      disabled={toggleAlarmMutation.isPending}
                      onToggleNotification={() => void toggleNotification(live)}
                    />
                  );
                })
              )}
            </View>
          </View>
        </View>
      )}
    </Screen>
  );
}

function BandSectionHeader({
  title,
  onMorePress,
}: {
  title: string;
  onMorePress?: () => void;
}) {
  return (
    <View style={styles.sectionHeader}>
      <Text style={styles.bandSectionTitle}>{title}</Text>

      <Pressable
        style={({ pressed }) => [styles.moreButton, pressed && styles.pressed]}
        accessibilityRole="button"
        onPress={onMorePress}
      >
        <Text style={styles.moreText}>더보기</Text>
        <AppIcon name="moreArrow" />
      </Pressable>
    </View>
  );
}

function FanSectionHeader({
  title,
  onMorePress,
}: {
  title: string;
  onMorePress?: () => void;
}) {
  return (
    <View style={styles.fanSectionHeader}>
      <Text style={styles.fanSectionTitle}>{title}</Text>

      <Pressable
        style={styles.fanMoreButton}
        accessibilityRole="button"
        onPress={onMorePress}
      >
        <Text style={styles.fanMoreText}>더보기</Text>
        <AppIcon name="moreArrow" />
      </Pressable>
    </View>
  );
}

function BandLiveNowCard({ live }: { live: LiveNowItem }) {
  const listeners = live.viewerCount ?? live.viewCount ?? 0;

  return (
    <View style={styles.bandLiveCard}>
      <View style={styles.liveProfileGlow}>
        <ProfileImage
          imageUrl={live.bandProfileImageUrl ?? live.thumbnailImageUrl}
          size={62}
          variant="band"
        />
        <View style={styles.liveBadge}>
          <Text style={styles.liveBadgeText}>LIVE</Text>
        </View>
      </View>

      <View style={[styles.bandCardInfo, styles.bandLiveInfo]}>
        <View>
          <MarqueeText style={styles.bandCardTitle}>
            {live.isMine ? "내 라이브 진행 중" : live.bandName}
          </MarqueeText>

          <MarqueeText style={styles.bandCardSubtitle}>
            {live.title}
          </MarqueeText>
        </View>

        <View style={styles.listenerRow}>
          <View style={styles.headsetSlot}>
            <AppIcon name="headsetGold" width={12} height={13} />
          </View>
          <Text style={styles.listenerText}>{listeners}명 청취 중</Text>
        </View>
      </View>

      <Pressable
        accessibilityRole="button"
        style={({ pressed }) => [styles.enterButton, pressed && styles.pressed]}
        onPress={() =>
          router.push(
            `/band/live/room/${live.liveId}` as Parameters<
              typeof router.push
            >[0],
          )
        }
      >
        <Text style={styles.enterButtonText}>입장</Text>
      </Pressable>
    </View>
  );
}

function BandScheduledLiveCard({
  live,
  actionLabel = "수정",
  onAction,
}: {
  live: ScheduledLiveItem;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <View style={styles.bandScheduledCard}>
      <ProfileImage
        imageUrl={live.bandProfileImageUrl}
        size={62}
        variant="band"
      />

      <View style={styles.bandCardInfo}>
        <View>
          <MarqueeText style={styles.bandCardTitle}>
            {live.isMine ? "내 예정 라이브" : live.bandName}
          </MarqueeText>

          <MarqueeText style={styles.bandCardSubtitle}>
            {live.title}
          </MarqueeText>
        </View>

        <Text numberOfLines={1} style={styles.scheduleText}>
          {formatScheduledAt(live.scheduledAt)}
        </Text>
      </View>

      {live.isMine ? (
        <Pressable
          accessibilityRole="button"
          style={({ pressed }) => [
            styles.scheduledAction,
            pressed && styles.pressed,
          ]}
          onPress={onAction}
        >
          <Text style={styles.scheduledActionText}>{actionLabel}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

function ReplayPreviewCard({ replay }: { replay: LiveReplayItem }) {
  return (
    <Pressable
      accessibilityRole="button"
      style={({ pressed }) => [styles.replayCard, pressed && styles.pressed]}
      onPress={() =>
        router.push(
          `/fan/live/replays/${replay.liveId}` as Parameters<
            typeof router.push
          >[0],
        )
      }
    >
      <View style={styles.replayThumb}>
        {replay.thumbnailImageUrl ? (
          <Image
            source={{ uri: replay.thumbnailImageUrl }}
            style={styles.replayImage}
          />
        ) : (
          <View style={styles.replayFallback}>
            <AppIcon name="bandDefaultProfile" size={110} />
          </View>
        )}

        {replay.durationSeconds != null && (
          <View style={styles.replayDuration}>
            <Text numberOfLines={1} style={styles.replayDurationText}>
              {formatReplayDuration(replay.durationSeconds)}
            </Text>
          </View>
        )}
      </View>

      <View style={styles.replayInfo}>
        <MarqueeText style={styles.replayTitle}>
          {replay.title}
        </MarqueeText>

        <MarqueeText style={styles.replayBand}>
          {replay.bandName}
        </MarqueeText>

        <View style={styles.replayMetaRow}>
          <View style={styles.replayViewsSlot}>
            <Image
              source={require("../../../assets/images/live/live-a-views-10.svg")}
              style={styles.replayViewsIcon}
              contentFit="contain"
            />
          </View>
          <Text style={styles.replayMetaText}>
            {replay.viewCount.toLocaleString()}
          </Text>
        </View>
      </View>
    </Pressable>
  );
}

const KOREAN_SCHEDULE_PATTERN =
  /(?:(\d{4})[.\-/년]\s*)?(\d{1,2})[.\-/월]\s*(\d{1,2})(?:[.\-/일])?(?:\s*\([^)]*\))?\s*(오전|오후|AM|PM)?\s*(\d{1,2}):(\d{2})/i;

function parseScheduledAtTime(value: string) {
  const trimmedValue = value.trim();

  if (!trimmedValue) {
    return null;
  }

  const nativeDate = new Date(
    trimmedValue.includes("T") ? trimmedValue : trimmedValue.replace(" ", "T"),
  );

  if (!Number.isNaN(nativeDate.getTime())) {
    return nativeDate.getTime();
  }

  const matched = trimmedValue.match(KOREAN_SCHEDULE_PATTERN);

  if (!matched) {
    return null;
  }

  const [, yearValue, monthValue, dayValue, meridiem, hourValue, minuteValue] =
    matched;

  const year = yearValue ? Number(yearValue) : new Date().getFullYear();

  const month = Number(monthValue);
  const day = Number(dayValue);
  let hour = Number(hourValue);
  const minute = Number(minuteValue);
  const normalizedMeridiem = meridiem?.toUpperCase();

  if (
    (normalizedMeridiem === "오후" || normalizedMeridiem === "PM") &&
    hour < 12
  ) {
    hour += 12;
  }

  if (
    (normalizedMeridiem === "오전" || normalizedMeridiem === "AM") &&
    hour === 12
  ) {
    hour = 0;
  }

  const parsedDate = new Date(year, month - 1, day, hour, minute);

  return Number.isNaN(parsedDate.getTime()) ? null : parsedDate.getTime();
}

function isScheduledLiveStartable(scheduledAt: string, now: number) {
  const scheduledTime = parseScheduledAtTime(scheduledAt);

  return scheduledTime !== null && scheduledTime <= now;
}

function useScheduledLiveNow() {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);

    return () => clearInterval(timer);
  }, []);

  return now;
}

const styles = StyleSheet.create({
  bandContainer: {
    paddingHorizontal: 0,
    paddingVertical: 0,
    paddingBottom: 24,
    backgroundColor: colors.white,
  },

  bandListContainer: {
    paddingHorizontal: 0,
    paddingVertical: 0,
    paddingBottom: 32,
    backgroundColor: colors.white,
  },


  bandListHeader: {
    paddingHorizontal: 20,
  },


  bandContent: {
    paddingHorizontal: 20,
  },

  bandSection: {
    marginTop: 32,
  },

  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },

  bandSectionTitle: {
    ...textStyles.label1,
    color: colors.neutral900,
    lineHeight: 24,
  },

  moreButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
  },

  moreText: {
    ...textStyles.body1,
    color: colors.neutral400,
  },

  bandCardList: {
    gap: 12,
    marginTop: 16,
  },

  bandListContent: {
    gap: 12,
    paddingHorizontal: 20,
    paddingTop: 20,
  },

  bandLiveCard: {
    height: 86,
    flexDirection: "row",
    alignItems: "center",
    borderRadius: 12,
    backgroundColor: colors.white,
    paddingHorizontal: 16,
    paddingVertical: 9,
    ...shadows.card,
  },

  bandScheduledCard: {
    height: 86,
    flexDirection: "row",
    alignItems: "center",
    borderRadius: 12,
    backgroundColor: colors.white,
    paddingHorizontal: 16,
    paddingVertical: 12,
    ...shadows.card,
  },

  liveProfileGlow: {
    width: 62,
    height: 62,
    flexShrink: 0,
    borderRadius: 31,
    marginBottom: 5,
    boxShadow: "0px 0px 18px 0px rgba(251, 177, 14, 0.8)",
  },

  liveBadge: {
    position: "absolute",
    left: 17.5,
    bottom: -5,
    minWidth: 32,
    height: 16,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 30,
    backgroundColor: colors.secondary500,
  },

  liveBadgeText: {
    ...textStyles.label4,
    fontSize: 11,
    lineHeight: 14,
    color: colors.white,
  },

  bandCardInfo: {
    flex: 1,
    minWidth: 0,
    gap: 5,
    marginLeft: 16,
  },

  bandLiveInfo: {
    paddingRight: 66,
  },

  bandCardTitle: {
    ...textStyles.body1,
    color: colors.neutral900,
  },

  bandCardSubtitle: {
    ...textStyles.caption2,
    color: colors.neutral700,
  },

  listenerRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },

  headsetSlot: {
    width: 16,
    height: 16,
    alignItems: "center",
    justifyContent: "center",
  },

  listenerText: {
    ...textStyles.caption2,
    color: colors.secondary300,
  },

  enterButton: {
    position: "absolute",
    right: 16,
    bottom: 9,
    width: 68,
    height: 32,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: colors.secondary500,
    borderRadius: 999,
    backgroundColor: colors.white,
  },

  enterButtonText: {
    ...textStyles.caption3,
    color: colors.secondary500,
  },

  scheduleText: {
    ...textStyles.caption2,
    color: colors.secondary400,
  },

  scheduledAction: {
    minWidth: 69,
    height: 32,
    flexShrink: 0,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 8,
    backgroundColor: "#FFF6E5",
    paddingHorizontal: 8,
  },

  scheduledActionText: {
    ...textStyles.caption3,
    color: colors.secondary500,
  },

  bandStateCard: {
    alignItems: "center",
    borderRadius: 12,
    backgroundColor: colors.secondary0,
    marginTop: 32,
    padding: 20,
  },

  bandStateCardText: {
    ...textStyles.caption2,
    color: colors.neutral700,
    textAlign: "center",
  },

  bandStateText: {
    ...textStyles.caption2,
    color: colors.neutral500,
    marginTop: 32,
    textAlign: "center",
  },

  retryButton: {
    borderRadius: 8,
    backgroundColor: colors.secondary500,
    marginTop: 12,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },

  retryButtonText: {
    ...textStyles.caption3,
    color: colors.white,
  },

  bandEmptyText: {
    ...textStyles.caption2,
    overflow: "hidden",
    borderRadius: 12,
    backgroundColor: colors.secondary0,
    color: colors.neutral500,
    paddingVertical: 24,
    textAlign: "center",
  },

  listMessage: {
    ...textStyles.caption2,
    color: colors.neutral500,
    paddingVertical: 48,
    textAlign: "center",
  },

  listMessageBox: {
    alignItems: "center",
    paddingVertical: 48,
  },

  listMessageText: {
    ...textStyles.caption2,
    color: colors.neutral500,
    textAlign: "center",
  },

  fanContainer: {
    paddingHorizontal: 0,
    paddingVertical: 0,
    paddingBottom: 24,
    backgroundColor: colors.white,
  },



  fanContent: {
    paddingHorizontal: 20,
  },

  fanLoadingText: {
    ...textStyles.caption2,
    color: colors.neutral500,
    paddingVertical: 40,
    textAlign: "center",
  },

  fanErrorCard: {
    alignItems: "center",
    borderRadius: 12,
    backgroundColor: colors.primary50,
    marginHorizontal: 20,
    marginTop: 20,
    padding: 20,
  },

  fanRetryButton: {
    borderRadius: 8,
    backgroundColor: colors.primary400,
    marginTop: 12,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },

  fanFirstSection: {
    paddingTop: 24,
  },

  fanSection: {
    marginTop: 32,
  },

  fanSectionHeader: {
    height: 24,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },

  fanSectionTitle: {
    ...textStyles.label1,
    color: colors.neutral900,
  },

  fanMoreButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
  },

  fanMoreText: {
    ...textStyles.body1,
    color: colors.neutral400,
  },

  fanCardList: {
    alignItems: "center",
    gap: 12,
    marginTop: 16,
  },

  replayScroll: {
    marginTop: 16,
    marginHorizontal: -20,
  },

  replayRow: {
    gap: 12,
    paddingHorizontal: 20,
  },

  replayCard: {
    width: 110,
    flexShrink: 0,
    gap: 8,
  },

  replayThumb: {
    width: 110,
    height: 68,
    overflow: "hidden",
    borderRadius: 12,
    backgroundColor: colors.neutral200,
  },

  replayImage: {
    width: "100%",
    height: "100%",
  },

  replayFallback: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },

  replayDuration: {
    position: "absolute",
    right: 7,
    bottom: 5,
    minWidth: 53,
    minHeight: 18,
    paddingHorizontal: 5,
    paddingVertical: 3,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
    borderRadius: 2,
    backgroundColor: colors.neutral900,
  },

  replayDurationText: {
    ...textStyles.caption3,
    fontSize: 11,
    lineHeight: 13,
    includeFontPadding: false,
    color: colors.white,
  },

  replayInfo: {
    gap: 2,
  },

  replayTitle: {
    ...textStyles.body1,
    color: colors.neutral900,
  },

  replayBand: {
    ...textStyles.caption2,
    color: colors.neutral500,
  },

  replayMetaRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },

  replayViewsSlot: {
    width: 10,
    height: 10,
    alignItems: "center",
    justifyContent: "center",
  },

  replayViewsIcon: {
    width: 8.24,
    height: 8.25,
  },

  replayMetaText: {
    ...textStyles.body5,
    color: "#737373",
  },

  fanEmpty: {
    ...textStyles.caption2,
    color: colors.neutral500,
    paddingVertical: 20,
    textAlign: "center",
  },

  pressed: {
    opacity: 0.72,
  },
});
