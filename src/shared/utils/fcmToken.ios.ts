import {
  getMessaging,
  getToken,
  isDeviceRegisteredForRemoteMessages,
  onTokenRefresh,
  registerDeviceForRemoteMessages,
} from "@react-native-firebase/messaging";

// iOS: expo-notifications의 디바이스 토큰은 APNs 토큰이라 백엔드의 FCM 발송에 쓸 수 없다.
// Firebase SDK가 APNs 토큰을 FCM 토큰으로 매핑해 준 값을 사용한다.
// getToken/onTokenRefresh는 Installation ID 방식으로 deprecated 예정이지만,
// installationIdEnabled를 켜지 않은 현재 설정에서는 정상 동작한다.
export const getFcmToken = async (): Promise<string> => {
  const messaging = getMessaging();

  if (!isDeviceRegisteredForRemoteMessages(messaging)) {
    await registerDeviceForRemoteMessages(messaging);
  }

  return getToken(messaging);
};

export const subscribeFcmTokenRefresh = (
  listener: (token: string) => void,
): (() => void) => onTokenRefresh(getMessaging(), listener);
