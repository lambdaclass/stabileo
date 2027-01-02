import { describe, it, expect, beforeEach } from 'vitest';
import { emptyExchange, ALL_FIXED, type ExchangeModel } from '../exchange';
import { installLinked } from '../update';
import { modelStore, resultsStore } from '../../store';
import { key, tablesFromPrinted, tablesFromS2k, tablesFromSheets, tablesFromText } from '../second-opinion/tables';
import { csiResults } from '../second-opinion/csi-results';
import { runSecondOpinion } from '../second-opinion/run';
import { compareResults, verdictOf, type Ours } from '../second-opinion/compare';
import { emptyResults, caseOf, type Six, type XResults } from '../second-opinion/results';
import { targetOf } from '../second-opinion/select';
import { opinionCsv } from '../second-opinion/report';
import { SI_UNITS, unitFactor } from '../csi/units';

const E = 210000e3, NU = 0.3, G = E / (2 * (1 + NU));
const A = 0.01, IY = 1e-4, IZ = 4e-5, J = 2e-6, L = 6, H = 3, W = 10;

/**
 * A simply supported beam along X under a gravity load and a cantilever column with a push in X,
 * one in Y and a torque, every value worked out by hand in SAP2000's own convention (forces on the
 * positive face along the member's local 1, 2, 3; 2 up for a beam, along +X for a column).
 */
function benchmark(): ExchangeModel {
  const x = emptyExchange('benchmark');
  x.nodes = [{ id: 'A', x: 0, y: 0, z: 0 }, { id: 'B', x: L, y: 0, z: 0 }, { id: 'C', x: 10, y: 0, z: 0 }, { id: 'D', x: 10, y: 0, z: H }];
  x.materials = [{ id: 'S', name: 'S', kind: 'steel', e: E / 1e3, nu: NU, rho: 0 }];
  x.sections = [{ id: 'SEC', name: 'SEC', a: A, iy: IY, iz: IZ, j: J }];
  x.members = [{ id: 'B1', i: 'A', j: 'B', section: 'SEC', material: 'S', kind: 'frame' }, { id: 'C1', i: 'C', j: 'D', section: 'SEC', material: 'S', kind: 'frame' }];
  x.supports = [
    { node: 'A', fixed: { tx: true, ty: true, tz: true, rx: true, ry: false, rz: false } },
    { node: 'B', fixed: { tx: false, ty: true, tz: true, rx: false, ry: false, rz: false } },
    { node: 'C', fixed: ALL_FIXED },
  ];
  x.loadCases = ['DEAD', 'LATX', 'LATY', 'TOR'].map((id) => ({ id, name: id, type: 'other' as const }));
  x.loads = [
    { kind: 'memberLine', case: 'DEAD', member: 'B1', frame: 'global', q1: [0, 0, -W], q2: [0, 0, -W] },
    { kind: 'nodal', case: 'LATX', node: 'D', f: [4, 0, 0], m: [0, 0, 0] },
    { kind: 'nodal', case: 'LATY', node: 'D', f: [0, 5, 0], m: [0, 0, 0] },
    { kind: 'nodal', case: 'TOR', node: 'D', f: [0, 0, 0], m: [0, 0, 2] },
  ];
  return x;
}

type Row = Array<string | number>;
const zero: Six = [0, 0, 0, 0, 0, 0];

