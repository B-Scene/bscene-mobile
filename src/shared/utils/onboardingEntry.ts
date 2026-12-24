import type { AuthUser } from "@/types/auth/auth";

type OnboardingEntrySnapshot = {
  completed?: boolean | null;
  currentMode?: string | null;
  requiredSteps?: readonly string[] | null;
};

export const canEnterApp = ({
  completed,
  currentMode,
  requiredSteps,
}: OnboardingEntrySnapshot) => {
  if (completed) return true;
  if (!currentMode) return false;
  return !requiredSteps || requiredSteps.length === 0;
};

export const canUserEnterApp = (
  user: Pick<AuthUser, "onboardingCompleted" | "currentMode"> | null | undefined,
) =>
  Boolean(
    user &&
      canEnterApp({
        completed: user.onboardingCompleted,
        currentMode: user.currentMode,
      }),
  );
