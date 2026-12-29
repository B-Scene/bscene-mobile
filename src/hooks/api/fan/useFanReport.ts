import { useMutation } from "@tanstack/react-query";

import { reportPost, reportPostComment } from "@/api/fan/reports";
import type {
  CommentReportRequest,
  PostReportRequest,
} from "@/types/fan/report";

export const useReportPost = (postId: number) =>
  useMutation({
    mutationFn: (request: PostReportRequest) => reportPost(postId, request),
  });

export const useReportPostComment = (postId: number) =>
  useMutation({
    mutationFn: ({
      commentId,
      ...request
    }: CommentReportRequest & { commentId: number }) =>
      reportPostComment(postId, commentId, request),
  });
