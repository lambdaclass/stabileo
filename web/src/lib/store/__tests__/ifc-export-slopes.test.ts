/** What slopes leaves the project for an IFC as it stands, measured by web-ifc on the written bodies. */
import { beforeEach, describe, expect, it } from 'vitest';
import * as WebIFC from 'web-ifc';
import { modelStore } from '../model.svelte';
import { uiStore } from '../ui.svelte';
import { exportProjectIfc, projectIfcInput } from '../ifc-export';
import { applyPlateMeshes, createPlate, planPlateMesh } from '../physical-plates';
import { layoutCirculation, type CirculationSpec } from '../../model/building/circulation';
import { placeCirculation, storedCirculations } from '../../model/building/circulation-on-plan';
import { parseIfc } from '../../ifc/ifc-parser';

interface Body { name: string; volume: number; x: [number, number]; y: [number, number]; z: [number, number] }
const WASM = './';

async function written(): Promise<{ bodies: Record<string, Body[]>; bytes: Uint8Array }> {
  const bytes = new TextEncoder().encode(exportProjectIfc((k) => k, 'en', 'test')), api = new WebIFC.IfcAPI();
  api.SetWasmPath(WASM);
  await api.Init();
  const id = api.OpenModel(bytes), bodies: Record<string, Body[]> = {};
  const types: Array<[string, number]> = [['slab', WebIFC.IFCSLAB], ['wall', WebIFC.IFCWALL], ['flight', WebIFC.IFCSTAIRFLIGHT]];
  for (const [kind, type] of types) {
    bodies[kind] = [];
    api.StreamAllMeshesWithTypes(id, [type], (mesh) => {
      const b: Body = { name: api.GetLine(id, mesh.expressID).Name.value, volume: 0, x: [Infinity, -Infinity], y: [Infinity, -Infinity], z: [Infinity, -Infinity] };
      for (let k = 0; k < mesh.geometries.size(); k++) {
        const placed = mesh.geometries.get(k), g = api.GetGeometry(id, placed.geometryExpressID), t = placed.flatTransformation;
        const v = api.GetVertexArray(g.GetVertexData(), g.GetVertexDataSize()), ix = api.GetIndexArray(g.GetIndexData(), g.GetIndexDataSize());
        const p = Array.from(ix, (i) => {
          const [a, c, e] = [v[6 * i]!, v[6 * i + 1]!, v[6 * i + 2]!];
          const w = [0, 1, 2].map((r) => t[r]! * a + t[4 + r]! * c + t[8 + r]! * e + t[12 + r]!) as [number, number, number];
          return [w[0], -w[2], w[1]] as const;
        });
        for (const q of p) for (const [k2, span] of [b.x, b.y, b.z].entries()) { span[0] = Math.min(span[0], q[k2]!); span[1] = Math.max(span[1], q[k2]!); }
        for (let i = 0; i + 2 < p.length; i += 3) {
          const [a, c, e] = [p[i]!, p[i + 1]!, p[i + 2]!];
          b.volume += (a[0] * (c[1] * e[2] - c[2] * e[1]) - a[1] * (c[0] * e[2] - c[2] * e[0]) + a[2] * (c[0] * e[1] - c[1] * e[0])) / 6;
        }
      }
      bodies[kind]!.push(b);
    });
  }
  api.CloseModel(id);
  return { bodies, bytes };
}
const quad = (ps: Array<[number, number, number]>, thickness: number) => modelStore.addQuad(ps.map(([x, y, z]) => modelStore.addNode(x, y, z)) as [number, number, number, number], 1, thickness);
const near = (span: readonly [number, number], want: readonly [number, number]) => { expect(span[0]).toBeCloseTo(want[0], 4); expect(span[1]).toBeCloseTo(want[1], 4); };

beforeEach(() => { modelStore.clear(); uiStore.analysisMode = 'pro'; });

