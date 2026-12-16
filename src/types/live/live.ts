export interface LiveApiResponse<T> {
  isSuccess: boolean;
  status: number;
  code: string;
  message: string;
  result: T;
  timeStamp?: string;
  timestamp?: string;
}

export interface LiveNowItem {
  liveId: number;

  bandProfileImageUrl?:
    | string
    | null;

  thumbnailImageUrl?:
    | string
    | null;

  bandName: string;
  title: string;

  viewerCount: number;

  viewCount?: number;

  isMine?: boolean;
}

export interface ScheduledLiveItem {
  liveId: number;

  thumbnailImageUrl?:
    | string
    | null;

  bandProfileImageUrl?:
    | string
    | null;

  bandName: string;
  title: string;

  scheduledAt: string;

  notificationEnabled?: boolean;

  isAlarmSet?: boolean;

  alarmSet?: boolean;

  isMine?: boolean;
}

export interface LiveReplayItem {
  liveId: number;

  replayId?: number;

  thumbnailImageUrl?:
    | string
    | null;

  title: string;
  bandName: string;

  viewCount: number;

  durationSeconds?: number;

  durationSec?: number;
}

export interface LiveHomeResponse {
  liveNow: LiveNowItem[];

  replays: LiveReplayItem[];

  scheduled: ScheduledLiveItem[];

  myNickname?:
    | string
    | null;

  myProfileImageUrl?:
    | string
    | null;
}

export interface ToggleLiveAlarmResponse {
  alarmSet: boolean;
}

export type LiveNowListFilter =
  | "following"
  | "all";

export type ReplayListFilter =
  | "following"
  | "all";

export type ReplaySort =
  | "LATEST"
  | "POPULAR";

export interface LivePageInfo {
  nextCursor:
    | number
    | null;

  hasNext: boolean;
}

export interface LiveNowListResponse {
  items: LiveNowItem[];
  pageInfo: LivePageInfo;
}

export interface ScheduledLiveListResponse {
  items: ScheduledLiveItem[];
  pageInfo: LivePageInfo;
}

export interface ReplayListResponse {
  items: LiveReplayItem[];
  pageInfo: LivePageInfo;
}

export interface ReplayPlaybackResponse {
  title: string;

  bandName: string;

  bandProfileImageUrl?:
    | string
    | null;

  thumbnailImageUrl?:
    | string
    | null;

  thumbnailUrl?:
    | string
    | null;

  liveThumbnailUrl?:
    | string
    | null;

  liveThumbnailImageUrl?:
    | string
    | null;

  imageUrl?:
    | string
    | null;

  viewCount: number;

  durationSec: number;

  durationSeconds?: number;

  playbackUrl: string;
}

export type PlaybackRole =
  | "BROADCASTER"
  | "LISTENER"
  | "CO_HOST";

export type PlaybackProtocol =
  | "WHIP"
  | "WHEP"
  | "HLS";

export interface LivePlayback {
  role: PlaybackRole;

  protocol:
    PlaybackProtocol;

  playbackUrl: string;
}

export interface LiveCoPublisher {
  userId: number;
  whepUrl: string;
}

export interface LiveCoHostRequester {
  userId: number;

  nickname:
    | string
    | null;
}

export interface EnterLiveResponse {
  liveId: number;

  isLive: boolean;

  startedAt: string;

  viewerCount?: number;
  viewCount?: number;

  bandProfileImageUrl:
    | string
    | null;

  thumbnailImageUrl?:
    | string
    | null;

  bandName: string;
  title: string;

  description:
    | string
    | null;

  // 청취자는 믹서 출력(HLS)이 준비되기 전(isLive=false)에 입장하면 서버가 null 을 준다.
  playback: LivePlayback | null;

  monitorPlaybackUrl?:
    | string
    | null;

  monitorPlaybackProtocol?:
    | PlaybackProtocol
    | null;

  myNickname?:
    | string
    | null;

  myProfileImageUrl?:
    | string
    | null;

  isCoHost?: boolean;

  isBroadcaster?: boolean;

  coPublishers?:
    LiveCoPublisher[];

  coPublisher?:
    | LiveCoPublisher[]
    | null;
}

export interface CreateLiveRequest {
  title: string;

  description?:
    | string
    | null;

  thumbnailImageUrl?:
    | string
    | null;

  scheduledAt?:
    | string
    | null;

  coHost?: number[];

  cohosts?:
    | number[]
    | null;
}

export interface CreateLiveResponse {
  audioStreamId: number;

  liveId?: number;

  path: string;

  title: string;

  startedAt?: string;

  playback?: LivePlayback;
}

export type LiveReservationCoHostStatus =
  | "OWNER"
  | "APPROVED"
  | "INVITED"
  | "REJECTED"
  | null;

export interface LiveReservationCoHostCandidate {
  bandMemberId: number;

  bandMemberProfileId: number;

  bandMemberProfileImageUrl:
    | string
    | null;

  nickname: string;

  part: string;

  status:
    LiveReservationCoHostStatus;

  userId?: number;
}

export interface LiveReservationResponse {
  liveId: number;

  title: string;

  description:
    | string
    | null;

  thumbnailImageUrl?:
    | string
    | null;

  thumbnailUrl?:
    | string
    | null;

  liveThumbnailUrl?:
    | string
    | null;

  liveThumbnailImageUrl?:
    | string
    | null;

  imageUrl?:
    | string
    | null;

  scheduledAt: string;

  cohostCandidates?:
    LiveReservationCoHostCandidate[];

  coHostCandidates?:
    LiveReservationCoHostCandidate[];
}

export interface UpdateLiveReservationRequest {
  title: string;

  description?:
    | string
    | null;

  thumbnailImageUrl?:
    | string
    | null;

  scheduledAt: string;

  coHost?:
    | number[]
    | null;
}

export interface UpdateLiveReservationResponse {
  liveId?: number;
}

export interface CloseLiveResponse {
  liveId: string;

  endedAt: string;
}

export interface LiveSummaryResponse {
  title: string;

  durationSec: number;

  closedViewerCount: number;
}

export interface LiveChatTicketResponse {
  ticket: string;

  subprotocol: string;

  expiresInSeconds: number;
}

export interface LiveMemberItem {
  bandProfileImageUrl: string | null;
  nickname: string;
  bandName: string;
  part: string[];
  isLeader: boolean;
  profileImageUrl?: string | null;
}

export interface LiveMembersResponse {
  members: LiveMemberItem[];
}

export interface LiveChatMessage {
  messageId: string;

  liveId: number;

  senderId: number;

  senderName: string;

  senderProfileImageUrl:
    | string
    | null;

  content: string;

  sentAt: string;
}

// 화면에서만 쓰는 채팅 항목. 내가 보낸 메시지는 서버 확인 전까지 pending 으로 보여 준다.
export interface LiveChatLocalMessage
  extends LiveChatMessage {
  clientMsgId?: string;

  sendStatus?:
    | "pending"
    | "failed";
}

export type LiveChatServerFrame =
  | {
      type: "live-chat.message";

      data: LiveChatMessage;

      clientMsgId:
        | string
        | null;
    }
  | {
      type: "system.event";

      data: {
        event:
          | "connected"
          | "live-ended";
      };

      clientMsgId: null;
    }
  | {
      type: "pong";

      data: Record<
        string,
        never
      >;

      clientMsgId: null;
    }
  | {
      type: "system.error";

      data: {
        code: string;
        message: string;
      };

      clientMsgId:
        | string
        | null;
    };
