/**
 * A ground study built into the engine's model and analysed by it: the model is the one the
 * study describes, and its answers are those soil mechanics gives for it.
 */
import { describe, expect, it } from 'vitest';
import { buildGround, LIMIT_UP_TO, type GroundBuild } from '../build';
import { digestExcavation, digestFooting, digestSlope, stageOf } from '../digest';
import { analyzeGround, groundKernelAvailable, previewGround } from '../kernel';
import { newLayer, newStudy, type ExcavationStudy, type FootingStudy, type SlopeStudy } from '../study';
import { bearingEstimates } from '../theories';

type Built = Extract<GroundBuild, { input: unknown }>;
function built(build: GroundBuild): Built {
  if (!('input' in build)) throw new Error(build.blockedKey);
  return build;
}

const clay = { ...newLayer(1, 'clay'), theory: 'undrainedClay' as const, e: 30000, nu: 0.45, cohesion: 60, friction: 0, dilation: 0, unitWeight: 18, saturatedUnitWeight: null, thickness: 20 };
const footing = (patch: Partial<FootingStudy> = {}): FootingStudy => ({ ...(newStudy('footing', 1, 'F', 'soil') as FootingStudy), mesh: 'coarse', ...patch });

describe('a footing study', () => {
  it('has the engine to ask', () => {
    expect(groundKernelAvailable()).toBe(true);
  });

  it('is a block of concrete at its depth in ground that reaches well beyond it, loaded over its column', () => {
    const b = built(buildGround(footing({ width: 2, depth: 1.5, thickness: 0.5, columnWidth: 0.4, length: 4, loads: [{ name: 'D', n: 800, h: 40, m: 60 }] })));
    const block = b.input.regions.find((r) => r.id === 'footing')!;
    expect(block.outline).toEqual([[-1, -1.5], [1, -1.5], [1, -1], [-1, -1]]);
    expect(b.extent.x1).toBeGreaterThanOrEqual(1 + 8);
    expect(b.extent.y0).toBeLessThanOrEqual(-1.5 - 8);
    const load = b.input.loads![0]!;
    if (load.kind !== 'line') throw new Error('a line load');
    expect(load.from).toEqual([-0.2, -1]);
    const [left, right] = [load.start, load.end!];
    expect(((left[1] + right[1]) / 2) * 0.4).toBeCloseTo(-800 / 4, 9);
    expect(((right[1] - left[1]) * 0.4 ** 2) / 12).toBeCloseTo(60 / 4, 9);
    expect(left[0] * 0.4).toBeCloseTo(40 / 4, 9);
    const mesh = previewGround(b.input);
    const area = mesh.triangles.reduce((sum, t) => {
      const [p, q, r] = t.map((n) => mesh.nodes[n]!) as [[number, number], [number, number], [number, number]];
      return sum + 0.5 * ((q[0] - p[0]) * (r[1] - p[1]) - (r[0] - p[0]) * (q[1] - p[1]));
    }, 0);
    expect(area).toBeCloseTo((b.extent.x1 - b.extent.x0) * -b.extent.y0, 6);
  });

  it('settles under its load, fails where Prandtl says on clay and reports a factor of safety', () => {
    const study = footing({ layers: [clay], width: 2, depth: 0, thickness: 0.4, columnWidth: 2, loads: [{ name: 'D', n: 150, h: 0, m: 0 }] });
    const b = built(buildGround(study));
    if (b.plan.kind !== 'footing') throw new Error('a footing plan');
    const result = analyzeGround(b.input);
    const [one] = digestFooting(study, b.plan, result);
    expect(one!.held).toBe(true);
    expect(one!.settlement!).toBeGreaterThan(0.001);
    expect(one!.settlement!).toBeLessThan(0.05);
    expect(one!.subgradeModulus!).toBeCloseTo(75 / one!.settlement!, 6);
    const prandtl = ((2 + Math.PI) * 60) / 75;
    expect(one!.limitFound).toBe(true);
    expect(one!.limitFactor! / prandtl).toBeGreaterThan(0.97);
    expect(one!.limitFactor! / prandtl).toBeLessThan(1.1);
    expect(one!.limitFactor!).toBeLessThan(LIMIT_UP_TO);
    expect(one!.safety!.factor / prandtl).toBeGreaterThan(0.95);
    expect(one!.safety!.factor / prandtl).toBeLessThan(1.1);
    for (const estimate of bearingEstimates(study, study.loads[0]!)) {
      expect(estimate.loadFactor / prandtl, estimate.theory).toBeGreaterThan(estimate.theory === 'terzaghi' ? 1.05 : 0.999);
      expect(estimate.loadFactor / prandtl, estimate.theory).toBeLessThan(1.12);
    }
  }, 60_000);

  it('tilts towards the side its moment presses and settles further once undrained ground has drained', () => {
    const soft = { ...newLayer(1, 'silt'), e: 8000, nu: 0.3, cohesion: 15, friction: 26, dilation: 0, undrained: true, thickness: 20 };
    const study = footing({ layers: [soft], waterDepth: 1, width: 2.4, depth: 1, loads: [{ name: 'D', n: 200, h: 0, m: 40 }], findLimit: false });
    const b = built(buildGround(study));
    if (b.plan.kind !== 'footing') throw new Error('a footing plan');
    const result = analyzeGround(b.input);
    const [one] = digestFooting(study, b.plan, result);
    expect(one!.held).toBe(true);
    expect(one!.tilt!).toBeGreaterThan(1e-4);
    expect(one!.settlementLong!).toBeGreaterThan(1.3 * one!.settlement!);
    expect(one!.safetyLong).not.toBeNull();
    expect(one!.limitFactor).toBeNull();
    const quick = stageOf(result, b.plan.cases[0]!.load)!;
    expect(Math.max(...quick.fields.excess)).toBeGreaterThan(20);
    expect(Math.max(...stageOf(result, b.plan.cases[0]!.long)!.fields.excess.map(Math.abs))).toBeLessThan(1e-6);
  }, 60_000);

  it('about its axis carries a vertical load only', () => {
    const round = footing({ shape: 'circular', layers: [clay], depth: 0, width: 2, columnWidth: 2, loads: [{ name: 'D', n: 300, h: 0, m: 0 }], findLimit: false });
    const b = built(buildGround(round));
    expect(b.input.kind).toBe('axisymmetric');
    if (b.plan.kind !== 'footing') throw new Error('a footing plan');
    const [one] = digestFooting(round, b.plan, analyzeGround(b.input));
    const cox = (6.05 * 60) / (300 / Math.PI);
    expect(one!.safety!.factor / cox).toBeGreaterThan(0.93);
    expect(one!.safety!.factor / cox).toBeLessThan(1.12);
    expect(buildGround({ ...round, loads: [{ name: 'D', n: 300, h: 0, m: 10 }] })).toEqual({ blockedKey: 'ground.blocked.roundMoment' });
  }, 60_000);

  it('is refused by what it lacks', () => {
    expect(buildGround(footing({ loads: [] }))).toEqual({ blockedKey: 'ground.blocked.noLoads' });
    expect(buildGround(footing({ columnWidth: 5 }))).toEqual({ blockedKey: 'ground.blocked.footing' });
    expect(buildGround(footing({ layers: [] }))).toEqual({ blockedKey: 'ground.blocked.noLayers' });
    expect(buildGround(footing({ layers: [{ ...clay, cohesion: 0 }] }))).toEqual({ blockedKey: 'ground.blocked.noStrength' });
    expect(buildGround(footing({ loads: [{ name: 'W', n: -10, h: 0, m: 0 }] }))).toEqual({ blockedKey: 'ground.blocked.uplift' });
  });
});

