import { Image } from "expo-image";
import * as ImagePicker from "expo-image-picker";
import { isAxiosError } from "axios";
import {
  router,
  useLocalSearchParams,
} from "expo-router";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  Alert,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import type {
  BandMemberItem,
} from "@/api/band/bandManagement";
import { uploadMediaAsset } from "@/api/media/media";
import { LiveCoHostSelector } from "@/features/live/LiveCoHostSelector";
import { LiveMicTestScreen } from "@/features/live/LiveMicTestScreen";
import {
  SessionDatePickerSheet,
  SessionTimePickerSheet,
} from "@/features/session/RecruitmentApplicationFormParts";
import { useBandMembersQuery } from "@/hooks/api/band/useBandManagement";
import {
  useCancelLiveReservationMutation,
  useCreateLiveMutation,
  useLiveReservationQuery,
  useUpdateLiveReservationMutation,
} from "@/hooks/api/live/useLive";
import { useActiveBandId } from "@/hooks/api/user/useMyProfiles";
import { AppHeader } from "@/shared/components/AppHeader";
import { AppIcon } from "@/shared/components/AppIcon";
import { AppState } from "@/shared/components/AppState";
import { ConfirmModal } from "@/shared/components/ConfirmModal";
import { Screen } from "@/shared/components/Screen";
import {
  colors,
  radius,
  shadows,
  textStyles,
} from "@/shared/constants/theme";
import { useAuthStore } from "@/stores/useAuthStore";
import { getApiErrorMessage } from "@/shared/utils/getApiErrorMessage";
import type {
  LiveReservationCoHostCandidate,
  LiveReservationResponse,
} from "@/types/live/live";

type LiveCreateMode =
  | "instant"
  | "reserve";

type EditSnapshot = {
  title: string;
  description: string;
  date: string;
  time: string;
  thumbnailImageUrl: string;
};

type ThumbnailAsset = {
  uri: string;
  fileName?: string | null;
  mimeType?: string | null;
};

const RADIO_ON_ICON = require("../../../assets/images/live/live-d-radio-on.svg");
const RADIO_OFF_ICON = require("../../../assets/images/live/live-d-radio-off.svg");
const DATE_RANGE_ICON = require("../../../assets/images/live/live-d-date-range.svg");
const CLOCK_ICON = require("../../../assets/images/live/live-d-clock.svg");

const DATE_PATTERN =
  /^\d{4}-\d{2}-\d{2}$/;

const TIME_PATTERN =
  /^\d{2}:\d{2}$/;

const INACTIVE_MEMBER_STATUSES =
  new Set([
    "PENDING",
    "INVITED",
    "WAITING",
    "REJECTED",
    "REMOVED",
    "DELETED",
    "WITHDRAWN",
    "CANCELED",
    "CANCELLED",
  ]);

const toCoHostCandidate = (
  member: BandMemberItem,
  currentUserId:
    | number
    | null,
): LiveReservationCoHostCandidate | null => {
  if (
    !member.id ||
    !member.userId ||
    !member.bandMemberProfileId ||
    !member.profileNickname ||
    INACTIVE_MEMBER_STATUSES.has(
      member.status?.toUpperCase(),
    )
  ) {
    return null;
  }

  return {
    bandMemberId:
      member.id,
    bandMemberProfileId:
      member.bandMemberProfileId,
    bandMemberProfileImageUrl:
      null,
    nickname:
      member.profileNickname,
    part:
      member.part ??
      member.memberType,
    status:
      member.userId ===
      currentUserId
        ? "OWNER"
        : null,
    userId:
      member.userId,
  };
};

const getInitialCoHostIds = (
  candidates:
    LiveReservationCoHostCandidate[],
) =>
  candidates
    .filter(
      (candidate) =>
        candidate.status ===
          "APPROVED" ||
        candidate.status ===
          "INVITED",
    )
    .map(
      (candidate) =>
        candidate.bandMemberId,
    );

const isSameIds = (
  left: number[],
  right: number[],
) =>
  [...left]
    .sort((a, b) => a - b)
    .join() ===
  [...right]
    .sort((a, b) => a - b)
    .join();

const formatDateInput = (
  date: Date,
) => {
  const year =
    date.getFullYear();
  const month =
    String(
      date.getMonth() + 1,
    ).padStart(
      2,
      "0",
    );
  const day =
    String(
      date.getDate(),
    ).padStart(
      2,
      "0",
    );

  return `${year}-${month}-${day}`;
};

const formatTimeInput = (
  date: Date,
) => {
  const hours =
    String(
      date.getHours(),
    ).padStart(
      2,
      "0",
    );
  const minutes =
    String(
      date.getMinutes(),
    ).padStart(
      2,
      "0",
    );

  return `${hours}:${minutes}`;
};

const WEEKDAY_LABELS = [
  "일",
  "월",
  "화",
  "수",
  "목",
  "금",
  "토",
];

