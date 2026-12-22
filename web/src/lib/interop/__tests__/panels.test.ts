import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { readRevit } from '../revit/read';
import { readTekla } from '../tekla/read';
import { readSap2000 } from '../csi/read';
import { writeS2k } from '../csi/write';
import { polygonArea, splitMembersAt } from '../panels';
import { checkExchange } from '../exchange-check';
import { installLinked, diffWithModel } from '../update';
import { modelStore } from '../../store';
import { emptyExchange, ALL_FIXED, type ExchangeModel, type Vec3, type XLoad } from '../exchange';
import { stabileoAxes, sub, unit } from '../axes';
import { solveReactions } from './soundness/arbitraries';
import type { RevitMember, RevitSnapshot } from '../revit/snapshot';
import type { TeklaSnapshot } from '../tekla/snapshot';

function member(id: string, start: Vec3, end: Vec3, section: string, role: RevitMember['role'] = 'beam'): RevitMember {
  const ex = unit(sub(end, start));
  const { ey, ez } = stabileoAxes(ex, 0);
  const free = [false, false, false, false, false, false] as RevitMember['releaseStart'];
  return { id, role, start, end, ey, ez, rotation: 0, section, material: 'mat-s355', releaseStart: free, releaseEnd: free };
}

const fixed = (id: string, at: Vec3) => ({ id, kind: 'point' as const, at, dofs: ['fixed', 'fixed', 'fixed', 'fixed', 'fixed', 'fixed'] as const as never, springs: [0, 0, 0, 0, 0, 0], orient: 'project' as const });

/** A 6 × 5 m bay on four columns, its four beams, a slab with a 1 × 1 m opening, a live load over it. */
function bay(opts: { slab?: boolean; opening?: boolean; wall?: boolean; load?: number } = {}): RevitSnapshot {
  const c = [[0, 0], [6, 0], [6, 5], [0, 5]] as const;
  return {
    schema: 'stabileo.revit', version: 1, revit: '2026', document: { title: 'Bay', path: 'C:\\proj\\bay.rvt' },
    nodes: [],
    members: [
      ...c.map(([x, y], k) => member(`C${k + 1}`, [x, y, 0], [x, y, 4], 'sec-heb300', 'column')),
      ...c.map(([x, y], k) => { const [x2, y2] = c[(k + 1) % 4]!; return member(`B${k + 1}`, [x, y, 4], [x2, y2, 4], 'sec-ipe300'); }),
    ],
    panels: [
      ...(opts.slab === false ? [] : [{ id: 'slab', role: 'floor' as const, outline: c.map(([x, y]) => [x, y, 4] as Vec3), openings: opts.opening ? [[[2, 2, 4], [3, 2, 4], [3, 3, 4], [2, 3, 4]] as Vec3[]] : [], thickness: 0.2, material: 'mat-c30' }]),
      ...(opts.wall ? [{ id: 'wall', role: 'wall' as const, outline: [[10, 0, 0], [14, 0, 0], [14, 0, 3], [10, 0, 3]] as Vec3[], openings: [], thickness: 0.2, material: 'mat-c30' }] : []),
    ],
    sections: [{ id: 'sec-heb300', family: 'HE', type: 'HEB300', key: 'HEB300', shape: 'IWideFlange' }, { id: 'sec-ipe300', family: 'IPE', type: 'IPE300', key: 'IPE300', shape: 'IWideFlange' }],
    materials: [
      { id: 'mat-s355', name: 'S355', class: 'Steel', e: 210000, nu: 0.3, density: 78.5, fy: 355 },
      { id: 'mat-c30', name: 'C30/37', class: 'Concrete', e: 33000, nu: 0.2, density: 25 },
    ],
    supports: c.map(([x, y], k) => fixed(`bc${k}`, [x, y, 0])),
    loadCases: [{ id: 'lc-d', name: 'DEAD', number: 1, nature: 'Dead', category: 'dead' }, { id: 'lc-l', name: 'LIVE', number: 2, nature: 'Live', category: 'live' }],
    loads: opts.load ? [{ id: 'q', case: 'lc-l', kind: 'area', orient: 'project', points: c.map(([x, y]) => [x, y, 4] as Vec3), outline: c.map(([x, y]) => [x, y, 4] as Vec3), forces: c.map(() => [0, 0, -opts.load!] as Vec3), moments: c.map(() => [0, 0, 0] as Vec3) }] : [],
    combinations: [],
  } as unknown as RevitSnapshot;
}

