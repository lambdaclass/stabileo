import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import * as engine from '../src/lib/wasm/dedaliano_engine.js';

engine.initSync({ module: readFileSync(new URL('../src/lib/wasm/dedaliano_engine_bg.wasm', import.meta.url)) });

for (const entry of ['solve_modal_3d', 'certify_modal_3d']) {
  test.skip(`known wrong result: #1927 — ${entry} reports both straight members attached to the arch`, () => {
    const input = JSON.parse(readFileSync(new URL('../../engine/tests/fixtures/modal-arch-370.json', import.meta.url), 'utf8'));
    const model = input.solver;
    const member = model.elements[1];
    delete model.elements[1];
    for (const [id, y] of [[10, -2], [11, 2]]) {
      model.nodes[id] = { ...model.nodes[5], id, y };
      model.elements[id] = { ...member, id, nodeI: 5, nodeJ: id };
    }
    const section = model.sections[1];
    section.iy = section.iz = section.a * 0.12 ** 2;
    const out = JSON.parse(engine[entry](JSON.stringify(input), 2));
    const findings = (out.results ?? out).structuredDiagnostics.filter(d => d.phase === 'NL-DYNAMIC-GAPS' && d.elementKind === 'frame');
    assert.deepEqual(findings.flatMap(d => d.elementIds), [10, 11]);
  });
}
