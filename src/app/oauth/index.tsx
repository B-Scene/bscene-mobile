import { ActivityIndicator, StyleSheet, Text, View } from "react-native";

import { colors, textStyles } from "@/shared/constants/theme";

export default function NativeOAuthCallbackRoute() {
  return (
    <View style={styles.container}>
      <ActivityIndicator color={colors.primary400} size="large" />
      <Text style={styles.title}>카카오 로그인 처리 중...</Text>
      <Text style={styles.description}>잠시만 기다려 주세요</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.white,
    paddingHorizontal: 24,
  },
  title: {
    ...textStyles.label1,
    marginTop: 16,
    color: colors.neutral900,
    textAlign: "center",
  },
  description: {
    ...textStyles.caption1,
    marginTop: 8,
    color: colors.neutral600,
    textAlign: "center",
  },
});
