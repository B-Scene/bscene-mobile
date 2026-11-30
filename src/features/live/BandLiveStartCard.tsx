import { router } from "expo-router";
import {
    Pressable,
    StyleSheet,
    Text,
    View,
} from "react-native";

import { useBandQuery } from "@/hooks/api/band/useBand";
import { useActiveBandId } from "@/hooks/api/user/useMyProfiles";
import { ProfileImage } from "@/shared/components/ProfileImage";
import {
    colors,
    shadows,
    textStyles,
} from "@/shared/constants/theme";

// Figma "Band_Card" (7699:100587) — 밴드모드_라이브 라이브 시작 카드
export function BandLiveStartCard() {
  const { activeBandId, activeBand } = useActiveBandId();
  const bandQuery = useBandQuery(activeBandId);
  const profileImageUrl =
    bandQuery.data?.profileImageUrl ?? activeBand?.profileImageUrl ?? null;

  return (
    <View style={styles.card}>
      <ProfileImage
        imageUrl={profileImageUrl}
        size={62}
        variant="band"
      />

      <View style={styles.headline}>
        <Text numberOfLines={1} style={styles.title}>
          오디오 라이브
        </Text>

        <Text numberOfLines={1} style={styles.description}>
          팬들과 실시간으로 소통해요
        </Text>
      </View>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel="라이브 시작"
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
          라이브 시작
        </Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: "row",
    alignItems: "center",
    gap: 16,
    // Figma Band_Card radius 16: theme 토큰 없음
    borderRadius: 16,
    backgroundColor: colors.white,
    marginTop: 24,
    paddingHorizontal: 16,
    paddingVertical: 12,
    ...shadows.card,
  },

  headline: {
    flex: 1,
    minWidth: 0,
    gap: 6,
  },

  title: {
    ...textStyles.body1,
    color: colors.neutral900,
  },

  description: {
    ...textStyles.caption2,
    color: colors.neutral700,
  },

  button: {
    height: 32,
    flexShrink: 0,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 8,
    backgroundColor: colors.secondary500,
    paddingHorizontal: 18,
  },

  buttonText: {
    ...textStyles.caption3,
    color: colors.white,
    textAlign: "center",
  },

  pressed: {
    opacity: 0.72,
  },
});