const shellArea = (x: ExchangeModel) => {
  const at = new Map(x.nodes.map((n) => [n.id, [n.x, n.y, n.z] as Vec3]));
  return (id: string) => polygonArea(x.shells.find((s) => s.id === id)!.nodes.map((n) => at.get(n)!));
};
const verticalTotal = (r: Record<string, number[]>, combo: string) => Object.entries(r).filter(([k]) => k.startsWith(`${combo}@`)).reduce((s, [, v]) => s + v[2]!, 0);

describe('Revit floors as shells', () => {
  it('meshes the slab, cuts the beams at its nodes, and puts the area load on it: the reactions carry the load and both self-weights', () => {
    const { model: x, report } = readRevit(bay({ load: 3 }));
    expect(checkExchange(x)).toEqual([]);
    expect(x.shells.length).toBeGreaterThan(16);
    expect(x.members.filter((m) => m.id.startsWith('B1#')).length).toBeGreaterThan(1);
    const area = shellArea(x);
    expect(x.shells.reduce((s, q) => s + area(q.id), 0)).toBeCloseTo(30, 9);
    const pressure = x.loads.filter((l): l is Extract<XLoad, { kind: 'shellPressure' }> => l.kind === 'shellPressure');
    expect(pressure.reduce((s, l) => s + l.q * area(l.shell), 0)).toBeCloseTo(3 * 30, 9);
    expect(x.loads.some((l) => l.kind === 'area')).toBe(false);
    expect(report.findings.map((f) => f.code)).toContain('interop.panelsMeshed');
    const r = solveReactions(x);
    const steel = 78.5 * (4 * 4 * 1.491e-2 + (6 + 5 + 6 + 5) * 5.381e-3);
    expect(verticalTotal(r, 'LIVE')).toBeCloseTo(90, 4);
    expect(verticalTotal(r, 'DEAD')).toBeCloseTo(25 * 0.2 * 30 + steel, 0);
  });

  it('leaves the opening out of the mesh and of the load', () => {
    const { model: x } = readRevit(bay({ opening: true, load: 2 }));
    const area = shellArea(x);
    expect(x.shells.reduce((s, q) => s + area(q.id), 0)).toBeCloseTo(29, 9);
    const at = new Map(x.nodes.map((n) => [n.id, [n.x, n.y, n.z] as Vec3]));
    for (const q of x.shells) {
      const c = [0, 1].map((k) => q.nodes.reduce((s, n) => s + at.get(n)![k]!, 0) / q.nodes.length);
      expect(c[0]! > 2 && c[0]! < 3 && c[1]! > 2 && c[1]! < 3).toBe(false);
    }
  });

  it('brings a wall the frame does not hold as before, rather than floating', () => {
    const { model: x, report } = readRevit(bay({ wall: true }));
    expect(x.shells.every((q) => q.id.startsWith('slab#'))).toBe(true);
    expect(report.findings).toContainEqual(expect.objectContaining({ code: 'revit.panelLoose', at: 'wall' }));
  });

  it('reads the same model again with nothing to change: the mesh is the same', () => {
    const snap = bay({ load: 3, opening: true });
    modelStore.clear();
    installLinked(readRevit(snap).model, { program: 'revit', document: snap.document.path });
    const again = readRevit(snap);
    const { diff } = diffWithModel(again.model, { program: 'revit', document: snap.document.path });
    expect(diff.changes).toEqual([]);
  });

  it('holds a slab on walls alone, the walls on the columns, the slab sharing the walls\' top nodes', () => {
    const snap = bay();
    snap.members = snap.members.filter((m) => m.role === 'column');
    snap.panels.push(
      { id: 'w-south', role: 'wall', outline: [[0, 0, 0], [6, 0, 0], [6, 0, 4], [0, 0, 4]], openings: [], thickness: 0.2, material: 'mat-c30' },
      { id: 'w-north', role: 'wall', outline: [[0, 5, 0], [6, 5, 0], [6, 5, 4], [0, 5, 4]], openings: [], thickness: 0.2, material: 'mat-c30' },
    );
    const { model: x, report } = readRevit(snap);
    expect(report.findings.filter((f) => /panelLoose|panelRefused/.test(f.code))).toEqual([]);
    const ids = new Set(x.shells.map((q) => q.id.split('#')[0]));
    expect(ids).toEqual(new Set(['slab', 'w-south', 'w-north']));
    const nodesOf = (p: string) => new Set(x.shells.filter((q) => q.id.startsWith(`${p}#`)).flatMap((q) => q.nodes));
    const shared = [...nodesOf('slab')].filter((n) => nodesOf('w-south').has(n));
    expect(shared.length).toBeGreaterThan(2);
    expect(Number.isFinite(verticalTotal(solveReactions(x), 'DEAD'))).toBe(true);
  });
});

