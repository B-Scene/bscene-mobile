import { useRef, useState, type ComponentRef } from "react";
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import {
  POST_REPORT_DETAIL_MAX_LENGTH,
  POST_REPORT_REASONS,
} from "@/features/post/postReportReasons";
import { ReportRadio } from "@/features/post/ReportParts";
import { AppIcon } from "@/shared/components/AppIcon";
import { colors, textStyles } from "@/shared/constants/theme";
import type { PostReportType } from "@/types/fan/report";

// Figma 12/17 'P_신고사유선택(콘텐츠 신고)' 화면
export function PostReportModal({
  open,
  onClose,
  onSubmit,
}: {
  open: boolean;
  onClose: () => void;
  // 실패하면 throw 한다. 오류 안내는 호출하는 쪽에서 한다.
  onSubmit: (reportType: PostReportType, detail: string) => Promise<void>;
}) {
  const [reportType, setReportType] = useState<PostReportType | null>(null);
  const [detail, setDetail] = useState("");
  const [sending, setSending] = useState(false);
  const pending = useRef(false);
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const detailY = useRef(0);

  const close = () => {
    if (pending.current) return;
    setReportType(null);
    setDetail("");
    onClose();
  };

  const submit = async () => {
    if (!reportType || pending.current) return;
    pending.current = true;
    setSending(true);

    try {
      await onSubmit(reportType, detail.trim());
      setReportType(null);
      setDetail("");
    } catch {
      // 호출하는 쪽에서 안내한다. 입력값은 그대로 둔다.
    } finally {
      pending.current = false;
      setSending(false);
    }
  };

  const canSubmit = reportType != null && !sending;

  return (
    <Modal
      visible={open}
      animationType="slide"
      presentationStyle="fullScreen"
      onRequestClose={close}
    >
      <SafeAreaView edges={["top", "bottom"]} style={styles.screen}>
        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : undefined}
          style={styles.fill}
        >
          <View style={styles.header}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="뒤로 가기"
              disabled={sending}
              hitSlop={12}
              style={styles.headerSide}
              onPress={close}
            >
              <AppIcon name="arrowLeft" size={24} />
            </Pressable>
            <Text style={styles.headerTitle}>콘텐츠 신고</Text>
            <View style={styles.headerSide} />
          </View>

          <ScrollView
            ref={scrollRef}
            style={styles.fill}
            contentContainerStyle={styles.content}
            keyboardDismissMode="interactive"
            keyboardShouldPersistTaps="handled"
          >
            <Text style={styles.sectionTitle}>신고 사유 선택</Text>
            <Text style={styles.sectionCaption}>
              허위 신고는 서비스 이용에 제한이 생길 수 있어요.
            </Text>

            <View style={styles.reasonList}>
              {POST_REPORT_REASONS.map(({ type, title, description }, index) => {
                const selected = reportType === type;

                return (
                  <Pressable
                    key={type}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: selected }}
                    style={[
                      styles.reasonRow,
                      index > 0 && styles.reasonDivider,
                    ]}
                    onPress={() => setReportType(type)}
                  >
                    <ReportRadio selected={selected} accent={colors.primary400} />
                    <View style={styles.reasonCopy}>
                      <Text style={styles.reasonTitle}>{title}</Text>
                      <Text style={styles.reasonDescription}>{description}</Text>
                    </View>
                  </Pressable>
                );
              })}
            </View>

            <View
              style={styles.detailSection}
              onLayout={(event) => {
                detailY.current = event.nativeEvent.layout.y;
              }}
            >
              <Text style={styles.sectionTitle}>자세히 적기 (선택)</Text>
              <Text style={styles.sectionCaption}>
                어떤 내용이 문제였는지 자세히 설명해 주세요
              </Text>
              <View style={styles.detailBox}>
                <TextInput
                  multiline
                  value={detail}
                  maxLength={POST_REPORT_DETAIL_MAX_LENGTH}
                  placeholder={`최대 ${POST_REPORT_DETAIL_MAX_LENGTH}자까지 입력할 수 있어요`}
                  placeholderTextColor={colors.neutral500}
                  style={styles.detailInput}
                  textAlignVertical="top"
                  onChangeText={setDetail}
                  onFocus={() => {
                    setTimeout(() => {
                      scrollRef.current?.scrollTo({
                        y: Math.max(0, detailY.current - 12),
                        animated: true,
                      });
                    }, 150);
                  }}
                />
                <Text style={styles.detailCount}>
                  {detail.length}/{POST_REPORT_DETAIL_MAX_LENGTH}
                </Text>
              </View>
            </View>
          </ScrollView>

          <View style={styles.footer}>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ disabled: !canSubmit }}
              disabled={!canSubmit}
              style={[
                styles.submit,
                { backgroundColor: canSubmit ? colors.primary400 : colors.neutral400 },
              ]}
              onPress={() => void submit()}
            >
              <Text style={styles.submitText}>
                {sending ? "접수 중…" : "신고하기"}
              </Text>
            </Pressable>
          </View>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.white,
  },
  fill: {
    flex: 1,
  },
  header: {
    height: 56,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
  },
  headerSide: {
    width: 24,
  },
  headerTitle: {
    ...textStyles.label2,
    color: colors.neutral900,
  },
  content: {
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 24,
  },
  sectionTitle: {
    ...textStyles.body1,
    color: colors.neutral900,
  },
  sectionCaption: {
    ...textStyles.caption2,
    marginTop: 4,
    color: colors.neutral600,
  },
  reasonList: {
    marginTop: 12,
  },
  reasonRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 16,
    paddingVertical: 12,
  },
  reasonDivider: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.neutral300,
  },
  reasonCopy: {
    flex: 1,
    gap: 2,
  },
  reasonTitle: {
    ...textStyles.body1,
    color: colors.neutral900,
  },
  reasonDescription: {
    ...textStyles.caption2,
    color: colors.neutral600,
  },
  detailSection: {
    marginTop: 32,
  },
  detailBox: {
    marginTop: 12,
    minHeight: 92,
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 8,
    borderWidth: 1,
    borderColor: colors.neutral300,
    borderRadius: 12,
  },
  detailInput: {
    ...textStyles.body2,
    minHeight: 48,
    padding: 0,
    color: colors.neutral900,
  },
  detailCount: {
    ...textStyles.caption2,
    alignSelf: "flex-end",
    color: colors.neutral500,
  },
  footer: {
    paddingHorizontal: 20,
    paddingTop: 8,
    paddingBottom: 16,
  },
  submit: {
    height: 52,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 12,
  },
  submitText: {
    ...textStyles.label2,
    color: colors.white,
  },
});
