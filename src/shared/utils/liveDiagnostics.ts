type DiagnosticValue = string | number | boolean | null | undefined;

export type LiveDiagnosticEntry = {
  at: string;
  event: string;
  detail?: Record<string, DiagnosticValue>;
};

const MAX_ENTRIES = 50;

const entries: LiveDiagnosticEntry[] = [];

export const logLiveDiagnostic = (
  event: string,
  detail?: Record<string, DiagnosticValue>,
) => {
  const entry: LiveDiagnosticEntry = {
    at: new Date().toISOString(),
    event,
    detail,
  };

  entries.push(entry);

  if (entries.length > MAX_ENTRIES) {
    entries.shift();
  }

  if (__DEV__) {
    console.info(`[live-diag] ${event}`, detail ?? "");
  }
};

/** 최근 진단 기록 (QA 시 화면이나 디버거에서 확인용) */
export const getLiveDiagnostics = () => [...entries];
