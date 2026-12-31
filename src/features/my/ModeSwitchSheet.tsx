import { MarqueeText } from "@/shared/components/MarqueeText";
import { router, usePathname, type Href } from "expo-router";
import { useState, type ReactNode } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useChangeUserMode, useToggleUserMode } from "@/hooks/api/user/useMode";
import { useMyProfilesQuery } from "@/hooks/api/user/useMyProfiles";
import { AppIcon } from "@/shared/components/AppIcon";
import { BottomSheetHandle, BottomSheetModal } from "@/shared/components/BottomSheetModal";
import { ProfileImage } from "@/shared/components/ProfileImage";
import { Toast } from "@/shared/components/Toast";
import {
  formatBandGenres,
  formatBandRegions,
} from "@/shared/constants/bandLabels";
import { colors, shadows, textStyles } from "@/shared/constants/theme";
import { useAuthStore } from "@/stores/useAuthStore";
import { useDesignPreviewStore } from "@/stores/useDesignPreviewStore";
import { useModeStore } from "@/stores/useModeStore";
import { useOnboardingDraftStore } from "@/stores/useOnboardingDraftStore";

const FAN_START_ID = "fan-start";
const BAND_START_ID = "band-start";
const BAND_CREATE_PATH = "/band/my/profile/new" as Href;

function AccountRow({
  avatar,
  name,
  subtitle,
  selected,
  selectedTone,
  onSelect,
}: {
  avatar: ReactNode;
  name: string;
  subtitle?: string;
  selected: boolean;
  selectedTone: "fan" | "band";
  onSelect: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      style={[
        styles.accountRow,
        selected && selectedTone === "fan" && styles.accountRowSelectedFan,
      ]}
      onPress={onSelect}
    >
      <View style={styles.accountMain}>
        {avatar}
        <View style={styles.accountText}>
          <MarqueeText
            style={[styles.accountName, !subtitle && styles.accountNameMuted]}>
            {name}
          </MarqueeText>
          {subtitle ? (
            <MarqueeText style={styles.accountSubtitle}>
              {subtitle}
            </MarqueeText>
          ) : null}
        </View>
      </View>

      <AppIcon
        name={
          !selected
            ? "checkEmpty"
            : selectedTone === "fan"
            ? "checkCircleFan"
            : "checkCircleBand"
        }
      />
    </Pressable>
  );
}

