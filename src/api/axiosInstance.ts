import axios, {
  CanceledError,
  create,
  type AxiosError,
  type InternalAxiosRequestConfig,
} from "axios";

import { config } from "@/shared/constants/config";
import { secureTokenStorage } from "@/shared/utils/secureTokenStorage";
import type { ApiResponse, ReissueResponse } from "@/types/auth/auth";

export const axiosInstance = create({
  baseURL: config.apiBaseUrl,
  headers: {
    "Content-Type": "application/json",
  },
});

type SessionRequestConfig = InternalAxiosRequestConfig & {
  sessionRevision?: number;
  _retry?: boolean;
  _tokenRetry?: boolean;
};

let sessionRevision = 0;
let sessionWrites = Promise.resolve();
let reissueRequest: {
  revision: number;
  promise: Promise<ReissueResponse>;
} | null = null;
let unauthorizedHandler: (() => Promise<void>) | null = null;

const queueSessionWrite = (write: () => Promise<void>) => {
  const operation = sessionWrites.then(write);
  sessionWrites = operation.catch(() => undefined);
  return operation;
};

export const changeAuthSession = (write: () => Promise<void>) => {
  sessionRevision += 1;
  return queueSessionWrite(write);
};

export const setUnauthorizedHandler = (handler: (() => Promise<void>) | null) => {
  unauthorizedHandler = handler;
};

const assertCurrentSession = (revision: number) => {
  if (revision !== sessionRevision) {
    throw new CanceledError("인증 세션이 변경되었습니다.");
  }
};

export const reissueAccessToken = (
  revision = sessionRevision,
): Promise<ReissueResponse> => {
  if (reissueRequest?.revision === revision) {
    return reissueRequest.promise;
  }

  const refresh = async () => {
    try {
      await sessionWrites;
      assertCurrentSession(revision);
      const refreshToken = await secureTokenStorage.getRefreshToken();
      assertCurrentSession(revision);
      if (!refreshToken) throw new Error("refreshToken이 없습니다.");

      const { data } = await axios.post<ApiResponse<ReissueResponse>>(
        `${config.apiBaseUrl}/auth/reissue`,
        { refreshToken },
        { headers: { "Content-Type": "application/json" } },
      );
      await queueSessionWrite(async () => {
        assertCurrentSession(revision);
        await secureTokenStorage.setTokens({
          accessToken: data.result.accessToken,
          refreshToken: data.result.refreshToken,
        });
      });
      assertCurrentSession(revision);
      return data.result;
    } catch (error) {
      assertCurrentSession(revision);
      if (unauthorizedHandler) {
        await unauthorizedHandler();
      } else {
        await changeAuthSession(() => secureTokenStorage.clearTokens());
      }
      throw error;
    }
  };
  const promise = refresh().finally(() => {
    if (reissueRequest?.promise === promise) reissueRequest = null;
  });
  reissueRequest = { revision, promise };
  return promise;
};

axiosInstance.interceptors.request.use(
  async (requestConfig: SessionRequestConfig) => {
    const revision = requestConfig.sessionRevision ?? sessionRevision;
    await sessionWrites;
    assertCurrentSession(revision);
    const accessToken = await secureTokenStorage.getAccessToken();
    assertCurrentSession(revision);
    requestConfig.sessionRevision = revision;

    if (accessToken) {
      requestConfig.headers.Authorization = `Bearer ${accessToken}`;
    }

    return requestConfig;
  },
);

axiosInstance.interceptors.response.use(
  (response) => {
    const revision = (response.config as SessionRequestConfig).sessionRevision;
    if (revision !== undefined) assertCurrentSession(revision);
    return response;
  },
  async (error: AxiosError<ApiResponse<unknown>>) => {
    const originalRequest = error.config as SessionRequestConfig | undefined;

    if (!originalRequest || error.response?.status !== 401 || originalRequest._retry) {
      return Promise.reject(error);
    }
    const revision = originalRequest.sessionRevision ?? sessionRevision;
    assertCurrentSession(revision);

    const authorization =
      originalRequest.headers.Authorization ??
      originalRequest.headers.get?.("Authorization");
    const requestAccessToken =
      typeof authorization === "string"
        ? authorization.replace(/^Bearer\s+/i, "").trim()
        : "";
    const currentAccessToken = await secureTokenStorage.getAccessToken();
    assertCurrentSession(revision);

    if (
      currentAccessToken &&
      requestAccessToken &&
      currentAccessToken !== requestAccessToken &&
      !originalRequest._tokenRetry
    ) {
      originalRequest._tokenRetry = true;
      originalRequest.headers.Authorization = `Bearer ${currentAccessToken}`;
      return axiosInstance(originalRequest);
    }

    originalRequest._retry = true;

    try {
      const { accessToken } = await reissueAccessToken(revision);
      originalRequest.headers.Authorization = `Bearer ${accessToken}`;
      return axiosInstance(originalRequest);
    } catch (reissueError) {
      return Promise.reject(reissueError);
    }
  },
);
