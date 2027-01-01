/**
 * verify_result's tolerance belongs to the number checked, and each number is backed only by the
 * certificate of its own kind. The cases a magnitude elsewhere in the model used to hide.
 */
import { describe, it, expect } from 'vitest';
import { judge } from '../judgement';
import { session, STEEL, ROLLER_X } from './helpers';

describe('judge: the tolerance of the quantity asked about', () => {
  const base = { tolerancePct: 2, toleranceAbs: 0, bound: null, scale: 1000 };
  it('Codex\'s case: +1 kN claimed as −1 kN where the largest reaction is 1000 kN is not an agreement', () => {
    const j = judge({ ...base, claimed: -1, value: 1 });
    expect(j.verdict).toBe('opposite_sign');
    expect(j.allowed.total).toBeCloseTo(0.02, 12);
    expect(judge({ ...base, claimed: 1.5, value: 1 }).verdict).toBe('disagrees');
    expect(judge({ ...base, claimed: 1.01, value: 1 }).verdict).toBe('agrees');
    expect(judge({ ...base, claimed: -3, value: 1 }).verdict).toBe('disagrees');
  });

  it('is the same at every order of magnitude, from 1e-6 to 1e6', () => {
    for (const k of [1e-6, 1e-3, 1, 1e3, 1e6]) {
      const at = (claimed: number) => judge({ tolerancePct: 2, toleranceAbs: 0, bound: null, scale: 1000 * k, claimed: claimed * k, value: k }).verdict;
      expect([at(1.01), at(1.03), at(-1), at(-1.5)], String(k)).toEqual(['agrees', 'disagrees', 'opposite_sign', 'disagrees']);
    }
  });

  it('a zero value needs an absolute tolerance in the quantity\'s unit, and takes the engine\'s bound as its precision', () => {
    expect(judge({ ...base, claimed: 0.001, value: 0 }).verdict).toBe('disagrees');
    expect(judge({ ...base, claimed: 0.001, value: 0, toleranceAbs: 0.01 }).verdict).toBe('agrees');
    expect(judge({ ...base, claimed: 0, value: 1e-12 }).verdict).toBe('not_comparable');
    expect(judge({ ...base, claimed: 0, value: 1e-12, toleranceAbs: 1e-9 }).verdict).toBe('agrees');
    expect(judge({ ...base, claimed: 0.0004, value: 0.0001, bound: 0.001 }).verdict).toBe('agrees');
    expect(judge({ ...base, claimed: 0.5, value: 0.0001, bound: 0.001 }).verdict).toBe('disagrees');
  });

  it('a proven bound widens the tolerance by exactly the bound, and a result that is not an equilibrium is not compared', () => {
    const j = judge({ ...base, claimed: 103, value: 100, bound: 1.5 });
    expect(j.allowed).toEqual({ relative: 2, absolute: 0, numerical_bound: 1.5, total: 3.5 });
    expect(j.verdict).toBe('agrees');
    expect(judge({ ...base, claimed: 100, value: 100, invalid: 'did not converge' }).verdict).toBe('not_comparable');
  });
});

