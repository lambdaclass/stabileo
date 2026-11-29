import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, test } from 'node:test';
import { createServer } from '../../../../web/node_modules/vite/dist/node/index.js';
import init, { recompute } from '../../../../web/public/research-wasm/fairclough-2026/gridshell_fairclough_2026.js';

const web = new URL('../../../../web/', import.meta.url);
await init({ module_or_path: readFileSync(new URL('public/research-wasm/fairclough-2026/gridshell_fairclough_2026_bg.wasm', web)) });
const server = await createServer({ root: web.pathname, configFile: false, server: { middlewareMode: true }, appType: 'custom' });
after(() => server.close());
const { assessLayout, validateLayout, paperRow } = await server.ssrLoadModule('/src/components/research/fairclough2026/model.ts');

test('recovery at the requested weight checks both elevations and the section areas', () => {
  for (const weight of [0.5, 1.66, 1.85, 2.2]) {
    const layout = JSON.parse(recompute(weight));
    assert.equal(validateLayout(layout, weight), layout);
    const moved = structuredClone(layout);
    moved.nodes[4][2] += 1;
    assert.throws(() => validateLayout(moved, weight), /endpoint/);
    layout.curves[0][16][3] *= 2;
    assert.throws(() => validateLayout(layout, weight), /area/);
  }
});

test('a paper disagreement retains the solved volume and a failed comparison', () => {
  const weight = 1.85;
  const layout = JSON.parse(recompute(weight));
  const row = paperRow(weight);
  const original = row.reference;
  try {
    row.reference = layout.volume + 2 * row.tolerance;
    const assessed = assessLayout(layout, weight);
    assert.equal(assessed.layout, layout);
    assert.equal(assessed.comparison.computed, layout.volume);
    assert.equal(assessed.comparison.passed, false);
  } finally {
    row.reference = original;
  }
});

test('omitted weight solves the paper case and invalid explicit weights are refused', () => {
  assert.equal(recompute(), recompute(1.65));
  for (const weight of [NaN, Infinity, -Infinity, 0, -1, 2.5]) {
    assert.throws(() => recompute(weight), /outside/);
  }
});

for (const weight of [1.66, 1.85]) {
  for (const [name, mutate] of Object.entries({
    volume: layout => { layout.volume *= 2; },
    'active member curve': layout => { layout.curves.pop(); },
    endpoint: layout => { layout.curves[1] = layout.curves[0]; },
    'Invalid five-node layout': layout => { layout.curves[0][16][3] = -1; },
    elevation: layout => { layout.curves[0][16][2] += 0.5; },
    plan: layout => { layout.curves[0][16][1] += 0.5; },
    equilibrium: layout => {
      const edge = layout.forces.findIndex(force => force[0] > 1e-5);
      layout.forces[edge] = [0, 0, 0];
      layout.curves.shift();
    },
  })) {
    test(`the ${weight} result rejects altered ${name}`, () => {
      const layout = JSON.parse(recompute(weight));
      assert.equal(validateLayout(layout, weight), layout);
      mutate(layout);
      assert.throws(() => validateLayout(layout, weight), new RegExp(name));
    });
  }
}

test('inactive center forces cannot be hidden by the section cutoff', () => {
  const weight = 1.66;
  const layout = JSON.parse(recompute(weight));
  const active = layout.edges.map((edge, i) => edge[1] === 4 ? i : -1).filter(i => i >= 0);
  const angle = weight * Math.SQRT1_2;
  const slope = Math.cos(angle) / (1 + Math.sin(angle));
  const thrust = 0.5 / slope;
  const qa = thrust / slope;
  const theta = Math.atan(qa / thrust);
  layout.curves = [];
  for (const [i, index] of active.entries()) {
    layout.forces[index] = i % 2 === 0 ? [thrust, qa, -0.5] : [0, 0, 0];
    if (i % 2 === 0) {
      const [x, y] = layout.nodes[layout.edges[index][0]];
      layout.curves.push(Array.from({ length: 33 }, (_, j) => {
        const t = j / 32, cosine = Math.cos(theta - angle * t);
        return [x * (1 - t), y * (1 - t), Math.log(cosine / Math.cos(theta)) / weight, thrust / cosine];
      }));
    }
  }
  layout.volume = 2 * (qa - 0.5) / weight;
  layout.nodes[4][2] = layout.curves[0][32][2];
  assert.equal(validateLayout(layout, weight), layout);
  layout.forces[active[1]][2] = 1;
  assert.throws(() => validateLayout(layout, weight));
});

test('a redundant catenary between fixed supports cannot certify the optimum', () => {
  const weight = 1.66;
  const layout = JSON.parse(recompute(weight));
  const [start, end] = layout.edges[0].map(i => layout.nodes[i]);
  const length = Math.hypot(end[0] - start[0], end[1] - start[1]);
  const angle = weight * length / 2;
  const thrust = 1;
  const endForce = thrust * Math.tan(angle);
  layout.forces[0] = [thrust, endForce, endForce];
  layout.volume += 2 * endForce / weight;
  layout.curves.unshift(Array.from({ length: 33 }, (_, i) => {
    const t = i / 32;
    const cosine = Math.cos(angle - weight * length * t);
    return [start[0] + t * (end[0] - start[0]), start[1] + t * (end[1] - start[1]),
      Math.log(cosine / Math.cos(angle)) / weight, thrust / cosine];
  }));
  assert.throws(() => validateLayout(layout, weight), /optimal volume/);
});

test.skip('known wrong result: #2505 — recompute refuses the low-weight member that misses the apex', () => {
  assert.throws(() => recompute(0.02), /endpoint/);
  assert.ok(validateLayout(JSON.parse(recompute(0.5)), 0.5));
});
