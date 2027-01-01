/** Files of other programs read into a model of the session and written from one, through the app's own readers and writers (`lib/interop`). */
import { modelStore } from '../store/model.svelte';
import { uiStore } from '../store/ui.svelte';
import { FORMATS, type FormatId, type InteropFormat } from '../interop/formats';
import { guarded, type ReadOutcome } from '../interop/apply';
import { installLinked } from '../interop/update';
import { exchangeFromModel } from '../interop/from-model';
import { findingText } from '../interop/finding-text';
import { groupFindings, type Finding } from '../interop/report';
import { combinationsWithEveryCase } from '../interop/to-json-model';
import { selfWeightPlan } from './answers';
import { ToolRefusal } from './refusal';

export const WRITTEN = ['sap2000', 'etabs', 'staad', 'saf', 'ifc'] as const satisfies readonly FormatId[];
export const READ_EXTENSIONS = [...new Set(FORMATS.filter((f) => f.read).flatMap((f) => f.extensions))];

const LISTED = 25;

/** What a file could not carry as it was, each kind once with the places it happened. */
export function findingsAnswer(findings: readonly Finding[]) {
  const groups = groupFindings(findings);
  return {
    skipped: groups.filter((g) => g.level === 'skipped').reduce((n, g) => n + g.count, 0),
    approximated: groups.filter((g) => g.level === 'approximated').reduce((n, g) => n + g.count, 0),
    list: groups.slice(0, LISTED).map((g) => ({ level: g.level, what: findingText(g), times: g.count, ...(g.places.length ? { at: g.places.slice(0, 8).map((p) => `${g.atKind ?? 'line'} ${p}`) } : {}) })),
    ...(groups.length > LISTED ? { more: groups.length - LISTED } : {}),
  };
}

const HEAD: Array<[FormatId, RegExp]> = [
  ['ifc', /^\s*ISO-10303-21/],
  ['staad', /^\s*(?:\*[^\n]*\n\s*)*STAAD\b/i],
  ['etabs', /^\s*\$ (?:File |PROGRAM INFORMATION|CONTROLS)/im],
  ['sap2000', /^\s*TABLE:\s+"/m],
];

/** The program a text comes from, by how its files start; null when it is none of them. */
export function programOfText(text: string): InteropFormat | null {
  const start = text.slice(0, 4000);
  const id = HEAD.find(([, re]) => re.test(start))?.[0];
  return FORMATS.find((f) => f.id === id) ?? null;
}

/** A file read by the reader of its extension; two formats share .json, told apart by what the add-in wrote in it. */
export async function readOther(name: string, bytes: Uint8Array, given?: InteropFormat): Promise<{ format: InteropFormat; out: ReadOutcome }> {
  const lower = name.toLowerCase();
  const candidates = given ? [given] : FORMATS.filter((f) => f.read && f.extensions.some((e) => lower.endsWith(e)));
  const errors: string[] = [];
  for (const format of candidates) {
    try {
      const out = guarded(await format.read!({ name, bytes }));
      return { format, out };
    } catch (e) { errors.push(`${format.label}: ${e instanceof Error ? e.message : String(e)}`); }
  }
  throw new ToolRefusal(`"${name}" could not be read. ${errors.join('; ')}`, 'Export it again from the program it comes from, as text (.s2k, .e2k, .std), SAF (.xlsx) or IFC 4 Structural Analysis View.');
}

/**
 * The model read, put in the stores with the names the file gives its nodes and members, and its
 * self-weight as this server applies one: on only when the file states it, in the case it states.
 */
export function installOther(format: InteropFormat, out: ReadOutcome, document: string): Finding[] {
  const blocking = out.report.findings.filter((f) => f.level === 'blocking');
  if (blocking.length) throw new ToolRefusal(`This ${format.label} file cannot be used as it is: ${groupFindings(blocking).slice(0, 6).map((g) => `${findingText(g)}${g.places.length ? ` (${g.places.slice(0, 4).join(', ')})` : ''}`).join(' ')}`);
  const findings = [...out.report.findings];
  const loaded = installLinked(out.model, { program: format.id, document });
  if (loaded.unplacedAreas) findings.push({ level: 'skipped', code: 'interop.unplacedAreas', params: { n: loaded.unplacedAreas } });
  const cases = new Map(out.model.loadCases.map((c, k) => [c.id, k + 1]));
  const added = combinationsWithEveryCase(out.model, cases).length - out.model.combinations.filter((c) => c.factors.length).length;
  if (added > 0) findings.push({ level: 'approximated', code: 'interop.singleCaseCombinations', params: { count: added } });
  const stated = modelStore.model.analysis?.selfWeight ?? [];
  uiStore.includeSelfWeight = stated.length > 0;
  uiStore.selfWeightCaseId = null;
  uiStore.analysisMode = 'pro';
  return findings;
}

export async function writeOther(id: (typeof WRITTEN)[number], selfWeight: boolean): Promise<{ data: Uint8Array | string; extension: string; label: string; findings: Finding[] }> {
  const format = FORMATS.find((f) => f.id === id)!;
  const source = exchangeFromModel({ ...modelStore.model, analysis: selfWeightPlan(selfWeight).analysis } as never, { includeSelfWeight: selfWeight });
  const written = await format.write!(source.model);
  return { data: written.data, extension: written.extension, label: format.label, findings: [...source.report.findings, ...written.report.findings] };
}