describe('judge: agrees never contradicts the tolerance it reports', () => {
  const within = (j: ReturnType<typeof judge>) => Math.abs(j.difference) <= j.allowed.total;

  it('Codex\'s near-zero case: +5e-7 against −5e-7 with a 1000 kN reference is not an agreement', () => {
    const j = judge({ claimed: -5e-7, value: 5e-7, scale: 1000, tolerancePct: 2, toleranceAbs: 0, bound: null });
    expect(j.verdict).toBe('opposite_sign');
    expect(Math.abs(j.difference)).toBeGreaterThan(j.allowed.total);
    const noise = judge({ claimed: -5e-10, value: 5e-10, scale: 1000, tolerancePct: 2, toleranceAbs: 0, bound: null });
    expect(noise.verdict).toBe('not_comparable');
    expect(noise.reason).toBe('below_resolution');
    expect(noise.tolerance_abs_needed).toBeCloseTo(1e-9, 18);
    expect(judge({ claimed: -5e-7, value: 5e-7, scale: 1000, tolerancePct: 2, toleranceAbs: 1e-6, bound: null }).verdict).toBe('agrees');
    expect(judge({ claimed: -5e-7, value: 5e-7, scale: 1000, tolerancePct: 2, toleranceAbs: 9e-7, bound: null }).verdict).not.toBe('agrees');
  });

  it('a large reference never decides a small quantity: the same pair is judged the same with scale 1 or 1e9', () => {
    for (const scale of [1, 1e3, 1e6, 1e9]) {
      expect(judge({ claimed: -1, value: 1, scale, tolerancePct: 2, toleranceAbs: 0, bound: null }).verdict, String(scale)).toBe('opposite_sign');
      expect(judge({ claimed: 1.03, value: 1, scale, tolerancePct: 2, toleranceAbs: 0, bound: null }).verdict, String(scale)).toBe('disagrees');
      expect(judge({ claimed: 1.01, value: 1, scale, tolerancePct: 2, toleranceAbs: 0, bound: null }).verdict, String(scale)).toBe('agrees');
    }
  });

  it('opposite signs: agreement only inside the tolerance, opposite_sign only outside the zero band', () => {
    expect(judge({ claimed: -5e-7, value: 5e-7, scale: 1000, tolerancePct: 2, toleranceAbs: 0, bound: 1e-6 }).verdict).toBe('agrees');
    expect(judge({ claimed: -5e-7, value: 5e-7, scale: 1000, tolerancePct: 2, toleranceAbs: 0, bound: 1e-6 }).sign_differs).toBe(false);
    expect(judge({ claimed: -2e-6, value: 2e-6, scale: 1000, tolerancePct: 2, toleranceAbs: 0, bound: 1e-6 }).verdict).toBe('opposite_sign');
    expect(judge({ claimed: -4e-6, value: 2e-6, scale: 1000, tolerancePct: 2, toleranceAbs: 0, bound: 1e-6 }).verdict).toBe('disagrees');
    const o = judge({ claimed: -2e-3, value: 2e-3, scale: 1000, tolerancePct: 2, toleranceAbs: 0, bound: 1e-6 });
    expect(o.verdict).toBe('opposite_sign');
    expect(o.sign_differs).toBe(true);
  });

  it('zeros: an exact zero against an exact zero agrees; a claim of zero against a resolved value is judged on that value', () => {
    expect(judge({ claimed: 0, value: 0, scale: 0, tolerancePct: 0, toleranceAbs: 0, bound: null }).verdict).toBe('agrees');
    expect(judge({ claimed: -0, value: 0, scale: 1000, tolerancePct: 0, toleranceAbs: 0, bound: null }).verdict).toBe('agrees');
    expect(judge({ claimed: 0, value: 0.5, scale: 1000, tolerancePct: 2, toleranceAbs: 0, bound: null }).verdict).toBe('disagrees');
    expect(judge({ claimed: 0, value: 0.5, scale: 1000, tolerancePct: 2, toleranceAbs: 0.5, bound: null }).verdict).toBe('agrees');
    const z = judge({ claimed: 0.001, value: 0, scale: 1000, tolerancePct: 2, toleranceAbs: 0, bound: null });
    expect(z.verdict).toBe('disagrees');
    expect(z.tolerance_abs_needed).toBeCloseTo(0.001, 15);
  });

  it('subnormal numbers carry no sign and no size: they are below resolution, never opposite_sign', () => {
    for (const scale of [0, 1e-310, 1, 1000]) {
      const j = judge({ claimed: -1e-310, value: 1e-310, scale, tolerancePct: 2, toleranceAbs: 0, bound: null });
      expect(j.verdict, String(scale)).toBe('not_comparable');
      expect(j.reason).toBe('below_resolution');
    }
    expect(judge({ claimed: 0, value: 5e-324, scale: 0, tolerancePct: 2, toleranceAbs: 1e-300, bound: null }).verdict).toBe('agrees');
  });

  it('with no certificate the resolution is labelled an estimate; with one it is the proven bound, and both numbers inside it still need the tolerance', () => {
    const none = judge({ claimed: 1, value: 1, scale: 1000, tolerancePct: 2, toleranceAbs: 0, bound: null });
    expect(none.resolution.source).toBe('floating_point_estimate');
    expect(none.resolution.value).toBeCloseTo(1e-9, 20);
    expect(none.allowed.numerical_bound).toBe(0);
    const cert = judge({ claimed: 1, value: 1, scale: 1000, tolerancePct: 2, toleranceAbs: 0, bound: 1e-4 });
    expect(cert.resolution).toEqual({ value: 1e-4, source: 'certificate' });
    expect(judge({ claimed: -9e-5, value: 9e-5, scale: 1000, tolerancePct: 0, toleranceAbs: 0, bound: 1e-4 }).verdict).toBe('disagrees');
    expect(judge({ claimed: 1, value: 1, scale: 1, tolerancePct: 0, toleranceAbs: 0, bound: Number.NaN }).allowed.numerical_bound).toBe(0);
  });

  it('a relative tolerance of 100 % or more never confirms: what falls inside it is inconclusive, the opposite sign said', () => {
    const j = judge({ claimed: -1, value: 1, scale: 1000, tolerancePct: 250, toleranceAbs: 0, bound: null });
    expect(j.verdict).toBe('inconclusive');
    expect(j.sign_differs).toBe(true);
    expect(j.tolerance_admits_opposite_sign).toBe(true);
    expect(j.note).toMatch(/OPPOSITE SIGN/);
    const k = judge({ claimed: 1.2, value: 1, scale: 1000, tolerancePct: 0, toleranceAbs: 5, bound: null });
    expect(k.verdict).toBe('agrees');
    expect(k.tolerance_admits_opposite_sign).toBe(true);
    expect(k.note).toMatch(/Both read as zero to within tolerance_abs/);
    for (const claimed of [-54, 0, 54, 150]) {
      const wide = judge({ claimed, value: 54, scale: 54, tolerancePct: 2, toleranceAbs: 200, bound: 1e-9 });
      expect(wide.verdict, String(claimed)).toBe('inconclusive');
      expect(wide.note).toMatch(/larger than the value itself|as large as the value itself/);
    }
    expect(judge({ claimed: 0, value: 0.003, scale: 54, tolerancePct: 2, toleranceAbs: 0.01, bound: 1e-9 }).verdict).toBe('agrees');
    expect(judge({ claimed: 200, value: 54, scale: 54, tolerancePct: 2, toleranceAbs: 100, bound: 1e-9 }).verdict).toBe('disagrees');
    const p100 = judge({ claimed: 1.2, value: 1, scale: 1000, tolerancePct: 100, toleranceAbs: 0, bound: null });
    expect(p100.verdict).toBe('inconclusive');
    expect(p100.note).toMatch(/would accept zero and the opposite sign too/);
    const zero = judge({ claimed: 0, value: 36, scale: 72, tolerancePct: 100, toleranceAbs: 0, bound: null });
    expect(zero.verdict).toBe('inconclusive');
    const near = judge({ claimed: 1.01, value: 1, scale: 1000, tolerancePct: 2, toleranceAbs: 0, bound: null });
    expect(near.verdict).toBe('agrees');
    expect(near.tolerance_admits_opposite_sign).toBe(false);
    expect(judge({ claimed: 0.97, value: 1, scale: 1000, tolerancePct: 99, toleranceAbs: 0, bound: null }).verdict).toBe('agrees');
  });

  it('numbers that are not finite are not compared', () => {
    expect(judge({ claimed: Number.NaN, value: 1, scale: 1, tolerancePct: 2, toleranceAbs: 0, bound: null }).verdict).toBe('not_comparable');
    expect(judge({ claimed: 1, value: Number.POSITIVE_INFINITY, scale: 1, tolerancePct: 2, toleranceAbs: 0, bound: null }).reason).toBe('not_finite');
  });

  it('over 20 000 pairs from 1e-320 to 1e12, every agrees is inside allowed.total and every opposite_sign has both numbers outside the zero band', () => {
    let seed = 7;
    const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
    const mag = () => 10 ** (-320 + rnd() * 332);
    let agrees = 0, opposite = 0;
    for (let n = 0; n < 20000; n++) {
      const value = (rnd() < 0.5 ? -1 : 1) * mag();
      const claimed = rnd() < 0.3 ? -value * (1 + (rnd() - 0.5) * 0.05) : rnd() < 0.5 ? value * (1 + (rnd() - 0.5) * 0.1) : (rnd() < 0.5 ? -1 : 1) * mag();
      const bound = rnd() < 0.5 ? null : mag();
      const j = judge({ claimed, value, scale: Math.abs(value) * 10 ** (rnd() * 12), tolerancePct: rnd() < 0.2 ? 0 : rnd() * 5, toleranceAbs: rnd() < 0.7 ? 0 : mag(), bound });
      if (j.verdict === 'agrees') { agrees++; expect(within(j)).toBe(true); }
      if (j.verdict === 'opposite_sign') {
        opposite++;
        expect(Math.abs(claimed)).toBeGreaterThan(j.resolution.value);
        expect(Math.abs(value)).toBeGreaterThan(j.resolution.value);
      }
      if (j.verdict === 'disagrees' || j.verdict === 'opposite_sign') expect(within(j)).toBe(false);
    }
    expect(agrees).toBeGreaterThan(1000);
    expect(opposite).toBeGreaterThan(100);
  });
});

