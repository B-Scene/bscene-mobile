import { Image } from "expo-image";
import { router } from "expo-router";
import {
    Pressable,
    StyleSheet,
    Text,
    View,
} from "react-native";

import {
    colors,
    shadows,
    textStyles,
} from "@/shared/constants/theme";

// Figma "C_라이브 시작하기" (5393:64355)
export function BandLiveStartCard() {
  return (
    <View style={styles.card}>
      <View style={styles.content}>
        <View style={styles.copy}>
          <View style={styles.headline}>
            <Text style={styles.title}>
              {"지금, 오디오 라이브를\n시작 해보세요!"}
            </Text>

            <Text style={styles.description}>
              {"목소리만으로 팬들과 실시간 소통,\n팔로워가 없어도 바로 시작할 수 있어요."}
            </Text>
          </View>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="라이브 시작하기"
            style={({ pressed }) => [
              styles.button,
              pressed && styles.pressed,
            ]}
            onPress={() =>
              router.push(
                "/band/live/create" as Parameters<
                  typeof router.push
                >[0],
              )
            }
          >
            <Text style={styles.buttonText}>
              라이브 시작하기
            </Text>
          </Pressable>
        </View>

        <View style={styles.micFrame}>
          <Image
            source={require("../../../assets/images/live/live-a-mic.png")}
            style={styles.micImage}
            contentFit="fill"
          />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    height: 164,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
    borderRadius: 12,
    // Figma color/primary/yellow/0 (#FFF6E5): theme 토큰 없음
    backgroundColor: "#FFF6E5",
    marginTop: 24,
    marginHorizontal: -2.5,
    ...shadows.card,
  },

  content: {
    flexDirection: "row",
    alignItems: "center",
    gap: 20,
  },

  copy: {
    width: 202,
    gap: 12,
  },

  headline: {
    gap: 6,
  },

  title: {
    ...textStyles.label1,
    color: "#000000",
  },

  description: {
    ...textStyles.caption2,
    color: colors.neutral700,
  },

  button: {
    height: 32,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 8,
    backgroundColor: colors.secondary500,
  },

  buttonText: {
    ...textStyles.caption3,
    color: colors.white,
  },

  // Figma Img_mic: 94x98, opacity 0.7, 원본 이미지를 크롭해서 표시
  micFrame: {
    width: 94,
    height: 98,
    overflow: "hidden",
    opacity: 0.7,
  },

  micImage: {
    position: "absolute",
    left: -45.63,
    top: -10.12,
    width: 182.74,
    height: 122.25,
  },

  pressed: {
    opacity: 0.72,
  },
});
