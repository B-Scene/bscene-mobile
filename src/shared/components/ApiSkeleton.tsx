import { useEffect, useState, type ReactNode } from "react";
import {
  Animated,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native";

import { colors } from "@/shared/constants/theme";
import { useUiMotion } from "./useUiMotion";

export function PulseView({
  children,
  style,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const enabled = useUiMotion();
  const [opacity] = useState(() => new Animated.Value(1));
  useEffect(() => {
    if (!enabled) return;
    const step = (toValue: number) =>
      Animated.timing(opacity, {
        toValue,
        duration: 850,
        useNativeDriver: true,
        isInteraction: false,
      });
    const animation = Animated.loop(Animated.sequence([step(0.5), step(1)]));
    animation.start();
    return () => {
      animation.stop();
      opacity.setValue(1);
    };
  }, [enabled, opacity]);
  return <Animated.View style={[style, { opacity }]}>{children}</Animated.View>;
}

type Props = {
  label: string;
  variant?: "list" | "profile" | "detail" | "text";
  rows?: number;
};

export function ApiSkeleton({ label, variant = "list", rows = 3 }: Props) {
  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityState={{ busy: true }}
      accessibilityLabel={label}
      style={styles.root}
    >
      <PulseView style={styles.stack}>
        {variant === "detail" && <View style={styles.cover} />}
        {Array.from({ length: rows }, (_, index) => (
          <View key={index} style={styles.row}>
            {variant === "list" && <View style={styles.thumb} />}
            {variant === "profile" && <View style={styles.avatar} />}
            <View style={styles.lines}>
              <View
                style={[styles.line, { width: index % 2 ? "68%" : "84%" }]}
              />
              {variant !== "text" && <View style={styles.short} />}
            </View>
          </View>
        ))}
      </PulseView>
    </View>
  );
}

const block = { backgroundColor: colors.neutral300, borderRadius: 6 };
const styles = StyleSheet.create({
  root: { width: "100%", padding: 16 },
  stack: { gap: 18 },
  row: { flexDirection: "row", alignItems: "center", gap: 12 },
  lines: { flex: 1, gap: 9 },
  line: { ...block, height: 14 },
  short: { ...block, height: 11, width: "48%" },
  cover: { ...block, height: 144, borderRadius: 12 },
  thumb: { ...block, width: 64, height: 56, borderRadius: 10 },
  avatar: { ...block, width: 42, height: 42, borderRadius: 21 },
});