export function ModeSwitchSheet({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const insets = useSafeAreaInsets();
  const pathname = usePathname();
  const setMode = useModeStore((state) => state.setMode);
  const designPreviewEnabled = useDesignPreviewStore((state) => state.enabled);
  const isDesignPreview = __DEV__ && designPreviewEnabled;
  const setCurrentMode = useAuthStore((state) => state.setCurrentMode);
  const setOnboardingModes = useOnboardingDraftStore((state) => state.setModes);
  const resetOnboardingDraft = useOnboardingDraftStore((state) => state.reset);
  const changeUserMode = useChangeUserMode();
  const toggleUserMode = useToggleUserMode();
  const { data: profiles } = useMyProfilesQuery(
    { type: "all" },
    { enabled: !isDesignPreview },
  );
  const { data: bandProfiles } = useMyProfilesQuery(
    { type: "band" },
    { enabled: !isDesignPreview },
  );

  const fanProfile = profiles?.fanProfile ?? null;
  const fanAccountId = fanProfile
    ? `fan-${fanProfile.fanProfileId}`
    : FAN_START_ID;
  const bandAccounts = (
    bandProfiles?.bandProfiles.length
      ? bandProfiles.bandProfiles
      : profiles?.bandProfiles ?? []
  ).map((band) => ({
    ...band,
    id: `band-${band.bandId}`,
    subtitle: [formatBandGenres(band), formatBandRegions(band)]
      .filter(Boolean)
      .join(" · "),
  }));
  const isFanMode = pathname.startsWith("/fan");
  const initialSelectedId =
    isFanMode && fanProfile
      ? fanAccountId
      : bandAccounts.find((band) => band.isActive)?.id ??
        bandAccounts[0]?.id ??
        (isFanMode ? FAN_START_ID : BAND_START_ID);

  const [pickedId, setPickedId] = useState<string | null>(null);
  const [showError, setShowError] = useState(false);
  const selectedId = pickedId ?? initialSelectedId;

  const close = () => {
    setPickedId(null);
    setShowError(false);
    onClose();
  };

  const isSelectionUnchanged = selectedId === initialSelectedId;
  const isDisabled =
    isSelectionUnchanged ||
    changeUserMode.isPending ||
    toggleUserMode.isPending;
  const isFanSelected = selectedId.startsWith("fan");

  const finishSwitch = () => {
    setMode(isFanSelected ? "fan" : "band");
    void setCurrentMode(isFanSelected ? "FAN" : "BAND");
    close();
    router.replace(isFanSelected ? "/fan/home" : "/band/home");
  };

  const openBandCreate = () => {
    if (isDesignPreview) {
      setMode("band");
      close();
      router.replace("/band/home");
      return;
    }

    if (!isFanMode) {
      close();
      router.push(BAND_CREATE_PATH);
      return;
    }

    const enterBandCreate = () => {
      setMode("band");
      void setCurrentMode("BAND");
      close();
      router.replace("/band/home");
      router.push(BAND_CREATE_PATH);
    };
    const onError = () => setShowError(true);
    const band =
      bandAccounts.find((account) => account.isActive) ?? bandAccounts[0];

    setShowError(false);

    if (band) {
      changeUserMode.mutate(
        { profileId: band.bandMemberProfileId, type: "BAND" },
        { onSuccess: enterBandCreate, onError },
      );
      return;
    }

    toggleUserMode.mutate(undefined, { onSuccess: enterBandCreate, onError });
  };

  const switchMode = () => {
    if (isDesignPreview) {
      const nextMode = isFanSelected ? "fan" : "band";
      setMode(nextMode);
      close();
      router.replace(nextMode === "fan" ? "/fan/home" : "/band/home");
      return;
    }

    if (selectedId === FAN_START_ID) {
      resetOnboardingDraft();
      setOnboardingModes(["FAN", "BAND"], "FAN");
      close();
      router.push("/onboarding/fan-nickname");
      return;
    }

    if (selectedId === BAND_START_ID) {
      setShowError(false);
      toggleUserMode.mutate(undefined, {
        onSuccess: finishSwitch,
        onError: () => setShowError(true),
      });
      return;
    }

    const selectedBand = bandAccounts.find((band) => band.id === selectedId);
    const profileId = isFanSelected
      ? fanProfile?.fanProfileId
      : selectedBand?.bandMemberProfileId;

    if (!profileId) return;

    setShowError(false);
    changeUserMode.mutate(
      { profileId, type: isFanSelected ? "FAN" : "BAND" },
      {
        onSuccess: finishSwitch,
        onError: () => setShowError(true),
      },
    );
  };

  return (
    <BottomSheetModal open={open} maxHeight="85%" onClose={close}>
      <View
        style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 50) }]}
      >
        <BottomSheetHandle style={styles.handle} />
        <Text style={styles.title}>모드 전환</Text>

        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.sections}
        >
          <View style={styles.section}>
            <Text style={[styles.sectionTitle, styles.fanTitle]}>팬 모드</Text>
            <AccountRow
              avatar={
                fanProfile ? (
                  <ProfileImage
                    imageUrl={fanProfile.profileImageUrl}
                    size={35}
                  />
                ) : (
                  <View style={styles.plusAvatar}>
                    <AppIcon name="plus" />
                  </View>
                )
              }
              name={
                isDesignPreview
                  ? "팬 모드"
                  : fanProfile?.nickname || "팬 모드 시작하기"
              }
              subtitle={fanProfile?.email}
              selected={selectedId === fanAccountId}
              selectedTone="fan"
              onSelect={() => setPickedId(fanAccountId)}
            />
          </View>

          <View style={styles.section}>
            <Text style={[styles.sectionTitle, styles.bandTitle]}>
              밴드 모드
            </Text>
            {bandAccounts.length > 0 ? (
              bandAccounts.map((band) => (
                <AccountRow
                  key={band.id}
                  avatar={
                    <ProfileImage
                      imageUrl={band.profileImageUrl}
                      size={35}
                      variant="band"
                    />
                  }
                  name={band.bandName}
                  subtitle={band.subtitle}
                  selected={selectedId === band.id}
                  selectedTone="band"
                  onSelect={() => setPickedId(band.id)}
                />
              ))
            ) : (
              <AccountRow
                avatar={
                  <View style={styles.plusAvatar}>
                    <AppIcon name="plus" />
                  </View>
                }
                name={isDesignPreview ? "밴드 모드" : "밴드 모드 시작하기"}
                selected={selectedId === BAND_START_ID}
                selectedTone="band"
                onSelect={() => setPickedId(BAND_START_ID)}
              />
            )}
          </View>
        </ScrollView>

        <View style={styles.divider} />
        <Pressable
          accessibilityRole="button"
          disabled={changeUserMode.isPending || toggleUserMode.isPending}
          style={styles.createBand}
          onPress={openBandCreate}
        >
          <Text style={styles.createBandText}>+ 새 밴드 만들기</Text>
        </Pressable>

        <Pressable
          accessibilityRole="button"
          disabled={isDisabled}
          style={[
            styles.submit,
            isDisabled
              ? styles.submitDisabled
              : isFanSelected
              ? styles.submitFan
              : styles.submitBand,
          ]}
          onPress={switchMode}
        >
          <Text
            adjustsFontSizeToFit
            numberOfLines={1}
            style={[styles.submitText, isDisabled && styles.submitTextDisabled]}
          >
            모드 전환
          </Text>
        </Pressable>
      </View>

      <Toast
        open={showError}
        tone="error"
        message="모드 전환에 실패했어요. 다시 시도해주세요"
        onClose={() => setShowError(false)}
      />
    </BottomSheetModal>
  );
}

