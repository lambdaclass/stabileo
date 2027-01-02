import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { AR_CABA } from '../permit/codes/ar-caba';
import type { Facts, Known, Scalar } from '../permit/logic';
import { NONE, review, type Subject, type SubjectKind, type Verdict } from '../permit/rules';
import { REFERENCE } from './permit-reference';

const TODAY = '2027-01-01';
const known = (o: Record<string, Scalar>): Record<string, Known> => Object.fromEntries(Object.entries(o).map(([k, value]) => [k, { value }]));
const LOT = { unit: 'usam', street: 17.32, lotWidth: 10, lotDepth: 40, blockDepth: 100, blockSpecial: false, corner: false, nearCorner: false, innerGiven: false, basementGiven: false, dwellings: 8, minimalDwellings: 2, storeysOver: 4 };
const BASE: Record<SubjectKind, Record<string, Scalar>> = {
  project: {},
  storey: { top: 12, base: 9, ground: false, serves: false, front: 0, rear: 20, left: 0, right: 0, freeHeight: 2.7, storeyHeight: 3 },
  basement: { rear: 20, parking: false },
  balcony: { faces: 'street', reach: 1, toBack: 39, toSide: 0.5 },
  court: { area: 30, side: 4.5 },
  room: { purpose: 'living', class: '1', area: 16, side: 3.5, width: 3.5, ratio: 1.3, base: 3, height: 2.7, underBeams: 2.4, uneven: false, litOpen: 4, litCovered: 0, litCourt: 0, airOpen: 1, airCourt: 0, overhang: 0, facing: NONE, litFromShortSide: false, cross: false, minimal: false, persons: 12, doorsClear: 0.82 },
  dwelling: { firstRooms: 1, thirdRooms: 1, kitchens: 1, baths: 1, permanent: 30, minimal: false, firstSide: 3, firstArea: 18, thirdSide: 3, thirdArea: 12, openArea: 4, openSide: 1.3, storageArea: 1.5, storageSide: 0.6 },
  door: { hole: 0.9, clearWidth: 0.82, clearHeight: 2.02 },
  stair: { width: 1.2, within: 'building', riserHigh: 0.17, riserLow: 0.17, treadLong: 0.28, treadShort: 0.28, flightRisers: 9 },
};
function run(kind: SubjectKind, own: Record<string, Scalar> = {}, lot: Record<string, Scalar> = {}, without: string[] = []) {
  const drop = (f: Facts): Facts => Object.fromEntries(Object.entries(f).filter(([k]) => !without.includes(k)));
  const project: Subject = { kind: 'project', id: 'p', name: '', uids: [], facts: drop(known({ ...LOT, ...lot, ...(kind === 'project' ? own : {}) })) };
  const list = kind === 'project' ? [project] : [project, { kind, id: 's', name: '', uids: ['s'], facts: drop(known({ ...BASE[kind], ...own })) }];
  return review(AR_CABA, list, TODAY).findings.filter((f) => f.subject.kind === kind);
}
const verdict = (rule: string, kind: SubjectKind, own: Record<string, Scalar> = {}, lot: Record<string, Scalar> = {}): Verdict | 'silent' => run(kind, own, lot).find((f) => f.rule.id === rule)?.verdict ?? 'silent';

