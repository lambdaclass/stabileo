import { describe, it, expect } from 'vitest';
import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

/**
 * The typecheck gate must not be able to pass without having typechecked.
 *
 * `scripts/typecheck.mjs` ran `npx tsc`. In a worktree with no `node_modules` — a fresh
 * `git worktree add`, a clean CI image, any clone before `npm ci` — `npx` cannot find a local
 * tsc, prints "This is not the tsc command you are looking for" and exits ZERO. So
 * `execFileSync` did not throw, the script read an empty output as an empty diagnostic list, and
 * the gate printed:
 *
 *     typecheck: 0 errors reported, baseline 490
 *     typecheck: no new type errors
 *
 * A green gate that compiled nothing. It hid a real TS2554 in `floor-design-wiring.test.ts` for
 * as long as it was in place, and it would hide the next one.
 *
 * These run the real script, because the defect was in its behaviour and not in its text.
 */
const WEB = resolve(new URL('../../../..', import.meta.url).pathname);
const SCRIPT = resolve(WEB, 'scripts/typecheck.mjs');

/** Run the gate and return its exit code and combined output. */
function runGate(env: Record<string, string>, script = SCRIPT): { code: number; out: string } {
  try {
    const out = execFileSync(process.execPath, [script], {
      cwd: WEB, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'],
      env: { ...process.env, ...env },
    });
    return { code: 0, out };
  } catch (err) {
    const e = err as { status?: number; stdout?: string; stderr?: string };
    return { code: e.status ?? -1, out: `${e.stdout ?? ''}${e.stderr ?? ''}` };
  }
}

describe('the typecheck gate cannot report a false green', () => {
  it('fails loudly when the TypeScript compiler is absent', () => {
    const { code, out } = runGate({ STABILEO_TYPECHECK_TSC: '/nonexistent/tsc' });
    expect(code).toBe(2);
    expect(out).toMatch(/no TypeScript compiler/);
    expect(out).toMatch(/npm ci/);
    // The exact sentence that must never appear on this path.
    expect(out).not.toMatch(/no new type errors/);
    expect(out).not.toMatch(/0 errors reported/);
  });

  it('resolves the compiler inside the project instead of through the npx shim', () => {
    // `npx` is what exits zero on a missing binary. The gate must not depend on it.
    const src = readFileSync(SCRIPT, 'utf8');
    expect(src).not.toMatch(/execFileSync\(\s*'npx'/);
    expect(src).toContain("join(webRoot, 'node_modules', 'typescript', 'bin', 'tsc')");
  });

  it('refuses to read a tsc crash as an empty diagnostic list', () => {
    // A non-zero exit with nothing the parser recognises is tsc failing, not tsc finding
    // nothing — an unreadable tsconfig, a bad flag, an out-of-memory kill.
    const src = readFileSync(SCRIPT, 'utf8');
    expect(src).toContain('crashed && errors.length === 0');
    expect(src).toMatch(/reported no parseable diagnostics/);
  });

  it('gives the compiler an 8 GB heap, since the default 4 GB runs out on the full app', () => {
    const dir = mkdtempSync(join(tmpdir(), 'typecheck-heap-'));
    try {
      const fake = join(dir, 'tsc.mjs');
      const report = join(dir, 'heap');
      writeFileSync(fake, `import { getHeapStatistics } from 'node:v8';\nimport { writeFileSync } from 'node:fs';\nwriteFileSync(${JSON.stringify(report)}, String(getHeapStatistics().heap_size_limit));\n`);
      runGate({ STABILEO_TYPECHECK_TSC: fake });
      expect(Number(readFileSync(report, 'utf8'))).toBeGreaterThanOrEqual(8192 * 1024 * 1024);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe('compiler completion during the baseline check', () => {
  const entry = { file: 'src/example.ts', code: 'TS2322', message: 'Fixture diagnostic.', count: 1 };
  const { file, code, message } = entry;
  const diagnostic = JSON.stringify(`${file}(1,1): error ${code}: ${message}\n`);

  function runCompiler(termination: string) {
    const dir = mkdtempSync(resolve(WEB, 'node_modules/.typecheck-test-'));
    try {
      const compiler = resolve(dir, 'tsc.cjs');
      writeFileSync(compiler, `require('fs').writeSync(1, ${diagnostic});\n${termination}`);
      const scripts = resolve(dir, 'scripts');
      mkdirSync(scripts);
      const script = resolve(scripts, 'typecheck.mjs');
      cpSync(SCRIPT, script);
      cpSync(resolve(WEB, 'scripts/typecheck-projects'), resolve(scripts, 'typecheck-projects'), { recursive: true });
      writeFileSync(resolve(scripts, 'typecheck-baseline.json'), JSON.stringify({ total: 1, entries: [entry] }));
      return runGate({ STABILEO_TYPECHECK_TSC: compiler }, script);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }

  it('accepts a completed check reporting an allowed diagnostic', () => {
    expect(runCompiler('process.exit(2)').code).toBe(0);
  });

  it.each([
    ['compiler exception', "throw new Error('internal compiler failure')"],
    ['compiler terminated by a signal', "process.kill(process.pid, 'SIGTERM')"],
    ['project-wide error', "console.log('error TS5083: Cannot read file tsconfig.json'); process.exit(2)"],
  ])('rejects a %s after an allowed diagnostic', (_, termination) => {
    const { code, out } = runCompiler(termination);
    expect(code).toBe(2);
    expect(out).not.toMatch(/no new type errors/);
  });
});
