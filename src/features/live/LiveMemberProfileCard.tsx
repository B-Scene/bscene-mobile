import { MarqueeText } from "@/shared/components/MarqueeText";
import type { ReactNode } from "react";
import { StyleSheet, Text, View } from "react-native";

import { ProfileImage } from "@/shared/components/ProfileImage";
import { colors, textStyles } from "@/shared/constants/theme";

export function LiveMemberProfileCard({
  imageUrl,
  name,
  part,
  action,
}: {
  imageUrl?: string | null;
  name: string;
  part: string;
  action?: ReactNode;
}) {
  return (
    <View style={styles.card}>
      <ProfileImage imageUrl={imageUrl} size={42} />
      <View style={styles.information}>
        <MarqueeText style={styles.name}>{name}</MarqueeText>
        <Text numberOfLines={1} style={styles.part}>멤버 · {part}</Text>
      </View>
      {action}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    minHeight: 60,
    flexDirection: "row",
    alignItems: "center",
    gap: 16,
    borderRadius: 8,
    backgroundColor: colors.white,
    paddingHorizontal: 16,
    paddingVertical: 9,
    boxShadow: "0px 0px 4px 0px rgba(0, 0, 0, 0.1)",
  },
  information: {
    flex: 1,
    minWidth: 0,
    gap: 3,
  },
  name: {
    ...textStyles.caption3,
    color: colors.neutral900,
  },
  part: {
    ...textStyles.caption2,
    color: colors.neutral600,
  },
});
