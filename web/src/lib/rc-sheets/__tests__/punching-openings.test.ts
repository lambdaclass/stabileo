import { describe, expect, it } from 'vitest';
import { runFloorDesign } from '../../engine/detailing/run-floor-design';
import { punchingDemands } from '../demands';
import { rulesFor } from '../codes';
import { makeFmt } from '../format';
import { nearOpenings, openingReach, punchingRowOf } from '../punching-openings';
import { asWideAsLong } from '../opening-cut';
import type { SheetCode } from '../types';

type Box = [number, number, number, number];
const fmt = makeFmt('.'), ctx = { fc: 30, fy: 420, cover: 0.02, topBarDia: 12 };

/** A column under the middle of a slab 12 m square with openings; the slab acts on it from (ex, ey). */
function plan(holes: Box[], o: { thickness?: number; west?: number } = {}) {
  const west = o.west ?? -6, lines = (k: 0 | 1) => [...new Set([k ? -6 : west, 0, 6, ...holes.flatMap((h) => [h[k]!, h[k + 2]!])])].sort((a, b) => a - b), xs = lines(0), ys = lines(1);
  const id = (i: number, j: number) => 10 + i * 20 + j, nodes = new Map([[1, { id: 1, x: 0, y: 0, z: 0 }]]), quads = new Map<number, { id: number; nodes: number[]; thickness: number }>();
  xs.forEach((x, i) => ys.forEach((y, j) => nodes.set(id(i, j), { id: id(i, j), x, y, z: 3 })));
  for (let i = 0; i + 1 < xs.length; i++) for (let j = 0; j + 1 < ys.length; j++) {
    const x = (xs[i]! + xs[i + 1]!) / 2, y = (ys[j]! + ys[j + 1]!) / 2;
    if (!holes.some((h) => x > h[0] && x < h[2] && y > h[1] && y < h[3])) quads.set(1000 + quads.size, { id: 1000 + quads.size, nodes: [id(i, j), id(i + 1, j), id(i + 1, j + 1), id(i, j + 1)], thickness: o.thickness ?? 0.2 });
  }
  return { nodes, quads, head: id(xs.indexOf(0), ys.indexOf(0)) };
}
function joint(holes: Box[], o: { v?: number; ex?: number; ey?: number; thickness?: number; west?: number } = {}) {
  const v = o.v ?? 200, { nodes, quads, head } = plan(holes, o);
  const none = { vyStart: 0, vyEnd: 0, vzStart: 0, vzEnd: 0, mxStart: 0, mxEnd: 0, myStart: 0, mzStart: 0 };
  return punchingDemands({
    nodes, elements: new Map([[1, { id: 1, nodeI: 1, nodeJ: head, sectionId: 1 }]]), sections: new Map([[1, { id: 1, b: 0.4, h: 0.4 }]]), supportNodes: new Set([1]), shells: { nodes, quads },
    groups: [{ id: 1, name: 'C1', kind: 'column', elements: [1], quads: [], plates: [] }],
    sets: [{ name: 'U', result: { elementForces: [{ elementId: 1, length: 3, nStart: -v, nEnd: -v, ...none, mzEnd: v * (o.ey ?? 0), myEnd: v * (o.ex ?? 0) }] } }],
  } as never)[0]!;
}
const row = (code: SheetCode, ...a: Parameters<typeof joint>) => punchingRowOf(rulesFor(code), code, joint(...a), ctx, fmt);
/** The most shear a joint takes before its check fails, from (ex, ey). */
function limit(code: SheetCode, holes: Box[], o: { ex?: number; ey?: number }) {
  let low = 0, high = 5000;
  for (let k = 0; k < 40; k++) { const v = (low + high) / 2; if (row(code, holes, { ...o, v }).utilization <= 1 + 1e-9) low = v; else high = v; }
  return low;
}
const BESIDE: Box = [0.4, -0.15, 0.8, 0.15], METRE: Box = [1.4, -0.6, 2, 0.6];
const STATICS: SheetCode[] = ['cirsoc201-2025', 'aci318-19', 'nsr10-c-2010', 'ds60-2011', 'e060-2009', 'bnbc2020-concrete', 'sni2847-2019', 'is456-2000'];
const BY_PERIMETER: SheetCode[] = ['en1992-1-1', 'bs-en1992-1-1', 'ts500-2000', 'nbr6118-2023'];

