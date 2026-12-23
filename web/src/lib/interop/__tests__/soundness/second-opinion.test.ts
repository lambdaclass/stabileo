import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { buildPortal, portalSpec } from './arbitraries';
import { writeS2k } from '../../csi/write';
import { readSap2000 } from '../../csi/read';
import { installLinked } from '../../update';
import { modelStore, resultsStore } from '../../../store';
import { findLink } from '../../link';
import { csiForces, runSecondOpinion } from '../../second-opinion/run';
import { tablesFromPrinted, tablesFromS2k, tablesFromSheets, tablesFromText } from '../../second-opinion/tables';
import { csiResults } from '../../second-opinion/csi-results';
import { compareResults, type Ours } from '../../second-opinion/compare';
import { caseOf, emptyResults, type Six } from '../../second-opinion/results';
import { SI_UNITS } from '../../csi/units';

type Table = { name: string; cols: string[]; units: string[]; rows: Array<Array<string | number>> };
const UNITS = {
  si: { force: 'KN', length: 'm', F: 1, L: 1, curr: 'KN, m, C' },
  nmm: { force: 'N', length: 'mm', F: 1e-3, L: 1e-3, curr: 'N, mm, C' },
  kipin: { force: 'Kip', length: 'in', F: 4.4482216152605, L: 0.0254, curr: 'Kip, in, F' },
  tonfm: { force: 'Tonf', length: 'm', F: 9.80665, L: 1, curr: 'Tonf, m, C' },
} as const;
type UnitKey = keyof typeof UNITS;
const num = (v: number) => (Math.abs(v) < 1e-300 ? '0' : v.toPrecision(13));

/** Stabileo's own results for the model on screen, as SAP2000 would tabulate them, in a unit system. */
function asTables(u: UnitKey): Table[] {
  const U = UNITS[u];
  const link = findLink(modelStore.model as never, 'sap2000', 'portal.s2k')!.link;
  const b = modelStore.solveCombinations3D(false, false, true);
  if (!b || typeof b === 'string') throw new Error(String(b));
  const runs: Array<[string, NonNullable<ReturnType<typeof b.perCase.get>>]> = [
    ...Object.entries(link.cases).map(([n, id]) => [n, b.perCase.get(id)!] as [string, NonNullable<ReturnType<typeof b.perCase.get>>]),
    ...Object.entries(link.combinations).map(([n, id]) => [n.replace(/^case:/, ''), b.perCombo.get(id)!] as [string, NonNullable<ReturnType<typeof b.perCase.get>>]),
  ].filter(([, r]) => !!r);
  const ext = new Map(Object.entries(link.nodes).map(([k, v]) => [v, k]));
  const M = `${U.force}-${U.length}`;
  const forces: Table = { name: 'Element Forces - Frames', cols: ['Frame', 'Station', 'OutputCase', 'CaseType', 'P', 'V2', 'V3', 'T', 'M2', 'M3'], units: ['', U.length, '', '', U.force, U.force, U.force, M, M, M], rows: [] };
  const reactions: Table = { name: 'Joint Reactions', cols: ['Joint', 'OutputCase', 'CaseType', 'F1', 'F2', 'F3', 'M1', 'M2', 'M3'], units: ['', '', '', U.force, U.force, U.force, M, M, M], rows: [] };
  const disp: Table = { name: 'Joint Displacements', cols: ['Joint', 'OutputCase', 'CaseType', 'U1', 'U2', 'U3', 'R1', 'R2', 'R3'], units: ['', '', '', U.length, U.length, U.length, 'Radians', 'Radians', 'Radians'], rows: [] };
  for (const [name, r] of runs) {
    const type = link.cases[name] !== undefined ? 'LinStatic' : 'Combination';
    for (const [m, id] of Object.entries(link.members)) {
      const ef = r.elementForces.find((f) => f.elementId === id)!;
      for (const t of [0, 0.37, 1]) {
        const f = csiForces(ef, t, false);
        forces.rows.push([m, num((ef.length * t) / U.L), name, type, ...f.map((v, k) => num(v / (k < 3 ? U.F : U.F * U.L)))]);
      }
    }
    for (const q of r.reactions) reactions.rows.push([ext.get(q.nodeId)!, name, type, ...[q.fx, q.fy, q.fz].map((v) => num(v / U.F)), ...[q.mx, q.my, q.mz].map((v) => num(v / (U.F * U.L)))]);
    for (const d of r.displacements) disp.rows.push([ext.get(d.nodeId)!, name, type, ...[d.ux, d.uy, d.uz].map((v) => num(v / U.L)), num(d.rx), num(d.ry), num(d.rz)]);
  }
  return [forces, reactions, disp];
}

