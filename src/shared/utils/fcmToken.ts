import * as Notifications from "expo-notifications";

// Android: expo-notifications가 반환하는 네이티브 디바이스 토큰이 곧 FCM 토큰이다.
// (google-services.json이 app.json의 android.googleServicesFile로 연결되어 있어야 한다.)
export const getFcmToken = async (): Promise<string> => {
  const deviceToken = await Notifications.getDevicePushTokenAsync();

  if (deviceToken.type !== "android" || typeof deviceToken.data !== "string") {
    throw new Error(`FCM 토큰을 지원하지 않는 플랫폼이에요: ${deviceToken.type}`);
  }

  return deviceToken.data;
};

export const subscribeFcmTokenRefresh = (
  listener: (token: string) => void,
): (() => void) => {
  const subscription = Notifications.addPushTokenListener((deviceToken) => {
    if (deviceToken.type === "android" && typeof deviceToken.data === "string") {
      listener(deviceToken.data);
    }
  });

  return () => subscription.remove();
};
