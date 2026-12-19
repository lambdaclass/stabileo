/**
 * The test harness itself is a gate.
 *
 * The suite once reported every assertion passing and still exited 1:
 *
 *     [vitest-worker]: Timeout calling "onTaskUpdate"
 *
 * `onTaskUpdate` is the worker → coordinator RPC. It times out when the COORDINATOR is not
 * scheduled in time to answer, not when a test is slow — and the coordinator is also the
 * Vite transformer every worker depends on. The cause was measured, not guessed: a test
 * that shells out to two real `vite build`s ran inside the general worker pool, where a
 * parallel rollup job does not occupy one worker slot, it occupies the machine.
 *
 * The fix is structural — a bounded parallel pass plus a serial production-build pass, both
 * run by `scripts/test-all.mjs`. This file exists so the structure cannot quietly rot back:
 *
 *   · a new build-spawning test must be declared, not left to land in the general pool;
 *   · the split may not become a way to DROP a test file;
 *   · nobody may "fix" a future timeout by raising it, retrying, or muting worker errors.
 *
 * That last point is the one worth a gate. Every one of those three turns a real signal
 * off, and each is a one-line edit that looks like a fix and reads green.
 */

import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { resolve, dirname, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { sharedSwitchOnUnitFiles, switchOnUnitFiles } from '../../../../scripts/switch-on-unit.mjs';
import { CORPUS } from '../../results-snapshot/corpus';

const WEB_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../../..');
const CONFIG = readFileSync(resolve(WEB_ROOT, 'vite.config.ts'), 'utf8');
const RUNNER = readFileSync(resolve(WEB_ROOT, 'scripts/test-all.mjs'), 'utf8');
const PKG = JSON.parse(readFileSync(resolve(WEB_ROOT, 'package.json'), 'utf8'));

/** Read a `const NAME = [ ... ]` string array out of the config source. */
function configArray(name: string): string[] {
  const m = CONFIG.match(new RegExp(`const ${name}\\s*=\\s*\\[([^\\]]*)\\]`));
  if (!m) throw new Error(`vite.config.ts no longer declares ${name}`);
  return [...m[1].matchAll(/['"]([^'"]+)['"]/g)].map((x) => x[1]);
}

const PRODUCTION_BUILD_TESTS = configArray('PRODUCTION_BUILD_TESTS');
const NOT_VITEST = configArray('NOT_VITEST');
/** The results snapshot gate's directory (#716): its own pass, `results`. */
const RESULTS_SNAPSHOT_TESTS = configArray('RESULTS_SNAPSHOT_TESTS');
const inResultsPass = (f: string) => RESULTS_SNAPSHOT_TESTS.some((g) => f.startsWith(g.replace(/\*\*$/, '')));

/** Every Vitest file in the tree, as a repo-relative path with forward slashes. */
function allTestFiles(dir = resolve(WEB_ROOT, 'src')): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = resolve(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === 'node_modules') continue;
      out.push(...allTestFiles(full));
    } else if (/\.(test|spec)\.ts$/.test(entry.name)) {
      out.push(relative(WEB_ROOT, full).split('\\').join('/'));
    }
  }
  return out;
}

/**
 * Markers for "this test starts another process".
 *
 * Deliberately about SPAWNING, not about the word "build": a test that merely imports a
 * builder is cheap, and a test that shells out is not, whatever it is called.
 */
