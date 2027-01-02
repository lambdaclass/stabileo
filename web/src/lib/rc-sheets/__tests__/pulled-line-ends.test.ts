/**
 * Two spans of 25×55 cm and 6 m between columns of 30 cm, with a combination that pulls them while
 * they bend less: the bars proposed carry every combination where they are cut, and those that
 * reach the end columns anchor there. Read with the largest moments alone, every code left several of these short.
 */
import { describe, expect, it } from 'vitest';
import { rulesFor } from '../codes';
import { beamDemands } from '../demands';
import { makeFmt } from '../format';
import { SHEET_CODE_LIST, type SheetCode } from '../types';

const fmt = makeFmt('.'), HALF = 0.15;
const ctx = { mat: { fc: 25, fy: 420 }, cover: 0.03, stirrupDia: 8, tieDia: 8, diameters: [10, 12, 16, 20, 25], torsion: 'equilibrium' as const } as never;
type Set = { load: number; pull: number; twist?: number };
const USUAL = { b: 0.25, h: 0.55 };

function lineOf(code: SheetCode, sets: readonly Set[], size = USUAL, lengths: readonly [number, number] = [6, 6]) {
  const nodes = new Map([0, lengths[0], lengths[0] + lengths[1]].map((x, i) => [i + 1, { id: i + 1, x, y: 0, z: 3 }]));
  const forces = ({ load: q, pull, twist = 0 }: Set) => [0, 1].map((k) => {
    const L = lengths[k]!, outer = -q * L * L / 20, inner = -q * Math.max(...lengths) ** 2 / 10, [mi, mj] = k ? [inner, outer] : [outer, inner];
    return {
      elementId: k + 1, length: L, nStart: pull, nEnd: pull, myStart: mi, myEnd: mj, mzStart: 0, mzEnd: 0, mxStart: twist, mxEnd: twist, vyStart: 0, vyEnd: 0, vzStart: q * L / 2 + (mj - mi) / L, vzEnd: -q * L / 2 + (mj - mi) / L,
      hingeStart: false, hingeEnd: false, qYI: 0, qYJ: 0, qZI: -q, qZJ: -q, distributedLoadsY: [], distributedLoadsZ: [], pointLoadsY: [], pointLoadsZ: [],
    };
  });
  const column = { kind: 'column' as const, half: HALF };
  const demands = beamDemands({
    nodes, elements: new Map([1, 2].map((id) => [id, { id, nodeI: id, nodeJ: id + 1, sectionId: 1 }])), supportNodes: new Set([1, 2, 3]), shells: { nodes }, sections: new Map([[1, { id: 1, shape: 'rect', ...size }]]),
    faceOffset: () => HALF, groups: [{ id: 1, name: 'V1', kind: 'beam', elements: [1, 2], quads: [], plates: [] }], sets: sets.map((s, i) => ({ name: `U${i + 1}`, result: { elementForces: forces(s) } })),
  } as unknown as Parameters<typeof beamDemands>[0]).map((d) => ({ ...d, supportHalf: { start: HALF, end: HALF }, ends: { start: column, end: column } }));
  const rules = rulesFor(code), rows = demands.map((d) => rules.beamRow(d, ctx, undefined, fmt));
  const line = rules.beamLine(rows, ctx, undefined, fmt);
  return { rules, line, spans: rows.map((r, k) => rules.beamRow(r.demand, ctx, line.spanAdopted[k]!, fmt)) };
}
const fails = (r: { verifications: Array<{ label: string; ok: boolean }> }) => r.verifications.filter((v) => !v.ok && !v.label.endsWith('NoService')).map((v) => v.label);

describe.each(SHEET_CODE_LIST.filter((code) => !/^(cirsoc|aci318-19)/.test(code)))('a line of two spans pulled by the combination that bends it less, under %s', (code) => {
  it('is proposed with bars that carry both combinations where they stand and anchor in the end columns', () => {
    for (const [load, pull, less] of [[25, 160, 0.6], [25, 160, 0.9], [25, 240, 0.9], [35, 160, 0.9], [35, 240, 0.6], [35, 240, 0.9]] as const) {
      const { line, spans } = lineOf(code, [{ load, pull: 0 }, { load: less * load, pull }]);
      expect([...fails(line), ...spans.flatMap(fails)], `${load} kN/m, ${pull} kN with ${less} of it`).toEqual([]);
    }
  });
});

