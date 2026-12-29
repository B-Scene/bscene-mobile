import { ApiSkeleton } from "@/shared/components/ApiSkeleton";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  Animated,
  Easing,
  Keyboard,
  Modal,
  PanResponder,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Circle, Path } from "react-native-svg";

import type { PostTone } from "@/features/post/PostDetailParts";
import { COMMENT_REPORT_REASONS } from "@/features/post/postReportReasons";
import { ReportRadio, ReportWarningIcon } from "@/features/post/ReportParts";
import { AppIcon } from "@/shared/components/AppIcon";
import { ProfileImage } from "@/shared/components/ProfileImage";
import { Toast } from "@/shared/components/Toast";
import { colors, textStyles } from "@/shared/constants/theme";
import { formatRelativeTime } from "@/shared/utils/formatRelativeTime";

import type { NormalizedFanExplorePostComment } from "@/types/fan/explore";
import type { CommentReportType } from "@/types/fan/report";

export type PostCommentSheetItem = {
  comment: NormalizedFanExplorePostComment;
  isMine: boolean;
};

type PostCommentSheetProps = {
  open: boolean;
  tone: PostTone;
  count: number;
  items: PostCommentSheetItem[];
  isLoading: boolean;
  isError: boolean;
  isFetchingNextPage: boolean;
  hasNextPage: boolean;
  errorMessage?: string;
  myProfileImageUrl?: string | null;
  value: string;
  isSubmitting: boolean;
  editingCommentId: number | null;
  onClose: () => void;
  onRetry: () => void;
  onLoadMore: () => void;
  onChangeText: (value: string) => void;
  onSubmit: () => void;
  onStartEdit: (comment: NormalizedFanExplorePostComment) => void;
  onCancelEdit: () => void;
  onDelete: (commentId: number) => void;
  // 다른 사람 댓글 신고. 없으면 신고 메뉴를 보여 주지 않는다.
  // 실패하면 throw 한다. 오류 안내는 호출하는 쪽에서 한다.
  onReport?: (
    commentId: number,
    reportType: CommentReportType,
  ) => Promise<void>;
};

const TONE_ACCENT = {
  fan: colors.primary400,
  band: colors.secondary500,
} as const;

const TONE_HIGHLIGHT = {
  fan: colors.primary0,
  band: colors.secondary0,
} as const;

const DEFAULT_HEIGHT_RATIO = 0.78;
const MIN_HEIGHT_RATIO = 0.45;
const CLOSE_DISTANCE = 80;
const CLOSE_VELOCITY = 1.2;
const LOAD_MORE_THRESHOLD = 120;
const MIN_LIST_HEIGHT_WITH_KEYBOARD = 220;
const MENU_OFFSET_Y = 26;

