import type {
  CommentReportType,
  PostReportType,
} from "@/types/fan/report";

// Figma 12/17 '콘텐츠 신고' 화면 문구
export const POST_REPORT_REASONS: readonly {
  type: PostReportType;
  title: string;
  description: string;
}[] = [
  {
    type: "SPAM",
    title: "스팸 또는 홍보성 게시물",
    description: "의도와 관계없이 반복적인 홍보, 광고, 도배성 메시지",
  },
  {
    type: "ABUSE",
    title: "욕설 및 혐오 표현",
    description: "특정 개인이나 집단에 대한 욕설, 비하, 혐오 표현",
  },
  {
    type: "SEXUAL",
    title: "성적으로 불쾌한 내용",
    description: "선정적이거나 성적으로 불쾌감을 주는 표현",
  },
  {
    type: "VIOLENCE",
    title: "폭력적이거나 위험한 내용",
    description: "폭력, 자해, 범죄 조장 등 위험한 행동을 유도하는 내용",
  },
  {
    type: "COPYRIGHT",
    title: "저작권 침해",
    description: "무단으로 사용된 음원, 영상, 이미지 등 저작권 침해",
  },
  {
    type: "ETC",
    title: "기타",
    description: "위 항목에 해당하지 않는 기타 문제",
  },
];

// Figma 12/17 '댓글 신고' 바텀시트 문구
export const COMMENT_REPORT_REASONS: readonly {
  type: CommentReportType;
  title: string;
}[] = [
  { type: "SPAM", title: "스팸·광고" },
  { type: "ABUSE", title: "욕설·비하" },
  { type: "SEXUAL", title: "음란·선정적인 내용" },
  { type: "PRIVACY", title: "개인정보 노출" },
  { type: "ETC", title: "기타" },
];

export const POST_REPORT_DETAIL_MAX_LENGTH = 500;