// YYYY-MM-DD → "2026.05.24. (금)" (표시 전용, 제출 값은 YYYY-MM-DD 유지)
const formatReservedDateLabel = (
  dateValue: string,
) => {
  if (
    !DATE_PATTERN.test(
      dateValue,
    )
  ) {
    return dateValue;
  }

  const [year, month, day] =
    dateValue
      .split("-")
      .map(Number);
  const weekday =
    WEEKDAY_LABELS[
      new Date(
        year,
        month - 1,
        day,
      ).getDay()
    ];

  return `${dateValue.replaceAll("-", ".")}. (${weekday})`;
};

const getTomorrowDateString =
  () => {
    const date =
      new Date();

    date.setDate(
      date.getDate() + 1,
    );

    return formatDateInput(
      date,
    );
  };

const splitScheduledAt = (
  scheduledAt?:
    | string
    | null,
) => {
  if (!scheduledAt) {
    return {
      date:
        getTomorrowDateString(),
      time:
        "20:00",
    };
  }

  const normalizedValue =
    scheduledAt.replace(
      " ",
      "T",
    );

  const date =
    new Date(
      normalizedValue,
    );

  if (
    Number.isNaN(
      date.getTime(),
    )
  ) {
    const [
      dateValue,
      timeValue,
    ] =
      scheduledAt.split(
        /[T ]/,
      );

    return {
      date:
        dateValue ||
        getTomorrowDateString(),
      time:
        timeValue?.slice(
          0,
          5,
        ) ?? "20:00",
    };
  }

  return {
    date:
      formatDateInput(
        date,
      ),
    time:
      formatTimeInput(
        date,
      ),
  };
};

const toScheduledAt = (
  date: string,
  time: string,
) =>
  `${date}T${time}:00`;

const isFutureSchedule = (
  date: string,
  time: string,
) => {
  const scheduledAt =
    new Date(
      toScheduledAt(
        date,
        time,
      ),
    );

  return (
    !Number.isNaN(
      scheduledAt.getTime(),
    ) &&
    scheduledAt.getTime() >
      Date.now()
  );
};

const getReservationThumbnailUrl = (
  reservation:
    LiveReservationResponse,
) =>
  reservation.thumbnailImageUrl ??
  reservation.thumbnailUrl ??
  reservation.liveThumbnailImageUrl ??
  reservation.liveThumbnailUrl ??
  reservation.imageUrl ??
  "";

