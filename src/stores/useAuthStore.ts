import { create } from "zustand";

import {
  changeAuthSession,
  setUnauthorizedHandler,
} from "@/api/axiosInstance";

import {
  getOnboardingStatus,
} from "@/api/onboarding/onboarding";

import {
  getFanMyPage,
} from "@/api/user/myPage";

import { revokeRefreshToken } from "@/shared/utils/revokeRefreshToken";
import { unregisterPushToken } from "@/shared/utils/unregisterPushToken";
import {
  secureTokenStorage,
} from "@/shared/utils/secureTokenStorage";

import {
  useModeStore,
} from "@/stores/useModeStore";
import { useExplorePreferenceStore } from "@/stores/useExplorePreferenceStore";
import { useOAuthSignupStore } from "@/stores/useOAuthSignupStore";
import { useOnboardingDraftStore } from "@/stores/useOnboardingDraftStore";

import type {
  AuthUser,
  LoginResponse,
  UserMode,
} from "@/types/auth/auth";

const getRecordValue = (
  record: Record<string, unknown>,
  keys: string[],
) => {
  for (const key of keys) {
    const value = record[key];

    if (value !== undefined && value !== null) {
      return value;
    }
  }

  return undefined;
};

const toNumber = (
  value: unknown,
) => {
  if (
    typeof value === "number" &&
    Number.isFinite(value)
  ) {
    return value;
  }

  if (typeof value === "string") {
    const parsed = Number(value);

    return Number.isFinite(parsed)
      ? parsed
      : null;
  }

  return null;
};

const toText = (
  value: unknown,
  fallback: string,
) => {
  if (
    typeof value === "string" &&
    value.trim()
  ) {
    return value;
  }

  if (typeof value === "number") {
    return String(value);
  }

  return fallback;
};

const hydrateStoredUser = async (): Promise<AuthUser | null> => {
  try {
    const [
      myPage,
      onboardingStatus,
    ] = await Promise.all([
      getFanMyPage(),
      getOnboardingStatus(),
    ]);

    const rawMyPage =
      myPage as unknown as Record<string, unknown>;

    const userId =
      toNumber(
        getRecordValue(rawMyPage, [
          "userId",
          "id",
          "memberId",
        ]),
      ) ?? 0;

    const currentMode =
      onboardingStatus.currentMode ??
      myPage.currentMode ??
      null;

    return {
      userId,
      name: toText(
        getRecordValue(rawMyPage, [
          "name",
          "nickname",
          "userName",
        ]),
        "B:Scene",
      ),
      currentMode:
        currentMode as UserMode | null,
      onboardingCompleted:
        onboardingStatus.completed,
    };
  } catch {
    return null;
  }
};

type AuthStatus =
  | "idle"
  | "loading"
  | "authenticated"
  | "guest";

type AuthState = {
  status: AuthStatus;
  user: AuthUser | null;

  setSession: (
    session: LoginResponse,
  ) => Promise<void>;

  clearSession: () => Promise<void>;

  // 사용자가 직접 로그아웃할 때 사용한다. 이 기기의 푸시 토큰과 서버 리프레시 토큰을 지운 뒤 세션을 정리한다.
  signOut: () => Promise<void>;

  restoreSession: () => Promise<void>;

  setCurrentMode: (
    currentMode: UserMode,
  ) => Promise<void>;
  completeOnboarding: (
    currentMode: UserMode,
    onboardingCompleted?: boolean,
  ) => Promise<void>;
};

export const useAuthStore =
  create<AuthState>((set, get) => {
    const clearSession = () =>
      changeAuthSession(async () => {
        await secureTokenStorage.clearTokens();
        useOAuthSignupStore.getState().clearOAuthSignup();
        useOnboardingDraftStore.getState().reset();
        useExplorePreferenceStore.getState().reset();

        set({
          status: "guest",
          user: null,
        });
      });

    setUnauthorizedHandler(clearSession);

    return {
      status: "idle",

      user: null,

      setSession(session) {
        return changeAuthSession(async () => {
          const previousUser = get().user;
          await Promise.all([
            secureTokenStorage.setTokens({
              accessToken: session.accessToken,
              refreshToken: session.refreshToken,
            }),
            secureTokenStorage.setUser(session.user),
          ]);

          if (previousUser && previousUser.userId !== session.user.userId) {
            useOAuthSignupStore.getState().clearOAuthSignup();
            useOnboardingDraftStore.getState().reset();
            useExplorePreferenceStore.getState().reset();
          }

          useModeStore.getState().setModeFromUserMode(session.user.currentMode);
          set({ status: "authenticated", user: session.user });
        });
      },

      clearSession,

      async signOut() {
        // 둘 다 실패해도 로그아웃은 진행하고, 각각 최대 3초만 기다린다.
        await Promise.all([unregisterPushToken(), revokeRefreshToken()]);
        await clearSession();
      },

      async completeOnboarding(currentMode, onboardingCompleted = true) {
        const user = get().user;
        if (!user) {
          throw new Error("저장된 사용자 정보가 없습니다.");
        }

        const nextUser = {
          ...user,
          currentMode,
          onboardingCompleted,
        };

        await secureTokenStorage.setUser(nextUser);
        useModeStore.getState().setModeFromUserMode(currentMode);
        set({ user: nextUser });
      },

      async setCurrentMode(
        currentMode,
      ) {
        const user =
          get().user;

        if (!user) {
          return;
        }

        const nextUser = {
          ...user,
          currentMode,
        };

        await secureTokenStorage.setUser(
          nextUser,
        );

        set({
          user: nextUser,
        });
      },

      async restoreSession() {
        set({
          status: "loading",
        });

        const [
          accessToken,
          user,
        ] =
          await Promise.all([
            secureTokenStorage.getAccessToken(),
            secureTokenStorage.getUser(),
          ]);

        if (
          !accessToken
        ) {
          await secureTokenStorage.clearTokens();

          set({
            status: "guest",
            user: null,
          });

          return;
        }

        const restoredUser =
          user ??
          (await hydrateStoredUser());

        if (!restoredUser) {
          await secureTokenStorage.clearTokens();

          set({
            status: "guest",
            user: null,
          });

          return;
        }

        if (!user) {
          await secureTokenStorage.setUser(
            restoredUser,
          );
        }

        useModeStore
          .getState()
          .setModeFromUserMode(
            restoredUser.currentMode,
          );

        set({
          status:
            "authenticated",

          user:
            restoredUser,
        });
      },
    };
  });