describe('a slope study', () => {
  const slope = (patch: Partial<SlopeStudy> = {}): SlopeStudy => ({
    ...(newStudy('slope', 2, 'S', 'soil') as SlopeStudy), mesh: 'coarse', height: 10, run: 20, crest: 12, toe: 6, below: 0,
    layers: [{ ...newLayer(1, 'soil'), e: 1e5, nu: 0.3, cohesion: 10, friction: 20, dilation: 0, unitWeight: 20, saturatedUnitWeight: 20, thickness: 30 }], ...patch,
  });

  it('gives the factor of safety of the charts and less with water in it or a load on its crest', () => {
    const dry = built(buildGround(slope()));
    if (dry.plan.kind !== 'slope') throw new Error('a slope plan');
    const reference = digestSlope(dry.plan, analyzeGround(dry.input));
    expect(reference.held).toBe(true);
    expect(reference.safety!.factor).toBeGreaterThan(1.3);
    expect(reference.safety!.factor).toBeLessThan(1.48);
    const wet = built(buildGround(slope({ waterDepth: 6, below: 2 })));
    if (wet.plan.kind !== 'slope') throw new Error('a slope plan');
    const soaked = digestSlope(wet.plan, analyzeGround(wet.input));
    expect(soaked.safety!.factor).toBeLessThan(reference.safety!.factor - 0.08);
    expect(soaked.safety!.factor).toBeGreaterThan(1);
    const flooded = built(buildGround(slope({ waterDepth: 2, below: 2 })));
    if (flooded.plan.kind !== 'slope') throw new Error('a slope plan');
    const fallen = digestSlope(flooded.plan, analyzeGround(flooded.input));
    expect(fallen.held).toBe(false);
    expect(fallen.safety).toBeNull();
    expect(fallen.message).toContain('%');
    const loaded = built(buildGround(slope({ surcharge: 60, surchargeFrom: 0.5, surchargeWidth: 5 })));
    if (loaded.plan.kind !== 'slope') throw new Error('a slope plan');
    const pressed = digestSlope(loaded.plan, analyzeGround(loaded.input));
    expect(pressed.safety!.factor).toBeLessThan(reference.safety!.factor - 0.03);
    expect(pressed.crest![1]).toBeLessThan(0);
  }, 120_000);

  it('cuts its layers under the face', () => {
    const two = built(buildGround(slope({ below: 4, layers: [{ ...newLayer(1, 'fill'), thickness: 6 }, { ...newLayer(2, 'base'), thickness: 30 }] })));
    const [upper, lower] = two.input.regions;
    expect(upper!.outline).toEqual([[0, 4], [24, 4], [12, 10], [0, 10]]);
    expect(lower!.outline).toEqual([[0, -4], [38, -4], [38, 0], [32, 0], [24, 4], [0, 4]]);
  });
});

