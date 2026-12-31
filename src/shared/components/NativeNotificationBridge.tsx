import { useQueryClient } from "@tanstack/react-query";
import { router, usePathname, useRootNavigationState } from "expo-router";
import * as Notifications from "expo-notifications";
import { useEffect, useRef } from "react";
import { AppState, Platform } from "react-native";

import { notificationKeys } from "@/hooks/api/notification/useNotification";
import { getNotificationDeepLink } from "@/shared/utils/notificationDeepLink";
import { canUserEnterApp } from "@/shared/utils/onboardingEntry";
import { useAuthStore } from "@/stores/useAuthStore";
import { useModeStore } from "@/stores/useModeStore";

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

export function NativeNotificationBridge() {
  const queryClient = useQueryClient();
  const mode = useModeStore((state) => state.mode);
  const status = useAuthStore((state) => state.status);
  const user = useAuthStore((state) => state.user);
  const pathname = usePathname();
  const navigationState = useRootNavigationState();
  const response = Notifications.useLastNotificationResponse();
  const handledRef = useRef(new Set<string>());

  // 알림 권한은 앱 실행 시가 아니라 온보딩 알림 단계나 마이 > 알림 설정에서만 요청한다.
  useEffect(() => {
    if (Platform.OS === "web" || status !== "authenticated") {
      return;
    }

    const refreshNotifications = () => {
      void queryClient.invalidateQueries({ queryKey: notificationKeys.all });
    };

    refreshNotifications();
    const received = Notifications.addNotificationReceivedListener(refreshNotifications);
    const appState = AppState.addEventListener("change", (nextState) => {
      if (nextState === "active") refreshNotifications();
    });

    return () => {
      received.remove();
      appState.remove();
    };
  }, [queryClient, status]);

  useEffect(() => {
    if (
      Platform.OS === "web" ||
      !response ||
      !navigationState?.key ||
      status !== "authenticated" ||
      !user ||
      !canUserEnterApp(user) ||
      (!pathname.startsWith("/fan/") && !pathname.startsWith("/band/"))
    ) {
      return;
    }

    const identifier = response.notification.request.identifier;

    if (handledRef.current.has(identifier)) {
      return;
    }

    const path = getNotificationDeepLink(
      response.notification.request.content.data,
      mode,
    );

    if (!path) {
      return;
    }

    void queryClient.invalidateQueries({ queryKey: notificationKeys.all });
    router.push(path as Parameters<typeof router.push>[0]);
    handledRef.current.add(identifier);
    Notifications.clearLastNotificationResponse();
  }, [mode, navigationState?.key, pathname, queryClient, response, status, user]);

  return null;
}