/** The hand-worked results, as SAP2000's tables: element forces, joint reactions and displacements, base reactions. */
function handResults(): Record<string, { cols: string[]; units: string[]; rows: Row[] }> {
  const forces: Row[] = [];
  const at = (frame: string, c: string, x: number, f: Six) => forces.push([frame, x, c, 'LinStatic', ...f]);
  for (const x of [0, 1.5, 3, 4.5, 6]) at('B1', 'DEAD', x, [0, W * x - (W * L) / 2, 0, 0, 0, ((W * L) / 2) * x - (W * x * x) / 2]);
  for (const x of [0, 1.5, 3]) {
    at('C1', 'LATX', x, [0, 4, 0, 0, 0, 4 * (H - x)]);
    at('C1', 'LATY', x, [0, 0, 5, 0, -5 * (H - x), 0]);
    at('C1', 'TOR', x, [0, 0, 0, 2, 0, 0]);
    at('C1', 'DEAD', x, zero);
  }
  for (const x of [0, 3, 6]) for (const c of ['LATX', 'LATY', 'TOR']) at('B1', c, x, zero);
  const reactions: Row[] = [
    ['A', 'DEAD', 'LinStatic', 0, 0, (W * L) / 2, 0, 0, 0], ['B', 'DEAD', 'LinStatic', 0, 0, (W * L) / 2, 0, 0, 0],
    ['C', 'LATX', 'LinStatic', -4, 0, 0, 0, -4 * H, 0], ['C', 'LATY', 'LinStatic', 0, -5, 0, 5 * H, 0, 0], ['C', 'TOR', 'LinStatic', 0, 0, 0, 0, 0, -2],
  ];
  const theta = (W * L ** 3) / (24 * E * IY);
  const displacements: Row[] = [
    ['A', 'DEAD', 'LinStatic', 0, 0, 0, 0, theta, 0], ['B', 'DEAD', 'LinStatic', 0, 0, 0, 0, -theta, 0],
    ['D', 'LATX', 'LinStatic', (4 * H ** 3) / (3 * E * IY), 0, 0, 0, (4 * H * H) / (2 * E * IY), 0],
    ['D', 'LATY', 'LinStatic', 0, (5 * H ** 3) / (3 * E * IZ), 0, -(5 * H * H) / (2 * E * IZ), 0, 0],
    ['D', 'TOR', 'LinStatic', 0, 0, 0, 0, 0, (2 * H) / (G * J)],
  ];
  return {
    'Element Forces - Frames': { cols: ['Frame', 'Station', 'OutputCase', 'CaseType', 'P', 'V2', 'V3', 'T', 'M2', 'M3'], units: ['', 'm', '', '', 'KN', 'KN', 'KN', 'KN-m', 'KN-m', 'KN-m'], rows: forces },
    'Joint Reactions': { cols: ['Joint', 'OutputCase', 'CaseType', 'F1', 'F2', 'F3', 'M1', 'M2', 'M3'], units: ['', '', '', 'KN', 'KN', 'KN', 'KN-m', 'KN-m', 'KN-m'], rows: reactions },
    'Joint Displacements': { cols: ['Joint', 'OutputCase', 'CaseType', 'U1', 'U2', 'U3', 'R1', 'R2', 'R3'], units: ['', '', '', 'm', 'm', 'm', 'Radians', 'Radians', 'Radians'], rows: displacements },
    'Base Reactions': { cols: ['OutputCase', 'CaseType', 'GlobalFX', 'GlobalFY', 'GlobalFZ', 'GlobalMX', 'GlobalMY', 'GlobalMZ', 'GlobalX', 'GlobalY', 'GlobalZ'], units: ['', '', 'KN', 'KN', 'KN', 'KN-m', 'KN-m', 'KN-m', 'm', 'm', 'm'], rows: [['DEAD', 'LinStatic', 0, 0, W * L, 0, -(W * L / 2) * L, 0, 0, 0, 0]] },
  };
}

const cellText = (v: string | number) => (typeof v === 'number' ? (Math.abs(v) < 1e-300 ? '0' : v.toPrecision(12)) : v);

/** Tables as SAP2000 prints them: every value right-aligned under its column. */
function printed(tables: ReturnType<typeof handResults>, scale: Record<string, number> = {}, unitOf: (u: string) => string = (u) => u): string {
  const w = 22;
  const out: string[] = ['SAP2000 v25.0.0    12/22/26 10:00:00', ''];
  for (const [name, t] of Object.entries(tables)) {
    out.push(`Table:  ${name}`, '', t.cols.map((c) => c.padStart(w)).join(''), t.units.map((u) => unitOf(u).padStart(w)).join(''), '');
    for (const r of t.rows) out.push(r.map((v, k) => cellText(typeof v === 'number' ? v / (scale[t.units[k]!] ?? 1) : v).padStart(w)).join(''));
    out.push('', '');
  }
  return out.join('\r\n');
}

