import { isAxiosError } from "axios";

export const getSafeErrorSummary = (error: unknown) => {
  if (isAxiosError(error)) {
    return { status: error.response?.status ?? null, code: error.code ?? null };
  }

  if (error instanceof Error) {
    return { name: error.name, message: error.message };
  }

  return { message: String(error) };
};
