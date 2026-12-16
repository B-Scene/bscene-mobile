import { textStyles } from "@/shared/constants/theme";

export const bandType = {
  button: { ...textStyles.label1, fontFamily: "Pretendard-Bold" },
  label: { ...textStyles.body6, fontFamily: "Pretendard-Bold" },
  option: { ...textStyles.body1, fontFamily: "Pretendard-SemiBold" },
  body: { ...textStyles.body2, fontFamily: "Pretendard-Medium" },
  caption: { ...textStyles.caption2, fontFamily: "Pretendard-Medium" },
  emphasis: { ...textStyles.caption3, fontFamily: "Pretendard-SemiBold" },
  hint: { fontSize: 11, lineHeight: 12, fontFamily: "Pretendard-Medium" },
} as const;
