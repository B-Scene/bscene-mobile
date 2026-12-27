import {
  createContext,
  useContext,
  useRef,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import {
  Animated,
  Easing,
  Modal,
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
  type DimensionValue,
  type ViewStyle,
} from "react-native";

import { dismissFromHandle } from "./uiMotionRules";

const SheetDismiss = createContext<(() => void) | null>(null);

export function BottomSheetHandle({ style }: { style: ViewStyle }) {
  const close = useContext(SheetDismiss);
  const start = useRef({ x: 0, y: 0, moved: false });
  return (
    <View
      accessible
      accessibilityRole="button"
      accessibilityLabel="바텀 시트 닫기"
      onAccessibilityTap={close ?? undefined}
      hitSlop={{ left: 48, right: 48, top: 20, bottom: 20 }}
      style={style}
      onStartShouldSetResponder={() => !!close}
      onResponderGrant={({ nativeEvent: e }) => {
        start.current = { x: e.pageX, y: e.pageY, moved: false };
      }}
      onResponderMove={({ nativeEvent: e }) => {
        const origin = start.current;
        if (Math.hypot(e.pageX - origin.x, e.pageY - origin.y) >= 8)
          origin.moved = true;
      }}
      onResponderRelease={({ nativeEvent: e }) => {
        const { x, y, moved } = start.current;
        if (dismissFromHandle(e.pageX - x, e.pageY - y, moved)) close?.();
      }}
    />
  );
}

type BottomSheetModalProps = {
  open: boolean;
  onClose: () => void;
  closeLabel?: string;
  closeOnBackdrop?: boolean;
  backdropColor?: string;
  maxHeight?: DimensionValue;
  children: ReactNode;
};

export function BottomSheetModal({
  open,
  onClose,
  closeLabel = "닫기",
  closeOnBackdrop = true,
  backdropColor = "rgba(20, 20, 20, 0.5)",
  maxHeight = "95%",
  children,
}: BottomSheetModalProps) {
  const { height } = useWindowDimensions();
  const [rendered, setRendered] = useState(open);
  const [progress] = useState(() => new Animated.Value(0));

  if (open && !rendered) setRendered(true);

  useEffect(() => {
    if (!rendered) return;

    const animation = Animated.timing(progress, {
      toValue: open ? 1 : 0,
      duration: 300,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    });

    animation.start(({ finished }) => {
      if (finished && !open) setRendered(false);
    });

    return () => animation.stop();
  }, [open, progress, rendered]);

  if (!rendered) return null;

  return (
    <Modal
      visible
      transparent
      statusBarTranslucent
      animationType="none"
      onRequestClose={onClose}
    >
      <View style={styles.root}>
        <Animated.View
          style={[
            StyleSheet.absoluteFill,
            { backgroundColor: backdropColor, opacity: progress },
          ]}
        >
          {closeOnBackdrop ? (
            <Pressable
              accessibilityLabel={closeLabel}
              style={styles.fill}
              onPress={onClose}
            />
          ) : null}
        </Animated.View>

        <Animated.View
          style={[
            styles.panel,
            {
              maxHeight,
              transform: [
                {
                  translateY: progress.interpolate({
                    inputRange: [0, 1],
                    outputRange: [height, 0],
                  }),
                },
              ],
            },
          ]}
        >
          <SheetDismiss.Provider value={open ? onClose : null}>
            {children}
          </SheetDismiss.Provider>
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    justifyContent: "flex-end",
  },
  fill: {
    flex: 1,
  },
  panel: {
    flexShrink: 1,
  },
});