export function LiveCreateScreen() {
  const insets = useSafeAreaInsets();
  const params =
    useLocalSearchParams<{
      reservationLiveId?: string;
    }>();

  const reservationLiveId =
    Number(
      params.reservationLiveId,
    );

  const isEdit =
    Number.isFinite(
      reservationLiveId,
    ) &&
    reservationLiveId > 0;

  const [
    mode,
    setMode,
  ] =
    useState<LiveCreateMode>(
      isEdit
        ? "reserve"
        : "instant",
    );

  const [
    title,
    setTitle,
  ] = useState("");

  const [
    description,
    setDescription,
  ] = useState("");

  const [
    reservedDate,
    setReservedDate,
  ] = useState(
    getTomorrowDateString,
  );

  const [
    reservedTime,
    setReservedTime,
  ] = useState("20:00");

  const [
    selectedCoHostIds,
    setSelectedCoHostIds,
  ] = useState<number[]>([]);

  const [
    initialCoHostIds,
    setInitialCoHostIds,
  ] = useState<number[]>([]);

  const [
    thumbnailAsset,
    setThumbnailAsset,
  ] =
    useState<ThumbnailAsset | null>(
      null,
    );

  const [
    thumbnailPreviewUrl,
    setThumbnailPreviewUrl,
  ] =
    useState<string | null>(
      null,
    );

  const [
    savedThumbnailImageUrl,
    setSavedThumbnailImageUrl,
  ] = useState("");

  const [
    isUploadingThumbnail,
    setIsUploadingThumbnail,
  ] = useState(false);
  const submittingRef = useRef(false);

  const [
    isMicTestOpen,
    setIsMicTestOpen,
  ] = useState(false);

  const [
    isCancelConfirmOpen,
    setIsCancelConfirmOpen,
  ] = useState(false);

  const [
    isLeaveConfirmOpen,
    setIsLeaveConfirmOpen,
  ] = useState(false);

  const [
    isDatePickerOpen,
    setIsDatePickerOpen,
  ] = useState(false);

  const [
    isTimePickerOpen,
    setIsTimePickerOpen,
  ] = useState(false);

  const [
    initialSnapshot,
    setInitialSnapshot,
  ] =
    useState<EditSnapshot | null>(
      null,
    );

  const createMutation =
    useCreateLiveMutation();

  const updateReservationMutation =
    useUpdateLiveReservationMutation();

  const cancelReservationMutation =
    useCancelLiveReservationMutation();

  const reservationQuery =
    useLiveReservationQuery(
      isEdit
        ? reservationLiveId
        : 0,
    );

  const currentUserId =
    useAuthStore(
      (state) =>
        state.user?.userId ??
        null,
    );

  const activeBandQuery =
    useActiveBandId();

  const bandMembersQuery =
    useBandMembersQuery(
      activeBandQuery.activeBandId,
    );

  const coHostCandidates =
    useMemo(() => {
      if (isEdit) {
        return (
          reservationQuery.data
            ?.cohostCandidates ?? []
        );
      }

      return (
        bandMembersQuery.data ?? []
      )
        .map((member) =>
          toCoHostCandidate(
            member,
            currentUserId,
          ),
        )
        .filter(
          (
            candidate,
          ): candidate is LiveReservationCoHostCandidate =>
            Boolean(candidate),
        );
    }, [
      bandMembersQuery.data,
      currentUserId,
      isEdit,
      reservationQuery.data,
    ]);

  const coHostErrorMessage =
    !isEdit &&
    !activeBandQuery.isLoading &&
    !activeBandQuery.activeBandId
      ? "현재 선택된 밴드 정보를 찾을 수 없어요."
      : !isEdit &&
          bandMembersQuery.isError
        ? "공동 진행 후보를 불러오지 못했어요."
        : "";

  const getSubmitCoHostIds =
    () =>
      selectedCoHostIds.flatMap(
        (bandMemberId) => {
          const candidate =
            coHostCandidates.find(
              (item) =>
                item.bandMemberId ===
                bandMemberId,
            );

          return candidate &&
            candidate.status !==
              "OWNER"
            ? [
                candidate.userId ??
                  bandMembersQuery.data?.find(
                    (member) =>
                      member.id ===
                      bandMemberId,
                  )?.userId ??
                  candidate.bandMemberProfileId,
              ]
            : [];
        },
      );

  const toggleCoHost = (
    bandMemberId: number,
  ) => {
    setSelectedCoHostIds(
      (previous) =>
        previous.includes(
          bandMemberId,
        )
          ? previous.filter(
              (id) =>
                id !==
                bandMemberId,
            )
          : [
              ...previous,
              bandMemberId,
            ],
    );
  };

  useEffect(() => {
    if (
      !reservationQuery.data
    ) {
      return;
    }

    const reservation =
      reservationQuery.data;

    const schedule =
      splitScheduledAt(
        reservation.scheduledAt,
      );

    const timer =
      setTimeout(() => {
        setMode("reserve");

        setTitle(
          reservation.title ?? "",
        );

        setDescription(
          reservation.description ??
            "",
        );

        setReservedDate(
          schedule.date,
        );

        setReservedTime(
          schedule.time,
        );

        const thumbnailImageUrl =
          getReservationThumbnailUrl(
            reservation,
          );

        setSavedThumbnailImageUrl(
          thumbnailImageUrl,
        );

        setThumbnailPreviewUrl(
          thumbnailImageUrl ||
            null,
        );

        setThumbnailAsset(
          null,
        );

        const coHostIds =
          getInitialCoHostIds(
            reservation.cohostCandidates ??
              [],
          );

        setSelectedCoHostIds(
          coHostIds,
        );

        setInitialCoHostIds(
          coHostIds,
        );

        setInitialSnapshot({
          title:
            reservation.title ?? "",
          description:
            reservation.description ??
            "",
          date:
            schedule.date,
          time:
            schedule.time,
          thumbnailImageUrl,
        });
      }, 0);

    return () =>
      clearTimeout(timer);
  }, [
    reservationQuery.data,
  ]);

  const pickThumbnail =
    async () => {
      try {
        const result =
          await ImagePicker.launchImageLibraryAsync(
            {
              mediaTypes: [
                "images",
              ],
              allowsEditing: true,
              aspect: [16, 9],
              quality: 0.9,
            },
          );

        if (
          result.canceled ||
          !result.assets[0]
        ) {
          return;
        }

        const asset =
          result.assets[0];

        setThumbnailAsset({
          uri:
            asset.uri,
          fileName:
            asset.fileName,
          mimeType:
            asset.mimeType,
        });

        setThumbnailPreviewUrl(
          asset.uri,
        );
      } catch {
        Alert.alert(
          "썸네일 이미지",
          "이미지를 불러오지 못했어요.",
        );
      }
    };

  const uploadThumbnailIfNeeded =
    async () => {
      if (!thumbnailAsset) {
        return (
          savedThumbnailImageUrl ||
          null
        );
      }

      setIsUploadingThumbnail(
        true,
      );

      try {
        const uploadedUrl =
          await uploadMediaAsset({
            category:
              "STREAM_THUMBNAIL",
            uri:
              thumbnailAsset.uri,
            fileName:
              thumbnailAsset.fileName,
            mimeType:
              thumbnailAsset.mimeType,
          });

        setSavedThumbnailImageUrl(
          uploadedUrl,
        );

        setThumbnailAsset(
          null,
        );

        return uploadedUrl;
      } finally {
        setIsUploadingThumbnail(
          false,
        );
      }
    };

  const isEditDirty =
    isEdit &&
    initialSnapshot !== null &&
    (title !==
      initialSnapshot.title ||
      description !==
        initialSnapshot.description ||
      reservedDate !==
        initialSnapshot.date ||
      reservedTime !==
        initialSnapshot.time ||
      thumbnailAsset !== null ||
      savedThumbnailImageUrl !==
        initialSnapshot.thumbnailImageUrl ||
      !isSameIds(
        selectedCoHostIds,
        initialCoHostIds,
      ));

  // Figma "라이브 예약 편집취소": 저장하지 않은 변경 사항이 있으면 확인 모달
  const requestLeave =
    () => {
      if (isEditDirty) {
        setIsLeaveConfirmOpen(
          true,
        );
        return;
      }

      router.back();
    };

  const closeButton = (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="닫기"
      hitSlop={12}
      onPress={
        requestLeave
      }
    >
      <AppIcon
        name="closeHeader"
        size={24}
      />
    </Pressable>
  );

  const titleText =
    isEdit
      ? "라이브 예약 수정"
      : "라이브 시작";

  const scheduleError =
    useMemo(() => {
      if (
        mode !== "reserve"
      ) {
        return null;
      }

      if (
        !DATE_PATTERN.test(
          reservedDate,
        )
      ) {
        return "날짜는 YYYY-MM-DD 형식으로 입력해 주세요.";
      }

      if (
        !TIME_PATTERN.test(
          reservedTime,
        )
      ) {
        return "시간은 HH:mm 형식으로 입력해 주세요.";
      }

      if (
        !isFutureSchedule(
          reservedDate,
          reservedTime,
        )
      ) {
        return "현재보다 이후 시간을 선택해 주세요.";
      }

      return null;
    }, [
      mode,
      reservedDate,
      reservedTime,
    ]);

  const isPending =
    isUploadingThumbnail ||
    createMutation.isPending ||
    updateReservationMutation.isPending ||
    cancelReservationMutation.isPending;

  const canSubmit =
    Boolean(
      title.trim(),
    ) &&
    !scheduleError &&
    !isPending;

  const submit =
    async () => {
      if (submittingRef.current || isPending) {
        return;
      }

      if (
        !title.trim()
      ) {
        Alert.alert(
          "라이브",
          "라이브 제목을 입력해 주세요.",
        );
        return;
      }

      if (scheduleError) {
        Alert.alert(
          "라이브 예약",
          scheduleError,
        );
        return;
      }

      submittingRef.current = true;
      let requestStage: "thumbnail" | "create" | "update" = "thumbnail";

      try {
        const thumbnailImageUrl =
          await uploadThumbnailIfNeeded();

        const payload = {
          title:
            title.trim(),
          description:
            description.trim() ||
            null,
          thumbnailImageUrl,
          scheduledAt:
            mode === "reserve"
              ? toScheduledAt(
                  reservedDate,
                  reservedTime,
                )
              : null,
        };

        if (isEdit) {
          requestStage = "update";
          await updateReservationMutation.mutateAsync(
            {
              liveId:
                reservationLiveId,
              body: {
                ...payload,
                scheduledAt:
                  toScheduledAt(
                    reservedDate,
                    reservedTime,
                  ),
                coHost:
                  isSameIds(
                    selectedCoHostIds,
                    initialCoHostIds,
                  )
                    ? null
                    : getSubmitCoHostIds(),
              },
            },
          );

          Alert.alert(
            "라이브 예약",
            "예약을 수정했어요.",
          );

          router.replace(
            "/band/live" as Parameters<
              typeof router.replace
            >[0],
          );

          return;
        }

        // 웹 라이브 생성 요청과 동일하게 비어 있는 선택 필드는 전송하지 않는다.
        // 일부 서버 검증은 null과 필드 생략을 다르게 처리한다.
        const createPayload = {
          title: payload.title,
          ...(payload.description ? { description: payload.description } : {}),
          ...(payload.thumbnailImageUrl
            ? { thumbnailImageUrl: payload.thumbnailImageUrl, thumbnailUrl: payload.thumbnailImageUrl }
            : {}),
          ...(payload.scheduledAt ? { scheduledAt: payload.scheduledAt } : {}),
          coHost: getSubmitCoHostIds(),
        };

        requestStage = "create";
        const result =
          await createMutation.mutateAsync(
            createPayload,
          );

        if (
          mode === "reserve"
        ) {
          Alert.alert(
            "라이브 예약",
            "라이브 예약이 완료됐어요.",
          );

          router.replace(
            "/band/live" as Parameters<
              typeof router.replace
            >[0],
          );

          return;
        }

        const liveId =
          result.liveId ??
          result.audioStreamId;

        if (!Number.isFinite(liveId) || liveId <= 0) {
          throw new Error("라이브 생성 응답에 라이브 ID가 없어요.");
        }

        router.replace(
          `/band/live/room/${liveId}` as Parameters<
            typeof router.replace
          >[0],
        );
      } catch (error) {
        if (__DEV__) {
          console.warn("[live-create] request failed", {
            stage: requestStage,
            endpoint: requestStage === "thumbnail" ? "/media/presigned-url or upload" : "/lives",
            status: isAxiosError(error) ? error.response?.status : undefined,
            code: isAxiosError<{ code?: string }>(error) ? error.response?.data?.code : undefined,
          });
        }

        const fallbackMessage = isEdit
          ? "라이브 예약을 수정하지 못했어요."
          : mode === "reserve"
            ? "라이브를 예약하지 못했어요."
            : "라이브를 시작하지 못했어요.";
        const detail = getApiErrorMessage(error, fallbackMessage).trim() || fallbackMessage;
        const responseCode = isAxiosError<{ code?: string }>(error)
          ? error.response?.data?.code
          : undefined;
        const responseStatus = isAxiosError(error)
          ? error.response?.status
          : undefined;
        const diagnosticCode = responseCode || responseStatus;
        const message = detail !== fallbackMessage
          ? detail
          : requestStage === "thumbnail"
            ? `썸네일 업로드에 실패했어요.${diagnosticCode ? ` (${diagnosticCode})` : ""}`
            : isAxiosError(error) && !error.response
              ? "네트워크 연결을 확인한 뒤 다시 시도해 주세요."
              : error instanceof Error && error.message === "라이브 생성 응답에 라이브 ID가 없어요."
                ? error.message
                : `${fallbackMessage}${diagnosticCode ? ` (${diagnosticCode})` : ""}`;
        Alert.alert(
          "라이브",
          message,
        );
      } finally {
        submittingRef.current = false;
      }
    };

  const cancelReservation =
    async () => {
      if (!isEdit) {
        return;
      }

      setIsCancelConfirmOpen(
        false,
      );

      try {
        await cancelReservationMutation.mutateAsync(
          reservationLiveId,
        );

        Alert.alert(
          "라이브 예약",
          "예약을 취소했어요.",
        );

        router.replace(
          "/band/live" as Parameters<
            typeof router.replace
          >[0],
        );
      } catch {
        Alert.alert(
          "라이브 예약",
          "예약을 취소하지 못했어요.",
        );
      }
    };

  if (isMicTestOpen) {
    const closeMicTest = () =>
      setIsMicTestOpen(false);

    // 마이크 테스트는 디자인상 하단 탭바가 없는 전체 화면이라 Modal 로 탭바 위에 띄운다.
    return (
      <Modal
        visible
        animationType="none"
        onRequestClose={closeMicTest}
      >
        <LiveMicTestScreen
          onBack={closeMicTest}
          onClose={closeMicTest}
          onComplete={closeMicTest}
        />
      </Modal>
    );
  }

  if (
    isEdit &&
    reservationQuery.isLoading
  ) {
    return (
      <Screen
        contentStyle={
          styles.container
        }
      >
        <AppHeader
          title={titleText}
        />

        <AppState
          loading
          title="예약 정보를 불러오는 중이에요"
        />
      </Screen>
    );
  }

  if (
    isEdit &&
    reservationQuery.isError
  ) {
    return (
      <Screen
        contentStyle={
          styles.container
        }
      >
        <AppHeader
          title={titleText}
        />

        <AppState
          title="예약 정보를 불러오지 못했어요"
          actionLabel="다시 시도"
          onAction={() =>
            void reservationQuery.refetch()
          }
        />
      </Screen>
    );
  }

  return (
    <Screen
      edges={["top"]}
      contentStyle={styles.container}
    >
      <AppHeader
        title={titleText}
        rightContent={
          closeButton
        }
        onBack={
          requestLeave
        }
        style={
          styles.header
        }
      />

      <View
        style={[styles.content, { paddingBottom: Math.max(24, insets.bottom + 20) }]}
      >
        <View
          style={
            styles.formCard
          }
        >
          <Text
            style={
              styles.cardTitle
            }
          >
            라이브 시간 설정
          </Text>

          <View
            style={
              styles.choiceList
            }
          >
            <ScheduleChoice
              selected={
                mode ===
                "instant"
              }
              title="지금 바로 시작"
              description={"즉시\n라이브를 시작합니다"}
              disabled={isEdit}
              onPress={() =>
                setMode(
                  "instant",
                )
              }
            />

            <ScheduleChoice
              selected={
                mode ===
                "reserve"
              }
              title="예약 설정"
              description={
                "원하는 시간에\n라이브를 시작합니다"
              }
              onPress={() =>
                setMode(
                  "reserve",
                )
              }
            />
          </View>
        </View>

        <View
          style={
            styles.formCard
          }
        >
          <View
            style={
              styles.fields
            }
          >
            <View
              style={styles.fieldRow}
            >
              <Text
                style={styles.fieldLabel}
              >
                라이브 제목
                <Text
                  style={
                    styles.required
                  }
                >
                  {" "}*
                </Text>
              </Text>

              <TextInput
                value={title}
                maxLength={50}
                placeholder="라이브 제목을 입력해주세요"
                placeholderTextColor={
                  colors.neutral500
                }
                style={
                  styles.input
                }
                onChangeText={
                  setTitle
                }
              />
            </View>

            <View
              style={
                styles.fieldRow
              }
            >
              <Text
                style={
                  styles.fieldLabel
                }
              >
                라이브 소개
              </Text>

              <View style={styles.textAreaWrap}>
                <TextInput
                  value={description}
                  multiline
                  maxLength={50}
                  textAlignVertical="top"
                  placeholder="라이브에 대해 소개해주세요 (최대 50자)"
                  placeholderTextColor={colors.neutral500}
                  style={styles.textArea}
                  onChangeText={setDescription}
                />
                <Text style={styles.descriptionCount}>{description.length}/50</Text>
              </View>
            </View>

            <View style={styles.thumbnailRow}>
              <Text
                style={
                  styles.thumbnailLabel
                }
              >
                썸네일 이미지
              </Text>

              <Pressable
                accessibilityRole="button"
                accessibilityLabel="썸네일 이미지 선택"
                style={[styles.thumbnailField, thumbnailPreviewUrl && styles.thumbnailFieldSelected]}
                onPress={() => void pickThumbnail()}
              >
                {thumbnailPreviewUrl ? (
                  <>
                    <Image source={{ uri: thumbnailPreviewUrl }} contentFit="cover" style={styles.thumbnailImage} />
                    <View style={styles.thumbnailSelectedText}>
                      <Text numberOfLines={1} style={styles.thumbnailFileName}>
                        {thumbnailAsset?.fileName || thumbnailPreviewUrl.split("/").pop()?.split("?")[0] || "선택한 이미지"}
                      </Text>
                      <Text style={styles.thumbnailSelectedHint}>이미지를 누르면{"\n"}변경할 수 있어요</Text>
                    </View>
                  </>
                ) : (
                  <>
                    <AppIcon name="formAddImage" size={24} />
                    <Text style={styles.thumbnailDescription}>라이브를 대표할 이미지에요</Text>
                    <Text style={styles.thumbnailHint}>권장 사이즈 16:9 (1280*720)</Text>
                  </>
                )}
              </Pressable>
            </View>
          </View>
        </View>

        {mode === "reserve" ? (
          <View
            style={
              styles.formCard
            }
          >
            <Text
              style={
                styles.cardTitle
              }
            >
              예약 일시 설정
            </Text>

            <View
              style={
                styles.scheduleBox
              }
            >
              <View style={styles.scheduleField}>
                <Text style={styles.scheduleLabel}>라이브 날짜 <Text style={styles.required}>*</Text></Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="날짜 선택"
                  style={styles.scheduleRow}
                  onPress={() => setIsDatePickerOpen(true)}
                >
                  <Text numberOfLines={1} style={[styles.scheduleValue, !reservedDate && styles.scheduleValuePlaceholder]}>
                    {formatReservedDateLabel(reservedDate) || "날짜를 선택해주세요"}
                  </Text>
                  <Image source={DATE_RANGE_ICON} contentFit="contain" style={styles.scheduleIcon} />
                </Pressable>
              </View>

              <View style={styles.scheduleField}>
                <Text style={styles.scheduleLabel}>라이브 시작 시간 <Text style={styles.required}>*</Text></Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="시작 시간 선택"
                  style={styles.scheduleRow}
                  onPress={() => setIsTimePickerOpen(true)}
                >
                  <Text numberOfLines={1} style={[styles.scheduleValue, !reservedTime && styles.scheduleValuePlaceholder]}>
                    {reservedTime || "시간을 선택해주세요"}
                  </Text>
                  <Image source={CLOCK_ICON} contentFit="contain" style={styles.scheduleIcon} />
                </Pressable>
              </View>
            </View>

            {scheduleError ? (
              <Text
                style={
                  styles.errorText
                }
              >
                {scheduleError}
              </Text>
            ) : null}
          </View>
        ) : null}

        <LiveCoHostSelector
          bandName={activeBandQuery.activeBand?.bandName}
          bandImageUrl={activeBandQuery.activeBand?.profileImageUrl}
          candidates={
            coHostCandidates
          }
          selectedIds={
            selectedCoHostIds
          }
          isLoading={
            !isEdit &&
            (activeBandQuery.isLoading ||
              bandMembersQuery.isLoading)
          }
          errorMessage={
            coHostErrorMessage
          }
          onToggle={
            toggleCoHost
          }
        />

        {mode === "instant" ? (
          <View
            style={
              styles.micTestCard
            }
          >
            <View
              style={
                styles.micTestText
              }
            >
              <Text
                style={
                  styles.cardTitle
                }
              >
                마이크 테스트
              </Text>

              <Text
                style={
                  styles.micTestDescription
                }
              >
                방송 전에 음질과 마이크를{"\n"}
                테스트해보세요
              </Text>
            </View>

            <Pressable
              accessibilityRole="button"
              style={
                styles.micTestButton
              }
              onPress={() =>
                setIsMicTestOpen(
                  true,
                )
              }
            >
              <Text
                style={
                  styles.micTestButtonText
                }
              >
                테스트 시작
              </Text>
            </Pressable>
          </View>
        ) : null}

        <View
          style={[
            styles.footer,
            isEdit &&
              styles.footerRow,
          ]}
        >
          <Pressable
            accessibilityRole="button"
            disabled={
              !canSubmit
            }
            style={[
              styles.submitButton,
              isEdit &&
                styles.footerRowButton,
              !canSubmit &&
                styles.submitButtonDisabled,
            ]}
            onPress={() =>
              void submit()
            }
          >
            <Text
              style={[
                isEdit
                  ? styles.submitEditText
                  : styles.submitButtonText,
                !canSubmit &&
                  styles.submitButtonTextDisabled,
              ]}
            >
              {isPending
                ? "저장 중"
                : isEdit
                  ? "저장"
                  : mode ===
                      "reserve"
                    ? "라이브 예약하기"
                    : "라이브 시작"}
            </Text>
          </Pressable>

          {isEdit ? (
            <Pressable
              accessibilityRole="button"
              disabled={
                isPending
              }
              style={[
                styles.cancelButton,
                isPending &&
                  styles.buttonDisabled,
              ]}
              onPress={() =>
                setIsCancelConfirmOpen(
                  true,
                )
              }
            >
              <Text
                style={
                  styles.cancelButtonText
                }
              >
                예약 취소
              </Text>
            </Pressable>
          ) : null}
        </View>
      </View>

      <ConfirmModal
        open={
          isCancelConfirmOpen
        }
        tone="orange"
        title="예약을 취소할까요?"
        description={
          "취소된 라이브 예약은\n복구할 수 없어요"
        }
        onCancel={() =>
          setIsCancelConfirmOpen(
            false,
          )
        }
        onConfirm={() =>
          void cancelReservation()
        }
      />

      <ConfirmModal
        open={
          isLeaveConfirmOpen
        }
        tone="orange"
        title="수정을 취소할까요?"
        description={
          "저장하지 않은 변경 사항은\n모두 사라집니다"
        }
        onCancel={() =>
          setIsLeaveConfirmOpen(
            false,
          )
        }
        onConfirm={() => {
          setIsLeaveConfirmOpen(
            false,
          );
          router.back();
        }}
      />

      <SessionDatePickerSheet
        open={
          isDatePickerOpen
        }
        value={reservedDate}
        minDate={formatDateInput(
          new Date(),
        )}
        onClose={() =>
          setIsDatePickerOpen(
            false,
          )
        }
        onSelect={(dateKey) => {
          setReservedDate(
            dateKey,
          );
          setIsDatePickerOpen(
            false,
          );
        }}
      />

      <SessionTimePickerSheet
        open={
          isTimePickerOpen
        }
        value={reservedTime}
        title="라이브 시작 시간"
        onClose={() =>
          setIsTimePickerOpen(
            false,
          )
        }
        onConfirm={(time) => {
          setReservedTime(time);
          setIsTimePickerOpen(
            false,
          );
        }}
      />
    </Screen>
  );
}