describe('Tekla plates', () => {
  it('meshes a slab in the plane of the analysis members, never a small plate', () => {
    const c = [[0, 0], [6, 0], [6, 5], [0, 5]] as const;
    const part = (id: string, start: Vec3, end: Vec3, kind: 'beam' | 'column') => ({ id, kind, name: id, profile: kind === 'beam' ? 'IPE300' : 'HEB300', profileType: 'I', material: 'S355', materialType: 'STEEL', start, end, axisY: kind === 'beam' ? [0, 0, 1] : [1, 0, 0], height: 0.3, width: 0.15 });
    const parts = [
      ...c.map(([x, y], k) => part(`C${k}`, [x, y, 0], [x, y, 4], 'column')),
      ...c.map(([x, y], k) => { const [x2, y2] = c[(k + 1) % 4]!; return part(`B${k}`, [x, y, 4], [x2, y2, 4], 'beam'); }),
    ];
    const snap = {
      schema: 'stabileo.tekla', version: 1, tekla: '2026', model: { name: 'Bay', path: 'C:\\TeklaModels\\Bay' }, parts,
      plates: [
        { id: 'SLAB', profile: '200', material: 'C30/37', outline: c.map(([x, y]) => [x, y, 4] as Vec3), thickness: 0.2 },
        { id: 'GUSSET', profile: 'PL12', material: 'S355', outline: [[0, 0, 4], [0.3, 0, 4], [0.3, 0.3, 4], [0, 0.3, 4]], thickness: 0.012 },
      ],
      materials: [{ name: 'S355', type: 'STEEL', e: 210000, nu: 0.3, density: 78.5 }, { name: 'C30/37', type: 'CONCRETE', e: 33000, nu: 0.2, density: 25 }],
      loadGroups: [], loads: [],
    } as unknown as TeklaSnapshot;
    const { model: x, report } = readTekla(snap);
    expect(x.shells.length).toBeGreaterThan(16);
    expect(x.shells.every((q) => q.id.startsWith('SLAB#'))).toBe(true);
    expect(report.findings).toContainEqual(expect.objectContaining({ code: 'tekla.plate', at: 'GUSSET' }));
  });
});

