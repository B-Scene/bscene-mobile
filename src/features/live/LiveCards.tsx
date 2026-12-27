import { MarqueeText } from "@/shared/components/MarqueeText";
import { Image } from "expo-image";
import { router, type Href } from "expo-router";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { LiveAlarmBellIcon } from "@/features/live/icons/LiveAlarmBellIcon";
import { ProfileImage } from "@/shared/components/ProfileImage";
import { colors, shadows, textStyles } from "@/shared/constants/theme";
import type { LiveNowItem, ScheduledLiveItem } from "@/types/live/live";

const WEEKDAY_LABELS = ["일", "월", "화", "수", "목", "금", "토"];

export const formatScheduledAt = (value: string) => {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return value;

  const hours = date.getHours();
  const meridiem = hours < 12 ? "오전" : "오후";
  const displayHour = hours % 12 === 0 ? 12 : hours % 12;
  const minutes = String(date.getMinutes()).padStart(2, "0");

  return `${date.getMonth() + 1}.${date.getDate()}. (${
    WEEKDAY_LABELS[date.getDay()]
  }) ${meridiem} ${displayHour}:${minutes}`;
};

export const formatReplayDuration = (totalSeconds?: number) => {
  if (totalSeconds === undefined) return "00:00:00";

  const safeSeconds = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(safeSeconds / 3600);
  const minutes = Math.floor((safeSeconds % 3600) / 60);
  const seconds = safeSeconds % 60;

  return [hours, minutes, seconds]
    .map((value) => String(value).padStart(2, "0"))
    .join(":");
};

export function FanLiveNowCard({
  live,
  listenerLabel,
}: {
  live: LiveNowItem;
  listenerLabel: string;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      style={styles.card}
      onPress={() => router.push(`/fan/live/room/${live.liveId}` as Href)}
    >
      <View style={styles.profileGlow}>
        <ProfileImage
          imageUrl={live.bandProfileImageUrl ?? live.thumbnailImageUrl}
          size={62}
          variant="band"
        />
        <View style={styles.liveBadge}>
          <Text style={styles.liveBadgeText}>LIVE</Text>
        </View>
      </View>

      <View style={styles.liveInfo}>
        <View>
          <MarqueeText style={styles.title}>
            {live.title}
          </MarqueeText>
          <MarqueeText style={styles.bandName}>
            {live.bandName}
          </MarqueeText>
        </View>
        <View style={styles.listenerRow}>
          <Image
            source={require("../../../assets/images/live/live-a-headset-pink.svg")}
            style={styles.headsetIcon}
            contentFit="contain"
          />
          <Text numberOfLines={1} style={styles.listenerText}>
            {listenerLabel}
          </Text>
        </View>
      </View>

      <View style={styles.enterButton}>
        <Text style={styles.enterText}>입장</Text>
      </View>
    </Pressable>
  );
}

export function FanScheduledCard({
  live,
  notified,
  disabled,
  showNotification = true,
  onToggleNotification,
}: {
  live: ScheduledLiveItem;
  notified: boolean;
  disabled: boolean;
  showNotification?: boolean;
  onToggleNotification: () => void;
}) {
  return (
    <View style={[styles.card, styles.scheduledCard]}>
      <ProfileImage
        imageUrl={live.bandProfileImageUrl ?? live.thumbnailImageUrl}
        size={62}
        variant="band"
      />

      <View style={styles.scheduledInfo}>
        <View>
          <MarqueeText style={styles.title}>
            {live.title}
          </MarqueeText>
          <MarqueeText style={styles.scheduledBand}>
            {live.bandName}
          </MarqueeText>
        </View>
        <Text numberOfLines={1} style={styles.scheduledAt}>
          {formatScheduledAt(live.scheduledAt)}
        </Text>
      </View>

      {showNotification ? (
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ disabled, selected: notified }}
          disabled={disabled}
          style={[
            styles.alarmButton,
            notified ? styles.alarmSoft : styles.alarmOutline,
            disabled && styles.alarmDisabled,
          ]}
          onPress={onToggleNotification}
        >
          <View style={styles.bellSlot}>
            <LiveAlarmBellIcon active={notified} />
          </View>
          <Text style={styles.alarmText}>
            {notified ? "알림 받는 중" : "알림 받기"}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    width: "100%",
    height: 86,
    flexDirection: "row",
    alignItems: "center",
    borderRadius: 12,
    backgroundColor: colors.white,
    paddingHorizontal: 16,
    paddingVertical: 9,
    ...shadows.card,
  },
  scheduledCard: {
    gap: 16,
    paddingVertical: 12,
  },
  profileGlow: {
    width: 62,
    height: 62,
    flexShrink: 0,
    borderRadius: 31,
    marginBottom: 5,
    boxShadow: "0px 0px 18px 0px rgba(240, 69, 121, 0.8)",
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
    backgroundColor: colors.primary400,
  },
  liveBadgeText: {
    ...textStyles.label4,
    fontSize: 11,
    lineHeight: 14,
    color: colors.white,
  },
  liveInfo: {
    flex: 1,
    minWidth: 0,
    gap: 5,
    marginLeft: 16,
    paddingRight: 66,
  },
  title: {
    ...textStyles.body1,
    color: colors.neutral900,
  },
  bandName: {
    ...textStyles.caption2,
    color: colors.neutral700,
  },
  listenerRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  headsetIcon: {
    width: 16,
    height: 16,
  },
  listenerText: {
    ...textStyles.caption2,
    flexShrink: 1,
    color: colors.primary300,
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
    borderColor: colors.primary400,
    borderRadius: 100,
    backgroundColor: colors.white,
  },
  enterText: {
    ...textStyles.caption3,
    color: colors.primary400,
  },
  scheduledInfo: {
    flex: 1,
    minWidth: 0,
    gap: 5,
  },
  scheduledBand: {
    ...textStyles.caption2,
    color: colors.neutral700,
  },
  scheduledAt: {
    ...textStyles.caption2,
    color: colors.primary300,
  },
  alarmButton: {
    width: 81,
    height: 32,
    flexShrink: 0,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
    borderWidth: 1,
    borderRadius: 100,
    paddingHorizontal: 8,
  },
  alarmSoft: {
    width: 93,
    borderColor: "transparent",
    backgroundColor: colors.primary50,
  },
  alarmOutline: {
    borderColor: colors.primary400,
    backgroundColor: colors.white,
  },
  alarmDisabled: {
    opacity: 0.6,
  },
  bellSlot: {
    width: 10,
    height: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  alarmText: {
    ...textStyles.caption3,
    color: colors.primary400,
  },
});
