// Android는 expo-notifications가 FCM 토큰 발급과 알림 수신을 모두 처리한다.
// React Native Firebase는 iOS에서 FCM 토큰을 받기 위해서만 사용하므로,
// Android 네이티브 링크를 끊어 expo-notifications의 FirebaseMessagingService와 충돌하지 않게 한다.
// (@react-native-firebase/app 설정 플러그인은 Android에서도 google-services 설정을 적용한다.)
module.exports = {
  dependencies: {
    "@react-native-firebase/app": {
      platforms: { android: null },
    },
    "@react-native-firebase/messaging": {
      platforms: { android: null },
    },
  },
};
