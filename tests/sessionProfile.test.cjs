const assert = require("node:assert/strict");
const test = require("node:test");
const { readFileSync } = require("node:fs");
const ts = require("typescript");

const source = readFileSync(require.resolve("../src/api/session/sessionApplication.ts"), "utf8");
const { outputText } = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
});

function profileApi(patch) {
  const api = {};
  const load = id => id === "@/api/axiosInstance" ? { axiosInstance: { patch } } : require(id);
  new Function("require", "exports", outputText)(load, api);
  return api.updateSessionProfile;
}

test("session name uses the session endpoint and maps the server name to summary nickname", async () => {
  const update = profileApi(async (url, body) => {
    assert.equal(url, "/sessions/profile/name");
    assert.deepEqual(body, { name: "재범" });
    return { data: { isSuccess: true, result: { name: "재범" } } };
  });
  assert.deepEqual(await update({ name: " 재범 " }), { nickname: "재범" });
});

test("session image replacement and deletion send only the image field", async () => {
  for (const profileImageUrl of ["https://example.org/profile.jpg", ""]) {
    const result = { profileImageUrl: profileImageUrl || null };
    const update = profileApi(async (url, body) => {
      assert.equal(url, "/sessions/profile/image");
      assert.deepEqual(body, { profileImageUrl });
      return { data: { isSuccess: true, result } };
    });
    assert.deepEqual(await update({ profileImageUrl }), result);
  }
});

test("failed session edits do not produce a cache update", async () => {
  const update = profileApi(async () => ({ data: { isSuccess: false, message: "rejected" } }));
  await assert.rejects(update({ name: "재범" }), /rejected/);
});
