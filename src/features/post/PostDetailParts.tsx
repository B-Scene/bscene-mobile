import { useEffect, useState, type ReactNode } from "react";
import {
  Animated,
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Path } from "react-native-svg";

import { AppIcon } from "@/shared/components/AppIcon";
import { ProfileImage } from "@/shared/components/ProfileImage";
import { colors, textStyles } from "@/shared/constants/theme";
import { formatRelativeTime } from "@/shared/utils/formatRelativeTime";

export type PostTone = "fan" | "band";

const ARTICLE_PADDING_X = 25;
// 팬 화면은 12/17 디자인에서 본문·사진 좌우 여백이 20으로 바뀌었다.
const getArticlePaddingX = (tone: PostTone) => (tone === "fan" ? 20 : ARTICLE_PADDING_X);
const MEDIA_HEIGHT = 422;

const TONES = {
  fan: {
    accent: colors.primary400,
    background: colors.primary0,
    tagBackground: colors.primary50,
  },
  band: {
    accent: colors.secondary500,
    background: colors.secondary0,
    tagBackground: colors.secondary100,
  },
} as const;

export const getPostBackground = (tone: PostTone) => TONES[tone].background;

const getPageIndex = (
  event: NativeSyntheticEvent<NativeScrollEvent>,
  pageWidth: number,
  pageCount: number,
) => {
  const index = Math.round(event.nativeEvent.contentOffset.x / pageWidth);

  return Math.min(pageCount - 1, Math.max(0, index));
};

export function PulseView({
  style,
  children,
}: {
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
}) {
  const [opacity] = useState(() => new Animated.Value(1));

  useEffect(() => {
    const animation = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, {
          toValue: 0.5,
          duration: 1000,
          useNativeDriver: true,
        }),
        Animated.timing(opacity, {
          toValue: 1,
          duration: 1000,
          useNativeDriver: true,
        }),
      ]),
    );

    animation.start();

    return () => animation.stop();
  }, [opacity]);

  return (
    <Animated.View style={[style, { opacity }]}>{children}</Animated.View>
  );
}

export function PostDetailSkeleton() {
  return (
    <PulseView style={styles.skeleton}>
      <View style={styles.author}>
        <View style={styles.skeletonAvatar} />
        <View style={styles.authorText}>
          <View style={styles.skeletonName} />
          <View style={styles.skeletonTime} />
        </View>
      </View>
      <View style={styles.skeletonMedia} />
      <View style={styles.stats}>
        <View style={styles.skeletonStat} />
        <View style={styles.skeletonStat} />
      </View>
      <View style={styles.skeletonTitle} />
      <View style={styles.skeletonBody} />
    </PulseView>
  );
}

export function PostDetailError({
  tone,
  description,
  onRetry,
}: {
  tone: PostTone;
  description: string;
  onRetry: () => void;
}) {
  return (
    <View style={styles.error}>
      <Text style={styles.errorTitle}>콘텐츠를 불러오지 못했어요</Text>
      <Text style={styles.errorDescription}>{description}</Text>
      <Pressable
        accessibilityRole="button"
        style={[styles.retryButton, { backgroundColor: TONES[tone].accent }]}
        onPress={onRetry}
      >
        <Text style={styles.retryText}>다시 시도</Text>
      </Pressable>
    </View>
  );
}

export function PostArticle({
  tone = "band",
  children,
}: {
  tone?: PostTone;
  children: ReactNode;
}) {
  return (
    <View style={[styles.article, { paddingHorizontal: getArticlePaddingX(tone) }]}>
      {children}
    </View>
  );
}

export function PostAuthor({
  bandName,
  imageUrl,
  createdAt,
  onPress,
}: {
  bandName: string;
  imageUrl?: string | null;
  createdAt?: string | null;
  onPress?: () => void;
}) {
  return (
    <Pressable
      accessibilityRole={onPress ? "button" : undefined}
      disabled={!onPress}
      style={styles.author}
      onPress={onPress}
    >
      <ProfileImage imageUrl={imageUrl} size={42} variant="band" />
      <View style={styles.authorText}>
        <Text numberOfLines={1} style={styles.bandName}>
          {bandName}
        </Text>
        <Text style={styles.timeAgo}>{formatRelativeTime(createdAt)}</Text>
      </View>
    </Pressable>
  );
}

