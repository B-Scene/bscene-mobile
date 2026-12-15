import { Image } from "expo-image";
import { useState } from "react";
import {
  Alert,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";

import { BottomNavigation } from "@/features/navigation/BottomNavigation";
import {
  useLiveSummaryQuery,
  useRequestLiveReplayMutation,
} from "@/hooks/api/live/useLive";
import { ConfirmModal } from "@/shared/components/ConfirmModal";
import { Screen } from "@/shared/components/Screen";
import { colors, textStyles } from "@/shared/constants/theme";

export type LiveEndSummary = {
  title: string;
  durationSec: number | null;
  /** 누적 청취자 수. 서버 요약(GET /lives/{id}/summary)을 받기 전에는 null 이라 행을 숨긴다. */
  totalListeners: number | null;
};

const parseServerDate = (value?: string | null) => {
  if (!value) return NaN;

  return new Date(
    value.includes("T") ? value : value.replace(" ", "T"),
  ).getTime();
};

export const getLiveDurationSec = (
  startedAt?: string | null,
  endedAt?: string | null,
) => {
  const start = parseServerDate(startedAt);
  const parsedEnd = parseServerDate(endedAt);
  const end = Number.isNaN(parsedEnd) ? Date.now() : parsedEnd;

  if (Number.isNaN(start) || end < start) return null;

  return Math.floor((end - start) / 1000);
};

const formatDuration = (seconds: number) => {
  const pad = (value: number) => String(value).padStart(2, "0");

  return [
    Math.floor(seconds / 3600),
    Math.floor((seconds % 3600) / 60),
    seconds % 60,
  ]
    .map(pad)
    .join(" : ");
};

function SummaryRow({
  label,
  value,
}: {
  label: string;
  value: string;
}) {
  return (
    <View style={styles.row}>
      <Text style={styles.rowLabel}>{label}</Text>
      <Text numberOfLines={1} style={styles.rowValue}>
        {value}
      </Text>
    </View>
  );
}

export function LiveEndResult({
  liveId,
  summary: localSummary,
  onGoLiveTab,
}: {
  liveId: number | null;
  summary: LiveEndSummary;
  onGoLiveTab: () => void;
}) {
  const [isReplayConfirmOpen, setIsReplayConfirmOpen] = useState(false);
  const { data: serverSummary } = useLiveSummaryQuery(liveId);
  const replayMutation = useRequestLiveReplayMutation();

  const summary: LiveEndSummary = serverSummary
    ? {
        title: serverSummary.title || localSummary.title,
        durationSec: serverSummary.durationSec,
        totalListeners: serverSummary.closedViewerCount,
      }
    : localSummary;

  const handleReplayConfirm = async () => {
    setIsReplayConfirmOpen(false);

    if (liveId === null) {
      Alert.alert(
        "다시보기 허용",
        "라이브 정보를 찾을 수 없어 다시보기를 요청할 수 없어요.",
      );
      return;
    }

    try {
      await replayMutation.mutateAsync(liveId);
      Alert.alert("다시보기 허용", "다시보기 저장 요청이 접수되었어요.");
    } catch {
      Alert.alert("다시보기 허용", "다시보기 요청에 실패했어요.");
    }
  };

  const rows = [
    { label: "라이브 제목", value: summary.title },
    summary.durationSec === null
      ? null
      : { label: "진행 시간", value: formatDuration(summary.durationSec) },
    summary.totalListeners === null
      ? null
      : {
          label: "총 청취자",
          value: `${summary.totalListeners.toLocaleString()}명`,
        },
  ].filter((row): row is { label: string; value: string } => row !== null);

  return (
    <View style={styles.root}>
      <Screen edges={["top"]} contentStyle={styles.container}>
        <View style={styles.hero}>
          <Image
            source={require("../../../assets/images/live/live-r2-end-heart.png")}
            style={styles.heart}
            contentFit="cover"
          />
          <Text style={styles.title}>라이브가 종료되었어요!</Text>
          <Text style={styles.subtitle}>오늘도 팬들과 함께해줘서 고마워요</Text>
        </View>

        <View style={styles.card}>
          {rows.map((row, index) => (
            <View key={row.label} style={styles.rowGroup}>
              {index > 0 ? <View style={styles.divider} /> : null}
              <SummaryRow label={row.label} value={row.value} />
            </View>
          ))}
        </View>

        <View style={styles.actions}>
          <Pressable
            accessibilityRole="button"
            style={[styles.button, styles.buttonOutline]}
            onPress={onGoLiveTab}
          >
            <Text style={[styles.buttonText, styles.buttonOutlineText]}>
              라이브 탭으로
            </Text>
          </Pressable>

          <Pressable
            accessibilityRole="button"
            accessibilityState={{ disabled: replayMutation.isPending }}
            disabled={replayMutation.isPending}
            style={[styles.button, styles.buttonFilled]}
            onPress={() => setIsReplayConfirmOpen(true)}
          >
            <Text style={[styles.buttonText, styles.buttonFilledText]}>
              {replayMutation.isPending ? "요청 중" : "다시보기 허용하기"}
            </Text>
          </Pressable>
        </View>

        <ConfirmModal
          open={isReplayConfirmOpen}
          tone="orange"
          title="다시보기를 허용할까요?"
          description={"라이브를 종료한 후에도\n72시간 동안 다시 볼 수 있어요"}
          cancelLabel="취소"
          confirmLabel="확인"
          onCancel={() => setIsReplayConfirmOpen(false)}
          onConfirm={() => {
            void handleReplayConfirm();
          }}
        />
      </Screen>

      {/* 라이브 방 경로는 탭바를 숨기지만, 종료 결과 화면은 디자인상 하단 탭바를 보여준다. */}
      <BottomNavigation mode="band" ignoreHiddenRoutes />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.white,
  },
  container: {
    alignItems: "center",
    paddingHorizontal: 32,
    paddingTop: 103,
    paddingBottom: 32,
    backgroundColor: colors.white,
  },
  hero: {
    width: "100%",
    alignItems: "center",
    gap: 12,
  },
  heart: {
    width: 193,
    height: 193,
  },
  title: {
    fontSize: 32,
    fontWeight: "700",
    lineHeight: 38,
    color: "#1D1A1A",
    textAlign: "center",
  },
  subtitle: {
    ...textStyles.body2,
    color: "#1D1A1A",
    textAlign: "center",
  },
  card: {
    width: "100%",
    maxWidth: 330,
    gap: 8,
    borderRadius: 8,
    backgroundColor: colors.white,
    marginTop: 48,
    padding: 16,
    boxShadow: "0px 0px 4px 0px rgba(0, 0, 0, 0.1)",
  },
  rowGroup: {
    gap: 8,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 16,
    paddingHorizontal: 11,
  },
  rowLabel: {
    ...textStyles.caption2,
    color: colors.neutral700,
  },
  rowValue: {
    ...textStyles.caption3,
    flexShrink: 1,
    color: colors.neutral900,
    textAlign: "right",
  },
  divider: {
    height: 1,
    backgroundColor: "#E4E4E7",
  },
  actions: {
    width: "100%",
    maxWidth: 329,
    flexDirection: "row",
    gap: 20,
    marginTop: 22,
  },
  button: {
    flex: 1,
    height: 48,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 10,
    paddingHorizontal: 12,
  },
  buttonOutline: {
    borderWidth: 1.5,
    borderColor: colors.secondary500,
    backgroundColor: colors.white,
  },
  buttonFilled: {
    backgroundColor: colors.secondary500,
  },
  buttonText: {
    ...textStyles.label2,
  },
  buttonOutlineText: {
    color: colors.secondary500,
  },
  buttonFilledText: {
    color: colors.white,
  },
});