export function PostCommentSheet({
  open,
  tone,
  count,
  items,
  isLoading,
  isError,
  isFetchingNextPage,
  hasNextPage,
  errorMessage,
  myProfileImageUrl,
  value,
  isSubmitting,
  editingCommentId,
  onClose,
  onRetry,
  onLoadMore,
  onChangeText,
  onSubmit,
  onStartEdit,
  onCancelEdit,
  onDelete,
  onReport,
}: PostCommentSheetProps) {
  const { height: windowHeight } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const accent = TONE_ACCENT[tone];

  const maxHeight = windowHeight - insets.top - 12;
  const defaultHeight = Math.min(
    maxHeight,
    Math.round(windowHeight * DEFAULT_HEIGHT_RATIO),
  );
  const minHeight = Math.round(windowHeight * MIN_HEIGHT_RATIO);

  const [rendered, setRendered] = useState(open);
  const [progress] = useState(() => new Animated.Value(0));
  const [sheetHeight] = useState(() => new Animated.Value(defaultHeight));
  const currentHeight = useRef(defaultHeight);
  const dragStartHeight = useRef(defaultHeight);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  const [keyboardHeight, setKeyboardHeight] = useState(0);
  const [menuCommentId, setMenuCommentId] = useState<number | null>(null);
  const [menuTop, setMenuTop] = useState(0);
  const listTop = useRef(0);
  const scrollY = useRef(0);
  const rowTops = useRef(new Map<number, number>());
  const [reportCommentId, setReportCommentId] = useState<number | null>(null);
  const [reportType, setReportType] = useState<CommentReportType | null>(null);
  const [isReporting, setIsReporting] = useState(false);
  const reportPending = useRef(false);
  const [isReportToastOpen, setIsReportToastOpen] = useState(false);

  if (open && !rendered) setRendered(true);

  const animateHeight = (toValue: number) => {
    currentHeight.current = toValue;
    Animated.timing(sheetHeight, {
      toValue,
      duration: 220,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start();
  };

  useEffect(() => {
    if (!rendered) return;

    if (open) {
      currentHeight.current = defaultHeight;
      sheetHeight.setValue(defaultHeight);
    } else {
      Keyboard.dismiss();
    }

    const animation = Animated.timing(progress, {
      toValue: open ? 1 : 0,
      duration: 280,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    });

    animation.start(({ finished }) => {
      if (finished && !open) setRendered(false);
    });

    return () => animation.stop();
    // defaultHeight는 열릴 때의 값만 쓴다.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, progress, rendered, sheetHeight]);

  useEffect(() => {
    const showEvent =
      Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow";
    const hideEvent =
      Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide";
    const showSubscription = Keyboard.addListener(showEvent, (event) =>
      setKeyboardHeight(event.endCoordinates.height),
    );
    const hideSubscription = Keyboard.addListener(hideEvent, () =>
      setKeyboardHeight(0),
    );

    return () => {
      showSubscription.remove();
      hideSubscription.remove();
    };
  }, []);

  useEffect(() => {
    if (keyboardHeight <= 0) return;

    const needed = Math.min(
      maxHeight,
      keyboardHeight + MIN_LIST_HEIGHT_WITH_KEYBOARD,
    );

    if (currentHeight.current < needed) {
      currentHeight.current = needed;
      Animated.timing(sheetHeight, {
        toValue: needed,
        duration: 220,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: false,
      }).start();
    }
  }, [keyboardHeight, maxHeight, sheetHeight]);

  const panResponder = useMemo(
    () =>
      // 핸들러 안에서만 ref를 읽고, 렌더 중에는 읽지 않는다.
      // eslint-disable-next-line react-hooks/refs
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: (_, gesture) => Math.abs(gesture.dy) > 2,
        onPanResponderGrant: () => {
          sheetHeight.stopAnimation((value) => {
            dragStartHeight.current = value;
          });
          setMenuCommentId(null);
        },
        onPanResponderMove: (_, gesture) => {
          const next = Math.max(
            0,
            Math.min(maxHeight, dragStartHeight.current - gesture.dy),
          );
          sheetHeight.setValue(next);
        },
        onPanResponderRelease: (_, gesture) => {
          const released = dragStartHeight.current - gesture.dy;

          if (
            released < minHeight - CLOSE_DISTANCE ||
            (gesture.vy > CLOSE_VELOCITY && gesture.dy > 0)
          ) {
            currentHeight.current = Math.max(0, released);
            setMenuCommentId(null);
            onCloseRef.current();
            return;
          }

          const snapPoints = [minHeight, defaultHeight, maxHeight];
          const target =
            gesture.vy < -CLOSE_VELOCITY
              ? maxHeight
              : snapPoints.reduce((nearest, point) =>
                  Math.abs(point - released) < Math.abs(nearest - released)
                    ? point
                    : nearest,
                );

          animateHeight(target);
        },
        onPanResponderTerminate: () => {
          animateHeight(currentHeight.current);
        },
      }),
    // animateHeight는 sheetHeight만 쓴다.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [defaultHeight, maxHeight, minHeight, sheetHeight],
  );

  if (!rendered) return null;

  const closeReport = () => {
    if (reportPending.current) return;
    setReportCommentId(null);
    setReportType(null);
  };

  const requestClose = () => {
    if (reportCommentId != null) {
      closeReport();
      return;
    }
    setMenuCommentId(null);
    setIsReportToastOpen(false);
    onClose();
  };

  const submitReport = async () => {
    if (
      !onReport ||
      reportCommentId == null ||
      !reportType ||
      reportPending.current
    ) {
      return;
    }
    reportPending.current = true;
    setIsReporting(true);

    try {
      await onReport(reportCommentId, reportType);
      setReportCommentId(null);
      setReportType(null);
      setIsReportToastOpen(true);
    } catch {
      // 호출하는 쪽에서 안내한다. 선택한 사유는 그대로 둔다.
    } finally {
      reportPending.current = false;
      setIsReporting(false);
    }
  };

  const isEditing = editingCommentId != null;
  const canSubmit = Boolean(value.trim()) && !isSubmitting;
  const menuItem =
    menuCommentId == null
      ? null
      : items.find((item) => item.comment.commentId === menuCommentId) ?? null;

  const openMenu = (commentId: number) => {
    const rowTop = rowTops.current.get(commentId) ?? 0;
    setMenuTop(listTop.current + rowTop - scrollY.current + MENU_OFFSET_Y);
    setMenuCommentId(commentId);
  };

  const handleScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const { contentOffset, contentSize, layoutMeasurement } =
      event.nativeEvent;
    scrollY.current = contentOffset.y;

    if (
      hasNextPage &&
      !isFetchingNextPage &&
      contentOffset.y + layoutMeasurement.height >=
        contentSize.height - LOAD_MORE_THRESHOLD
    ) {
      onLoadMore();
    }
  };

  return (
    <Modal
      visible
      transparent
      statusBarTranslucent
      animationType="none"
      onRequestClose={requestClose}
    >
      <View style={styles.root}>
        <Animated.View
          style={[
            StyleSheet.absoluteFill,
            styles.backdrop,
            { opacity: progress },
          ]}
        >
          <Pressable
            accessibilityLabel="댓글 닫기"
            style={styles.fill}
            onPress={requestClose}
          />
        </Animated.View>

        <Animated.View
          style={{
            transform: [
              {
                translateY: progress.interpolate({
                  inputRange: [0, 1],
                  outputRange: [windowHeight, 0],
                }),
              },
            ],
          }}
        >
          <Animated.View style={[styles.panel, { height: sheetHeight }]}>
            <View
              accessibilityLabel="댓글창 높이 조절"
              hitSlop={{ top: 12, bottom: 8 }}
              style={styles.header}
              {...panResponder.panHandlers}
            >
              <View style={styles.handle} />
              <Text style={styles.title}>댓글 {count}</Text>
            </View>

            <ScrollView
              style={styles.list}
              contentContainerStyle={styles.listContent}
              keyboardShouldPersistTaps="handled"
              scrollEventThrottle={16}
              onLayout={(event) => {
                listTop.current = event.nativeEvent.layout.y;
              }}
              onScroll={handleScroll}
              onScrollBeginDrag={() => setMenuCommentId(null)}
            >
              {isLoading ? (
                <ApiSkeleton label="댓글을 불러오고 있어요" variant="profile" />
              ) : isError ? (
                <View style={styles.messageBox}>
                  <Text style={styles.message}>댓글을 불러오지 못했어요</Text>
                  <Pressable
                    accessibilityRole="button"
                    hitSlop={8}
                    onPress={onRetry}
                  >
                    <Text style={[styles.messageAction, { color: accent }]}>
                      다시 시도
                    </Text>
                  </Pressable>
                </View>
              ) : items.length === 0 ? (
                <Text style={styles.message}>아직 댓글이 없어요</Text>
              ) : (
                items.map(({ comment, isMine }) => {
                  const commentId = comment.commentId;
                  const isHighlighted =
                    commentId != null &&
                    (commentId === menuCommentId ||
                      commentId === editingCommentId);

                  return (
                    <View
                      key={`${commentId}-${comment.createdAt}`}
                      style={[
                        styles.row,
                        isHighlighted && {
                          backgroundColor: TONE_HIGHLIGHT[tone],
                        },
                      ]}
                      onLayout={(event) => {
                        if (commentId != null) {
                          rowTops.current.set(
                            commentId,
                            event.nativeEvent.layout.y,
                          );
                        }
                      }}
                    >
                      <ProfileImage
                        imageUrl={comment.profileImageUrl}
                        size={35}
                        variant={
                          comment.writerMode === "BAND" ? "band" : "user"
                        }
                      />

                      <View style={styles.rowMain}>
                        <View style={styles.rowMeta}>
                          <Text numberOfLines={1} style={styles.author}>
                            {comment.authorName}
                          </Text>
                          {comment.writerMode === "BAND" ? (
                            <AppIcon name="officialBadge" size={14} />
                          ) : null}
                          {comment.createdAt ? (
                            <Text style={styles.time}>
                              {formatRelativeTime(comment.createdAt)}
                            </Text>
                          ) : null}
                        </View>
                        <Text style={styles.content}>{comment.content}</Text>
                      </View>

                      {commentId != null && (isMine || onReport) ? (
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel="댓글 메뉴"
                          hitSlop={12}
                          style={styles.moreButton}
                          onPress={() =>
                            menuCommentId === commentId
                              ? setMenuCommentId(null)
                              : openMenu(commentId)
                          }
                        >
                          <MoreIcon />
                        </Pressable>
                      ) : (
                        <View style={styles.moreButton} />
                      )}
                    </View>
                  );
                })
              )}

              {isFetchingNextPage ? (
                <Text style={styles.message}>댓글을 더 불러오고 있어요</Text>
              ) : null}
            </ScrollView>

            {errorMessage ? (
              <Text style={styles.errorText}>{errorMessage}</Text>
            ) : null}

            {isEditing ? (
              <View style={styles.editBar}>
                <Text style={styles.editBarText}>댓글 수정 중</Text>
                <Pressable
                  accessibilityRole="button"
                  hitSlop={8}
                  onPress={onCancelEdit}
                >
                  <Text style={[styles.editBarAction, { color: accent }]}>
                    취소
                  </Text>
                </Pressable>
              </View>
            ) : null}

            <View
              style={[
                styles.composer,
                {
                  paddingBottom:
                    keyboardHeight > 0
                      ? keyboardHeight + 12
                      : Math.max(insets.bottom, 12),
                },
              ]}
            >
              <ProfileImage
                imageUrl={myProfileImageUrl}
                size={35}
                variant={tone === "band" ? "band" : "user"}
              />
              <View style={styles.inputBox}>
                <TextInput
                  multiline
                  value={value}
                  maxLength={500}
                  placeholder="댓글을 입력해 주세요"
                  placeholderTextColor={colors.neutral500}
                  style={styles.input}
                  onChangeText={onChangeText}
                />
                {value.trim() ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={isEditing ? "댓글 수정" : "댓글 등록"}
                    disabled={!canSubmit}
                    hitSlop={6}
                    style={[
                      styles.sendButton,
                      { backgroundColor: canSubmit ? accent : colors.neutral400 },
                    ]}
                    onPress={onSubmit}
                  >
                    <SendArrowIcon />
                  </Pressable>
                ) : null}
              </View>
            </View>

            {menuItem && menuItem.comment.commentId != null && !menuItem.isMine ? (
              <>
                <Pressable
                  accessibilityLabel="메뉴 닫기"
                  style={StyleSheet.absoluteFill}
                  onPress={() => setMenuCommentId(null)}
                />
                <View style={[styles.menu, { top: menuTop }]}>
                  <Pressable
                    accessibilityRole="button"
                    style={styles.menuItem}
                    onPress={() => {
                      setMenuCommentId(null);
                      setReportType(null);
                      setReportCommentId(menuItem.comment.commentId);
                    }}
                  >
                    <ReportWarningIcon />
                    <Text style={[styles.menuText, styles.menuDanger]}>
                      신고하기
                    </Text>
                  </Pressable>
                </View>
              </>
            ) : menuItem && menuItem.comment.commentId != null ? (
              <>
                <Pressable
                  accessibilityLabel="메뉴 닫기"
                  style={StyleSheet.absoluteFill}
                  onPress={() => setMenuCommentId(null)}
                />
                <View style={[styles.menu, { top: menuTop }]}>
                  <Pressable
                    accessibilityRole="button"
                    style={styles.menuItem}
                    onPress={() => {
                      setMenuCommentId(null);
                      onStartEdit(menuItem.comment);
                    }}
                  >
                    <PencilIcon />
                    <Text style={styles.menuText}>수정하기</Text>
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    style={styles.menuItem}
                    onPress={() => {
                      const commentId = menuItem.comment.commentId;
                      setMenuCommentId(null);
                      if (commentId != null) onDelete(commentId);
                    }}
                  >
                    <TrashIcon />
                    <Text style={[styles.menuText, styles.menuDanger]}>
                      삭제하기
                    </Text>
                  </Pressable>
                </View>
              </>
            ) : null}
            <Toast
              open={isReportToastOpen}
              message="신고가 접수됐어요"
              bottomOffset={Math.max(insets.bottom, 12) + 76}
              onClose={() => setIsReportToastOpen(false)}
            />
          </Animated.View>
        </Animated.View>

        {reportCommentId != null ? (
          <View style={StyleSheet.absoluteFill}>
            <Pressable
              accessibilityLabel="댓글 신고 닫기"
              style={[styles.fill, styles.backdrop]}
              onPress={closeReport}
            />
            <View
              style={[
                styles.reportSheet,
                { paddingBottom: Math.max(insets.bottom, 16) + 8 },
              ]}
            >
              <View style={styles.reportHandle} />
              <Text style={styles.reportTitle}>댓글 신고</Text>
              <Text style={styles.reportCaption}>신고 사유를 선택해 주세요</Text>

              <View style={styles.reportReasons}>
                {COMMENT_REPORT_REASONS.map(({ type, title }) => {
                  const selected = reportType === type;

                  return (
                    <Pressable
                      key={type}
                      accessibilityRole="radio"
                      accessibilityState={{ checked: selected }}
                      style={styles.reportReason}
                      onPress={() => setReportType(type)}
                    >
                      <ReportRadio selected={selected} accent={accent} />
                      <Text style={styles.reportReasonText}>{title}</Text>
                    </Pressable>
                  );
                })}
              </View>

              <Text style={styles.reportNotice}>
                허위 신고가 반복되면 서비스 이용이 제한될 수 있어요.
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ disabled: !reportType || isReporting }}
                disabled={!reportType || isReporting}
                style={[
                  styles.reportSubmit,
                  {
                    backgroundColor:
                      reportType && !isReporting ? accent : colors.neutral400,
                  },
                ]}
                onPress={() => void submitReport()}
              >
                <Text style={styles.reportSubmitText}>
                  {isReporting ? "접수 중…" : "신고하기"}
                </Text>
              </Pressable>
            </View>
          </View>
        ) : null}
      </View>
    </Modal>
  );
}

