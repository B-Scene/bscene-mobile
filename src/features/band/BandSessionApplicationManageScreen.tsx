import { MarqueeText } from "@/shared/components/MarqueeText";
import { ApiSkeleton } from "@/shared/components/ApiSkeleton";
import { uploadMediaAsset } from "@/api/media/media";
import { Image } from "expo-image";
import { router, useFocusEffect } from "expo-router";
import {
  Fragment,
  useCallback,
  useMemo,
  useState,
} from "react";
import {
  Alert,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

import {
  useDeleteSessionApplicationMutation,
  useMySessionApplicationSummaryQuery,
  useUpdateSessionApplicationVisibilityMutation,
} from "@/hooks/api/session/useSessionApplication";
import { useInterestedRecruitmentsQuery } from "@/features/session/history/sessionHistoryApi";
import {
  SessionPageHeader,
  SessionTabs,
  type SessionTabId,
} from "@/features/session/SessionHomeParts";
import { ProfileImage } from "@/shared/components/ProfileImage";
import {
  FanEntryGuide,
  useFanEntryGuide,
  useFanGuideAnchor,
} from "@/features/fan/FanEntryGuide";
import { useProfileImageSelection } from "@/features/my/useProfileImageSelection";
import {
  useFanInformationQuery,
  useUpdateFanInformation,
} from "@/hooks/api/user/useFanInformation";
import { Screen } from "@/shared/components/Screen";
import { colors, shadows, textStyles } from "@/shared/constants/theme";
import type { SessionApplicationSummaryItem } from "@/types/session/sessionApplication";

const PROFILE_CAMERA_ICON = require("../../../assets/images/band/session/application-profile-camera.svg");
const PROFILE_PENCIL_ICON = require("../../../assets/images/band/session/application-profile-pencil.svg");

const isDefaultApplication = (
  application: SessionApplicationSummaryItem,
) => {
  const purpose = application.purpose.trim().toUpperCase();
  const title = application.title.trim().toUpperCase();

  return (
    purpose === "기본" ||
    purpose === "DEFAULT" ||
    purpose === "BASIC" ||
    title === "기본" ||
    title === "DEFAULT" ||
    title === "BASIC"
  );
};

const formatDisplayDate = (value: string) => {
  if (!value) {
    return "";
  }

  if (value.includes("작성") || value.includes("수정")) {
    return value;
  }

  if (value.includes("T")) {
    return `${value.slice(0, 10)} 작성`;
  }

  return value;
};

export function BandSessionApplicationManageScreen() {
  const query = useMySessionApplicationSummaryQuery();
  const refetchSummary = query.refetch;
  const deleteMutation = useDeleteSessionApplicationMutation();
  const visibilityMutation =
    useUpdateSessionApplicationVisibilityMutation();
  const scrapQuery = useInterestedRecruitmentsQuery(100);
  const profileInformationQuery = useFanInformationQuery();
  const updateProfileMutation = useUpdateFanInformation();
  const profileImageSelection = useProfileImageSelection();
  const [guideTargetsLaidOut, setGuideTargetsLaidOut] = useState(false);
  const [isEditingNickname, setIsEditingNickname] = useState(false);
  const [nicknameDraft, setNicknameDraft] = useState("");
  const [profileImagePreview, setProfileImagePreview] = useState<
    string | null
  >(null);
  const [isProfileImageUploading, setIsProfileImageUploading] =
    useState(false);
  const profileImageAnchor = useFanGuideAnchor();
  const profileEditAnchor = useFanGuideAnchor();
  const historyAnchor = useFanGuideAnchor();
  const createAnchor = useFanGuideAnchor();

  const summary = query.data;
  const applications = summary?.applications ?? [];
  const hasApplications = applications.length > 0;
  const isActionPending =
    deleteMutation.isPending || visibilityMutation.isPending;
  const isProfilePending =
    updateProfileMutation.isPending || isProfileImageUploading;
  const guide = useFanEntryGuide(
    "bandSessionApplications",
    guideTargetsLaidOut && !query.isLoading && !query.isError,
    false,
  );
  const guideSteps = useMemo(
    () => [
      [
        {
          anchor: profileEditAnchor,
          padding: 7,
          radius: 20,
          labelPosition: "right",
          label: "이름을\n수정할 수 있어요",
          labelWidth: 100,
        },
        {
          anchor: profileImageAnchor,
          padding: 7,
          radius: 30,
          labelPosition: "below",
          label: "프로필 사진을\n수정할 수 있어요",
          labelWidth: 112,
          labelOffsetX: -8,
        },
        {
          anchor: historyAnchor,
          padding: 4,
          radius: 10,
          labelPosition: "below",
          label: "지원한 공고, 스크랩한 공고, 최근 본 공고를\n확인할 수 있어요",
          labelWidth: 250,
        },
        {
          anchor: createAnchor,
          padding: 5,
          radius: 12,
          labelPosition: "below",
          label: "모집 공고에 지원할\n지원서를 작성해보세요!",
          labelWidth: 170,
        },
      ] as const,
    ],
    [createAnchor, historyAnchor, profileEditAnchor, profileImageAnchor],
  );

  useFocusEffect(
    useCallback(() => {
      void refetchSummary();
    }, [refetchSummary]),
  );

  const createApplication = () => {
    router.push(
      "/band/session/applications/form" as Parameters<typeof router.push>[0],
    );
  };

  const getProfileInformation = async () => {
    if (profileInformationQuery.data) {
      return profileInformationQuery.data;
    }

    const result = await profileInformationQuery.refetch();

    if (!result.data) {
      throw new Error("프로필 정보를 불러오지 못했어요.");
    }

    return result.data;
  };

  const saveNickname = async () => {
    if (isProfilePending) return;

    const nickname = nicknameDraft.trim();

    if (!nickname) {
      Alert.alert("프로필 수정", "이름을 입력해 주세요.");
      return;
    }

    try {
      const profile = await getProfileInformation();

      await updateProfileMutation.mutateAsync({
        nickname,
        genres: profile.genres,
        regions: profile.regions,
      });
      await refetchSummary();
      setIsEditingNickname(false);
    } catch {
      Alert.alert("프로필 수정", "이름을 저장하지 못했어요.");
    }
  };

  const updateProfileImage = async (source: "gallery" | "camera") => {
    if (isProfilePending) return;

    const selectedImage =
      source === "gallery"
        ? await profileImageSelection.pickFromGallery()
        : await profileImageSelection.takePhoto();

    if (!selectedImage) return;

    setProfileImagePreview(selectedImage.uri);

    try {
      setIsProfileImageUploading(true);
      const [profile, uploadedUrl] = await Promise.all([
        getProfileInformation(),
        uploadMediaAsset({
          category: "USER_PROFILE",
          uri: selectedImage.uri,
          fileName: selectedImage.fileName,
          mimeType: selectedImage.mimeType,
        }),
      ]);

      await updateProfileMutation.mutateAsync({
        nickname: profile.nickname,
        genres: profile.genres,
        regions: profile.regions,
        profileImageUrl: uploadedUrl,
      });
      await refetchSummary();
    } catch {
      Alert.alert("프로필 수정", "프로필 사진을 저장하지 못했어요.");
    } finally {
      setIsProfileImageUploading(false);
      setProfileImagePreview(null);
    }
  };

  const deleteProfileImage = async () => {
    if (isProfilePending) return;

    try {
      const profile = await getProfileInformation();

      await updateProfileMutation.mutateAsync({
        nickname: profile.nickname,
        genres: profile.genres,
        regions: profile.regions,
        deleteProfileImage: true,
      });
      await refetchSummary();
    } catch {
      Alert.alert("프로필 수정", "프로필 사진을 삭제하지 못했어요.");
    }
  };

  const openProfileImageActions = () => {
    if (isProfilePending) return;

    Alert.alert("프로필 사진 수정", "사진을 선택해 주세요.", [
      {
        text: "앨범에서 선택",
        onPress: () => void updateProfileImage("gallery"),
      },
      {
        text: "카메라로 촬영",
        onPress: () => void updateProfileImage("camera"),
      },
      {
        text: "기본 이미지로 변경",
        style: "destructive",
        onPress: () => void deleteProfileImage(),
      },
      { text: "취소", style: "cancel" },
    ]);
  };

  const handleTabChange = (tab: SessionTabId) => {
    if (tab === "applications") return;

    router.replace(
      (tab === "find" ? "/band/session?tab=find" : "/band/session") as Parameters<
        typeof router.replace
      >[0],
    );
  };

  const deleteApplication = (application: SessionApplicationSummaryItem) => {
    Alert.alert(
      "지원서 삭제",
      `"${application.title}" 지원서를 삭제할까요?`,
      [
        {
          text: "취소",
          style: "cancel",
        },
        {
          text: "삭제",
          style: "destructive",
          onPress: () => {
            void (async () => {
              try {
                await deleteMutation.mutateAsync(
                  application.sessionApplicationId,
                );
              } catch {
                Alert.alert("지원서 삭제", "지원서를 삭제하지 못했어요.");
              }
            })();
          },
        },
      ],
    );
  };

  const toggleVisibility = (
    application: SessionApplicationSummaryItem,
    nextValue: boolean,
  ) => {
    void (async () => {
      try {
        await visibilityMutation.mutateAsync({
          sessionApplicationId: application.sessionApplicationId,
          body: {
            isPublic: nextValue,
          },
        });
      } catch {
        Alert.alert("지원서 공개 설정", "공개 상태를 변경하지 못했어요.");
      }
    })();
  };

  return (
    <Screen edges={["top", "left", "right"]} contentStyle={styles.container}>
      <SessionPageHeader
        showSearch={false}
        onSearch={() => undefined}
        onMessages={() =>
          router.push(
            "/band/session/messages" as Parameters<typeof router.push>[0],
          )
        }
      />
      <SessionTabs activeTab="applications" onTabChange={handleTabChange} />

      {query.isLoading ? (
        <View style={styles.state}>
          <ApiSkeleton label="내 지원서를 불러오고 있어요" />
        </View>
      ) : query.isError ? (
        <View style={styles.state}>
          <Text style={styles.stateText}>내 지원서를 불러오지 못했어요</Text>
          <Pressable
            accessibilityRole="button"
            style={styles.retryButton}
            onPress={() => void query.refetch()}
          >
            <Text style={styles.retryText}>다시 시도</Text>
          </Pressable>
        </View>
      ) : (
        <>
          <View style={styles.hero}>
            <View style={styles.profileRow}>
              <Pressable
                ref={profileImageAnchor}
                collapsable={false}
                accessibilityRole="button"
                accessibilityLabel="프로필 사진 수정"
                accessibilityState={{ disabled: isProfilePending }}
                disabled={isProfilePending}
                style={styles.profileImageButton}
                onPress={openProfileImageActions}
              >
                <ProfileImage
                  imageUrl={profileImagePreview ?? summary?.profileImageUrl}
                  size={46}
                />
                <View style={styles.cameraBadge}>
                  <Image
                    source={PROFILE_CAMERA_ICON}
                    contentFit="contain"
                    style={styles.cameraIcon}
                  />
                </View>
              </Pressable>

              <View
                ref={profileEditAnchor}
                collapsable={false}
                style={styles.profileEditAnchor}
              >
                {isEditingNickname ? (
                  <View style={styles.nicknameEditRow}>
                    <TextInput
                      autoFocus
                      maxLength={8}
                      returnKeyType="done"
                      selectTextOnFocus
                      value={nicknameDraft}
                      style={styles.nicknameInput}
                      onChangeText={setNicknameDraft}
                      onSubmitEditing={() => void saveNickname()}
                    />
                    <Pressable
                      accessibilityRole="button"
                      disabled={isProfilePending}
                      hitSlop={6}
                      onPress={() => {
                        setNicknameDraft(summary?.nickname ?? "");
                        setIsEditingNickname(false);
                      }}
                    >
                      <Text style={styles.nicknameCancelText}>취소</Text>
                    </Pressable>
                    <Pressable
                      accessibilityRole="button"
                      disabled={isProfilePending}
                      hitSlop={6}
                      onPress={() => void saveNickname()}
                    >
                      <Text style={styles.nicknameSaveText}>
                        {isProfilePending ? "저장 중" : "저장"}
                      </Text>
                    </Pressable>
                  </View>
                ) : (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="이름 수정"
                    disabled={isProfilePending}
                    style={styles.profileEditButton}
                    onPress={() => {
                      setNicknameDraft(summary?.nickname ?? "");
                      setIsEditingNickname(true);
                    }}
                  >
                    <MarqueeText style={styles.nickname}>
                      {summary?.nickname ?? "닉네임 없음"}
                    </MarqueeText>
                    <Image
                      source={PROFILE_PENCIL_ICON}
                      contentFit="contain"
                      style={styles.pencilIcon}
                    />
                  </Pressable>
                )}
              </View>
            </View>

            <StatRow
              stats={[
                { label: "지원서", value: summary?.applicationCount ?? 0 },
                { label: "지원", value: summary?.submissionCount ?? 0 },
                {
                  label: "스크랩",
                  value: scrapQuery.data?.content.length ?? 0,
                },
              ]}
            />

            <Pressable
              ref={historyAnchor}
              collapsable={false}
              accessibilityRole="button"
              style={styles.historyButton}
              onPress={() =>
                router.push(
                  "/band/session/applications" as Parameters<
                    typeof router.push
                  >[0],
                )
              }
            >
              <Text style={styles.historyButtonText}>지원 내역</Text>
            </Pressable>
          </View>

          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <View style={styles.sectionHeaderText}>
                <Text style={styles.sectionTitle}>지원서</Text>
                <Text style={styles.sectionDescription}>
                  지원할 때 선택할 소개서를 관리해요
                </Text>
              </View>

              {hasApplications ? (
                <Pressable
                  ref={createAnchor}
                  collapsable={false}
                  onLayout={() => setGuideTargetsLaidOut(true)}
                  accessibilityRole="button"
                  disabled={isActionPending}
                  onPress={createApplication}
                >
                  <Text
                    style={[
                      styles.addText,
                      isActionPending && styles.addTextDisabled,
                    ]}
                  >
                    + 지원서 추가
                  </Text>
                </Pressable>
              ) : null}
            </View>

            {hasApplications ? (
              <View style={styles.applicationList}>
                {applications.map((application) => (
                  <ApplicationCard
                    key={application.sessionApplicationId}
                    application={application}
                    deleting={deleteMutation.isPending}
                    visibilityPending={visibilityMutation.isPending}
                    onDelete={() => deleteApplication(application)}
                    onToggleVisibility={(nextValue) =>
                      toggleVisibility(application, nextValue)
                    }
                  />
                ))}
              </View>
            ) : (
              <View style={styles.empty}>
                <Text style={styles.emptyTitle}>내 지원서가 없어요</Text>
                <Text style={styles.emptyDescription}>
                  {
                    "모집공고에 바로 지원할 수 있도록\n파트, 실력대, 소개글을 담은 지원서를 먼저 만들어보세요"
                  }
                </Text>
                <Pressable
                  ref={createAnchor}
                  collapsable={false}
                  onLayout={() => setGuideTargetsLaidOut(true)}
                  accessibilityRole="button"
                  style={styles.emptyButton}
                  onPress={createApplication}
                >
                  <Text style={styles.emptyButtonText}>지원서 등록</Text>
                </Pressable>
              </View>
            )}
          </View>
        </>
      )}

      {guide.open ? (
        <FanEntryGuide
          tone="band"
          title="내 지원서 안내"
          steps={guideSteps}
          onClose={guide.dismiss}
        />
      ) : null}
    </Screen>
  );
}

function StatRow({
  stats,
}: {
  stats: { label: string; value: number }[];
}) {
  return (
    <View style={styles.stats}>
      {stats.map((stat, index) => (
        <Fragment key={stat.label}>
          {index > 0 ? <View style={styles.statDivider} /> : null}
          <View style={styles.stat}>
            <Text style={styles.statValue}>{stat.value}</Text>
            <Text style={styles.statLabel}>{stat.label}</Text>
          </View>
        </Fragment>
      ))}
    </View>
  );
}

function ApplicationCard({
  application,
  deleting,
  visibilityPending,
  onDelete,
  onToggleVisibility,
}: {
  application: SessionApplicationSummaryItem;
  deleting: boolean;
  visibilityPending: boolean;
  onDelete: () => void;
  onToggleVisibility: (value: boolean) => void;
}) {
  const isDefault = isDefaultApplication(application);
  const isPublic = application.isPublic ?? false;

  const editApplication = () => {
    router.push(
      `/band/session/applications/form?applicationId=${application.sessionApplicationId}` as Parameters<
        typeof router.push
      >[0],
    );
  };

  return (
    <View style={styles.applicationCard}>
      <View style={styles.applicationTop}>
        <Text numberOfLines={1} style={styles.dateText}>
          {formatDisplayDate(application.displayDate)}
        </Text>

        {isDefault ? (
          <View style={styles.visibilityRow}>
            <Text style={styles.visibilityLabel}>이력서 공개</Text>
            <Pressable
              accessibilityRole="switch"
              accessibilityLabel={
                isPublic ? "이력서 공개 끄기" : "이력서 공개 켜기"
              }
              accessibilityState={{
                checked: isPublic,
                disabled: visibilityPending,
              }}
              disabled={visibilityPending}
              style={[
                styles.toggleTrack,
                isPublic && styles.toggleTrackOn,
                visibilityPending && styles.toggleDisabled,
              ]}
              onPress={() => onToggleVisibility(!isPublic)}
            >
              <View
                style={[styles.toggleThumb, isPublic && styles.toggleThumbOn]}
              />
            </Pressable>
          </View>
        ) : null}
      </View>

      <Text style={styles.applicationTitle}>
        <Text style={styles.applicationTitleAccent}>
          [{application.purpose}]
        </Text>{" "}
        {application.title}
      </Text>

      <View style={styles.cardActions}>
        <Pressable
          accessibilityRole="button"
          style={[styles.cardAction, styles.editButton]}
          onPress={editApplication}
        >
          <Text style={styles.cardActionText}>수정</Text>
        </Pressable>

        <Pressable
          accessibilityRole="button"
          disabled={deleting}
          style={[styles.cardAction, styles.deleteButton]}
          onPress={onDelete}
        >
          <Text style={styles.cardActionText}>삭제</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: 0,
    paddingHorizontal: 0,
    paddingVertical: 0,
    backgroundColor: colors.white,
  },
  state: {
    minHeight: 360,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 24,
  },
  stateText: {
    ...textStyles.caption1,
    color: colors.neutral500,
    textAlign: "center",
  },
  retryButton: {
    marginTop: 12,
    borderRadius: 8,
    backgroundColor: colors.secondary500,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  retryText: {
    ...textStyles.caption2,
    color: colors.white,
  },
  hero: {
    gap: 12,
    backgroundColor: colors.secondary0,
    paddingHorizontal: 20,
    paddingTop: 25,
    paddingBottom: 25,
  },
  profileRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 20,
  },
  profileImageButton: {
    width: 46,
    height: 46,
  },
  cameraBadge: {
    position: "absolute",
    right: -2,
    bottom: -2,
    width: 18,
    height: 18,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: colors.neutral400,
    borderRadius: 9,
    backgroundColor: colors.white,
  },
  cameraIcon: {
    width: 10,
    height: 10,
  },
  profileEditButton: {
    maxWidth: 260,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  profileEditAnchor: {
    flex: 1,
    minWidth: 0,
  },
  nicknameEditRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  nicknameInput: {
    ...textStyles.body1,
    height: 38,
    flex: 1,
    minWidth: 0,
    borderWidth: 1,
    borderColor: colors.secondary500,
    borderRadius: 8,
    backgroundColor: colors.white,
    color: colors.neutral900,
    paddingHorizontal: 10,
    paddingVertical: 0,
  },
  nicknameCancelText: {
    ...textStyles.caption3,
    color: colors.neutral600,
  },
  nicknameSaveText: {
    ...textStyles.caption3,
    color: colors.secondary500,
  },
  nickname: {
    fontSize: 24,
    fontWeight: "700",
    lineHeight: 38,
    letterSpacing: 0.72,
    flexShrink: 1,
    color: colors.neutral900,
  },
  pencilIcon: {
    width: 24,
    height: 24,
  },
  stats: {
    ...shadows.card,
    height: 72,
    flexDirection: "row",
    alignItems: "center",
    borderRadius: 16,
    backgroundColor: colors.white,
    paddingVertical: 16,
  },
  stat: {
    flex: 1,
    alignItems: "center",
    gap: 6,
  },
  statDivider: {
    width: 1,
    height: 40,
    backgroundColor: colors.neutral300,
  },
  statValue: {
    ...textStyles.label1,
    color: colors.neutral900,
  },
  statLabel: {
    fontSize: 11,
    fontWeight: "500",
    lineHeight: 12,
    color: colors.neutral600,
  },
  historyButton: {
    height: 42,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 8,
    backgroundColor: colors.secondary400,
  },
  historyButtonText: {
    ...textStyles.body1,
    color: colors.white,
  },
  section: {
    paddingHorizontal: 20,
    paddingTop: 24,
    paddingBottom: 32,
  },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "flex-end",
    justifyContent: "space-between",
    gap: 16,
  },
  sectionHeaderText: {
    flex: 1,
    minWidth: 0,
  },
  sectionTitle: {
    ...textStyles.label1,
    color: colors.neutral900,
  },
  sectionDescription: {
    ...textStyles.caption2,
    marginTop: 4,
    color: colors.neutral600,
  },
  addText: {
    ...textStyles.caption3,
    color: colors.secondary500,
    textDecorationLine: "underline",
  },
  addTextDisabled: {
    color: colors.neutral400,
  },
  applicationList: {
    gap: 12,
    marginTop: 16,
    marginHorizontal: 2.5,
  },
  empty: {
    width: "100%",
    maxWidth: 313,
    alignItems: "center",
    alignSelf: "center",
    gap: 12,
    marginTop: 60,
  },
  emptyTitle: {
    ...textStyles.label1,
    color: colors.neutral900,
    textAlign: "center",
  },
  emptyDescription: {
    ...textStyles.caption1,
    color: colors.neutral600,
    textAlign: "center",
  },
  emptyButton: {
    minWidth: 107,
    height: 42,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 4,
    borderRadius: 8,
    backgroundColor: colors.secondary400,
    paddingHorizontal: 12,
  },
  emptyButtonText: {
    ...textStyles.label2,
    color: colors.white,
  },
  applicationCard: {
    ...shadows.card,
    minHeight: 132,
    gap: 16,
    borderRadius: 12,
    backgroundColor: colors.white,
    paddingHorizontal: 24,
    paddingVertical: 12,
  },
  applicationTop: {
    minHeight: 24,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 16,
  },
  dateText: {
    ...textStyles.caption3,
    flexShrink: 1,
    color: colors.neutral500,
  },
  visibilityRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  visibilityLabel: {
    ...textStyles.caption3,
    color: colors.neutral700,
  },
  toggleTrack: {
    width: 36,
    height: 20,
    justifyContent: "center",
    borderRadius: 10,
    backgroundColor: colors.neutral400,
    padding: 2,
  },
  toggleTrackOn: {
    backgroundColor: colors.secondary500,
  },
  toggleDisabled: {
    opacity: 0.5,
  },
  toggleThumb: {
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: colors.white,
    boxShadow: "0px 1px 2px 0px rgba(0, 0, 0, 0.25)",
  },
  toggleThumbOn: {
    transform: [{ translateX: 16 }],
  },
  applicationTitle: {
    ...textStyles.label1,
    color: colors.neutral900,
  },
  applicationTitleAccent: {
    color: colors.secondary500,
  },
  cardActions: {
    flexDirection: "row",
    gap: 20,
  },
  cardAction: {
    height: 32,
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 5,
  },
  editButton: {
    backgroundColor: colors.secondary0,
  },
  deleteButton: {
    backgroundColor: colors.neutral300,
  },
  cardActionText: {
    ...textStyles.caption3,
    color: colors.neutral600,
  },
});
