/** The anchors of a base: where they stand, what they are given and what each change of them does to the checks. */
import { describe, expect, it } from 'vitest';
import { nutFlats } from '../../anchor-concrete';
import { NBR_ANCHORS } from '../../base-plate-nbr8800';
import { designTypology, sizeTypology, type JointSection, type TypologyContext, type TypologyDesign, type TypologyParams } from '..';

const HEB: JointSection = { name: 'HEB 200', d: 200, bf: 200, tf: 15, tw: 9, A: 78.1, Fy: 275, Fu: 430, shape: 'H' };
const P: TypologyParams = { plateT: 25, boltD: 16, boltGrade: 'A325', rows: 2, weldLeg: 6, anchors: 4, anchorD: 24 };
const foot = (up: number, across: number, more: Partial<TypologyContext> = {}): TypologyContext => ({
  nodeId: 1, origin: { x: 0, y: 0, z: 0 }, support: 'pinned', concreteFc: 25, ...more,
  members: [{ id: 1, kind: 'column', dir: { x: 0, y: 0, z: 1 }, inclination: 90, section: HEB, N: up, V: across, M: 0, released: false }],
});
const of = (d: TypologyDesign, k: string) => d.checks.find((c) => c.labelKey === `joint.typ.check.base.${k}`);
const anchors = (d: TypologyDesign) => d.parts.filter((p) => p.kind === 'anchor').map((p) => ({ x: Math.round(p.center.x * 1000), y: Math.round(p.center.y * 1000), foot: Math.round((p.center.z - p.size[2] / 2) * 1000) }));

describe('the anchors of a base', () => {
  it('stand in two lines of half of them, clear of the column, as far in the concrete as they are given', () => {
    for (const code of ['cirsoc301', 'nbr8800'] as const) for (const count of [4, 6, 8]) for (const anchorD of [20, 24, 36]) {
      const d = designTypology('basePinned', foot(100, 0, { code }), { ...P, anchors: count, anchorD }, 1), at = anchors(d), D = d.params.anchorD!;
      expect(at).toHaveLength(count);
      expect([at.filter((a) => a.x > 0).length, at.filter((a) => a.x < 0).length]).toEqual([count / 2, count / 2]);
      const line = at.filter((a) => a.x > 0).map((a) => a.y).sort((a, b) => a - b);
      for (let i = 1; i < line.length; i++) expect(line[i]! - line[i - 1]!).toBeGreaterThanOrEqual(4 * D - 1);
      expect(at[0]!.x === 0).toBe(false);
      expect(Math.abs(at[0]!.x) - nutFlats(D) / Math.sqrt(3)).toBeGreaterThan(HEB.d / 2);
      expect(-at[0]!.foot - P.plateT).toBe(code === 'nbr8800' ? NBR_ANCHORS.find((r) => r.d === D)!.h1 : 300);
    }
  });
  it('hold an uplift: more of it takes a deeper anchor and a wider head, and never an unresolved base', () => {
    let last = 0;
    for (const up of [1, 20, 60, 100, 200, 300, 400]) {
      const d = sizeTypology('basePinned', foot(up, 5), 1);
      expect([up, d.state]).toEqual([up, 'designed']);
      expect(of(d, 'uplift')!.demand).toBeCloseTo(up / d.params.anchors!, 9);
      const size = d.params.anchorEmbed! * d.params.anchorD!;
      expect(size).toBeGreaterThanOrEqual(last);
      last = size;
    }
    expect(sizeTypology('basePinned', foot(400, 5), 1).params.anchorHead).toBeGreaterThan(nutFlats(30));
  });
  it('are checked at the edge the joint gives', () => {
    const at = (anchorEdge?: number) => designTypology('basePinned', foot(150, 30), { ...P, ...(anchorEdge ? { anchorEdge } : {}) }, 1);
    expect(at().assumptionValues).toMatchObject({ edge: 450, depth: 400, embed: 300 });
    expect(at(150).assumptionValues).toMatchObject({ edge: 150 });
    for (const k of ['breakout', 'breakoutShear']) expect(of(at(150), k)!.ratio).toBeGreaterThan(of(at(), k)!.ratio);
    expect(at(100).state).toBe('exceeded');
    expect(of(at(), 'sideFace')).toBeUndefined();
    expect(of(at(100), 'sideFace')).toBeDefined();
    expect(sizeTypology('basePinned', foot(40, 10), 1, { anchorEdge: 200 })).toMatchObject({ state: 'designed', params: { anchorEdge: 200 }, assumptionValues: { edge: 200 } });
  });
  it('end in the head the joint gives, and the base says which', () => {
    const nut = designTypology('basePinned', foot(100, 0), P, 1), plate = designTypology('basePinned', foot(100, 0), { ...P, anchorHead: 70 }, 1);
    expect(of(plate, 'pullout')!.capacity).toBeGreaterThan(3 * of(nut, 'pullout')!.capacity);
    expect(nut.assumptions).toContain('joint.typ.assume.anchorNut');
    expect([plate.assumptions, plate.assumptionValues]).toEqual([expect.arrayContaining(['joint.typ.assume.anchorPlate']), expect.objectContaining({ side: 70, thickness: 17 })]);
  });
  it('by NBR 8800 are those of Tabela 18, in the concrete it asks for', () => {
    const at = (concreteFc: number, anchorD: number) => designTypology('basePinned', foot(100, 0, { code: 'nbr8800', concreteFc }), { ...P, plateT: 30, anchorD }, 1);
    expect([at(25, 20).params.anchorD, at(25, 24).params.anchorD, at(25, 25).params.anchorD]).toEqual([22, 25, 25]);
    expect(at(25, 24)).toMatchObject({ state: 'designed', assumptions: ['joint.typ.assume.nbrAnchors'] });
    expect([at(20, 24).state, of(at(20, 24), 'anchorConcrete')]).toEqual(['exceeded', expect.objectContaining({ key: 'Tabela 18', demand: 25, capacity: 20 })]);
    expect(at(20, 22).state).toBe('designed');
    for (const up of [20, 200, 500]) {
      const d = sizeTypology('basePinned', foot(up, 20, { code: 'nbr8800', concreteFc: 30 }), 1);
      expect([d.state, NBR_ANCHORS.some((r) => r.d === d.params.anchorD)]).toEqual(['designed', true]);
    }
  });
});

