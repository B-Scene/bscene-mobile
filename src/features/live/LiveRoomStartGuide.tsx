import { Image } from "expo-image";

import {
    Pressable,
    StyleSheet,
    Text,
    View,
} from "react-native";

import {
    colors,
    textStyles,
} from "@/shared/constants/theme";

export function LiveRoomStartGuide({
  onClose,
}: {
  onClose: () => void;
}) {
  return (
    <View
      pointerEvents="box-none"
      style={styles.container}
    >
      <View style={styles.bubble}>
        <View style={styles.content}>
          <View style={styles.copy}>
            <Text style={styles.title}>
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
    bottom: 142,
    zIndex: 25,
    alignItems: "center",
  },

  bubble: {
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 16,
    backgroundColor: colors.white,
    paddingHorizontal: 24,
    paddingVertical: 12,
  },

  content: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 24,
  },

  copy: {
    width: 186,
    alignItems: "center",
    gap: 12,
  },

  closeIcon: {
    width: 20,
    height: 20,
  },

  title: {
    ...textStyles.body6,
    width: 200,
    color: "#100C17",
    textAlign: "center",
  },

  description: {
    ...textStyles.caption1,
    width: 200,
    color: colors.neutral600,
    textAlign: "center",
  },

  tail: {
    position: "absolute",
    bottom: -17,
    left: 106,
    width: 53,
    height: 29.15,
    transform: [{ rotate: "180deg" }],
  },
});
