import { Image } from "expo-image";
import { useRef, useState, type ComponentRef } from "react";
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type TextInputProps,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { AppIcon } from "@/shared/components/AppIcon";
import { bandType } from "@/shared/components/band/typography";
import { BottomSheetHandle, BottomSheetModal } from "@/shared/components/BottomSheetModal";
import { ProfileImage } from "@/shared/components/ProfileImage";
import type { SvgIconName } from "@/shared/constants/svgIcons";
import { colors, textStyles } from "@/shared/constants/theme";

type Tone = "primary" | "secondary";

const getToneColor = (tone: Tone) =>
  tone === "primary" ? colors.primary400 : colors.secondary500;

export function FieldLabel({
  label,
  required = false,
}: {
  label: string;
  required?: boolean;
}) {
  return (
    <Text style={styles.label}>
      {label}
      {required ? <Text style={styles.required}> *</Text> : null}
    </Text>
  );
}

export function FormInput({
  tone,
  style,
  ...props
}: TextInputProps & { tone: Tone }) {
  const [focused, setFocused] = useState(false);

  return (
    <TextInput
      placeholderTextColor={colors.neutral500}
      {...props}
      style={[
        styles.input,
        focused && { borderColor: getToneColor(tone) },
        style,
      ]}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
    />
  );
}

