/**
 * The bridge's reinforcement and prestressing, from its spec and its analysis: every element's bars
 * with the checks they answer, the strands of each girder type, the tendons' stressing record, the
 * bearings with their pedestals and seats, and the bending schedule of it all, marked and counted
 * by the same schedule the building's sheets use.
 */
import type { BridgeResults } from '../analysis';
import type { BridgeMap } from '../apply';
import { girderEnd, girderDims, rebarOf, type BridgeSpec, type PrestressSpec } from '../spec';
import type { GirderCheck } from '../checks';
import { scheduleOf, type BendingSchedule } from '../../rc-sheets/schedule/schedule';
import type { ScheduleElement } from '../../rc-sheets/schedule/pieces';
import { girderRebar } from './girder';
import { deckRebar } from './deck';
import { diaphragmRebar, pierRebar } from './substructure';
import { bearingSchedule, pedestalRebar, seatWidths, type BearingRow } from './bearings';
import { mergeStrandSchedules, strandSchedule, stressingRecord, type StrandSchedule, type StressingRecord } from './prestressing';
import type { RebarElement } from './types';
import { stockPieces } from './bars';
import { rcRules } from './rules';

/** The checks of a section's flexure, whose infinite ratio means the section cannot take the moment singly reinforced. */
const FLEXURE = new Set(['beamBottom', 'beamTop', 'deckBottomFlexure', 'deckTopFlexure']);

export interface BridgeRebar {
  elements: RebarElement[];
  strands: StrandSchedule[];
  stressing: StressingRecord | null;
  bearings: BearingRow[];
  seats: ReturnType<typeof seatWidths>;
}

export interface RebarInput {
  spec: BridgeSpec; map: BridgeMap; results: BridgeResults; checks: readonly GirderCheck[];
  memberLength: (id: number) => number;
  /** A member's end nodes, to tell a cap's stretch standing on a column; without it every stretch is a beam. */
  memberEnds?: (id: number) => [number, number] | null;
  /** Strands changed on one girder, where they were. */
  strandsOf?: (line: number, span: number) => PrestressSpec | undefined;
}

export function bridgeRebar(o: RebarInput): BridgeRebar {
  const spec = o.spec, r = rebarOf(spec), d = spec.deck;
  const elements: RebarElement[] = [];
  const strands: StrandSchedule[] = [];
  if (d.type === 'girders') {
    const dims = girderDims(d), end = girderEnd(spec.design);
    for (const c of o.checks) {
      if (c.kind !== 'girder') continue;
      const key = `girder:${c.line}:${c.span}`;
      const prestress = o.strandsOf?.(c.line, c.span) ?? spec.prestress;
      const members = [...new Set((o.map.lines[c.line]?.stations ?? []).filter((s) => s.span === c.span).map((s) => s.member))];
      elements.push({ ...girderRebar({ key, where: { line: c.line, span: c.span }, code: spec.code, dims, prestress, design: spec.design, slab: d.slab, haunch: d.haunch, fc: d.fcGirder, overhang: end.overhang, check: c }), members });
      strands.push(strandSchedule(key, prestress, c.length, end.overhang, c, d.fciGirder, d.fcGirder, spec.code));
    }
  }
  elements.push(...deckRebar(spec, r));
  const sub = { parts: o.results.parts ?? [], memberLength: o.memberLength, ...(o.memberEnds ? { memberEnds: o.memberEnds } : {}) };
  if (d.type === 'girders') elements.push(...diaphragmRebar(spec, r, sub, girderDims(d).h));
  elements.push(...pierRebar(spec, r, sub));
  const bearings = bearingSchedule(spec, o.results, r);
  elements.push(...pedestalRebar(spec, bearings, r));
  for (const e of elements) if (e.checks.some((c) => !Number.isFinite(c.ratio) && FLEXURE.has(c.key))) e.notes = [...e.notes, 'bridge.rebar.note.sectionTooSmall'];
  return { elements, strands: mergeStrandSchedules(strands), stressing: stressingRecord(spec), bearings, seats: seatWidths(spec) };
}

/** The bending schedule of every element, named and placed by `label`, bent by the code's rules: AASHTO 5.10.2.3 (the CIRSOC 201 / ACI rules the sheets use match it) or EN 1992-1-1 8.3. */
export function rebarSchedule(rb: BridgeRebar, label: (e: RebarElement) => { name: string; level: string }, code: BridgeSpec['code']): BendingSchedule {
  const R = rcRules(code);
  const elements: ScheduleElement[] = rb.elements.map((e) => {
    const l = label(e);
    const pieces = e.bars.filter((b) => b.count > 0).flatMap((b) => stockPieces(b.shape).map((shape) => ({ kind: b.kind, count: b.count, shape })));
    return { key: e.key, name: l.name, ...(l.level ? { level: l.level } : {}), family: e.family, pieces };
  });
  const s = scheduleOf(elements, { code: R.sheet, waste: 0.1, scope: 'element' });
  return { ...s, clause: R.cite('bends'), confirm: undefined };
}

export type { RebarElement, RebarCheck, RebarBar } from './types';
export type { BearingRow } from './bearings';
export type { StrandSchedule, StressingRecord } from './prestressing';