describe('a slab joint with an opening beside its column', () => {
  it.each(STATICS)('%s takes the stress of the section it leaves, more than the perimeter lost asks for', (code) => {
    const whole = row(code, []), cut = row(code, [BESIDE]), share = cut.figure!.opening!.share;
    // The opening's corners at (0.40, ±0.15) leave the right side, at 0.284 m with d = 168 mm, without 0.213 m of it.
    expect(share * cut.figure!.bo).toBeCloseTo((2 * 0.15 * 0.284) / 0.4, 6);
    expect(cut.utilization).toBeGreaterThan(whole.utilization / (1 - share));
    expect(cut.verifications.at(-1)).toMatchObject({ label: 'rcSheets.v.punchingOpening', clause: openingReach(code, 0.2, 0.168).clause, ratio: cut.utilization });
  });

  it.each(BY_PERIMETER)('%s carries less by the share of the perimeter lost, and less still a moment towards the opening', (code) => {
    const share = row(code, [BESIDE]).figure!.opening!.share, left = (o: { ex?: number; ey?: number }) => limit(code, [BESIDE], o) / limit(code, [], o);
    expect(share).toBeGreaterThan(0.05);
    expect(left({})).toBeCloseTo(1 - share, 4);
    expect(left({ ex: 0.5 })).toBeLessThan(1 - share - 0.005);
    expect(left({ ey: 0.5 })).toBeCloseTo(1 - share, 4);
  });

  it.each(BY_PERIMETER)('%s never counts less lost than round the whole column', (code) => {
    const edge = row(code, [BESIDE], { west: 0 });
    if (edge.status !== 'none') expect(edge.figure!.opening!.share).toBeGreaterThanOrEqual(row(code, [BESIDE]).figure!.opening!.share - 1e-9);
  });

  it.each([...STATICS, ...BY_PERIMETER])('%s takes one the joint stands on, wider than the section, as the edge of the slab and no more', (code) => {
    const WIDE: Box = [-3, -1.2, 0, 1.2], FAR: Box = [0.4, -0.15, 0.8, 0.15];
    for (const more of [[], [FAR]]) {
      const inside = row(code, [WIDE, ...more], { ex: 0.05, ey: 0.03 }), rim = row(code, more, { west: 0, ex: 0.05, ey: 0.03 });
      expect(inside.status).toBe(rim.status);
      expect(inside.utilization).toBeCloseTo(rim.utilization, 9);
      expect(inside.utilization).toBeGreaterThan(0);
    }
  });

  it.each(['en1992-1-1', 'nbr6118-2023'] as const)('%s asks for the top steel the section left needs', (code) => {
    const asked = (holes: Box[]) => { const line = row(code, holes, { v: 320 }).verifications.find((k) => k.label.endsWith('punchingRho'))!; return Number(/([\d.]+) %/.exec(line.demand!)![1]); };
    const share = row(code, [BESIDE]).figure!.opening!.share;
    expect(asked([BESIDE]) / asked([])).toBeCloseTo((1 - share) ** -3, 1);
  });

  it('fails where the opening takes what the slab had left', () => {
    const v = 200 / row('aci318-19', [], { v: 200 }).utilization * 0.95;
    expect(row('aci318-19', [], { v }).status).toBe('ok');
    const cut = row('aci318-19', [BESIDE], { v });
    expect(cut.status).toBe('fail');
    expect(cut.verifications.at(-1)).toMatchObject({ ok: false });
  });

  it('is not verified, and says why, where a side is gone and the code’s coefficients are by position', () => {
    for (const code of [...STATICS, ...BY_PERIMETER]) {
      const r = row(code, [[0.35, -0.9, 1, 0.9]]), byPosition = BY_PERIMETER.includes(code);
      expect(r.status === 'none', code).toBe(byPosition);
      if (byPosition) expect(r.verifications.map((k) => k.label), code).toContain('rcSheets.v.punchingOpeningSide');
      else expect(r.utilization, code).toBeGreaterThan(1.5 * row(code, []).utilization);
    }
  });
});

