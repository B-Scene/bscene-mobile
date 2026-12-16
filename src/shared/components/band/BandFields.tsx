import { Image } from "expo-image";
import { useState, type ReactNode } from "react";
import {
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type TextInputProps,
} from "react-native";

import { colors, radius, spacing } from "@/shared/constants/theme";
import { bandType } from "./typography";

export const DESCRIPTION_LIMIT = 300;

const pickerIcons = {
  select: {
    default: require("@/assets/images/band/controls/arrow.svg"),
    focused: require("@/assets/images/band/controls/arrowFocus.svg"),
    error: require("@/assets/images/band/controls/arrowError.svg"),
    disabled: require("@/assets/images/band/controls/arrowDisabled.svg"),
  },
  date: {
    default: require("@/assets/images/band/controls/calendar.svg"),
    focused: require("@/assets/images/band/controls/calendarFocus.svg"),
    error: require("@/assets/images/band/controls/calendarError.svg"),
    disabled: require("@/assets/images/band/controls/calendarDisabled.svg"),
  },
};

function fieldState(disabled: boolean, error: boolean, focused: boolean) {
  if (disabled) return "disabled";
  if (error) return "error";
  return focused ? "focused" : "default";
}

export function FormField({
  label,
  required,
  error,
  children,
}: {
  label?: string;
  required?: boolean;
  error?: string | boolean;
  children: ReactNode;
}) {
  return (
    <View style={styles.field}>
      {label ? (
        <View style={styles.labelRow}>
          <Text style={styles.label}>{label}</Text>
          {required && <Text style={[styles.label, styles.red]}>*</Text>}
        </View>
      ) : null}
      {children}
      {error ? (
        <Text accessibilityRole="alert" style={styles.message}>
          {typeof error === "string" ? error : "필수 입력 항목이에요"}
        </Text>
      ) : null}
    </View>
  );
}

export function BandTextInput({
  error = false,
  editable = true,
  readOnly,
  style,
  onFocus,
  onBlur,
  ...props
}: TextInputProps & { error?: boolean }) {
  const [focused, setFocused] = useState(false);
  const state = fieldState(!editable || !!readOnly, error, focused);

  return (
    <TextInput
      textAlignVertical={props.multiline ? "top" : "center"}
      placeholderTextColor={state === "focused" ? colors.neutral900 : colors.neutral500}
      {...props}
      editable={editable}
      readOnly={readOnly}
      style={[
        styles.box,
        styles.single,
        styles.text,
        style,
        styles[state],
        state === "disabled" && styles.muted,
      ]}
      onFocus={(event) => {
        setFocused(true);
        onFocus?.(event);
      }}
      onBlur={(event) => {
        setFocused(false);
        onBlur?.(event);
      }}
    />
  );
}

export function BandPickerButton({
  type = "select",
  value,
  placeholder,
  error = false,
  open = false,
  disabled = false,
  trailing,
  onPress,
  label,
}: {
  type?: "date" | "select";
  value: string;
  placeholder: string;
  label?: string;
  error?: boolean;
  open?: boolean;
  disabled?: boolean;
  trailing?: ReactNode;
  onPress: () => void;
}) {
  const state = fieldState(disabled, error, open);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityValue={label ? { text: value || placeholder } : undefined}
      accessibilityState={{ expanded: open, disabled }}
      disabled={disabled}
      onPress={onPress}
      style={[styles.box, styles.single, styles.row, styles[state]]}
    >
      <Text
        numberOfLines={1}
        style={[styles.flex, styles.text, (!value || disabled) && styles.muted]}
      >
        {value || placeholder}
      </Text>
      {trailing ?? (
        <Image
          source={pickerIcons[type][state]}
          style={[styles.icon, type === "select" && styles.down]}
          contentFit="contain"
        />
      )}
    </Pressable>
  );
}