/** A beam whose two reactions are 1000 kN and 1 kN: P = 1001 kN at 0.01 m from the pin of a 10.01 m span. */
const lopsided = (k = 1) => ({
  nodes: [{ id: 1, x: 0, y: 0, z: 0 }, { id: 2, x: 0.01, y: 0, z: 0 }, { id: 3, x: 10.01, y: 0, z: 0 }],
  elements: [{ id: 1, type: 'frame', nodeI: 1, nodeJ: 2, sectionId: 1, materialId: 1 }, { id: 2, type: 'frame', nodeI: 2, nodeJ: 3, sectionId: 1, materialId: 1 }],
  materials: [STEEL], sections: [{ id: 1, name: 'HEB 300' }],
  supports: [{ nodeId: 1, type: 'pinned3d' }, { nodeId: 3, type: 'custom3d', dofRestraints: ROLLER_X }],
  load_cases: [{ id: 1, name: 'P', type: 'L' }],
  loads: [{ type: 'nodal3d', data: { nodeId: 2, fz: -1001 * k, caseId: 1 } }],
});

describe('verify_result on a model where one quantity is a thousand times another', () => {
  it('reactions: the 1 kN reaction is judged on its own size, with its own certificate', async () => {
    const { call } = session();
    await call('create_model', lopsided());
    await call('set_combinations', { combinations: [{ name: 'P', factors: { P: 1 } }] });
    await call('solve', { self_weight: false });
    const v = await call('verify_result', { claims: [
      { quantity: 'reaction', node: 3, component: 'fz', combination: 'P', value: -1 },
      { quantity: 'reaction', node: 3, component: 'fz', combination: 'P', value: 1.5 },
      { quantity: 'reaction', node: 3, component: 'fz', combination: 'P', value: 1.01 },
      { quantity: 'reaction', node: 1, component: 'fz', combination: 'P', value: 1000 },
      { quantity: 'reactions_sum', component: 'fz', combination: 'P', value: 1001 },
    ] });
    expect(v.checks.map((c: any) => c.verdict)).toEqual(['opposite_sign', 'disagrees', 'agrees', 'agrees', 'agrees']);
    expect(v.checks[0].stabileo).toBeCloseTo(1, 9);
    expect(v.checks[0].sign_convention).toMatch(/support exerts on the structure/);
    expect(v.checks[3].evidence.certificate).toBe('reaction');
    expect(v.checks[4].evidence.certificate).toBe('reaction_sum');
    expect(v.checks[4].evidence.bound).toBeGreaterThanOrEqual(v.checks[3].evidence.bound);
  });

  it('member forces and moments: end values take the end-force bound, extremes the diagram bound; a small shear is not hidden by a large one', async () => {
    const { call } = session();
    await call('create_model', lopsided());
    await call('set_combinations', { combinations: [{ name: 'P', factors: { P: 1 } }] });
    await call('solve', { self_weight: false });
    const m = await call('member_results', { members: [1, 2], combination: 'P' });
    const short = m.result.members.find((x: any) => x.member === 2);
    const vz = short.ends.Vz_kN[1];
    expect(Math.abs(vz)).toBeCloseTo(1, 6);
    expect(short.ends_evidence.certificate).toBe('member_end_force');
    expect(short.extremes_evidence.certificate).toBe('diagram_extreme');
    const v = await call('verify_result', { claims: [
      { quantity: 'member_force', member: 2, component: 'Vz', at: 'end', combination: 'P', value: -vz },
      { quantity: 'member_force', member: 2, component: 'Vz', at: 'end', combination: 'P', value: vz * 1.01 },
      { quantity: 'member_force', member: 2, component: 'My', at: 'absmax', combination: 'P', value: 1000 * 0.01 * 0.999 },
    ] });
    expect(v.checks.map((c: any) => c.verdict)).toEqual(['opposite_sign', 'agrees', 'agrees']);
    expect(v.checks[0].evidence.certificate).toBe('member_end_force');
    expect(v.checks[2].evidence.certificate).toBe('diagram_extreme');
  });

  it('displacements and rotations: a node near the pin is judged on its own small value, in mm and mrad', async () => {
    const { call } = session();
    await call('create_model', lopsided());
    await call('set_combinations', { combinations: [{ name: 'P', factors: { P: 1 } }] });
    await call('solve', { self_weight: false });
    const d = (await call('node_results', { nodes: [2, 3], combination: 'P' })).result.displacements;
    const uz2 = d.find((x: any) => x.node === 2).uz_mm, ry3 = d.find((x: any) => x.node === 3).ry_mrad;
    const v = await call('verify_result', { claims: [
      { quantity: 'displacement', node: 2, component: 'uz', combination: 'P', value: -uz2 },
      { quantity: 'displacement', node: 2, component: 'uz', combination: 'P', value: uz2 * 1.05 },
      { quantity: 'displacement', node: 3, component: 'ry', combination: 'P', value: ry3 },
    ] });
    expect(v.checks.map((c: any) => c.verdict)).toEqual(['opposite_sign', 'disagrees', 'agrees']);
    expect(v.checks[0].evidence.certificate).toBe('displacement');
    expect(v.checks[2].unit).toBe('mrad');
  });

  it('the verdicts do not change when every load is scaled by 1e-3 or 1e3', async () => {
    const verdicts = [];
    for (const k of [1e-3, 1, 1e3]) {
      const { call } = session();
      await call('create_model', lopsided(k));
      await call('set_combinations', { combinations: [{ name: 'P', factors: { P: 1 } }] });
      await call('solve', { self_weight: false });
      const v = await call('verify_result', { claims: [
        { quantity: 'reaction', node: 3, component: 'fz', combination: 'P', value: -k },
        { quantity: 'reaction', node: 3, component: 'fz', combination: 'P', value: 1.5 * k },
        { quantity: 'reaction', node: 3, component: 'fz', combination: 'P', value: 1.01 * k },
      ] });
      verdicts.push(v.checks.map((c: any) => c.verdict));
    }
    expect(verdicts).toEqual(Array(3).fill(['opposite_sign', 'disagrees', 'agrees']));
  });
});