function install(x: ExchangeModel, program = 'sap2000'): void {
  modelStore.clear(); resultsStore.clear();
  installLinked(x, { program, document: `${x.name}.s2k` });
}

describe('second opinion: SAP2000 results worked out by hand', () => {
  beforeEach(() => install(benchmark()));

  it('agrees with every hand value, in every family the results give', () => {
    const theirs = csiResults(tablesFromText(printed(handResults())), 'sap2000', SI_UNITS);
    const out = runSecondOpinion(theirs, 'sap2000');
    if (!out.ok) throw new Error(out.reason);
    expect(out.opinion.unmatched).toEqual({ cases: [], nodes: 0, members: 0 });
    for (const f of out.opinion.families.filter((q) => ['base', 'reactions', 'displacements', 'forces'].includes(q.family))) {
      expect(f.compared, f.family).toBeGreaterThan(0);
      expect(f.worst!.rel, `${f.family} ${JSON.stringify(f.worst)}`).toBeLessThan(1e-6);
      expect(f.verdict).toBe('agree');
    }
    expect(out.opinion.families.find((f) => f.family === 'periods')!.verdict).toBeNull();
  });

  it('reads the same results printed in kip and inch', () => {
    const kip = 4.4482216152605, inch = 0.0254;
    const scale = { KN: kip, 'KN-m': kip * inch, m: inch };
    const unitOf = (u: string) => ({ KN: 'Kip', 'KN-m': 'Kip-in', m: 'in' }[u] ?? u);
    const out = runSecondOpinion(csiResults(tablesFromText(printed(handResults(), scale, unitOf)), 'sap2000', SI_UNITS), 'sap2000');
    if (!out.ok) throw new Error(out.reason);
    for (const f of out.opinion.families) if (f.worst) expect(f.worst.rel, f.family).toBeLessThan(1e-6);
  });

  it('points at the one value that is off, by as much as it is off', () => {
    const hand = handResults();
    const mid = hand['Element Forces - Frames']!.rows.find((r) => r[0] === 'B1' && r[1] === 3 && r[2] === 'DEAD')!;
    mid[9] = 46;
    const out = runSecondOpinion(csiResults(tablesFromText(printed(hand)), 'sap2000', SI_UNITS), 'sap2000');
    if (!out.ok) throw new Error(out.reason);
    const forces = out.opinion.families.find((f) => f.family === 'forces')!;
    expect(forces.worst).toMatchObject({ case: 'DEAD', item: 'B1 @ 3.000', component: 'M3', theirs: 46 });
    expect(forces.worst!.ours).toBeCloseTo(45, 6);
    expect(forces.worst!.rel).toBeCloseTo(1 / 46, 6);
    expect(forces.verdict).toBe('close');
    expect(out.opinion.differences.filter((d) => d.family === 'forces' && d.rel > 1e-6)).toHaveLength(1);
  });

  it('flags a model drawn differently: a member the other way round reads as forces of the opposite sign', () => {
    const hand = handResults();
    for (const r of hand['Element Forces - Frames']!.rows) if (r[0] === 'C1' && r[2] === 'LATX') r[5] = -(r[5] as number);
    const out = runSecondOpinion(csiResults(tablesFromText(printed(hand)), 'sap2000', SI_UNITS), 'sap2000');
    if (!out.ok) throw new Error(out.reason);
    expect(out.opinion.families.find((f) => f.family === 'forces')!.verdict).toBe('differ');
  });

  it('says which cases and members it has no counterpart for', () => {
    const hand = handResults();
    hand['Element Forces - Frames']!.rows.push(['GHOST', 0, 'DEAD', 'LinStatic', 1, 0, 0, 0, 0, 0], ['B1', 0, 'WIND', 'LinStatic', 1, 0, 0, 0, 0, 0]);
    const out = runSecondOpinion(csiResults(tablesFromText(printed(hand)), 'sap2000', SI_UNITS), 'sap2000');
    if (!out.ok) throw new Error(out.reason);
    expect(out.opinion.unmatched).toEqual({ cases: ['WIND'], nodes: 0, members: 1 });
  });

  it('maps a difference back to the node or member it is about', () => {
    const link = { nodes: { D: 4 }, members: { C1: 2, 'B9#1': 7, 'B9#2': 8 } };
    expect(targetOf({ family: 'displacements', item: 'D' }, link)).toEqual({ nodes: [4] });
    expect(targetOf({ family: 'forces', item: 'C1 @ 1.500' }, link)).toEqual({ elements: [2] });
    expect(targetOf({ family: 'forces', item: 'B9 @ 2.000+' }, link)).toEqual({ elements: [7, 8] });
    expect(targetOf({ family: 'periods', item: '1' }, link)).toBeNull();
  });

  it('refuses without a model from the program', () => {
    modelStore.clear();
    expect(runSecondOpinion(emptyResults('sap2000'), 'sap2000')).toEqual({ ok: false, reason: 'noLink' });
  });
});