export function BandTextArea({
  value,
  placeholder,
  maxLength = DESCRIPTION_LIMIT,
  error = false,
  disabled = false,
  onChangeText,
}: {
  value: string;
  placeholder: string;
  maxLength?: number;
  error?: boolean;
  disabled?: boolean;
  onChangeText: (value: string) => void;
}) {
  const [focused, setFocused] = useState(false);
  const state = fieldState(disabled, error, focused);
  const short = maxLength <= 50;
  // 기존 게시글이 제한보다 길면 편집 중에 뒷부분이 잘리지 않도록 한다.
  const inputLimit = Math.max(value.length, maxLength);

  return (
    <View style={[styles.box, styles.area, short && styles.short, styles[state]]}>
      <TextInput
        multiline
        textAlignVertical="top"
        editable={!disabled}
        value={value}
        maxLength={inputLimit}
        placeholder={placeholder}
        placeholderTextColor={
          short && state === "focused" ? colors.neutral900 : colors.neutral500
        }
        onChangeText={onChangeText}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        style={[styles.flex, styles.text, styles.areaInput, disabled && styles.muted]}
      />
      <Text style={[styles.counter, state === "error" && styles.red]}>
        {value.length}/{maxLength}
      </Text>
    </View>
  );
}

export function LinkField({
  value,
  placeholder,
  onChangeText,
  onRemove,
  removeLabel = "링크 삭제",
  error,
}: {
  value: string;
  placeholder: string;
  onChangeText: (value: string) => void;
  onRemove?: () => void;
  removeLabel?: string;
  error?: boolean;
}) {
  const [touched, setTouched] = useState(false);
  const invalid = error ?? (touched && !!value.trim() && !isValidLink(value));
  return (
    <View style={styles.field}>
      <View style={styles.linkRow}>
        <BandTextInput
          value={value}
          keyboardType="url"
          autoCapitalize="none"
          autoCorrect={false}
          placeholder={placeholder}
          onChangeText={onChangeText}
          onBlur={() => setTouched(true)}
          error={invalid}
          style={[styles.flex, styles.url, !!value && styles.filledLink]}
        />
        {onRemove && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={removeLabel}
            onPress={onRemove}
            style={styles.remove}
          >
            <Image
              source={require("@/assets/images/band/controls/trash.svg")}
              style={styles.trash}
            />
          </Pressable>
        )}
      </View>
      {invalid && (
        <Text accessibilityRole="alert" style={styles.message}>
          올바른 링크 형식이 아니에요
        </Text>
      )}
    </View>
  );
}

export function isValidLink(value: string) {
  const trimmed = value.trim();
  if (!/^https?:\/\/\S+$/i.test(trimmed)) return false;
  try {
    const { hostname } = new URL(trimmed);
    return hostname.includes(".") && !hostname.split(".").includes("");
  } catch {
    return false;
  }
}

export function AddLinkButton({
  onPress,
  label = "+ 링크 추가",
}: {
  onPress: () => void;
  label?: string;
}) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={styles.add}>
      <Text style={styles.addLabel}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  field: { gap: spacing.sm },
  labelRow: { flexDirection: "row", gap: 2 },
  label: { ...bandType.label, color: colors.neutral900 },
  message: { ...bandType.caption, color: colors.error },
  red: { color: colors.error },
  muted: { color: colors.neutral500 },
  flex: { flex: 1, minWidth: 0 },
  box: {
    borderRadius: radius.sm,
    borderWidth: 1,
    backgroundColor: colors.white,
  },
  default: { borderColor: colors.neutral400 },
  focused: { outlineWidth: 0, borderColor: colors.secondary500, borderWidth: 1.5 },
  error: { outlineWidth: 0, borderColor: colors.error, borderWidth: 1.5 },
  disabled: { backgroundColor: colors.neutral300, borderColor: "transparent" },
  single: { height: 48, paddingLeft: 16, paddingRight: 14, paddingVertical: 0 },
  row: { flexDirection: "row", gap: spacing.sm, alignItems: "center" },
  text: { ...bandType.body, color: colors.neutral900 },
  icon: { width: 24, height: 24 },
  down: { transform: [{ rotate: "90deg" }] },
  area: { height: 140, paddingTop: 14, paddingBottom: 12, paddingHorizontal: 16 },
  short: { height: 80 },
  areaInput: {
    padding: 0,
    ...Platform.select({ web: { outlineStyle: "solid" as const, outlineWidth: 0, outlineColor: "transparent" } }),
  },
  counter: { ...bandType.hint, color: colors.neutral500, textAlign: "right" },
  linkRow: { flexDirection: "row", alignItems: "center" },
  url: { overflow: "hidden", ...Platform.select({ web: { textOverflow: "ellipsis" } }) },
  filledLink: { borderWidth: 1.5 },
  remove: { width: 44, height: 44, paddingLeft: 12, justifyContent: "center" },
  trash: { width: 32, height: 32 },
  add: {
    height: 44,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.white,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.secondary500,
  },
  addLabel: { ...bandType.label, color: colors.secondary500 },
});
