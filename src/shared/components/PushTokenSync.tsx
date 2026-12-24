import { useEffect, useRef } from "react";

import { registerPushToken } from "@/api/notification";
import { subscribeFcmTokenRefresh } from "@/shared/utils/fcmToken";
import { getSafeErrorSummary } from "@/shared/utils/getSafeErrorSummary";
import { canUserEnterApp } from "@/shared/utils/onboardingEntry";
import {
  getGrantedPushToken,
  getNativePushTokenPlatform,
} from "@/shared/utils/pushNotifications";
import { useAuthStore } from "@/stores/useAuthStore";

// 로그인된 사용자의 FCM 토큰을 백엔드에 등록하고, 토큰이 갱신되면 다시 등록한다.
// 권한 요청은 온보딩에서만 하고, 여기서는 이미 허용된 경우에만 토큰을 발급한다.
export function PushTokenSync() {
  const status = useAuthStore((state) => state.status);
  const userId = useAuthStore((state) => state.user?.userId ?? null);
  const onboardingCompleted = useAuthStore((state) =>
    canUserEnterApp(state.user),
  );
  const registeredKeyRef = useRef<string | null>(null);

  useEffect(() => {
    if (status !== "authenticated" || userId === null || !onboardingCompleted) {
      registeredKeyRef.current = null;
      return;
    }

    let cancelled = false;

    const register = async (token: string) => {
      const platform = getNativePushTokenPlatform();
      const key = `${userId}:${token}`;

      if (!platform || cancelled || registeredKeyRef.current === key) {
        return;
      }

      try {
        await registerPushToken({ token, platform });
        registeredKeyRef.current = key;
      } catch (error) {
        console.warn("푸시 토큰을 등록하지 못했어요.", getSafeErrorSummary(error));
      }
    };

    void getGrantedPushToken()
      .then((result) => {
        if (result) return register(result.token);
      })
      .catch((error: unknown) => {
        console.warn("푸시 토큰을 발급받지 못했어요.", error);
      });

    const unsubscribe = subscribeFcmTokenRefresh((token) => {
      void register(token);
    });

    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [onboardingCompleted, status, userId]);

  return null;
}