/** Every limit read, as the article gives it, and a value just past it. */
const LIMITS: Array<[string, SubjectKind, Record<string, Scalar>, Record<string, Scalar>, Record<string, Scalar>]> = [
  ...Object.entries({ ca: 38, cm: 31.2, usaa: 22.8, usam: 17.2, usab2: 14.6, usab1: 12, usab0: 9 }).map(([unit, h]) => ['height', 'storey', { unit }, { top: h }, { top: h + 0.01 }] as (typeof LIMITS)[number]),
  ['firstSetback', 'storey', {}, { front: 2, top: 20.2 }, { front: 2, top: 20.21 }],
  ['firstSetback', 'storey', {}, { front: 4, rear: 22, top: 20.2 }, { front: 4, rear: 22, top: 20.21 }],
  ['limitPlane', 'storey', {}, { front: 4, rear: 21, top: 24.2 }, { front: 4, rear: 21, top: 24.21 }],
  ['overLimit', 'storey', {}, { serves: true, top: 27.45 }, { serves: true, top: 27.46 }],
  ['overLimit', 'storey', { unit: 'usab1' }, { serves: true, top: 14.5 }, { serves: true, top: 14.51 }],
  ['groundHeight', 'storey', {}, { ground: true, freeHeight: 3, storeyHeight: 3 }, { ground: true, freeHeight: 2.7, storeyHeight: 2.99 }],
  ['groundHeight', 'storey', { unit: 'usab2' }, { ground: true, freeHeight: 2.6, storeyHeight: 2.6 }, { ground: true, freeHeight: 2.4, storeyHeight: 2.59 }],
  ['groundLevel', 'storey', {}, { ground: true, base: 0 }, { ground: true, base: -0.01 }],
  ['street', 'storey', {}, { front: 0 }, { front: -0.01 }],
  ['rear', 'storey', {}, { rear: 25 }, { rear: 25.01 }],
  ['rear', 'storey', { blockDepth: 62 }, { rear: 16 }, { rear: 16.01 }],
  ['rear', 'storey', { lotDepth: 22 }, { rear: 16 }, { rear: 16.01 }],
  ['rear', 'storey', { lotDepth: 22, unit: 'ca' }, { rear: 14, top: 9 }, { rear: 14.01, top: 9 }],
  ['rear', 'storey', { lotDepth: 22, unit: 'usab0' }, { rear: 18, top: 8 }, { rear: 18.01, top: 8 }],
  ['rear', 'storey', { unit: 'cm', blockDepth: 90 }, { rear: 30, top: 6 }, { rear: 30.01, top: 6 }],
  ['rear', 'storey', { unit: 'cm', blockDepth: 90 }, { rear: 30, top: 6 }, { rear: 30, top: 6.01 }],
  ['basement', 'basement', { blockDepth: 90 }, { rear: 30 }, { rear: 30.01 }],
  ['sides', 'storey', {}, { left: 0 }, { left: 0.01 }], ['sides', 'storey', {}, { left: 0 }, { left: -0.01 }], ['sides', 'storey', {}, { right: 0 }, { right: 0.01 }],
  ['court', 'court', {}, { area: 26, side: 4 }, { area: 25.98, side: 4 }], ['court', 'court', {}, { area: 26, side: 4 }, { area: 30, side: 3.99 }],
  ['court', 'court', { unit: 'usab2' }, { area: 20 }, { area: 19.98 }],
  ['frontBalcony', 'balcony', { street: 29.9 }, { reach: 1.5 }, { reach: 1.51 }], ['frontBalcony', 'balcony', { street: 30 }, { reach: 2 }, { reach: 2.01 }],
  ['frontBalcony', 'balcony', { street: 12 }, { reach: 1 }, { reach: 1.01 }], ['frontBalcony', 'balcony', {}, { toSide: 0.3 }, { toSide: 0.29 }],
  ['rearBalcony', 'balcony', {}, { faces: 'rear', reach: 26.5, toBack: 13.5 }, { faces: 'rear', reach: 26.51, toBack: 13.49 }],
  ['rearBalcony', 'balcony', { lotDepth: 29 }, { faces: 'rear', reach: 26, toBack: 3 }, { faces: 'rear', reach: 26.01, toBack: 2.99 }],
  ['roomHeight', 'room', {}, { height: 2.6 }, { height: 2.59 }], ['roomHeight', 'room', {}, { underBeams: 2.1 }, { underBeams: 2.09 }],
  ['roomHeight', 'room', {}, { class: '2', area: 3, height: 2.1 }, { class: '2', area: 3.01, height: 2.1 }], ['roomHeight', 'room', {}, { class: '2', area: 5, height: 2.3 }, { class: '2', area: 5, height: 2.29 }],
  ['roomHeight', 'room', {}, { class: '3', area: 16, height: 2.4 }, { class: '3', area: 16.01, height: 2.4 }], ['roomHeight', 'room', {}, { class: '4', area: 16, height: 2.1 }, { class: '4', area: 16.01, height: 2.1 }],
  ['roomHeight', 'room', {}, { class: '5', area: 30, height: 2.3 }, { class: '5', area: 30.01, height: 2.3 }],
  ['needs', 'dwelling', {}, {}, { firstRooms: 0 }], ['needs', 'dwelling', {}, {}, { kitchens: 0 }], ['needs', 'dwelling', {}, {}, { baths: 0 }],
  ['onlyRoom', 'dwelling', {}, { thirdRooms: 0, permanent: 18, firstSide: 2.8 }, { thirdRooms: 0, permanent: 17.98, firstSide: 2.8 }], ['onlyRoom', 'dwelling', {}, { thirdRooms: 0, firstSide: 2.8 }, { thirdRooms: 0, firstSide: 2.79 }],
  ['rooms', 'dwelling', {}, { firstSide: 2.8, thirdSide: 2.5, firstArea: 8, thirdArea: 7 }, { firstSide: 2.8, thirdSide: 2.49, firstArea: 8, thirdArea: 7 }],
  ['rooms', 'dwelling', {}, { thirdSide: 2.25, thirdArea: 7.5, firstArea: 9 }, { thirdSide: 2.24, thirdArea: 7.5, firstArea: 9 }], ['rooms', 'dwelling', {}, { thirdSide: 2.3, thirdArea: 7.5 }, { thirdSide: 2.3, thirdArea: 7.48 }],
  ['minimalRooms', 'dwelling', {}, { minimal: true, permanent: 18, firstArea: 9, thirdArea: 7.5, firstSide: 2.8, thirdSide: 2.5 }, { minimal: true, permanent: 17.98, firstArea: 9, thirdArea: 7.5, firstSide: 2.8, thirdSide: 2.5 }],
  ['minimalRooms', 'dwelling', {}, { minimal: true, thirdSide: 2.5 }, { minimal: true, thirdSide: 2.4 }],
  ['expansion', 'dwelling', {}, { minimal: true, openArea: 1.5, openSide: 1.2 }, { minimal: true, openArea: 1.48, openSide: 1.2 }], ['expansion', 'dwelling', {}, { minimal: true, openSide: 1.2 }, { minimal: true, openSide: 1.19 }],
  ['minimalShare', 'project', {}, { dwellings: 4, minimalDwellings: 2 }, { dwellings: 5, minimalDwellings: 3 }],
  ['storage', 'dwelling', {}, { storageArea: 1 }, { storageArea: 0.98 }], ['storage', 'dwelling', {}, { storageSide: 0.6 }, { storageSide: 0.59 }],
  ['kitchen', 'room', {}, { purpose: 'kitchen', area: 3, side: 1.5 }, { purpose: 'kitchen', area: 2.98, side: 1.5 }], ['kitchen', 'room', {}, { purpose: 'cooking', side: 1.5 }, { purpose: 'cooking', side: 1.49 }],
  ['kitchenAir', 'room', {}, { purpose: 'kitchen', litOpen: 0, litCourt: 0.5, airOpen: 0, airCourt: 0.35 }, { purpose: 'kitchen', litOpen: 0, litCourt: 0.5, airOpen: 0, airCourt: 0.33 }],
  ['firstLight', 'room', {}, { area: 15, litOpen: 3 }, { area: 15, litOpen: 2.98 }], ['firstLight', 'room', {}, { area: 18, minimal: true, litOpen: 4 }, { area: 18, minimal: true, litOpen: 3.98 }],
  ['firstLight', 'room', {}, { area: 18, ratio: 2.5, litFromShortSide: true, litOpen: 6 }, { area: 18, ratio: 2.5, litFromShortSide: true, litOpen: 5.98 }],
  ['firstLight', 'room', {}, { overhang: 4.05 }, { overhang: 4.06 }],
  ['thirdLight', 'room', {}, { class: '3', litOpen: 1.6 }, { class: '3', litOpen: 1.58 }], ['thirdLight', 'room', {}, { class: '3', litOpen: 0, litCovered: 2 }, { class: '3', litOpen: 0, litCovered: 1.98 }],
  ['thirdLight', 'room', {}, { class: '3', litOpen: 0, litCourt: 3.2, facing: 5 }, { class: '3', litOpen: 0, litCourt: 3.18, facing: 5 }], ['thirdLight', 'room', {}, { class: '3', litOpen: 0, litCourt: 3.2, facing: 5 }, { class: '3', litOpen: 0, litCourt: 3.2, facing: 4.99 }],
  ['air', 'room', {}, { airOpen: 0.8 }, { airOpen: 0.78 }],
  ['door', 'door', {}, { clearWidth: 0.8 }, { clearWidth: 0.79 }], ['door', 'door', {}, { clearHeight: 2 }, { clearHeight: 1.99 }], ['door', 'door', {}, {}, { hole: 0.79 }],
  ['corridor', 'room', {}, { purpose: 'hall', persons: 30, width: 1.1 }, { purpose: 'hall', persons: 30, width: 1.09 }], ['corridor', 'room', {}, { purpose: 'hall', persons: 30, width: 1.1 }, { purpose: 'hall', persons: 32, width: 1.1 }],
  ['corridor', 'room', {}, { purpose: 'hall', persons: 100, width: 1.35 }, { purpose: 'hall', persons: 102, width: 1.35 }], ['corridor', 'room', { lotWidth: 8.66 }, { purpose: 'hall', width: 1 }, { purpose: 'hall', width: 0.99 }],
  ['passage', 'room', {}, { purpose: 'passage', width: 1 }, { purpose: 'passage', width: 0.99 }], ['passage', 'room', { lotWidth: 8.66 }, { purpose: 'passage', width: 0.95, doorsClear: 0.85 }, { purpose: 'passage', width: 0.95, doorsClear: 0.84 }],
  ['stairWidth', 'stair', {}, { width: 1.2 }, { width: 1.19 }], ['stairWidth', 'stair', { lotWidth: 8.66 }, { width: 1.1 }, { width: 1.09 }], ['stairWidth', 'stair', { dwellings: 4 }, { width: 1 }, { width: 0.99 }],
  ['steps', 'stair', {}, { riserHigh: 0.18, riserLow: 0.18, treadLong: 0.27, treadShort: 0.27 }, { riserHigh: 0.183, riserLow: 0.183, treadLong: 0.26, treadShort: 0.26 }], ['steps', 'stair', {}, { riserHigh: 0.17, riserLow: 0.17, treadLong: 0.26, treadShort: 0.26 }, { riserHigh: 0.17, riserLow: 0.17, treadLong: 0.257, treadShort: 0.257 }],
  ['steps', 'stair', {}, { flightRisers: 16 }, { flightRisers: 17 }], ['steps', 'stair', { storeysOver: 3 }, { flightRisers: 21 }, { flightRisers: 22 }],
];