const SPAWN_MARKERS = [
  /from ['"]node:child_process['"]/,
  /require\(['"]child_process['"]\)/,
  /\bexecFileSync\s*\(/,
  /\bspawnSync\s*\(/,
  /\bexecSync\s*\(/,
  /\bviteBuild\s*\(/,
];

describe('Vitest harness architecture', () => {
  const files = allTestFiles();

  it('every declared production-build test exists', () => {
    expect(PRODUCTION_BUILD_TESTS.length).toBeGreaterThan(0);
    for (const p of PRODUCTION_BUILD_TESTS) {
      expect(existsSync(resolve(WEB_ROOT, p)), `${p} is declared but absent`).toBe(true);
    }
  });

  it('no test spawns a process without being declared a build test', () => {
    const undeclared: string[] = [];
    for (const f of files) {
      if (PRODUCTION_BUILD_TESTS.includes(f)) continue;
      const src = readFileSync(resolve(WEB_ROOT, f), 'utf8');
      if (SPAWN_MARKERS.some((m) => m.test(src))) undeclared.push(f);
    }
    // A spawning test inside the general pool is the exact defect this architecture exists
    // to prevent, so the failure message says what to do about it.
    expect(undeclared, 'add these to PRODUCTION_BUILD_TESTS in vite.config.ts, '
      + 'or stop them spawning processes').toEqual([]);
  });

  it('the unit pass excludes only files covered by another runner or profile', () => {
    const unitExclude = CONFIG.match(/name: 'unit',[\s\S]*?exclude: \[([\s\S]*?)\]/);
    expect(unitExclude, "the 'unit' project no longer declares an exclude list").not.toBeNull();
    const spread = [...unitExclude![1].matchAll(/\.\.\.(\w+)/g)].map((m) => m[1]).sort();
    expect(spread).toEqual(['EXCLUDED_SWITCH_ON_UNIT_TESTS', 'NOT_VITEST', 'PRODUCTION_BUILD_TESTS', 'RESULTS_SNAPSHOT_TESTS']);
    expect([...unitExclude![1].matchAll(/['"]([^'"]+)['"]/g)].map((m) => m[1])).toEqual([]);
  });

  it('the unit pass runs on threads, which is what fixed the RPC timeout', () => {
    // Measured, not preferred: `forks` failed 2/2 contended runs with
    // `Timeout calling "onTaskUpdate"` while all 216 files passed, and `threads` passed the
    // same load. Reverting this line reinstates the defect, so it is a gate.
    const unit = CONFIG.match(/name: 'unit',([\s\S]*?)\n\s{8}\}/);
    expect(unit).not.toBeNull();
    expect(unit![1]).toMatch(/pool: 'threads'/);
  });

  it('the switch-on pass covers opt-in files and the declared shared cases', () => {
    const unit = CONFIG.match(/name: 'unit',([\s\S]*?)\n\s{8}\}/);
    expect(unit).not.toBeNull();
    expect(CONFIG).toContain("const EXCLUDED_SWITCH_ON_UNIT_TESTS = process.env.STABILEO_UNIT_PROFILE === 'production' ? switchOnUnitFiles : []");
    expect([...unit![1].matchAll(/\binclude: (\w+)/g)].map(match => match[1])).toEqual(['INCLUDED_SWITCH_ON_UNIT_TESTS']);
    expect(CONFIG).toContain('const INCLUDED_SWITCH_ON_UNIT_TESTS = [...switchOnUnitFiles, ...sharedSwitchOnUnitFiles]');
    expect(unit![1]).toContain("process.env.STABILEO_UNIT_PROFILE === 'test' ? { include: INCLUDED_SWITCH_ON_UNIT_TESTS } : {}");
    expect(sharedSwitchOnUnitFiles.filter(file => file.endsWith('.switch-on.test.ts') || switchOnUnitFiles.includes(file))).toEqual([]);
    for (const file of [...switchOnUnitFiles, ...sharedSwitchOnUnitFiles].filter(file => !file.includes('*'))) {
      expect(files).toContain(file);
      expect(PRODUCTION_BUILD_TESTS).not.toContain(file);
      expect(inResultsPass(file)).toBe(false);
    }
  });

  it('the build pass runs the build tests, serially, and only them', () => {
    const build = CONFIG.match(/name: 'build',([\s\S]*?)\n\s{8}\}/);
    expect(build).not.toBeNull();
    expect(build![1]).toMatch(/include: PRODUCTION_BUILD_TESTS/);
    expect(build![1]).toMatch(/poolOptions: \{ forks: \{ singleFork: true \} \}/);
  });

  it('no project sets an option Vitest only honours at the root', () => {
    const projects = CONFIG.slice(CONFIG.indexOf('projects: ['));
    const code = projects.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
    for (const rootOnly of ['fileParallelism', 'maxWorkers', 'minWorkers']) {
      expect(code, `${rootOnly} inside a project is silently ignored`).not.toMatch(new RegExp(`\\b${rootOnly}:`));
    }
  });

  it('the build pass gives a spawned process more than the default 5 s', () => {
    const build = CONFIG.match(/name: 'build',([\s\S]*?)\n\s{8}\}/);
    const timeout = build![1].match(/testTimeout: ([\d_]+)/);
    expect(timeout, 'the build project needs a testTimeout').not.toBeNull();
    expect(Number(timeout![1].replace(/_/g, ''))).toBeGreaterThanOrEqual(60_000);
  });

  it('the results pass includes the snapshot directory', () => {
    const results = CONFIG.match(/name: 'results',([\s\S]*?)\n\s{8}\}/);
    expect(results).not.toBeNull();
    expect(results![1]).toMatch(/include: RESULTS_SNAPSHOT_TESTS/);
    expect(RESULTS_SNAPSHOT_TESTS).toEqual(['src/lib/results-snapshot/__tests__/**']);
  });

  it('the results pass runs the results snapshot tests, and only them', () => {
    // Exactly one entry point per corpus group, beside the coverage, examples-equivalence, governing-envelope, negative and
    // self-check tests: a group whose file went missing would leave its cases unrun (`results-snapshot/coverage.ts`).
    const groups = [...new Set(CORPUS.map((c) => c.group))].sort();
    expect(files.filter(inResultsPass).map((f) => f.split('/').pop()).sort()).toEqual([
      'applicability-context.test.ts', 'coverage.test.ts', 'examples-equivalence.test.ts', 'frozen-engine.test.ts', 'governing-envelope.test.ts', 'negative.test.ts', 'self-checks-preserve-snapshots.test.ts',
      'gallery-isolation-2099.test.ts',
      ...groups.map((g) => `snapshot-${g}.test.ts`),
    ].sort());
  });

  it('frozen exclusion policy checks run in the unit pass (#1946)', () => {
    const file = 'src/lib/results-snapshot/frozen-exclusions.test.ts';
    expect(files).toContain(file);
    expect(inResultsPass(file)).toBe(false);
    expect(PRODUCTION_BUILD_TESTS).not.toContain(file);
  });

  it('the project-scale timing budgets run outside the parallel unit pool', () => {
    expect(PRODUCTION_BUILD_TESTS).toContain('src/lib/engine/__tests__/scale-budget.test.ts');
  });

  it('`npm test` runs ALL THREE passes and propagates any failure', () => {
    expect(PKG.scripts.test).toBe('node scripts/test-all.mjs');
    const projects = [...RUNNER.matchAll(/project: '(\w+)'/g)].map((m) => m[1]);
    expect(projects).toEqual(['unit', 'build', 'results']);
    // Every pass runs before the verdict, so one broken pass cannot hide another.
    expect(RUNNER).toMatch(/process\.exit\(1\)/);
    expect(RUNNER).toMatch(/results\.filter\(\(r\) => r\.code !== 0\)/);
  });

  it('the RPC timeout is not raised, and worker errors are not muted', () => {
    // Comment-stripped, because the comments legitimately NAME `onTaskUpdate` and the
    // forbidden thing is configuring it, not explaining it. Checking the raw source would
    // make the documentation of the fix fail the gate that protects the fix.
    const code = CONFIG
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/(^|[^:])\/\/.*$/gm, '$1');
    // Each of these is a one-line edit that turns a real signal off and reads green.
    for (const forbidden of [
      /teardownTimeout/, /dangerouslyIgnoreUnhandledErrors/, /retry\s*:/, /bail\s*:/,
      /VITEST_WORKER_TIMEOUT/, /onTaskUpdate/,
    ]) {
      expect(code, `vite.config.ts must not configure ${forbidden}`)
        .not.toMatch(forbidden);
    }
    expect(RUNNER).not.toMatch(/--retry/);
    // The runner must not re-run a failed pass to obtain exit code zero.
    expect(RUNNER).not.toMatch(/for \(let attempt/);
  });

  it('the passes together still account for every test file', () => {
    // 4 421 assertions ran before this architecture existed and 4 421 must run after it.
    // The arithmetic that proves it: nothing is excluded except the declared build tests,
    // and those are exactly what the build pass includes.
    const inBuildPass = files.filter((f) => PRODUCTION_BUILD_TESTS.includes(f));
    const inResults = files.filter(inResultsPass);
    const inUnitPass = files.filter((f) => !PRODUCTION_BUILD_TESTS.includes(f) && !inResultsPass(f));
    expect(inBuildPass.sort()).toEqual([...PRODUCTION_BUILD_TESTS].sort());
    expect(inUnitPass.length + inBuildPass.length + inResults.length).toBe(files.length);
    expect(inUnitPass.length).toBeGreaterThan(200);
  });

  it('Playwright specs stay out of Vitest', () => {
    expect(NOT_VITEST).toContain('e2e/**');
  });

  it('node:test suites stay out of Vitest, which would fail them as files with no test', () => {
    const glob = (g: string) => new RegExp(`^${g.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*\*\//g, '\u0000').replace(/\*\*/g, '.*').replace(/\*/g, '[^/]*').replace(/\u0000/g, '(?:.*/)?')}$`);
    const excluded = NOT_VITEST.map(glob);
    const nodeTests: string[] = [];
    const walk = (dir: string) => {
      for (const entry of readdirSync(dir, { withFileTypes: true })) {
        if (['node_modules', 'dist', '.stryker-tmp'].includes(entry.name)) continue;
        const full = resolve(dir, entry.name);
        if (entry.isDirectory()) walk(full);
        else if (entry.name.endsWith('.test.mjs') && /from ['"]node:test['"]/.test(readFileSync(full, 'utf8'))) nodeTests.push(relative(WEB_ROOT, full).split('\\').join('/'));
      }
    };
    walk(WEB_ROOT);
    expect(nodeTests).toContain('mcp/supervisor.test.mjs');
    expect(nodeTests.filter((f) => !excluded.some((r) => r.test(f)))).toEqual([]);
  });

  it('no entry point runs the suite as one pool, bypassing the split', () => {
    // `npx vitest run` with no `--project` runs BOTH projects in ONE run, sharing one
    // pool — which puts the production build back alongside the general tests and
    // reinstates the defect through a side door. The Makefile did exactly that.
    //
    // Checked across the files that actually invoke the suite, so a green `npm test` does
    // not hide a red `make test-web`.
    const REPO = resolve(WEB_ROOT, '..');
    const entryPoints = ['Makefile', '.github/workflows/ci.yml', 'README.md'];
    for (const rel of entryPoints) {
      const p = resolve(REPO, rel);
      if (!existsSync(p)) continue;
      const src = readFileSync(p, 'utf8');
      const bad = src.split('\n').filter((line) =>
        /\bvitest\b/.test(line)
        && /\brun\b/.test(line)
        && !/--project/.test(line));
      expect(bad, `${rel} runs Vitest as a single pool; use \`npm test\``).toEqual([]);
    }
  });
});

describe('the application build has one heap limit', () => {
  const heap = /^(NODE_OPTIONS=--max-old-space-size=\d+) /.exec(PKG.scripts.typecheck)?.[1];

  it('build:only carries the heap the typecheck already uses', () => {
    expect(heap).toBeDefined();
    expect(PKG.scripts['build:only']).toBe(`${heap} vite build`);
    expect(PKG.scripts.build).toBe('npm run build:only && npm run build:finish');
  });

  it('no build test starts vite build on its own', () => {
    const direct = allTestFiles().filter((f) => /['"]vite['"],\s*['"]build['"]/.test(readFileSync(resolve(WEB_ROOT, f), 'utf8')));
    expect(direct, 'call viteBuild from shared-build.ts').toEqual([]);
    expect(readFileSync(resolve(WEB_ROOT, 'src/lib/utils/__tests__/shared-build.ts'), 'utf8')).toContain("['run', 'build:only', '--',");
  });

  it('the Makefile builds the application through build:only or build', () => {
    const makefile = readFileSync(resolve(WEB_ROOT, '../Makefile'), 'utf8');
    expect(makefile.split('\n').filter((line) => /\bvite build\b/.test(line))).toEqual([]);
  });
});
