import fc from 'fast-check';
import { beforeAll, describe, expect, it } from 'vitest';
import eurocodeLoads from '../../../../lib/code-profiles/profiles/loads/en-1990-1991.json';
import { REINFORCING_STEELS } from '../../../../lib/data/reinforcing-steels';
import * as engine from '../../../../lib/engine/wasm-solver';
import { loadCodeFor } from '../../../../lib/codes/families';
import type { CombinationCode } from '../../../../lib/codes/families/load-codes';
import { barArea, groupsArea, rowsInTwo } from '../../../../lib/rc-sheets/bars';
import { memberRulesFor, momentOn, type MemberRules } from '../../../../lib/rc-sheets/codes/members';
import { modelStore } from '../../../../lib/store/model.svelte';
import { decompressSnapshot } from '../../../../lib/utils/url-sharing';
import { editorUrl } from '../../share';
import strings from '../locales/en';
import { beamBill, designSection, designSpan, sectionBill, topReach, type Materials } from '../rc/beam-design';
import { TOPICS, gather, headline, topicOf } from '../rc/checks';
import { RC, RC_CODES, rcCodeOfCountry, strengths, type RcCode } from '../rc/codes';
import { columnBill, designColumn } from '../rc/column-design';
import { barMass, costOf, tieMass } from '../rc/cost';
import { beamForEditor, columnForEditor } from '../rc/editor';
import { ENDS, curvesOf, unitResponses } from '../rc/forces';
import { sayBars, sayColumn } from '../rc/labels';
import { FACE, SPACINGS, beamDefaults, columnDefaults, materialsOf, oneColumn, oneGroup, pickable } from '../rc/state';
import { depthsBetween, levelOf, price, scoreOf, sweepDepths } from '../rc/sweep';

const { gamma } = eurocodeLoads.combinations;
const rules = {} as Record<RcCode, MemberRules>;
beforeAll(async () => {
  await engine.initSolver();
  for (const code of RC_CODES) rules[code] = await memberRulesFor(code);
});
const usual = (code: RcCode, member: 0 | 1 = 0): Materials => ({ fc: RC[code].fc, fy: RC[code].steels[0]!.fy, cover: RC[code].cover[member] });
const near = (a: number, b: number, relative: number, note = '') => expect(Math.abs(a - b), `${note} ${a} against ${b}`).toBeLessThanOrEqual(relative * Math.abs(b) + 1e-9);

describe('the forces of the beam', () => {
  it('are those of the closed forms for any length, load and position', () => {
    fc.assert(fc.property(fc.constantFrom(...ENDS), fc.integer({ min: 2, max: 24 }), fc.integer({ min: 0, max: 40 }), fc.integer({ min: 0, max: 60 }), fc.integer({ min: 0, max: 200 }), (ends, half, k, q, p) => {
      const L = half / 2, a = (k / 40) * L, b = L - a;
      const start = { simple: 0, oneEnd: -(q * L * L) / 8 - (p * b * (L * L - b * b)) / (2 * L * L), both: -(q * L * L) / 12 - (p * a * b * b) / (L * L), cantilever: -(q * L * L) / 2 - p * a }[ends];
      const end = ends === 'both' ? -(q * L * L) / 12 - (p * a * a * b) / (L * L) : 0;
      const v0 = ends === 'cantilever' ? q * L + p : (q * L) / 2 + (p * b) / L + (end - start) / L;
      const moment = (x: number) => start + v0 * x - (q * x * x) / 2 - p * Math.max(0, x - a);
      const curves = curvesOf(unitResponses(engine, L, ends, k / 40), { q, p }), size = (q * L * L) / 8 + (p * L) / 4 + 1;
      for (const [x, m] of curves.moment) expect(Math.abs(m - moment(x))).toBeLessThan(1e-6 * size);
      const peak = Math.max(...curves.moment.map(([, m]) => m));
      for (let j = 0; j <= 400; j++) expect(moment((j / 400) * L)).toBeLessThan(peak + 1e-6 * size);
      expect(Math.abs(curves.shear[0]![1] - (a === 0 && p ? v0 - p : v0))).toBeLessThan(1e-6 * size);
    }), { numRuns: 60, seed: 11 });
  });

  it('the top bars reach past the point where the moment changes sign', () => {
    const code = 'cirsoc201-2025', L = 6, d = designSpan(rules[code], code, unitResponses(engine, L, 'both', 0.5), 0.25, 0.5, { dead: 20, live: 10, point: 0 }, usual(code));
    const zero = L * (0.5 - Math.sqrt(1 / 12)), reach = topReach(d, unitResponses(engine, L, 'both', 0.5));
    expect(reach.start).toBeGreaterThanOrEqual(zero + 0.5 - 1e-6);
    expect(reach.start).toBeLessThan(zero + 0.5 + L / 40);
    near(reach.end, reach.start, 1e-6);
  });
});

