import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, basename, join } from 'node:path';
import * as engine from '../../web/src/lib/wasm/dedaliano_engine.js';

engine.initSync({ module: readFileSync(new URL('../../web/src/lib/wasm/dedaliano_engine_bg.wasm', import.meta.url)) });
const prefix = process.argv[2];
const findings = result => (result.structuredDiagnostics ?? []).filter(d => d.phase?.startsWith('LIN-SECOND-ORDER'));
for (const outcome of ['bounded', 'over']) {
  const models = JSON.parse(readFileSync(prefix + '-' + outcome + '.json', 'utf8'));
  for (const [index, model] of models.entries()) {
    const dim = index + 2;
    const single = engine[`solve_${dim}d`](model);
    assert.deepEqual(findings(single).map(d => [d.phase, d.elementIds]), outcome === 'bounded' ? [] : [['LIN-SECOND-ORDER', [1, 2]]]);
    delete model.supports[3];
    const loads = [{ type: 'nodal', data: { nodeId: 3, fx: 0, fy: 0, fz: -10, mx: 0, my: 0, mz: 0 } }];
    const multi = engine[`solve_multi_case_${dim}d`]({
      solver: model, loadCases: [{ name: 'A', loads }], combinations: [{ name: 'C', factors: { A: 1 } }],
    });
    assert.equal(multi.caseResults.length, 1);
    assert.equal(multi.combinationResults.length, 1);
    for (const entry of [...multi.caseResults, ...multi.combinationResults]) {
      assert.ok(findings(entry.results).some(d => d.phase === 'LIN-SECOND-ORDER-UNBOUNDED'), dim + 'D ' + entry.name);
    }
  }
}
for (const [p, phase] of [[200, null], [270, 'LIN-SECOND-ORDER-NEAR'], [450, 'LIN-SECOND-ORDER']]) {
  const models = JSON.parse(readFileSync(prefix + '-roller-' + p + '.json', 'utf8'));
  for (const [index, solver] of models.entries()) {
    const dim = index + 2;
    const result = engine[`solve_multi_case_${dim}d`]({
      solver, loadCases: [{ name: 'A', loads: solver.loads }], combinations: [{ name: 'C', factors: { A: 1 } }],
    });
    for (const entry of [result.caseResults[0], result.combinationResults[0]]) {
      assert.deepEqual(findings(entry.results).map(d => d.phase), phase ? [phase] : []);
    }
  }
}
const separated = JSON.parse(readFileSync(prefix + '-partial.json', 'utf8'));
const [beamLoad, trussLoad] = separated.loads;
const mixed = engine.solve_multi_case_2d({
  solver: { ...separated, loads: [] },
  loadCases: [{ name: 'beam', loads: [beamLoad] }, { name: 'truss', loads: [trussLoad] }],
  combinations: [
    { name: 'both', factors: { beam: 1, truss: 1 } },
    { name: 'reversed', factors: { beam: -1 } },
    { name: 'beam only', factors: { beam: 1 } },
  ],
});
const bound = result => result.resultSummary.secondOrderPhysicalBound;
assert.ok(bound(mixed.caseResults[0].results) > 0);
assert.equal(bound(mixed.combinationResults[2].results), bound(mixed.caseResults[0].results));
for (const result of [engine.solve_2d(separated), mixed.combinationResults[0].results]) {
  assert.ok(findings(result).some(d => d.phase === 'LIN-SECOND-ORDER-UNBOUNDED'));
  assert.equal(bound(result), undefined);
}
const reversed = mixed.combinationResults[1].results;
assert.deepEqual(reversed.elementForces.map(f => [f.elementId, f.nStart, f.nEnd]),
  reversed.elementForces.map(f => f.elementId === 4 ? [4, -beamLoad.data.fx, -beamLoad.data.fx] : [f.elementId, 0, 0]));
assert.ok(!findings(reversed).some(d => d.phase === 'LIN-SECOND-ORDER-UNBOUNDED'));
for (const fraction of [0.74, 0.76]) {
  for (const flexible of [false, true]) {
    const models = JSON.parse(readFileSync(prefix + '-shear-' + fraction + '-' + flexible + '.json', 'utf8'));
    const expected = flexible && fraction > 0.75 ? 'LIN-SECOND-ORDER' : 'LIN-SECOND-ORDER-NEAR';
    for (const [i, solver] of models.entries()) {
      const dim = i + 2;
      const direct = engine[`solve_${dim}d`](solver);
      const multi = engine[`solve_multi_case_${dim}d`]({
        solver, loadCases: [{ name: 'A', loads: solver.loads }], combinations: [{ name: 'C', factors: { A: 1 } }],
      });
      for (const result of [direct, multi.caseResults[0].results, multi.combinationResults[0].results]) {
        assert.deepEqual(findings(result), findings(multi.caseResults[0].results));
        assert.deepEqual(findings(result).map(d => [d.phase, d.elementIds]), [[expected, [1, 2]]]);
      }
    }
  }
}

for (const kind of ['unloaded-shear', 'spring-chord']) {
  const models = JSON.parse(readFileSync(prefix + '-' + kind + '.json', 'utf8'));
  for (const [i, solver] of models.entries()) {
    const dim = i + 2;
    const direct = engine[`solve_${dim}d`](solver);
    const multi = engine[`solve_multi_case_${dim}d`]({
      solver, loadCases: [{ name: 'A', loads: solver.loads }], combinations: [{ name: 'C', factors: { A: 1 } }],
    });
    for (const result of [direct, multi.caseResults[0].results, multi.combinationResults[0].results]) {
      if (kind === 'unloaded-shear') {
        assert.deepEqual(findings(result), findings(multi.caseResults[0].results));
        assert.deepEqual(findings(result).map(d => [d.phase, d.elementIds]), [['LIN-SECOND-ORDER', [1, 2]]]);
      } else if (dim === 3) {
        assert.deepEqual(findings(result).map(d => d.phase), ['LIN-SECOND-ORDER-UNBOUNDED']);
      } else {
        assert.ok(findings(result).some(d => d.phase === 'LIN-SECOND-ORDER'));
        assert.ok(Math.abs(result.resultSummary.secondOrderRatio - 0.5) < 1e-9);
      }
    }
  }
}

const memberFiles = readdirSync(dirname(prefix)).filter(f => f.startsWith(basename(prefix) + '-member-'));
assert.equal(memberFiles.length, 18);
for (const file of memberFiles) {
  const { solver, dimension, ratio, expected } = JSON.parse(readFileSync(join(dirname(prefix), file), 'utf8'));
  const direct = engine[`solve_${dimension}d`](solver);
  const multi = engine[`solve_multi_case_${dimension}d`]({
    solver, loadCases: [{ name: 'A', loads: solver.loads }], combinations: [{ name: 'C', factors: { A: 1 } }],
  });
  for (const result of [direct, multi.caseResults[0].results, multi.combinationResults[0].results]) {
    assert.ok(Math.abs(result.resultSummary.secondOrderRatio - ratio) <= 1e-12 * ratio, file);
    assert.deepEqual(findings(result).map(d => [d.phase, d.elementIds]), expected, file);
  }
}