describe('SAP2000 areas', () => {
  it('meshes an area SAP2000 auto-meshes, and keeps one it does not as its own element', () => {
    const x = emptyExchange('slab');
    const c = [[0, 0], [4, 0], [4, 3], [0, 3]];
    c.forEach(([a, b], k) => { x.nodes.push({ id: `b${k}`, x: a!, y: b!, z: 0 }, { id: `t${k}`, x: a!, y: b!, z: 3 }); });
    x.materials.push({ id: 'C25', name: 'C25', kind: 'concrete', e: 30000, nu: 0.2, rho: 25, fc: 25 });
    x.sections.push({ id: 'R', name: 'R', shape: 'rect', a: 0.09, iy: 0.000675, iz: 0.000675, j: 0.00114, b: 0.3, h: 0.3 });
    c.forEach((_, k) => {
      x.members.push({ id: `col${k}`, i: `b${k}`, j: `t${k}`, section: 'R', material: 'C25', kind: 'frame' }, { id: `beam${k}`, i: `t${k}`, j: `t${(k + 1) % 4}`, section: 'R', material: 'C25', kind: 'frame' });
      x.supports.push({ node: `b${k}`, fixed: { ...ALL_FIXED } });
    });
    x.shells.push({ id: 'S1', nodes: ['t0', 't1', 't2', 't3'], material: 'C25', thickness: 0.15 });
    x.loadCases.push({ id: 'L', name: 'LIVE', type: 'L' });
    x.loads.push({ kind: 'shellPressure', case: 'L', shell: 'S1', frame: 'global', q: 3, dir: [0, 0, -1] });
    const text = writeS2k(x).text;
    expect(readSap2000(text, 'a.s2k').model.shells.map((s) => s.id)).toEqual(['S1']);
    const meshedText = text.replace('END TABLE DATA', 'TABLE:  "AREA AUTO MESH ASSIGNMENTS"\r\n   Area=S1   MeshType="Maximum Size"   MaxSize1=0.5   MaxSize2=0.5\r\nEND TABLE DATA');
    const meshed = readSap2000(meshedText, 'b.s2k').model;
    expect(meshed.shells.length).toBeGreaterThan(4);
    expect(meshed.members.filter((m) => m.id.startsWith('beam0#')).length).toBeGreaterThan(1);
    const r = solveReactions(meshed);
    expect(verticalTotal(r, 'LIVE')).toBeCloseTo(36, 6);
  });
});

describe('cutting members at mesh nodes keeps every load where it was', () => {
  it('for any member, loads and cuts: the resultant force and moment are the same, releases stay at the ends', () => {
    fc.assert(fc.property(
      fc.tuple(fc.double({ min: -5, max: 5, noNaN: true }), fc.double({ min: -5, max: 5, noNaN: true }), fc.double({ min: 0, max: 5, noNaN: true })),
      fc.array(fc.double({ min: 0.02, max: 0.98, noNaN: true }), { minLength: 1, maxLength: 5 }),
      fc.array(fc.record({ a: fc.double({ min: 0, max: 1, noNaN: true }), b: fc.double({ min: 0, max: 1, noNaN: true }), q1: fc.double({ min: -10, max: 10, noNaN: true }), q2: fc.double({ min: -10, max: 10, noNaN: true }), local: fc.boolean() }), { maxLength: 4 }),
      fc.array(fc.record({ a: fc.double({ min: 0, max: 1, noNaN: true }), p: fc.double({ min: -20, max: 20, noNaN: true }) }), { maxLength: 3 }),
      (end, cuts, lines, points) => {
        const len = Math.hypot(end[0], end[1], end[2] + 3);
        if (len < 0.5) return;
        const x = emptyExchange('m');
        x.nodes.push({ id: 'i', x: 0, y: 0, z: 0 }, { id: 'j', x: end[0], y: end[1], z: end[2] + 3 });
        x.members.push({ id: 'M', i: 'i', j: 'j', section: 's', material: 'm', kind: 'frame', roll: 30, releaseI: { my: true }, releaseJ: { mz: true }, offset: { frame: 'local', i: [0.1, 0, 0], j: [-0.1, 0, 0] } });
        x.loadCases.push({ id: 'L', name: 'L', type: 'L', selfWeight: { axis: 'Z', factor: -1, members: ['M'] } });
        for (const l of lines) {
          const [a, b] = [Math.min(l.a, l.b) * len, Math.max(l.a, l.b) * len];
          if (b - a < 1e-6) continue;
          x.loads.push({ kind: 'memberLine', case: 'L', member: 'M', frame: l.local ? 'local' : 'global', q1: [0, 0, l.q1], q2: [0, 0, l.q2], a, b });
        }
        for (const p of points) x.loads.push({ kind: 'memberPoint', case: 'L', member: 'M', frame: 'global', p: [0, 0, p.p], a: p.a * len });
        x.loads.push({ kind: 'memberTemperature', case: 'L', member: 'M', dt: 10 });
        const before = resultant(x);
        const ex = unit([end[0], end[1], end[2] + 3]);
        const nodes = cuts.map((t, k) => ({ id: `c${k}`, x: ex[0] * t * len, y: ex[1] * t * len, z: ex[2] * t * len }));
        x.nodes.push(...nodes);
        splitMembersAt(x, nodes);
        const after = resultant(x);
        for (let k = 0; k < 6; k++) expect(after[k]!).toBeCloseTo(before[k]!, 6);
        expect(x.members[0]!.releaseI).toEqual({ my: true });
        expect(x.members.at(-1)!.releaseJ).toEqual({ mz: true });
        expect(x.members.filter((m) => m.releaseI || m.releaseJ)).toHaveLength(x.members.length === 1 ? 1 : 2);
        expect(x.loads.filter((l) => l.kind === 'memberTemperature')).toHaveLength(x.members.length);
        expect(x.loadCases[0]!.selfWeight!.members).toEqual(x.members.map((m) => m.id));
      },
    ), { numRuns: 300, seed: 31 });
  });
});

