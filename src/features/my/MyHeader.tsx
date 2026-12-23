import type { ComponentProps } from "react";
import { StyleSheet } from "react-native";

import { AppHeader } from "@/shared/components/AppHeader";

export function MyHeader({
  style,
  ...props
}: ComponentProps<typeof AppHeader>) {
  return <AppHeader {...props} style={{ ...styles.header, ...style }} />;
}

const styles = StyleSheet.create({
  header: {
    paddingHorizontal: 15,
  },
});
