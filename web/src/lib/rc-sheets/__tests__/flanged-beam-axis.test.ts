/**
 * The axis a beam's moments are about when its section has a flange. A T of web 25×55 cm and flange 60×12 cm has its
 * centroid (35·12·21,5) / (25·55 + 35·12) = 5,03 cm over mid-depth, by hand; the resistances against the bank's own
 * reference are in `testing/code-differential` (group `beam.flanged`).
 */
import { describe, expect, it } from 'vitest';
import { rulesFor } from '../codes';
import { beamDemands, type DemandInput } from '../demands';
import { groupsArea } from '../bars';
import { makeFmt } from '../format';
import { CIRSOC_LINE } from '../beam-line';
import { centroidRise } from '../moment-axis';
import { SHEET_CODE_LIST, type BarGroup, type BeamAdopted, type SheetCode } from '../types';

const fmt = makeFmt('.'), L = 6, E = (35 * 12 * 21.5) / (25 * 55 + 35 * 12) / 100;
const ctx = { mat: { fc: 25, fy: 420 }, cover: 0.03, stirrupDia: 8, tieDia: 8, diameters: [10, 12, 16, 20, 25], torsion: 'equilibrium' as const };
const TEE = { id: 1, shape: 'T', b: 0.6, h: 0.55, tw: 0.25, tf: 0.12 }, WEB = { id: 1, shape: 'rect', b: 0.25, h: 0.55 };

/** A span bent and pulled the same all along: `pull` kN, `m` kN·m of sagging about the bar's axis. */
function input(section: Record<string, unknown>, pull: number, m: number, more: Partial<DemandInput> = {}): DemandInput {
  const nodes = new Map([[1, { id: 1, x: 0, y: 0, z: 3 }], [2, { id: 2, x: L, y: 0, z: 3 }]]);
  const turned = section.rotation === 180 ? -1 : 1;
  const forces = {
    elementId: 1, length: L, nStart: pull, nEnd: pull, myStart: turned * m, myEnd: turned * m, mzStart: 0, mzEnd: 0, mxStart: 0, mxEnd: 0, vyStart: 0, vyEnd: 0, vzStart: 0, vzEnd: 0,
    hingeStart: false, hingeEnd: false, qYI: 0, qYJ: 0, qZI: 0, qZJ: 0, distributedLoadsY: [], distributedLoadsZ: [], pointLoadsY: [], pointLoadsZ: [],
  };
  return {
    nodes, elements: new Map([[1, { id: 1, nodeI: 1, nodeJ: 2, sectionId: 1 }]]), sections: new Map([[1, section]]), supportNodes: new Set([1, 2]), shells: { nodes },
    groups: [{ id: 1, name: 'V1', kind: 'beam', elements: [1], quads: [], plates: [] }], sets: [{ name: 'U', result: { elementForces: [forces] } }], ...more,
  } as unknown as DemandInput;
}
const slabs = { flangeSides: () => [{ hf: 0.12, clear: 0.35 }, { hf: 0.12, clear: 0.35 }] } as Partial<DemandInput>;
const demand = (...a: Parameters<typeof input>) => beamDemands(input(...a))[0]!;
const row = (code: SheetCode, d: ReturnType<typeof demand>, a?: BeamAdopted) => rulesFor(code).beamRow(d, ctx as never, a as never, fmt);
const combo = (r: ReturnType<typeof row>) => r.verifications.find((v) => v.label === 'rcSheets.v.everyCombo')!;
const cage = (bottom: BarGroup, top: BarGroup): BeamAdopted => ({ bottom: [bottom], top: [top], stirrups: { dia: 8, legs: 2, spacing: 0.1 } });
const thick = { count: 4, dia: 16 }, thin = { count: 2, dia: 10 };

