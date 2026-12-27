import { Image } from "expo-image";
import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { AppButton } from "@/shared/components/AppButton";
import { AppIcon } from "@/shared/components/AppIcon";
import {
  BandPickerButton,
  BandTextInput,
} from "@/shared/components/band/BandFields";
import { CheckboxOption } from "@/shared/components/band/BandOptions";
import { bandType } from "@/shared/components/band/typography";
import { BottomSheetHandle, BottomSheetModal } from "@/shared/components/BottomSheetModal";
import { colors, shadows, textStyles } from "@/shared/constants/theme";

export const MAX_TAGS = 8;

const SHEET_CLOSE_DELAY_MS = 350;

export function TagInput({
  tags,
  onChange,
}: {
  tags: string[];
  onChange: (tags: string[]) => void;
}) {
  const [tagInput, setTagInput] = useState("");

  const addTag = () => {
    const trimmed = tagInput.trim();

    if (!trimmed || tags.includes(trimmed) || tags.length >= MAX_TAGS) return;

    onChange([...tags, trimmed]);
    setTagInput("");
  };

  return (
    <View style={styles.tags}>
      <BandTextInput
        value={tagInput}
        placeholder="태그를 입력해주세요"
        editable={tags.length < MAX_TAGS}
        returnKeyType="done"
        submitBehavior="submit"
        onChangeText={setTagInput}
        onSubmitEditing={addTag}
      />

      {tags.length > 0 ? (
        <View style={styles.tagList}>
          {tags.map((tag) => (
            <View key={tag} style={styles.tagChip}>
              <Text style={styles.tagText}>{tag}</Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`${tag} 태그 삭제`}
                hitSlop={8}
                onPress={() => onChange(tags.filter((item) => item !== tag))}
              >
                <AppIcon name="close" size={10} />
              </Pressable>
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}

type SelectOption<T extends string> = { value: T; label: string };

function SelectSheetBody<T extends string>({
  title,
  options,
  value,
  onApply,
  onClose,
}: {
  title: string;
  options: readonly SelectOption<T>[];
  value: T | "";
  onApply: (value: T) => void;
  onClose: () => void;
}) {
  const insets = useSafeAreaInsets();
  const [draft, setDraft] = useState<T | "">(value);

  return (
    <View
      style={[
        styles.selectSheet,
        { paddingBottom: Math.max(insets.bottom, 20) + 12 },
      ]}
    >
      <BottomSheetHandle style={styles.selectHandle} />
      <View style={styles.selectHeader}>
        <Text style={styles.selectTitle}>{title}</Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${title} 선택 닫기`}
          hitSlop={10}
          onPress={onClose}
        >
          <Image
            source={require("@/assets/images/band/session/sheet-close.svg")}
            contentFit="contain"
            style={styles.selectClose}
          />
        </Pressable>
      </View>

      <ScrollView
        style={styles.selectScroll}
        contentContainerStyle={styles.selectOptions}
      >
        {options.map((option) => (
          <View key={option.value} style={styles.selectCell}>
            <CheckboxOption
              label={option.label}
              selected={draft === option.value}
              onPress={() => setDraft(option.value)}
            />
          </View>
        ))}
      </ScrollView>

      <View style={styles.selectActions}>
        <Pressable
          accessibilityRole="button"
          style={styles.selectReset}
          onPress={() => setDraft("")}
        >
          <Text style={styles.selectResetText}>초기화</Text>
        </Pressable>
        <AppButton
          variant="band"
          label="선택 완료"
          disabled={!draft}
          style={styles.selectApply}
          onPress={() => {
            if (draft) onApply(draft);
          }}
        />
      </View>
    </View>
  );
}

/** Figma Text Field(Type=Select): 탭하면 바텀시트에서 하나를 고른다. */
export function BandSelectField<T extends string>({
  title,
  value,
  options,
  placeholder,
  error,
  disabled,
  onChange,
}: {
  title: string;
  value: T | "";
  options: readonly SelectOption<T>[];
  placeholder: string;
  error?: boolean;
  disabled?: boolean;
  onChange: (value: T) => void;
}) {
  const [open, setOpen] = useState(false);
  const selectedLabel =
    options.find((option) => option.value === value)?.label ?? "";

  return (
    <>
      <BandPickerButton
        label={title}
        value={selectedLabel}
        placeholder={placeholder}
        error={error}
        disabled={disabled}
        open={open}
        onPress={() => setOpen(true)}
      />
      <BottomSheetModal
        open={open}
        closeLabel={`${title} 선택 닫기`}
        onClose={() => setOpen(false)}
      >
        <SelectSheetBody
          key={String(open) + value}
          title={title}
          options={options}
          value={value}
          onClose={() => setOpen(false)}
          onApply={(next) => {
            onChange(next);
            setOpen(false);
          }}
        />
      </BottomSheetModal>
    </>
  );
}

export function MediaSourceSheet({
  open,
  onClose,
  onSelect,
}: {
  open: boolean;
  onClose: () => void;
  onSelect: (camera: boolean) => void;
}) {
  const select = (camera: boolean) => {
    onClose();
    setTimeout(() => onSelect(camera), SHEET_CLOSE_DELAY_MS);
  };

  return (
    <BottomSheetModal open={open} closeLabel="파일 선택 닫기" onClose={onClose}>
      <View style={styles.sheet}>
        <Pressable
          accessibilityRole="button"
          style={styles.sheetOption}
          onPress={() => select(false)}
        >
          <AppIcon name="gallery" />
          <Text style={styles.sheetText}>사진 보관함</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          style={styles.sheetOption}
          onPress={() => select(true)}
        >
          <AppIcon name="camera" />
          <Text style={styles.sheetText}>사진 찍기</Text>
        </Pressable>
      </View>
    </BottomSheetModal>
  );
}

export function RegisterComplete({
  title,
  description,
  rows,
  primaryLabel,
  onHome,
  onPrimary,
}: {
  title: string;
  description: string;
  rows: { label: string; value: string }[];
  primaryLabel: string;
  onHome: () => void;
  onPrimary: () => void;
}) {
  return (
    <View style={styles.complete}>
      <View style={styles.completeHeading}>
        <AppIcon name="bandRegisterComplete" size={120} />
        <View style={styles.completeTexts}>
          <Text style={styles.completeTitle}>{title}</Text>
          <Text style={styles.completeDescription}>{description}</Text>
        </View>
      </View>

      <View style={styles.completeBody}>
        <View style={styles.completeCard}>
          {rows.map((row, index) => (
            <View key={row.label} style={styles.completeRowGroup}>
              {index > 0 ? <View style={styles.completeDivider} /> : null}
              <View style={styles.completeRow}>
                <Text style={styles.completeRowLabel}>{row.label}</Text>
                <Text style={styles.completeRowValue}>{row.value}</Text>
              </View>
            </View>
          ))}
        </View>

        <View style={styles.completeActions}>
          <Pressable
            accessibilityRole="button"
            style={[styles.completeButton, styles.completeHome]}
            onPress={onHome}
          >
            <Text style={styles.completeHomeText}>내 밴드로</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            style={[styles.completeButton, styles.completePrimary]}
            onPress={onPrimary}
          >
            <Text style={styles.completePrimaryText}>{primaryLabel}</Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  selectSheet: {
    flexShrink: 1,
    gap: 12,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    backgroundColor: colors.white,
    paddingHorizontal: 20,
    paddingTop: 10,
  },
  selectHandle: {
    width: 36,
    height: 4,
    alignSelf: "center",
    borderRadius: 2,
    backgroundColor: colors.neutral400,
  },
  selectHeader: {
    height: 40,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  selectTitle: { ...bandType.button, color: colors.neutral900 },
  selectClose: { width: 24, height: 24 },
  selectScroll: { marginHorizontal: -4, flexGrow: 0 },
  selectOptions: { flexDirection: "row", flexWrap: "wrap", rowGap: 8 },
  selectCell: { width: "50%", height: 44, paddingHorizontal: 4 },
  selectActions: { flexDirection: "row", gap: 8, paddingTop: 12 },
  selectReset: {
    width: 96,
    height: 52,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: colors.neutral400,
    borderRadius: 12,
    backgroundColor: colors.white,
  },
  selectResetText: { ...textStyles.label2, color: colors.neutral600 },
  selectApply: { flex: 1 },
  tags: {
    gap: 10,
  },
  tagList: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  tagChip: {
    height: 26,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    borderRadius: 999,
    backgroundColor: colors.secondary100,
    paddingHorizontal: 15,
  },
  tagText: {
    ...textStyles.caption3,
    color: colors.secondary500,
  },
  sheet: {
    gap: 24,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    backgroundColor: colors.white,
    paddingHorizontal: 30,
    paddingTop: 32,
    paddingBottom: 48,
  },
  sheetOption: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  sheetText: {
    ...textStyles.label2,
    color: colors.neutral900,
  },
  complete: {
    flexGrow: 1,
    alignItems: "center",
    gap: 48,
    backgroundColor: colors.white,
    paddingHorizontal: 20,
    paddingTop: 124,
    paddingBottom: 96,
  },
  completeHeading: {
    alignItems: "center",
    gap: 24,
  },
  completeTexts: {
    alignItems: "center",
    gap: 12,
  },
  completeTitle: {
    fontSize: 32,
    fontWeight: "700",
    lineHeight: 38,
    color: colors.neutral900,
    textAlign: "center",
  },
  completeDescription: {
    ...textStyles.body2,
    color: colors.neutral600,
    textAlign: "center",
  },
  completeBody: {
    width: "100%",
    alignItems: "center",
    gap: 24,
  },
  completeCard: {
    ...shadows.card,
    width: "100%",
    maxWidth: 330,
    gap: 8,
    borderRadius: 8,
    backgroundColor: colors.white,
    padding: 16,
  },
  completeRowGroup: {
    gap: 8,
  },
  completeDivider: {
    height: 1,
    backgroundColor: "#E4E4E7",
  },
  completeRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  completeRowLabel: {
    ...textStyles.caption2,
    color: colors.neutral700,
  },
  completeRowValue: {
    ...textStyles.caption3,
    flexShrink: 1,
    color: colors.neutral900,
    textAlign: "right",
  },
  completeActions: {
    width: "100%",
    flexDirection: "row",
    justifyContent: "center",
    gap: 20,
  },
  completeButton: {
    height: 48,
    flex: 1,
    maxWidth: 155,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 10,
  },
  completeHome: {
    borderWidth: 1.5,
    borderColor: colors.secondary500,
    backgroundColor: colors.white,
  },
  completePrimary: {
    backgroundColor: colors.secondary500,
  },
  completeHomeText: {
    ...textStyles.label2,
    color: colors.secondary500,
  },
  completePrimaryText: {
    ...textStyles.label2,
    color: colors.white,
  },
});
