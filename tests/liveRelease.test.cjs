const test = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const ts = require("typescript");
const {
  selectCoHosts,
  coHostUserIds,
} = require("../src/features/live/coHostRules.ts");
const {
  findReplayDurations,
  replaySeconds,
} = require("../src/features/live/liveRoomRules.ts");

test("bulk invite is atomic at 10 and never duplicates existing members", () => {
  const ids = Array.from({ length: 10 }, (_, i) => i + 1);
  assert.deepEqual(selectCoHosts([1], ids), ids);
  assert.deepEqual(selectCoHosts([11], ids), [11]);
  assert.equal(coHostUserIds([...ids, 11], [], []), null);
});
test("send user IDs only, never profile IDs, reject owner and unresolved selections", () => {
  const candidate = { bandMemberId: 7, bandMemberProfileId: 44 };
  assert.equal(coHostUserIds([7], [candidate], []), null);
  assert.deepEqual(coHostUserIds([7], [candidate], [{ id: 7, userId: 77 }]), [
    77,
  ]);
  assert.equal(
    coHostUserIds([7], [{ ...candidate, userId: 77, status: "OWNER" }], []),
    null
  );
  assert.deepEqual(coHostUserIds([], [], []), []);
});
test("use positive alternate duration if primary is zero", () => {
  assert.equal(replaySeconds({ durationSeconds: 0, durationSec: 12 }), 12);
  assert.equal(replaySeconds({ durationSeconds: 0 }), undefined);
});
const page = (liveId, nextCursor) => ({
  items: [{ liveId, durationSec: 30 }],
  pageInfo: { nextCursor, hasNext: true },
});
test("stop on matching later page and never refetch a repeated cursor", async () => {
  const calls = [];
  const load = async (cursor) => {
    calls.push(cursor);
    return page(cursor ?? 1, 2);
  };
  const found = await findReplayDurations([2, 3], load);
  assert.deepEqual(calls, [undefined, 2]);
  assert.deepEqual(
    found.map((item) => item.liveId),
    [2]
  );
  calls.length = 0;
  await findReplayDurations([1], load);
  assert.deepEqual(calls, [undefined]);
});
test("supplement is bounded and keeps previous matches after later failure", async () => {
  let count = 0;
  await findReplayDurations([8], async () => page(1, ++count));
  assert.equal(count, 3);
  const found = await findReplayDurations([1, 9], async (cursor) => {
    if (cursor) throw new Error("offline");
    return page(1, 2);
  });
  assert.equal(found.length, 1);
});
function api(client) {
  const source = readFileSync(
    require.resolve("../src/api/live/live.ts"),
    "utf8"
  );
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
    },
  });
  const exports = {};
  new Function("require", "exports", outputText)(
    (id) =>
      id === "axios"
        ? require(id)
        : id === "@/api/axiosInstance"
        ? { axiosInstance: client }
        : {},
    exports
  );
  return exports;
}
test("block and unblock supply live and user IDs, accept null success and reject failure", async () => {
  const calls = [];
  const record = async (...args) => {
    calls.push(args);
    return { data: { isSuccess: true, result: null } };
  };
  const { setLiveChatBlock } = api({ post: record, delete: record });
  await setLiveChatBlock(7, 22, true);
  await setLiveChatBlock(7, 22, false);
  const data = { liveId: 7, targetUserId: 22 };
  assert.deepEqual(calls, [
    ["/users/blocks", data],
    ["/users/blocks", { data }],
  ]);
  await assert.rejects(
    api({
      post: async () => ({ data: { isSuccess: false, message: "rejected" } }),
    }).setLiveChatBlock(7, 22, true),
    /rejected/
  );
});

test("match exact genre and normalize both ETC labels without narrowing the all filter", () => {
  const {
    matchesFilterOption,
  } = require("../src/features/session/sessionFilterRules.ts");
  assert.equal(matchesFilterOption("팝록", "팝"), false);
  assert.equal(matchesFilterOption("팝록", "팝록"), true);
  assert.equal(matchesFilterOption("etc", "etc."), true);
  assert.equal(matchesFilterOption("드럼", "전체"), true);
});