/** The design moment of a rectangle with bars below, by the stress block of each code. */
function byHand(code: RcCode, b: number, h: number, as: number, dia: number, tie: number, m: Materials): number {
  const d = h - m.cover - tie / 1000 - dia / 2000, MPa = 1000;
  const block = (steel: number, concrete: number) => { const t = as * steel * MPa; return t * (d - t / (concrete * MPa * b) / 2); };
  switch (code) {
    case 'cirsoc201-2025': case 'aci318-19': return 0.9 * block(m.fy, 0.85 * m.fc);
    case 'en1992-1-1': return block(m.fy / 1.15, m.fc / 1.5);
    case 'bs-en1992-1-1': return block(m.fy / 1.15, 0.85 * m.fc / 1.5);
    case 'ts500-2000': return block(m.fy / 1.15, 0.85 * m.fc / 1.5);
    case 'nbr6118-2023': return block(m.fy / 1.15, 0.85 * m.fc / 1.4);
    case 'is456-2000': { const t = 0.87 * m.fy * as * MPa, xu = t / (0.36 * m.fc * MPa * b); return t * (d - 0.42 * xu); }
    case 'tcvn5574-2018': return block({ 300: 260, 400: 350, 500: 435 }[m.fy]!, 0.9 * { 20: 11.5, 25: 14.5, 30: 17 }[m.fc]!);
  }
}