describe('verify_result: full precision, the rounded value, and no certificate', () => {
  it('a claim equal to the value as shown (6 significant figures) is compared at full precision and says so', async () => {
    const { call } = session();
    await call('create_model', lopsided());
    await call('set_combinations', { combinations: [{ name: 'P', factors: { P: 1 } }] });
    await call('solve', { self_weight: false });
    const n = await call('node_results', { nodes: [2], combination: 'P' });
    const shown = n.result.displacements[0].uz_mm;
    const v = await call('verify_result', { claims: [
      { quantity: 'displacement', node: 2, component: 'uz', combination: 'P', value: shown, tolerance_pct: 0 },
      { quantity: 'displacement', node: 2, component: 'uz', combination: 'P', value: shown, tolerance_pct: 0.0005 },
    ] });
    const [exact, loose] = v.checks;
    expect(exact.stabileo_shown).toBe(shown);
    expect(Math.abs(exact.difference)).toBeLessThanOrEqual(Math.abs(exact.stabileo) * 5e-6);
    if (exact.verdict === 'agrees') expect(Math.abs(exact.difference)).toBeLessThanOrEqual(exact.allowed.total);
    else expect(exact.rounding).toMatch(/6 significant figures/);
    expect(loose.verdict).toBe('agrees');
    for (const c of v.checks) if (c.verdict === 'agrees') expect(Math.abs(c.difference)).toBeLessThanOrEqual(c.allowed.total);
  });

  it('without a certificate (several cases, no combinations) the bound is zero, the resolution an estimate, and a horizontal reaction of zero needs tolerance_abs', async () => {
    const { call } = session();
    const twoCases = { ...lopsided(), load_cases: [{ id: 1, name: 'P', type: 'L' }, { id: 2, name: 'Q', type: 'L' }], loads: [...lopsided().loads, { type: 'nodal3d', data: { nodeId: 2, fz: -1, caseId: 2 } }] };
    await call('create_model', twoCases);
    await call('solve', { self_weight: false });
    const v = await call('verify_result', { claims: [
      { quantity: 'reaction', node: 1, component: 'fx', case: 'P', value: 0 },
      { quantity: 'reaction', node: 1, component: 'fx', case: 'P', value: 0, tolerance_abs: 1e-6 },
      { quantity: 'reaction', node: 3, component: 'fz', case: 'P', value: -1 },
    ] });
    expect(v.checks[0].evidence.status).toBe('not_computed');
    expect(v.checks[0].allowed.numerical_bound).toBe(0);
    expect(v.checks[0].resolution.source).toBe('floating_point_estimate');
    expect(['agrees', 'not_comparable']).toContain(v.checks[0].verdict);
    if (v.checks[0].verdict === 'not_comparable') expect(v.checks[0].tolerance_abs_needed).toBeGreaterThan(0);
    expect(v.checks[1].verdict).toBe('agrees');
    expect(v.checks[2].verdict).toBe('opposite_sign');
    expect(v.every_compared_value_certified).toBe(false);
  });
});

