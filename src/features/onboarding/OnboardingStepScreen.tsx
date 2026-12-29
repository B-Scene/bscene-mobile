import { router, useNavigationContainerRef } from "expo-router";
import { Image } from "expo-image";
import { AlertCircle } from "lucide-react-native";
import { useEffect, useState } from "react";
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from "react-native";
import {
  SafeAreaView,
  useSafeAreaInsets,
} from "react-native-safe-area-context";
import Svg, { Circle, Path } from "react-native-svg";

import { useOAuthSignup } from "@/hooks/api/auth/useAuth";
import {
  AGREEMENT_DETAILS,
  AGREEMENTS,
  type AgreementKey,
} from "@/features/onboarding/agreementData";
import { getSignupBirthDateStatus } from "@/features/onboarding/signupBirthDate";
import {
  useCheckFanNickname,
  useGenres,
  useRegions,
  useSaveOnboarding,
} from "@/hooks/api/onboarding/useOnboarding";
import { useRegisterPushToken } from "@/hooks/api/notification/useNotification";
import { BottomSheetModal } from "@/shared/components/BottomSheetModal";
import { colors } from "@/shared/constants/theme";
import { requestPushToken } from "@/shared/utils/pushNotifications";
import { getApiErrorMessage } from "@/shared/utils/getApiErrorMessage";
import {
  canEnterApp,
  canUserEnterApp,
} from "@/shared/utils/onboardingEntry";
import { secureTokenStorage } from "@/shared/utils/secureTokenStorage";
import { useAuthStore } from "@/stores/useAuthStore";
import { getHomePathForMode } from "@/stores/useModeStore";
import { useOnboardingDraftStore } from "@/stores/useOnboardingDraftStore";
import { useOAuthSignupStore } from "@/stores/useOAuthSignupStore";
import type { ModeCode } from "@/types/onboarding/onboarding";

type Step =
  | "agreement"
  | "mode"
  | "fan-nickname"
  | "genre"
  | "region"
  | "notification-permission"
  | "complete";

type OnboardingStepScreenProps = {
  step: Step;
};

type ModeOption = "fan" | "band" | "both";

type AdditionalInfoField = "name" | "birthDatePrefix" | "genderCode";

const fallbackGenres = [
  { code: "INDIE", name: "인디" },
  { code: "POP", name: "팝" },
  { code: "POP_ROCK", name: "팝록" },
  { code: "JAZZ", name: "재즈" },
  { code: "BLUES", name: "블루스" },
  { code: "ALTERNATIVE_ROCK", name: "얼터너티브록" },
  { code: "PSYCHEDELIC_ROCK", name: "사이키델릭록" },
  { code: "ELECTRONIC_ROCK", name: "일렉트로닉록" },
  { code: "FOLK_ROCK", name: "포크록" },
  { code: "PUNK_ROCK", name: "펑크록" },
  { code: "HARD_ROCK", name: "하드록" },
  { code: "METAL", name: "메탈" },
  { code: "ETC", name: "etc" },
];

const fallbackRegions = [
  { code: "SEOUL", name: "서울" },
  { code: "GYEONGGI", name: "경기" },
  { code: "INCHEON", name: "인천" },
  { code: "BUSAN", name: "부산" },
  { code: "DAEGU", name: "대구" },
  { code: "GWANGJU", name: "광주" },
  { code: "DAEJEON", name: "대전" },
  { code: "ULSAN", name: "울산" },
  { code: "SEJONG", name: "세종" },
  { code: "CHUNGNAM", name: "충남" },
  { code: "CHUNGBUK", name: "충북" },
  { code: "JEONNAM", name: "전남" },
  { code: "JEONBUK", name: "전북" },
  { code: "GYEONGNAM", name: "경남" },
  { code: "GYEONGBUK", name: "경북" },
  { code: "GANGWON", name: "강원" },
  { code: "JEJU", name: "제주" },
];

const genreRows = [
  ["인디", "팝", "팝록", "재즈", "블루스"],
  ["얼터너티브록", "사이키델릭록", "하드록"],
  ["일렉트로닉록", "포크록", "펑크록", "메탈"],
  ["etc."],
];

const modeOptions: {
  value: ModeOption;
  title: string;
  description: string;
}[] = [
  {
    value: "fan",
    title: "팬으로 시작",
    description: "밴드 탐색 · 공연 발견 · 라이브 청취",
  },
  {
    value: "band",
    title: "밴드로 시작",
    description: "밴드 운영 · 세션 모집 · 라이브 송출",
  },
  {
    value: "both",
    title: "둘 다",
    description: "팬 활동 + 밴드 운영 모두",
  },
];

const getModeOption = (
  selectedModes: ModeCode[],
  initialMode: ModeCode | null
): ModeOption => {
  if (selectedModes.includes("FAN") && selectedModes.includes("BAND"))
    return "both";
  if (initialMode === "BAND") return "band";
  return "fan";
};

const getSelectedModes = (mode: ModeOption): ModeCode[] => {
  if (mode === "band") return ["BAND"];
  if (mode === "both") return ["FAN", "BAND"];
  return ["FAN"];
};

const getInitialMode = (mode: ModeOption): ModeCode => {
  return mode === "band" ? "BAND" : "FAN";
};