describe.each(RC_CODES)('%s', (code) => {
  it('resists in bending what the stress block of the code gives by hand', () => {
    const m = usual(code), thin = RC[code].bars.find((d) => d >= 12)!;
    for (const [b, h, count, dia] of [[0.2, 0.5, 2, 16], [0.3, 0.6, 3, 20], [0.4, 0.8, 4, 25]] as const) {
      const d = designSection(rules[code], code, b, h, 50, 40, m, { bottom: { count, dia }, top: { count: 2, dia: thin } });
      near(d.capacity.sagging, byHand(code, b, h, count * barArea(dia) * 1e-4, dia, d.bars.stirrups.dia, m), 0.03, `${b}×${h}`);
      const turned = designSection(rules[code], code, b, h, -50, 40, m, { top: { count, dia }, bottom: { count: 2, dia: thin } });
      near(turned.capacity.hogging, d.capacity.sagging, 0.02, 'upside down');
    }
  });

  it('asks for more steel as the moment grows, and says a beam holds only when every check does', () => {
    const m = usual(code);
    let before = 0;
    for (let moment = 10; moment <= 200; moment += 10) {
      const d = designSection(rules[code], code, 0.25, 0.5, moment, 60, m);
      expect(d.row.req.bottom).toBeGreaterThanOrEqual(before - 1e-9);
      before = d.row.req.bottom;
      expect(d.ok).toBe(d.checks.every((c) => c.ok));
      if (d.ok) expect(d.capacity.sagging).toBeGreaterThanOrEqual(moment - 1e-6);
    }
    expect(before).toBeGreaterThan(0);
  });

  it('closer stirrups never use more of the shear strength, and too few fail by shear', () => {
    const m = usual(code), dia = RC[code].ties.find((t) => t >= 8)!;
    const use = (spacing: number, shear = 150) => designSection(rules[code], code, 0.2, 0.5, 60, shear, m, { stirrups: { dia, spacing } }).checks.find((c) => c.topic === 'shear')!;
    expect(use(0.1).ratio).toBeLessThanOrEqual(use(0.15).ratio + 1e-9);
    expect(use(0.15).ratio).toBeLessThanOrEqual(use(0.2).ratio + 1e-9);
    expect(use(0.2, 400).ok).toBe(false);
  });

  it('knows what every check of its sheets is about', () => {
    const lines: string[] = [], m = usual(code), mc = usual(code, 1);
    for (const ends of ENDS) for (const h of [0.2, 0.35, 0.5, 0.95]) {
      lines.push(...designSpan(rules[code], code, unitResponses(engine, ends === 'cantilever' ? 2 : 5, ends, 0.3), 0.2, h, { dead: 15, live: 8, point: 30 }, m).row.verifications.map((v) => v.label));
    }
    for (const [b, h, n, moment, height] of [[0.3, 0.3, 800, 40, 3], [0.2, 0.4, 1200, 80, 3], [0.6, 0.6, 2500, 400, 4], [0.25, 0.25, 300, 60, 8], [0.2, 0.2, 3000, 100, 3], [0.4, 1, 100, 600, 3]] as const) {
      lines.push(...designColumn(rules[code], code, b, h, { n, m: moment, height }, mc).row.verifications.map((v) => v.label));
    }
    expect([...new Set(lines)].filter((label) => topicOf(label) === undefined)).toEqual([]);
  });

  it('a column needs at least the moment it is given, more as it gets taller, and fails past its largest compression', () => {
    const m = usual(code, 1), bars = { dia: 20, nx: 1, ny: 1 };
    const at = (n: number, moment: number, height: number) => designColumn(rules[code], code, 0.35, 0.35, { n, m: moment, height }, m, bars);
    const short = at(700, 60, 2.5), tall = at(700, 60, 6);
    expect(short.needed!).toBeGreaterThanOrEqual(60 * 0.985);
    expect(tall.needed!).toBeGreaterThan(short.needed!);
    near(short.capacity!, momentOn(short.curve, 700)!, 1e-12);
    const over = at(Math.ceil(short.crush) + 50, 10, 2.5);
    expect(over.ok).toBe(false);
    expect(over.capacity).toBeNull();
    expect(short.checks.some((c) => c.topic === 'shear')).toBe(false);
  });

  it('has the steels, the classes and the combinations of the rest of the app', () => {
    for (const s of RC[code].steels) expect(REINFORCING_STEELS.find((r) => r.name === s.name)?.fy, s.name).toBe(s.fy);
    expect(strengths(code).some((c) => c.fc === RC[code].fc)).toBe(true);
    const basis = { 'cirsoc201-2025': 'cirsoc101-2025-basis', 'aci318-19': 'asce7-22-basis', 'en1992-1-1': 'en1990', 'bs-en1992-1-1': 'en1990-uk', 'ts500-2000': 'ts500-2000-basis', 'is456-2000': 'is456-basis', 'nbr6118-2023': 'nbr8681-basis', 'tcvn5574-2018': 'tcvn2737-basis' }[code];
    const present = { L: true, Lr: false, S: false, R: false, W: false, E: false, F: false, H: false };
    const listed = (loadCodeFor(basis) as CombinationCode).strength({ present }).combinations.map(({ terms }) => (['D', 'L'] as const).map((k) => terms.filter((t) => t.symbol === k).reduce((s, t) => s + t.factor, 0)));
    const most = (list: readonly (readonly number[])[], dead: number, live: number) => Math.max(...list.map(([d, l]) => d! * dead + l! * live));
    const eurocode = code === 'en1992-1-1' || code === 'bs-en1992-1-1';
    if (eurocode) expect(RC[code].factors, 'eq. 6.10').toEqual([[gamma.gSup.v, gamma.q.v]]);
    else for (const factors of RC[code].factors) expect(listed, `${factors}`).toContainEqual([...factors]);
    for (const [dead, live] of [[10, 0], [10, 1], [10, 10], [2, 20]] as const) {
      const own = most(RC[code].factors, dead, live), app = most(listed, dead, live);
      expect(own, `D ${dead} L ${live}`).toBeGreaterThanOrEqual(app - 1e-9);
      if (!eurocode) near(own, app, 1e-9, `D ${dead} L ${live}`);
    }
  });

  it('opens in the editor with the moments it was designed for', () => {
    for (const ends of ENDS) for (const [point, at] of [[0, 0.5], [40, 0.25], [40, 1]] as const) {
      const s = { ...beamDefaults(code), ends, span: 4, dead: 12, live: 6, point, at }, m = materialsOf(s, 0);
      const { model, options } = beamForEditor(s, m);
      modelStore.restore(decompressSnapshot(editorUrl(model, 'beam', options).split('#data=')[1]!)!);
      expect(modelStore.combinations.map((c) => c.factors.map((f) => f.factor))).toEqual(RC[code].factors.map((f) => f.filter(Boolean)));
      const solved = engine.solve(modelStore.buildSolverInput(true)!);
      const { moment } = curvesOf(unitResponses(engine, 4, ends, at), { q: 12 + 6 + 25 * s.b * s.h, p: point });
      near(Math.abs(solved.elementForces.find((f) => f.elementId === 1)!.mStart), Math.abs(moment[0]![1]), 5e-3, `${ends} ${point}@${at}`);
      expect([...modelStore.sections.values()][0]).toMatchObject({ shape: 'rect', b: s.b, h: s.h });
    }
    const c = { ...columnDefaults(code), n: 500, m: 70 }, { model, options } = columnForEditor(c, materialsOf(c, 1));
    modelStore.restore(decompressSnapshot(editorUrl(model, 'column', options).split('#data=')[1]!)!);
    const [bar] = engine.solve(modelStore.buildSolverInput(false)!).elementForces;
    near(bar!.nStart, -500, 1e-6);
    near(Math.abs(bar!.mStart), 70, 1e-6);
    near(bar!.mEnd, bar!.mStart, 1e-6, 'the same moment at both ends');
    modelStore.clear();
  });
});

