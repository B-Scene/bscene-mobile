import { useEffect, useState } from "react";
import {
  Animated,
  Easing,
  StyleSheet,
  Text,
  View,
  type TextProps,
} from "react-native";

import { marqueePlan } from "./uiMotionRules";
import { useUiMotion } from "./useUiMotion";

// Keep the normal one-line layout for short labels. Measure the intrinsic
// width in an unconstrained row without changing the surrounding card.
export function MarqueeText({ children, style, ...props }: TextProps) {
  const motion = useUiMotion();
  const [width, setWidth] = useState(0);
  const [content, setContent] = useState(0);
  const [offset] = useState(() => new Animated.Value(0));
  const {
    flex,
    flexGrow,
    flexShrink = 1,
    flexBasis,
    alignSelf,
    maxWidth,
    minWidth,
    width: fixedWidth,
    marginTop,
    marginBottom,
    marginLeft,
    marginRight,
    marginHorizontal,
    marginVertical,
    ...font
  } = StyleSheet.flatten(style) ?? {};
  const layout = {
    flex,
    flexGrow,
    flexShrink,
    flexBasis,
    alignSelf,
    maxWidth,
    minWidth,
    width: fixedWidth,
    marginTop,
    marginBottom,
    marginLeft,
    marginRight,
    marginHorizontal,
    marginVertical,
  };
  const raw =
    Array.isArray(children) &&
    children.every(
      (value) => typeof value === "string" || typeof value === "number",
    )
      ? children.join("")
      : children;
  const label = typeof raw === "string" ? raw.replace(/[\r\n]+/g, " ") : raw;
  const plan = motion ? marqueePlan(width, content) : null;
  const distance = plan?.distance;
  const duration = plan?.duration;

  useEffect(() => {
    offset.setValue(0);
    if (!distance || !duration) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.delay(1100),
        Animated.timing(offset, {
          toValue: -distance,
          duration,
          easing: Easing.linear,
          isInteraction: false,
          useNativeDriver: true,
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [offset, label, distance, duration]);

  return (
    <View
      style={[layout, styles.clip]}
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
    >
      <Text {...props} numberOfLines={1} style={[font, plan && styles.hidden]}>
        {label}
      </Text>
      {motion && (
        <Animated.View
          pointerEvents="none"
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={[
            styles.track,
            !plan && styles.hidden,
            { transform: [{ translateX: offset }] },
          ]}
        >
          <Text
            numberOfLines={1}
            style={[font, styles.copy]}
            onLayout={(e) => setContent(e.nativeEvent.layout.width)}
          >
            {label}
          </Text>
          {plan && (
            <Text numberOfLines={1} style={[font, styles.copy]}>
              {label}
            </Text>
          )}
        </Animated.View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  clip: { overflow: "hidden" },
  track: {
    position: "absolute",
    left: 0,
    top: 0,
    flexDirection: "row",
    gap: 32,
  },
  copy: { flexShrink: 0, textAlign: "left" },
  hidden: { opacity: 0 },
});
