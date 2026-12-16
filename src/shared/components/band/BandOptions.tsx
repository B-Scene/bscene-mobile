import { Pressable, StyleSheet, Text } from "react-native";

import { colors, radius } from "@/shared/constants/theme";
import { bandType } from "./typography";

type OptionProps = {
  label: string;
  selected: boolean;
  onPress: () => void;
};

export function CheckboxOption({ label, selected, onPress }: OptionProps) {
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked: selected }}
      onPress={onPress}
      style={[styles.base, styles.option, selected && styles.selected]}
    >
      <Text style={selected ? styles.selectedLabel : styles.label}>{label}</Text>
    </Pressable>
  );
}

export function FilterChip({ label, selected, onPress }: OptionProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      hitSlop={{ top: 9, bottom: 9 }}
      onPress={onPress}
      style={[styles.base, styles.chip, selected && styles.active]}
    >
      <Text numberOfLines={1} style={[styles.chipLabel, selected && styles.activeLabel]}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    backgroundColor: colors.white,
  },
  option: {
    flex: 1,
    height: 44,
    paddingHorizontal: 12,
    borderRadius: radius.sm,
    borderColor: colors.neutral300,
  },
  selected: { backgroundColor: "#fff6e5", borderColor: colors.secondary500 },
  label: { ...bandType.body, color: colors.neutral700 },
  selectedLabel: { ...bandType.option, color: colors.neutral900 },
  chip: {
    height: 26,
    borderRadius: radius.pill,
    paddingHorizontal: 14,
    borderColor: colors.neutral400,
  },
  active: { borderColor: colors.secondary400, backgroundColor: colors.secondary0 },
  chipLabel: { ...bandType.emphasis, color: colors.neutral600 },
  activeLabel: { color: colors.secondary500 },
});