describe('the largest compression of a column', () => {
  it.each(['cirsoc201-2025', 'aci318-19'] as const)('is 0.8 × 0.65 of the squash load by %s', (code) => {
    const m = usual(code, 1), d = designColumn(rules[code], code, 0.4, 0.4, { n: 1000, m: 50, height: 3 }, m, { dia: 20, nx: 1, ny: 1 });
    const steel = 8 * barArea(20) * 1e-4;
    near(d.area, steel * 1e4, 1e-9);
    near(d.crush, 0.8 * 0.65 * 1000 * (0.85 * m.fc * (0.16 - steel) + m.fy * steel), 5e-3);
  });
});

describe('what a check is about', () => {
  const line = (label: string, ok: boolean, ratio?: number) => ({ label: `rcSheets.v.${label}`, ok, clause: '', ratio }) as never;
  it('keeps the worst of each topic and puts what fails first', () => {
    const checks = gather([line('flexPos.span', true, 0.6), line('flexNeg.start', true, 0.9), line('shear', false, 1.2), line('fitTop', true)]);
    expect(checks).toEqual([{ topic: 'shear', ratio: 1.2, ok: false }, { topic: 'bending', ratio: 0.9, ok: true }, { topic: 'fit', ratio: 0, ok: true }]);
    expect(headline(checks).topic).toBe('shear');
  });
  it('calls short steel a lack of minimum only when the strength is there', () => {
    expect(gather([line('flexPos.span', true, 0.9), line('minBottom', false, 1.3)])[0]).toEqual({ topic: 'minimum', ratio: 1.3, ok: false });
    expect(gather([line('flexPos.span', false, 1.4), line('minBottom', false, 1.5)])).toEqual([{ topic: 'bending', ratio: 1.4, ok: false }]);
    expect(gather([line('minBottom', true, 0.8)])).toEqual([{ topic: 'minimum', ratio: 0, ok: true }]);
  });
  it('never hides a failure, not even one it has no name for', () => {
    expect(gather([line('everyCombo', false, 1.1), line('flexPos.span', true, 0.8)]).some((c) => !c.ok)).toBe(true);
    expect(gather([line('everyCombo', false, 1.1), line('shear', false, 1.1)])).toEqual([{ topic: 'shear', ratio: 1.1, ok: false }]);
    expect(gather([line('biaxial', false, 1.3), line('colNoLayout', false)])).toEqual([{ topic: 'bending', ratio: 1.3, ok: false }]);
    expect(gather([line('biaxial', true, 0.9), line('colNoLayout', false)])[0]).toMatchObject({ topic: 'fit', ok: false });
    expect(gather([line('rhoMin', true, 0.4)])).toEqual([{ topic: 'minimum', ratio: 0, ok: true }]);
    expect(gather([line('somethingNew', false)]).some((c) => !c.ok)).toBe(true);
    expect(gather([line('somethingNew', true)])).toEqual([]);
  });
  it('has a name and an advice for every topic', () => {
    for (const topic of TOPICS) for (const key of [`topic.${topic}`, `fail.${topic}`]) expect((strings.concrete as Record<string, string>)[key], key).toBeTruthy();
  });
});

