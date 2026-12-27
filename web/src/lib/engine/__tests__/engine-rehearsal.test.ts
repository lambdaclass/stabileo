import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { cantileverWire, rehearse } from '../engine-rehearsal';

/** V8's `--wasm-wrapper-tiering-budget`: the calls after which it compiles the bridge of an import. */
const BUDGET = 1000;
const binary = readFileSync(new URL('../../wasm/dedaliano_engine_bg.wasm', import.meta.url));

/** The signature of each function the engine imports, read off its type and import sections: the bridges are shared by signature. */
function importSignatures(b: Uint8Array): Map<string, string> {
  let at = 8;
  const u32 = () => { let v = 0, s = 0, x; do { x = b[at++]!; v |= (x & 127) << s; s += 7; } while (x & 128); return v >>> 0; };
  const text = () => { const n = u32(); at += n; return new TextDecoder().decode(b.subarray(at - n, at)); };
  const limits = () => { const flags = b[at++]!; u32(); if (flags & 1) u32(); };
  const types: string[] = [], out = new Map<string, string>();
  while (at < b.length) {
    const id = b[at++]!, end = u32() + at;
    if (id === 1) for (let n = u32(); n > 0; n--) {
      if (b[at++] !== 0x60) throw new Error('a type that is not a function');
      const list = () => Array.from({ length: u32() }, () => b[at++]!).join(',');
      types.push(`${list()}>${list()}`);
    }
    if (id === 2) for (let n = u32(); n > 0; n--) {
      text();
      const name = text(), kind = b[at++];
      if (kind === 0) out.set(name, types[u32()]!);
      else if (kind === 1) { at++; limits(); }
      else if (kind === 2) limits();
      else at += 2;
    }
    at = end;
    if (id >= 2 && id !== 13) break;
  }
  return out;
}

type Engine = typeof import('../../wasm/dedaliano_engine.js');
/** The most calls one import of each signature gets while `work` runs, on an engine of its own whose imports are counted. */
async function calls(work: (engine: Engine) => void): Promise<Map<string, number>> {
  const Real = WebAssembly.Instance, seen = new Map<string, number>(), signature = importSignatures(binary);
  const counted = (fns: WebAssembly.ModuleImports) => Object.fromEntries(Object.entries(fns).map(([n, f]) => [n, typeof f !== 'function' ? f
    : function (this: unknown, ...a: unknown[]) { seen.set(n, (seen.get(n) ?? 0) + 1); return f.apply(this, a); }]));
  vi.resetModules();
  const engine = await import('../../wasm/dedaliano_engine.js');
  vi.stubGlobal('WebAssembly', Object.assign(Object.create(WebAssembly), {
    Module: WebAssembly.Module,
    Instance: function (m: WebAssembly.Module, imports: WebAssembly.Imports) { return new Real(m, Object.fromEntries(Object.entries(imports).map(([k, fns]) => [k, counted(fns)]))); },
  }));
  try { engine.initSync({ module: new WebAssembly.Module(binary) }); } finally { vi.unstubAllGlobals(); }
  seen.clear();
  work(engine);
  const most = new Map<string, number>();
  for (const [n, c] of seen) most.set(signature.get(n)!, Math.max(most.get(signature.get(n)!) ?? 0, c));
  return most;
}

const beam = (n: number) => cantileverWire(n) as { loads: unknown };
const plane = (n: number) => ({
  nodes: Object.fromEntries(Array.from({ length: n }, (_, i) => [i + 1, { id: i + 1, x: i, z: 0 }])),
  materials: { 1: { id: 1, e: 2e8, nu: 0.3 } }, sections: { 1: { id: 1, a: 0.01, iz: 1e-5 } },
  elements: Object.fromEntries(Array.from({ length: n - 1 }, (_, i) => [i + 1, { id: i + 1, type: 'frame', nodeI: i + 1, nodeJ: i + 2, materialId: 1, sectionId: 1, hingeStart: false, hingeEnd: false }])),
  supports: { 1: { id: 1, nodeId: 1, type: 'fixed' } },
  loads: [{ type: 'nodal', data: { nodeId: n, fx: 0, fz: -1, my: 0 } }],
});
const JOBS: Record<string, (e: Engine) => void> = {
  'a 3D solve': (e) => { e.solve_3d(beam(80)); },
  'a prepared session, as nonlinear steps use': (e) => {
    const wire = beam(80), session = new e.LoadSession3D({ ...wire, loads: [] });
    session.solve(wire.loads);
    session.free();
  },
  'a 2D solve': (e) => { e.solve_2d(plane(80)); },
  'the certificate of a 3D solve': (e) => { e.certify_linear_3d(beam(80)); },
};

describe('the rehearsal one worker makes before the pool shares out work', () => {
  it.each(Object.entries(JOBS))('passes the count of every kind of import used by %s, with room to spare', async (_, job) => {
    const rehearsed = await calls((e) => rehearse(e.solve_3d));
    const used = await calls(job);
    expect(used.size).toBeGreaterThan(0);
    for (const [kind, n] of used) expect(rehearsed.get(kind) ?? 0, `${kind}, ${n} calls`).toBeGreaterThan(2 * BUDGET);
  });

  it('has nothing to cover in a P-Delta, which crosses as text', async () => {
    expect([...await calls((e) => { e.solve_pdelta_3d(JSON.stringify(beam(80)), 20, 1e-6); })]).toEqual([]);
  });

  it('is what the first solve of a small model alone does not do', async () => {
    const once = await calls((e) => { e.solve_3d(cantileverWire(2)); });
    for (const n of once.values()) expect(n).toBeLessThan(BUDGET);
  });
});
