import { logout } from "@/api/auth/auth";
import { getSafeErrorSummary } from "@/shared/utils/getSafeErrorSummary";
import { secureTokenStorage } from "@/shared/utils/secureTokenStorage";

const LOGOUT_TIMEOUT_MS = 3000;

// 로그아웃할 때 서버에 저장된 리프레시 토큰을 지운다(/auth/logout).
// 실패하거나 느려도 로그아웃은 막지 않는다. 토큰을 지우기 전, 세션 정리(clearSession) 전에 호출한다.
export const revokeRefreshToken = async () => {
  let timer: ReturnType<typeof setTimeout> | undefined;

  try {
    const refreshToken = await secureTokenStorage.getRefreshToken();
    if (!refreshToken) return;

    await Promise.race([
      logout({ refreshToken }),
      new Promise<void>((resolve) => {
        timer = setTimeout(resolve, LOGOUT_TIMEOUT_MS);
      }),
    ]);
  } catch (error) {
    console.warn("서버 로그아웃을 처리하지 못했어요.", getSafeErrorSummary(error));
  } finally {
    clearTimeout(timer);
  }
};