describe('what it costs', () => {
  it('weighs bars, stirrups and a whole beam as by hand', () => {
    near(barMass(16, 1), 1.578, 1e-3);
    near(tieMass(0.3, 0.5, 0.03, 8), 0.3946 * (2 * (0.24 + 0.44) + 0.16), 2e-3);
    const code = 'cirsoc201-2025', m = usual(code), r = unitResponses(engine, 4, 'simple', 0.5);
    const d = designSpan(rules[code], code, r, 0.2, 0.4, { dead: 10, live: 5, point: 0 }, m, { bottom: { count: 3, dia: 16 }, top: { count: 2, dia: 10 }, stirrups: { dia: 8, spacing: 0.2 } });
    const bill = beamBill(d, r, m.cover);
    near(bill.concrete, 0.32, 1e-9);
    near(bill.formwork, 4, 1e-9);
    near(bill.steel, 3 * 4 * 1.578 + 2 * 4 * 0.6165 + 20 * tieMass(0.2, 0.4, m.cover, 8), 2e-3);
    near(costOf(bill, 100), 0.32 + 0.25 * 4 + bill.steel / 100, 1e-12);
    near(sectionBill(d, m.cover).steel * 4, bill.steel, 1e-9);
    const c = designColumn(rules[code], code, 0.3, 0.3, { n: 500, m: 30, height: 3 }, m, { dia: 16, nx: 0, ny: 0 });
    near(columnBill(c, 3, m.cover).concrete, 0.27, 1e-9);
    expect(columnBill(c, 3, m.cover).steel).toBeGreaterThan(4 * 3 * 1.578);
  });

  it('finds the cheapest depth that holds and scores the rest against it', () => {
    expect(depthsBetween(0.2, 0.4)).toEqual([0.2, 0.25, 0.3, 0.35, 0.4]);
    const costs = new Map([[0.2, 3], [0.25, 1], [0.3, 2], [0.35, 2.5]]);
    const steps = sweepDepths([...costs.keys()], (h) => ({ ok: h > 0.22, bill: { concrete: costs.get(h)!, formwork: 0, steel: 0 } }));
    let step = steps.next();
    while (!step.done) step = steps.next();
    const { depths, best } = price(step.value, 100);
    expect(best).toEqual({ h: 0.25, cost: 1, ok: true });
    expect(depths.map((d) => [d.h, d.ok])).toEqual([[0.2, false], [0.25, true], [0.3, true], [0.35, true]]);
    expect([scoreOf(1, best), scoreOf(2, best), scoreOf(0.9, best), scoreOf(5, null)]).toEqual([100, 50, 100, 100]);
    expect([levelOf(true, 95), levelOf(true, 80), levelOf(true, 40), levelOf(false, 95), levelOf(true, null)]).toEqual(['good', 'fair', 'heavy', 'fails', 'good']);
  });

  it('counts bars of one diameter together, the thickest first', () => {
    expect(sayBars([{ count: 2, dia: 16 }, { count: 2, dia: 25 }, { count: 2, dia: 16 }])).toBe('2 Ø25 + 4 Ø16');
    expect(sayBars([])).toBe('–');
    expect(sayColumn({ corner: 20, nx: 1, dx: 20, ny: 2, dy: 16, tieDia: 8, tieSpacing: 0.2 } as never)).toBe('6 Ø20 + 4 Ø16');
  });
});

