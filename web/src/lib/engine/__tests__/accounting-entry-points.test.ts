import { readdirSync, readFileSync } from 'node:fs';
import { relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, it } from 'vitest';

const root = fileURLToPath(new URL('../../../', import.meta.url));

function applicationSources(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
    const path = `${directory}/${entry.name}`;
    if (entry.isDirectory()) return ['wasm', '__tests__'].includes(entry.name) ? [] : applicationSources(path);
    return /\.(?:svelte|ts)$/.test(entry.name) && !/\.(?:spec|test)\.ts$/.test(entry.name) ? [path] : [];
  });
}

it('keeps WASM structural entry points and raw load conversion in the audited call sites', () => {
  const callers = new Set<string>();
  const bindings = new Set<string>();
  const converters = new Set<string>();
  for (const path of applicationSources(root)) {
    const source = readFileSync(path, 'utf8');
    const file = relative(root, path);
    const imports = source.matchAll(/\bimport\s+(\{[^}]*\}|\*\s+as\s+\w+)\s+from\s+['"][^'"]*\/wasm-solver['"]/g);
    for (const [, statement] of imports) {
      for (const entry of statement!.replace(/^\{|\}$/g, '').split(',')) {
        const name = entry.trim().split(/\s+as\s+/)[0]!;
        if (/^(?:solve\w*|certify(?:Linear|Buckling)\w*|prepareLoadSession\w*|\*)$/.test(name)) callers.add(`${file} ${name}`);
      }
    }
    if (/import\([^)]*['"][^'"]*\/wasm-solver['"]/.test(source)) callers.add(`${file} dynamic`);
    if (/\b(?:wasm\.solve_\w+|import\([^)]*['"][^'"]*\/dedaliano_engine\.js['"])/.test(source)) bindings.add(file);
    if (/\bbuildSolverLoads3D\(/.test(source)) converters.add(file);
  }
  expect([...callers].sort()).toEqual([
    'App.svelte dynamic',
    'components/diagram-game/game-model.ts solve',
    'components/edu/edu-pdelta.ts solvePDelta',
    'components/examples/run.worker.ts *',
    'components/pro/ProAdvancedTab.svelte solveBuckling3D',
    'components/pro/ProAdvancedTab.svelte solveCorotational3D',
    'components/pro/ProAdvancedTab.svelte solveHarmonic3DAsync',
    'components/pro/ProAdvancedTab.svelte solveModal3D',
    'components/pro/ProAdvancedTab.svelte solvePDelta3D',
    'components/pro/ProAdvancedTab.svelte solvePlastic3D',
    'components/pro/ProStagedPanel.svelte solveStaged3D',
    'components/pro/dynamics/TimeHistoryPanel.svelte solveTimeHistory3D',
    'components/research/bathe2000/case.ts dynamic',
    'components/research/batheDvorkin1985/case.ts dynamic',
    'components/research/batheDvorkin1986/case.ts dynamic',
    'components/research/batoz1980/case.ts dynamic',
    'components/research/bazantZhou2002/case.ts dynamic',
    'components/research/billah1991/modes.worker.ts dynamic',
    'components/research/bucalem1993/case.ts dynamic',
    'components/research/burland2003/case.ts dynamic',
    'components/research/calladine1978/case.ts dynamic',
    'components/research/chapelle1998/case.ts dynamic',
    'components/research/courant1943/case.ts dynamic',
    'components/research/cqc1981/benchmark.ts dynamic',
    'components/research/cross1932/case.ts dynamic',
    'components/research/dadeppo1975/solver.worker.ts solveArcLength',
    'components/research/derKiureghian1981/benchmark.ts dynamic',
    'components/research/derKiureghianNeuenhofer1992/MsrsPage.svelte dynamic',
    'components/research/derKiureghianNeuenhofer1992/benchmark.ts dynamic',
    'components/research/fajfar2000/case.ts dynamic',
    'components/research/ferrari2025/run.worker.ts solveArcLength',
    'components/research/ferrari2025/run.worker.ts solveBuckling',
    'components/research/hrennikoff1941/case.ts dynamic',
    'components/research/igusaDerKiureghian1985/benchmark.ts dynamic',
    'components/research/irvine1974/case.ts dynamic',
    'components/research/jakobsen1994/case.ts dynamic',
    'components/research/kane2014/case.ts dynamic',
    'components/research/lee1968/solve.worker.ts solveArcLength',
    'components/research/macneal1985/cases.ts dynamic',
    'components/research/mander1988/case.ts dynamic',
    'components/research/marshall1982/case.ts dynamic',
    'components/research/mattiasson1981/cases.ts dynamic',
    'components/research/maxwell1864/case.ts dynamic',
    'components/research/menunDerKiureghian/benchmark.ts dynamic',
    'components/research/menunDerKiureghian2000b/case.ts dynamic',
    'components/research/navier1823/solve.worker.ts solve3D',
    'components/research/newmark1959/benchmark.ts dynamic',
    'components/research/ormondroyd1928/case.ts dynamic',
    'components/research/park2019/case.ts dynamic',
    'components/research/plastic-collapse/case.ts dynamic',
    'components/research/pozziDerKiureghian2015/benchmark.ts dynamic',
    'components/research/riksCrisfield/arc.worker.ts solveArcLength',
    'components/research/schek1974/case.ts dynamic',
    'components/research/seed1988/case.ts dynamic',
    'components/research/shell1985/cases.ts dynamic',
    'components/research/strogatz2005/case.ts dynamic',
    'components/research/timoshenko1921/case.ts dynamic',
    'components/research/turner1956/case.ts dynamic',
    'components/research/wangDerKiureghian2014/benchmark.ts dynamic',
    'components/research/westergaard1933/case.ts dynamic',
    'components/research/zheng2014/case.ts dynamic',
    'components/research/zienkiewiczZhu1987/case.ts dynamic',
    'components/toolbar/ToolbarAdvanced.svelte solvePDelta3D',
    'components/tools/MainBatchTool.svelte dynamic',
    'components/tools/MainToolsPage.svelte dynamic',
    'components/tools/batch-solve.ts prepareLoadSession2D',
    'components/tools/batch-solve.ts solve',
    'components/tools/batch-solve.ts solveModal',
    'components/tools/solve.ts solve',
    'components/tools/solve.ts solveBuckling',
    'components/tools/studio/kit/engine.svelte.ts dynamic',
    'lib/actions/second-order.ts solveBuckling3D',
    'lib/bridge/analysis.ts solveMultiCase3D',
    'lib/engine/direct-analysis.ts solvePDelta3D',
    'lib/engine/dynamics/course/sdof-engine.ts solveHarmonic2D',
    'lib/engine/dynamics/course/sdof-engine.ts solveModal',
    'lib/engine/dynamics/course/sdof-engine.ts solveTimeHistory2D',
    'lib/engine/eigen-mesh.ts solveBuckling3D',
    'lib/engine/eigen-mesh.ts solveModal',
    'lib/engine/eigen-mesh.ts solveModal3D',
    'lib/engine/influence-service.ts prepareLoadSession2D',
    'lib/engine/influence-service.ts solve',
    'lib/engine/influence/analysis.ts solve',
    'lib/engine/influence/envelope-along.ts solve',
    'lib/engine/influence/maxwell.ts solve',
    'lib/engine/influence/unit-sweep.ts solve',
    'lib/engine/member-behaviour.ts solve3D',
    'lib/engine/member-behaviour.ts solveCable3D',
    'lib/engine/member-behaviour.ts solveSSI3D',
    'lib/engine/moving-loads-3d.ts prepareLoadSession3D',
    'lib/engine/moving-loads.ts prepareLoadSession2D',
    'lib/engine/plastic-collapse.ts solve',
    'lib/engine/repeated-solve-3d.ts prepareLoadSession3D',
    'lib/engine/repeated-solve-3d.ts solve3D',
    'lib/engine/second-order/run-buckling.ts solveBuckling',
    'lib/engine/second-order/run-pdelta.ts solveBuckling',
    'lib/engine/second-order/run-pdelta.ts solvePDelta',
    'lib/engine/solver-service.ts solve',
    'lib/engine/solver-service.ts solve3D',
    'lib/engine/solver-service.ts solveMultiCase2D',
    'lib/engine/solver-service.ts solveMultiCase3D',
    'lib/engine/solver-service.ts solvePDelta3D',
    'lib/engine/solver-service.ts solvePDelta3DAsync',
    'lib/engine/solver-worker.ts dynamic',
    'lib/engine/solver-worker.ts solvePDelta3DWire',
    'lib/engine/steps/influence-doc.ts solve',
    'lib/engine/steps/influence-figs.ts solve',
    'lib/engine/steps/methods/dynamics.ts solveModal',
    'lib/engine/steps/reference.ts *',
    'lib/engine/steps/second-order-buckling.ts solveBuckling',
    'lib/engine/steps/second-order-pdelta.ts solvePDelta',
    'lib/interop/second-opinion/run.ts solveModal3D',
    'lib/mcp/tools-analysis.ts solveBuckling3D',
    'lib/mcp/tools-analysis.ts solveModal3D',
    'lib/mcp/tools-analysis.ts solvePDelta3D',
    'lib/results-snapshot/capture.ts solveBuckling3D',
    'lib/results-snapshot/capture.ts solveModal3D',
    'lib/results-snapshot/capture.ts solvePDelta3D',
    'lib/results-snapshot/capture.ts solveSpectral3D',
    'lib/store/certificate.svelte.ts certifyLinearWire',
    'lib/store/seismic-modes.ts solveModal3D',
    'lib/store/spectral-cases.ts solve3D',
    'lib/store/spectral-cases.ts solveModal3D',
    'lib/store/spectral-cases.ts solveMultiCase3D',
  ]);
  expect([...bindings].sort()).toEqual([
    'components/research/bathe2000/case.ts',
    'components/research/batheDvorkin1986/case.ts',
    'components/research/bazantZhou2002/case.ts',
    'components/research/billah1991/modes.worker.ts',
    'components/research/bucalem1993/case.ts',
    'components/research/burland2003/case.ts',
    'components/research/chapelle1998/case.ts',
    'components/research/cross1932/case.ts',
    'components/research/fajfar2000/case.ts',
    'components/research/irvine1974/case.ts',
    'components/research/jakobsen1994/case.ts',
    'components/research/kane2014/case.ts',
    'components/research/mander1988/case.ts',
    'components/research/marshall1982/case.ts',
    'components/research/ormondroyd1928/case.ts',
    'components/research/park2019/case.ts',
    'components/research/schek1974/case.ts',
    'components/research/seed1988/case.ts',
    'components/research/strogatz2005/case.ts',
    'components/research/westergaard1933/case.ts',
    'components/research/zheng2014/case.ts',
    'components/research/zienkiewiczZhu1987/case.ts',
    'lib/engine/nonlinear-worker-session.ts',
    'lib/engine/solver-worker.ts',
    'lib/engine/wasm-solver.ts',
  ]);
  expect([...converters].sort()).toEqual([
    'lib/engine/dynamics/mass-source-model.ts',
    'lib/engine/solver-service.ts',
    'lib/store/materialize-space.ts',
  ]);
  const service = readFileSync(`${root}/lib/engine/solver-service.ts`, 'utf8');
  expect(service).toMatch(/function buildSolverLoads2D[\s\S]*?accountLoads2D\(/);
  const checked3D = service.match(/function checkedSolverLoads3D\([\s\S]*?\n\}/)?.[0];
  expect(checked3D).toMatch(/\bloadAccounting3D\(/);
  expect(checked3D).toMatch(/\baccounting\.verify\(/);
  expect(service).toMatch(/function caseSolverLoads3D[\s\S]*?checkedSolverLoads3D\(/);
  const pdelta = service.match(/function\* pdeltaCombinationSteps\([\s\S]*?\n\}/)?.[0];
  expect(pdelta).toMatch(/const caseLoads = caseSolverLoads3D\(/);
  expect(pdelta).toMatch(/comboSolverLoads3D\(combo, caseLoads\)/);
  const worker = readFileSync(`${root}/lib/engine/solver-worker.ts`, 'utf8');
  expect(worker).toMatch(/solvePDelta3DWire\(msg\.input, maxIter, tolerance, solve_pdelta_3d\)/);
});