export function OnboardingStepScreen({ step }: OnboardingStepScreenProps) {
  const navigation = useNavigationContainerRef();
  const { height: viewportHeight } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const draft = useOnboardingDraftStore();
  const setSession = useAuthStore((state) => state.setSession);
  const user = useAuthStore((state) => state.user);
  const completeOnboarding = useAuthStore((state) => state.completeOnboarding);
  const { signupToken, provider, clearOAuthSignup } = useOAuthSignupStore();
  const [acceptedAgreements, setAcceptedAgreements] = useState<
    Partial<Record<AgreementKey, boolean>>
  >({});
  const [selectedAgreementKey, setSelectedAgreementKey] =
    useState<AgreementKey | null>(null);
  const [focusedAdditionalField, setFocusedAdditionalField] =
    useState<AdditionalInfoField | null>(null);
  const [isNicknameFocused, setIsNicknameFocused] = useState(false);
  const [nicknameAvailable, setNicknameAvailable] = useState<boolean | null>(
    null
  );
  const checkNicknameMutation = useCheckFanNickname();
  const oauthSignupMutation = useOAuthSignup();
  const saveOnboardingMutation = useSaveOnboarding();
  const registerPushTokenMutation = useRegisterPushToken();
  const genresQuery = useGenres(step === "genre");
  const regionsQuery = useRegions(step === "region");
  const genreOptions = genresQuery.data?.length
    ? genresQuery.data
    : fallbackGenres;
  const regionOptions = (
    regionsQuery.data?.length ? regionsQuery.data : fallbackRegions
  ).filter(
    (region) =>
      region.name !== "지역 미상" && region.code.toUpperCase() !== "UNKNOWN"
  );
  const trimmedNickname = draft.fanNickname.trim();
  const allAgreementsAccepted = AGREEMENTS.every(
    (agreement) => acceptedAgreements[agreement.key]
  );
  const requiredAgreementAccepted = AGREEMENTS.filter(
    (agreement) => agreement.required
  ).every((agreement) => acceptedAgreements[agreement.key]);
  const birthDateStatus = getSignupBirthDateStatus(
    draft.birthDatePrefix,
    draft.genderCode,
  );
  const birthDateError =
    birthDateStatus === "underage"
      ? "만 14세 이상 가입할 수 있어요"
      : birthDateStatus === "invalid"
        ? "올바른 생년월일을 입력해 주세요"
        : null;
  const additionalInfoComplete =
    draft.name.trim().length > 0 &&
    birthDateStatus === "eligible";

  const handleBack = () => {
    const isFanStepReentry =
      canUserEnterApp(user) &&
      (step === "fan-nickname" || step === "genre" || step === "region");

    if (isFanStepReentry) {
      if (router.canGoBack()) {
        router.back();
      } else {
        router.replace(
          getHomePathForMode(user?.currentMode ?? null) as Parameters<
            typeof router.replace
          >[0]
        );
      }
      return;
    }

    switch (step) {
      case "agreement":
        router.replace("/login");
        return;
      case "mode":
        router.replace("/onboarding/agreement");
        return;
      case "fan-nickname":
        router.replace("/onboarding/mode");
        return;
      case "genre":
        router.replace("/onboarding/fan-nickname");
        return;
      case "region":
        router.replace("/onboarding/genre");
        return;
      default:
        router.back();
    }
  };

  const handleAgreementNext = async () => {
    if (!additionalInfoComplete || !requiredAgreementAccepted) return;

    if (!signupToken) {
      router.push("/onboarding/mode");
      return;
    }

    try {
      const session = await oauthSignupMutation.mutateAsync({
        signupToken,
        name: draft.name.trim(),
        birthDatePrefix: draft.birthDatePrefix,
        genderCode: draft.genderCode,
        terms: [
          { termId: 1, agreed: Boolean(acceptedAgreements.age) },
          { termId: 2, agreed: Boolean(acceptedAgreements.service) },
          { termId: 3, agreed: Boolean(acceptedAgreements.privacy) },
          { termId: 4, agreed: Boolean(acceptedAgreements.marketing) },
        ],
      });

      await setSession(session);

      if (provider) {
        await secureTokenStorage.setLastOAuthProvider(provider);
      }

      clearOAuthSignup();
      router.replace("/onboarding/mode");
    } catch (error) {
      Alert.alert(
        "회원가입 실패",
        getApiErrorMessage(error, "소셜 회원가입에 실패했습니다.")
      );
    }
  };

  useEffect(() => {
    if (step !== "fan-nickname") return;
    if (!trimmedNickname) return;

    const timer = setTimeout(() => {
      checkNicknameMutation.mutate(trimmedNickname, {
        onSuccess: ({ available }) => setNicknameAvailable(available),
        onError: () => setNicknameAvailable(null),
      });
    }, 500);

    return () => clearTimeout(timer);
  }, [checkNicknameMutation, step, trimmedNickname]);

  useEffect(() => {
    if (step !== "mode") return;
    if (draft.initialMode) return;
    draft.setModes(["FAN"], "FAN");
  }, [draft, step]);

  const handleSaveOnboarding = async () => {
    if (saveOnboardingMutation.isPending) return;

    if (!draft.initialMode) {
      Alert.alert("모드 선택 필요", "팬 또는 밴드 모드를 선택해 주세요.");
      router.replace("/onboarding/mode");
      return;
    }

    const initialMode = draft.initialMode;

    try {
      const result = await saveOnboardingMutation.mutateAsync({
        name: draft.name.trim(),
        birthDatePrefix: draft.birthDatePrefix,
        genderCode: draft.genderCode,
        selectedModes: draft.selectedModes.length
          ? draft.selectedModes
          : [initialMode],
        initialMode,
        fanNickname: draft.fanNickname.trim() || undefined,
        genres: draft.genres,
        regions: draft.regions,
      });

      if (!result.currentMode || !canEnterApp(result)) {
        throw new Error("서버에서 온보딩 완료 상태를 확인하지 못했습니다.");
      }

      await completeOnboarding(result.currentMode, result.completed);
      draft.reset();
      navigation.dispatch({
        type: "RESET",
        target: navigation.getRootState().key,
        payload: {
          index: 0,
          routes: [
            {
              name: result.currentMode === "BAND" ? "band" : "fan",
              state: { routes: [{ name: "home/index" }] },
            },
          ],
        },
      });
    } catch (error) {
      Alert.alert(
        "온보딩 저장 실패",
        error instanceof Error ? error.message : "입력 정보를 확인한 뒤 다시 시도해 주세요."
      );
    }
  };

  if (step === "agreement") {
    const selectedAgreement = selectedAgreementKey
      ? AGREEMENT_DETAILS[selectedAgreementKey]
      : null;

    const toggleAgreement = (key: AgreementKey) => {
      setAcceptedAgreements((current) => ({
        ...current,
        [key]: !current[key],
      }));
    };
    const toggleAllAgreements = () => {
      const nextValue = !allAgreementsAccepted;
      setAcceptedAgreements(
        AGREEMENTS.reduce<Partial<Record<AgreementKey, boolean>>>(
          (next, agreement) => ({
            ...next,
            [agreement.key]: nextValue,
          }),
          {}
        )
      );
    };

    return (
      <OnboardingFrame
        title="회원 가입"
        showCenteredTitle
        onBack={handleBack}
        footer={
          <PrimaryButton
            label={oauthSignupMutation.isPending ? "가입 중..." : "다음"}
            disabled={
              !additionalInfoComplete ||
              !requiredAgreementAccepted ||
              oauthSignupMutation.isPending
            }
            loading={oauthSignupMutation.isPending}
            onPress={() => void handleAgreementNext()}
          />
        }
      >
        <View style={styles.additionalInfo}>
          <Text style={styles.agreementHeading}>추가정보</Text>

          <View style={styles.additionalField}>
            <RequiredFieldLabel label="이름" />
            <Text style={styles.fieldDescription}>
              세션 지원 시 사용하는 이름으로 실명 작성을 권장해요.
            </Text>
            <TextInput
              value={draft.name}
              placeholder="이름을 입력해주세요"
              placeholderTextColor={colors.neutral400}
              style={[
                styles.additionalInput,
                draft.name.trim().length > 0 && styles.additionalInputFilled,
                focusedAdditionalField === "name" &&
                  styles.additionalInputFocused,
              ]}
              onBlur={() => setFocusedAdditionalField(null)}
              onChangeText={(value) => draft.setAdditionalInfo("name", value)}
              onFocus={() => setFocusedAdditionalField("name")}
            />
          </View>

          <View style={styles.additionalField}>
            <RequiredFieldLabel label="생년월일/성별" />
            <Text style={styles.fieldDescription}>
              생년월일과 성별(주민번호 뒤 첫번째 숫자)을 입력해주세요.
            </Text>
            <View style={styles.birthRow}>
              <TextInput
                value={draft.birthDatePrefix}
                placeholder="YYMMDD"
                placeholderTextColor={colors.neutral400}
                keyboardType="number-pad"
                maxLength={6}
                style={[
                  styles.additionalInput,
                  styles.birthInput,
                  draft.birthDatePrefix.length > 0 &&
                    styles.additionalInputFilled,
                  focusedAdditionalField === "birthDatePrefix" &&
                    styles.additionalInputFocused,
                  birthDateError && styles.additionalInputError,
                ]}
                onBlur={() => setFocusedAdditionalField(null)}
                onChangeText={(value) =>
                  draft.setAdditionalInfo(
                    "birthDatePrefix",
                    value.replace(/\D/g, "").slice(0, 6)
                  )
                }
                onFocus={() => setFocusedAdditionalField("birthDatePrefix")}
              />
              <Text style={styles.birthDash}>-</Text>
              <TextInput
                value={draft.genderCode}
                keyboardType="number-pad"
                maxLength={1}
                textAlign="center"
                style={[
                  styles.additionalInput,
                  styles.genderInput,
                  draft.genderCode.length > 0 && styles.additionalInputFilled,
                  focusedAdditionalField === "genderCode" &&
                    styles.additionalInputFocused,
                ]}
                onBlur={() => setFocusedAdditionalField(null)}
                onChangeText={(value) =>
                  draft.setAdditionalInfo(
                    "genderCode",
                    value.replace(/\D/g, "").slice(0, 1)
                  )
                }
                onFocus={() => setFocusedAdditionalField("genderCode")}
              />
              <View style={styles.maskDots}>
                {Array.from({ length: 6 }).map((_, index) => (
                  <View key={index} style={styles.maskDot} />
                ))}
              </View>
            </View>
            {birthDateError ? (
              <View
                style={styles.birthErrorRow}
                accessibilityLiveRegion="polite"
              >
                <AlertCircle size={14} color={colors.error} />
                <Text style={styles.errorText}>{birthDateError}</Text>
              </View>
            ) : null}
          </View>
        </View>

        <View style={styles.agreementDivider} />
        <Text style={styles.termsHeading}>서비스 이용약관 동의</Text>

        <Pressable
          accessibilityRole="checkbox"
          accessibilityState={{ checked: allAgreementsAccepted }}
          style={[
            styles.allAgreementRow,
            allAgreementsAccepted && styles.allAgreementRowChecked,
          ]}
          onPress={toggleAllAgreements}
        >
          <AgreementCheckIcon checked={allAgreementsAccepted} circle />
          <Text style={styles.allAgreementText}>
            모두 동의 (선택 정보 포함)
          </Text>
        </Pressable>

        <View style={styles.agreementRows}>
          {AGREEMENTS.map((agreement) => {
            const checked = Boolean(acceptedAgreements[agreement.key]);

            return (
              <View key={agreement.key} style={styles.agreementRow}>
                <Pressable
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked }}
                  style={styles.agreementToggle}
                  onPress={() => toggleAgreement(agreement.key)}
                >
                  <AgreementCheckIcon checked={checked} />
                  <Text style={styles.agreementLabel}>
                    [{agreement.required ? "필수" : "선택"}] {agreement.label}
                  </Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`${agreement.label} 보기`}
                  style={styles.agreementViewButton}
                  onPress={() => setSelectedAgreementKey(agreement.key)}
                >
                  <Text style={styles.viewLink}>보기</Text>
                </Pressable>
              </View>
            );
          })}
        </View>

        <TermModal
          title={selectedAgreement?.title ?? ""}
          content={selectedAgreement?.content ?? ""}
          visible={Boolean(selectedAgreement)}
          onClose={() => setSelectedAgreementKey(null)}
        />
      </OnboardingFrame>
    );
  }

  if (step === "mode") {
    const selectedMode = getModeOption(draft.selectedModes, draft.initialMode);
    const selectMode = (mode: ModeOption) => {
      draft.setModes(getSelectedModes(mode), getInitialMode(mode));
    };

    return (
      <OnboardingFrame
        onBack={handleBack}
        footer={
          <PrimaryButton
            label="다음"
            disabled={!draft.initialMode}
            onPress={() =>
              router.push(
                draft.initialMode === "BAND"
                  ? "/onboarding/notification-permission"
                  : "/onboarding/fan-nickname"
              )
            }
          />
        }
      >
        <StepTitle title={"어떤 목적으로\n사용하시나요?"} />
        <View style={styles.modeList}>
          {modeOptions.map((option) => {
            const selected = selectedMode === option.value;

            return (
              <Pressable
                key={option.value}
                style={[styles.modeCard, selected && styles.modeCardSelected]}
                onPress={() => selectMode(option.value)}
              >
                <Text
                  style={[
                    styles.modeTitle,
                    selected && styles.modeTitleSelected,
                  ]}
                >
                  {option.title}
                </Text>
                <Text
                  style={[
                    styles.modeDescription,
                    selected && styles.modeDescriptionSelected,
                  ]}
                >
                  {option.description}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </OnboardingFrame>
    );
  }

  if (step === "fan-nickname") {
    const isDuplicate = nicknameAvailable === false;
    const canContinue = trimmedNickname.length > 0 && !isDuplicate;

    const handleChangeNickname = (value: string) => {
      draft.setFanNickname(value.slice(0, 8));
      setNicknameAvailable(null);
    };

    return (
      <OnboardingFrame
        onBack={handleBack}
        footer={
          <PrimaryButton
            label="다음"
            disabled={!canContinue}
            onPress={() => router.push("/onboarding/genre")}
          />
        }
      >
        <StepTitle
          title={"팬모드에서 사용할\n닉네임을 정해주세요"}
          description="나중에 언제든 변경할 수 있어요"
        />
        <View style={styles.nicknameBlock}>
          <TextInput
            value={draft.fanNickname}
            placeholder="8자 이내 한글 혹은 영문"
            placeholderTextColor={colors.neutral400}
            maxLength={8}
            style={[
              styles.nicknameInput,
              isNicknameFocused && !isDuplicate && styles.nicknameInputFocused,
              isDuplicate && styles.nicknameInputError,
            ]}
            onBlur={() => setIsNicknameFocused(false)}
            onChangeText={handleChangeNickname}
            onFocus={() => setIsNicknameFocused(true)}
          />
          {isDuplicate ? (
            <View style={styles.errorRow}>
              <AlertCircle size={14} color={colors.error} />
              <Text style={styles.errorText}>사용 중인 닉네임이에요</Text>
            </View>
          ) : null}
        </View>
      </OnboardingFrame>
    );
  }

  if (step === "genre") {
    const orderedRows = genreRows
      .map((row) =>
        row
          .map((name) =>
            genreOptions.find(
              (genre) =>
                genre.name === name ||
                (name === "etc." && genre.name === "etc"),
            ),
          )
          .filter((genre) => genre !== undefined)
      )
      .filter((row) => row.length > 0);

    const toggleGenre = (code: string) => {
      if (!draft.genres.includes(code) && draft.genres.length >= 3) return;
      draft.toggleGenre(code);
    };

    return (
      <OnboardingFrame
        onBack={handleBack}
        footer={
          <PrimaryButton
            label="다음"
            disabled={draft.genres.length === 0}
            onPress={() => router.push("/onboarding/region")}
          />
        }
      >
        <StepTitle title="관심 장르를 선택하세요" description="최대 3개" />
        <View style={styles.pillRows}>
          {orderedRows.map((row, rowIndex) => (
            <View key={rowIndex} style={styles.pillRow}>
              {row.map((genre) => (
                <Pill
                  key={genre.code}
                  label={genre.name === "etc" ? "etc." : genre.name}
                  selected={draft.genres.includes(genre.code)}
                  onPress={() => toggleGenre(genre.code)}
                />
              ))}
            </View>
          ))}
        </View>
      </OnboardingFrame>
    );
  }

  if (step === "region") {
    const rows = [
      regionOptions.slice(0, 5),
      regionOptions.slice(5, 10),
      regionOptions.slice(10, 15),
      regionOptions.slice(15),
    ].filter((row) => row.length > 0);

    const toggleRegion = (code: string) => {
      if (!draft.regions.includes(code) && draft.regions.length >= 2) return;
      draft.toggleRegion(code);
    };

    return (
      <OnboardingFrame
        onBack={handleBack}
        footer={
          <PrimaryButton
            label="다음"
            disabled={draft.regions.length === 0}
            onPress={() => router.push("/onboarding/notification-permission")}
          />
        }
      >
        <StepTitle title="활동 지역을 선택하세요" description="최대 2개" />
        <View style={styles.regionRows}>
          {rows.map((row, rowIndex) => (
            <View key={rowIndex} style={styles.regionRow}>
              {row.map((region) => (
                <Pill
                  key={region.code}
                  label={region.name}
                  selected={draft.regions.includes(region.code)}
                  onPress={() => toggleRegion(region.code)}
                />
              ))}
            </View>
          ))}
        </View>
      </OnboardingFrame>
    );
  }

  if (step === "notification-permission") {
    const requestNotificationPermission = async () => {
      const result = await requestPushToken().catch((error: unknown) => {
        // 권한 요청 또는 FCM 토큰 발급 단계에서 실패한 경우
        // (빌드에 google-services.json이 빠졌거나 Google Play 서비스가 없는 기기 등)
        console.warn("푸시 토큰을 발급받지 못했어요.", error);
        Alert.alert(
          "알림 설정 실패",
          "이 기기에서 푸시 토큰을 발급받지 못했어요. 마이페이지에서 다시 설정할 수 있어요."
        );
        return null;
      });

      if (!result) {
        router.push("/onboarding/complete");
        return;
      }

      if (result.status !== "granted") {
        if (result.status === "unavailable") {
          Alert.alert(
            "실제 기기에서 설정할 수 있어요",
            "푸시 알림은 iOS 또는 Android 실제 기기에서 사용할 수 있어요."
          );
        } else {
          Alert.alert(
            "알림 권한이 꺼져 있어요",
            "마이페이지에서 언제든 다시 설정할 수 있어요."
          );
        }
        router.push("/onboarding/complete");
        return;
      }

      try {
        await registerPushTokenMutation.mutateAsync({
          token: result.token,
          platform: result.platform,
        });
      } catch (error) {
        // 권한은 허용됐고 토큰도 있으므로 온보딩을 막지 않는다.
        // 온보딩 완료 후 PushTokenSync가 토큰 등록을 다시 시도한다.
        console.warn(
          "푸시 토큰을 서버에 등록하지 못했어요.",
          getApiErrorMessage(error, "알 수 없는 오류")
        );
      }

      router.push("/onboarding/complete");
    };

    return (
      <ScrollView
        style={styles.notificationRoot}
        contentContainerStyle={[
          styles.notificationContainer,
          {
            paddingTop: Math.max(
              insets.top + 24,
              Math.min(232, Math.round(viewportHeight * (232 / 852))),
            ),
            paddingBottom: Math.max(insets.bottom + 16, 58),
            paddingLeft: insets.left + 20,
            paddingRight: insets.right + 20,
          },
        ]}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.notificationContent}>
          <Image
            source={require("../../../assets/images/onboarding/notification-bell.svg")}
            style={styles.notificationGraphic}
          />
          <Text style={styles.notificationTitle}>
            중요한 소식을{"\n"}놓치지 마세요
          </Text>
          <Text style={styles.notificationDescription}>
            밴드 초대, 세션 지원 결과, 새로운 쪽지와 팔로우한 밴드의 공연,
            라이브 소식을 바로 알려드려요
          </Text>
        </View>
        <View style={styles.notificationFooter}>
          <Text style={styles.notificationHint}>
            알림 설정은 마이페이지에서 언제든 변경할 수 있어요
          </Text>
          <PrimaryButton
            label={
              registerPushTokenMutation.isPending
                ? "알림 설정 중..."
                : "알림 허용하고 시작하기"
            }
            disabled={registerPushTokenMutation.isPending}
            onPress={() => void requestNotificationPermission()}
          />
          <Pressable
            accessibilityRole="button"
            disabled={registerPushTokenMutation.isPending}
            style={styles.laterButton}
            onPress={() => router.push("/onboarding/complete")}
          >
            <Text style={styles.laterText}>나중에 하기</Text>
          </Pressable>
        </View>
      </ScrollView>
    );
  }

  return (
    <SafeAreaView edges={["top", "left", "right"]} style={styles.completeRoot}>
      <ScrollView
        contentContainerStyle={[
          styles.completeScroll,
          { paddingBottom: Math.max(insets.bottom + 16, 50) },
        ]}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.completeBody}>
          <View style={styles.completeLogoFrame}>
            <Image
              source={require("../../../assets/images/onboarding/complete-logo.svg")}
              style={styles.completeLogo}
            />
          </View>
          <Text style={styles.completeTitle}>설정이 완료됐어요</Text>
          <Text style={styles.completeDescription}>
            지금 바로 B:Scene을{"\n"}시작해보세요
          </Text>
        </View>
        <View style={styles.completeFooter}>
          <PrimaryButton
            label={
              saveOnboardingMutation.isPending ? "저장 중..." : "B:Scene 시작하기"
            }
            disabled={saveOnboardingMutation.isPending}
            onPress={handleSaveOnboarding}
          />
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

function OnboardingFrame({
  title,
  showCenteredTitle = false,
  children,
  footer,
  onBack,
}: {
  title?: string;
  showCenteredTitle?: boolean;
  children: React.ReactNode;
  footer: React.ReactNode;
  onBack: () => void;
}) {
  const insets = useSafeAreaInsets();

  return (
    <SafeAreaView edges={["top", "left", "right"]} style={styles.frameRoot}>
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        style={styles.frameRoot}
      >
        <View style={styles.topBar}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="뒤로가기"
            style={styles.backButton}
            onPress={onBack}
          >
            <Image
              source={require("../../../assets/images/band/session/search-back.svg")}
              contentFit="contain"
              style={styles.backIcon}
            />
          </Pressable>
          {showCenteredTitle ? (
            <Text style={styles.topBarTitle}>{title}</Text>
          ) : null}
          <View style={styles.backButton} />
        </View>
        <ScrollView
          contentContainerStyle={styles.frameContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {children}
        </ScrollView>
        <View
          style={[
            styles.frameFooter,
            { paddingBottom: Math.max(insets.bottom + 16, 50) },
          ]}
        >
          {footer}
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function StepTitle({
  title,
  description,
}: {
  title: string;
  description?: string;
}) {
  return (
    <View style={styles.stepTitleBlock}>
      <Text style={styles.stepTitle}>{title}</Text>
      {description ? (
        <Text style={styles.stepDescription}>{description}</Text>
      ) : null}
    </View>
  );
}

function PrimaryButton({
  label,
  disabled,
  loading,
  onPress,
}: {
  label: string;
  disabled?: boolean;
  loading?: boolean;
  onPress: () => void;
}) {
  const isDisabled = disabled || loading;

  return (
    <Pressable
      accessibilityRole="button"
      disabled={isDisabled}
      style={({ pressed }) => [
        styles.primaryButton,
        isDisabled ? styles.primaryButtonDisabled : styles.primaryButtonEnabled,
        pressed && !isDisabled && styles.pressed,
      ]}
      onPress={onPress}
    >
      <Text
        style={[
          styles.primaryButtonText,
          isDisabled
            ? styles.primaryButtonTextDisabled
            : styles.primaryButtonTextEnabled,
        ]}
      >
        {label}
      </Text>
    </Pressable>
  );
}

function AgreementCheckIcon({
  checked,
  circle = false,
}: {
  checked: boolean;
  circle?: boolean;
}) {
  const stroke = checked ? colors.primary400 : colors.neutral500;

  if (circle) {
    return (
      <Svg width={24} height={24} viewBox="0 0 24 24" fill="none">
        <Circle
          cx={12}
          cy={12}
          r={9}
          stroke={stroke}
          strokeWidth={1.5}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <Path
          d="M15 10L11 14L9 12"
          stroke={stroke}
          strokeWidth={1.5}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </Svg>
    );
  }

  return (
    <Svg width={20} height={20} viewBox="0 0 20 20" fill="none">
      <Path
        d="M18 5L8 15L3 10"
        stroke={stroke}
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

function Pill({
  label,
  selected,
  onPress,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      style={[styles.pill, selected ? styles.pillSelected : styles.pillIdle]}
      onPress={onPress}
    >
      <Text
        style={[
          styles.pillText,
          selected ? styles.pillTextSelected : styles.pillTextIdle,
        ]}
      >
        {label}
      </Text>
    </Pressable>
  );
}

function RequiredFieldLabel({ label }: { label: string }) {
  return (
    <Text style={styles.fieldLabel}>
      {label}
      <Text style={styles.requiredMark}>*</Text>
    </Text>
  );
}

function TermModal({
  title,
  content,
  visible,
  onClose,
}: {
  title: string;
  content: string;
  visible: boolean;
  onClose: () => void;
}) {
  const [shownTerm, setShownTerm] = useState({ title, content });

  // 닫히는 동안 내용이 비지 않도록 마지막 약관을 유지한다.
  if (visible && (title !== shownTerm.title || content !== shownTerm.content)) {
    setShownTerm({ title, content });
  }

  return (
    <BottomSheetModal
      open={visible}
      backdropColor="rgba(0, 0, 0, 0.4)"
      maxHeight="70%"
      onClose={onClose}
    >
      <View style={styles.termSheet}>
        <View style={styles.termHeader}>
          <Text style={styles.termTitle}>{shownTerm.title}</Text>
          <Pressable onPress={onClose}>
            <Text style={styles.termClose}>닫기</Text>
          </Pressable>
        </View>
        <ScrollView style={styles.termScroll}>
          <Text style={styles.termContent}>{shownTerm.content}</Text>
        </ScrollView>
      </View>
    </BottomSheetModal>
  );
}

const styles = StyleSheet.create({
  frameRoot: {
    flex: 1,
    backgroundColor: colors.white,
  },
  topBar: {
    height: 48,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 5,
  },
  backButton: {
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  backIcon: {
    width: 10.0276,
    height: 20.0314,
  },
  topBarTitle: {
    color: colors.neutral900,
    fontFamily: "Pretendard-SemiBold",
    fontSize: 18,
    lineHeight: 20,
  },
  frameContent: {
    paddingHorizontal: 20,
    paddingTop: 32,
    paddingBottom: 24,
  },
  frameFooter: {
    paddingHorizontal: 20,
    paddingTop: 12,
  },
  stepTitleBlock: {
    marginLeft: 8,
  },
  stepTitle: {
    color: colors.neutral900,
    fontSize: 28,
    fontWeight: "700",
    lineHeight: 38,
  },
  stepDescription: {
    color: colors.neutral600,
    fontSize: 15,
    fontWeight: "500",
    lineHeight: 20,
    marginTop: 8,
  },
  primaryButton: {
    width: "100%",
    minHeight: 52,
    paddingHorizontal: 12,
    paddingVertical: 12,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  primaryButtonEnabled: {
    backgroundColor: colors.primary400,
    borderColor: colors.primary400,
  },
  primaryButtonDisabled: {
    backgroundColor: colors.neutral300,
  },
  primaryButtonText: {
    fontFamily: "Pretendard-Bold",
    fontSize: 18,
    lineHeight: 20,
    textAlign: "center",
  },
  primaryButtonTextEnabled: {
    color: colors.white,
  },
  primaryButtonTextDisabled: {
    color: colors.neutral600,
  },
  additionalInfo: {
    gap: 16,
    marginHorizontal: 5,
    paddingTop: 6,
  },
  agreementHeading: {
    color: colors.neutral900,
    fontFamily: "Pretendard-Bold",
    fontSize: 20,
    lineHeight: 24,
  },
  additionalField: {
    gap: 8,
  },
  fieldLabel: {
    color: colors.neutral900,
    fontFamily: "Pretendard-SemiBold",
    fontSize: 15,
    lineHeight: 20,
    marginBottom: -8,
  },
  requiredMark: {
    color: colors.error,
  },
  fieldDescription: {
    color: colors.neutral500,
    fontFamily: "Pretendard-Medium",
    fontSize: 12,
    lineHeight: 18,
  },
  additionalInput: {
    height: 46,
    borderWidth: 1.5,
    borderColor: colors.neutral400,
    borderRadius: 8,
    backgroundColor: colors.white,
    color: colors.neutral900,
    fontFamily: "Pretendard-Medium",
    fontSize: 15,
    lineHeight: 20,
    outlineColor: "transparent",
    outlineWidth: 0,
    paddingHorizontal: 16,
  },
  additionalInputFilled: {
    borderColor: "#F04579",
  },
  additionalInputFocused: {
    borderColor: "#F04579",
    borderWidth: 2,
  },
  additionalInputError: {
    borderColor: colors.error,
  },
  birthErrorRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  agreementDivider: {
    height: 8,
    marginHorizontal: -20,
    marginTop: 24,
    backgroundColor: colors.neutral300,
  },
  birthRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  birthInput: {
    flex: 1,
    minWidth: 0,
  },
  birthDash: {
    color: colors.neutral600,
    fontFamily: "Pretendard-Bold",
    fontSize: 18,
    lineHeight: 20,
  },
  genderInput: {
    width: 44,
    padding: 0,
    paddingHorizontal: 0,
    textAlign: "center",
    textAlignVertical: "center",
  },
  maskDots: {
    flexShrink: 0,
    flexDirection: "row",
    gap: 5,
  },
  maskDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.neutral600,
  },
  termsHeading: {
    color: colors.neutral900,
    fontFamily: "Pretendard-Bold",
    fontSize: 20,
    lineHeight: 24,
    marginTop: 20,
  },
  allAgreementRow: {
    minHeight: 48,
    borderRadius: 8,
    backgroundColor: colors.neutral200,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginTop: 16,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  allAgreementRowChecked: {
    backgroundColor: colors.primary0,
  },
  allAgreementText: {
    flexShrink: 1,
    color: colors.neutral900,
    fontFamily: "Pretendard-SemiBold",
    fontSize: 15,
    lineHeight: 20,
  },
  agreementRows: {
    marginTop: 8,
  },
  agreementRow: {
    minHeight: 44,
    paddingLeft: 18,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  agreementToggle: {
    flex: 1,
    minWidth: 0,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  agreementViewButton: {
    width: 53,
    minHeight: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  agreementLabel: {
    flexShrink: 1,
    color: colors.neutral900,
    fontFamily: "Pretendard-Medium",
    fontSize: 14,
    lineHeight: 20,
  },
  viewLink: {
    color: colors.neutral600,
    fontFamily: "Pretendard-Medium",
    fontSize: 12,
    lineHeight: 18,
  },
  modeList: {
    gap: 12,
    marginTop: 78,
  },
  modeCard: {
    minHeight: 79,
    borderWidth: 1,
    borderColor: colors.neutral400,
    borderRadius: 12,
    backgroundColor: colors.white,
    justifyContent: "center",
    paddingHorizontal: 25,
    paddingVertical: 17,
  },
  modeCardSelected: {
    borderWidth: 2,
    borderColor: colors.primary400,
    backgroundColor: colors.primary0,
  },
  modeTitle: {
    color: colors.neutral900,
    fontSize: 18,
    fontWeight: "700",
    lineHeight: 20,
  },
  modeTitleSelected: {
    color: colors.primary400,
  },
  modeDescription: {
    color: colors.neutral600,
    fontSize: 14,
    fontWeight: "500",
    lineHeight: 20,
    marginTop: 2,
  },
  modeDescriptionSelected: {
    color: colors.neutral600,
  },
  nicknameBlock: {
    marginTop: 32,
  },
  nicknameInput: {
    minHeight: 48,
    borderWidth: 1.5,
    borderColor: colors.primary400,
    borderRadius: 8,
    backgroundColor: colors.white,
    color: colors.neutral900,
    fontFamily: "Pretendard-SemiBold",
    fontSize: 15,
    lineHeight: 20,
    outlineColor: "transparent",
    outlineWidth: 0,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  nicknameInputFocused: {
    borderColor: "#F04579",
    borderWidth: 2,
    boxShadow: "0 0 0 0.5px #F04579",
  },
  nicknameInputError: {
    borderColor: "#C62828",
    boxShadow: "none",
  },
  errorRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    marginTop: 8,
  },
  errorText: {
    flexShrink: 1,
    color: colors.error,
    fontSize: 12,
    fontWeight: "500",
    lineHeight: 18,
  },
  pillRows: {
    gap: 12,
    marginTop: 32,
  },
  pillRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 8,
  },
  regionRows: {
    alignItems: "center",
    gap: 12,
    marginTop: 32,
  },
  regionRow: {
    flexDirection: "row",
    justifyContent: "center",
    flexWrap: "wrap",
    gap: 8,
  },
  pill: {
    alignItems: "center",
    borderRadius: 18,
    minHeight: 36,
    maxWidth: "100%",
    justifyContent: "center",
    paddingHorizontal: 18,
    paddingVertical: 4,
  },
  pillSelected: {
    backgroundColor: "#FFE5ED",
  },
  pillIdle: {
    backgroundColor: colors.neutral300,
  },
  pillText: {
    fontFamily: "Pretendard-Medium",
    fontSize: 15,
    lineHeight: 20,
    textAlign: "center",
  },
  pillTextSelected: {
    color: colors.primary400,
    fontFamily: "Pretendard-Bold",
  },
  pillTextIdle: {
    color: colors.neutral600,
  },
  notificationRoot: {
    flex: 1,
    backgroundColor: colors.white,
  },
  notificationContainer: {
    flexGrow: 1,
  },
  notificationContent: {
    alignItems: "center",
  },
  notificationGraphic: {
    width: 100,
    height: 100,
  },
  notificationTitle: {
    color: colors.neutral900,
    fontSize: 28,
    fontWeight: "700",
    lineHeight: 38,
    marginTop: 24,
    textAlign: "center",
  },
  notificationDescription: {
    color: colors.neutral600,
    fontSize: 15,
    fontWeight: "500",
    lineHeight: 20,
    marginTop: 12,
    maxWidth: 328,
    textAlign: "center",
  },
  notificationFooter: {
    width: "100%",
    marginTop: "auto",
    paddingTop: 32,
    alignItems: "center",
  },
  laterButton: {
    minHeight: 44,
    alignSelf: "stretch",
    alignItems: "center",
    justifyContent: "center",
    marginTop: 8,
  },
  laterText: {
    color: colors.neutral600,
    fontSize: 15,
    fontWeight: "600",
    lineHeight: 20,
  },
  notificationHint: {
    color: colors.neutral600,
    fontSize: 12,
    fontWeight: "500",
    lineHeight: 18,
    marginBottom: 12,
    textAlign: "center",
  },
  completeRoot: {
    flex: 1,
    backgroundColor: colors.white,
  },
  completeScroll: {
    flexGrow: 1,
    paddingHorizontal: 20,
  },
  completeBody: {
    flexGrow: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingBottom: 96,
    paddingTop: 24,
  },
  completeLogoFrame: {
    width: 82,
    height: 92,
  },
  completeLogo: {
    position: "absolute",
    top: -1.8,
    left: -5.8,
    width: 93.6,
    height: 103.6,
  },
  completeTitle: {
    color: colors.neutral900,
    fontSize: 28,
    fontWeight: "700",
    lineHeight: 38,
    marginTop: 32,
    textAlign: "center",
  },
  completeDescription: {
    color: colors.neutral600,
    fontSize: 15,
    fontWeight: "500",
    lineHeight: 20,
    marginTop: 12,
    textAlign: "center",
  },
  completeFooter: {
    width: "100%",
  },
  termSheet: {
    flexShrink: 1,
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    backgroundColor: colors.white,
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 28,
  },
  termHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 16,
  },
  termTitle: {
    color: colors.neutral900,
    fontSize: 18,
    fontWeight: "700",
    lineHeight: 20,
  },
  termClose: {
    color: colors.neutral500,
    fontSize: 14,
    fontWeight: "500",
    lineHeight: 20,
  },
  termScroll: {
    maxHeight: 420,
  },
  termContent: {
    color: colors.neutral700,
    fontSize: 10,
    fontWeight: "500",
    lineHeight: 16,
  },
  pressed: {
    opacity: 0.82,
  },
});