it('a reader starts with the code of their country', () => {
  expect(['AR', 'BR', 'IN', 'TR', 'GB', 'DE', 'US', 'MX'].map(rcCodeOfCountry)).toEqual(['cirsoc201-2025', 'nbr6118-2023', 'is456-2000', 'ts500-2000', 'bs-en1992-1-1', 'en1992-1-1', 'aci318-19', 'aci318-19']);
});

describe('choosing the bars by hand', () => {
  it('starts from no less steel than the automatic bars, of a diameter and a count the lists have', () => {
    for (const code of RC_CODES) {
      const bars = RC[code].bars.filter((v) => v <= 25), [small, big] = [bars[bars.length - 3]!, bars[bars.length - 1]!];
      for (const groups of [[{ count: 2, dia: big }, { count: 2, dia: small }], [{ count: 2, dia: small }, { count: 2, dia: big }], [{ count: 5, dia: small }, { count: 4, dia: small }], [{ count: 3, dia: bars[0]! }]]) {
        const one = oneGroup(groups, bars);
        expect(groupsArea([one]), `${code} ${JSON.stringify(groups)}`).toBeGreaterThanOrEqual(groupsArea(groups) - 1e-9);
        expect(bars).toContain(one.dia);
        expect(one.count).toBeGreaterThanOrEqual(2);
        expect(one.count).toBeLessThanOrEqual(FACE);
      }
    }
    expect(oneGroup([{ count: 3, dia: 16 }], [12, 16, 20, 25])).toEqual({ count: 3, dia: 16 });
  });

  it('keeps an automatic design that holds holding, in beams and in columns', () => {
    for (const code of RC_CODES) {
      const m = materialsOf(beamDefaults(code), 0), bars = RC[code].bars.filter((v) => v <= 25);
      for (const moment of [40, 110, 180, 260]) {
        const auto = designSection(rules[code], code, 0.3, 0.6, moment, 90, m);
        const own = designSection(rules[code], code, 0.3, 0.6, moment, 90, m, { bottom: oneGroup(auto.bars.bottom, bars), top: oneGroup(auto.bars.top, bars), stirrups: pickable(auto.bars.stirrups) });
        const bending = (d: typeof auto) => d.checks.find((c) => c.topic === 'bending')?.ratio ?? 0;
        if (auto.ok) expect(bending(own), `${code} ${moment}`).toBeLessThanOrEqual(1);
      }
      const c = materialsOf(columnDefaults(code), 1);
      for (const [n, moment] of [[900, 60], [1500, 160], [400, 220]] as const) {
        const auto = designColumn(rules[code], code, 0.4, 0.4, { n, m: moment, height: 3 }, c);
        const own = designColumn(rules[code], code, 0.4, 0.4, { n, m: moment, height: 3 }, c, oneColumn(auto.bars, RC[code].bars));
        if (auto.ok) expect(own.capacity!, `${code} ${n} ${moment}`).toBeGreaterThanOrEqual(auto.capacity! * 0.999);
      }
    }
  });

  it('fits a crowded column in the counts the lists have without losing steel', () => {
    const crowded = { corner: 16, nx: 9, dx: 16, ny: 2, dy: 12, tieDia: 8, tieSpacing: 0.15, inner: { nx: 2, ny: 0, dia: 16 } } as Parameters<typeof oneColumn>[0];
    const one = oneColumn(crowded, [12, 16, 20, 25, 32]);
    expect(one).toEqual({ dia: 20, nx: FACE - 2, ny: 2 });
    expect((4 + 2 * one.nx + 2 * one.ny) * barArea(one.dia)).toBeGreaterThanOrEqual(26 * barArea(16) + 4 * barArea(12));
  });

  it('offers a spacing no wider than the one it starts from', () => {
    expect([0.07, 0.075, 0.16, 0.25, 0.6].map((spacing) => pickable({ dia: 8, spacing }).spacing)).toEqual([0.075, 0.075, 0.15, 0.25, 0.3]);
    expect(SPACINGS).toContain(pickable({ dia: 8, spacing: 0.21 }).spacing);
  });

  it('a face without bars fits', () => expect(rowsInTwo([{ count: 0, dia: 16 }], 0.3, 0.03, 8)).toEqual({ fits: true, rows: [] }));
});
