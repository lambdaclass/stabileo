// node --test scripts/billing-sandbox/secrets.test.mjs
// secrets.sh sourced from bash and from zsh against a stand-in for `security` on PATH: the real
// Keychain is never read.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, chmodSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const SECRETS = join(here, 'secrets.sh');
const CHECK = join(here, 'secrets-check.sh');
const NAMES = ['PADDLE_API_KEY', 'PADDLE_CLIENT_TOKEN', 'PADDLE_WEBHOOK_SECRET', 'PADDLE_NOTIFICATION_SETTING_ID'];
const VALID = {
  PADDLE_API_KEY: 'pdl_sdbx_apikey_fictitious0001',
  PADDLE_CLIENT_TOKEN: 'test_fictitious0002',
  PADDLE_WEBHOOK_SECRET: 'pdl_ntfset_fictitious0003',
  PADDLE_NOTIFICATION_SETTING_ID: 'ntfset_fictitious0004',
};
const MANAGED = [...NAMES, 'PADDLE_ENVIRONMENT', 'BILLING_PROVIDER', 'STABILEO_SANDBOX_READY'];
const SHELLS = ['/bin/bash', '/bin/zsh'].filter(existsSync);

function fakeKeychain(values) {
  const dir = mkdtempSync(join(tmpdir(), 'fake-security-'));
  const store = join(dir, 'store');
  writeFileSync(store, Object.entries(values).map(([k, v]) => `${k}=${v}`).join('\n') + '\n');
  writeFileSync(
    join(dir, 'security'),
    `#!/bin/sh\nwhile [ $# -gt 0 ]; do [ "$1" = "-a" ] && name="$2"; shift; done\nline=$(grep "^$name=" "${store}") || exit 44\nprintf '%s' "\${line#*=}"\n`,
  );
  chmodSync(join(dir, 'security'), 0o755);
  return { dir, done: () => rmSync(dir, { recursive: true, force: true }) };
}

function run(shell, values, script) {
  const fake = fakeKeychain(values);
  const env = { PATH: `${fake.dir}:/usr/bin:/bin`, HOME: fake.dir, PADDLE_API_KEY: 'stale-from-before', BILLING_PROVIDER: 'simulated' };
  const out = spawnSync(shell, ['-c', script.replaceAll('SECRETS', SECRETS)], { env, encoding: 'utf8' });
  fake.done();
  return out;
}

const report = `for n in ${MANAGED.join(' ')}; do eval "v=\\\${$n-}"; if [ -n "$v" ]; then echo "SET $n"; else echo "UNSET $n"; fi; done`;
const setOf = (stdout) => stdout.split('\n').filter((l) => l.startsWith('SET ')).map((l) => l.slice(4)).sort();

for (const shell of SHELLS) {
  const name = shell.split('/').pop();

  test(`${name}: four valid credentials load together, stale values replaced, nothing printed`, () => {
    const out = run(shell, VALID, `. SECRETS; echo "rc=$?"; ${report}; [ "$PADDLE_API_KEY" = "${VALID.PADDLE_API_KEY}" ] && echo SAME`);
    assert.match(out.stdout, /rc=0/);
    assert.deepEqual(setOf(out.stdout), [...MANAGED].sort());
    assert.match(out.stdout, /SAME/);
    for (const v of Object.values(VALID)) {
      assert.ok(!out.stdout.replace(/SAME/, '').includes(v) && !out.stderr.includes(v), 'a value was printed');
    }
  });

  test(`${name}: one missing loads none and clears what an earlier run left`, () => {
    const partial = { ...VALID };
    delete partial.PADDLE_WEBHOOK_SECRET;
    const out = run(shell, partial, `. SECRETS; echo "rc=$?"; ${report}`);
    assert.match(out.stdout, /rc=1/);
    assert.deepEqual(setOf(out.stdout), []);
    assert.match(out.stderr, /missing: PADDLE_WEBHOOK_SECRET/);
  });

  test(`${name}: a live key is refused and nothing loads`, () => {
    const out = run(shell, { ...VALID, PADDLE_API_KEY: 'pdl_live_apikey_fictitious' }, `. SECRETS; echo "rc=$?"; ${report}`);
    assert.match(out.stdout, /rc=1/);
    assert.deepEqual(setOf(out.stdout), []);
    assert.match(out.stderr, /refused: PADDLE_API_KEY/);
    assert.ok(!out.stderr.includes('pdl_live_apikey_fictitious'));
  });

  test(`${name}: loading twice keeps four, and a failed second load leaves none`, () => {
    const partial = { ...VALID };
    delete partial.PADDLE_CLIENT_TOKEN;
    const fake = fakeKeychain(partial);
    const store = join(fake.dir, 'store');
    const script = `. ${SECRETS}; . ${SECRETS}; echo "twice=$?"; ${report}; printf 'PADDLE_API_KEY=${VALID.PADDLE_API_KEY}\\n' > ${store}; . ${SECRETS}; echo "third=$?"; ${report}`;
    writeFileSync(store, Object.entries(VALID).map(([k, v]) => `${k}=${v}`).join('\n') + '\n');
    const out = spawnSync(shell, ['-c', script], { env: { PATH: `${fake.dir}:/usr/bin:/bin`, HOME: fake.dir }, encoding: 'utf8' });
    fake.done();
    const [first, second] = out.stdout.split(/third=/);
    assert.match(first, /twice=0/);
    assert.deepEqual(setOf(first), [...MANAGED].sort());
    assert.match(second, /^1/);
    assert.deepEqual(setOf(second), []);
  });

  test(`${name}: no helper function or variable of the script is left in the shell`, () => {
    const out = run(shell, VALID, `. SECRETS; typeset -f _stabileo_sandbox_load >/dev/null 2>&1 && echo LEFT_FN; [ -n "\${_stabileo_sandbox_vars-}" ] && echo LEFT_VAR; echo end`);
    assert.doesNotMatch(out.stdout, /LEFT_/);
  });
}

test('the presence check says present, missing or wrong kind, never a value, and exports nothing', () => {
  const values = { ...VALID, PADDLE_CLIENT_TOKEN: 'live_fictitious' };
  delete values.PADDLE_WEBHOOK_SECRET;
  const fake = fakeKeychain(values);
  const out = spawnSync('/bin/bash', [CHECK], { env: { PATH: `${fake.dir}:/usr/bin:/bin`, HOME: fake.dir }, encoding: 'utf8' });
  fake.done();
  assert.equal(out.status, 1);
  assert.match(out.stdout, /present\s+PADDLE_API_KEY/);
  assert.match(out.stdout, /wrong kind\s+PADDLE_CLIENT_TOKEN/);
  assert.match(out.stdout, /missing\s+PADDLE_WEBHOOK_SECRET/);
  assert.match(out.stdout, /present\s+PADDLE_NOTIFICATION_SETTING_ID/);
  for (const v of [...Object.values(VALID), 'live_fictitious']) assert.ok(!out.stdout.includes(v));
});

test('the presence check passes when all four are there', () => {
  const fake = fakeKeychain(VALID);
  const out = spawnSync('/bin/bash', [CHECK], { env: { PATH: `${fake.dir}:/usr/bin:/bin`, HOME: fake.dir }, encoding: 'utf8' });
  fake.done();
  assert.equal(out.status, 0);
  assert.match(out.stdout, /all four present/);
});
