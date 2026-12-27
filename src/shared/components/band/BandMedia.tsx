import { MarqueeText } from "@/shared/components/MarqueeText";
import { Image } from "expo-image";
import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

import { colors, radius, spacing } from "@/shared/constants/theme";
import { bandType } from "./typography";

const addImage = require("@/assets/images/band/controls/imageAdd.svg");
export const MAX_PHOTOS = 10;

type MediaPreview = {
  name: string;
  previewUri?: string;
  status?: string;
};

type PickerProps = {
  file?: MediaPreview;
  onPick: () => void;
  onRemove?: () => void;
  disabled?: boolean;
};

function SelectedFile({
  file,
  poster,
  onRemove,
  disabled,
  onPick,
}: PickerProps & { file: MediaPreview; poster?: boolean }) {
  return (
    <View
      style={[
        styles.frame,
        styles.selected,
        poster ? styles.poster : styles.video,
      ]}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${file.name} 변경`}
        disabled={disabled}
        onPress={onPick}
        style={[styles.details, poster && styles.posterDetails]}
      >
        <View
          style={[
            styles.center,
            poster ? styles.posterPreview : styles.videoPreview,
          ]}
        >
          {!!file.previewUri && (
            <Image
              source={{ uri: file.previewUri }}
              style={StyleSheet.absoluteFill}
            />
          )}
          {poster ? (
            !!!file.previewUri && (
              <Image source={addImage} style={styles.icon} />
            )
          ) : (
            <Image
              source={require("@/assets/images/band/controls/play.svg")}
              style={styles.icon}
            />
          )}
        </View>
        <View style={styles.info}>
          <MarqueeText style={styles.title} ellipsizeMode="middle">
            {file.name}
          </MarqueeText>
          {!!file.status && <Text style={styles.hint}>{file.status}</Text>}
        </View>
      </Pressable>
      {onRemove && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={poster ? "포스터 삭제" : "파일 삭제"}
          disabled={disabled}
          hitSlop={poster ? 4 : undefined}
          onPress={onRemove}
          style={[styles.center, poster ? styles.posterRemove : styles.remove]}
        >
          <Image
            source={require("@/assets/images/band/controls/remove.svg")}
            style={styles.icon}
          />
        </Pressable>
      )}
    </View>
  );
}

export function ImageUpload({
  file,
  placeholder = "공연 포스터를 업로드해주세요",
  ...props
}: PickerProps & {
  placeholder?: string;
}) {
  if (file) return <SelectedFile {...props} file={file} poster />;
  return (
    <Pressable
      accessibilityRole="button"
      disabled={props.disabled}
      style={[styles.frame, styles.center, styles.poster]}
      onPress={props.onPick}
    >
      <Image source={addImage} style={styles.icon} />
      <Text style={[styles.title, styles.posterTitle]}>{placeholder}</Text>
      <Text style={styles.hint}>JPG·PNG, 최대 10MB</Text>
    </Pressable>
  );
}

export function FilePicker({
  file,
  formats = "JPG · PNG · MP4 · MOV",
  ...props
}: PickerProps & {
  formats?: string;
}) {
  if (file) return <SelectedFile {...props} file={file} />;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: props.disabled }}
      disabled={props.disabled}
      onPress={props.onPick}
      style={[
        styles.frame,
        styles.center,
        styles.empty,
        props.disabled && styles.disabled,
      ]}
    >
      <Image
        source={require("@/assets/images/band/controls/upload.svg")}
        style={styles.upload}
      />
      <View style={styles.fileHint}>
        <Text style={styles.title}>파일 선택</Text>
        <Text style={[styles.hint, styles.centerText]}>
          {formats}
          {"\n"}최대 500MB
        </Text>
      </View>
    </Pressable>
  );
}

export function ThumbnailUpload({
  file,
  onPick,
  disabled,
}: Omit<PickerProps, "onRemove">) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={file ? "썸네일 이미지 변경" : "썸네일 이미지 선택"}
      disabled={disabled}
      style={styles.thumbnailRow}
      onPress={onPick}
    >
      <View style={[styles.center, styles.thumbnail, file && styles.uploaded]}>
        {file?.previewUri ? (
          <Image
            source={{ uri: file.previewUri }}
            style={StyleSheet.absoluteFill}
          />
        ) : (
          <Image
            source={
              file
                ? require("@/assets/images/band/controls/thumbnail.svg")
                : addImage
            }
            style={styles.icon}
          />
        )}
      </View>
      <View style={[styles.info, styles.thumbnailInfo]}>
        <Text style={styles.thumbnailText} numberOfLines={1}>
          {file?.name ?? "콘텐츠를 대표할 이미지예요"}
        </Text>
        <Text style={styles.hint}>
          {file
            ? "이미지를 누르면 변경할 수 있어요"
            : "권장 사이즈 16:9 (1280×720)"}
        </Text>
      </View>
    </Pressable>
  );
}

export function PhotoUploadList({
  photos,
  onRemove,
  onMove,
  disabled,
}: {
  photos: readonly { uri: string }[];
  onRemove: (index: number) => void;
  onMove: (from: number, to: number) => void;
  disabled?: boolean;
}) {
  const [moving, setMoving] = useState<number | null>(null);
  const moveTo = (index: number) => {
    if (moving !== null && moving !== index) onMove(moving, index);
    setMoving(null);
  };
  const full = photos.length >= MAX_PHOTOS;
  const count = `${photos.length}/${MAX_PHOTOS}`;
  if (!photos.length) return null;

  return (
    <View style={styles.photos}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.list}
      >
        {photos.map(({ uri }, index) => (
          <View key={`${uri}-${index}`} style={styles.photoCell}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${index + 1}번째 사진`}
              accessibilityHint={
                moving === null ? "길게 눌러 순서 변경" : "여기로 이동"
              }
              accessibilityState={{ selected: moving === index }}
              disabled={disabled || photos.length < 2}
              onLongPress={() => setMoving(index)}
              onPress={() => moveTo(index)}
              style={[styles.center, styles.photo]}
            >
              {uri ? (
                <Image source={{ uri }} style={StyleSheet.absoluteFill} />
              ) : (
                <Image
                  source={require("@/assets/images/band/controls/photo.svg")}
                  style={styles.icon}
                />
              )}
              {moving === index && (
                <View style={[StyleSheet.absoluteFill, styles.highlight]} />
              )}
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={
                String(index + 1) +
                (moving === null ? "번째 사진 삭제" : "번째 위치로 이동")
              }
              style={styles.deleteArea}
              disabled={disabled}
              onLongPress={
                photos.length > 1 ? () => setMoving(index) : undefined
              }
              onPress={() =>
                moving === null ? onRemove(index) : moveTo(index)
              }
            >
              <View style={[styles.center, styles.cross]}>
                <Image
                  source={require("@/assets/images/band/controls/cross.svg")}
                  style={styles.crossIcon}
                />
              </View>
            </Pressable>
          </View>
        ))}
      </ScrollView>
      <Text
        style={[styles.hint, full && styles.limit]}
        accessibilityLiveRegion="polite"
      >
        {moving !== null
          ? "이동할 위치의 사진을 눌러주세요"
          : full
          ? `최대 ${MAX_PHOTOS}장까지 첨부했어요 (${count})`
          : `사진 첨부 ${count}`}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  center: {
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  centerText: { textAlign: "center" },
  icon: { width: 24, height: 24 },
  frame: {
    backgroundColor: colors.white,
    borderRadius: radius.sm,
    borderColor: colors.neutral400,
    borderWidth: 1,
  },
  selected: {
    flexDirection: "row",
    alignItems: "center",
    paddingLeft: 12,
    paddingRight: 4,
  },
  details: { flexDirection: "row", alignItems: "center", gap: 12, flex: 1 },
  posterDetails: { gap: 24 },
  info: { flex: 1, gap: spacing.xs, minWidth: 0 },
  remove: { width: 44, height: 44 },
  posterRemove: { width: 36, height: 36 },
  title: { ...bandType.emphasis, color: colors.neutral900 },
  hint: { ...bandType.hint, color: colors.neutral500 },
  poster: { height: 120, gap: 6 },
  posterTitle: { color: colors.neutral700 },
  posterPreview: {
    width: 72,
    height: 96,
    borderRadius: 6,
    backgroundColor: "#ebebeb",
  },
  video: {
    height: 86,
    borderRadius: radius.md,
    backgroundColor: colors.neutral200,
    gap: 12,
  },
  videoPreview: {
    width: 108,
    height: 60,
    borderRadius: radius.sm,
    backgroundColor: colors.neutral500,
  },
  empty: {
    height: 174,
    gap: 8,
    backgroundColor: colors.secondary0,
    borderColor: colors.secondary300,
    borderStyle: "dashed",
  },
  disabled: { opacity: 0.5 },
  upload: { width: 36, height: 36 },
  fileHint: { gap: spacing.xs, alignItems: "center" },
  thumbnailRow: { flexDirection: "row", alignItems: "center", gap: 16 },
  thumbnail: {
    width: 160,
    aspectRatio: 16 / 9,
    borderRadius: radius.sm,
    backgroundColor: colors.neutral100,
    borderWidth: 1,
    borderColor: colors.neutral400,
  },
  uploaded: { backgroundColor: colors.neutral500, borderWidth: 0 },
  thumbnailInfo: { gap: 6 },
  thumbnailText: { ...bandType.body, color: colors.neutral700 },
  photos: { gap: spacing.sm },
  list: { gap: spacing.sm, height: 72 },
  photoCell: { width: 72, height: 72 },
  photo: {
    width: 72,
    height: 72,
    borderRadius: radius.sm,
    overflow: "hidden",
    backgroundColor: colors.neutral400,
  },
  highlight: {
    borderWidth: 2,
    borderColor: colors.secondary500,
    borderRadius: radius.sm,
  },
  deleteArea: {
    position: "absolute",
    right: -8,
    top: -8,
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  cross: {
    width: 20,
    height: 20,
    backgroundColor: "#14141499",
    borderRadius: 10,
  },
  crossIcon: { width: 8, height: 8 },
  limit: { color: colors.error },
});
