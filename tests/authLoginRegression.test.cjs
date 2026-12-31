const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const Module = require("node:module");
const { resolve } = require("node:path");
const { spawnSync } = require("node:child_process");
const test = require("node:test");
const ts = require("typescript");

const root = resolve(__dirname, "..");

function loadTypeScript(relativePath, mocks) {
  const filename = resolve(root, relativePath);
  const source = readFileSync(filename, "utf8");
  const compiled = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
    },
  }).outputText;
  const loaded = new Module(filename, module);
  loaded.filename = filename;
  loaded.paths = Module._nodeModulePaths(resolve(filename, ".."));
  const originalRequire = loaded.require.bind(loaded);
  loaded.require = (id) =>
    Object.hasOwn(mocks, id) ? mocks[id] : originalRequire(id);
  loaded._compile(compiled, filename);
  return loaded.exports;
}

test("public login preserves 401 response and never invokes authenticated client", async () => {
  const responseError = Object.assign(new Error("401"), {
    isAxiosError: true,
    response: { status: 401, data: { code: "AUTH401", message: "인증 실패" } },
  });
  const calls = [];
  const api = loadTypeScript("src/api/auth/auth.ts", {
    axios: {
      post: async (url, body) => {
        calls.push({ url, body });
        throw responseError;
      },
    },
    "@/api/axiosInstance": {
      axiosInstance: {
        post: () => assert.fail("authenticated client must not be used"),
      },
    },
    "@/shared/constants/config": {
      config: { apiBaseUrl: "https://example.invalid/api" },
    },
  });

  await assert.rejects(api.login({ loginId: "qa", password: "incorrect" }),
    (error) => error === responseError);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, "https://example.invalid/api/auth/login");
  assert.deepEqual(calls[0].body, { loginId: "qa", password: "incorrect" });
});

test("preview-dev Android build rejects missing Kakao key without exposing it", () => {
  const script = resolve(root, "scripts/check-kakao-build-env.cjs");
  const environment = {
    ...process.env,
    EAS_BUILD_PROFILE: "preview-dev",
    EAS_BUILD_PLATFORM: "android",
  };
  delete environment.EXPO_PUBLIC_KAKAO_NATIVE_APP_KEY;
  const missing = spawnSync(process.execPath, [script], {
    env: environment,
    encoding: "utf8",
  });
  assert.equal(missing.status, 1);
  assert.match(missing.stderr, /EXPO_PUBLIC_KAKAO_NATIVE_APP_KEY/);

  const present = spawnSync(process.execPath, [script], {
    env: { ...environment, EXPO_PUBLIC_KAKAO_NATIVE_APP_KEY: "test-placeholder" },
    encoding: "utf8",
  });
  assert.equal(present.status, 0);
  assert.doesNotMatch(present.stdout + present.stderr, /test-placeholder/);

  const ios = spawnSync(process.execPath, [script], {
    env: { ...environment, EAS_BUILD_PLATFORM: "ios" },
    encoding: "utf8",
  });
  assert.equal(ios.status, 0);
});

test("login error handling separates server, rate-limit and network failures", () => {
  const { getSocialLoginErrorMessage } = loadTypeScript(
    "src/features/auth/socialLoginError.ts",
    { axios: { isAxiosError: (error) => Boolean(error?.isAxiosError) } },
  );
  const response = (status, message, headers = {}) => ({
    isAxiosError: true,
    response: { status, data: { message }, headers },
  });

  assert.equal(getSocialLoginErrorMessage(response(401, "아이디 또는 비밀번호 오류"), "로컬 계정"),
    "아이디 또는 비밀번호 오류");
  assert.match(getSocialLoginErrorMessage(response(429, "", { "retry-after": "3" }), "카카오"), /3초/);
  assert.match(getSocialLoginErrorMessage(response(500, "internal stack"), "카카오"), /인증 서비스/);
  assert.match(getSocialLoginErrorMessage({ isAxiosError: true }, "카카오"), /네트워크/);
});

test("protected API still refreshes an expired access token and retries", async () => {
  const axios = require("axios");
  let accessToken = "expired";
  let refreshCount = 0;
  let requestCount = 0;
  const originalPost = axios.post;
  axios.post = async () => {
    refreshCount += 1;
    return { data: { result: { accessToken: "renewed", refreshToken: "new-refresh" } } };
  };

  try {
    const { axiosInstance } = loadTypeScript("src/api/axiosInstance.ts", {
      axios,
      "@/shared/constants/config": { config: { apiBaseUrl: "https://example.invalid/api" } },
      "@/shared/utils/secureTokenStorage": {
        secureTokenStorage: {
          getAccessToken: async () => accessToken,
          getRefreshToken: async () => "old-refresh",
          setTokens: async (tokens) => { accessToken = tokens.accessToken; },
          clearTokens: async () => assert.fail("session must remain valid"),
        },
      },
    });
    axiosInstance.defaults.adapter = async (config) => {
      requestCount += 1;
      if (requestCount === 1) {
        throw new axios.AxiosError("expired", "ERR_BAD_REQUEST", config, undefined, {
          status: 401,
          statusText: "Unauthorized",
          headers: {},
          config,
          data: {},
        });
      }
      return { status: 200, statusText: "OK", headers: {}, config, data: { ok: true } };
    };

    const result = await axiosInstance.get("/protected");
    assert.equal(result.status, 200);
    assert.equal(refreshCount, 1);
    assert.equal(requestCount, 2);
    assert.equal(accessToken, "renewed");
  } finally {
    axios.post = originalPost;
  }
});

