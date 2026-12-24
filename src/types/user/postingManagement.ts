export interface GetPostingManagementParams {
  bandId: number;
  cursorId?: number;
  size?: number;
}

export interface PostingManagementItem {
  sessionRecruitmentId: number;
  dDay: number;
  recruitmentTitle: string;
  bandName: string;
  bandGenres?: string[] | null;
  bandRegions?: string[] | null;
  bandGenre?: string | null;
  bandRegion?: string | null;
  postedAgo: number;
  summary: string;
}

export interface PostingManagementResponse {
  bandId: number;
  bandName: string;
  bandProfileImageUrl: string | null;
  content: PostingManagementItem[];
  size: number;
  nextCursor: number | null;
  hasNext: boolean;
}