describe('the moments a beam of T section is designed with', () => {
  it('has its centroid where the two rectangles put it', () => {
    expect(centroidRise(0.25, 0.55, { bf: 0.6, hf: 0.12 })).toBeCloseTo(E, 12);
    for (const flange of [undefined, { bf: 0.25, hf: 0.12 }, { bf: 0.6, hf: 0 }]) expect(centroidRise(0.25, 0.55, flange)).toBe(0);
  });

  it('are about mid-depth: a pull along the centroid takes N·e off the sagging moment, a push adds it', () => {
    for (const [pull, m] of [[200, 20], [-200, 125], [200, -60]] as const) {
      const d = demand(TEE, pull, m), middle = m - pull * E;
      expect(d.combos[0]!.mSpan).toBeCloseTo(middle, 9);
      expect(d.span.pos.value).toBeCloseTo(Math.max(0, middle), 9);
      expect(d.negAny.value).toBeCloseTo(Math.max(0, -middle), 9);
      for (const s of d.combos[0]!.stations!) expect(s.m).toBeCloseTo(middle, 9);
      for (const e of d.env!) expect(e.pos - e.neg).toBeCloseTo(middle, 9);
      expect(d.centroidRise!.map((e) => Math.round(e * 1e4))).toEqual([503]);
    }
  });

  it('turn with the section: the flange below, the pull adds sagging', () => {
    expect(demand({ ...TEE, rotation: 180 }, 200, 20).combos[0]!.mSpan).toBeCloseTo(20 + 200 * E, 9);
  });

  it('are about mid-depth too in an inverted L, and in a T upside down, which are designed with their web', () => {
    const L_SHAPE = { ...TEE, shape: 'invL' };
    for (const [section, rise] of [[L_SHAPE, E], [{ ...L_SHAPE, rotation: 180 }, -E], [{ ...TEE, rotation: 180 }, -E]] as const) for (const pull of [200, -200]) {
      const d = demand(section, pull, -60), same = demand(WEB, pull, -60 - pull * rise);
      expect(d.combos[0]!.mSpan).toBeCloseTo(-60 - pull * rise, 9);
      for (const code of SHEET_CODE_LIST) expect(combo(row(code, d, cage(thin, thick))).ratio, code).toBeCloseTo(combo(row(code, same, cage(thin, thick))).ratio!, 9);
    }
  });

  it('carry the amplification of a soft storey on the moment of the analysis alone', () => {
    const d = demand(TEE, 200, 20, { softStorey: () => ({ moment: 2, shear: 1 }), sets: [{ ...input(TEE, 200, 20).sets[0]!, seismic: true }] });
    expect(d.combos[0]!.mSpan).toBeCloseTo(2 * 20 - 200 * E, 9);
  });

  it('are the analysis\' own without axial force, in a rectangle, and where the curvature is read', () => {
    const own = { centroidMoments: true };
    expect(demand(TEE, 0, 40)).toEqual(demand(TEE, 0, 40, own));
    expect(demand(TEE, 200, 40, own).combos[0]!.mSpan).toBe(40);
    for (const more of [{}, slabs]) for (const pull of [200, -200]) expect(demand(WEB, pull, 40, more)).toEqual(demand(WEB, pull, 40, { ...more, ...own }));
  });
});

describe.each(SHEET_CODE_LIST)('a beam with a flange and an axial force under %s', (code) => {
  const stated = (r: ReturnType<typeof row>) => r.steps.flatMap((g) => g.steps).filter((s) => s.label === 'rcSheets.s.momentAxis');

  it('fails the bars above that a pull of 200 kN with 20 kN·m leaves short, and says what axis its moment is about', () => {
    const r = row(code, demand(TEE, 200, 20), cage(thick, thin));
    expect(combo(r).ok).toBe(false);
    expect(combo(r).ratio).toBeGreaterThan(1.25);
    expect(stated(r).length).toBeGreaterThan(0);
    for (const s of stated(r)) expect(s.value).toBe('e = 5.0 cm');
  });

  it('says nothing of the axis without axial force or in a rectangle', () => {
    expect(stated(row(code, demand(TEE, 0, 40), cage(thick, thin)))).toEqual([]);
    expect(stated(row(code, demand(WEB, 200, 40, slabs), cage(thick, thin)))).toEqual([]);
  });

  it('proposes bars that hold, and no less steel below with the pull than without it', () => {
    for (const [section, more] of [[TEE, {}], [WEB, slabs]] as const) {
      const free = row(code, demand(section, 0, 90, more));
      for (const pull of [150, -150]) for (const m of [90, -60]) {
        const r = row(code, demand(section, pull, m, more));
        expect(r.verifications.filter((v) => !v.ok && !v.label.endsWith('NoService')).map((v) => v.label), `${section.shape} ${pull} kN, ${m} kN·m`).toEqual([]);
        expect(combo(row(code, demand(section, pull, m, more), r.adopted)).ok).toBe(true);
        if (pull > 0 && m > 0) expect(groupsArea(r.adopted.bottom)).toBeGreaterThanOrEqual(groupsArea(free.adopted.bottom));
      }
    }
  });
});

describe('CIRSOC 201 and ACI 318-19, whose strength the engine gives about the centroid', () => {
  it('hold in the line what they hold in the span, about mid-depth', () => {
    for (const pull of [100, 200, -200]) {
      const d = demand(WEB, pull, 40, { flangeSides: () => [{ hf: 0.12, clear: 3 }, { hf: 0.12, clear: 3 }] } as never);
      const span = (row('cirsoc201-2025', d, cage(thick, thin)) as unknown as { flexure: Array<{ section: string; sign: string; phiMn: number }> }).flexure.find((f) => f.section === 'span' && f.sign === 'pos')!;
      const [line] = CIRSOC_LINE.moments(ctx as never, [{ demand: d, tension: [thick], compression: [thin], sd: 8, nc: -pull, sagging: true }] as never);
      expect(line).toBeCloseTo(span.phiMn, 9);
    }
  });

  it('hold 100 kN·m, and not the 125 about the centroid, with the slab as flange and 200 kN of pull', () => {
    const d = demand(WEB, 200, 110, { flangeSides: () => [{ hf: 0.12, clear: 3 }, { hf: 0.12, clear: 3 }] } as never);
    for (const code of ['cirsoc201-2025', 'aci318-19'] as const) {
      const r = row(code, d, cage(thick, thin));
      expect(combo(r).ok).toBe(false);
      expect(combo(r).ratio).toBeCloseTo(1.1, 1);
    }
  });
});
