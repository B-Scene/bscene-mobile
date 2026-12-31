import { registerPushToken } from "@/api/notification";
import { getSafeErrorSummary } from "@/shared/utils/getSafeErrorSummary";
import { requestPushToken } from "@/shared/utils/pushNotifications";

export type EnablePushResult = "granted" | "denied" | "unavailable" | "failed";

// 사용자가 알림을 켤 때(마이 > 알림 설정) 기기 권한을 요청하고 토큰을 서버에 등록한다.
// 권한을 아직 묻지 않았으면 팝업이 뜨고, 이미 거부했으면 팝업 없이 denied를 돌려준다.
export const enablePushNotifications = async (): Promise<EnablePushResult> => {
  try {
    const result = await requestPushToken();

    if (result.status !== "granted") return result.status;

    await registerPushToken({ token: result.token, platform: result.platform });
    return "granted";
  } catch (error) {
    console.warn("푸시 알림을 켜지 못했어요.", getSafeErrorSummary(error));
    return "failed";
  }
};