describe('frequencies and buckling factors', () => {
  const column = (n = 10, L = 5) => ({
    nodes: Array.from({ length: n + 1 }, (_, i) => ({ id: i + 1, x: 0, y: 0, z: (L * i) / n })),
    elements: Array.from({ length: n }, (_, i) => ({ id: i + 1, type: 'frame', nodeI: i + 1, nodeJ: i + 2, sectionId: 1, materialId: 1 })),
    materials: [STEEL], sections: [{ id: 1, name: 'HEB 200' }],
    supports: [{ nodeId: 1, type: 'custom3d', dofRestraints: { tx: true, ty: true, tz: true, rx: false, ry: false, rz: true } }, { nodeId: n + 1, type: 'custom3d', dofRestraints: { tx: true, ty: true, tz: false, rx: false, ry: false, rz: false } }],
    loads: [{ type: 'nodal3d', data: { nodeId: n + 1, fz: -100, caseId: 1 } }],
  });

  it('a frequency is compared at full precision against its own enclosure, and a 5 % error disagrees', { timeout: 60_000 }, async () => {
    const { call } = session();
    await call('create_model', column());
    const m = await call('modal', { modes: 2 });
    const f = m.global_modes[0];
    const v = await call('verify_result', { claims: [
      { quantity: 'frequency', mode: f.mode, value: f.frequency_hz },
      { quantity: 'frequency', mode: f.mode, value: f.frequency_hz * 1.05 },
    ] });
    expect(v.checks.map((c: any) => c.verdict)).toEqual(['agrees', 'disagrees']);
    expect(Math.abs(v.checks[0].stabileo - f.frequency_hz)).toBeLessThanOrEqual(Math.abs(f.frequency_hz) * 5e-6);
    if (m.verification.status === 'certified' && f.enclosure_hz?.[1] !== null) expect(v.checks[0].evidence.certificate).toBe('frequency_enclosure');
    else expect(v.checks[0].evidence.status).not.toBe('certified');
  });

  it('only the first buckling factor can carry a certificate; the second never claims one', async () => {
    const { call } = session();
    await call('create_model', column());
    const b = await call('buckling', { case: 1, modes: 2, self_weight: false });
    expect(b.verification.covers).toMatch(/first load factor only/);
    const v = await call('verify_result', { claims: [
      { quantity: 'buckling_factor', case: 1, mode: 1, value: b.load_factors[0] },
      { quantity: 'buckling_factor', case: 1, mode: 2, value: b.load_factors[1] },
      { quantity: 'buckling_factor', case: 1, mode: 1, value: b.load_factors[0] * 1.1 },
    ] });
    expect(v.checks.map((c: any) => c.verdict)).toEqual(['agrees', 'agrees', 'disagrees']);
    expect(v.checks[1].evidence.status).toBe('not_certified');
    expect(v.checks[1].evidence.reason).toMatch(/first buckling factor only/);
  });
});

