import { router, useLocalSearchParams } from "expo-router";
import * as ImagePicker from "expo-image-picker";
import { useState } from "react";
import { Alert, Pressable, StyleSheet, Text, View } from "react-native";

import { uploadMediaAsset } from "@/api/media/media";
import {
  MAX_TAGS,
  MediaSourceSheet,
  RegisterComplete,
  TagInput,
} from "@/features/band/BandFormParts";
import { SubmitButton } from "@/features/my/MyFormParts";
import {
  useBandPostQuery,
  useCreateBandPost,
  useUpdateBandPost,
} from "@/hooks/api/band/useBand";
import { useActiveBandId } from "@/hooks/api/user/useMyProfiles";
import { AppHeader } from "@/shared/components/AppHeader";
import {
  BandTextArea,
  BandTextInput,
  DESCRIPTION_LIMIT,
  FormField,
  LinkField,
  isValidLink,
} from "@/shared/components/band/BandFields";
import {
  FilePicker,
  MAX_PHOTOS,
  PhotoUploadList,
  ThumbnailUpload,
} from "@/shared/components/band/BandMedia";
import { AppState } from "@/shared/components/AppState";
import { Screen } from "@/shared/components/Screen";
import { colors, textStyles } from "@/shared/constants/theme";
import { getApiErrorMessage } from "@/shared/utils/getApiErrorMessage";
import type {
  CreatePostRequest,
  PostDetailResponse,
  PostType,
  UpdatePostRequest,
} from "@/types/band/post";

type ContentTypeLabel = "사진" | "글" | "영상";

const CONTENT_TYPES: { label: ContentTypeLabel; value: PostType }[] = [
  { label: "사진", value: "PHOTO" },
  { label: "글", value: "TEXT" },
  { label: "영상", value: "VIDEO" },
];

const TYPE_TO_LABEL: Record<PostType, ContentTypeLabel> = {
  PHOTO: "사진",
  TEXT: "글",
  VIDEO: "영상",
};

const parseRouteId = (value?: string | string[]) => {
  const rawValue = Array.isArray(value) ? value[0] : value;
  const parsed = Number(rawValue);

  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
};

type MediaAsset = {
  uri: string;
  fileName?: string | null;
  mimeType?: string | null;
  fileSize?: number;
  remote?: boolean;
};

function resolveMedia(asset: MediaAsset, category: "POST" | "POST_THUMBNAIL") {
  return asset.remote ? asset.uri : uploadMediaAsset({ ...asset, category });
}

export function BandContentFormScreen() {
  const params = useLocalSearchParams<{ postId?: string }>();
  const postId = parseRouteId(params.postId);
  const isEditMode = Boolean(postId);
  const activeBandQuery = useActiveBandId();
  const postQuery = useBandPostQuery(postId);
  const bandId = activeBandQuery.activeBandId;

  if (activeBandQuery.isLoading || (isEditMode && postQuery.isLoading)) {
    return (
      <Screen contentStyle={styles.container}>
        <AppHeader title={isEditMode ? "콘텐츠 수정" : "콘텐츠 등록"} style={styles.header} />
        <AppState loading title="콘텐츠 정보를 준비하는 중이에요" />
      </Screen>
    );
  }

  if (!bandId) {
    return (
      <Screen contentStyle={styles.container}>
        <AppHeader title={isEditMode ? "콘텐츠 수정" : "콘텐츠 등록"} style={styles.header} />
        <AppState
          title="등록된 밴드를 찾지 못했어요"
          description="밴드 프로필을 먼저 확인해 주세요."
        />
      </Screen>
    );
  }

  if (isEditMode && (postQuery.isError || !postQuery.data)) {
    return (
      <Screen contentStyle={styles.container}>
        <AppHeader title="콘텐츠 수정" style={styles.header} />
        <AppState
          title="콘텐츠를 불러오지 못했어요"
          description="삭제되었거나 네트워크 연결이 불안정할 수 있어요."
          actionLabel="다시 시도"
          onAction={() => void postQuery.refetch()}
        />
      </Screen>
    );
  }

  return (
    <ContentForm
      key={postId ?? "new"}
      bandId={bandId}
      postId={postId}
      initialPost={postQuery.data}
    />
  );
}