function MoreIcon() {
  return (
    <Svg width={18} height={18} viewBox="0 0 18 18" fill="none">
      <Circle cx={4.33} cy={9} r={1.33} fill={colors.neutral600} />
      <Circle cx={9} cy={9} r={1.33} fill={colors.neutral600} />
      <Circle cx={13.67} cy={9} r={1.33} fill={colors.neutral600} />
    </Svg>
  );
}

function PencilIcon() {
  return (
    <Svg width={16} height={16} viewBox="0 0 24 24" fill="none">
      <Path
        d="M4 20h4L18.5 9.5a2.83 2.83 0 0 0-4-4L4 16v4Z"
        stroke={colors.neutral900}
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Path
        d="m13.5 6.5 4 4"
        stroke={colors.neutral900}
        strokeWidth={2}
        strokeLinecap="round"
      />
    </Svg>
  );
}

function TrashIcon() {
  return (
    <Svg width={16} height={16} viewBox="0 0 24 24" fill="none">
      <Path
        d="M4 7h16M10 11v6M14 11v6M5 7l1 12a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2l1-12M9 7V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v3"
        stroke={colors.error}
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

function SendArrowIcon() {
  return (
    <Svg width={18} height={18} viewBox="0 0 24 24" fill="none">
      <Path
        d="M12 19V5M5 12l7-7 7 7"
        stroke={colors.white}
        strokeWidth={2.5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    justifyContent: "flex-end",
  },
  backdrop: {
    backgroundColor: "rgba(20, 20, 20, 0.5)",
  },
  fill: {
    flex: 1,
  },
  panel: {
    overflow: "hidden",
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    backgroundColor: colors.white,
  },
  header: {
    alignItems: "center",
    paddingTop: 10,
    paddingBottom: 16,
  },
  handle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.neutral400,
  },
  title: {
    ...textStyles.body6,
    marginTop: 16,
    color: colors.neutral900,
  },
  list: {
    flex: 1,
  },
  listContent: {
    gap: 12,
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 20,
  },
  row: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
    paddingHorizontal: 4,
    paddingVertical: 6,
    borderRadius: 8,
  },
  rowMain: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  rowMeta: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  author: {
    ...textStyles.caption3,
    flexShrink: 1,
    color: colors.neutral900,
  },
  time: {
    fontSize: 10,
    fontWeight: "500",
    lineHeight: 12,
    color: colors.neutral500,
  },
  content: {
    ...textStyles.caption2,
    color: colors.neutral900,
  },
  moreButton: {
    width: 18,
    height: 18,
    alignItems: "center",
    justifyContent: "center",
  },
  message: {
    ...textStyles.caption2,
    paddingVertical: 24,
    color: colors.neutral600,
    textAlign: "center",
  },
  messageBox: {
    alignItems: "center",
    gap: 4,
    paddingVertical: 12,
  },
  messageAction: {
    ...textStyles.caption3,
  },
  errorText: {
    ...textStyles.caption2,
    paddingHorizontal: 20,
    paddingBottom: 8,
    color: colors.error,
  },
  editBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    height: 32,
    paddingHorizontal: 20,
    backgroundColor: colors.neutral200,
  },
  editBarText: {
    ...textStyles.caption2,
    color: colors.neutral600,
  },
  editBarAction: {
    ...textStyles.caption3,
  },
  composer: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 20,
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.neutral300,
    backgroundColor: colors.white,
  },
  inputBox: {
    flex: 1,
    minHeight: 44,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingLeft: 16,
    paddingRight: 6,
    borderRadius: 22,
    backgroundColor: colors.neutral200,
  },
  input: {
    ...textStyles.caption2,
    flex: 1,
    maxHeight: 96,
    paddingVertical: 12,
    color: colors.neutral900,
  },
  sendButton: {
    width: 32,
    height: 32,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 16,
  },
  menu: {
    position: "absolute",
    right: 20,
    width: 140,
    gap: 16,
    paddingHorizontal: 20,
    paddingVertical: 16,
    borderRadius: 20,
    backgroundColor: colors.white,
    shadowColor: "#000000",
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.12,
    shadowRadius: 24,
    elevation: 12,
  },
  menuItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  menuText: {
    ...textStyles.body2,
    color: colors.neutral900,
  },
  menuDanger: {
    color: colors.error,
  },
  reportSheet: {
    paddingHorizontal: 20,
    paddingTop: 12,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    backgroundColor: colors.white,
  },
  reportHandle: {
    alignSelf: "center",
    width: 44,
    height: 4,
    borderRadius: 4,
    backgroundColor: colors.neutral300,
  },
  reportTitle: {
    ...textStyles.label2,
    marginTop: 16,
    textAlign: "center",
    color: colors.neutral900,
  },
  reportCaption: {
    ...textStyles.caption2,
    marginTop: 4,
    textAlign: "center",
    color: colors.neutral600,
  },
  reportReasons: {
    marginTop: 20,
    gap: 4,
  },
  reportReason: {
    flexDirection: "row",
    alignItems: "center",
    gap: 16,
    paddingVertical: 10,
  },
  reportReasonText: {
    ...textStyles.body1,
    color: colors.neutral900,
  },
  reportNotice: {
    ...textStyles.caption2,
    marginTop: 20,
    color: colors.neutral500,
  },
  reportSubmit: {
    height: 52,
    marginTop: 12,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 12,
  },
  reportSubmitText: {
    ...textStyles.label2,
    color: colors.white,
  },
});
