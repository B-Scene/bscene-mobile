import {
  router,
  useLocalSearchParams,
} from "expo-router";
import {
  useMemo,
  useState,
} from "react";
import {
  Alert,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Circle } from "react-native-svg";

import {
  useFanExplorePostCommentsInfiniteQuery,
  useUpdateFanPostComment,
} from "@/hooks/api/fan/useFanCommentExtras";

import {
  useCreateFanExplorePostComment,
  useDeleteFanExplorePostComment,
  useFanExplorePostDetailQuery,
  useLikeFanExplorePost,
  useUnlikeFanExplorePost,
} from "@/hooks/api/fan/useFanExplore";

import {
  PostCommentSheet,
  type PostCommentSheetItem,
} from "@/features/post/PostCommentSheet";
import {
  getPostBackground,
  PostArticle,
  PostAuthor,
  PostBody,
  PostDetailError,
  PostDetailSkeleton,
  PostMedia,
  PostStats,
  type PostTone,
} from "@/features/post/PostDetailParts";
import { PostReportModal } from "@/features/post/PostReportModal";
import { ReportWarningIcon } from "@/features/post/ReportParts";
import {
  useReportPost,
  useReportPostComment,
} from "@/hooks/api/fan/useFanReport";
import { useMyProfilesQuery } from "@/hooks/api/user/useMyProfiles";
import { AppHeader } from "@/shared/components/AppHeader";
import { Screen } from "@/shared/components/Screen";
import { Toast } from "@/shared/components/Toast";
import { colors, textStyles } from "@/shared/constants/theme";
import { getApiErrorMessage } from "@/shared/utils/getApiErrorMessage";
import { useAuthStore } from "@/stores/useAuthStore";

import type { FanExplorePostDetail } from "@/types/fan/explore";
import type {
  CommentReportType,
  PostReportType,
} from "@/types/fan/report";

const parseRouteId = (
  value?: string | string[],
) => {
  const rawValue =
    Array.isArray(value)
      ? value[0]
      : value;

  const parsed =
    Number(rawValue);

  return Number.isFinite(parsed) &&
    parsed > 0
    ? parsed
    : 0;
};

const normalizeStringList = (
  value?: string[] | string | null,
) => {
  if (
    Array.isArray(value)
  ) {
    return value;
  }

  if (
    typeof value ===
    "string"
  ) {
    return [value];
  }

  return [];
};

const getMediaUrls = (
  post: FanExplorePostDetail,
) =>
  Array.from(
    new Set([
      ...normalizeStringList(
        post.mediaUrls,
      ),

      ...normalizeStringList(
        post.mediaUrl,
      ),

      ...normalizeStringList(
        post.imageUrls,
      ),

      ...normalizeStringList(
        post.images,
      ),
    ]),
  );