/** The total force and moment about the origin of the model's member loads, the local ones as their own magnitudes. */
function resultant(x: ExchangeModel): number[] {
  const at = new Map(x.nodes.map((n) => [n.id, [n.x, n.y, n.z] as Vec3]));
  const out = [0, 0, 0, 0, 0, 0];
  for (const l of x.loads) {
    if (l.kind !== 'memberLine' && l.kind !== 'memberPoint') continue;
    const m = x.members.find((q) => q.id === l.member)!;
    const a = at.get(m.i)!, b = at.get(m.j)!;
    const len = Math.hypot(...sub(b, a));
    const ex = unit(sub(b, a));
    const add = (s: number, fz: number) => { const p = [a[0] + ex[0] * s, a[1] + ex[1] * s, a[2] + ex[2] * s]; out[2] += fz; out[3] += p[1]! * fz; out[4] -= p[0]! * fz; };
    if (l.kind === 'memberPoint') add(l.a, l.p[2]);
    else {
      const s0 = l.a ?? 0, s1 = l.b ?? len, w = s1 - s0;
      const q = (t: number) => l.q1[2] + (l.q2[2] - l.q1[2]) * t;
      for (const [t, k] of [[0, 1 / 6], [0.5, 4 / 6], [1, 1 / 6]] as const) add(s0 + w * t, q(t) * w * k);
    }
  }
  return out;
}