describe('the rules of the City of Buenos Aires', () => {
  it.each(LIMITS)('%s of a %s: the limit complies and past it does not (%o)', (rule, kind, lot, at, past) => {
    expect(verdict(rule, kind, at, lot)).toBe('ok');
    expect(verdict(rule, kind, past, lot)).toBe('fail');
  });

  it('has a limit read on both sides for every rule but the one that is always settled by a person', () => {
    expect([...new Set(LIMITS.map((l) => l[0]))].sort()).toEqual(AR_CABA.rules.map((r) => r.id).filter((id) => id !== 'frontLine').sort());
  });

  it('says the same as the articles written apart, over cases at random', () => {
    const unit = fc.constantFrom('ca', 'cm', 'usaa', 'usam', 'usab2', 'usab1', 'usab0'), cm = (lo: number, hi: number) => fc.integer({ min: Math.round(lo * 100), max: Math.round(hi * 100) }).map((v) => v / 100);
    const lot = fc.record({ unit, street: cm(8, 40), lotWidth: cm(7, 15), lotDepth: cm(30, 60), blockDepth: cm(65, 130), dwellings: fc.integer({ min: 2, max: 30 }), minimalDwellings: fc.integer({ min: 0, max: 30 }), storeysOver: fc.integer({ min: 0, max: 8 }) });
    const step = fc.record({ r: cm(0.14, 0.2), t: cm(0.24, 0.32) });
    const own: Record<SubjectKind, fc.Arbitrary<Record<string, Scalar>>> = {
      project: fc.constant({}),
      storey: fc.record({ top: cm(2.5, 50), base: cm(-0.3, 1), ground: fc.boolean(), serves: fc.boolean(), front: cm(-1, 6), rear: cm(10, 45), left: fc.constantFrom(0, 0.1, -0.1), right: fc.constantFrom(0, 0.1, -0.1) }),
      basement: fc.record({ rear: cm(10, 50) }),
      balcony: fc.record({ reach: cm(0.1, 2.5), toSide: cm(0, 1) }),
      court: fc.record({ area: cm(10, 40), side: cm(3, 6) }),
      room: fc.record({ purpose: fc.constantFrom('living', 'bedroom', 'kitchen', 'passage', 'hall', 'bath', 'storage'), class: fc.constantFrom('1', '2', '3', '4', '5'), area: cm(1, 40), side: cm(1, 5), width: cm(0.8, 2), ratio: cm(1, 4), base: cm(0, 40), height: cm(2, 3), underBeams: cm(2, 3), litOpen: cm(0, 6), litCovered: cm(0, 3), litCourt: cm(0, 3), airOpen: cm(0, 2), airCourt: cm(0, 1), overhang: cm(0, 5), minimal: fc.boolean(), litFromShortSide: fc.boolean(), persons: fc.integer({ min: 0, max: 260 }), doorsClear: cm(0.7, 0.95) }).map((o) => (['living', 'bedroom'].includes(o.purpose) && Number(o.class) > 3 ? { ...o, class: '3' } : o.class === '2' && ['living', 'bedroom'].includes(o.purpose) ? { ...o, class: '1' } : o)),
      dwelling: fc.record({ firstRooms: fc.integer({ min: 0, max: 3 }), thirdRooms: fc.integer({ min: 0, max: 3 }), kitchens: fc.integer({ min: 0, max: 1 }), baths: fc.integer({ min: 0, max: 2 }), permanent: cm(10, 60), minimal: fc.boolean(), firstSide: cm(2, 4), firstArea: cm(7, 20), thirdSide: cm(2, 3.5), thirdArea: cm(6, 12), openArea: cm(0, 3), openSide: cm(0.8, 2), storageArea: cm(0, 2), storageSide: cm(0.4, 1) }),
      door: fc.record({ hole: fc.constant(1), clearWidth: cm(0.6, 1), clearHeight: cm(1.9, 2.1) }),
      stair: fc.record({ width: cm(0.6, 1.4), within: fc.constantFrom('dwelling', 'building'), step, flightRisers: fc.integer({ min: 3, max: 24 }) }).map(({ step: s, ...o }) => ({ ...o, riserHigh: s.r, riserLow: s.r, treadLong: s.t, treadShort: s.t })),
    };
    const compared = new Map<string, Set<boolean>>();
    for (const kind of Object.keys(own) as SubjectKind[]) fc.assert(fc.property(lot, own[kind], (l, o) => {
      for (const f of run(kind, o, l)) {
        const ref = REFERENCE[f.rule.id];
        const drawn = f.checks.some((c) => [c.least, c.most].some((k) => k !== undefined && c.value !== undefined && Math.abs(c.value - k) > 1e-9 && Math.abs(c.value - k) < 0.0051));
        if (!ref || drawn || (f.verdict !== 'ok' && f.verdict !== 'fail')) continue;
        const says = ref({ ...LOT, ...BASE[kind], ...l, ...o });
        compared.set(f.rule.id, (compared.get(f.rule.id) ?? new Set()).add(says));
        expect([f.rule.id, f.verdict === 'ok']).toEqual([f.rule.id, says]);
      }
    }), { numRuns: 400, seed: 20270101 });
    const both = [...compared].filter(([, s]) => s.size === 2).map(([id]) => id);
    expect(both.sort()).toEqual(Object.keys(REFERENCE).sort());
  });

  it('never turns to complying, nor to failing, when a measure is taken away', () => {
    const names = [...new Set([...Object.keys(LOT), ...Object.values(BASE).flatMap((b) => Object.keys(b))])];
    fc.assert(fc.property(fc.constantFrom(...LIMITS), fc.boolean(), fc.subarray(names, { minLength: 1, maxLength: 4 }), ([, kind, lot, at, past], good, gone) => {
      const own = good ? at : past, full = new Map(run(kind, own, lot).map((f) => [f.rule.id, f.verdict]));
      for (const f of run(kind, own, lot, gone)) if (f.verdict === 'ok' || f.verdict === 'fail') expect([f.rule.id, full.get(f.rule.id)]).toEqual([f.rule.id, f.verdict]);
    }), { numRuns: 3000, seed: 7 });
  });
});

