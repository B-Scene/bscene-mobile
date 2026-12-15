import { isAxiosError } from "axios";

import { config } from "@/shared/constants/config";

export type AuthStage =
  | "sdk-init"
  | "sdk-login"
  | "token-received"
  | "api-request"
  | "api-response"
  | "new-user"
  | "existing-user"
  | "session-save"
  | "local-login";

const safeCode = (value: unknown) =>
  typeof value === "string" && /^[a-z0-9_.-]{1,80}$/i.test(value)
    ? value
    : undefined;

export const getAuthFailureCodes = (error: unknown) => {
  if (isAxiosError<{ code?: string }>(error)) {
    return {
      httpStatus: error.response?.status,
      backendCode: safeCode(error.response?.data?.code),
    };
  }

  const sdkCode =
    error && typeof error === "object" && "code" in error
      ? safeCode(error.code)
      : undefined;

  return { sdkCode };
};

export const logAuthQaStep = (
  stage: AuthStage,
  details: {
    sdkCode?: string;
    httpStatus?: number;
    backendCode?: string;
  } = {},
) => {
  if (!config.isDevelopmentApi) return;

  console.info("[auth-qa]", {
    environment: "develop",
    stage,
    path: stage === "api-request" || stage === "api-response"
      ? "/auth/oauth/mobile/kakao"
      : stage === "local-login" ? "/auth/login" : undefined,
    ...details,
  });
};