function printedText(ts: Table[]): string {
  const w = 24;
  return ts.flatMap((t) => [`Table:  ${t.name}`, '', t.cols.map((c) => c.padStart(w)).join(''), t.units.map((c) => c.padStart(w)).join(''), '',
    ...t.rows.map((r) => r.map((v) => String(v).padStart(w)).join('')), '', '']).join('\n');
}
function s2kText(ts: Table[], u: UnitKey): string {
  return [`TABLE:  "PROGRAM CONTROL"`, `   ProgramName=SAP2000   CurrUnits="${UNITS[u].curr}"`,
    ...ts.flatMap((t) => [`TABLE:  "${t.name.toUpperCase()}"`, ...t.rows.map((r) => `   ${r.map((v, k) => `${t.cols[k]}=${/\s/.test(String(v)) ? `"${v}"` : v}`).join('   ')}`)]), 'END TABLE DATA'].join('\r\n');
}
function sheets(ts: Table[]) {
  return ts.map((t) => ({ name: t.name.slice(0, 31), rows: [[`TABLE:  ${t.name}`], t.cols, t.units.map((x) => x || null), ...t.rows.map((r) => r.map((v) => (typeof v === 'string' && /^-?\d/.test(v) ? Number(v) : v)))] }));
}

const FORMATS = ['printed', 's2k', 'sheets'] as const;

/**
 * Any portal, its results written as SAP2000 would write them in any of its export formats and
 * unit systems, read back and compared with Stabileo's solve of the same model: every value agrees,
 * no node, member or case goes unpaired; and a single value changed by a tenth is the one the
 * comparison names, by the amount it was changed.
 */
describe('second opinion: any portal, any export, any units', () => {
  it('agrees with itself, and finds the one value that was changed', () => {
    fc.assert(fc.property(portalSpec, fc.constantFrom(...FORMATS), fc.constantFrom(...(Object.keys(UNITS) as UnitKey[])), fc.nat(), (spec, format, units, pick) => {
      const x = buildPortal(spec).oracle;
      const { model } = readSap2000(writeS2k(x).text, 'portal.s2k');
      modelStore.clear(); resultsStore.clear();
      installLinked(model, { program: 'sap2000', document: 'portal.s2k' });
      const ts = asTables(units);
      const read = () => format === 'printed' ? tablesFromPrinted(printedText(ts)) : format === 's2k' ? tablesFromS2k(s2kText(ts, units)) : tablesFromSheets(sheets(ts));
      const same = runSecondOpinion(csiResults(read(), 'sap2000', SI_UNITS), 'sap2000');
      if (!same.ok) throw new Error(same.reason);
      expect(same.opinion.unmatched).toEqual({ cases: [], nodes: 0, members: 0 });
      for (const f of same.opinion.families) if (f.worst) expect(f.worst.rel, `${format} ${units} ${JSON.stringify(f.worst)}`).toBeLessThan(1e-6);

      const kindMax = [0, 1].map((m) => Math.max(...ts[0]!.rows.flatMap((r) => r.slice(m ? 7 : 4, m ? 10 : 7).map((v) => Math.abs(Number(v))))));
      const big = ts[0]!.rows.flatMap((r, k) => r.slice(4).map((v, c) => ({ k, c, v: Number(v) }))).filter((q) => Math.abs(q.v) >= 0.05 * kindMax[q.c < 3 ? 0 : 1]!);
      if (!big.length) return;
      const hit = big[pick % big.length]!;
      ts[0]!.rows[hit.k]![4 + hit.c] = num(hit.v * 1.1);
      const off = runSecondOpinion(csiResults(read(), 'sap2000', SI_UNITS), 'sap2000');
      if (!off.ok) throw new Error(off.reason);
      const row = ts[0]!.rows[hit.k]!;
      const worst = off.opinion.families.find((f) => f.family === 'forces')!.worst!;
      expect(worst.case).toBe(row[2]);
      expect(worst.item.startsWith(`${row[0]} @ `)).toBe(true);
      expect(worst.component).toBe(['P', 'V2', 'V3', 'T', 'M2', 'M3'][hit.c]);
      expect(worst.rel).toBeGreaterThan(1e-4);
    }), { numRuns: Number(process.env.SO_RUNS ?? 25), seed: Number(process.env.SO_SEED ?? 20261222) });
  }, 300_000);
});

