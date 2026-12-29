import { describe, it, expect, beforeAll, beforeEach, vi } from 'vitest';
import { declaredTestDemands } from '../../__tests__/helpers/declared-demands';
import type { SteelMemberDemand } from '../../verification-service';
import { candidates, familyByWeight, I_FAMILIES, lightestPassing, mayPass, verdictFor, type CandidateVerdict, type OptimiseCriteria, type OptimiseMember, type OptimiseResult } from '../profile-optimise';
import type { ProfileFamily } from '../../../data/steel-profiles';
import { initSolver } from '../../wasm-solver';

const checks: Array<{ profile: string; elementId: number; screen: boolean }> = [];

vi.mock('../../verification-service', async (original) => {
  const actual = await original<typeof import('../../verification-service')>();
  return {
    ...actual,
    checkSteelMember: (...args: Parameters<typeof actual.checkSteelMember>) => {
      const s = args[2] as { a: number; iy: number; iz: number; h?: number; b?: number };
      checks.push({ profile: [s.a, s.iy, s.iz, s.h, s.b].join('|'), elementId: args[0], screen: !!args[6]?.screen });
      return actual.checkSteelMember(...args);
    },
  };
});

type Material = { fy?: number; e?: number; fu?: number };
const steel = { fy: 250, fu: 400, e: 200000 };
const zero: SteelMemberDemand = { Nc: 0, Nt: 0, MuStrong: 0, MuWeak: 0, Vu: 0, diagram: [] };

function demandOf(elementId: number, d: SteelMemberDemand): SteelMemberDemand {
  const ns = [...(d.Nc > 0 || d.Nt === 0 ? [d.Nc] : []), ...(d.Nt > 0 ? [-d.Nt] : [])];
  return { ...d, concurrent: ns.map((n, k) => declaredTestDemands([{ elementId, comboId: k, comboName: `manual ${k}`,
    forces: { n: -n, my: d.MuStrong, mz: d.MuWeak, vy: 0, vz: d.Vu, torsion: 0, t: 0, x: 0 } }])[0]!) };
}
const beam = (id: number, M: number, Lb = 3): OptimiseMember => ({ elementId: id, demand: demandOf(id, { ...zero, MuStrong: M, Vu: M / 2 }), lengths: { L: Lb, Lb } });
const unconnectedTie = (id: number, Nt: number): OptimiseMember => ({ elementId: id, demand: demandOf(id, { ...zero, Nt }), lengths: { L: 3, Lb: 3 } });
const range = <T,>(n: number, f: (i: number) => T): T[] => Array.from({ length: n }, (_, k) => f(k + 1));
const ipe200 = () => familyByWeight('IPE').find((p) => p.name === 'IPE 200')!;

interface Case { members: OptimiseMember[]; material?: Material; criteria?: OptimiseCriteria; family?: ProfileFamily }
const CASES: Record<string, () => Case> = {
  'sixteen members, searched whole': () => ({ members: range(16, (i) => beam(i, 20 + 2 * i)) }),
  'seventeen members, searched from the most demanded': () => ({ members: range(17, (i) => beam(i, 20 + 2 * i)) }),
  'a large group': () => ({ members: range(60, (i) => beam(i, 10 + ((i * 37) % 50))) }),
  'every member alike': () => ({ members: range(24, (i) => beam(i, 60)) }),
  'every candidate pruned': () => ({ members: range(24, (i) => beam(i, 5e4)) }),
  'none passes': () => ({ members: range(24, (i) => beam(i, 300 + i, 30)) }),
  'insufficient material data': () => ({ members: range(24, (i) => beam(i, 60)), material: { fy: 250 } }),
  'a member-level refusal': () => ({ members: [...range(23, (i) => beam(i, 60)), unconnectedTie(24, 400)] }),
  'a refusal on a lightly loaded member': () => ({ members: [...range(23, (i) => beam(i, 60 + i)), unconnectedTie(24, 1)] }),
  'a deflection limit': () => ({ members: range(17, (i) => beam(i, 10, 1)), criteria: { deflection: range(17, (i) => ({ elementId: i, v: 0, w: 0.03, direction: 'resultant' as const, limit: 0.02, iy: ipe200().iy * 1e-8, iz: ipe200().iz * 1e-8 })) } }),
  'a 70 % target': () => ({ members: range(17, (i) => beam(i, 20 + 2 * i)), criteria: { target: 0.7 } }),
  'across families': () => ({ members: range(20, (i) => beam(i, 30 + 3 * i)), criteria: { families: ['IPE', 'HEA', 'HEB'] } }),
};
const REFUSALS = ['a member-level refusal', 'a refusal on a lightly loaded member'];
const MODES = { certified: {}, screenOnly: { screenOnly: true } } as const;

