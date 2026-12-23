import { useQueryClient } from "@tanstack/react-query";
import { isAxiosError } from "axios";
import { router } from "expo-router";
import { useState } from "react";
import { Alert, Pressable, StyleSheet, Text, View } from "react-native";

import { MyHeader } from "@/features/my/MyHeader";
import { BSceneLogo } from "@/features/onboarding/BSceneBrandAssets";
import { useWithdrawMutation } from "@/hooks/api/user/useWithdraw";
import { AppIcon } from "@/shared/components/AppIcon";
import { Screen } from "@/shared/components/Screen";
import { colors, textStyles } from "@/shared/constants/theme";
import { getApiErrorMessage } from "@/shared/utils/getApiErrorMessage";
import { useAuthStore } from "@/stores/useAuthStore";

type WithdrawTone = "fan" | "band";

const NOTICE_ITEMS: Record<WithdrawTone, string[]> = {
  fan: [
    "팬 모드의 계정과 팬 프로필 정보가 삭제됩니다.",
    "팔로우한 밴드, 관심 공연, 알림 설정이 모두 삭제됩니다.",
    "참여한 라이브, 채팅, 댓글 등은 서비스 정책에 따라 일부 기록이 유지될 수 있습니다.",
  ],
  band: [
    "계정 정보와 밴드 프로필이 삭제됩니다.",
    "등록한 공연, 콘텐츠, 세션 모집글은 서비스 정책에 따라 삭제되거나 유지될 수 있습니다.",
    "진행한 라이브, 채팅, 댓글 등 활동 내역은 서비스 운영상 일부가 유지될 수 있습니다.",
  ],
};

const getErrorCode = (error: unknown) =>
  isAxiosError<{ code?: string }>(error)
    ? error.response?.data?.code ?? error.code
    : undefined;

export function WithdrawScreen({ tone }: { tone: WithdrawTone }) {
  const queryClient = useQueryClient();
  const clearSession = useAuthStore((state) => state.clearSession);
  const withdrawMutation = useWithdrawMutation();
  const [agreed, setAgreed] = useState(false);
  const isBand = tone === "band";
  const canSubmit = agreed && !withdrawMutation.isPending;

  const leaveToLogin = async () => {
    await clearSession();
    router.replace("/login");
    queryClient.clear();
  };

  const withdraw = async () => {
    if (!canSubmit) return;

    try {
      await withdrawMutation.mutateAsync();
      await leaveToLogin();
    } catch (error) {
      if (getErrorCode(error) === "USER409_3") {
        await leaveToLogin();
        return;
      }

      Alert.alert(
        "탈퇴하지 못했어요",
        getApiErrorMessage(error, "잠시 후 다시 시도해 주세요."),
      );
    }
  };

  return (
    <Screen edges={["top"]} contentStyle={styles.container}>
      <MyHeader title="회원 탈퇴" />

      <View style={styles.body}>
        <View style={styles.titleRow}>
          <BSceneLogo width={98} height={18} accessibilityLabel="B:Scene" />
          <Text style={styles.title}> 탈퇴 전 확인하세요</Text>
        </View>

        <Text style={styles.description}>
          회원 탈퇴 시 계정 및 관련 정보가 삭제되며, 삭제된 정보는 복구 할 수
          없습니다.
        </Text>

        <View
          style={[styles.notice, isBand ? styles.noticeBand : styles.noticeFan]}
        >
          {NOTICE_ITEMS[tone].map((item) => (
            <View key={item} style={styles.noticeRow}>
              <Text
                style={[styles.noticeText, isBand && styles.noticeTextBand]}
              >
                {"•"}
              </Text>
              <Text
                style={[
                  styles.noticeText,
                  styles.noticeItem,
                  isBand && styles.noticeTextBand,
                ]}
              >
                {item}
              </Text>
            </View>
          ))}
        </View>

        <Pressable
          accessibilityRole="checkbox"
          accessibilityState={{ checked: agreed }}
          hitSlop={8}
          style={styles.agreeRow}
          onPress={() => setAgreed((value) => !value)}
        >
          <View style={styles.agreeIcon}>
            <AppIcon
              name={
                agreed
                  ? isBand
                    ? "agreeCheckedBand"
                    : "agreeCheckedFan"
                  : "agreeEmpty"
              }
              size={15}
            />
          </View>
          <Text
            style={[
              styles.agreeText,
              agreed && (isBand ? styles.agreeTextBand : styles.agreeTextFan),
            ]}
          >
            유의사항을 모두 확인했으며, 이에 동의합니다.
          </Text>
        </Pressable>

        <Pressable
          accessibilityRole="button"
          accessibilityState={{ disabled: !canSubmit }}
          disabled={!canSubmit}
          style={[
            styles.submit,
            agreed
              ? isBand
                ? styles.submitBand
                : styles.submitFan
              : styles.submitDisabled,
            withdrawMutation.isPending && styles.submitPending,
          ]}
          onPress={() => void withdraw()}
        >
          <Text
            style={[styles.submitText, !agreed && styles.submitTextDisabled]}
          >
            {withdrawMutation.isPending ? "탈퇴 중" : "탈퇴하기"}
          </Text>
        </Pressable>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingHorizontal: 0,
    paddingVertical: 0,
    backgroundColor: colors.white,
  },
  body: {
    alignItems: "center",
    paddingHorizontal: 20,
    paddingTop: 34,
    paddingBottom: 32,
  },
  titleRow: {
    height: 38,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
  },
  title: {
    ...textStyles.h3,
    letterSpacing: 0.72,
    color: colors.neutral900,
  },
  description: {
    ...textStyles.caption1,
    width: 235,
    marginTop: 4,
    color: colors.neutral700,
    textAlign: "center",
  },
  notice: {
    width: "100%",
    maxWidth: 353,
    gap: 0,
    marginTop: 24,
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: 12,
  },
  noticeFan: {
    borderColor: colors.primary300,
    backgroundColor: colors.primary0,
    paddingHorizontal: 12,
  },
  noticeBand: {
    borderColor: colors.secondary300,
    backgroundColor: "#FFF6E5",
    paddingHorizontal: 16,
  },
  noticeRow: {
    flexDirection: "row",
  },
  noticeText: {
    ...textStyles.caption2,
    lineHeight: 20,
    color: colors.neutral800,
  },
  noticeTextBand: {
    lineHeight: 18,
  },
  noticeItem: {
    flex: 1,
    marginLeft: 8,
  },
  agreeRow: {
    alignSelf: "stretch",
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginTop: 36,
  },
  agreeIcon: {
    width: 18,
    height: 18,
    alignItems: "center",
    justifyContent: "center",
  },
  agreeText: {
    ...textStyles.caption1,
    flexShrink: 1,
    color: colors.neutral600,
  },
  agreeTextFan: {
    color: colors.neutral700,
  },
  agreeTextBand: {
    color: colors.neutral900,
  },
  submit: {
    width: 110,
    height: 38,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 24,
    borderRadius: 8,
    paddingHorizontal: 12,
  },
  submitDisabled: {
    backgroundColor: colors.neutral300,
  },
  submitFan: {
    backgroundColor: colors.primary400,
  },
  submitBand: {
    backgroundColor: colors.secondary500,
  },
  submitPending: {
    opacity: 0.6,
  },
  submitText: {
    ...textStyles.body1,
    color: colors.white,
  },
  submitTextDisabled: {
    color: colors.neutral600,
  },
});