describe('any building of bays with slabs and walls, through Revit', () => {
  it('meshes into a model the solver takes, whose reactions carry every area load', () => {
    fc.assert(fc.property(
      fc.record({
        bays: fc.integer({ min: 1, max: 3 }), frames: fc.integer({ min: 1, max: 2 }),
        span: fc.double({ min: 3, max: 7, noNaN: true }), depth: fc.double({ min: 3, max: 6, noNaN: true }), height: fc.double({ min: 2.8, max: 4, noNaN: true }),
        cells: fc.array(fc.record({ slab: fc.boolean(), opening: fc.boolean(), q: fc.double({ min: 0.5, max: 6, noNaN: true }) }), { minLength: 6, maxLength: 6 }),
        walls: fc.array(fc.boolean(), { minLength: 4, maxLength: 4 }),
      }),
      (s) => {
        const r2 = (v: number) => Math.round(v * 100) / 100;
        const span = r2(s.span), depth = r2(s.depth), h = r2(s.height);
        const xs = Array.from({ length: s.bays + 1 }, (_, i) => i * span), ys = Array.from({ length: s.frames + 1 }, (_, j) => j * depth);
        const members: RevitMember[] = [];
        for (const x of xs) for (const y of ys) members.push(member(`C${x}_${y}`, [x, y, 0], [x, y, h], 'sec-heb300', 'column'));
        for (const y of ys) for (let i = 0; i < s.bays; i++) members.push(member(`BX${i}_${y}`, [xs[i]!, y, h], [xs[i + 1]!, y, h], 'sec-ipe300'));
        for (const x of xs) for (let j = 0; j < s.frames; j++) members.push(member(`BY${x}_${j}`, [x, ys[j]!, h], [x, ys[j + 1]!, h], 'sec-ipe300'));
        const panels: RevitSnapshot['panels'] = [];
        const loads: RevitSnapshot['loads'] = [];
        let total = 0;
        for (let i = 0; i < s.bays; i++) for (let j = 0; j < s.frames; j++) {
          const c = s.cells[(i * 2 + j) % s.cells.length]!;
          const outline: Vec3[] = [[xs[i]!, ys[j]!, h], [xs[i + 1]!, ys[j]!, h], [xs[i + 1]!, ys[j + 1]!, h], [xs[i]!, ys[j + 1]!, h]];
          const mid = [(xs[i]! + xs[i + 1]!) / 2, (ys[j]! + ys[j + 1]!) / 2];
          const opening: Vec3[] = [[mid[0]! - 0.5, mid[1]! - 0.5, h], [mid[0]! + 0.5, mid[1]! - 0.5, h], [mid[0]! + 0.5, mid[1]! + 0.5, h], [mid[0]! - 0.5, mid[1]! + 0.5, h]];
          if (c.slab) panels.push({ id: `S${i}_${j}`, role: 'floor', outline, openings: c.opening ? [opening] : [], thickness: 0.15, material: 'mat-c30' });
          const q = r2(c.q);
          loads.push({ id: `q${i}_${j}`, case: 'lc-l', kind: 'area', orient: 'project', points: outline, outline, forces: outline.map(() => [0, 0, -q] as Vec3), moments: outline.map(() => [0, 0, 0] as Vec3) } as never);
          total += q * (span * depth - (c.slab && c.opening ? 1 : 0));
        }
        s.walls.forEach((w, k) => {
          if (!w || k > s.bays - 1) return;
          panels.push({ id: `W${k}`, role: 'wall', outline: [[xs[k]!, 0, 0], [xs[k + 1]!, 0, 0], [xs[k + 1]!, 0, h], [xs[k]!, 0, h]], openings: k % 2 ? [[[xs[k]! + 0.5, 0, 0.5], [xs[k]! + 1.5, 0, 0.5], [xs[k]! + 1.5, 0, 2], [xs[k]! + 0.5, 0, 2]]] : [], thickness: 0.2, material: 'mat-c30' });
        });
        const snap = bay({ slab: false });
        snap.members = members;
        snap.panels = panels;
        snap.loads = loads;
        snap.supports = xs.flatMap((x) => ys.map((y) => fixed(`bc${x}_${y}`, [x, y, 0]))) as never;
        const { model: x, report } = readRevit(snap);
        expect(checkExchange(x)).toEqual([]);
        expect(report.findings.filter((f) => /panelRefused/.test(f.code))).toEqual([]);
        expect(verticalTotal(solveReactions(x), 'LIVE')).toBeCloseTo(total, 4);
      },
    ), { numRuns: Number(process.env.PANEL_RUNS ?? 12), seed: Number(process.env.PANEL_SEED ?? 41) });
  }, 300_000);
});