describe('second opinion: nothing a file holds breaks it', () => {
  it('reads any text without throwing', () => {
    fc.assert(fc.property(fc.string({ maxLength: 400 }), fc.array(fc.constantFrom('Table:  Joint Reactions', 'TABLE:  "JOINT DISPLACEMENTS"', '   Joint=1   OutputCase=D   U1=x', '  1  D  LinStatic  1e400  NaN', ',Part 2 of 2', '\t', ' _'), { maxLength: 12 }), (noise, parts) => {
      const text = [noise, ...parts].join('\n');
      const r = csiResults(tablesFromText(text), 'sap2000', SI_UNITS);
      for (const c of r.cases.values()) for (const v of [...c.displacements.values(), ...c.reactions.values()]) expect(v.every(Number.isFinite)).toBe(true);
    }), { numRuns: 300 });
  });

  it('reads any spreadsheet without throwing', () => {
    const cell = fc.oneof(fc.string({ maxLength: 12 }), fc.double(), fc.constant(null), fc.constantFrom('TABLE:  Story Drifts', 'Story', 'Drift', 'Direction', 'X', 'Load Case/Combo', 'm', 'mm', 'Kip-in'));
    fc.assert(fc.property(fc.array(fc.record({ name: fc.string({ maxLength: 31 }), rows: fc.array(fc.array(cell, { maxLength: 8 }), { maxLength: 12 }) }), { maxLength: 4 }), (sheets) => {
      const r = csiResults(tablesFromSheets(sheets), 'etabs', SI_UNITS);
      for (const d of r.drifts) expect(Number.isFinite(d.drift)).toBe(true);
    }), { numRuns: 300 });
  });

  it('compares any two sets of results without throwing, every difference finite', () => {
    const six = fc.tuple(fc.double({ noNaN: true, min: -1e6, max: 1e6 }), fc.double({ noNaN: true, min: -1e6, max: 1e6 }), fc.double({ noNaN: true, min: -1e6, max: 1e6 }), fc.double({ noNaN: true, min: -1e6, max: 1e6 }), fc.double({ noNaN: true, min: -1e6, max: 1e6 }), fc.double({ noNaN: true, min: -1e6, max: 1e6 })) as fc.Arbitrary<Six>;
    fc.assert(fc.property(fc.array(fc.tuple(fc.constantFrom('a', 'b', 'c'), six, six), { maxLength: 6 }), fc.double({ min: 0, max: 100, noNaN: true }), (pairs, extent) => {
      const theirs = emptyResults('sap2000');
      const mine = new Map<string, Six>();
      for (const [n, t, o] of pairs) { caseOf(theirs, 'D').displacements.set(n, t); caseOf(theirs, 'D').reactions.set(n, t); mine.set(n, o); }
      theirs.modes = pairs.map(([, t], k) => ({ mode: k + 1, period: Math.abs(t[0]) + 0.01 }));
      const ours: Ours = { cases: new Map([['D', { displacements: mine, reactions: mine, forcesAt: () => null, base: [0, 0, 0, 0, 0, 0], baseAbout: () => [0, 0, 0] }]]), modes: [], drifts: [], extent };
      const o = compareResults(theirs, ours);
      for (const d of o.differences) expect(Number.isFinite(d.rel)).toBe(true);
    }), { numRuns: 300 });
  });
});
