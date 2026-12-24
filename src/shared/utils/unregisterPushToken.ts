import { deletePushToken } from "@/api/notification";
import { getSafeErrorSummary } from "@/shared/utils/getSafeErrorSummary";
import { getGrantedPushToken } from "@/shared/utils/pushNotifications";

const UNREGISTER_TIMEOUT_MS = 3000;

// 로그아웃 전에 이 기기의 토큰을 서버에서 지운다. 실패하거나 느려도 로그아웃은 막지 않는다.
// 액세스 토큰이 살아 있어야 하므로 세션 정리(clearSession) 전에 호출해야 한다.
export const unregisterPushToken = async () => {
  let timedOut = false;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const unregister = async () => {
    const result = await getGrantedPushToken();
    // 시간이 지난 뒤 뒤늦게 삭제하면 다시 로그인한 계정의 토큰을 지울 수 있어 보내지 않는다.
    if (result && !timedOut) await deletePushToken({ token: result.token });
  };

  try {
    await Promise.race([
      unregister(),
      new Promise<void>((resolve) => {
        timer = setTimeout(() => {
          timedOut = true;
          resolve();
        }, UNREGISTER_TIMEOUT_MS);
      }),
    ]);
  } catch (error) {
    console.warn("푸시 토큰을 삭제하지 못했어요.", getSafeErrorSummary(error));
  } finally {
    clearTimeout(timer);
  }
};