describe('the steps that make room for the pull', () => {
  const short = ({ line, spans }: ReturnType<typeof lineOf>) => [...fails(line), ...spans.flatMap(fails)];
  const pulled = (code: SheetCode, load: number, pull: number, less: number, size = USUAL, lengths?: readonly [number, number]) => short(lineOf(code, [{ load, pull: 0 }, { load: less * load, pull }], size, lengths));
  it('adds bars to both runs until they hold the pull, where no section carried any moment with the first ones', () => {
    expect(pulled('nbr6118-2023', 15, 240, 0.3)).toEqual([]);
  });
  it('keeps the supports in two diameters where one alone leaves a combination short', () => {
    expect(pulled('en1992-1-1', 15, 320, 0.6)).toEqual([]);
  });
  it('designs the line again with the stirrups it ends with, where those leave it short', () => {
    expect(pulled('is456-2000', 32, 140, 0.5, { b: 0.2, h: 0.4 })).toEqual([]);
  });
  it('lays the faces in more than two layers only where two leave a combination short', () => {
    expect(pulled('ts500-2000', 8, 300, 0.5, { b: 0.2, h: 0.4 })).toEqual([]);
  });
  it('sizes the top bars as they end up, one where those of two supports overlap', () => {
    expect(pulled('en1992-1-1', 20, 200, 0.9, { b: 0.2, h: 0.45 })).toEqual([]);
  });
  it('thins the bars over an inner support that reach the end column of a short span', () => {
    expect(pulled('nsr10-c-2010', 20, 60, 0.9, { b: 0.2, h: 0.45 }, [3, 6])).toEqual([]);
  });
  it('adds the bar a line needs where its only combination pulls it', () => {
    expect(short(lineOf('is456-2000', [{ load: 12, pull: 200 }]))).toEqual([]);
  });
  it('gives NBR 6118 the torsion bars of the hollow section its thickest corner bar leaves', () => {
    const { rules, line, spans } = lineOf('nbr6118-2023', [{ load: 25, pull: 0, twist: 13 }, { load: 15, pull: 160, twist: 13 }]), rows = spans.map((s) => rules.beamRow(s.demand, ctx, undefined, fmt));
    const thick = rules.beamLine(rows, ctx, { ...line.adopted, bottom: { count: 2, dia: 25 } }, fmt).spanAdopted[0]!, own = rows[0]!.proposed.torsionLong;
    const check = (torsionLong: typeof own) => rules.beamRow(rows[0]!.demand, ctx, { ...thick, torsionLong }, fmt).verifications.find((v) => v.label.endsWith('.al'))!;
    expect(own).toEqual({ count: 4, dia: 10 });
    expect(check(own)).toMatchObject({ ok: false, demand: '3.18 cm²', capacity: '3.14 cm²' });
    expect(thick.torsionLong).toEqual({ count: 4, dia: 12 });
    expect(check(thick.torsionLong).ok).toBe(true);
  });
});

describe.each(SHEET_CODE_LIST)('a span whose proposal is known, under %s', (code) => {
  it('is verified with the bars given as when the proposal is searched for again', () => {
    const { rules, line, spans } = lineOf(code, [{ load: 25, pull: 0 }, { load: 15, pull: 160 }]), known = rules.beamRow(spans[0]!.demand, ctx, undefined, fmt).proposed;
    const given = line.spanAdopted[0]!, { verifications, combos, flexure, status } = (rules.beamRow as (...a: unknown[]) => typeof spans[number])(spans[0]!.demand, ctx, given, fmt, known);
    expect({ verifications, combos, flexure, status }).toEqual({ verifications: spans[0]!.verifications, combos: spans[0]!.combos, flexure: spans[0]!.flexure, status: spans[0]!.status });
  });
});
