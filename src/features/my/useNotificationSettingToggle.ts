import { useMemo, useState } from "react";
import { Alert, Linking } from "react-native";

import {
  useNotificationSettingsQuery,
  useUpdateNotificationSetting,
} from "@/hooks/api/notification/useNotification";
import { enablePushNotifications } from "@/shared/utils/enablePushNotifications";
import type {
  NotificationSettingsMode,
  NotificationSettingType,
} from "@/types/notification";

export const useNotificationSettingToggle = ({
  mode,
  defaultValues,
  settingTypeById,
}: {
  mode: NotificationSettingsMode;
  defaultValues: Record<string, boolean>;
  settingTypeById: Record<string, NotificationSettingType>;
}) => {
  const settingsQuery = useNotificationSettingsQuery({ mode });
  const updateSetting = useUpdateNotificationSetting();
  const [updateFailed, setUpdateFailed] = useState(false);
  const loadedValues = settingsQuery.data?.values;
  const values = useMemo(
    () => ({ ...defaultValues, ...loadedValues }),
    [defaultValues, loadedValues],
  );
  const isDisabled = settingsQuery.isLoading || updateSetting.isPending;
  const statusMessage = updateFailed
    ? "알림 설정을 변경하지 못했어요"
    : settingsQuery.isLoading
      ? "알림 설정을 불러오는 중이에요"
      : settingsQuery.isError
        ? "알림 설정을 불러오지 못했어요"
        : null;

  const toggle = async (id: string, enabled: boolean) => {
    const settingType = settingTypeById[id];

    if (!settingType || isDisabled) return;

    setUpdateFailed(false);

    try {
      await updateSetting.mutateAsync({ mode, settingType, enabled });
    } catch {
      setUpdateFailed(true);
      return;
    }

    // 온보딩에서 '나중에 하기'를 골랐거나 권한을 거부한 사용자도 여기서 다시 켤 수 있게 한다.
    if (!enabled) return;

    const pushResult = await enablePushNotifications();

    if (pushResult === "denied") {
      Alert.alert(
        "알림 권한이 꺼져 있어요",
        "기기 설정에서 B-Scene 알림을 허용하면 알림을 받을 수 있어요.",
        [
          { text: "취소", style: "cancel" },
          { text: "설정 열기", onPress: () => void Linking.openSettings() },
        ],
      );
    } else if (pushResult === "failed") {
      Alert.alert(
        "알림 설정 실패",
        "이 기기에서 푸시 토큰을 발급받지 못했어요. 잠시 후 다시 시도해 주세요.",
      );
    }
  };

  return { values, isDisabled, statusMessage, toggle };
};
