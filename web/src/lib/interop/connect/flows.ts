import { modelStore, resultsStore } from '../../store';
import { exchangeFromModel } from '../from-model';
import { findLink, type InteropLink } from '../link';
import { sameSection } from '../diff';
import type { ExchangeModel, XSection } from '../exchange';
import type { ExchangeReport, Finding } from '../report';
import type { EndForces } from '../revit/changes';
import type { Program, Snapshot } from './protocol';

export interface Incoming {
  program: Program;
  document: string;
  model: ExchangeModel;
  report: ExchangeReport;
  snapshot: Snapshot;
}

/** A snapshot a session sent, read with its program's reader. */
export async function readSnapshot(snapshot: Snapshot, program: Program, document: string): Promise<Incoming> {
  const { guarded } = await import('../apply');
  return guarded(await readRaw(snapshot, program, document));
}

async function readRaw(snapshot: Snapshot, program: Program, document: string): Promise<Incoming> {
  switch (snapshot.format) {
    case 'staad.std': {
      const out = (await import('../staad/read')).readStaad(String(snapshot.data), document);
      return { program, document, snapshot, ...out };
    }
    case 'revit': {
      const m = await import('../revit/read');
      if (!m.isRevitSnapshot(snapshot.data)) throw new Error('not a Revit snapshot');
      return { program, document, snapshot, ...m.readRevit(snapshot.data) };
    }
    case 'tekla': {
      const m = await import('../tekla/read');
      if (!m.isTeklaSnapshot(snapshot.data)) throw new Error('not a Tekla snapshot');
      return { program, document, snapshot, ...m.readTekla(snapshot.data) };
    }
    case 'csi': {
      const m = await import('../csi/snapshot');
      if (!m.isCsiSnapshot(snapshot.data)) throw new Error('not a SAP2000 or ETABS snapshot');
      const { assembleCsi } = await import('../csi/assemble');
      const { SI_UNITS } = await import('../csi/units');
      return { program, document, snapshot, ...assembleCsi(m.snapshotTables(snapshot.data), { program: snapshot.data.program, file: document, units: SI_UNITS }) };
    }
    case 'idea':
      throw new Error('IDEA StatiCa sends nothing back');
    case 'csi.results':
      throw new Error('results are not a model: they go to the second opinion');
  }
}

/** The model on screen and every combination with results, as IDEA StatiCa's request. */
export async function ideaOutgoing(): Promise<Outgoing & { connections: number; combinations: number }> {
  const { ideaRequest } = await import('./idea');
  const combos = modelStore.model.combinations.flatMap((c) => { const r = resultsStore.perCombo3D.get(c.id); return r ? [{ name: c.name, results: r }] : []; });
  const { request, findings } = ideaRequest(exchangeFromModel(modelStore.model, { includeSelfWeight: false }).model, combos);
  return { changes: { format: 'idea', data: request }, count: request.connections.length, findings, connections: request.connections.length, combinations: request.combinations.length };
}

export interface SendOptions {
  sections: boolean;
  /** The combination whose end forces go to the program (Revit, Tekla). */
  combination?: number;
}

export interface Outgoing {
  changes: Snapshot;
  /** Members (Revit), parts (Tekla) or members (STAAD) asked to change. */
  count: number;
  findings: Finding[];
}

function forcesOf(combination: number | undefined): { combination: string; byMember: Map<number, EndForces> } | undefined {
  if (combination === undefined) return undefined;
  const r = resultsStore.perCombo3D.get(combination);
  if (!r) return undefined;
  const name = modelStore.model.combinations.find((c) => c.id === combination)?.name ?? String(combination);
  return { combination: name, byMember: new Map(r.elementForces.map((e) => [e.elementId, e])) };
}

/** Whether there are results for a combination to send. */
export function hasForces(combination: number): boolean {
  return !!resultsStore.perCombo3D.get(combination)?.elementForces.length;
}

/** What to write back to the program the model came from, from the model on screen. */
export async function outgoingFor(incoming: Incoming, opts: SendOptions): Promise<Outgoing> {
  const found = findLink(modelStore.model, incoming.program, incoming.document);
  if (!found) throw new Error('this model is not linked to that document');
  const current = exchangeFromModel(modelStore.model, { includeSelfWeight: false }).model;
  const link = found.link;
  switch (incoming.snapshot.format) {
    case 'idea':
      return ideaOutgoing();
    case 'csi': {
      const { csiChanges } = await import('../csi/changes');
      const { snapshotTables } = await import('../csi/snapshot');
      const { definedSections } = await import('../csi/assemble');
      const { SI_UNITS } = await import('../csi/units');
      const defined = definedSections(snapshotTables(incoming.snapshot.data as never), SI_UNITS);
      const out = opts.sections ? csiChanges(incoming.model, current, link, defined) : { changes: { schema: 'stabileo.csi.changes' as const, version: 1 as const, sections: [] }, findings: [] };
      return { changes: { format: 'csi', data: out.changes }, count: out.changes.sections.length, findings: out.findings };
    }
    case 'staad.std': {
      const sections = staadSectionChanges(incoming.model, current, link);
      const { patchStaadSections } = await import('../staad/patch');
      const out = patchStaadSections(String(incoming.snapshot.data), sections);
      return { changes: { format: 'staad.std', data: out.text }, count: sections.size, findings: out.findings };
    }
    case 'revit': {
      const { revitChanges } = await import('../revit/changes');
      const out = revitChanges({ snapshot: incoming.snapshot.data as never, current, link, sections: opts.sections, forces: forcesOf(opts.combination) });
      return { changes: { format: 'revit', data: out.changes }, count: out.changes.members.length, findings: out.findings };
    }
    case 'tekla': {
      const { teklaChanges } = await import('../tekla/changes');
      const out = teklaChanges({ snapshot: incoming.snapshot.data as never, current, link, profiles: opts.sections, forces: forcesOf(opts.combination) });
      return { changes: { format: 'tekla', data: out.changes }, count: out.changes.parts.length, findings: out.findings };
    }
    case 'csi.results':
      throw new Error('results go to the second opinion, not back to the program');
  }
}

/** STAAD members (by number) whose section in Stabileo is not the one the file gives them. */
export function staadSectionChanges(staad: ExchangeModel, current: ExchangeModel, link: InteropLink): Map<number, XSection> {
  const out = new Map<number, XSection>();
  const fileSection = new Map(staad.sections.map((s) => [s.id, s]));
  const stbSection = new Map(current.sections.map((s) => [s.id, s]));
  const stbMember = new Map(current.members.map((m) => [m.id, m]));
  for (const m of staad.members) {
    const stb = link.members[m.id];
    const mine = stb === undefined ? undefined : stbMember.get(String(stb));
    if (!mine || !/^\d+$/.test(m.id)) continue;
    const want = stbSection.get(mine.section), have = fileSection.get(m.section);
    if (want && (!have || !sameSection(want, have))) out.set(Number(m.id), want);
  }
  return out;
}
