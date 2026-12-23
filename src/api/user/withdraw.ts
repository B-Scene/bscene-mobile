import { AxiosError } from "axios";

import { axiosInstance } from "@/api/axiosInstance";
import type { UserApiResponse } from "@/types/user/myPage";

export const withdrawUser = async () => {
  const response = await axiosInstance.delete<UserApiResponse<null>>(
    "/users/me",
  );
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
};
