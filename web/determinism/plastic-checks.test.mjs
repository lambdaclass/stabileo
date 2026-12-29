import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import * as wasm from '../src/lib/wasm/dedaliano_engine.js';
import { loadFixtures, wasmDir } from './node-run.mjs';
import { plain } from './cases.mjs';
import { requirementProblems } from './checks.mjs';

wasm.initSync({ module: readFileSync(resolve(wasmDir, 'dedaliano_engine_bg.wasm')) });
const fixtures = loadFixtures();
const cases = ['plastic-2d-portal', 'plastic-2d-continuous'].map(id => ({
  name: id + '/certify_plastic_2d',
  text: 'OK',
  value: plain(wasm.certify_plastic_2d(JSON.stringify(fixtures[id]))),
}));

for (const row of cases) {
  const other = cases.filter(r => r !== row);
  const problems = rows => requirementProblems(rows).filter(p => p.includes(row.name.split('/')[0]) && p.includes('certify_plastic_2d'));
  test('accepts the released solver result for ' + row.name, () => {
    assert.deepEqual(problems(cases), []);
  });
  for (const mutation of ['missing case', 'missing results', 'outside bounds', 'below lower', 'uncertified', 'mismatched solver', 'inverted bounds', 'jointly wrong factor', 'false containment', 'nonzero deviation']) {
    test('known wrong result: #758 ' + row.name + ' ' + mutation, () => {
      const copy = structuredClone(row);
      const { results, certificate } = copy.value;
      if (mutation === 'jointly wrong factor') results.collapseFactor = certificate.solverCollapseFactor = certificate.lambdaLower = certificate.lambdaUpper = 1;
      if (mutation === 'false containment') certificate.solverWithinBounds = false;
      if (mutation === 'nonzero deviation') certificate.solverDeviation = Number.EPSILON;
      if (mutation === 'missing results') delete copy.value.results;
      if (mutation === 'uncertified') certificate.certified = false;
      if (mutation === 'below lower') results.collapseFactor = certificate.solverCollapseFactor = certificate.lambdaLower / 2;
      if (mutation === 'outside bounds') results.collapseFactor = certificate.solverCollapseFactor = certificate.lambdaUpper * 2;
      if (mutation === 'mismatched solver') certificate.solverCollapseFactor = results.collapseFactor / 2;
      if (mutation === 'inverted bounds') certificate.lambdaLower = certificate.lambdaUpper * 2;
      assert.ok(problems(mutation === 'missing case' ? other : [...other, copy]).length);
    });
  }
}

for (const dimension of ['2d', '3d']) {
  for (const strength of ['member', 'loaded override', 'unloaded override']) {
    test('known wrong result: #2658 direct ' + dimension + ' plastic certificate with ' + strength, () => {
      const spatial = dimension === '3d';
      const input = structuredClone(fixtures[spatial ? 'plastic-3d-cantilever' : 'plastic-2d-portal']);
      const s = input.solver;
      s.nodes = Object.fromEntries([0, -4, 4].map((x, i) => [i + 1, { ...s.nodes[1], id: i + 1, x }]));
      s.elements = Object.fromEntries([1, 2].map(id => [id, { ...s.elements[1], id, nodeI: 1, nodeJ: id + 1, materialId: id }]));
      s.supports = { 1: s.supports[1] };
      s.materials[2] = { ...s.materials[1], id: 2 };
      s.loads = [{ type: 'nodal', data: { ...s.loads.at(-1).data, nodeId: 3, fx: 0, ...(spatial ? { fy: 0 } : {}), fz: -10 } }];
      input.materials = { 1: { fy: 355 }, 2: { fy: 235 } };
      const b = 0.25, h = 0.5;
      Object.assign(input.sections[1], { materialId: 1, b, h });
      if (strength !== 'member') {
        s.sections = { 11: { ...s.sections[1], id: 11 }, 22: { ...s.sections[1], id: 22 } };
        input.sections = { 11: { ...input.sections[1] }, 22: { ...input.sections[1] } };
        s.elements[1].sectionId = 11;
        s.elements[2].sectionId = 22;
      }
      const mp = strength === 'loaded override' ? 100 : 235 * 1000 * b * h ** 2 / 4;
      input.mpOverrides = strength === 'member' ? null : { [strength === 'loaded override' ? 22 : 11]: spatial ? [100, 100] : 100 };
      const wire = JSON.stringify(input);
      const out = plain(wasm['certify_plastic_' + dimension](wire));
      const exact = mp / 40;
      assert.equal(out.certificate.certified, true);
      assert.ok(out.certificate.lambdaLower <= exact && exact <= out.certificate.lambdaUpper);
      assert.ok(Math.abs(out.results.collapseFactor - exact) <= 1e-9 * exact);
      if (spatial) {
        assert.ok(Math.abs(plain(wasm.solve_plastic_3d(wire)).collapseFactor - exact) <= 1e-9 * exact);
        const bundle = plain(wasm.export_plastic_bundle_3d(wire));
        for (const rational of [bundle.static.lambda, bundle.kinematic.lambda]) {
          const [numerator, denominator = 1] = rational.split('/').map(Number);
          assert.equal(numerator / denominator, exact);
        }
      } else {
        for (const entry of ['solve_plastic_2d', 'export_plastic_bundle_2d']) {
          assert.throws(() => wasm[entry](wire), /PL-2D-INVARIANCE/);
        }
      }
    });
  }
}