describe('evidence never borrows another kind\'s certificate', () => {
  it('solve lists the displacement bound for displacements, reaction bounds for reaction sums, diagram bounds for the governing forces', async () => {
    const { call } = session();
    await call('create_model', lopsided());
    await call('set_combinations', { combinations: [{ name: 'P', factors: { P: 1 } }] });
    const s = await call('solve', { self_weight: false });
    const c = s.combinations[0];
    expect(c.verification.covers).toMatch(/displacements of every node; reactions and forces carry their own evidence/);
    expect(c.largest_displacement.evidence.certificate).toBe('displacement');
    expect(c.reactions_sum_evidence.fz.certificate).toBe('reaction_sum');
    for (const g of Object.values(c.governing_forces) as any[]) expect(g.evidence.certificate).toBe('diagram_extreme');
  });

  it('with several cases and no combinations every number says it is not certified, and why', async () => {
    const { call } = session();
    const twoCases = { ...lopsided(), load_cases: [{ id: 1, name: 'P', type: 'L' }, { id: 2, name: 'Q', type: 'L' }], loads: [...lopsided().loads, { type: 'nodal3d', data: { nodeId: 2, fz: -1, caseId: 2 } }] };
    await call('create_model', twoCases);
    await call('solve', { self_weight: false });
    const n = await call('node_results', { nodes: [1], case: 'P' });
    expect(n.result.reactions[0].evidence.status).toBe('not_computed');
    expect(n.result.reactions[0].evidence.reason).toMatch(/add combinations/);
    expect(n.result.displacements_evidence.translations.status).toBe('not_computed');
  });
});