describe('second opinion: ETABS drifts and periods', () => {
  const P = 10;
  function tower(): ExchangeModel {
    const x = emptyExchange('tower');
    x.nodes = [0, 3, 6].map((z, k) => ({ id: `1@${['Base', 'Story1', 'Story2'][k]}`, x: 0, y: 0, z }));
    x.materials = [{ id: 'S', name: 'S', kind: 'steel', e: E / 1e3, nu: NU, rho: 78.5 }];
    x.sections = [{ id: 'SEC', name: 'SEC', a: A, iy: IY, iz: IZ, j: J }];
    x.members = [{ id: 'C1@Story1', i: '1@Base', j: '1@Story1', section: 'SEC', material: 'S', kind: 'frame' }, { id: 'C1@Story2', i: '1@Story1', j: '1@Story2', section: 'SEC', material: 'S', kind: 'frame' }];
    x.supports = [{ node: '1@Base', fixed: ALL_FIXED }];
    x.loadCases = [{ id: 'EQX', name: 'EQX', type: 'E' }];
    x.loads = [{ kind: 'nodal', case: 'EQX', node: '1@Story2', f: [P, 0, 0], m: [0, 0, 0] }];
    x.levels = [{ name: 'Base', z: 0 }, { name: 'Story1', z: 3 }, { name: 'Story2', z: 6 }];
    return x;
  }

  it('compares each story drift by the story name ETABS gives it', () => {
    install(tower(), 'etabs');
    const u = (z: number) => (P * z * z * (3 * 6 - z)) / (6 * E * IY);
    const sheets = [{ name: 'Story Drifts', rows: [
      ['TABLE:  Story Drifts'], ['Story', 'Load Case/Combo', 'Direction', 'Drift', 'Label', 'X', 'Y', 'Z'], [null, null, null, null, null, 'm', 'm', 'm'],
      ['Story2', 'EQX', 'X', (u(6) - u(3)) / 3, 1, 0, 0, 6], ['Story1', 'EQX', 'X', u(3) / 3, 1, 0, 0, 3],
    ] }];
    const out = runSecondOpinion(csiResults(tablesFromSheets(sheets), 'etabs', SI_UNITS), 'etabs');
    if (!out.ok) throw new Error(out.reason);
    expect(out.opinion.drifts.map((d) => [d.story, d.dir])).toEqual([['Story2', 'X'], ['Story1', 'X']]);
    for (const d of out.opinion.drifts) expect(d.rel!).toBeLessThan(1e-6);
    expect(out.opinion.families.find((f) => f.family === 'drifts')!.verdict).toBe('agree');
  });

  it('compares the periods of a cantilever with the beam theory ones', () => {
    install(tower(), 'etabs');
    const m = (78.5 / 9.81) * A, Ht = 6;
    const period = (I: number) => (2 * Math.PI) / (1.875104 ** 2 * Math.sqrt((E * I) / (m * Ht ** 4)));
    const theirs = emptyResults('etabs');
    theirs.modes = [{ mode: 1, period: period(IZ), uy: 0.61 }, { mode: 2, period: period(IY), ux: 0.61 }];
    const out = runSecondOpinion(theirs, 'etabs');
    if (!out.ok) throw new Error(`${out.reason} ${out.detail}`);
    for (const mo of out.opinion.modes) expect(mo.rel!, `mode ${mo.mode}`).toBeLessThan(0.01);
    expect(out.opinion.modes[0]!.oursDir).toBe('Y');
  });

  it('says where each mode moves with nodes tied too', () => {
    install(tower(), 'etabs');
    const top = [...modelStore.nodes.values()].reduce((a, b) => ((b.z ?? 0) > (a.z ?? 0) ? b : a));
    const tied = modelStore.addNode(top.x + 0.5, top.y, top.z ?? 0);
    modelStore.model.constraints = [{ type: 'rigidLink', masterNode: top.id, slaveNode: tied, dofs: [0, 1, 2, 3, 4, 5] }];
    const theirs = emptyResults('etabs');
    theirs.modes = [{ mode: 1, period: 1 }, { mode: 2, period: 0.5 }];
    const out = runSecondOpinion(theirs, 'etabs');
    if (!out.ok) throw new Error(`${out.reason} ${out.detail}`);
    expect(out.opinion.modes.map((m) => m.oursDir)).toEqual(['Y', 'X']);
  });
});

