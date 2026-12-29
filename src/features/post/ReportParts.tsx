import { StyleSheet, View } from "react-native";
import Svg, { Path } from "react-native-svg";

import { colors } from "@/shared/constants/theme";

export function ReportRadio({
  selected,
  accent,
}: {
  selected: boolean;
  accent: string;
}) {
  return (
    <View
      style={[
        styles.radio,
        { borderColor: selected ? accent : colors.neutral400 },
      ]}
    >
      {selected ? (
        <View style={[styles.radioDot, { backgroundColor: accent }]} />
      ) : null}
    </View>
  );
}

export function ReportWarningIcon() {
  return (
    <Svg width={16} height={16} viewBox="0 0 24 24" fill="none">
      <Path
        d="M10.3 3.9 2.4 17.6A2 2 0 0 0 4.1 20.6h15.8a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z"
        stroke={colors.error}
        strokeWidth={2}
        strokeLinejoin="round"
      />
      <Path
        d="M12 9v4.5M12 17h.01"
        stroke={colors.error}
        strokeWidth={2}
        strokeLinecap="round"
      />
    </Svg>
  );
}

const styles = StyleSheet.create({
  radio: {
    width: 20,
    height: 20,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 10,
    borderWidth: 2,
  },
  radioDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
});