export function PostMedia({
  tone,
  imageUrls,
  videoPosterUrl,
  isVideo,
}: {
  tone: PostTone;
  imageUrls: string[];
  videoPosterUrl?: string | null;
  isVideo: boolean;
}) {
  const { width: windowWidth } = useWindowDimensions();
  const [activeIndex, setActiveIndex] = useState(0);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const mediaWidth = windowWidth - getArticlePaddingX(tone) * 2;

  if (isVideo) {
    return (
      <View style={styles.media}>
        {videoPosterUrl ? (
          <Image
            source={{ uri: videoPosterUrl }}
            resizeMode="cover"
            style={styles.mediaImage}
          />
        ) : null}
      </View>
    );
  }

  return (
    <>
      <ScrollView
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        scrollEventThrottle={16}
        style={styles.media}
        onScroll={(event) =>
          setActiveIndex(getPageIndex(event, mediaWidth, imageUrls.length))
        }
      >
        {imageUrls.map((url, index) => (
          <Pressable
            key={`${url}-${index}`}
            accessibilityRole="imagebutton"
            accessibilityLabel={`콘텐츠 이미지 ${index + 1}`}
            style={{ width: mediaWidth, height: MEDIA_HEIGHT }}
            onPress={() => setLightboxIndex(index)}
          >
            <Image
              source={{ uri: url }}
              resizeMode="cover"
              style={styles.mediaImage}
            />
          </Pressable>
        ))}
      </ScrollView>

      {imageUrls.length > 1 ? (
        <View style={styles.dots}>
          {imageUrls.map((url, index) => (
            <View
              key={`${url}-dot-${index}`}
              style={[
                styles.dot,
                index === activeIndex && {
                  backgroundColor: TONES[tone].accent,
                },
              ]}
            />
          ))}
        </View>
      ) : null}

      {lightboxIndex !== null ? (
        <PostLightbox
          images={imageUrls}
          initialIndex={lightboxIndex}
          onClose={() => setLightboxIndex(null)}
        />
      ) : null}
    </>
  );
}

function PostLightbox({
  images,
  initialIndex,
  onClose,
}: {
  images: string[];
  initialIndex: number;
  onClose: () => void;
}) {
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [currentIndex, setCurrentIndex] = useState(initialIndex);

  return (
    <Modal
      visible
      transparent
      statusBarTranslucent
      animationType="fade"
      onRequestClose={onClose}
    >
      <View style={styles.lightbox}>
        <ScrollView
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          scrollEventThrottle={16}
          contentOffset={{ x: initialIndex * width, y: 0 }}
          onScroll={(event) =>
            setCurrentIndex(getPageIndex(event, width, images.length))
          }
        >
          {images.map((url, index) => (
            <Pressable
              key={`${url}-${index}`}
              style={[styles.lightboxPage, { width }]}
              onPress={onClose}
            >
              <Image
                source={{ uri: url }}
                resizeMode="contain"
                style={styles.lightboxImage}
              />
            </Pressable>
          ))}
        </ScrollView>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="닫기"
          style={[styles.lightboxClose, { top: insets.top + 16 }]}
          onPress={onClose}
        >
          <Svg width={20} height={20} viewBox="0 0 24 24" fill="none">
            <Path
              d="M6 6L18 18M18 6L6 18"
              stroke={colors.white}
              strokeWidth={2}
              strokeLinecap="round"
            />
          </Svg>
        </Pressable>

        {images.length > 1 ? (
          <View
            style={[styles.lightboxDots, { paddingBottom: insets.bottom + 24 }]}
          >
            {images.map((url, index) => (
              <View
                key={`${url}-lightbox-dot-${index}`}
                style={[
                  styles.lightboxDot,
                  index === currentIndex && styles.lightboxDotActive,
                ]}
              />
            ))}
          </View>
        ) : null}
      </View>
    </Modal>
  );
}

export function PostStats({
  isLiked = false,
  likeCount,
  commentCount,
  likeDisabled,
  onLikePress,
  onCommentPress,
}: {
  isLiked?: boolean;
  likeCount: number;
  commentCount: number;
  likeDisabled?: boolean;
  onLikePress?: () => void;
  onCommentPress?: () => void;
}) {
  return (
    <View style={styles.stats}>
      <Pressable
        accessibilityRole={onLikePress ? "button" : undefined}
        accessibilityLabel={isLiked ? "좋아요 취소" : "좋아요"}
        accessibilityState={{ selected: isLiked }}
        disabled={likeDisabled || !onLikePress}
        style={styles.stat}
        onPress={onLikePress}
      >
        <AppIcon name={isLiked ? "postHeartLiked" : "postHeart"} size={25} />
        <Text style={styles.statText}>{likeCount}</Text>
      </Pressable>

      <Pressable
        accessibilityRole={onCommentPress ? "button" : undefined}
        accessibilityLabel="댓글 보기"
        disabled={!onCommentPress}
        hitSlop={8}
        style={styles.stat}
        onPress={onCommentPress}
      >
        <AppIcon name="postComment" size={20} />
        <Text style={styles.statText}>{commentCount}</Text>
      </Pressable>
    </View>
  );
}