describe('what a base that does not pass lacks', () => {
  const why = (d: TypologyDesign) => [d.state, d.unresolvedKey?.replace('joint.typ.unresolved.', '')];
  const held = (section: JointSection, N: number, V: number, M: number, more: Partial<TypologyContext> = {}): TypologyContext => {
    const c = foot(N, V, { support: 'fixed', ...more });
    return { ...c, members: [{ ...c.members[0]!, section, M }] };
  };
  const tube = (d: number): JointSection => ({ name: `CHS ${d}×30`, d, bf: d, tf: 30, tw: 30, A: (Math.PI * (d - 30) * 30) / 100, Fy: 275, Fu: 430, shape: 'CHS' });

  it('names the anchors, the plate, the concrete, the edge or the fillet, by the check farthest from its limit', () => {
    const at = (ctx: TypologyContext, p: Partial<TypologyParams>) => designTypology('baseFixed', ctx, { ...P, ...p }, 1);
    for (const [d, key, worst] of [
      [at(held(HEB, 400, 5, 0), { anchorD: 20 }), 'baseAnchors', null],
      [at(held(HEB, -900, 5, 0), { plateT: 8 }), 'basePlateThick', 'plate'],
      [at(held(HEB, -9000, 5, 0), { plateT: 200 }), 'baseBearing', 'bearing'],
      [at(held(HEB, -50, 200, 0), { anchors: 8, anchorD: 36, anchorEmbed: 600, anchorEdge: 100 }), 'baseEdge', 'breakoutShear'],
      [at(held(HEB, -900, 5, 60), { plateT: 60, anchors: 8, anchorD: 36, anchorEmbed: 600, anchorEdge: 2000, weldLeg: 3 }), 'baseWeld', null],
      [designTypology('basePinned', foot(20, 5, { code: 'nbr8800', concreteFc: 10 }), P, 1), 'baseConcrete', 'anchorConcrete'],
    ] as const) {
      expect(why(d)).toEqual(['exceeded', key]);
      if (worst) expect(of(d, worst)!.ratio).toBe(Math.max(...d.checks.map((c) => c.ratio)));
    }
  });

  it('keeps the reason after sizing to the limit, and gives none to a base that passes', () => {
    expect(why(sizeTypology('baseFixed', held(HEB, 3000, 900, 0), 1))).toEqual(['exceeded', 'baseAnchors']);
    expect(why(sizeTypology('baseFixed', held(HEB, -300, 10, 30), 1))).toEqual(['designed', undefined]);
  });

  it('takes the foot of a tube of 900 mm that no plate holds as another kind of base, and designs the one a plate does hold', () => {
    expect(why(sizeTypology('baseFixed', held(tube(890), 3000, 2000, 500), 1))[0]).toBe('exceeded');
    expect(why(sizeTypology('baseFixed', held(tube(900), 3000, 2000, 500), 1))).toEqual(['unresolved', 'baseLarge']);
    expect(why(sizeTypology('baseFixed', held(tube(900), -300, 10, 20), 1))).toEqual(['designed', undefined]);
  });
});
