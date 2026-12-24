import type { ComponentProps } from "react";
import { StyleSheet } from "react-native";

import { AppHeader } from "@/shared/components/AppHeader";

type TabHeaderProps = Omit<ComponentProps<typeof AppHeader>, "showBack">;

export function TabHeader({ style, ...props }: TabHeaderProps) {
  return (
    <AppHeader {...props} showBack={false} style={{ ...styles.header, ...style }} />
  );
}

const styles = StyleSheet.create({
  header: {
    marginTop: 10,
    paddingHorizontal: 24,
  },
});
