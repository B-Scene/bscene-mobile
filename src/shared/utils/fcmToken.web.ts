// 웹은 별도 Web Push 흐름을 사용하므로 네이티브 FCM 토큰을 발급하지 않는다.
export const getFcmToken = async (): Promise<string> => {
  throw new Error("웹에서는 네이티브 FCM 토큰을 발급할 수 없어요.");
};

export const subscribeFcmTokenRefresh = (
  _listener: (token: string) => void,
): (() => void) => () => {};