describe('the slopes of a project in its IFC', () => {
  it('a roof slab of 4 × 3 m rising 3 m over 4 is a slab at its slope, not a wall', async () => {
    quad([[0, 0, 3], [4, 0, 6], [4, 3, 6], [0, 3, 3]], 0.2);
    const { bodies, bytes } = await written();
    expect([bodies.slab!.length, bodies.wall!.length, bodies.flight!.length]).toEqual([1, 0, 0]);
    const s = bodies.slab![0]!;
    expect(s.volume).toBeCloseTo(5 * 3 * 0.2, 5);
    near(s.x, [-0.06, 4.06]); near(s.y, [0, 3]); near(s.z, [3 - 0.08, 6 + 0.08]);
    const back = (await parseIfc(bytes.buffer as ArrayBuffer, { wasmPath: WASM })).surfaces;
    expect(back).toHaveLength(1);
    expect(back[0]!.thickness).toBeCloseTo(0.2, 9);
    expect(back[0]!.outline.map((p) => +(p.z - 3 - 0.75 * p.x).toFixed(9)).every((d) => Math.abs(d) < 1e-9)).toBe(true);
  });

  it('a declared plate keeps its slope and its opening, with its mesh or before it', async () => {
    const at = (x: number, y: number) => modelStore.addNode(x, y, 3 + 0.75 * x);
    const outline = [at(0, 0), at(4, 0), at(4, 4), at(0, 4)], hole = [at(1, 1), at(2, 1), at(2, 2), at(1, 2)];
    const { id } = createPlate({ outline, holes: [hole], materialId: 1, thickness: 0.2 }) as { id: number };
    const want = (16 - 1) * 1.25 * 0.2;
    expect((await written()).bodies.slab!.map((s) => +s.volume.toFixed(5))).toEqual([want]);
    applyPlateMeshes([planPlateMesh(id)!]);
    expect(modelStore.quads.size + modelStore.plates.size).toBeGreaterThan(1);
    const { bodies } = await written();
    expect(bodies.slab!.map((s) => +s.volume.toFixed(5))).toEqual([want]);
    expect(bodies.wall).toEqual([]);
    near(bodies.slab![0]!.z, [3 - 0.08, 6 + 0.08]);
  });

  it('a gable is two slabs, and walls and level slabs are written as before', async () => {
    const [a, b, c, d, e, f] = ([[0, 0, 3], [3, 0, 4], [6, 0, 3], [0, 5, 3], [3, 5, 4], [6, 5, 3]] as const).map(([x, y, z]) => modelStore.addNode(x, y, z));
    modelStore.addQuad([a!, b!, e!, d!], 1, 0.15);
    modelStore.addQuad([b!, c!, f!, e!], 1, 0.15);
    quad([[0, 0, 0], [6, 0, 0], [6, 0, 3], [0, 0, 3]], 0.2);
    quad([[0, 0, 0], [6, 0, 0], [6, 5, 0], [0, 5, 0]], 0.12);
    const { bodies } = await written();
    expect(bodies.slab!.map((s) => +s.volume.toFixed(4)).sort()).toEqual([+(Math.sqrt(10) * 5 * 0.15).toFixed(4), +(Math.sqrt(10) * 5 * 0.15).toFixed(4), 6 * 5 * 0.12].map((v) => +v.toFixed(4)).sort());
    expect(bodies.wall!.map((w) => +w.volume.toFixed(5))).toEqual([6 * 3 * 0.2]);
  });

  it('a gentle slope stays one slab however fine its mesh', async () => {
    const rows = Array.from({ length: 21 }, (_, i) => [0, 1].map((y) => modelStore.addNode(0.1 * i, y, 3 + 0.02 * i)));
    for (let i = 0; i < 20; i++) modelStore.addQuad([rows[i]![0]!, rows[i + 1]![0]!, rows[i + 1]![1]!, rows[i]![1]!], 1, 0.15);
    const { bodies } = await written();
    expect(bodies.slab!.map((s) => +s.volume.toFixed(5))).toEqual([+(20 * Math.hypot(0.1, 0.02) * 0.15).toFixed(5)]);
    near(bodies.slab![0]!.z, [3 - 0.075 * 0.1 / Math.hypot(0.1, 0.02), 3.4 + 0.075 * 0.1 / Math.hypot(0.1, 0.02)]);
  });

  it('a level slab keeps its L and its opening, and two apart are two', async () => {
    const at = new Map<string, number>();
    const node = (x: number, y: number) => at.get(`${x},${y}`) ?? at.set(`${x},${y}`, modelStore.addNode(x, y, 3)).get(`${x},${y}`)!;
    const cell = (x: number, y: number) => modelStore.addQuad([node(x, y), node(x + 1, y), node(x + 1, y + 1), node(x, y + 1)], 1, 0.2);
    for (let x = 0; x < 5; x++) for (let y = 0; y < 5; y++) if (!(x > 2 && y > 2) && !(x === 1 && y === 1)) cell(x, y);
    cell(8, 0);
    modelStore.addQuad([node(5, 0), node(6, 0), node(6, 1), node(5, 1)], 1, 0.3);
    const { bodies } = await written();
    expect(bodies.slab!.map((s) => +s.volume.toFixed(5))).toEqual([20 * 0.2, 0.2, 0.3]);
    expect(new Set(bodies.slab!.map((s) => s.name)).size).toBe(3);
    for (const s of bodies.slab!) expect((s.z[0] + s.z[1]) / 2).toBeCloseTo(3, 5);
  });

  it('each flight of a stair is a flight between its levels, and comes back as one', async () => {
    const spec: CirculationSpec = { path: [{ x: 0.8, y: 1.2 }, { x: 4, y: 1.2 }, { x: 4, y: 3.6 }, { x: 0.8, y: 3.6 }], width: 1.2, zFrom: 0, zTo: 3, riserTarget: 0.175, maxSlope: 0.08, kinds: [] };
    const layout = layoutCirculation(spec);
    placeCirculation(spec, layout, { materialId: 1, waist: 0.15 });
    expect(storedCirculations()).toHaveLength(1);
    const { bodies, bytes } = await written();
    expect(bodies.wall).toEqual([]);
    expect(bodies.flight).toHaveLength(layout.flights.length);
    const volumes = layout.flights.map((f) => Math.hypot(f.length, f.zB - f.zA) * 1.2 * 0.15);
    expect(bodies.flight!.reduce((s, b) => s + b.volume, 0)).toBeCloseTo(volumes.reduce((s, v) => s + v, 0), 3);
    const back = (await parseIfc(bytes.buffer as ArrayBuffer, { wasmPath: WASM })).stairs!.flatMap((s) => s.flights.map((f) => ({ ...f, riser: s.riserHeight })));
    const rises = back.map((f) => [f.low[0].z, f.high[0].z].map((z) => +Math.abs(z).toFixed(3))).sort((p, q) => p[0]! - q[0]!);
    expect(rises).toEqual(layout.flights.map((f) => [f.zA, f.zB].map((z) => +z.toFixed(3))).sort((p, q) => p[0]! - q[0]!));
    for (const f of back) { expect(f.waist).toBeCloseTo(0.15, 6); expect(f.riser).toBeCloseTo(layout.flights[0]!.riser!, 6); }
  });

  it.each([['level', 0], ['inclined', 0.5]])('a %s slab with a long shell beside two short ones is written whole', async (_, slope) => {
    const at = new Map<string, number>();
    const node = (x: number, y: number) => at.get(`${x},${y}`) ?? at.set(`${x},${y}`, modelStore.addNode(x, y, 3 + slope * x)).get(`${x},${y}`)!;
    const cell = (x: number, y: number, w = 1) => modelStore.addQuad([node(x, y), node(x + w, y), node(x + w, y + 1), node(x, y + 1)], 1, 0.2);
    for (let x = 0; x < 4; x++) for (let y = 0; y < 3; y++) if (y !== 1 || x === 0 || x === 3) cell(x, y);
    cell(1, 1, 2);
    const { bodies } = await written();
    expect(bodies.slab!.map((s) => +s.volume.toFixed(5))).toEqual([+(12 * Math.hypot(1, slope) * 0.2).toFixed(5)]);
  });

  const U: CirculationSpec = { path: [{ x: 0.8, y: 1.2 }, { x: 4, y: 1.2 }, { x: 4, y: 3.6 }, { x: 0.8, y: 3.6 }], width: 1.2, zFrom: 0, zTo: 3, riserTarget: 0.175, maxSlope: 0.08, kinds: [] };
  const placed = (spec: CirculationSpec) => { const layout = layoutCirculation(spec); placeCirculation(spec, layout, { materialId: 1, waist: 0.15 }); return layout; };
  const flightsIn = async () => {
    const input = projectIfcInput((k) => k, 'en', 'test');
    return { input, flights: input.sloped!.filter((s) => s.kind === 'flight').map((s) => ({ s, z: [Math.min(...s.outer.map((p) => p[2])), Math.max(...s.outer.map((p) => p[2]))].map((z) => +z.toFixed(3)) })) };
  };

  it('a ramp on the way of a stair is an inclined slab, and comes back with it', async () => {
    const layout = placed({ path: [{ x: 0, y: 0 }, { x: 8, y: 0 }, { x: 8, y: 5 }], width: 1.2, zFrom: 0, zTo: 2.4, riserTarget: 0.175, maxSlope: 0.08, kinds: ['ramp', 'stairs'] });
    expect(layout.flights.map((f) => f.kind)).toEqual(['ramp', 'stairs']);
    const ramp = layout.flights[0]!;
    expect(ramp.zB - ramp.zA).toBeGreaterThan(0.05);
    const { bodies, bytes } = await written();
    expect(bodies.flight).toHaveLength(1);
    const volume = Math.hypot(ramp.length, ramp.zB - ramp.zA) * 1.2 * 0.15;
    expect(bodies.slab!.filter((s) => Math.abs(s.volume - volume) < 1e-4)).toHaveLength(1);
    const back = await parseIfc(bytes.buffer as ArrayBuffer, { wasmPath: WASM });
    expect(back.surfaces.some((s) => Math.abs(Math.max(...s.outline.map((p) => p.z)) - Math.min(...s.outline.map((p) => p.z)) - (ramp.zB - ramp.zA)) < 1e-4)).toBe(true);
    expect(back.stairs!.flatMap((s) => s.flights)).toHaveLength(1);
  });

  it('each flight keeps its own thickness, material and riser', async () => {
    const layout = placed({ ...U, lastRiser: 0.15 });
    const [low, high] = [layout.flights[0]!, layout.flights.at(-1)!];
    expect(high.riser).not.toBeCloseTo(low.riser!, 3);
    const other = modelStore.addMaterial({ name: 'Other', e: 20000, nu: 0.2, rho: 24 });
    for (const q of [...modelStore.quads.values()]) if (q.nodes.some((n) => (modelStore.nodes.get(n)!.z ?? 0) > high.zA + 0.05)) { q.thickness = 0.2; q.materialId = other; }
    const { flights } = await flightsIn();
    const of = (f: typeof low) => flights.filter((x) => x.z[0]! >= +f.zA.toFixed(3) - 1e-3 && x.z[1]! <= +f.zB.toFixed(3) + 1e-3).map((x) => x.s);
    expect(of(low).map((s) => [s.thickness, s.props!.RiserHeight])).toEqual([[0.15, low.riser]]);
    expect(of(high).every((s) => s.props!.RiserHeight === high.riser)).toBe(true);
    expect(of(high).some((s) => s.thickness === 0.2 && s.material === 'Other')).toBe(true);
  });

  it.each([['first', true], ['last', false]])('a shell beside a flight, sharing its edge and read %s, is not the flight', async (_, first) => {
    const layout = placed(U), f = layout.flights[0]!, d = { x: (f.b.x - f.a.x) / f.length, y: (f.b.y - f.a.y) / f.length };
    const at = (n: number) => modelStore.nodes.get(n)!, off = (n: number) => (at(n).x - f.a.x) * -d.y + (at(n).y - f.a.y) * d.x;
    const edge = [...modelStore.quads.values()].map((q) => q.nodes.filter((n) => Math.abs(off(n) - 0.6) < 1e-6 && (at(n).z ?? 0) < f.zB + 1e-6)).find((ns) => ns.length === 2 && at(ns[0]!).z !== at(ns[1]!).z)!;
    const [low, high] = edge as [number, number], out = (n: number) => modelStore.addNode(at(n).x - d.y, at(n).y + d.x, at(n).z ?? 0);
    const added = modelStore.addQuad([low, high, out(high), out(low)], 1, 0.15);
    if (first) {
      const all = [...modelStore.model.quads];
      modelStore.model.quads.clear();
      for (const e of [all.find(([id]) => id === added)!, ...all.filter(([id]) => id !== added)]) modelStore.model.quads.set(...e);
    }
    expect(modelStore.quads.keys().next().value === added).toBe(first);
    const { input, flights } = await flightsIn();
    expect(flights.map((x) => x.z)).toEqual(layout.flights.map((x) => [x.zA, x.zB].map((z) => +z.toFixed(3))));
    expect(flights.map((x) => x.s.outer.length)).toEqual(layout.flights.map(() => 4));
    const beside = input.sloped!.filter((s) => s.kind === 'slab');
    expect(beside.map((s) => [s.outer.length, s.props])).toEqual([[4, {}]]);
  });

  it('two slabs at one level keep the material of each', () => {
    const other = modelStore.addMaterial({ name: 'Other', e: 20000, nu: 0.2, rho: 24 });
    quad([[0, 0, 3], [4, 0, 3], [4, 3, 3], [0, 3, 3]], 0.2);
    modelStore.quads.get(quad([[6, 0, 3], [9, 0, 3], [9, 3, 3], [6, 3, 3]], 0.2))!.materialId = other;
    expect(projectIfcInput((k) => k, 'en', 'test').slabs.map((s) => s.material)).toEqual([modelStore.materials.get(1)!.name, 'Other']);
  });

  it('a wall that leans keeps its body', async () => {
    const at = (x: number, z: number) => modelStore.addNode(x, 0.25 * z, z);
    const { id } = createPlate({ outline: [at(0, 0), at(5, 0), at(5, 3), at(0, 3)], materialId: 1, thickness: 0.2 }) as { id: number };
    applyPlateMeshes([planPlateMesh(id)!]);
    const { bodies } = await written();
    expect(bodies.slab).toEqual([]);
    expect(bodies.wall!.map((w) => +w.volume.toFixed(5))).toEqual([+(5 * 3 * Math.hypot(1, 0.25) * 0.2).toFixed(5)]);
  });
});
