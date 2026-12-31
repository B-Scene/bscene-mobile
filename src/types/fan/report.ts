// 게시글·댓글 신고 사유. 서버 ReportType과 같은 값을 쓴다.
export type ContentReportType =
  | "SPAM"
  | "ABUSE"
  | "SEXUAL"
  | "VIOLENCE"
  | "COPYRIGHT"
  | "PRIVACY"
  | "ETC";

export type PostReportType = Exclude<ContentReportType, "PRIVACY">;

export type CommentReportType = Extract<
  ContentReportType,
  "SPAM" | "ABUSE" | "SEXUAL" | "PRIVACY" | "ETC"
>;

export interface PostReportRequest {
  reportType: PostReportType;
  detail?: string;
}

export interface CommentReportRequest {
  reportType: CommentReportType;
}

export interface ContentReportResponse {
  targetType: "POST" | "COMMENT";
  targetId: number;
}