export function ChipGroup<T extends string>({
  options,
  isSelected,
  tone,
  onPress,
}: {
  options: readonly { value: T; label: string }[];
  isSelected: (value: T) => boolean;
  tone: Tone;
  onPress: (value: T) => void;
}) {
  return (
    <View style={styles.chips}>
      {options.map((option) => {
        const selected = isSelected(option.value);

        return (
          <Pressable
            key={option.value}
            accessibilityRole="button"
            accessibilityState={{ selected }}
            style={[
              styles.chip,
              {
                backgroundColor: selected
                  ? getToneColor(tone)
                  : colors.neutral300,
              },
            ]}
            onPress={() => onPress(option.value)}
          >
            <Text
              style={[styles.chipText, selected && styles.chipTextSelected]}
            >
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function SelectField<T extends string>({
  value,
  options,
  placeholder,
  overlay = false,
  error = false,
  onChange,
}: {
  value: T | "";
  options: readonly { value: T; label: string }[];
  placeholder: string;
  overlay?: boolean;
  error?: boolean;
  onChange: (value: T) => void;
}) {
  const [open, setOpen] = useState(false);
  const label = options.find((option) => option.value === value)?.label;

  return (
    <View style={[styles.select, overlay && styles.selectOverlay]}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        style={[
          styles.selectButton,
          error && styles.selectButtonError,
          open && styles.selectButtonOpen,
        ]}
        onPress={() => setOpen((prev) => !prev)}
      >
        <Text style={[styles.selectText, !label && styles.selectPlaceholder]}>
          {label ?? placeholder}
        </Text>
        <AppIcon
          name={open ? "arrowDownYellow" : "arrowDownGray"}
          width={10}
          height={6}
        />
      </Pressable>

      {open ? (
        <View style={[styles.selectMenu, overlay && styles.selectMenuOverlay]}>
          {options.map((option) => (
            <Pressable
              key={option.value}
              accessibilityRole="button"
              onPress={() => {
                onChange(option.value);
                setOpen(false);
              }}
            >
              <Text style={styles.selectOption}>{option.label}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}
    </View>
  );
}

const SELECT_ARROW = require("@/assets/images/band/controls/arrow.svg");
const SELECT_ARROW_FAN = require("@/assets/images/my/select-arrow-fan.svg");

export function ChipMultiSelectField<T extends string>({
  title,
  options,
  values,
  max,
  onChange,
}: {
  title: string;
  options: readonly { value: T; label: string }[];
  values: readonly T[];
  max: number;
  onChange: (values: T[]) => void;
}) {
  const insets = useSafeAreaInsets();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<T[]>([]);
  const selected = options.filter((option) => values.includes(option.value));

  const openSheet = () => {
    setDraft([...values]);
    setOpen(true);
  };

  const toggle = (value: T) =>
    setDraft((prev) => {
      if (prev.includes(value)) return prev.filter((item) => item !== value);

      return prev.length >= max ? prev : [...prev, value];
    });

  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${title} 선택`}
        accessibilityValue={{
          text: selected.map((option) => option.label).join(", "),
        }}
        accessibilityState={{ expanded: open }}
        style={[styles.multiSelect, open && styles.multiSelectOpen]}
        onPress={openSheet}
      >
        <View style={styles.multiSelectChips}>
          {selected.map((option) => (
            <View key={option.value} style={styles.selectedChip}>
              <Text style={styles.selectedChipText}>{option.label}</Text>
            </View>
          ))}
        </View>
        <Image
          source={open ? SELECT_ARROW_FAN : SELECT_ARROW}
          style={styles.multiSelectArrow}
          contentFit="contain"
        />
      </Pressable>

      <BottomSheetModal
        open={open}
        closeLabel={`${title} 선택 닫기`}
        onClose={() => setOpen(false)}
      >
        <View
          style={[
            styles.multiSheet,
            { paddingBottom: Math.max(insets.bottom, 20) },
          ]}
        >
          <BottomSheetHandle style={styles.multiSheetGrabber} />
          <View style={styles.multiSheetHeader}>
            <Text style={styles.multiSheetTitle}>{title}</Text>
            <Text style={styles.multiSheetHint}>복수 선택 가능</Text>
          </View>

          <ScrollView contentContainerStyle={styles.multiSheetOptions}>
            {options.map((option) => {
              const isSelected = draft.includes(option.value);

              return (
                <Pressable
                  key={option.value}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: isSelected }}
                  hitSlop={{ top: 6, bottom: 6 }}
                  style={[
                    styles.filterChip,
                    isSelected && styles.filterChipSelected,
                  ]}
                  onPress={() => toggle(option.value)}
                >
                  <Text
                    style={[
                      styles.filterChipText,
                      isSelected && styles.filterChipTextSelected,
                    ]}
                  >
                    {option.label}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>

          <View style={styles.multiSheetActions}>
            <Pressable
              accessibilityRole="button"
              style={styles.resetButton}
              onPress={() => setDraft([])}
            >
              <Text style={styles.resetText}>초기화</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ disabled: draft.length === 0 }}
              disabled={draft.length === 0}
              style={[
                styles.applyButton,
                draft.length === 0 && styles.applyButtonDisabled,
              ]}
              onPress={() => {
                onChange(draft);
                setOpen(false);
              }}
            >
              <Text
                style={[
                  styles.applyText,
                  draft.length === 0 && styles.applyTextDisabled,
                ]}
              >
                {draft.length > 0 ? `${draft.length}개 선택 완료` : "선택 완료"}
              </Text>
            </Pressable>
          </View>
        </View>
      </BottomSheetModal>
    </>
  );
}

const POPOVER_WIDTH = 160;

function PopoverAction({
  icon,
  label,
  danger = false,
  onPress,
}: {
  icon: SvgIconName;
  label: string;
  danger?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      style={styles.popoverAction}
      onPress={onPress}
    >
      <AppIcon name={icon} />
      <Text style={[styles.popoverText, danger && styles.popoverTextDanger]}>
        {label}
      </Text>
    </Pressable>
  );
}

export function ProfileImagePicker({
  imageUrl,
  variant,
  tone,
  label,
  onSelectGallery,
  onSelectCamera,
  onDelete,
}: {
  imageUrl?: string | null;
  variant: "user" | "band";
  tone: Tone;
  label: string;
  onSelectGallery: () => void;
  onSelectCamera: () => void;
  onDelete: () => void;
}) {
  const avatarRef = useRef<ComponentRef<typeof View>>(null);
  const [anchor, setAnchor] = useState<{ top: number; left: number } | null>(
    null,
  );

  const closeThen = (action: () => void) => () => {
    setAnchor(null);
    action();
  };

  const toggleMenu = () => {
    if (anchor) {
      setAnchor(null);
      return;
    }

    avatarRef.current?.measureInWindow((x, y, width, height) => {
      setAnchor({
        top: y + height + 12,
        left: x + width / 2 - POPOVER_WIDTH / 2,
      });
    });
  };

  return (
    <View style={styles.picker}>
      <View ref={avatarRef} collapsable={false}>
        <ProfileImage imageUrl={imageUrl} size={72} variant={variant} />
      </View>

      <Pressable accessibilityRole="button" hitSlop={8} onPress={toggleMenu}>
        <Text style={[styles.pickerText, { color: getToneColor(tone) }]}>
          {label}
        </Text>
      </Pressable>

      <Modal
        transparent
        statusBarTranslucent
        visible={anchor !== null}
        onRequestClose={() => setAnchor(null)}
      >
        <Pressable
          style={styles.popoverBackdrop}
          onPress={() => setAnchor(null)}
        >
          <Pressable style={[styles.popover, anchor]}>
            <PopoverAction
              icon="gallery"
              label="사진 보관함"
              onPress={closeThen(onSelectGallery)}
            />
            <PopoverAction
              icon="camera"
              label="사진 찍기"
              onPress={closeThen(onSelectCamera)}
            />
            <PopoverAction
              danger
              icon="deleteImage"
              label="삭제"
              onPress={closeThen(onDelete)}
            />
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

export function SubmitButton({
  label,
  tone,
  active,
  disabled,
  onPress,
}: {
  label: string;
  tone: Tone;
  active: boolean;
  disabled: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      style={[
        styles.submit,
        { backgroundColor: active ? getToneColor(tone) : colors.neutral300 },
      ]}
      onPress={onPress}
    >
      <Text style={[styles.submitText, active && styles.submitTextActive]}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  label: {
    ...textStyles.body1,
    color: colors.neutral900,
  },
  required: {
    color: colors.error,
  },
  input: {
    minHeight: 48,
    ...textStyles.caption2,
    width: "100%",
    borderWidth: 1,
    borderColor: colors.neutral400,
    borderRadius: 5,
    backgroundColor: colors.white,
    color: colors.neutral900,
    paddingHorizontal: 16,
    paddingVertical: 5,
  },
  chips: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  chip: {
    borderRadius: 999,
    paddingHorizontal: 15,
    paddingVertical: 4,
  },
  chipText: {
    ...textStyles.caption3,
    color: colors.neutral600,
  },
  chipTextSelected: {
    color: colors.white,
  },
  select: {
    gap: 4,
  },
  selectOverlay: {
    zIndex: 10,
  },
  selectMenuOverlay: {
    position: "absolute",
    top: "100%",
    left: 0,
    right: 0,
    marginTop: 4,
    zIndex: 10,
  },
  selectButton: {
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderWidth: 1,
    borderColor: colors.neutral400,
    borderRadius: 5,
    paddingHorizontal: 16,
    paddingVertical: 5,
  },
  selectButtonError: {
    borderColor: colors.error,
  },
  selectButtonOpen: {
    borderColor: colors.secondary500,
  },
  selectText: {
    ...textStyles.caption2,
    color: colors.neutral900,
  },
  selectPlaceholder: {
    color: colors.neutral500,
  },
  selectMenu: {
    gap: 4,
    borderWidth: 1,
    borderColor: colors.secondary500,
    borderRadius: 5,
    backgroundColor: colors.white,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  selectOption: {
    ...textStyles.caption3,
    color: colors.neutral600,
  },
  multiSelect: {
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderWidth: 1,
    borderColor: colors.neutral400,
    borderRadius: 8,
    backgroundColor: colors.white,
    paddingVertical: 7,
    paddingLeft: 16,
    paddingRight: 15,
  },
  multiSelectOpen: {
    borderWidth: 1.5,
    borderColor: colors.primary400,
  },
  multiSelectChips: {
    flex: 1,
    minWidth: 0,
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  selectedChip: {
    height: 32,
    justifyContent: "center",
    borderRadius: 100,
    backgroundColor: colors.primary50,
    paddingHorizontal: 15,
  },
  selectedChipText: {
    ...textStyles.body1,
    color: colors.primary400,
  },
  multiSelectArrow: {
    width: 24,
    height: 24,
    transform: [{ rotate: "90deg" }],
  },
  multiSheet: {
    flexShrink: 1,
    alignItems: "center",
    gap: 12,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    backgroundColor: colors.white,
    paddingHorizontal: 20,
    paddingTop: 10,
  },
  multiSheetGrabber: {
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.neutral400,
  },
  multiSheetHeader: {
    alignSelf: "stretch",
    height: 40,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  multiSheetTitle: {
    ...textStyles.label1,
    color: colors.neutral900,
  },
  multiSheetHint: {
    ...textStyles.caption2,
    color: colors.neutral600,
  },
  multiSheetOptions: {
    flexDirection: "row",
    flexWrap: "wrap",
    columnGap: 8,
    rowGap: 12,
  },
  filterChip: {
    height: 36,
    justifyContent: "center",
    borderRadius: 18,
    backgroundColor: colors.neutral300,
    paddingHorizontal: 18,
  },
  filterChipSelected: {
    backgroundColor: colors.primary50,
  },
  filterChipText: {
    ...textStyles.body2,
    color: colors.neutral600,
  },
  filterChipTextSelected: {
    ...textStyles.body6,
    color: colors.primary400,
  },
  multiSheetActions: {
    alignSelf: "stretch",
    flexDirection: "row",
    gap: 8,
    paddingTop: 12,
  },
  resetButton: {
    width: 96,
    height: 52,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: colors.neutral400,
    borderRadius: 12,
    backgroundColor: colors.white,
  },
  resetText: {
    ...textStyles.label2,
    color: colors.neutral600,
  },
  applyButton: {
    flex: 1,
    height: 52,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 12,
    backgroundColor: colors.primary400,
  },
  applyButtonDisabled: {
    backgroundColor: colors.neutral300,
  },
  applyText: {
    ...textStyles.label1,
    color: colors.white,
  },
  applyTextDisabled: {
    color: colors.neutral500,
  },
  picker: {
    alignItems: "center",
    gap: 12,
  },
  pickerText: {
    ...textStyles.caption2,
  },
  popoverBackdrop: {
    flex: 1,
  },
  popover: {
    position: "absolute",
    width: POPOVER_WIDTH,
    gap: 16,
    borderRadius: 24,
    backgroundColor: "rgba(250, 250, 250, 0.96)",
    paddingLeft: 24,
    paddingRight: 16,
    paddingVertical: 20,
    boxShadow: "0px 8px 40px 0px rgba(0, 0, 0, 0.12)",
  },
  popoverAction: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  popoverText: {
    ...textStyles.body1,
    color: colors.neutral900,
  },
  popoverTextDanger: {
    color: colors.error,
  },
  submit: {
    height: 52,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 12,
  },
  submitText: {
    ...bandType.button,
    color: colors.neutral500,
  },
  submitTextActive: {
    color: colors.white,
  },
});