const axialCases = JSON.parse(readFileSync(new URL('../../engine/tests/fixtures/plastic-review-1927.json', import.meta.url)));
for (const [name, factor] of [['parallel', 10], ['series', 8], ['partial', 1], ['restrained', Math.SQRT2], ['diagonalPair', Math.SQRT2], ['stationRange', 10]]) {
  test('known wrong result: #758 certified axial limit for ' + name, () => {
    const r = plain(wasm.plastic_limit_2d(JSON.stringify(axialCases[name])));
    assert.equal(r.confirmation.kind, 'exact');
    assert.equal(r.lambdaUpper, factor);
    assert.equal(r.lambda, factor === Math.SQRT2 ? Math.SQRT2 - Number.EPSILON : factor);
  });
}

test('an unloaded span preserves the parallel truss limit', () => {
  const wire = structuredClone(axialCases.parallel);
  wire.solver.loads.push({ type: 'axialDistributed', data: { elementId: 1, qI: 0, qJ: 0 } });
  const result = plain(wasm.plastic_limit_2d(JSON.stringify(wire)));
  assert.deepEqual([result.confirmation.kind, result.lambda, result.lambdaUpper], ['exact', 10, 10]);
});

for (const row of cases) {
  test('known wrong result: #758 ' + row.name + ' rejects consistent metadata outside its enclosure', () => {
    const copy = structuredClone(row);
    const c = copy.value.certificate;
    const factor = c.lambdaUpper * (1 + 5e-10);
    copy.value.results.collapseFactor = c.solverCollapseFactor = factor;
    assert.ok(requirementProblems([copy]).some(p => p.startsWith(row.name + ':')));
  });
}

for (const [dim, fixture] of [['2d', 'plastic-2d-portal'], ['3d', 'plastic-3d-cantilever']]) {
  test('known wrong result: #1927 missing plastic material ' + dim, () => {
    const input = structuredClone(fixtures[fixture]);
    input.solver.elements[1].materialId = 2;
    input.solver.materials[2] = { ...input.solver.materials[1], id: 2 };
    delete input.mpOverrides;
    for (const op of ['certify_plastic_', 'solve_plastic_', 'export_plastic_bundle_']) {
      const expected = dim === '2d'
        ? (op === 'certify_plastic_' ? /element 1: section 1 has no plastic section data/ : /PL-2D-INVARIANCE/)
        : /element 1 \(section 1\) lacks a finite, positive plastic moment/;
      assert.throws(() => wasm[op + dim](JSON.stringify(input)), expected);
    }
  });
}

test('known wrong result: #1927 a uniform axial span reaches the restrained irrational member end', () => {
  const input = structuredClone(axialCases.stationRange);
  const load = input.solver.loads[0].data;
  load.a = 1;
  const solve = () => plain(wasm.plastic_limit_2d(JSON.stringify(input)));
  for (const sign of [-1, 1]) {
    load.qI = load.qJ = sign * Math.abs(load.qI);
    delete load.b;
    const omitted = solve();
    assert.equal(omitted.confirmation.kind, 'exact');
    load.b = Math.sqrt(18);
    assert.deepEqual(solve(), omitted);
    const scale = 2n ** 52n;
    for (const [factor, lower] of [[omitted.lambda, true], [omitted.lambdaUpper, false]]) {
      const expected = 10 / (Math.sqrt(18) - 1);
      assert.ok(Math.abs(factor - expected) <= expected * Number.EPSILON);
      const f = BigInt(factor * Number(scale));
      const squared = (f + 10n * scale) ** 2n;
      assert.ok(lower ? squared >= 18n * f ** 2n : squared <= 18n * f ** 2n);
    }
    load.b = 5;
    assert.throws(solve);
  }
});

for (const scenario of ['cancelled loads', 'axial before bending', 'fixed interior peak', 'zero nodal load']) {
  test('known wrong result: #1927 planar limit with ' + scenario, () => {
    const span = (a, b, q) => ({ type: 'axialDistributed', data: { elementId: 1, a, b, qI: q, qJ: q } });
    const input = structuredClone(scenario === 'fixed interior peak' ? axialCases.stationRange : axialCases.width);
    const solve = () => plain(wasm.plastic_limit_2d(JSON.stringify(input)));
    if (scenario === 'cancelled loads') {
      input.solver.nodes[2].z = 1;
      input.solver.loads.push(span(0.25, 0.75, 1), span(0.25, 0.75, -1));
      input.mp[1] = 2;
      input.np[1] = 0.4999998;
      assert.equal(solve().lambda, 1);
    } else if (scenario === 'axial before bending') {
      input.mp[1] = 1.0000004;
      input.np[1] = 0.9999996;
      const r = solve();
      assert.equal(r.lambda, input.np[1]);
      assert.equal(r.motion, undefined);
    } else if (scenario === 'fixed interior peak') {
      input.solver.loads = [span(0, 1, 10), span(1, undefined, -1)];
      const r = solve();
      assert.deepEqual([r.lambda, r.lambdaUpper], [10, 10]);
    } else {
      input.solver.loads = [span(0, undefined, 1)];
      const reference = solve();
      input.solver.loads.push({ type: 'nodal', data: { nodeId: 2, fx: 0, fz: 0, my: 0 } });
      assert.deepEqual(solve(), reference);
    }
  });
}