export function PostBody({
  tone,
  title,
  content,
  tags,
}: {
  tone: PostTone;
  title: string;
  content?: string | null;
  tags: string[];
}) {
  const { accent, tagBackground } = TONES[tone];

  return (
    <View style={styles.body}>
      <Text style={styles.title}>{title}</Text>

      {content?.trim() ? <Text style={styles.content}>{content}</Text> : null}

      {tags.length > 0 ? (
        <View style={styles.tags}>
          {tags.map((tag) => (
            <View
              key={tag}
              style={[styles.tag, { backgroundColor: tagBackground }]}
            >
              <Text style={[styles.tagText, { color: accent }]}>{tag}</Text>
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  skeleton: {
    paddingHorizontal: ARTICLE_PADDING_X,
    paddingTop: 24,
  },
  skeletonAvatar: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: colors.neutral300,
  },
  skeletonName: {
    width: 120,
    height: 18,
    borderRadius: 4,
    backgroundColor: colors.neutral300,
  },
  skeletonTime: {
    width: 72,
    height: 12,
    marginTop: 8,
    borderRadius: 4,
    backgroundColor: colors.neutral300,
  },
  skeletonMedia: {
    width: "100%",
    height: MEDIA_HEIGHT,
    marginTop: 24,
    backgroundColor: colors.neutral300,
  },
  skeletonStat: {
    width: 48,
    height: 20,
    borderRadius: 4,
    backgroundColor: colors.neutral300,
  },
  skeletonTitle: {
    width: 220,
    height: 20,
    marginTop: 16,
    borderRadius: 4,
    backgroundColor: colors.neutral300,
  },
  skeletonBody: {
    width: "100%",
    height: 56,
    marginTop: 12,
    borderRadius: 4,
    backgroundColor: colors.neutral300,
  },
  error: {
    minHeight: 420,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: ARTICLE_PADDING_X,
  },
  errorTitle: {
    ...textStyles.label1,
    color: colors.neutral900,
    textAlign: "center",
  },
  errorDescription: {
    ...textStyles.caption2,
    marginTop: 8,
    color: colors.neutral600,
    textAlign: "center",
  },
  retryButton: {
    height: 38,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 20,
    borderRadius: 8,
    paddingHorizontal: 20,
  },
  retryText: {
    ...textStyles.body1,
    color: colors.white,
  },
  article: {
    backgroundColor: colors.white,
    paddingHorizontal: ARTICLE_PADDING_X,
    paddingVertical: 24,
  },
  author: {
    flexDirection: "row",
    alignItems: "center",
    gap: 16,
  },
  authorText: {
    flex: 1,
    minWidth: 0,
  },
  bandName: {
    ...textStyles.label1,
    color: colors.neutral900,
  },
  timeAgo: {
    ...textStyles.caption3,
    marginTop: 4,
    color: colors.neutral600,
  },
  media: {
    width: "100%",
    height: MEDIA_HEIGHT,
    flexGrow: 0,
    marginTop: 24,
    backgroundColor: colors.neutral300,
  },
  mediaImage: {
    width: "100%",
    height: "100%",
  },
  dots: {
    flexDirection: "row",
    justifyContent: "center",
    gap: 4,
    marginTop: 8,
  },
  dot: {
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.neutral400,
  },
  lightbox: {
    flex: 1,
    backgroundColor: colors.neutral900,
  },
  lightboxPage: {
    height: "100%",
    alignItems: "center",
    justifyContent: "center",
  },
  lightboxImage: {
    width: "100%",
    height: "100%",
  },
  lightboxClose: {
    position: "absolute",
    right: 16,
    width: 36,
    height: 36,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 18,
    backgroundColor: "rgba(41, 41, 41, 0.6)",
  },
  lightboxDots: {
    flexDirection: "row",
    justifyContent: "center",
    gap: 6,
  },
  lightboxDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: "rgba(255, 255, 255, 0.4)",
  },
  lightboxDotActive: {
    backgroundColor: colors.white,
  },
  stats: {
    flexDirection: "row",
    alignItems: "center",
    gap: 24,
    marginTop: 24,
  },
  stat: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  statText: {
    ...textStyles.caption3,
    color: colors.neutral900,
  },
  body: {
    marginTop: 16,
  },
  title: {
    ...textStyles.body1,
    color: colors.neutral900,
  },
  content: {
    ...textStyles.caption2,
    marginTop: 8,
    color: colors.neutral900,
  },
  tags: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginTop: 16,
  },
  tag: {
    height: 26,
    minWidth: 51,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 13,
    paddingHorizontal: 15,
  },
  tagText: {
    ...textStyles.caption3,
  },
});
