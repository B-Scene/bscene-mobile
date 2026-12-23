export interface NotificationApiResponse<T> {
  isSuccess: boolean;
  status?: number;
  code: string;
  message: string;
  result: T;
  timeStamp?: string;
}

export type PushTokenPlatform = "WEB" | "ANDROID" | "IOS";

export interface RegisterPushTokenRequest {
  token: string;
  platform: PushTokenPlatform;
}

export interface DeletePushTokenRequest {
  token: string;
}

export interface NotificationBandInvite {
  bandInviteId?: number | null;
  bandMemberId?: number | null;
  bandId: number | null;
  bandName: string;
  bandProfileImageUrl: string | null;
  actionable: boolean;
  position?: string | null;
  part?: string | null;
  role?: string | null;
  genres?: string[] | null;
  regions?: string[] | null;
  genre?: string | null;
  region?: string | null;
  memberCount?: number | null;
  acceptedMemberCount?: number | null;
  profileImageUrl?: string | null;
  [key: string]: unknown;
}

export interface NotificationItem {
  notificationId: number;
  type: string;
  title: string;
  body: string;
  isRead: boolean;
  actionable?: boolean;
  bandInvite?: NotificationBandInvite | null;
  createdAt: string;
  mode?: NotificationSettingsMode | null;
  referenceId?: number | string | null;
  deepLink?: string | null;
}

export interface GetNotificationsParams {
  cursor?: number;
  size?: number;
}

export interface NotificationsPageResponse {
  items: NotificationItem[];
  nextCursor: number | null;
  hasNext: boolean;
}

export type NotificationSettingsMode = "FAN" | "BAND";

export type NotificationSettingType =
  | "FAN_FOLLOWED_BAND_PERFORMANCE"
  | "FAN_PERFORMANCE_REMINDER"
  | "FAN_PERFORMANCE_UPDATE"
  | "FAN_FOLLOWED_BAND_LIVE_START"
  | "FAN_SCHEDULED_LIVE_REMINDER"
  | "FAN_LIVE_REPLAY_READY"
  | "BAND_NEW_SESSION_APPLICATION"
  | "BAND_SESSION_APPLICATION_STATUS"
  | "BAND_SESSION_RECRUITMENT_DEADLINE"
  | "BAND_SCHEDULED_LIVE_REMINDER"
  | "BAND_LIVE_START_STATUS";

export interface GetNotificationSettingsParams {
  mode: NotificationSettingsMode;
}

export interface NotificationSettingsResponse {
  mode: NotificationSettingsMode | null;
  values: Record<string, boolean>;
}

export interface UpdateNotificationSettingParams {
  mode: NotificationSettingsMode;
  settingType: NotificationSettingType;
  enabled: boolean;
}
