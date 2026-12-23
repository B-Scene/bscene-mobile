import { Image } from "expo-image";

import { Pressable, StyleSheet, Text, View } from "react-native";

import { colors, textStyles } from "@/shared/constants/theme";

export function LiveRoomStartGuide({ onClose }: { onClose: () => void }) {
  return (
    <View pointerEvents="box-none" style={styles.container}>
      <View style={styles.bubble}>
        <View style={styles.content}>
          <View style={styles.copy}>
            <Text style={styles.title} numberOfLines={1} adjustsFontSizeToFit>
              라이브를 시작할 준비가 되셨나요?
            </Text>

            <Text style={styles.description}>
              마이크 버튼을 누르면 라이브 방송이{"\n"}
              시작돼요
            </Text>
          </View>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="안내 닫기"
            style={styles.closeButton}
            hitSlop={10}
            onPress={onClose}
          >
            <Image
              source={require("../../../assets/images/live/live-c-bubble-close.svg")}
              style={styles.closeIcon}
              contentFit="contain"
            />
          </Pressable>
        </View>

        <Image
          source={require("../../../assets/images/live/live-c-bubble-tail.svg")}
          style={styles.tail}
          contentFit="contain"
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 121,
    zIndex: 25,
    alignItems: "center",
  },

  bubble: {
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 16,
    backgroundColor: colors.white,
    width: 266,
    maxWidth: "94%",
    paddingHorizontal: 18,
    paddingVertical: 12,
  },

  content: {
    width: "100%",
    paddingRight: 30,
  },

  copy: {
    alignItems: "center",
    gap: 12,
  },

  closeButton: {
    position: "absolute",
    right: 0,
    top: 0,
  },

  closeIcon: {
    width: 20,
    height: 20,
  },

  title: {
    ...textStyles.body6,
    width: "100%",
    color: "#100C17",
    textAlign: "center",
  },

  description: {
    ...textStyles.caption1,
    width: "100%",
    color: colors.neutral600,
    textAlign: "center",
  },

  tail: {
    position: "absolute",
    bottom: -17,
    alignSelf: "center",
    width: 53,
    height: 29.15,
    transform: [{ rotate: "180deg" }],
  },
});
