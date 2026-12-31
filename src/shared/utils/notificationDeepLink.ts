import type {
    AppMode,
} from "@/stores/useModeStore";

type NotificationData =
  Record<
    string,
    unknown
  >;

const toPositiveNumber = (
  value: unknown,
) => {
  const parsed =
    Number(value);

  return Number.isFinite(
    parsed,
  ) && parsed > 0
    ? parsed
    : null;
};

const getString = (
  value: unknown,
) =>
  typeof value ===
  "string"
    ? value.trim()
    : "";

const normalizeExplicitPath =
  (value: string) => {
    if (!value) {
      return null;
    }

    if (
      value.startsWith(
        "/",
      )
    ) {
      return value;
    }

    const schemeMatch =
      value.match(
        /^bscenemobile:\/\/(.+)$/i,
      );

    if (
      schemeMatch?.[1]
    ) {
      return `/${schemeMatch[1].replace(
        /^\/+/,
        "",
      )}`;
    }

    return null;
  };

const getReferenceId =
  (
    data: NotificationData,
    ...keys: string[]
  ) => {
    for (const key of keys) {
      const id =
        toPositiveNumber(
          data[key],
        );

      if (id) {
        return id;
      }
    }

    return null;
  };

// 앱 안 팬/밴드 화면 경로만 따라간다. 형식이 이상하거나 다른 영역(로그인, 외부 주소 등)을
// 가리키는 링크는 무시하고 알림 종류로 경로를 다시 찾는다.
const APP_PATH_PATTERN = /^\/(fan|band)(\/[A-Za-z0-9_-]+)*\/?$/;

const getNotificationInboxPath = (mode: AppMode) =>
  mode === "fan" ? "/fan/home/notifications" : "/band/notifications";

export const getNotificationDeepLink =
  (
    data:
      | NotificationData
      | undefined,

    mode: AppMode,
  ) => {
    if (!data) {
      return null;
    }

    const explicit =
      normalizeExplicitPath(
        getString(
          data.deepLink ??
            data.deeplink ??
            data.path ??
            data.url,
        ),
      );

    const explicitPathname = explicit?.split(/[?#]/)[0] ?? "";

    if (explicit && APP_PATH_PATTERN.test(explicitPathname)) {
      const pathname = explicitPathname;

      if (pathname === "/band/profile/postings") {
        const recruitmentId = getReferenceId(
          data,
          "sessionRecruitmentId",
          "recruitmentId",
          "referenceId",
        );

        if (recruitmentId) {
          return `/band/session/recruitments/${recruitmentId}${explicit.slice(pathname.length)}`;
        }

        // 앱에는 이 경로의 화면이 없어 모집글 ID가 없으면 알림함으로 보낸다.
        return "/band/notifications";
      }

      return explicit;
    }

    const type =
      getString(
        data.type ??
          data.referenceType ??
          data.notificationType,
      ).toUpperCase();

    const liveId =
      getReferenceId(
        data,
        "liveId",
        "referenceId",
      );

    if (
      liveId &&
      type.includes(
        "LIVE",
      )
    ) {
      const requesterUserId =
        toPositiveNumber(
          data.coHostRequesterUserId ??
            data.requesterUserId ??
            data.userId,
        );

      const isInvite =
        type.includes(
          "CO_HOST_INVITE",
        ) ||
        type.includes(
          "COHOST_INVITE",
        );

      const query =
        requesterUserId
          ? `?requesterUserId=${requesterUserId}`
          : isInvite
            ? "?coHostInvite=1"
            : "";

      return `/${mode}/live/room/${liveId}${query}`;
    }

    const chatRoomId =
      getReferenceId(
        data,
        "chatRoomId",
        "roomId",
        "referenceId",
      );

    if (
      chatRoomId &&
      (
        type.includes(
          "CHAT",
        ) ||
        type.includes(
          "MESSAGE",
        ) ||
        type.includes(
          "DM",
        )
      )
    ) {
      return `/band/session/messages/${chatRoomId}`;
    }

    const recruitmentId =
      getReferenceId(
        data,
        "sessionRecruitmentId",
        "recruitmentId",
        "referenceId",
      );

    if (
      recruitmentId &&
      type.includes(
        "RECRUIT",
      )
    ) {
      return `/band/session/recruitments/${recruitmentId}`;
    }

    const applicationId =
      getReferenceId(
        data,
        "applicationSubmissionId",
        "applySubmissionId",
        "applicationId",
        "referenceId",
      );

    if (
      applicationId &&
      type.includes(
        "APPLICATION",
      )
    ) {
      return `/band/my/applications/${applicationId}`;
    }

    const performanceId =
      getReferenceId(
        data,
        "performanceId",
        "concertId",
        "referenceId",
      );

    if (
      performanceId &&
      (
        type.includes(
          "PERFORMANCE",
        ) ||
        type.includes(
          "CONCERT",
        )
      )
    ) {
      return mode === "fan"
        ? `/fan/home/concerts/${performanceId}`
        : `/band/home/concerts/${performanceId}`;
    }

    const postId =
      getReferenceId(
        data,
        "postId",
        "contentId",
        "newsId",
        "referenceId",
      );

    if (
      postId &&
      (
        type.includes(
          "POST",
        ) ||
        type.includes(
          "CONTENT",
        ) ||
        type.includes(
          "NEWS",
        )
      )
    ) {
      return mode === "fan"
        ? `/fan/explore/contents/${postId}`
        : `/band/home/contents/${postId}`;
    }

    const bandId =
      getReferenceId(
        data,
        "bandId",
        "referenceId",
      );

    if (
      bandId &&
      type.includes(
        "BAND",
      )
    ) {
      return mode === "fan"
        ? `/fan/bands/${bandId}`
        : "/band/home";
    }

    // 알림이긴 하지만 열 화면을 찾지 못하면 알림함을 연다.
    if (type || explicit) {
      return getNotificationInboxPath(mode);
    }

    return null;
  };
