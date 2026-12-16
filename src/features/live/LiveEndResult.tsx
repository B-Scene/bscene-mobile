import { isAxiosError } from "axios";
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
import { getApiErrorMessage } from "@/shared/utils/getApiErrorMessage";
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

// POST /lives/{liveId}/replay 실패 코드별 안내 (서버 dev 브랜치 StreamErrorCode 기준)
const getReplayRequestErrorMessage = (error: unknown) => {
  const code = isAxiosError<{ code?: string }>(error)
    ? error.response?.data?.code
    : undefined;

  switch (code) {
    case "LIVE409_4":
      return "아직 방송 종료 처리가 끝나지 않았어요. 잠시 후 다시 시도해 주세요.";
    case "LIVE404_4":
      return "저장된 녹음 파일이 없어요. 방송 중 음성이 송출되지 않았거나 녹음 보관 기간(72시간)이 지났을 수 있어요.";
    case "LIVE403_1":
      return "다시보기는 방송을 진행한 방장만 허용할 수 있어요.";
    case "LIVE404_1":
      return "라이브 정보를 찾을 수 없어요.";
    default:
      return getApiErrorMessage(error, "다시보기 요청에 실패했어요. 잠시 후 다시 시도해 주세요.");
  }
};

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
  // 서버는 202 로 저장 요청만 접수하고 업로드는 비동기로 진행한다(상태 조회 API 없음).
  // 그래서 요청 접수와 생성 완료를 구분해, 접수 후에는 '요청됨'으로만 표시한다.
  const [isReplayRequested, setIsReplayRequested] = useState(false);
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

    if (replayMutation.isPending || isReplayRequested) {
      return;
    }

    if (liveId === null) {
      Alert.alert(
        "다시보기 허용",
        "라이브 정보를 찾을 수 없어 다시보기를 요청할 수 없어요.",
      );
      return;
    }

    try {
      await replayMutation.mutateAsync(liveId);
      setIsReplayRequested(true);
      Alert.alert(
        "다시보기 허용",
        "다시보기 저장을 요청했어요.\n녹음 파일 업로드가 끝나면 팬들의 다시보기 목록에 공개돼요.",
      );
    } catch (error) {
      Alert.alert("다시보기 허용", getReplayRequestErrorMessage(error));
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
            accessibilityState={{
              disabled: replayMutation.isPending || isReplayRequested,
            }}
            disabled={replayMutation.isPending || isReplayRequested}
            style={[
              styles.button,
              styles.buttonFilled,
              isReplayRequested && styles.buttonDone,
            ]}
            onPress={() => setIsReplayConfirmOpen(true)}
          >
            <Text style={[styles.buttonText, styles.buttonFilledText]}>
              {replayMutation.isPending
                ? "요청 중"
                : isReplayRequested
                  ? "다시보기 요청됨"
                  : "다시보기 허용하기"}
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
  buttonDone: {
    opacity: 0.5,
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
