import { MarqueeText } from "@/shared/components/MarqueeText";
import { Image } from "expo-image";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { ProfileImage } from "@/shared/components/ProfileImage";
import { colors, radius } from "@/shared/constants/theme";
import { bandType } from "./typography";

type ProfileAction =
  | { type: "owner" | "disabled"; label: string }
  | { type: "action" | "role"; label: string; onPress: () => void };

export function BandProfileCard({
  name,
  meta,
  imageUrl,
  variant = "user",
  action,
}: {
  name: string;
  meta?: string;
  imageUrl?: string | null;
  variant?: "user" | "band";
  action?: ProfileAction;
}) {
  return (
    <View style={styles.card}>
      {imageUrl || variant === "band" ? (
        <ProfileImage size={42} imageUrl={imageUrl} variant={variant} />
      ) : (
        <View style={styles.avatar}>
          <Image
            source={require("@/assets/images/band/controls/avatar.svg")}
            style={StyleSheet.absoluteFill}
          />
          <Image
            source={require("@/assets/images/band/controls/account.svg")}
            style={styles.account}
          />
        </View>
      )}
      <View style={styles.info}>
        <MarqueeText style={styles.name}>
          {name}
        </MarqueeText>
        {!!meta && (
          <Text numberOfLines={1} style={styles.meta}>
            {meta}
          </Text>
        )}
      </View>
      {action && (
        <Pressable
          accessibilityRole={"onPress" in action ? "button" : "text"}
          accessibilityLabel={name + " " + action.label}
          disabled={!("onPress" in action)}
          hitSlop={7}
          onPress={"onPress" in action ? action.onPress : undefined}
          style={[styles.badge, styles[action.type]]}
        >
          <Text style={[bandType.emphasis, styles[`${action.type}Text`]]}>
            {action.label}
          </Text>
          {action.type === "role" && (
            <Image
              source={require("@/assets/images/band/controls/role.svg")}
              style={styles.arrow}
            />
          )}
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    boxShadow: "0px 0px 4px 0px rgba(0, 0, 0, 0.1)",
    flexDirection: "row",
    alignItems: "center",
    gap: 16,
    backgroundColor: colors.white,
    borderRadius: radius.sm,
    paddingVertical: 9,
    paddingHorizontal: 16,
  },
  avatar: { width: 42, height: 42, alignItems: "center", justifyContent: "center" },
  account: { width: 20, height: 20 },
  info: { flex: 1, minWidth: 0, gap: 3 },
  name: { ...bandType.emphasis, color: colors.neutral900 },
  meta: { ...bandType.caption, color: colors.neutral600 },
  badge: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
    minWidth: 65,
    minHeight: 30,
    paddingHorizontal: 8,
    borderWidth: 1,
    borderRadius: radius.pill,
  },
  owner: { borderColor: colors.secondary500 },
  ownerText: { color: colors.secondary500 },
  disabled: { borderColor: colors.neutral400, backgroundColor: colors.neutral200 },
  disabledText: { color: colors.neutral500 },
  action: { borderColor: colors.error },
  actionText: { color: colors.error },
  role: { borderColor: colors.neutral500 },
  roleText: { width: 32, color: colors.neutral500, textAlign: "center" },
  arrow: { width: 10.5416, height: 6.24659 },
});
