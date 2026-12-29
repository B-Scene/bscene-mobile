import { AxiosError, type AxiosResponse } from "axios";

import { axiosInstance } from "@/api/axiosInstance";
import type { FanExploreApiResponse } from "@/types/fan/explore";
import type {
  CommentReportRequest,
  ContentReportResponse,
  PostReportRequest,
} from "@/types/fan/report";

const assertReportSuccess = (
  response: AxiosResponse<FanExploreApiResponse<ContentReportResponse>>,
) => {
  const { data } = response;

  if (!data.isSuccess) {
    throw new AxiosError(
      data.message,
      data.code,
      response.config,
      response.request,
      response,
    );
  }

  return data.result;
};

export const reportPost = async (
  postId: number,
  request: PostReportRequest,
) => {
  const response = await axiosInstance.post<
    FanExploreApiResponse<ContentReportResponse>
  >(`/posts/${postId}/reports`, request);

  return assertReportSuccess(response);
};

export const reportPostComment = async (
  postId: number,
  commentId: number,
  request: CommentReportRequest,
) => {
  const response = await axiosInstance.post<
    FanExploreApiResponse<ContentReportResponse>
  >(`/posts/${postId}/comments/${commentId}/reports`, request);

  return assertReportSuccess(response);
};