describe('an opening longer towards the column than wide', () => {
  const LONG: Box = [0.35, -0.15, 1.55, 0.15], AS_WIDE: Box = [0.35, -0.3, 0.95, 0.3], ACROSS: Box = [0.8, -0.6, 1.1, 0.6];
  const used = (code: SheetCode, hole: Box) => row(code, [hole], { ex: 0.05 }).utilization;

  it.each(['en1992-1-1', 'bs-en1992-1-1', 'ce2021-concrete', 'ntc2018-concrete', 'nbr6118-2023'] as const)('%s takes it √(l1·l2) wide, from every side, and draws it as it is', (code) => {
    expect(used(code, LONG)).toBeCloseTo(used(code, AS_WIDE), 9);
    const shares = ([[0.35, -0.15, 1.55, 0.15], [-1.55, -0.15, -0.35, 0.15], [-0.15, 0.35, 0.15, 1.55], [-0.15, -1.55, 0.15, -0.35]] as Box[]).map((hole) => row(code, [hole]).figure!.opening!);
    for (const k of shares) expect(k.share).toBeCloseTo(shares[0]!.share, 9);
    expect(Math.max(...shares[0]!.outlines[0]!.map((p) => p.y))).toBeCloseTo(0.15, 9);
  });

  it('leaves one wider than long as it is, and so do the codes that give no such rule', () => {
    const d = 0.168, half = 0.2 + 2 * d, { share } = row('en1992-1-1', [ACROSS]).figure!.opening!;
    const t = 0.6 / 0.8, lost = (x: number) => { let a = 0; const n = 200000; for (let i = 0; i < n; i++) { const w = ((i + 0.5) / n) * (Math.PI / 2); if ((0.2 + 2 * d * Math.sin(w)) / (0.2 + 2 * d * Math.cos(w)) < x) a++; } return (a / n) * Math.PI * d; };
    expect(share).toBeCloseTo((0.4 + 2 * lost(t)) / (1.6 + 4 * Math.PI * d), 4);
    expect(half * t).toBeGreaterThan(0.2);
    for (const code of ['cirsoc201-2025', 'aci318-19', 'ts500-2000'] as const) expect(used(code, LONG), code).toBeLessThan(used(code, AS_WIDE) - 0.01);
  });

  it('in a diagonal hides at least what its own outline does, and one abreast of the column is taken as it stands', () => {
    const wide = (o: Box) => { const k = { outline: [{ x: o[0], y: o[1] }, { x: o[2], y: o[1] }, { x: o[2], y: o[3] }, { x: o[0], y: o[3] }], inStrip: false }; return [k, asWideAsLong([k], 0.4, 0.4, 0.336)[0]!] as const; };
    const [diagonal, grown] = wide([0.35, 0.35, 1.55, 0.65]), [slot, same] = wide([-0.3, 0.35, 3, 0.65]);
    expect(Math.min(...grown.outline.map((p) => p.y))).toBeCloseTo(0.5 - 0.3, 9);
    expect(Math.min(...diagonal.outline.map((p) => p.y))).toBe(0.35);
    expect(same).toBe(slot);
  });
});

