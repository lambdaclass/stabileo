import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { readRevit } from '../../revit/read';
import { readTekla } from '../../tekla/read';
import { readStaad } from '../../staad/read';
import { writeStaad } from '../../staad/write';
import { readSaf } from '../../saf/read';
import { writeSaf } from '../../saf/write';
import { readIfcAnalysis } from '../../ifc/read';
import { writeIfcAnalysis } from '../../ifc/write';
import { readSap2000 } from '../../csi/read';
import { writeS2k } from '../../csi/write';
import { readEtabs } from '../../etabs/read';
import { writeE2k } from '../../etabs/write';
import { checkExchange, repairExchange } from '../../exchange-check';
import { guarded } from '../../apply';
import { toJSONModel } from '../../to-json-model';
import { modelStore } from '../../../store';
import { loadFixture } from '../../../templates/load-fixture';
import type { ExchangeModel } from '../../exchange';
import { asRevit, asTekla, buildPortal, portalSpec } from './arbitraries';

const nasty = fc.oneof(
  fc.constantFrom(null, undefined, NaN, Infinity, -Infinity, '', 'x', 0, -1, 1e308, true, false, [], {}, [1, 2], [NaN, 0, 0], ['a', 'b', 'c'], [0, 0, 0, 0]),
  fc.anything({ maxDepth: 2 }),
);

type Path = Array<string | number>;

function paths(v: unknown, at: Path = [], out: Path[] = []): Path[] {
  out.push(at);
  if (Array.isArray(v)) v.forEach((x, k) => paths(x, [...at, k], out));
  else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) paths(x, [...at, k], out);
  return out;
}

/** The data with some of its leaves or branches replaced, removed or duplicated. */
function mutate(data: unknown, edits: Array<{ pick: number; how: number; value: unknown }>): unknown {
  const copy = JSON.parse(JSON.stringify(data));
  for (const e of edits) {
    const all = paths(copy).filter((p) => p.length > 0);
    if (!all.length) break;
    const path = all[e.pick % all.length]!;
    const parent = path.slice(0, -1).reduce<any>((o, k) => o?.[k], copy);
    const key = path[path.length - 1]!;
    if (!parent || typeof parent !== 'object') continue;
    if (e.how === 0) parent[key] = e.value;
    else if (e.how === 1) { if (Array.isArray(parent)) parent.splice(Number(key), 1); else delete parent[key]; }
    else if (Array.isArray(parent)) parent.push(JSON.parse(JSON.stringify(parent[key as number] ?? null)));
    else parent[key] = JSON.parse(JSON.stringify(parent[key] ?? null));
  }
  return copy;
}

const edits = fc.array(fc.record({ pick: fc.nat(), how: fc.integer({ min: 0, max: 2 }), value: nasty }), { minLength: 1, maxLength: 8 });

/** A reader's model installs: well formed, and the fixture loader takes it. */
function installs(x: ExchangeModel): void {
  expect(checkExchange(x)).toEqual([]);
  modelStore.clear();
  loadFixture(toJSONModel(x).json, modelStore.fixtureApi() as never);
}

/** Through the import's own path: read, repaired, checked; nothing blocks and it installs. */
function imports(out: { model: ExchangeModel; report: import('../../report').ExchangeReport }): void {
  const g = guarded(out);
  expect(g.report.findings.filter((f) => f.level === 'blocking' && f.code === 'interop.malformed')).toEqual([]);
  installs(g.model);
}

