/**
 * Every catalogue tube, its walls as its tw and tf against main's (none), through the CIRSOC 301
 * member check and the missing-data screen: what the change moves, counted profile by profile.
 */
import { beforeAll, describe, expect, it } from 'vitest';
import { ALL_PROFILES, familyToShape, profileToSectionFull } from '../steel-profiles';
import { missingSteelInputs } from '../../engine/verification-service';
import { checkDeclaredSteelMember } from '../../engine/__tests__/helpers/declared-demands';
import { initSolver } from '../../engine/wasm-solver';

beforeAll(async () => { await initSolver(); });

const material = { fy: 250, fu: 400, e: 200000 };
const allTubes = ALL_PROFILES.filter((p) => { const s = familyToShape(p.family); return (s === 'RHS' || s === 'CHS') && p.t && !p.tw; });
// Every seventh, every family represented: the whole catalogue (3541 tubes) gave the same counts and takes five minutes.
const tubes = allTubes.filter((_, i) => i % 7 === 0);

function verdict(section: ReturnType<typeof profileToSectionFull>) {
  const a = section.a * 1e4; // cm²
  const N = 0.25 * a * 25;
  const v = checkDeclaredSteelMember(1, { Nc: N, Nt: 0, MuStrong: 5, MuWeak: 2, Vu: 10, diagram: [],
    tuples: [{ N, MStrong: 5, MWeak: 2, VStrong: 10, VWeak: 2, comboId: 1, comboName: 'C', t: 0.5 }] } as never, section as never, material, { L: 3, Lb: 3 });
  if (!v) return null;
  const ratios = [v.compression?.ratio, v.flexureZ?.ratio, v.flexureY?.ratio, v.shear?.ratio, v.interaction?.ratio].map((x) => (typeof x === 'number' ? x : null));
  return { status: v.overallStatus, ratios };
}

describe('tube walls as tw and tf (A2)', () => {
  it('give every catalogue tube its wall, and change neither the CIRSOC 301 check nor its missing-data screen, which already read the wall', () => {
    expect(new Set(tubes.map((p) => p.family))).toEqual(new Set(allTubes.map((p) => p.family)));
    let changed = 0, gapsChanged = 0;
    const examples: string[] = [];
    for (const p of tubes) {
      const after = profileToSectionFull(p);
      const before = { ...after, tw: undefined, tf: undefined };
      expect(after.tw).toBeCloseTo(p.t! * 1e-3, 12);
      expect(after.tf).toBeCloseTo(p.t! * 1e-3, 12);
      const a = verdict(after), b = verdict(before);
      if (JSON.stringify(a) !== JSON.stringify(b)) { changed++; if (examples.length < 5) examples.push(`${p.name}: ${JSON.stringify(b)} → ${JSON.stringify(a)}`); }
      const ga = missingSteelInputs(after as never, material as never), gb = missingSteelInputs(before as never, material as never);
      if (JSON.stringify(ga) !== JSON.stringify(gb)) gapsChanged++;
    }
    console.log(JSON.stringify({ tubes: tubes.length, checkChanged: changed, gapsChanged, examples }));
    expect(changed).toBe(0);
    expect(gapsChanged).toBe(0);
  }, 300_000);
});
