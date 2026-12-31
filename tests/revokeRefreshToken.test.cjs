const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const vm = require('node:vm');
const ts = require('typescript');

function loadRevoke({ refreshToken = 'refresh-test-only', logoutError } = {}) {
  const source = readFileSync(
    path.join(__dirname, '..', 'src/shared/utils/revokeRefreshToken.ts'),
    'utf8',
  );
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS },
  });
  const calls = [];
  const warnings = [];
  const modules = {
    '@/api/auth/auth': {
      logout: async (body) => {
        calls.push(body);
        if (logoutError) throw logoutError;
        return null;
      },
    },
    '@/shared/utils/getSafeErrorSummary': { getSafeErrorSummary: () => 'summary' },
    '@/shared/utils/secureTokenStorage': {
      secureTokenStorage: { getRefreshToken: async () => refreshToken },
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
  return { run: module.exports.revokeRefreshToken, calls, warnings };
}

test('logout sends the stored refresh token to the server', async () => {
  const revoke = loadRevoke();
  await revoke.run();
  assert.deepEqual(revoke.calls.map((body) => ({ ...body })), [{ refreshToken: 'refresh-test-only' }]);
});

test('logout is skipped when there is no refresh token', async () => {
  const revoke = loadRevoke({ refreshToken: null });
  await revoke.run();
  assert.equal(revoke.calls.length, 0);
});

test('server logout failure never blocks local logout and hides details', async () => {
  const revoke = loadRevoke({ logoutError: new Error('token=secret') });
  await revoke.run();
  assert.equal(revoke.warnings.length, 1);
  assert.equal(JSON.stringify(revoke.warnings).includes('secret'), false);
});