function ContentForm({
  bandId,
  postId,
  initialPost,
}: {
  bandId: number;
  postId: number | null;
  initialPost?: PostDetailResponse;
}) {
  const isEditMode = Boolean(postId && initialPost);
  const createPost = useCreateBandPost(bandId);
  const updatePost = useUpdateBandPost(postId);
  const [type, setType] = useState<PostType | null>(initialPost?.type ?? null);
  const [title, setTitle] = useState(initialPost?.title ?? "");
  const [description, setDescription] = useState(initialPost?.description ?? "");
  const [photos, setPhotos] = useState<MediaAsset[]>(() =>
    initialPost?.type === "PHOTO"
      ? (initialPost.mediaUrls ?? []).map((uri) => ({ uri, remote: true }))
      : [],
  );
  const [video, setVideo] = useState<MediaAsset | null>(() =>
    initialPost?.type === "VIDEO" && initialPost.mediaUrls?.length
      ? { uri: initialPost.mediaUrls[0], fileName: "기존 영상", remote: true }
      : null,
  );
  const [videoUrl, setVideoUrl] = useState("");
  const [thumbnail, setThumbnail] = useState<MediaAsset | null>(() =>
    initialPost?.type === "VIDEO" && initialPost.thumbnailUrl
      ? { uri: initialPost.thumbnailUrl, remote: true }
      : null,
  );
  const [thumbnailUrl, setThumbnailUrl] = useState("");
  const [tags, setTags] = useState(initialPost?.tags ?? []);
  const [isSourceSheetOpen, setIsSourceSheetOpen] = useState(false);
  const [showErrors, setShowErrors] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [completedPostId, setCompletedPostId] = useState<number | null>(null);
  const typeError = showErrors && !type;
  const titleError = showErrors && !title.trim();
  const videoLinkError = !video && !!videoUrl.trim() && !isValidLink(videoUrl);
  const thumbnailLinkError =
    !thumbnail && !!thumbnailUrl.trim() && !isValidLink(thumbnailUrl);
  const invalidVideoLinks = type === "VIDEO" && (videoLinkError || thumbnailLinkError);
  const descriptionTooLong =
    description.length > DESCRIPTION_LIMIT && description !== initialPost?.description;
  const isValid = Boolean(type && title.trim() && !invalidVideoLinks && !descriptionTooLong);
  const isSubmitting = createPost.isPending || updatePost.isPending || uploading;
  const previewUri = thumbnail?.uri;

  const requestImagePermission = async (camera: boolean) => {
    const permission = camera
      ? await ImagePicker.requestCameraPermissionsAsync()
      : await ImagePicker.requestMediaLibraryPermissionsAsync();

    if (!permission.granted) {
      Alert.alert(
        "권한 필요",
        camera ? "카메라 권한이 필요해요." : "사진 접근 권한이 필요해요.",
      );

      return false;
    }

    return true;
  };

  const pickMedia = async (camera: boolean) => {
    const remaining = MAX_PHOTOS - photos.length;

    if (remaining <= 0 || !(await requestImagePermission(camera))) {
      return;
    }

    const result = camera
      ? await ImagePicker.launchCameraAsync({
          mediaTypes: ["images"],
          allowsEditing: true,
          aspect: [4, 3],
          quality: 0.85,
        })
      : await ImagePicker.launchImageLibraryAsync({
          mediaTypes: type === null ? ["images", "videos"] : ["images"],
          allowsMultipleSelection: true,
          selectionLimit: remaining,
          quality: 0.85,
        });

    if (result.canceled || result.assets.length === 0) {
      return;
    }

    if (result.assets.some((asset) => (asset.fileSize ?? 0) > 500 * 1024 * 1024)) {
      Alert.alert("파일 선택", "500MB 이하의 파일을 선택해주세요.");
      return;
    }
    const pickedVideo = result.assets.find(
      (item) => item.type === "video" || item.mimeType?.startsWith("video/"),
    );
    if (pickedVideo) {
      if (result.assets.length !== 1) {
        Alert.alert("파일 선택", "사진 여러 장 또는 영상 한 개를 선택해주세요.");
        return;
      }
      setVideo(pickedVideo);
      setType("VIDEO");
      return;
    }
    setPhotos((previous) => [...previous, ...result.assets].slice(0, MAX_PHOTOS));
    setType("PHOTO");
  };

  const pickVideoAsset = async (target: "video" | "thumbnail") => {
    if (!(await requestImagePermission(false))) return;
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: target === "video" ? ["videos"] : ["images"],
    });
    if (result.canceled) return;
    const asset = result.assets[0];
    if (!asset) return;
    if ((asset.fileSize ?? 0) > 500 * 1024 * 1024) {
      Alert.alert("파일 선택", "500MB 이하의 파일을 선택해주세요.");
      return;
    }
    if (target === "video") {
      setVideo(asset);
      setVideoUrl("");
    } else {
      setThumbnail(asset);
      setThumbnailUrl("");
    }
  };

  const selectMedia = async (pick: () => Promise<void>) => {
    try {
      await pick();
    } catch {
      Alert.alert("파일 선택", "파일을 불러오지 못했어요. 다시 선택해주세요.");
    }
  };

  const submit = async () => {
    if (!type || !isValid) {
      setShowErrors(true);
      return;
    }

    const onSuccess = (nextPostId: number) => {
      setCompletedPostId(nextPostId);
    };

    try {
      setSubmitError(null);
      setUploading(true);

      let nextMediaUrls: string[] = [];
      let nextThumbnailUrl: string | undefined;
      if (type === "PHOTO") {
        for (const photo of photos) {
          nextMediaUrls.push(await resolveMedia(photo, "POST"));
        }
        const originalCover = initialPost?.thumbnailUrl;
        nextThumbnailUrl =
          originalCover && !initialPost.mediaUrls?.includes(originalCover)
            ? originalCover
            : nextMediaUrls[0];
      } else if (type === "VIDEO") {
        if (video?.remote) nextMediaUrls = initialPost?.mediaUrls ?? [];
        else if (video) nextMediaUrls = [await resolveMedia(video, "POST")];
        else if (videoUrl.trim()) nextMediaUrls = [videoUrl.trim()];
        nextThumbnailUrl = thumbnail
          ? await resolveMedia(thumbnail, "POST_THUMBNAIL")
          : thumbnailUrl.trim();
      }
      const commonPayload = {
        title: title.trim(),
        description: description.trim() || undefined,
        mediaUrls:
          nextMediaUrls.length || (isEditMode && type !== "TEXT") ? nextMediaUrls : undefined,
        tags: tags.length > 0 ? tags : undefined,
        thumbnailUrl:
          nextThumbnailUrl ||
          (type === "PHOTO" && initialPost?.thumbnailUrl ? "" : undefined),
      };

      if (isEditMode && postId) {
        const result = await updatePost.mutateAsync(
          commonPayload satisfies UpdatePostRequest,
        );
        onSuccess(result.postId);
        return;
      }

      const result = await createPost.mutateAsync({
        ...commonPayload,
        type,
      } satisfies CreatePostRequest);
      onSuccess(result.postId);
    } catch (error) {
      setSubmitError(getApiErrorMessage(error, "저장에 실패했어요. 다시 시도해주세요"));
    } finally {
      setUploading(false);
    }
  };

  if (completedPostId !== null) {
    return (
      <Screen contentStyle={styles.completeContainer}>
        <RegisterComplete
          title={isEditMode ? "콘텐츠가 수정됐어요" : "콘텐츠가 업로드됐어요"}
          description={
            isEditMode ? "변경사항이 저장됐어요" : "콘텐츠 탭에서 확인할 수 있어요"
          }
          rows={[
            { label: "콘텐츠", value: type ? TYPE_TO_LABEL[type] : "" },
            { label: "콘텐츠 제목", value: title },
          ]}
          primaryLabel="콘텐츠 보기"
          onHome={() => router.replace("/band/home")}
          onPrimary={() =>
            router.replace(
              `/band/home/contents/${completedPostId}` as Parameters<
                typeof router.replace
              >[0],
            )
          }
        />
      </Screen>
    );
  }

  return (
    <Screen contentStyle={styles.container}>
      <AppHeader title={isEditMode ? "콘텐츠 수정" : "콘텐츠 등록"} style={styles.header} />

      <View style={styles.body}>
        {type === "VIDEO" ? (
          <FilePicker
            formats="MP4 · MOV"
            disabled={isSubmitting}
            file={
              video
                ? {
                    name: video.fileName || "영상",
                    status: video.fileSize
                      ? (video.fileSize / 1024 / 1024).toFixed(1) + " MB · 선택 완료"
                      : "선택 완료",
                    previewUri,
                  }
                : undefined
            }
            onPick={() => void selectMedia(() => pickVideoAsset("video"))}
            onRemove={() => setVideo(null)}
          />
        ) : type !== "TEXT" ? (
          <View style={styles.upload}>
            <FilePicker
              formats={type === "PHOTO" ? "JPG · PNG" : undefined}
              disabled={isSubmitting || photos.length >= MAX_PHOTOS}
              onPick={() => setIsSourceSheetOpen(true)}
            />
            <PhotoUploadList
              photos={photos}
              disabled={isSubmitting}
              onRemove={(index) => setPhotos((items) => items.filter((_, i) => i !== index))}
              onMove={(from, to) =>
                setPhotos((items) => {
                  const next = [...items];
                  next.splice(to, 0, ...next.splice(from, 1));
                  return next;
                })
              }
            />
          </View>
        ) : null}

        <View style={styles.formFields}>
          <FormField label="콘텐츠" required error={typeError}>
            <View style={styles.typeRow}>
              {CONTENT_TYPES.map((item) => (
                <Pressable
                  key={item.value}
                  accessibilityRole="button"
                  disabled={isEditMode || isSubmitting}
                  style={[
                    styles.typeButton,
                    type === item.value
                      ? styles.typeButtonSelected
                      : typeError
                      ? styles.typeButtonError
                      : styles.typeButtonIdle,
                    isEditMode && styles.typeButtonDisabled,
                  ]}
                  onPress={() => setType(item.value)}
                >
                  <Text
                    style={[
                      styles.typeButtonText,
                      type === item.value && styles.typeButtonTextSelected,
                      type !== item.value && typeError && styles.typeButtonTextError,
                    ]}
                  >
                    {item.label}
                  </Text>
                </Pressable>
              ))}
            </View>
            {isEditMode ? (
              <Text style={styles.helpText}>콘텐츠 타입은 수정할 수 없어요</Text>
            ) : null}
          </FormField>

          <FormField label="콘텐츠 제목" required error={titleError}>
            <BandTextInput
              value={title}
              placeholder="콘텐츠 제목을 입력하세요"
              error={titleError}
              onChangeText={setTitle}
            />
          </FormField>

          <FormField label="설명" error={descriptionTooLong && "300자 이내로 입력해주세요"}>
            <BandTextArea
              value={description}
              error={descriptionTooLong}
              placeholder="콘텐츠에 대한 설명을 입력하세요"
              onChangeText={setDescription}
            />
          </FormField>

          {type === "VIDEO" && (
            <>
              {!video && (
                <FormField label="영상 URL">
                  <LinkField
                    value={videoUrl}
                    placeholder="영상 URL을 입력해주세요"
                    onChangeText={setVideoUrl}
                    error={showErrors ? videoLinkError : undefined}
                  />
                </FormField>
              )}
              <FormField label="썸네일 이미지">
                <ThumbnailUpload
                  file={
                    previewUri
                      ? {
                          name:
                            thumbnail?.fileName || previewUri.split("/").pop() || "썸네일",
                          previewUri,
                        }
                      : undefined
                  }
                  disabled={isSubmitting}
                  onPick={() => void selectMedia(() => pickVideoAsset("thumbnail"))}
                />
                {!thumbnail && (
                  <LinkField
                    value={thumbnailUrl}
                    placeholder="대표 이미지 URL을 입력해주세요"
                    onChangeText={setThumbnailUrl}
                    error={showErrors ? thumbnailLinkError : undefined}
                  />
                )}
              </FormField>
            </>
          )}

          <FormField label={`태그 (최대 ${MAX_TAGS}개)`}>
            <TagInput tags={tags} onChange={setTags} />
          </FormField>
        </View>
      </View>

      <View style={styles.submitArea}>
        {submitError ? <Text style={styles.submitError}>{submitError}</Text> : null}

        <SubmitButton
          tone="secondary"
          label={uploading ? "업로드 중..." : isEditMode ? "수정 완료" : "콘텐츠 등록"}
          active={isValid && !isSubmitting}
          disabled={isSubmitting}
          onPress={() => void submit()}
        />
      </View>

      <MediaSourceSheet
        open={isSourceSheetOpen}
        onClose={() => setIsSourceSheetOpen(false)}
        onSelect={(camera) => void selectMedia(() => pickMedia(camera))}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingHorizontal: 0,
    paddingTop: 0,
    paddingBottom: 24,
    backgroundColor: colors.white,
  },
  completeContainer: {
    paddingHorizontal: 0,
    paddingVertical: 0,
  },
  header: {
    paddingHorizontal: 15,
  },
  body: {
    gap: 24,
    paddingHorizontal: 20,
    paddingTop: 24,
  },
  upload: {
    gap: 12,
  },
  formFields: {
    gap: 16,
  },
  typeRow: {
    flexDirection: "row",
    gap: 8,
  },
  typeButton: {
    width: 56,
    height: 26,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 8,
  },
  typeButtonSelected: {
    backgroundColor: colors.secondary500,
  },
  typeButtonIdle: {
    backgroundColor: colors.neutral300,
  },
  typeButtonError: {
    borderWidth: 1,
    borderColor: colors.error,
  },
  typeButtonDisabled: {
    opacity: 0.6,
  },
  typeButtonText: {
    ...textStyles.caption3,
    color: colors.neutral600,
  },
  typeButtonTextSelected: {
    color: colors.white,
  },
  typeButtonTextError: {
    color: colors.error,
  },
  helpText: {
    ...textStyles.body5,
    color: colors.neutral500,
  },
  submitArea: {
    gap: 8,
    marginTop: 18,
    paddingHorizontal: 20,
  },
  submitError: {
    ...textStyles.body5,
    color: colors.error,
    textAlign: "center",
  },
});