describe('no reader ever fails, whatever it is given', () => {
  it('Revit: any damaged snapshot reads into a model that installs', () => {
    fc.assert(fc.property(portalSpec, edits, (spec, e) => {
      const snap = mutate(asRevit(buildPortal(spec)), e) as never;
      installs(readRevit(snap).model);
    }), { numRuns: 400, seed: 7 });
  }, 120_000);

  it('Tekla: any damaged snapshot reads into a model that installs', () => {
    fc.assert(fc.property(portalSpec, edits, (spec, e) => {
      const snap = mutate(asTekla(buildPortal(spec)), e) as never;
      installs(readTekla(snap).model);
    }), { numRuns: 400, seed: 8 });
  }, 120_000);

  it('Revit and Tekla: anything at all with the right schema reads', () => {
    fc.assert(fc.property(fc.dictionary(fc.string({ maxLength: 12 }), nasty), (d) => {
      installs(readRevit({ ...d, schema: 'stabileo.revit', version: 1 } as never).model);
      installs(readTekla({ ...d, schema: 'stabileo.tekla', version: 1 } as never).model);
    }), { numRuns: 300 });
  }, 120_000);

  it('STAAD: any file with lines removed, repeated or scrambled reads into a model that installs', () => {
    const lineEdits = fc.array(fc.record({ pick: fc.nat(), how: fc.integer({ min: 0, max: 3 }), text: fc.oneof(fc.string({ maxLength: 20 }), fc.constantFrom('1 2 3', 'TO', '-', ';', 'LOAD 9', 'MEMBER LOAD', '1 UNI GY', 'JOINT LOAD', 'SUPPORTS', '99 FIXED', 'MEMBER INCIDENCES', '5 5 5', 'BETA 1e400 ALL', 'UNIT FEET KIP')) }), { maxLength: 10 });
    fc.assert(fc.property(portalSpec, lineEdits, (spec, es) => {
      const lines = writeStaad(buildPortal(spec).oracle).text.split('\n');
      for (const e of es) {
        const k = e.pick % lines.length;
        if (e.how === 0) lines.splice(k, 1);
        else if (e.how === 1) lines.splice(k, 0, lines[k]!);
        else if (e.how === 2) lines.splice(k, 0, e.text);
        else lines[k] = `${lines[k]} ${e.text}`;
      }
      imports(readStaad(lines.join('\n')));
    }), { numRuns: 400, seed: 9 });
  }, 120_000);

  it('STAAD: any text at all reads', () => {
    fc.assert(fc.property(fc.string({ maxLength: 400 }), (t) => { imports(readStaad(`STAAD SPACE\n${t}\nFINISH`)); }), { numRuns: 500 });
  }, 120_000);

  it('SAF: any workbook with damaged cells reads into a model that installs', () => {
    fc.assert(fc.property(portalSpec, fc.array(fc.record({ sheet: fc.nat(), row: fc.nat(), col: fc.nat(), value: nasty }), { maxLength: 10 }), (spec, es) => {
      const sheets = writeSaf(buildPortal(spec).oracle).sheets;
      const names = Object.keys(sheets);
      for (const e of es) {
        const rows = sheets[names[e.sheet % names.length]!]!;
        const row = rows[e.row % rows.length];
        if (row) row[e.col % Math.max(1, row.length)] = typeof e.value === 'object' && e.value !== null ? JSON.stringify(e.value) : e.value as never;
      }
      imports(readSaf(sheets, 'x.xlsx'));
    }), { numRuns: 300, seed: 10 });
  }, 120_000);

  it('IFC: any file with damaged entities reads into a model that installs', () => {
    fc.assert(fc.property(portalSpec, fc.array(fc.record({ pick: fc.nat(), how: fc.integer({ min: 0, max: 2 }), text: fc.constantFrom('$', '*', "'x'", '#999999', '()', '1.E400', '-0.', '.T.', '(#1,#1)') }), { maxLength: 10 }), (spec, es) => {
      const lines = writeIfcAnalysis(buildPortal(spec).oracle).text.split('\n');
      for (const e of es) {
        const k = e.pick % lines.length;
        if (e.how === 0) lines.splice(k, 1);
        else if (e.how === 1) lines[k] = lines[k]!.replace(/(?<=[(,])[^,()]*(?=[,)])/, e.text);
        else lines.splice(k, 0, lines[k]!);
      }
      imports(readIfcAnalysis(lines.join('\n'), 'x.ifc'));
    }), { numRuns: 300, seed: 11 });
  }, 120_000);

  const csiEdits = fc.array(fc.record({ pick: fc.nat(), how: fc.integer({ min: 0, max: 3 }), text: fc.oneof(fc.string({ maxLength: 20 }), fc.constantFrom(
    'TABLE:  "JOINT COORDINATES"', 'Joint=1 GlobalX=1e400', 'Frame=1 JointI=1 JointJ=1', ' _', 'X="', 'LoadPat=', 'ComboName=C ComboType="Linear Add" CaseName=C', 'SectionName=S Shape=Pipe t3=-1',
    'STORY "S" ELEV 1e400', 'POINT "1" NaN', 'LINE "L" BRACE "1" "1" 99', 'LINEASSIGN "L" "Nope" SECTION "X"', 'AREA "A" FLOOR 9 "1"', 'COMBO "C" LOADCOMBO "C" SF 1', 'UNITS "KN" "M" "C"', '"x""y',
  )) }), { maxLength: 10 });
  const edited = (text: string, es: Array<{ pick: number; how: number; text: string }>) => {
    const lines = text.split('\n');
    for (const e of es) {
      const k = e.pick % lines.length;
      if (e.how === 0) lines.splice(k, 1);
      else if (e.how === 1) lines.splice(k, 0, lines[k]!);
      else if (e.how === 2) lines.splice(k, 0, e.text);
      else lines[k] = `${lines[k]} ${e.text}`;
    }
    return lines.join('\n');
  };

  it('SAP2000: any file with lines removed, repeated or scrambled is refused by name or reads into a model that installs', () => {
    fc.assert(fc.property(portalSpec, csiEdits, (spec, es) => {
      const text = edited(writeS2k(buildPortal(spec).oracle).text, es);
      let out;
      try { out = readSap2000(text, 'x.s2k'); } catch (err) { expect(String(err)).toMatch(/not a SAP2000/); return; }
      imports(out);
    }), { numRuns: 300, seed: 13 });
  }, 120_000);

  it('ETABS: any file with lines removed, repeated or scrambled is refused by name or reads into a model that installs', () => {
    fc.assert(fc.property(portalSpec, csiEdits, (spec, es) => {
      const text = edited(writeE2k(buildPortal(spec).oracle).text, es);
      let out;
      try { out = readEtabs(text, 'x.e2k'); } catch (err) { expect(String(err)).toMatch(/not an ETABS/); return; }
      imports(out);
    }), { numRuns: 300, seed: 14 });
  }, 120_000);

  it('SAP2000 and ETABS: any text at all is refused by name or reads', () => {
    fc.assert(fc.property(fc.string({ maxLength: 400 }), (t) => {
      try { imports(readSap2000(`TABLE:  "PROGRAM CONTROL"\n   CurrUnits="KN, m, C"\n${t}`, 'x.s2k')); } catch (err) { expect(String(err)).toMatch(/not a SAP2000/); }
      try { imports(readEtabs(`  UNITS "KN" "M" "C"\n${t}`, 'x.e2k')); } catch (err) { expect(String(err)).toMatch(/not an ETABS/); }
    }), { numRuns: 400, seed: 15 });
  }, 120_000);

  it('SAP2000 and ETABS: every model the repair lets through writes, and reads back into one that installs', () => {
    fc.assert(fc.property(portalSpec, edits, (spec, e) => {
      const model = repairExchange(mutate(buildPortal(spec).oracle, e) as ExchangeModel).model;
      imports(readSap2000(writeS2k(model).text, 'x.s2k'));
      imports(readEtabs(writeE2k(model).text, 'x.e2k'));
    }), { numRuns: 300, seed: 16 });
  }, 120_000);

  it('the repair turns any model at all into one that installs, and repairing again changes nothing', () => {
    fc.assert(fc.property(portalSpec, edits, (spec, e) => {
      const broken = mutate(buildPortal(spec).oracle, e) as ExchangeModel;
      const once = repairExchange(broken);
      installs(once.model);
      const twice = repairExchange(once.model);
      expect(twice.repairs).toBe(0);
      expect(twice.model).toEqual(once.model);
    }), { numRuns: 500, seed: 12 });
  }, 120_000);
});
