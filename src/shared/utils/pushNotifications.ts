import * as Notifications from "expo-notifications";
import { AndroidImportance } from "expo-notifications";
import * as Device from "expo-device";
import { Platform } from "react-native";

import { getFcmToken } from "@/shared/utils/fcmToken";
import type { PushTokenPlatform } from "@/types/notification";

type PushRegistrationResult =
  | {
      status: "granted";
      token: string;
      platform: PushTokenPlatform;
    }
  | {
      status: "denied" | "unavailable";
      token: null;
      platform: null;
    };

export const getNativePushTokenPlatform = (): PushTokenPlatform | null => {
  if (Platform.OS === "android") return "ANDROID";
  if (Platform.OS === "ios") return "IOS";
  return null;
};

// Android 13+에서는 채널을 만든 뒤에 토큰을 발급받아야 한다.
const ensureAndroidChannel = async () => {
  if (Platform.OS !== "android") return;

  await Notifications.setNotificationChannelAsync("default", {
    name: "default",
    importance: AndroidImportance.MAX,
  });
};

// 권한을 요청한 뒤 FCM 토큰을 발급한다. (온보딩 알림 권한 단계에서 사용)
export const requestPushToken = async (): Promise<PushRegistrationResult> => {
  const platform = getNativePushTokenPlatform();

  if (!Device.isDevice || !platform) {
    return { status: "unavailable", token: null, platform: null };
  }

  await ensureAndroidChannel();

  const existingPermission = await Notifications.getPermissionsAsync();
  let finalStatus = existingPermission.status;

  if (finalStatus !== "granted") {
    const requestedPermission = await Notifications.requestPermissionsAsync();
    finalStatus = requestedPermission.status;
  }

  if (finalStatus !== "granted") {
    return { status: "denied", token: null, platform: null };
  }

  const token = await getFcmToken();

  return { status: "granted", token, platform };
};

// 권한 팝업 없이, 이미 허용된 경우에만 FCM 토큰을 발급한다. (로그인/앱 실행 시 재등록용)
export const getGrantedPushToken = async () => {
  const platform = getNativePushTokenPlatform();

  if (!Device.isDevice || !platform) {
    return null;
  }

  const permission = await Notifications.getPermissionsAsync();

  if (permission.status !== "granted") {
    return null;
  }

  await ensureAndroidChannel();
  const token = await getFcmToken();

  return { token, platform };
};