const styles = StyleSheet.create({
  sheet: {
    flexShrink: 1,
    alignItems: "center",
    gap: 16,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    backgroundColor: colors.white,
    paddingHorizontal: 15,
    paddingTop: 20,
  },
  handle: {
    width: 44,
    height: 4,
    borderRadius: 4,
    backgroundColor: "#DEDEDE",
  },
  title: {
    ...textStyles.label1,
    color: colors.neutral900,
    textAlign: "center",
  },
  scroll: {
    alignSelf: "stretch",
    flexGrow: 0,
    flexShrink: 1,
  },
  sections: {
    gap: 24,
    paddingHorizontal: 7.5,
    paddingVertical: 8,
  },
  section: {
    gap: 12,
  },
  sectionTitle: {
    ...textStyles.label2,
    marginBottom: 4,
  },
  fanTitle: {
    color: colors.primary400,
  },
  bandTitle: {
    color: colors.secondary500,
  },
  accountRow: {
    ...shadows.card,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "transparent",
    backgroundColor: colors.white,
    paddingLeft: 11,
    paddingRight: 14,
    paddingVertical: 11,
  },
  accountRowSelectedFan: {
    borderColor: colors.primary400,
  },
  accountMain: {
    flex: 1,
    minWidth: 0,
    flexDirection: "row",
    alignItems: "center",
    gap: 25,
  },
  accountText: {
    flex: 1,
    minWidth: 0,
    justifyContent: "center",
  },
  accountName: {
    ...textStyles.body1,
    color: colors.neutral900,
  },
  accountNameMuted: {
    color: colors.neutral700,
  },
  accountSubtitle: {
    ...textStyles.caption2,
    color: colors.neutral600,
  },
  plusAvatar: {
    width: 35,
    height: 35,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 17.5,
    backgroundColor: colors.neutral300,
  },
  divider: {
    alignSelf: "stretch",
    height: 1,
    backgroundColor: colors.neutral400,
  },
  createBand: {
    alignSelf: "stretch",
    paddingHorizontal: 9,
  },
  createBandText: {
    ...textStyles.label2,
    color: "#71717A",
  },
  submit: {
    alignSelf: "stretch",
    minHeight: 52,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 12,
    marginHorizontal: 5,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  submitDisabled: {
    backgroundColor: colors.neutral300,
  },
  submitFan: {
    backgroundColor: colors.primary400,
  },
  submitBand: {
    backgroundColor: colors.secondary500,
  },
  submitText: {
    ...textStyles.label1,
    alignSelf: "stretch",
    color: colors.white,
    fontFamily: "Pretendard-Bold",
    includeFontPadding: false,
    textAlign: "center",
  },
  submitTextDisabled: {
    color: colors.neutral600,
  },
});
