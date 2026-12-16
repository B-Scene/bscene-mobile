// 라이브 오디오 송출·재생 구간별 진단 기록.
// 토큰·인증 헤더·서명 URL·개인정보는 넣지 않는다. URL 은 sanitizeMediaUrlForLog 로 정리해서 넘긴다.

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
