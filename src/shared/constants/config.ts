const apiBaseUrl = process.env.EXPO_PUBLIC_API_BASE_URL ?? "";

export const config = {
  apiBaseUrl,
  isDevelopmentApi: /^https:\/\/dev-api\.bscene\.app(?:\/|$)/i.test(
    apiBaseUrl.trim(),
  ),
  qaLoginPassword:
    process.env.EXPO_PUBLIC_QA_LOGIN_PASSWORD ?? "",
  kakaoNativeAppKey:
    process.env.EXPO_PUBLIC_KAKAO_NATIVE_APP_KEY ?? "",
  kakaoOAuthUrl: process.env.EXPO_PUBLIC_KAKAO_OAUTH_URL ?? "",
  googleOAuthUrl: process.env.EXPO_PUBLIC_GOOGLE_OAUTH_URL ?? "",
} as const;
