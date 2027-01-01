// The evidence on the engine compares what each commit holds. The compiler is a stand-in whose
// "binary" is the sources it is given and the commit it is told to record.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { chmodSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const here = import.meta.dirname;

test('two commits differ outside the recorded commit exactly when their engines do', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'engine-evidence-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const repo = join(dir, 'repo');
  mkdirSync(join(repo, 'engine/src'), { recursive: true });
  const git = (...a) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.invalid', '-c', 'commit.gpgsign=false', '-c', 'init.defaultBranch=main', ...a], { cwd: repo, encoding: 'utf8' }).trim();
  const commit = (file, text) => { writeFileSync(join(repo, file), text); git('add', '-A'); git('commit', '-q', '-m', file); return git('rev-parse', 'HEAD'); };
  git('init', '-q');
  const first = commit('engine/src/lib.rs', 'one');
  const changed = commit('engine/src/lib.rs', 'two');
  const same = commit('README.md', 'words');
  const compiler = join(dir, 'compiler.sh');
  writeFileSync(compiler, '#!/usr/bin/env bash\nmkdir -p "$5"; { cat src/lib.rs; echo "$STABILEO_GIT_COMMIT"; } > "$5/dedaliano_engine_bg.wasm"\n');
  chmodSync(compiler, 0o755);
  const build = (c) => { execFileSync('bash', [join(here, 'engine-evidence.sh'), c, join(dir, c)], { cwd: repo, env: { ...process.env, WASM_PACK: compiler, EVIDENCE_TARGET: join(dir, 'target') } }); return join(dir, c, 'pkg/dedaliano_engine_bg.wasm'); };
  const [a, b, c] = [first, changed, same].map(build);
  const outside = (x, cx, y, cy) => JSON.parse(spawnSync(process.execPath, [join(here, 'engine-diff.mjs'), x, cx, y, cy], { encoding: 'utf8' }).stdout).outside_the_recorded_commit;
  assert.ok(outside(a, first, b, changed) > 0);
  assert.equal(outside(b, changed, c, same), 0);
  assert.equal(git('worktree', 'list').split('\n').length, 1);
});
