// EAS exposes these variables on the build worker, before native prebuild.
if (
  process.env.EAS_BUILD_PROFILE === "preview-dev" &&
  process.env.EAS_BUILD_PLATFORM === "android" &&
  !process.env.EXPO_PUBLIC_KAKAO_NATIVE_APP_KEY?.trim()
) {
  console.error(
    "[build] preview-dev Android APK에 EXPO_PUBLIC_KAKAO_NATIVE_APP_KEY가 없습니다. EAS preview 환경에 키를 설정한 뒤 다시 빌드해 주세요.",
  );
  process.exitCode = 1;
}