describe('how near an opening has to be', () => {
  it('a metre from the face counts within ten thicknesses and not within four', () => {
    for (const code of ['cirsoc201-2025', 'aci318-19'] as const) expect(row(code, [METRE]).figure, code).not.toHaveProperty('opening');
    for (const code of ['nsr10-c-2010', 'e060-2009', 'is456-2000', 'sni2847-2019'] as const) expect(row(code, [METRE]).figure!.opening!.share, code).toBeGreaterThan(0);
  });

  it('is each code’s own', () => {
    expect(openingReach('en1992-1-1', 0.2, 0.17)).toEqual({ reach: 6 * 0.17, clause: '§6.4.2(3)' });
    expect(openingReach('nbr6118-2023', 0.2, 0.17).reach).toBeCloseTo(8 * 0.17, 12);
    expect(openingReach('ts500-2000', 0.2, 0.17).clause).toMatch(/ACI 318-19 §22.6.4.3/);
    expect(openingReach('nsr10-c-2010', 0.2, 0.17)).toEqual({ reach: 2, clause: 'C.11.11.6', strips: true });
    expect(openingReach('cirsoc201-2025', 0.2, 0.17)).toEqual({ reach: 0.8, clause: '§22.6.4.3' });
  });

  it('a thicker slab tried for the same joint reaches the openings it then has near', () => {
    const d = joint([METRE]), first = punchingRowOf(rulesFor('aci318-19'), 'aci318-19', d, ctx, fmt);
    expect(first.demand.joint.openings).toHaveLength(1);
    expect(nearOpenings(first.demand, 'aci318-19', ctx).joint).not.toHaveProperty('openings');
    const thicker = punchingRowOf(rulesFor('aci318-19'), 'aci318-19', { ...first.demand, thickness: 0.32 }, ctx, fmt);
    expect(thicker.figure!.opening!.share).toBeGreaterThan(0);
  });
});

describe('the floor design and the sheet of one slab', () => {
  const floor = (holes: Box[], edition: '2005' | '2025') => {
    const { openings: _o, edges: _e, ...bare } = joint(holes).joint, { nodes, quads } = plan(holes), shells = [...quads.values()].map((k) => ({ ...k, materialId: 1 }));
    const r = runFloorDesign({
      nodes, shells, stresses: shells.map((k) => ({ elementId: k.id, sigmaXx: 0, sigmaYy: 0, tauXy: 0, mx: 20, my: 20, mxy: 0 })), factoredAreaLoad: new Map(shells.map((k) => [k.id, 5])),
      fc: 30, fy: 420, cover: 0.02, maxAggregateSizeMm: 20, wallBarDiameterMm: 12, edition, verifierId: 'test', demandRevision: 1, seismicRequired: false, membersVerified: true, revisions: { analysis: 1, loads: 1, regulation: 1 }, regulationIds: ['cirsoc-201'],
      slabColumns: new Map([[bare.nodeId, bare]]),
    });
    const all = r.assemblies.flatMap((a) => a.families ?? []).flatMap((k) => (k.family === 'slab' ? k.punching : [])).filter((p) => p.nodeId === bare.nodeId);
    expect(all.length).toBeGreaterThan(0);
    return all;
  };

  it('take the same length off the same joint', () => {
    for (const hole of [BESIDE, [0.35, 0.35, 0.9, 0.7], [-0.9, -0.6, -0.4, 0.1]] as Box[]) {
      const sheet = row('cirsoc201-2025', [hole]).figure!;
      for (const p of floor([hole], '2025')) expect(p.openingLoss!).toBeCloseTo(sheet.opening!.share * p.perimeter!.bo, 9);
    }
  });

  it('read the 2005 edition within ten thicknesses, and the 2025 one within four', () => {
    for (const p of floor([METRE], '2025')) expect(p.openingLoss ?? 0).toBe(0);
    for (const p of floor([METRE], '2005')) expect(p.openingLoss!).toBeGreaterThan(0);
  });
});