describe('an excavation study', () => {
  const excavation = (patch: Partial<ExcavationStudy> = {}): ExcavationStudy => ({ ...(newStudy('excavation', 3, 'E', 'sand') as ExcavationStudy), mesh: 'coarse', ...patch });

  it('is dug level by level behind its wall, with each prop placed once the dig has passed it', () => {
    const study = excavation({ levels: [2, 4.5], props: [{ kind: 'prop', depth: 1, stiffness: 2e6, spacing: 3, prestress: 50, angle: 0, length: 0 }] });
    const b = built(buildGround(study));
    if (b.plan.kind !== 'excavation') throw new Error('an excavation plan');
    expect(b.input.stages.map((s) => s.id)).toEqual(['rest', 'wall', 'dig-0', 'props-0', 'dig-1', 'safety']);
    expect(b.input.stages[3]!.anchors).toEqual([{ id: 'prop-0', prestress: -50 }]);
    expect(b.input.stages[2]!.regions).toEqual(['behind-1', 'pit-1-0', 'pit-1-1']);
    expect(b.input.stages[4]!.regions).toEqual(['behind-1', 'pit-1-0']);
    const result = analyzeGround(b.input);
    const digest = digestExcavation(study, b.plan, result);
    expect(digest.stages.every((s) => s.held)).toBe(true);
    const [first, propped, deep] = digest.stages;
    expect(propped!.props[0]!.force).toBeCloseTo(-50, 6);
    expect(deep!.props[0]!.force).toBeLessThan(-50);
    expect(deep!.moment).toBeGreaterThan(first!.moment);
    expect(deep!.move).toBeGreaterThan(0);
    expect(deep!.settlement).toBeGreaterThanOrEqual(0);
    expect(digest.safety!.factor).toBeGreaterThan(1.2);
  }, 120_000);

  it('lowers the water in the pit to its bottom when asked', () => {
    const b = built(buildGround(excavation({ waterDepth: 1, levels: [3] })));
    expect(b.input.water!.map((w) => [w.id, w.level[0]![1]])).toEqual([['outside', -1], ['inside-0', -3]]);
    const dig = b.input.stages.find((s) => s.id === 'dig-0')!;
    expect(dig.water).toBe('outside');
    expect(dig.regionWater!.every((r) => r.water === 'inside-0' && r.region.startsWith('pit-'))).toBe(true);
    expect(buildGround(excavation({ levels: [3, 2] }))).toEqual({ blockedKey: 'ground.blocked.levels' });
    expect(buildGround(excavation({ wallLength: 4 }))).toEqual({ blockedKey: 'ground.blocked.wall' });
  });
});