export function FanContentDetailScreen({
  tone = "fan",
}: {
  tone?: PostTone;
} = {}) {
  const params =
    useLocalSearchParams<{
      postId?: string;
    }>();

  const postId =
    parseRouteId(
      params.postId,
    );

  const postQuery =
    useFanExplorePostDetailQuery(
      postId,
    );

  const commentsQuery =
    useFanExplorePostCommentsInfiniteQuery(
      postId,
    );

  const likeMutation =
    useLikeFanExplorePost();

  const unlikeMutation =
    useUnlikeFanExplorePost();

  const createCommentMutation =
    useCreateFanExplorePostComment(
      postId,
    );

  const deleteCommentMutation =
    useDeleteFanExplorePostComment(
      postId,
    );

  const updateCommentMutation =
    useUpdateFanPostComment(
      postId,
    );

  const [
    commentText,
    setCommentText,
  ] = useState("");

  const [
    editingCommentId,
    setEditingCommentId,
  ] = useState<number | null>(
    null,
  );

  const [
    editingCommentText,
    setEditingCommentText,
  ] = useState("");

  const [
    commentErrorMessage,
    setCommentErrorMessage,
  ] = useState("");

  const [
    isCommentSheetOpen,
    setIsCommentSheetOpen,
  ] = useState(false);

  const reportPostMutation =
    useReportPost(postId);

  const reportCommentMutation =
    useReportPostComment(postId);

  const [
    isPostMenuOpen,
    setIsPostMenuOpen,
  ] = useState(false);

  const [
    isPostReportOpen,
    setIsPostReportOpen,
  ] = useState(false);

  const [
    isPostReportToastOpen,
    setIsPostReportToastOpen,
  ] = useState(false);

  const myProfilesQuery =
    useMyProfilesQuery(
      {},
      { enabled: tone === "fan" },
    );

  const post =
    postQuery.data;

  const currentUserId =
    useAuthStore(
      (state) => state.user?.userId,
    );

  const comments =
    useMemo(() => {
      const allComments =
        commentsQuery.data?.pages.flatMap(
          (page) =>
            page.items,
        ) ?? [];

      const seen =
        new Set<string>();

      return allComments.filter(
        (comment) => {
          const key =
            comment.commentId != null
              ? String(
                  comment.commentId,
                )
              : `${comment.authorId}-${comment.createdAt}-${comment.content}`;

          if (
            seen.has(key)
          ) {
            return false;
          }

          seen.add(key);

          return true;
        },
      );
    }, [
      commentsQuery.data,
    ]);

  const myCommentIds =
    useMemo(() => {
      return new Set(
        comments
          .filter(
            (comment) =>
              comment.isMine ||
              (currentUserId != null &&
                comment.authorId === currentUserId),
          )
          .map((comment) => comment.commentId)
          .filter(
            (
              commentId,
            ): commentId is number =>
              commentId != null,
          ),
      );
    }, [
      comments,
      currentUserId,
    ]);

  const myComments =
    useMemo(() => {
      const firstPageMyComments =
        commentsQuery.data?.pages[0]?.myComments ??
        [];

      const mergedComments = [
        ...firstPageMyComments,

        ...comments.filter(
          (comment) =>
            comment.isMine ||
            (currentUserId != null &&
              comment.authorId === currentUserId),
        ),
      ];

      const seen =
        new Set<string>();

      return mergedComments.filter(
        (comment) => {
          const key =
            comment.commentId != null
              ? String(comment.commentId)
              : `${comment.authorId}-${comment.createdAt}-${comment.content}`;

          if (seen.has(key)) {
            return false;
          }

          seen.add(key);

          return true;
        },
      );
    }, [
      comments,
      commentsQuery.data?.pages,
      currentUserId,
    ]);

  const mediaUrls =
    post
      ? getMediaUrls(post)
      : [];

  const contentText =
    post?.contentText ??
    post?.body ??
    post?.text ??
    (
      typeof post?.content ===
      "string"
        ? post.content
        : ""
    ) ??
    "";

  const isLikePending =
    likeMutation.isPending ||
    unlikeMutation.isPending;

  const toggleLike =
    async () => {
      if (!post) {
        return;
      }

      try {
        if (
          post.isLiked
        ) {
          await unlikeMutation.mutateAsync(
            postId,
          );

          return;
        }

        await likeMutation.mutateAsync(
          postId,
        );
      } catch {
        Alert.alert(
          "콘텐츠 좋아요",
          "좋아요 상태를 변경하지 못했어요.",
        );
      }
    };

  const submitComment =
    async () => {
      const nextContent =
        commentText.trim();

      if (!nextContent) {
        return;
      }

      try {
        setCommentErrorMessage("");

        await createCommentMutation.mutateAsync(
          {
            content:
              nextContent,
          },
        );

        setCommentText("");
      } catch {
        setCommentErrorMessage(
          "댓글을 등록하지 못했어요. 잠시 후 다시 시도해 주세요.",
        );

        Alert.alert(
          "댓글 작성",
          "댓글을 등록하지 못했어요.",
        );
      }
    };

  const beginEditComment = (
    commentId: number | null,
    content: string,
  ) => {
    if (!commentId) {
      return;
    }

    setEditingCommentId(
      commentId,
    );

    setEditingCommentText(
      content,
    );

    setCommentErrorMessage("");
  };

  const cancelEdit =
    () => {
      setEditingCommentId(
        null,
      );

      setEditingCommentText(
        "",
      );
    };

  const saveEdit =
    async () => {
      if (
        !editingCommentId
      ) {
        return;
      }

      const content =
        editingCommentText.trim();

      if (!content) {
        Alert.alert(
          "댓글 수정",
          "댓글 내용을 입력해 주세요.",
        );

        return;
      }

      try {
        setCommentErrorMessage("");

        await updateCommentMutation.mutateAsync(
          {
            commentId:
              editingCommentId,
            content,
          },
        );

        cancelEdit();
      } catch {
        setCommentErrorMessage(
          "댓글을 수정하지 못했어요. 잠시 후 다시 시도해 주세요.",
        );

        Alert.alert(
          "댓글 수정",
          "댓글을 수정하지 못했어요.",
        );
      }
    };

  const deleteComment = (
    commentId:
      | number
      | null,
  ) => {
    if (!commentId) {
      return;
    }

    Alert.alert(
      "댓글 삭제",
      "댓글을 삭제할까요?",
      [
        {
          text: "취소",
          style: "cancel",
        },

        {
          text: "삭제",
          style:
            "destructive",

          onPress: () => {
            setCommentErrorMessage("");

            deleteCommentMutation.mutate(
              commentId,
              {
                onError: () => {
                  setCommentErrorMessage(
                    "댓글을 삭제하지 못했어요. 잠시 후 다시 시도해 주세요.",
                  );

                  Alert.alert(
                    "댓글 삭제",
                    "댓글을 삭제하지 못했어요.",
                  );
                },
              },
            );
          },
        },
      ],
    );
  };

  const loadMoreComments =
    () => {
      if (
        !commentsQuery.hasNextPage ||
        commentsQuery.isFetchingNextPage
      ) {
        return;
      }

      void commentsQuery.fetchNextPage();
    };

  const insets =
    useSafeAreaInsets();

  const mediaType =
    post?.type ??
    post?.mediaType ??
    post?.contentType;

  const commentCount =
    post?.commentCount ??
    comments.length;

  const commentIds =
    new Set(
      comments.map(
        (comment) =>
          comment.commentId,
      ),
    );

  const separateMyComments =
    myComments.filter(
      (comment) =>
        comment.commentId == null ||
        !commentIds.has(
          comment.commentId,
        ),
    );

  const commentSheetItems: PostCommentSheetItem[] = [
    ...separateMyComments.map((comment) => ({
      comment,
      isMine: comment.commentId != null,
    })),
    ...comments.map((comment) => ({
      comment,
      isMine:
        comment.isMine ||
        (comment.commentId != null &&
          myCommentIds.has(comment.commentId)) ||
        (currentUserId != null &&
          comment.authorId === currentUserId),
    })),
  ];

  const myProfileImageUrl =
    tone === "band"
      ? post?.profileImageUrl ??
        post?.band?.profileImageUrl
      : myProfilesQuery.data?.fanProfile
          ?.profileImageUrl;

  const closeCommentSheet = () => {
    setIsCommentSheetOpen(false);
    cancelEdit();
    setCommentErrorMessage("");
  };

  // 밴드 모드 상세는 자기 밴드 글이라 신고 메뉴를 두지 않는다.
  const canReportPost =
    tone === "fan" && post != null;

  const submitPostReport = async (
    reportType: PostReportType,
    detail: string,
  ) => {
    try {
      await reportPostMutation.mutateAsync({
        reportType,
        detail: detail || undefined,
      });
    } catch (error) {
      Alert.alert(
        "신고하지 못했어요",
        getApiErrorMessage(
          error,
          "잠시 후 다시 시도해 주세요.",
        ),
      );
      throw error;
    }

    setIsPostReportOpen(false);
    setIsPostReportToastOpen(true);
  };

  const submitCommentReport = async (
    commentId: number,
    reportType: CommentReportType,
  ) => {
    try {
      await reportCommentMutation.mutateAsync({
        commentId,
        reportType,
      });
    } catch (error) {
      Alert.alert(
        "신고하지 못했어요",
        getApiErrorMessage(
          error,
          "잠시 후 다시 시도해 주세요.",
        ),
      );
      throw error;
    }
  };

  return (
    <View style={styles.root}>
    <Screen
      edges={[
        "top",
        "left",
        "right",
      ]}
      contentStyle={{
        ...styles.container,
        backgroundColor:
          getPostBackground(tone),
        paddingBottom:
          insets.bottom,
      }}
    >
      <AppHeader
        title=""
        style={styles.header}
        rightContent={
          canReportPost ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="게시글 메뉴"
              hitSlop={12}
              onPress={() =>
                setIsPostMenuOpen(true)
              }
            >
              <VerticalMoreIcon />
            </Pressable>
          ) : undefined
        }
      />

      {postQuery.isLoading ? (
        <PostDetailSkeleton />
      ) : postQuery.isError ||
        !post ? (
        <PostDetailError
          tone={tone}
          description="삭제되었거나 네트워크 연결이 불안정할 수 있어요."
          onRetry={() =>
            void postQuery.refetch()
          }
        />
      ) : (
        <>
          <PostArticle tone={tone}>
            <PostAuthor
              bandName={
                post.bandName ??
                "밴드"
              }
              imageUrl={
                post.profileImageUrl ??
                post.band
                  ?.profileImageUrl
              }
              createdAt={
                post.createdAt
              }
              onPress={
                tone === "fan" && post.bandId
                  ? () =>
                      router.push(
                        `/fan/bands/${post.bandId}` as Parameters<
                          typeof router.push
                        >[0],
                      )
                  : undefined
              }
            />

            {mediaType !== "TEXT" &&
            mediaUrls.length > 0 ? (
              <PostMedia
                tone={tone}
                imageUrls={
                  mediaUrls
                }
                isVideo={
                  mediaType ===
                  "VIDEO"
                }
                videoPosterUrl={
                  post.thumbnailUrl ??
                  post.videoThumbnailUrl
                }
              />
            ) : null}

            <PostStats
              isLiked={
                post.isLiked
              }
              likeCount={
                post.likeCount ??
                0
              }
              commentCount={
                commentCount
              }
              likeDisabled={
                isLikePending
              }
              onLikePress={() =>
                void toggleLike()
              }
              onCommentPress={() =>
                setIsCommentSheetOpen(true)
              }
            />

            <PostBody
              tone={tone}
              title={
                post.title ??
                "콘텐츠"
              }
              content={
                contentText
              }
              tags={normalizeStringList(
                post.tags,
              )}
            />
          </PostArticle>

          <PostCommentSheet
            open={isCommentSheetOpen}
            tone={tone}
            count={commentCount}
            items={commentSheetItems}
            isLoading={commentsQuery.isLoading}
            isError={commentsQuery.isError}
            isFetchingNextPage={
              commentsQuery.isFetchingNextPage
            }
            hasNextPage={Boolean(
              commentsQuery.hasNextPage,
            )}
            errorMessage={commentErrorMessage}
            myProfileImageUrl={myProfileImageUrl}
            value={
              editingCommentId != null
                ? editingCommentText
                : commentText
            }
            isSubmitting={
              editingCommentId != null
                ? updateCommentMutation.isPending
                : createCommentMutation.isPending
            }
            editingCommentId={editingCommentId}
            onClose={closeCommentSheet}
            onRetry={() =>
              void commentsQuery.refetch()
            }
            onLoadMore={loadMoreComments}
            onChangeText={
              editingCommentId != null
                ? setEditingCommentText
                : setCommentText
            }
            onSubmit={() =>
              void (editingCommentId != null
                ? saveEdit()
                : submitComment())
            }
            onStartEdit={(comment) =>
              beginEditComment(
                comment.commentId,
                comment.content,
              )
            }
            onCancelEdit={cancelEdit}
            onDelete={deleteComment}
            onReport={submitCommentReport}
          />
        </>
      )}
    </Screen>

      <Modal
        visible={isPostMenuOpen}
        transparent
        statusBarTranslucent
        animationType="none"
        onRequestClose={() =>
          setIsPostMenuOpen(false)
        }
      >
        <Pressable
          accessibilityLabel="메뉴 닫기"
          style={styles.menuBackdrop}
          onPress={() =>
            setIsPostMenuOpen(false)
          }
        />
        <View
          style={[
            styles.menu,
            { top: insets.top + 48 },
          ]}
        >
          <Pressable
            accessibilityRole="button"
            style={styles.menuItem}
            onPress={() => {
              setIsPostMenuOpen(false);
              setIsPostReportOpen(true);
            }}
          >
            <ReportWarningIcon />
            <Text style={styles.menuText}>
              신고하기
            </Text>
          </Pressable>
        </View>
      </Modal>

      <PostReportModal
        open={isPostReportOpen}
        onClose={() =>
          setIsPostReportOpen(false)
        }
        onSubmit={submitPostReport}
      />

      <Toast
        open={isPostReportToastOpen}
        message="신고가 접수됐어요"
        bottomOffset={insets.bottom + 28}
        onClose={() =>
          setIsPostReportToastOpen(false)
        }
      />
    </View>
  );
}

function VerticalMoreIcon() {
  return (
    <Svg width={24} height={24} viewBox="0 0 24 24" fill="none">
      <Circle cx={12} cy={5.5} r={1.6} fill={colors.neutral700} />
      <Circle cx={12} cy={12} r={1.6} fill={colors.neutral700} />
      <Circle cx={12} cy={18.5} r={1.6} fill={colors.neutral700} />
    </Svg>
  );
}

const styles =
  StyleSheet.create({
    root: {
      flex: 1,
    },

    menuBackdrop: {
      position: "absolute",
      top: 0,
      right: 0,
      bottom: 0,
      left: 0,
    },

    menu: {
      position: "absolute",
      right: 20,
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
      color: colors.error,
    },

    container: {
      paddingHorizontal: 0,
      paddingTop: 0,
    },

    header: {
      paddingHorizontal: 15,
    },
  });
