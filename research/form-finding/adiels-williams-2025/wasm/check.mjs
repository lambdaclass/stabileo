import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
const [dir] = process.argv.slice(2);
const glue = await import(pathToFileURL(join(dir, 'form.js')).href);
glue.initSync({ module: readFileSync(join(dir, 'form_bg.wasm')) });
const validation = JSON.parse(readFileSync(new URL('../VALIDATION.json', import.meta.url)));
for (const kind of ['principal', 'asymptotic', 'rhombi', 'cable-net', 'hanging-shell']) {
  const t = performance.now();
  const sim = new glue.Simulation(JSON.stringify({ kind, ...(kind === 'rhombi' ? { rhombusCos: 0.4 } : {}), ...(kind === 'cable-net' ? { edgeTension: 0.25 } : {}), ...(kind === 'hanging-shell' ? { b: 400, randomStart: false } : {}) }));
  while (!sim.step(500));
  assert.ok(sim.converged(), kind);
  const fields = JSON.parse(sim.fields());
  console.log(`${kind}: ${sim.iterations()} iterations, residual ${sim.residual().toExponential(2)}, ${((performance.now() - t) / 1000).toFixed(2)} s, twist rms ${fields.summary.twist.rms.toFixed(4)}`);
  const engine = JSON.parse(sim.engine_model(30));
  assert.ok(engine.loads.length > 0 && engine.loads.every((l) => l.data.fz < 0), `${kind}: the Stabileo model carries no surface load`);
  if (kind === 'principal') assert.ok(Math.abs(fields.summary.twist.rms - validation.observations.fig15_default_grid.twist.rms) < 1e-6);
  sim.free();
}
assert.throws(() => new glue.Simulation(JSON.stringify({ kind: 'principal', a: Number.NaN })));
assert.throws(() => new glue.Simulation(JSON.stringify({ kind: 'principal', stepSize: 9 })));
console.log('Adiels-Williams WASM: five cases converge and open in Stabileo loaded; invalid input refused');
