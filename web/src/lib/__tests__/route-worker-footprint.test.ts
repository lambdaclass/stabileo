import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const webRoot = fileURLToPath(new URL('../../../', import.meta.url));

async function measure(worker: boolean, options: {
  switches?: { research: boolean; tools: boolean };
  missing?: string[];
  env?: Record<string, string>;
  ceilings?: Record<string, number>;
} = {}) {
  const switches = options.switches ?? { research: true, tools: true };
  const manifest: Record<string, { file: string; name?: string }> = {
    'index.html': { file: 'index.html' },
    App: { name: 'App', file: 'app.js' },
    'src/components/research/load-page.ts': { file: 'research.js' },
    'src/components/tools/load-page.ts': { file: 'tools.js' },
    ...Object.fromEntries(['CalculatorTool', 'BatchTool', 'ModelTool', 'MohrTool', 'ToolViewer', 'MainBatchTool'].map(name => [
      `src/components/tools/${name}.svelte`, { file: `${name}.js` },
    ])),
  };
  for (const key of options.missing ?? []) delete manifest[key];
  const files: Record<string, string> = {
    'index.html': '<html></html>',
    'app.js': '',
    'research.js': '',
    'tools.js': '',
    'CalculatorTool.js': worker ? 'new Worker("/assets/solver-worker-fixture.js")' : '',
    'BatchTool.js': worker ? 'new Worker("/assets/solver-worker-fixture.js")' : '',
    'ModelTool.js': worker ? 'new Worker("/assets/solver-worker-fixture.js")' : '',
    'MohrTool.js': '',
    'ToolViewer.js': '"published calculator";',
    'MainBatchTool.js': '"published batch calculator";',
    'assets/solver-worker-fixture.js': 'import("/assets/worker-dependency.js");',
    'assets/worker-dependency.js': '"worker implementation";',
  };
  const artifact = mkdtempSync(join(webRoot, 'node_modules', '.route-fixture-'));
  try {
    const dist = join(artifact, 'dist');
    for (const [file, contents] of Object.entries(files)) {
      const path = join(dist, file);
      mkdirSync(dirname(path), { recursive: true });
      writeFileSync(path, contents);
    }
    mkdirSync(join(dist, '.vite'));
    writeFileSync(join(dist, '.vite/manifest.json'), JSON.stringify(manifest));
    const chunks = Object.keys(files).filter(file => file.endsWith('.js')).map(fileName => ({ fileName, modules: {} }));
    const define = Object.fromEntries(Object.entries(switches).map(([key, value]) => [`__PUBLIC_FEATURES__.${key}`, JSON.stringify(value)]));
    writeFileSync(join(artifact, 'chunks.json'), JSON.stringify({ chunks, define }));
    const routes = Object.fromEntries([
      '/en/', '/es/', '/pt/', '/app/basic', '/app/education', '/app/pro', '/en/research/', '/en/tools/',
      '/en/tools/simply-supported-beam/', '/en/tools/continuous-beam/', '/en/tools/beam-frame/', '/en/tools/mohr-2d/',
    ].map(route => [route, options.ceilings?.[route] ?? 10000]));
    const ceiling = join(artifact, 'ceiling.json');
    const report = join(artifact, 'report.md');
    writeFileSync(ceiling, JSON.stringify({ routes }));
    const result = spawnSync(process.execPath, [
      '--import', './scripts/read-route-artifact.mjs', 'scripts/check-research-route-size.mjs',
      '--ceiling', ceiling, '--report', report,
    ], { cwd: webRoot, env: { ...process.env, ...options.env, ROUTE_ARTIFACT: artifact }, encoding: 'utf8' });
    if (result.error) throw result.error;
    if (!existsSync(report)) throw new Error(result.stderr || `Route measurement exited with ${result.status}`);
    return { logs: result.stdout.trimEnd().split('\n'), files, exitCode: result.status };
  } finally {
    rmSync(artifact, { recursive: true, force: true });
  }
}

describe('route worker footprint', () => {
  it('known wrong result: #2099 — first-navigation tools count solver workers and their assets exactly once', async () => {
    const { logs, files } = await measure(true);
    for (const [route, detail] of [
      ['simply-supported-beam', 'CalculatorTool'], ['continuous-beam', 'BatchTool'], ['beam-frame', 'ModelTool'],
    ]) {
      const bytes = ['index.html', 'tools.js', `${detail}.js`, 'assets/solver-worker-fixture.js', 'assets/worker-dependency.js']
        .reduce((total, file) => total + Buffer.byteLength(files[file]), 0);
      expect(logs).toContain(`/en/tools/${route}/: ${bytes} bytes`);
    }
    expect(logs).toContain(`/en/tools/mohr-2d/: ${Buffer.byteLength(files['index.html'])} bytes`);
  });

  it('routes without a worker retain their measured footprint', async () => {
    const { logs, files } = await measure(false);
    const bytes = Buffer.byteLength(files['index.html']);
    for (const route of ['/en/', '/app/basic', '/en/research/', '/en/tools/simply-supported-beam/']) {
      expect(logs).toContain(`${route}: ${bytes} bytes`);
    }
  });
});

