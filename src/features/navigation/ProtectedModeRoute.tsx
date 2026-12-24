import { router } from "expo-router";
import { useEffect, type PropsWithChildren } from "react";
import { ActivityIndicator, StyleSheet, View } from "react-native";

import { useOnboardingStatus } from "@/hooks/api/onboarding/useOnboarding";
import { colors } from "@/shared/constants/theme";
import {
  canEnterApp,
  canUserEnterApp,
} from "@/shared/utils/onboardingEntry";
import { useAuthStore } from "@/stores/useAuthStore";
import { useDesignPreviewStore } from "@/stores/useDesignPreviewStore";
import { getHomePathForMode, type AppMode } from "@/stores/useModeStore";
import type { ModeCode } from "@/types/onboarding/onboarding";

type ProtectedModeRouteProps = PropsWithChildren<{
  mode: AppMode;
}>;

const MODE_CODE_BY_APP_MODE: Record<AppMode, ModeCode> = {
  fan: "FAN",
  band: "BAND",
};

export function ProtectedModeRoute({
  children,
  mode,
}: ProtectedModeRouteProps) {
  const designPreviewEnabled = useDesignPreviewStore((state) => state.enabled);

  const isDesignPreview = __DEV__ && designPreviewEnabled;

  const status = useAuthStore((state) => state.status);

  const user = useAuthStore((state) => state.user);

  const restoreSession = useAuthStore((state) => state.restoreSession);

  const onboardingStatus = useOnboardingStatus({
    enabled: !isDesignPreview && status === "authenticated",
  });

  useEffect(() => {
    if (isDesignPreview) {
      return;
    }

    if (status === "idle") {
      void restoreSession();
    }
  }, [isDesignPreview, restoreSession, status]);

  useEffect(() => {
    if (isDesignPreview) {
      return;
    }

    if (status === "idle" || status === "loading") {
      return;
    }

    if (status === "guest") {
      router.replace("/login");
      return;
    }

    if (
      (user && !canUserEnterApp(user)) ||
      (onboardingStatus.data && !canEnterApp(onboardingStatus.data))
    ) {
      router.replace("/onboarding/agreement");
      return;
    }

    const requiredMode = MODE_CODE_BY_APP_MODE[mode];

    const availableModes = onboardingStatus.data?.availableModes;

    const currentMode =
      onboardingStatus.data?.currentMode ?? user?.currentMode ?? null;

    if (
      availableModes &&
      !availableModes.includes(requiredMode) &&
      currentMode !== requiredMode
    ) {
      router.replace(
        getHomePathForMode(currentMode) as Parameters<typeof router.replace>[0],
      );
    }
  }, [isDesignPreview, mode, onboardingStatus.data, status, user]);

  if (isDesignPreview) {
    return <>{children}</>;
  }

  const isRestoring = status === "idle" || status === "loading";

  const isCheckingModes =
    status === "authenticated" && onboardingStatus.isLoading;

  const requiredMode = MODE_CODE_BY_APP_MODE[mode];

  const isModeBlocked =
    Boolean(onboardingStatus.data?.availableModes) &&
    !onboardingStatus.data?.availableModes.includes(requiredMode) &&
    (onboardingStatus.data?.currentMode ?? user?.currentMode ?? null) !==
      requiredMode;

  if (
    isRestoring ||
    isCheckingModes ||
    status !== "authenticated" ||
    (user && !canUserEnterApp(user)) ||
    (onboardingStatus.data && !canEnterApp(onboardingStatus.data)) ||
    isModeBlocked
  ) {
    return (
      <View style={styles.container}>
        <ActivityIndicator color={colors.primary400} />
      </View>
    );
  }

  return <>{children}</>;
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.white,
  },
});