function ScheduleChoice({
  selected,
  title,
  description,
  disabled = false,
  onPress,
}: {
  selected: boolean;
  title: string;
  description: string;
  disabled?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{
        selected,
        disabled,
      }}
      disabled={disabled}
      style={({
        pressed,
      }) => [
        styles.choiceCard,
        selected
          ? styles.choiceCardSelected
          : null,
        pressed
          ? styles.submitButtonPressed
          : null,
      ]}
      onPress={onPress}
    >
      <Image
        source={
          selected
            ? RADIO_ON_ICON
            : RADIO_OFF_ICON
        }
        contentFit="contain"
        style={
          styles.radio
        }
      />

      <View
        style={
          styles.choiceTextWrap
        }
      >
        <Text
          style={[
            styles.choiceTitle,
            selected
              ? styles.choiceTitleSelected
              : null,
          ]}
        >
          {title}
        </Text>

        <Text
          style={[
            styles.choiceDescription,
            selected
              ? styles.choiceDescriptionSelected
              : null,
          ]}
        >
          {description}
        </Text>
      </View>
    </Pressable>
  );
}

// Figma color/primary/yellow/0 (theme.ts에 없는 값)
const CHOICE_SELECTED_BACKGROUND =
  "#fff6e5";

const styles =
  StyleSheet.create({
    container: {
      flexGrow: 1,
      paddingHorizontal: 0,
      paddingVertical: 0,
      backgroundColor:
        colors.secondary0,
    },

    header: {
      paddingLeft: 15,
      paddingRight: 20,
    },

    content: {
      flexGrow: 1,
      gap: 12,
      paddingHorizontal: 20,
      paddingTop: 24,
      paddingBottom: 24,
    },

    formCard: {
      ...shadows.card,
      gap: 12,
      borderRadius: 16,
      backgroundColor:
        colors.white,
      paddingHorizontal: 18,
      paddingVertical: 12,
    },

    cardTitle: {
      ...textStyles.body6,
      color:
        colors.neutral900,
    },

    choiceList: {
      flexDirection: "row",
      gap: 9,
    },

    choiceCard: {
      flex: 1,
      minHeight: 64,
      flexDirection: "row",
      alignItems: "flex-start",
      gap: 8,
      borderWidth: 1,
      borderColor:
        colors.neutral400,
      borderRadius:
        radius.sm,
      backgroundColor:
        colors.white,
      paddingHorizontal: 12,
      paddingVertical: 9,
    },

    submitButtonPressed: {
      opacity: 0.84,
    },

    choiceCardSelected: {
      borderColor:
        colors.secondary200,
      backgroundColor:
        CHOICE_SELECTED_BACKGROUND,
    },

    radio: {
      width: 15,
      height: 15,
      marginTop: 3,
    },

    choiceTextWrap: {
      flex: 1,
      minWidth: 0,
      gap: 4,
    },

    choiceTitle: {
      ...textStyles.body6,
      color:
        colors.neutral500,
    },

    choiceTitleSelected: {
      color:
        colors.neutral900,
    },

    choiceDescription: {
      fontSize: 10,
      fontWeight: "500",
      lineHeight: 10,
      color:
        colors.neutral500,
    },

    choiceDescriptionSelected: {
      color:
        colors.neutral700,
    },

    scheduleBox: {
      gap: 16,
    },
    scheduleField: {
      gap: 8,
    },

    scheduleRow: {
      minHeight: 48,
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
      borderWidth: 1,
      borderColor: colors.neutral400,
      borderRadius: 8,
      backgroundColor: colors.white,
      paddingLeft: 16,
      paddingRight: 14,
    },

    scheduleIcon: {
      width: 24,
      height: 24,
    },

    scheduleLabel: {
      ...textStyles.body6,
      color: colors.neutral900,
    },

    scheduleValue: {
      ...textStyles.body2,
      flex: 1,
      minWidth: 0,
      color: colors.neutral900,
    },

    scheduleValuePlaceholder: {
      color:
        colors.neutral500,
    },

    errorText: {
      ...textStyles.caption2,
      color:
        colors.error,
      textAlign: "center",
    },

    fields: {
      gap: 12,
    },

    fieldRow: {
      gap: 8,
    },

    fieldLabel: {
      ...textStyles.body6,
      color:
        colors.neutral900,
    },

    required: {
      color:
        colors.error,
    },

    input: {
      ...textStyles.body2,
      height: 48,
      borderWidth: 1,
      borderColor:
        colors.neutral400,
      borderRadius: 8,
      backgroundColor:
        colors.white,
      color:
        colors.neutral900,
      paddingHorizontal: 16,
      paddingVertical: 0,
    },
    textAreaWrap: {
      height: 80,
      borderWidth: 1,
      borderColor: colors.neutral400,
      borderRadius: 8,
      backgroundColor: colors.white,
      paddingHorizontal: 16,
      paddingTop: 14,
      paddingBottom: 12,
    },
    textArea: {
      ...textStyles.body2,
      flex: 1,
      minHeight: 0,
      color: colors.neutral900,
      padding: 0,
    },
    descriptionCount: {
      fontSize: 11,
      fontWeight: "500",
      lineHeight: 12,
      color: colors.neutral500,
      textAlign: "right",
    },

    thumbnailRow: {
      gap: 8,
    },

    thumbnailLabel: {
      ...textStyles.body6,
      color:
        colors.neutral900,
    },

    thumbnailField: {
      width: "100%",
      height: 120,
      alignItems: "center",
      justifyContent: "center",
      gap: 6,
      borderWidth: 1,
      borderColor:
        colors.neutral400,
      borderRadius: 8,
      backgroundColor:
        colors.white,
    },

    thumbnailFieldSelected: {
      flexDirection: "row",
      justifyContent: "flex-start",
      gap: 16,
      borderWidth: 0,
    },

    thumbnailImage: {
      width: 160,
      height: 90,
      borderRadius: 8,
    },

    thumbnailSelectedText: {
      flex: 1,
      minWidth: 0,
      gap: 6,
    },

    thumbnailFileName: {
      ...textStyles.body2,
      color: colors.neutral700,
    },

    thumbnailSelectedHint: {
      ...textStyles.caption2,
      color: colors.neutral500,
    },

    thumbnailDescription: {
      ...textStyles.caption3,
      color:
        colors.neutral500,
    },

    thumbnailHint: {
      fontSize: 11,
      fontWeight: "500",
      lineHeight: 12,
      color:
        colors.neutral500,
    },

    micTestCard: {
      ...shadows.card,
      minHeight: 88,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 12,
      borderRadius: 16,
      backgroundColor:
        colors.white,
      paddingHorizontal: 18,
      paddingVertical: 12,
    },

    micTestText: {
      flex: 1,
      minWidth: 0,
    },

    micTestDescription: {
      ...textStyles.caption2,
      color:
        colors.neutral500,
      marginTop: 8,
    },

    micTestButton: {
      width: 82,
      height: 32,
      alignItems: "center",
      justifyContent: "center",
      borderRadius: 8,
      backgroundColor:
        CHOICE_SELECTED_BACKGROUND,
    },

    micTestButtonText: {
      ...textStyles.caption3,
      color:
        colors.secondary500,
    },

    // Figma: 하단 버튼은 콘텐츠가 짧을 때 화면 아래쪽에 고정
    footer: {
      marginTop: "auto",
      paddingTop: 12,
    },

    footerRow: {
      flexDirection: "row",
      gap: 19,
    },

    footerRowButton: {
      flex: 1,
      height: 48,
      borderRadius: 10,
    },

    submitButton: {
      height: 52,
      alignItems: "center",
      justifyContent: "center",
      borderRadius: 12,
      backgroundColor:
        colors.secondary500,
    },

    submitButtonDisabled: {
      backgroundColor:
        colors.neutral300,
    },

    buttonDisabled: {
      opacity: 0.6,
    },

    submitButtonText: {
      ...textStyles.label1,
      color:
        colors.white,
    },

    submitEditText: {
      ...textStyles.label2,
      color:
        colors.white,
    },

    submitButtonTextDisabled: {
      color:
        colors.neutral600,
    },

    cancelButton: {
      flex: 1,
      height: 48,
      alignItems: "center",
      justifyContent: "center",
      borderRadius: 10,
      borderWidth: 1.5,
      borderColor:
        colors.secondary500,
      backgroundColor:
        colors.white,
    },

    cancelButtonText: {
      ...textStyles.label2,
      color:
        colors.secondary500,
    },
  });