describe('what the code leaves to somebody', () => {
  it.each([
    ['frontLine', 'storey', { ground: true, front: 3 }, {}, 'frontSetback'], ['groundHeight', 'storey', { ground: true, freeHeight: 2.8, storeyHeight: 3 }, {}, 'howHeightIsMeasured'], ['rear', 'storey', { rear: 26 }, { corner: true }, 'cornerLot'], ['rear', 'storey', { rear: 26 }, { nearCorner: true }, 'nearCorner'],
    ['rear', 'storey', { rear: 15 }, { lotDepth: 24 }, 'linkedToBlock'], ['basement', 'basement', { rear: 39, parking: true }, {}, 'councilParking'], ['roomHeight', 'room', { height: 2.4, uneven: true }, {}, 'averageHeight'],
    ['rooms', 'dwelling', { firstSide: 2.5, firstArea: 9, thirdSide: 2.4, thirdArea: 7.5 }, {}, 'firstSideByArea'], ['thirdLight', 'room', { class: '3', litOpen: 1.5, litCourt: 0.2, facing: 6 }, {}, 'mixedLight'], ['air', 'room', { airOpen: 0.7, cross: true }, {}, 'crossAir'], ['stairWidth', 'stair', { within: 'dwelling', width: 0.8 }, {}, 'innerStair'],
  ] as Array<[string, SubjectKind, Record<string, Scalar>, Record<string, Scalar>, string]>)('%s', (rule, kind, own, lot, why) => {
    const f = run(kind, own, lot).find((x) => x.rule.id === rule)!;
    expect([f.verdict, f.why]).toEqual(['person', why]);
  });

  it('asks for the act that sets the line of an irregular block, and uses it once given', () => {
    expect(run('storey', {}, { blockSpecial: true }).find((f) => f.rule.id === 'rear')).toMatchObject({ verdict: 'missing', missing: ['innerAct'] });
    expect(verdict('rear', 'storey', { rear: 19 }, { blockSpecial: true, innerGiven: true, innerAct: 19 })).toBe('ok');
    expect(verdict('rear', 'storey', { rear: 19.1 }, { blockSpecial: true, innerGiven: true, innerAct: 19 })).toBe('fail');
  });

  it('says nothing of a date before the texts it was written from', () => {
    expect(review(AR_CABA, [{ kind: 'court', id: 'c', name: '', uids: [], facts: {} }], '2020-01-01').findings).toEqual([]);
  });
});

describe('the code as data', () => {
  it('survives being written down as text, with a source for every rule', () => {
    expect(JSON.parse(JSON.stringify(AR_CABA))).toEqual(AR_CABA);
    for (const r of [...AR_CABA.rules, ...AR_CABA.derived]) { expect(AR_CABA.docs[r.source.doc]).toBeDefined(); expect(r.source.article && r.source.page).toBeTruthy(); }
    expect(new Set(AR_CABA.rules.map((r) => r.id)).size).toBe(AR_CABA.rules.length);
  });
});