describe('route size build switches', () => {
  it.each([
    ['0', '0'], ['0', '1'], ['1', '0'],
  ])('known wrong result: #2099 — measure built routes and report disabled routes for research=%s tools=%s', async (research, tools) => {
    const missing = [
      ...(tools === '0' ? ['CalculatorTool', 'BatchTool', 'ModelTool', 'MohrTool'].map(name => `src/components/tools/${name}.svelte`) : []),
    ];
    const { logs, files } = await measure(false, {
      switches: { research: research === '1', tools: tools === '1' }, missing,
      env: { VITE_RESEARCH: research === '1' ? '0' : '1', VITE_TOOLS: tools === '1' ? '0' : '1' },
    });
    const bytes = Buffer.byteLength(files['index.html']);
    for (const route of ['/en/', '/es/', '/pt/', '/app/basic', '/app/education', '/app/pro']) {
      expect(logs).toContain(`${route}: ${bytes} bytes`);
    }
    for (const [route, key, value] of [
      ['/en/research/', '', '1'],
      ['/en/tools/', '', '1'],
      ['/en/tools/simply-supported-beam/', 'ToolViewer', '1'],
      ['/en/tools/continuous-beam/', 'MainBatchTool', '1'],
      ...['beam-frame/', 'mohr-2d/'].map(path => [`/en/tools/${path}`, '', tools]),
    ]) {
      const detailBytes = tools === '0' && key ? Buffer.byteLength(files[`${key}.js`]) : 0;
      expect(logs).toContain(value === '0' ? `${route}: skipped (tools=false)` : `${route}: ${bytes + detailBytes} bytes`);
      expect(logs.filter(line => line.startsWith(`${route}:`))).toHaveLength(1);
    }
  });

  it.each(['/en/research/', '/en/tools/', '/en/tools/simply-supported-beam/', '/en/tools/continuous-beam/'])(
    'known wrong result: #2099 — default published %s enforces its ceiling on both sides of the boundary', async route => {
      const options = { switches: { research: false, tools: false }, missing: ['CalculatorTool', 'BatchTool', 'ModelTool', 'MohrTool'].map(name => `src/components/tools/${name}.svelte`) };
      const { files } = await measure(false, options);
      const detail = route.includes('simply-supported-beam') ? 'ToolViewer.js' : route.includes('continuous-beam') ? 'MainBatchTool.js' : null;
      const bytes = Buffer.byteLength(files['index.html']) + (detail ? Buffer.byteLength(files[detail]) : 0);
      for (const headroom of [-1, 0, 1]) {
        const result = await measure(false, { ...options, ceilings: { [route]: bytes + headroom } });
        expect(result.logs).toContain(`${route}: ${bytes} bytes`);
        expect(result.exitCode).toBe(headroom < 0 ? 1 : 0);
        expect(result.logs.filter(line => line.includes('is over its ceiling'))).toEqual(headroom < 0 ? [`${route} is over its ceiling: ${bytes} > ${bytes - 1} bytes`] : []);
      }
    },
  );

  it.each([
    ['src/components/research/load-page.ts', 'src/components/research/load-page.ts'],
    ['src/components/tools/load-page.ts', 'src/components/tools/load-page.ts'],
    ['src/components/tools/ToolViewer.svelte', 'for ToolViewer.svelte'],
    ['src/components/tools/MainBatchTool.svelte', 'for MainBatchTool.svelte'],
  ])('known wrong result: #2099 — a default published feature with missing %s fails', async (missing, entry) => {
    await expect(measure(false, { switches: { research: false, tools: false }, missing: [missing] })).rejects.toThrow(`missing manifest entry ${entry}`);
  });

  it.each([
    ['src/components/research/load-page.ts', 'src/components/research/load-page.ts'],
    ['src/components/tools/load-page.ts', 'src/components/tools/load-page.ts'],
    ...['CalculatorTool', 'BatchTool', 'ModelTool', 'MohrTool'].map(name => [`src/components/tools/${name}.svelte`, name + '.svelte']),
  ])('an enabled feature with missing %s fails', async (missing, entry) => {
    await expect(measure(false, { missing: [missing] })).rejects.toThrow(`missing manifest entry ${missing.includes('load-page') ? '' : 'for '}${entry}`);
  });
});