function exhaustive(family: ProfileFamily, members: readonly OptimiseMember[], material: Material, criteria: OptimiseCriteria = {}): OptimiseResult {
  let tried = 0, pruned = 0, best: CandidateVerdict | null = null;
  const list = candidates(criteria, family);
  for (const p of list) {
    if (I_FAMILIES.includes(p.family) && !mayPass(p, members, material, criteria.target ?? 1)) { pruned++; continue; }
    let v = verdictFor(p, members, material, criteria, true);
    if (!v) continue;
    tried++;
    if (v.passes) {
      v = verdictFor(p, members, material, criteria, !!criteria.screenOnly);
      if (v?.passes) return { chosen: v, best: v, tried, pruned };
      if (!v) continue;
    }
    if (!best || v.ratio < best.ratio) best = v;
    if (v.memberRefusal) return { chosen: null, best: v, tried, pruned };
  }
  if (!best && list.length > 0) best = verdictFor(list[list.length - 1]!, members, material, criteria, !!criteria.screenOnly);
  return { chosen: null, best, tried, pruned };
}

const summary = (v: CandidateVerdict | null) => v && {
  profile: v.profile.name, ratio: v.ratio, elementId: v.elementId, passes: v.passes,
  ...(v.deflectionRatio !== undefined ? { deflectionRatio: v.deflectionRatio } : {}),
  ...(v.memberRefusal ? { memberRefusal: v.memberRefusal } : {}),
};
const outcome = (r: OptimiseResult) => ({ chosen: summary(r.chosen), best: summary(r.best), tried: r.tried, pruned: r.pruned });

function run(name: string, mode: keyof typeof MODES, search = lightestPassing) {
  const c = CASES[name]!();
  return search(c.family ?? 'IPE', c.members, c.material ?? steel, { ...(c.criteria ?? {}), ...MODES[mode] });
}
const every = Object.keys(CASES).flatMap((name) => (Object.keys(MODES) as Array<keyof typeof MODES>).map((mode) => [name, mode] as const));

beforeAll(async () => { await initSolver(); });
beforeEach(() => { checks.length = 0; });

describe('the search from the most demanded members answers as the exhaustive one', () => {
  it.each(every)('%s, %s: the same profile is chosen, with the same verdict', { timeout: 60_000 }, (name, mode) => {
    expect(outcome(run(name, mode)).chosen).toEqual(outcome(run(name, mode, exhaustive)).chosen);
  });

  it.each(every.filter(([name]) => !REFUSALS.includes(name)))('%s, %s: and the same closest profile when none passes', { timeout: 60_000 }, (name, mode) => {
    expect(outcome(run(name, mode)).best).toEqual(outcome(run(name, mode, exhaustive)).best);
  });

  it.each(every.filter(([name]) => REFUSALS.includes(name)))('%s, %s: a refusal stops it on the first profile whose check reaches the refusing member', { timeout: 60_000 }, (name, mode) => {
    const ranked = run(name, mode), whole = run(name, mode, exhaustive);
    expect(ranked.chosen).toBeNull();
    expect(whole.chosen).toBeNull();
    expect(ranked.best?.memberRefusal).toBe('c301.refuse.noConnection');
    expect(whole.best?.memberRefusal).toBe('c301.refuse.noConnection');
    expect(ranked.best!.profile.weight).toBeGreaterThan(whole.best!.profile.weight);
  });

  it('gives what it gave before its work was reorganised', { timeout: 120_000 }, () => {
    expect(Object.fromEntries(every.map(([name, mode]) => [`${name}, ${mode}`, outcome(run(name, mode))]))).toMatchSnapshot();
  });
});

describe('the search does no check twice', () => {
  it.each(every)('%s, %s: no profile is read on the whole group twice in one mode', { timeout: 60_000 }, (name, mode) => {
    const n = CASES[name]!().members.length;
    checks.length = 0;
    run(name, mode);
    const reads = new Map<string, Map<number, number>>();
    for (const c of checks) {
      const key = `${c.profile}|${c.screen}`;
      const byMember = reads.get(key) ?? new Map<number, number>();
      byMember.set(c.elementId, (byMember.get(c.elementId) ?? 0) + 1);
      reads.set(key, byMember);
    }
    const twice = [...reads].filter(([, byMember]) => byMember.size === n && [...byMember.values()].every((k) => k >= 2)).map(([key]) => key);
    expect(twice).toEqual([]);
  });

  it.each(Object.keys(MODES) as Array<keyof typeof MODES>)('every candidate pruned, %s: only the heaviest is read, once per member', (mode) => {
    checks.length = 0;
    const r = run('every candidate pruned', mode);
    expect(r.tried).toBe(0);
    expect(checks).toHaveLength(24);
    expect(new Set(checks.map((c) => c.profile)).size).toBe(1);
    expect(r.best!.profile).toBe(familyByWeight('IPE').at(-1));
    expect(checks.every((c) => c.screen === (mode === 'screenOnly'))).toBe(true);
  });
});
