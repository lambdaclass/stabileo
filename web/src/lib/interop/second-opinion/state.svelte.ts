import { nextTurn } from '../../utils/page-turn';
import { decodeText } from '../formats';
import { SI_UNITS } from '../csi/units';
import { tablesFromSheets, tablesFromSnapshot, tablesFromText, type ResultTables } from './tables';
import { csiResults } from './csi-results';
import { resultCounts, type XResults } from './results';
import { linkFor, runSecondOpinion, type RunOutcome } from './run';
import type { SecondOpinion } from './compare';
import { modelStore } from '../../store';

export const PROGRAMS = ['etabs', 'sap2000'] as const;
export type CsiProgram = (typeof PROGRAMS)[number];

/** The spreadsheet's sheets as rows of cells, for `tablesFromSheets`. */
export async function sheetsOf(bytes: Uint8Array): Promise<Array<{ name: string; rows: unknown[][] }>> {
  const XLSX = await import('xlsx');
  const wb = XLSX.read(bytes, { type: 'array' });
  return wb.SheetNames.map((name) => ({ name, rows: XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[name]!, { header: 1, raw: true, defval: null }) }));
}

/** A results export as tables, whichever way it was written: a spreadsheet, a SAP2000 text file or printed tables. */
export async function readResultTables(name: string, bytes: Uint8Array): Promise<ResultTables> {
  return /\.xlsx?$/i.test(name) ? tablesFromSheets(await sheetsOf(bytes)) : tablesFromText(decodeText(bytes));
}

/** The program the model on screen came from, its latest link first; null when it came from neither. */
export function linkedProgram(): { program: CsiProgram; document: string } | null {
  void modelStore.modelVersion;
  const links = PROGRAMS.map((p) => linkFor(p)).filter((l): l is NonNullable<typeof l> => !!l).sort((a, b) => (a.at < b.at ? 1 : -1));
  return links[0] ? { program: links[0].program as CsiProgram, document: links[0].document } : null;
}

type Phase = 'idle' | 'reading' | 'comparing';

/**
 * The second opinion on screen: the other program's results as read, and the comparison of the
 * model with them. A comparison is of the model as it was when it ran: a change since makes it stale.
 */
class SecondOpinionState {
  /** Whether the workspace is on screen: Connect opens it with the results it brought. */
  open = $state(false);
  results = $state<XResults | null>(null);
  file = $state('');
  opinion = $state<SecondOpinion | null>(null);
  ranOn = $state<number | null>(null);
  phase = $state<Phase>('idle');
  error = $state<{ reason: string; detail?: string } | null>(null);

  get counts() { return this.results ? resultCounts(this.results) : null; }
  get stale() { return this.ranOn !== null && this.ranOn !== modelStore.modelVersion; }

  async load(name: string, bytes: Uint8Array, program: CsiProgram): Promise<void> {
    this.phase = 'reading';
    this.error = null;
    try {
      const read = await readResultTables(name, bytes);
      const r = csiResults(read, program, SI_UNITS);
      const c = resultCounts(r);
      if (!c.displacements && !c.reactions && !c.stations && !c.modes && !c.drifts && ![...r.cases.values()].some((x) => x.base)) {
        this.error = { reason: 'nothingRead' };
        return;
      }
      this.results = r;
      this.file = name;
      this.opinion = null;
      this.ranOn = null;
    } catch (e) {
      this.error = { reason: 'unreadable', detail: e instanceof Error ? e.message : String(e) };
    } finally {
      this.phase = 'idle';
    }
  }

  /** Taken from a live session: the results the program has, already in SI. */
  take(results: XResults, label: string): void {
    this.results = results;
    this.file = label;
    this.opinion = null;
    this.ranOn = null;
    this.error = null;
  }

  async compare(): Promise<RunOutcome | null> {
    const linked = linkedProgram();
    if (!this.results || !linked) return null;
    this.phase = 'comparing';
    this.error = null;
    await nextTurn();
    try {
      const out = runSecondOpinion(this.results, linked.program, linked.document);
      if (out.ok) { this.opinion = out.opinion; this.ranOn = modelStore.modelVersion; }
      else this.error = { reason: out.reason, ...(out.detail ? { detail: out.detail } : {}) };
      return out;
    } finally {
      this.phase = 'idle';
    }
  }

  clear(): void {
    this.results = null; this.file = ''; this.opinion = null; this.ranOn = null; this.error = null;
  }
}

export const secondOpinion = new SecondOpinionState();

/** A live session's results snapshot as the second opinion reads them; null when it is not one. */
export function resultsFromSnapshot(data: unknown, program: CsiProgram): XResults | null {
  const read = tablesFromSnapshot(data);
  return read ? csiResults(read, program, SI_UNITS) : null;
}