for (const lateRefreshSucceeds of [true, false]) {
  test(`a late local refresh (${lateRefreshSucceeds ? "success" : "failure"}) preserves the Kakao session`, async () => {
    const actualAxios = require("axios");
    let tokens = { accessToken: "local", refreshToken: "local-refresh" };
    let resolveRequest;
    let rejectRequest;
    let markRequested;
    const requested = new Promise((resolve) => { markRequested = resolve; });
    const axios = {
      ...actualAxios,
      post: () => {
        markRequested();
        return new Promise((resolve, reject) => {
          resolveRequest = resolve;
          rejectRequest = reject;
        });
      },
    };
    const { changeAuthSession, reissueAccessToken } = loadTypeScript(
      "src/api/axiosInstance.ts",
      {
        axios,
        "@/shared/constants/config": { config: { apiBaseUrl: "https://example.invalid/api" } },
        "@/shared/utils/secureTokenStorage": {
          secureTokenStorage: {
            getRefreshToken: async () => tokens.refreshToken,
            setTokens: async (next) => { tokens = next; },
            clearTokens: async () => assert.fail("new session must not be cleared"),
          },
        },
      },
    );

    const pending = reissueAccessToken();
    await requested;
    const kakao = { accessToken: "kakao", refreshToken: "kakao-refresh" };
    await changeAuthSession(async () => { tokens = kakao; });
    const canceled = assert.rejects(pending, { code: "ERR_CANCELED" });
    if (lateRefreshSucceeds) {
      resolveRequest({ data: { result: { accessToken: "late-local", refreshToken: "late-refresh" } } });
    } else {
      rejectRequest(new Error("local refresh expired"));
    }
    await canceled;
    assert.deepEqual(tokens, kakao);
  });
}

test("onboarding completion persists server-confirmed mode and clears account draft", async () => {
  const memory = { user: null, tokens: null };
  const storage = {
    setTokens: async (tokens) => { memory.tokens = tokens; },
    setUser: async (user) => { memory.user = user; },
    getUser: async () => memory.user,
    getAccessToken: async () => memory.tokens?.accessToken ?? null,
    clearTokens: async () => { memory.tokens = null; memory.user = null; },
  };
  let mode = null;
  let draftCleared = false;
  let signupCleared = false;
  let explorePreferenceReset = false;
  let store;
  const create = (initializer) => {
    let state;
    const set = (partial) => { state = { ...state, ...partial }; };
    state = initializer(set, () => state);
    store = { getState: () => state };
    return store;
  };
  loadTypeScript("src/stores/useAuthStore.ts", {
    zustand: { create },
    "@/api/axiosInstance": {
      changeAuthSession: (write) => write(),
      setUnauthorizedHandler: () => {},
    },
    "@/api/onboarding/onboarding": { getOnboardingStatus: async () => ({ completed: true, currentMode: "BAND" }) },
    "@/api/user/myPage": { getFanMyPage: async () => ({}) },
    "@/shared/utils/secureTokenStorage": { secureTokenStorage: storage },
    "@/shared/utils/unregisterPushToken": { unregisterPushToken: async () => {} },
    "@/shared/utils/revokeRefreshToken": { revokeRefreshToken: async () => {} },
    "@/stores/useModeStore": { useModeStore: { getState: () => ({ setModeFromUserMode: (next) => { mode = next; } }) } },
    "@/stores/useExplorePreferenceStore": { useExplorePreferenceStore: { getState: () => ({ reset: () => { explorePreferenceReset = true; } }) } },
    "@/stores/useOAuthSignupStore": { useOAuthSignupStore: { getState: () => ({ clearOAuthSignup: () => { signupCleared = true; } }) } },
    "@/stores/useOnboardingDraftStore": { useOnboardingDraftStore: { getState: () => ({ reset: () => { draftCleared = true; } }) } },
  });

  const user = { userId: 7, name: "QA", currentMode: null, onboardingCompleted: false };
  await store.getState().setSession({ accessToken: "redacted", refreshToken: "redacted", user });
  await store.getState().completeOnboarding("BAND");
  assert.equal(store.getState().user.onboardingCompleted, true);
  assert.equal(memory.user.onboardingCompleted, true);
  assert.equal(memory.user.currentMode, "BAND");
  assert.equal(mode, "BAND");

  await store.getState().restoreSession();
  assert.equal(store.getState().user.onboardingCompleted, true);
  await store.getState().clearSession();
  assert.equal(store.getState().status, "guest");
  assert.equal(memory.user, null);
  assert.equal(draftCleared, true);
  assert.equal(signupCleared, true);
  assert.equal(explorePreferenceReset, true);
});