describe('results tables, however they were exported', () => {
  it('names a column as every export spells it', () => {
    expect(key('Load Case/Combo')).toBe('outputcase');
    expect(key('Output Case')).toBe('outputcase');
    expect(key('OutputCase')).toBe('outputcase');
    expect(key('Unique Name')).toBe('uniquename');
    expect(key('Mode')).toBe('stepnum');
  });

  it('joins the parts of a wide printed table row by row', () => {
    const text = [
      'Table:  Element Forces - Frames, Part 1 of 2', '',
      '       Frame     Station  OutputCase    CaseType           P          V2',
      '                       m                                  KN          KN', '',
      '           1     0.00000        DEAD   LinStatic       4.603       5.948',
      '           1    12.00000        DEAD   LinStatic       4.603       5.948', '', '',
      'Table:  Element Forces - Frames, Part 2 of 2', '',
      '       Frame     Station  OutputCase          M3',
      '                       m                    KN-m', '',
      '           1     0.00000        DEAD     23.5299',
      '           1    12.00000        DEAD    -47.8433', '',
    ].join('\n');
    const t = tablesFromPrinted(text).tables.get('ELEMENT FORCES - FRAMES')!;
    expect(t.rows).toEqual([
      { frame: '1', station: '0.00000', outputcase: 'DEAD', casetype: 'LinStatic', p: '4.603', v2: '5.948', m3: '23.5299' },
      { frame: '1', station: '12.00000', outputcase: 'DEAD', casetype: 'LinStatic', p: '4.603', v2: '5.948', m3: '-47.8433' },
    ]);
    expect(t.units).toMatchObject({ station: 'm', p: 'KN', m3: 'KN-m' });
  });

  it('reads tables exported as a SAP2000 text file, in the file\'s units', () => {
    const text = [
      'TABLE:  "PROGRAM CONTROL"', '   ProgramName=SAP2000   Version=25.0.0   CurrUnits="Kip, in, F"',
      'TABLE:  "JOINT REACTIONS"', '   Joint=1   OutputCase=DEAD   CaseType=LinStatic   F1=0   F2=0   F3=10   M1=0   M2=100   M3=0',
      'END TABLE DATA',
    ].join('\r\n');
    const r = csiResults(tablesFromS2k(text), 'sap2000', SI_UNITS);
    const v = r.cases.get('DEAD')!.reactions.get('1')!;
    expect(v[2]).toBeCloseTo(44.482216, 5);
    expect(v[4]).toBeCloseTo(100 * 4.4482216152605 * 0.0254, 8);
    expect(r.unitsAssumed).toBeUndefined();
  });

  it('keeps linear cases and combinations, and counts envelopes and spectra as skipped', () => {
    const sheets = [{ name: 'Joint Displacements', rows: [
      ['TABLE:  Joint Displacements'], ['Story', 'Label', 'Unique Name', 'Output Case', 'Case Type', 'Step Type', 'Ux', 'Uy', 'Uz', 'Rx', 'Ry', 'Rz'],
      [null, null, null, null, null, null, 'mm', 'mm', 'mm', 'rad', 'rad', 'rad'],
      ['Story1', '3', '12', 'Dead', 'LinStatic', null, 1, 2, -3, 0, 0, 0],
      ['Story1', '3', '12', 'ENV', 'Combination', 'Max', 9, 9, 9, 0, 0, 0],
      ['Story1', '3', '12', 'SPEC', 'LinRespSpec', 'Max', 9, 9, 9, 0, 0, 0],
      ['Story1', '3', '12', 'U1', 'Combination', null, 2, 4, -6, 0, 0, 0],
    ] }];
    const r = csiResults(tablesFromSheets(sheets), 'etabs', SI_UNITS);
    expect([...r.cases.keys()]).toEqual(['Dead', 'U1']);
    expect(r.cases.get('Dead')!.displacements.get('3@Story1')).toEqual([0.001, 0.002, -0.003, 0, 0, 0]);
    expect(r.skipped.reduce((s, x) => s + x.count, 0)).toBe(2);
  });

  it('marks the second row at one station as the value past a point load', () => {
    const text = [
      'Table:  Element Forces - Frames', '',
      '       Frame     Station  OutputCase    CaseType           P          V2          V3           T          M2          M3',
      '                       m                                  KN          KN          KN        KN-m        KN-m        KN-m', '',
      '           2    12.00000        DEAD   LinStatic      -4.603     -10.000       0.000      0.0000      0.0000     72.1567',
      '           2    12.00000        DEAD   LinStatic      -4.603      10.000       0.000      0.0000      0.0000     72.1567', '',
    ].join('\n');
    const s = csiResults(tablesFromText(text), 'sap2000', SI_UNITS).cases.get('DEAD')!.stations;
    expect(s.map((x) => [x.f[1], !!x.right])).toEqual([[-10, false], [10, true]]);
  });

  it('reads modal periods and mass shares, the first modal case only', () => {
    const text = [
      'TABLE:  "MODAL PARTICIPATING MASS RATIOS"',
      '   OutputCase=MODAL   StepType=Mode   StepNum=1   Period=0.82   UX=0.01   UY=0.78   UZ=0   RZ=0.02',
      '   OutputCase=MODAL   StepType=Mode   StepNum=2   Period=0.65   UX=0.77   UY=0.01   UZ=0   RZ=0.03',
      '   OutputCase=RITZ   StepType=Mode   StepNum=1   Period=0.80   UX=0   UY=0.7   UZ=0   RZ=0',
    ].join('\n');
    const r = csiResults(tablesFromS2k(text), 'sap2000', SI_UNITS);
    expect(r.modes).toEqual([{ mode: 1, period: 0.82, ux: 0.01, uy: 0.78, uz: 0, rz: 0.02 }, { mode: 2, period: 0.65, ux: 0.77, uy: 0.01, uz: 0, rz: 0.03 }]);
    expect(r.skipped).toEqual([{ what: 'modal:other', count: 1 }]);
  });

  it('turns a unit as a table writes it into SI', () => {
    expect(unitFactor('KN-m')).toBe(1);
    expect(unitFactor('Kip-in')).toBeCloseTo(0.1129848, 6);
    expect(unitFactor('N-mm')).toBeCloseTo(1e-6, 12);
    expect(unitFactor('Tonf-m')).toBeCloseTo(9.80665, 6);
    expect(unitFactor('mm')).toBe(1e-3);
    expect(unitFactor('Degrees')).toBeCloseTo(Math.PI / 180, 12);
    expect(unitFactor('furlong')).toBeNull();
  });

  it('skips a table in a unit it does not know rather than read it wrong', () => {
    const sheets = [{ name: 'Joint Reactions', rows: [['TABLE:  Joint Reactions'], ['Joint', 'OutputCase', 'CaseType', 'F1', 'F2', 'F3', 'M1', 'M2', 'M3'], [null, null, null, 'stone', 'stone', 'stone', 'KN-m', 'KN-m', 'KN-m'], ['1', 'D', 'LinStatic', 1, 1, 1, 0, 0, 0]] }];
    const r = csiResults(tablesFromSheets(sheets), 'sap2000', SI_UNITS);
    expect(r.cases.size).toBe(0);
    expect(r.skipped[0]!.what).toMatch(/^units:JOINT REACTIONS/);
  });
});

