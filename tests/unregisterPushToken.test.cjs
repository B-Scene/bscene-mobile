const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const vm = require('node:vm');
const ts = require('typescript');

function loadUnregister({ granted, deleteError, tokenDelayMs = 0 }) {
  const source = readFileSync(
    path.join(__dirname, '..', 'src/shared/utils/unregisterPushToken.ts'),
    'utf8',
  );
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS },
  });
  const deleted = [];
  const warnings = [];
  const modules = {
    '@/api/notification': {
      deletePushToken: async (body) => {
        if (deleteError) throw deleteError;
        deleted.push(body);
      },
    },
    '@/shared/utils/pushNotifications': {
      getGrantedPushToken: () =>
        new Promise((resolve) =>
          setTimeout(
            () => resolve(granted ? { token: 'fcm-token-test-only', platform: 'IOS' } : null),
            tokenDelayMs,
          ),
        ),
    },
  };
  const module = { exports: {} };
  vm.runInNewContext(outputText, {
    exports: module.exports,
    require: (name) => {
      assert.ok(name in modules, `Unexpected import: ${name}`);
      return modules[name];
    },
    console: { warn: (...args) => warnings.push(args) },
    setTimeout,
    clearTimeout,
  });
  return { run: module.exports.unregisterPushToken, deleted, warnings };
}

test('logout deletes this device token from the server', async () => {
  const subject = loadUnregister({ granted: true });
  await subject.run();
  assert.deepEqual(subject.deleted.map((body) => ({ ...body })), [{ token: 'fcm-token-test-only' }]);
});

test('logout without push permission sends nothing', async () => {
  const subject = loadUnregister({ granted: false });
  await subject.run();
  assert.equal(subject.deleted.length, 0);
});

test('a failed delete never blocks logout', async () => {
  const subject = loadUnregister({ granted: true, deleteError: new Error('offline') });
  await subject.run();
  assert.equal(subject.warnings.length, 1);
});

test('a token that arrives after the timeout is not deleted later', async () => {
  const subject = loadUnregister({ granted: true, tokenDelayMs: 3200 });
  const started = Date.now();
  await subject.run();
  assert.ok(Date.now() - started < 3150, 'logout waited past the timeout');
  await new Promise((resolve) => setTimeout(resolve, 300));
  assert.equal(subject.deleted.length, 0);
});
