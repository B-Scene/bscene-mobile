import { isRunningInExpoGo } from "expo";
import { Image } from "expo-image";
import * as Linking from "expo-linking";
import { router } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { useEffect, useRef, useState } from "react";
import {
  Alert,
  ActivityIndicator,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

import {
  getAuthFailureCodes,
  logAuthQaStep,
  type AuthStage,
} from "@/features/auth/authDiagnostics";
import { getSocialLoginErrorMessage } from "@/features/auth/socialLoginError";
import {
  isSocialSdkCancellation,
  loginWithAppleSdk,
  loginWithKakaoSdk,
} from "@/features/auth/socialSdk";
import {
  useAppleLoginChallenge,
  useAppleMobileLogin,
  useKakaoMobileLogin,
  useLogin,
} from "@/hooks/api/auth/useAuth";
import { config } from "@/shared/constants/config";
import { colors } from "@/shared/constants/theme";
import { canUserEnterApp } from "@/shared/utils/onboardingEntry";
import {
  secureTokenStorage,
  type RecentOAuthProvider,
} from "@/shared/utils/secureTokenStorage";
import { useAuthStore } from "@/stores/useAuthStore";
import { useDesignPreviewStore } from "@/stores/useDesignPreviewStore";
import { getHomePathForMode, useModeStore } from "@/stores/useModeStore";
import { useOAuthSignupStore } from "@/stores/useOAuthSignupStore";
import type { MobileOAuthResponse } from "@/types/auth/auth";

WebBrowser.maybeCompleteAuthSession();

type OAuthProvider = RecentOAuthProvider;
type LoginProvider = OAuthProvider | "local";

const NATIVE_OAUTH_REDIRECT_ORIGIN = "bscenemobile://";
const NATIVE_OAUTH_CALLBACK_URL = "bscenemobile://oauth/callback";

const createOAuthUrls = (provider: OAuthProvider) => {
  const callbackUrl =
    Platform.OS === "web"
      ? Linking.createURL("oauth/callback")
      : NATIVE_OAUTH_CALLBACK_URL;

  const redirectOrigin =
    Platform.OS === "web"
      ? callbackUrl.replace(/\/oauth\/callback\/?$/, "")
      : NATIVE_OAUTH_REDIRECT_ORIGIN;

  const apiBaseUrl = config.apiBaseUrl.replace(/\/+$/, "");
  const authorizationUrl =
    `${apiBaseUrl}/oauth2/authorization/${provider}` +
    `?redirect_origin=${encodeURIComponent(redirectOrigin)}`;

  return { authorizationUrl, callbackUrl };
};

export function LoginScreen() {
  const [recentProvider, setRecentProvider] =
    useState<RecentOAuthProvider | null>(null);
  const [pendingProvider, setPendingProvider] =
    useState<LoginProvider | null>(null);
  const loginInFlight = useRef(false);
  const kakaoLoginMutation = useKakaoMobileLogin();
  const appleChallengeMutation = useAppleLoginChallenge();
  const appleLoginMutation = useAppleMobileLogin();
  const localLoginMutation = useLogin();
  const [localLoginOpen, setLocalLoginOpen] = useState(false);
  const [localLoginId, setLocalLoginId] = useState("");
  const [localLoginPassword, setLocalLoginPassword] = useState("");
  const loginPending = pendingProvider !== null;
  const localLoginPending = pendingProvider === "local";
  const setSession = useAuthStore((state) => state.setSession);
  const enableDesignPreview = useDesignPreviewStore((state) => state.enable);
  const disableDesignPreview = useDesignPreviewStore((state) => state.disable);
  const setMode = useModeStore((state) => state.setMode);
  const setOAuthSignup = useOAuthSignupStore(
    (state) => state.setOAuthSignup,
  );

  useEffect(() => {
    void secureTokenStorage
      .getLastOAuthProvider()
      .then(setRecentProvider)
      .catch(() => setRecentProvider(null));
  }, []);

  const runLogin = async (provider: LoginProvider, login: () => Promise<void>) => {
    if (loginInFlight.current) return;

    loginInFlight.current = true;
    setPendingProvider(provider);
    try {
      await login();
    } finally {
      loginInFlight.current = false;
      setPendingProvider(null);
    }
  };

  const openOAuth = async (provider: OAuthProvider) => {
    if (!config.apiBaseUrl) {
      Alert.alert(
        "OAuth 설정 필요",
        "API 서버 주소가 설정되어 있지 않습니다.",
      );
      return;
    }

    const { authorizationUrl, callbackUrl } = createOAuthUrls(provider);

    try {
      const result = await WebBrowser.openAuthSessionAsync(
        authorizationUrl,
        callbackUrl,
      );

      if (result.type !== "success") return;

      const parsed = Linking.parse(result.url);
      const code =
        typeof parsed.queryParams?.code === "string"
          ? parsed.queryParams.code
          : null;

      if (!code) {
        Alert.alert(
          "소셜 로그인",
          "로그인 인증 코드를 받지 못했어요.",
        );
        return;
      }

      router.replace(
        `/oauth/callback?code=${encodeURIComponent(code)}&provider=${provider}` as Parameters<
          typeof router.replace
        >[0],
      );
    } catch {
      Alert.alert(
        "소셜 로그인",
        "소셜 로그인 중 문제가 발생했어요.",
      );
    }
  };

  const completeMobileLogin = async (
    data: MobileOAuthResponse,
    provider: RecentOAuthProvider,
  ) => {
    if (!data || typeof data.isNewUser !== "boolean") {
      throw new Error("예상하지 못한 로그인 응답입니다.");
    }

    if (data.isNewUser) {
      if (!data.signupToken) {
        throw new Error("신규 가입 토큰을 받지 못했습니다.");
      }

      if (useAuthStore.getState().status === "authenticated") {
        await useAuthStore.getState().clearSession();
      }
      setOAuthSignup({
        signupToken: data.signupToken,
        socialEmail: data.email,
        provider,
      });
      if (provider === "kakao") logAuthQaStep("new-user");
      router.replace("/signup");
      return;
    }

    if (!data.token?.accessToken || !data.token.refreshToken || !data.token.user) {
      throw new Error("예상하지 못한 로그인 토큰 응답입니다.");
    }

    if (provider === "kakao") logAuthQaStep("existing-user");
    disableDesignPreview();
    await setSession(data.token);
    if (provider === "kakao") logAuthQaStep("session-save");
    await secureTokenStorage.setLastOAuthProvider(provider);
    setRecentProvider(provider);

    const nextPath = canUserEnterApp(data.token.user)
      ? getHomePathForMode(data.token.user.currentMode)
      : "/onboarding/agreement";

    router.replace(nextPath as Parameters<typeof router.replace>[0]);
  };

  const handleLocalLogin = async () => {
    if (!config.isDevelopmentApi || loginInFlight.current) return;

    const loginId = localLoginId.trim();
    const password = localLoginPassword;

    if (!loginId || !password) {
      Alert.alert(
        "로컬 로그인",
        "아이디와 비밀번호를 모두 입력해 주세요.",
      );
      return;
    }

    await runLogin("local", async () => {
      logAuthQaStep("local-login");

      try {
        const session = await localLoginMutation.mutateAsync({
          loginId,
          password,
        });

        disableDesignPreview();
        await setSession(session);

        const nextPath = canUserEnterApp(session.user)
          ? getHomePathForMode(session.user.currentMode)
          : "/onboarding/agreement";

        router.replace(nextPath as Parameters<typeof router.replace>[0]);
      } catch (error) {
        logAuthQaStep("local-login", getAuthFailureCodes(error));
        const message = getSocialLoginErrorMessage(error, "로컬 계정");

        Alert.alert("QA 로그인 실패", message);
      }
    });
  };

  const handleKakaoLogin = async () => {
    if (loginInFlight.current) return;

    if (Platform.OS === "web") {
      await runLogin("kakao", () => openOAuth("kakao"));
      return;
    }

    if (isRunningInExpoGo()) {
      Alert.alert(
        "Expo Go 디자인 확인",
        "화면 디자인은 확인할 수 있지만 카카오 SDK 로그인은 개발 빌드에서만 동작합니다.",
      );
      return;
    }

    if (!config.kakaoNativeAppKey.trim()) {
      Alert.alert(
        "카카오 로그인 설정 필요",
        "EXPO_PUBLIC_KAKAO_NATIVE_APP_KEY를 설정한 뒤 개발 빌드를 다시 만들어 주세요.",
      );
      return;
    }

    await runLogin("kakao", async () => {
      const flow: { stage: AuthStage } = { stage: "sdk-init" };
      logAuthQaStep(flow.stage);

      try {
        const accessToken = await loginWithKakaoSdk(() => {
          flow.stage = "sdk-login";
          logAuthQaStep(flow.stage);
        });
        flow.stage = "token-received";
        logAuthQaStep(flow.stage);
        flow.stage = "api-request";
        logAuthQaStep(flow.stage);
        const data = await kakaoLoginMutation.mutateAsync({ accessToken });
        flow.stage = "api-response";
        logAuthQaStep(flow.stage);
        await completeMobileLogin(data, "kakao");
      } catch (error) {
        logAuthQaStep(flow.stage, getAuthFailureCodes(error));
        if (!isSocialSdkCancellation(error)) {
          const errorCode = getAuthFailureCodes(error).sdkCode;
          const message = flow.stage === "sdk-init"
            ? "카카오 SDK를 시작하지 못했어요. 앱 설정을 확인해 주세요."
            : flow.stage === "sdk-login"
              ? errorCode === "KOE009" || errorCode?.toLowerCase().includes("key_hash")
                ? "카카오 Android 키 해시가 일치하지 않아요. APK 서명 키를 확인해 주세요."
                : "카카오 인증을 완료하지 못했어요. 앱 설정과 네트워크를 확인해 주세요."
              : getSocialLoginErrorMessage(error, "카카오");
          Alert.alert(
            "카카오 로그인 실패",
            message,
          );
        }
      }
    });
  };

  const handleAppleLogin = async () => {
    if (loginInFlight.current) return;

    if (Platform.OS === "web") {
      await runLogin("apple", () => openOAuth("apple"));
      return;
    }

    if (isRunningInExpoGo()) {
      Alert.alert(
        "Expo Go 디자인 확인",
        "화면 디자인은 확인할 수 있지만 Apple SDK 로그인은 B:Scene 개발 빌드에서 최종 확인해야 합니다.",
      );
      return;
    }

    if (Platform.OS !== "ios") {
      Alert.alert(
        "Apple 로그인",
        "Apple SDK 로그인은 iOS에서만 지원합니다.",
      );
      return;
    }

    await runLogin("apple", async () => {
      try {
        const challenge = await appleChallengeMutation.mutateAsync();

        if (!challenge.challengeId || !challenge.nonce) {
          throw new Error("Apple 로그인 요청 정보를 받지 못했습니다.");
        }

        const credential = await loginWithAppleSdk(challenge.nonce);
        const data = await appleLoginMutation.mutateAsync({
          identityToken: credential.identityToken,
          authorizationCode: credential.authorizationCode,
          challengeId: challenge.challengeId,
        });
        await completeMobileLogin(data, "apple");
      } catch (error) {
        if (!isSocialSdkCancellation(error)) {
          Alert.alert(
            "Apple 로그인 실패",
            getSocialLoginErrorMessage(error, "Apple"),
          );
        }
      }
    });
  };

  return (
    <ScrollView
      style={styles.root}
      contentContainerStyle={styles.scrollContent}
      automaticallyAdjustKeyboardInsets
      keyboardDismissMode="interactive"
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
    >
      <View
        style={[
          styles.content,
          config.isDevelopmentApi &&
            (__DEV__ || localLoginOpen) &&
            styles.contentWithLocalLogin,
        ]}
      >
        <View style={styles.logoFrame}>
          <Image
            source={require("../../../assets/images/auth/login-logo.svg")}
            style={styles.logo}
          />
        </View>

        <Text
          allowFontScaling={false}
          adjustsFontSizeToFit
          numberOfLines={1}
          style={styles.brandHeadline}
        >
          Be the Scene!
        </Text>
        <Text maxFontSizeMultiplier={1.15} style={styles.brandDescription}>
          당신이 무대가 되는 순간
        </Text>

        <View
          style={[
            styles.socialDivider,
            recentProvider === "kakao" && styles.socialDividerAboveBubble,
          ]}
        >
          <Image
            source={require("../../../assets/images/auth/login-divider-left.svg")}
            style={styles.dividerLeft}
          />
          <Text
            allowFontScaling={false}
            adjustsFontSizeToFit
            numberOfLines={1}
            style={styles.socialTitle}
          >
            SNS 계정으로 간편하게 시작하기
          </Text>
          <Image
            source={require("../../../assets/images/auth/login-divider-right.svg")}
            style={styles.dividerRight}
          />
        </View>

        {recentProvider === "kakao" ? (
          <RecentLoginBubble provider="kakao" />
        ) : null}

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="카카오 로그인"
          disabled={loginPending}
          accessibilityState={{ busy: pendingProvider === "kakao" }}
          style={({ pressed }) => [
            styles.kakaoButton,
            pressed && styles.pressed,
            pendingProvider === "kakao" && styles.disabled,
          ]}
          onPress={() => void handleKakaoLogin()}
        >
          {pendingProvider === "kakao" ? (
            <ActivityIndicator color={colors.neutral900} />
          ) : (
            <>
              <Image
                source={require("../../../assets/images/auth/kakao-login-mark.svg")}
                contentFit="contain"
                style={styles.kakaoMark}
              />
              <Text style={styles.kakaoLabel} maxFontSizeMultiplier={1.5}>
                카카오 로그인
              </Text>
            </>
          )}
        </Pressable>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Apple로 로그인"
          disabled={loginPending}
          accessibilityState={{ busy: pendingProvider === "apple" }}
          style={({ pressed }) => [
            styles.appleButton,
            pressed && styles.pressed,
            pendingProvider === "apple" && styles.disabled,
          ]}
          onPress={() => void handleAppleLogin()}
        >
          {pendingProvider === "apple" ? (
            <View style={styles.appleLoading}>
              <ActivityIndicator color={colors.white} />
            </View>
          ) : (
            <Image
              source={require("../../../assets/images/auth/apple-login-button-square.png")}
              contentFit="contain"
              style={styles.loginButtonImage}
            />
          )}
        </Pressable>

        {recentProvider === "apple" ? (
          <RecentLoginBubble provider="apple" />
        ) : null}

        {config.isDevelopmentApi ? (
          <View style={styles.localLoginSection}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="로컬 로그인 입력 열기"
              disabled={loginPending}
              style={({ pressed }) => [
                styles.localLoginToggle,
                pressed && styles.pressed,
              ]}
              onPress={() => setLocalLoginOpen((open) => !open)}
            >
              <Text style={styles.localLoginToggleText}>
                {localLoginOpen ? "로컬 로그인 닫기" : "로컬 로그인"}
              </Text>
            </Pressable>

            {localLoginOpen ? (
              <View style={styles.localLoginForm}>
                <TextInput
                  accessibilityLabel="로컬 로그인 아이디"
                  autoCapitalize="none"
                  autoCorrect={false}
                  keyboardType="email-address"
                  placeholder="아이디"
                  placeholderTextColor={colors.neutral500}
                  style={styles.localLoginInput}
                  value={localLoginId}
                  onChangeText={setLocalLoginId}
                />
                <TextInput
                  accessibilityLabel="로컬 로그인 비밀번호"
                  autoCapitalize="none"
                  autoCorrect={false}
                  placeholder="비밀번호"
                  placeholderTextColor={colors.neutral500}
                  secureTextEntry
                  style={styles.localLoginInput}
                  textContentType="password"
                  value={localLoginPassword}
                  onChangeText={setLocalLoginPassword}
                  onSubmitEditing={() => void handleLocalLogin()}
                />
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="로컬 계정으로 로그인"
                  disabled={loginPending}
                  accessibilityState={{ busy: localLoginPending }}
                  style={({ pressed }) => [
                    styles.localLoginSubmit,
                    pressed && styles.pressed,
                    localLoginPending && styles.disabled,
                  ]}
                  onPress={() => void handleLocalLogin()}
                >
                  <Text style={styles.localLoginSubmitText}>
                    {localLoginPending ? "로그인 중" : "로그인"}
                  </Text>
                </Pressable>
              </View>
            ) : null}
          </View>
        ) : null}

        {__DEV__ ? (
          <>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="온보딩 화면 확인하기"
              style={({ pressed }) => [
                styles.onboardingPreviewButton,
                config.isDevelopmentApi &&
                  (localLoginOpen
                    ? styles.onboardingPreviewButtonWithLocalOpen
                    : styles.onboardingPreviewButtonWithLocalClosed),
                pressed && styles.pressed,
              ]}
              onPress={() => router.push("/onboarding/agreement")}
            >
              <Text style={styles.previewButtonText}>
                온보딩 화면 확인하기 (개발용)
              </Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="페이지 확인하기"
              style={({ pressed }) => [
                styles.homePreviewButton,
                config.isDevelopmentApi &&
                  (localLoginOpen
                    ? styles.homePreviewButtonWithLocalOpen
                    : styles.homePreviewButtonWithLocalClosed),
                pressed && styles.pressed,
              ]}
              onPress={() => {
                enableDesignPreview();
                setMode("fan");
                router.replace("/fan/home");
              }}
            >
              <Text style={styles.previewButtonText}>
                페이지 확인하기 (개발용)
              </Text>
            </Pressable>
          </>
        ) : null}
      </View>
    </ScrollView>
  );
}

function RecentLoginBubble({ provider }: { provider: RecentOAuthProvider }) {
  const isKakao = provider === "kakao";

  return (
    <View
      pointerEvents="none"
      style={[
        styles.recentBubble,
        isKakao ? styles.recentKakao : styles.recentApple,
      ]}
    >
      <Image
        source={
          isKakao
            ? require("../../../assets/images/auth/recent-login-pointer-down.svg")
            : require("../../../assets/images/auth/recent-login-pointer-up.svg")
        }
        style={styles.recentBubbleImage}
      />
      <View
        style={[
          styles.recentBubbleLabel,
          !isKakao && styles.recentAppleLabel,
        ]}
      >
        <Text
          adjustsFontSizeToFit
          allowFontScaling={false}
          numberOfLines={1}
          style={styles.recentBubbleText}
        >
          최근에 로그인했어요
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.white,
  },
  scrollContent: {
    flexGrow: 1,
    alignItems: "center",
  },
  content: {
    position: "relative",
    width: "100%",
    maxWidth: 393,
    minHeight: 852,
    backgroundColor: colors.white,
  },
  contentWithLocalLogin: {
    minHeight: 1080,
  },
  logoFrame: {
    position: "absolute",
    top: 175,
    left: "50%",
    width: 128,
    height: 145,
    marginLeft: -64,
  },
  logo: {
    position: "absolute",
    top: -1.8,
    left: -5.8,
    width: 139.6,
    height: 156.6,
  },
  brandHeadline: {
    position: "absolute",
    top: 366,
    left: 24,
    right: 24,
    height: 50,
    color: "#F04579",
    fontFamily: "Satoshi-BlackItalic",
    fontSize: 42,
    lineHeight: 50,
    textAlign: "center",
  },
  brandDescription: {
    position: "absolute",
    top: 430,
    left: 24,
    right: 24,
    color: "#737373",
    fontFamily: "Satoshi-Medium",
    fontSize: 16,
    lineHeight: 30,
    textAlign: "center",
  },
  socialDivider: {
    position: "absolute",
    top: 550,
    left: 15,
    right: 15,
    height: 20,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  socialDividerAboveBubble: {
    top: 523,
  },
  dividerLeft: {
    flex: 1,
    height: 1.2,
    marginLeft: 5,
  },
  socialTitle: {
    flexShrink: 1,
    color: "#737373",
    fontFamily: "Pretendard-Medium",
    fontSize: 14,
    lineHeight: 20,
    textAlign: "center",
  },
  dividerRight: {
    flex: 1,
    height: 1.2,
  },
  kakaoButton: {
    position: "absolute",
    top: 594,
    left: 24,
    right: 24,
    height: 52,
    borderRadius: 12,
    overflow: "hidden",
    backgroundColor: "#FEE500",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingHorizontal: 14,
  },
  kakaoMark: {
    width: 18,
    height: 18,
  },
  kakaoLabel: {
    color: "rgba(0, 0, 0, 0.85)",
    fontFamily: "Pretendard-SemiBold",
    fontSize: 15,
  },
  appleButton: {
    position: "absolute",
    top: 662,
    left: 24,
    right: 24,
    height: 52,
    borderRadius: 4,
    overflow: "hidden",
    backgroundColor: "#000000",
  },
  loginButtonImage: {
    width: "100%",
    height: 52,
  },
  appleLoading: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  localLoginSection: {
    position: "absolute",
    top: 750,
    left: 24,
    right: 24,
    gap: 12,
  },
  localLoginToggle: {
    width: "100%",
    height: 48,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 12,
    backgroundColor: colors.primary400,
  },
  localLoginToggleText: {
    color: colors.white,
    fontFamily: "Pretendard-SemiBold",
    fontSize: 14,
    lineHeight: 20,
  },
  localLoginForm: {
    gap: 10,
  },
  localLoginInput: {
    width: "100%",
    height: 48,
    paddingHorizontal: 16,
    borderWidth: 1,
    borderColor: colors.neutral400,
    borderRadius: 12,
    backgroundColor: colors.white,
    color: colors.neutral900,
    fontFamily: "Pretendard-Medium",
    fontSize: 14,
  },
  localLoginSubmit: {
    width: "100%",
    height: 48,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 12,
    backgroundColor: colors.primary400,
  },
  localLoginSubmitText: {
    color: colors.white,
    fontFamily: "Pretendard-SemiBold",
    fontSize: 14,
    lineHeight: 20,
  },
  onboardingPreviewButton: {
    position: "absolute",
    top: 742,
    left: 24,
    right: 24,
    height: 44,
    borderWidth: 1,
    borderColor: colors.primary400,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.white,
  },
  onboardingPreviewButtonWithLocalClosed: {
    top: 814,
  },
  onboardingPreviewButtonWithLocalOpen: {
    top: 960,
  },
  homePreviewButton: {
    position: "absolute",
    top: 798,
    left: 24,
    right: 24,
    height: 44,
    borderWidth: 1,
    borderColor: colors.primary400,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.white,
  },
  homePreviewButtonWithLocalClosed: {
    top: 870,
  },
  homePreviewButtonWithLocalOpen: {
    top: 1016,
  },
  previewButtonText: {
    color: colors.primary400,
    fontFamily: "Pretendard-SemiBold",
    fontSize: 14,
    lineHeight: 20,
  },
  recentBubble: {
    position: "absolute",
    left: "50%",
    width: 106,
    height: 35,
    marginLeft: -53,
    zIndex: 2,
  },
  recentKakao: {
    top: 555,
  },
  recentApple: {
    top: 718,
  },
  recentBubbleImage: {
    position: "absolute",
    width: 106,
    height: 35,
  },
  recentBubbleLabel: {
    height: 28,
    justifyContent: "center",
    paddingHorizontal: 8,
  },
  recentAppleLabel: {
    marginTop: 7,
  },
  recentBubbleText: {
    color: "#FFFFFF",
    fontFamily: "Pretendard-Medium",
    fontSize: 10,
    lineHeight: 12,
    includeFontPadding: false,
    textAlign: "center",
  },
  pressed: {
    opacity: 0.82,
  },
  disabled: {
    opacity: 0.6,
  },
});