describe('the comparison itself', () => {
  const ours = (u: Six, extent = 10): Ours => ({
    cases: new Map([['D', { displacements: new Map([['1', u]]), reactions: new Map(), forcesAt: () => undefined, base: zero, baseAbout: () => [0, 0, 0] }]]),
    modes: [], drifts: [], extent,
  });
  const theirs = (u: Six): XResults => { const r = emptyResults('sap2000'); caseOf(r, 'D').displacements.set('1', u); return r; };

  it('sizes a difference by the largest value of its kind in the case', () => {
    const o = compareResults(theirs([0.01, 0.0001, 0, 0, 0, 0]), ours([0.01, 0.0002, 0, 0, 0, 0]));
    expect(o.families.find((f) => f.family === 'displacements')!.worst!.rel).toBeCloseTo(0.01, 9);
  });

  it('does not compare rotations a program reports as all zero, as at the pinned joints of a truss', () => {
    const o = compareResults(theirs([0.01, 0, 0, 0, 0, 0]), ours([0.01, 0, 0, 0, 0.0015, 0]));
    expect(o.families.find((f) => f.family === 'displacements')!.worst!.rel).toBe(0);
  });

  it('grades agree up to 2 %, close up to 5 %, differ past it', () => {
    expect([0, 0.02, 0.0201, 0.05, 0.051].map(verdictOf)).toEqual(['agree', 'agree', 'close', 'close', 'differ']);
  });

  it('writes the comparison as CSV', () => {
    const o = compareResults(theirs([0.01, 0, 0, 0, 0, 0]), ours([0.011, 0, 0, 0, 0, 0]));
    const csv = opinionCsv(o, {
      family: (f) => f, verdict: (v) => v ?? '', sections: { summary: 'S', differences: 'D', modes: 'M', drifts: 'R' },
      headers: { family: 'family', compared: 'n', worst: 'worst', verdict: 'v', case: 'case', item: 'item', component: 'c', theirs: 'SAP2000', ours: 'Stabileo', difference: '%', mode: 'mode', story: 'story', direction: 'dir' },
    });
    expect(csv.split('\n')).toEqual(expect.arrayContaining(['displacements,3,10,differ', 'displacements,D,1,UX,0.01,0.011,10']));
  });
});

describe('result values on screen', () => {
  it('shows rounding noise as 0, small and large values in powers of ten, the rest to five figures', async () => {
    const { formatValue } = await import('../second-opinion/format');
    expect(formatValue(-2.8e-14, 'en')).toBe('0');
    expect(formatValue(-0, 'en')).toBe('0');
    expect(formatValue(0.00042857, 'en')).toBe('4.2857e-4');
    expect(formatValue(0.00042857, 'es')).toBe('4,2857e-4');
    expect(formatValue(72.15671, 'en')).toBe('72.157');
    expect(formatValue(Number.NaN, 'en')).toBe('–');
  });
});
