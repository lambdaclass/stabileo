/** A model that came from SAP2000 or ETABS, solved here and compared with that program's own results. */
import { runSecondOpinion } from '../interop/second-opinion/run';
import { linkedProgram, readResultTables } from '../interop/second-opinion/state.svelte';
import { csiResults } from '../interop/second-opinion/csi-results';
import { resultCounts } from '../interop/second-opinion/results';
import { AGREE, CLOSE, type Difference, type Family } from '../interop/second-opinion/compare';
import { SI_UNITS } from '../interop/csi/units';
import { ToolRefusal } from './workspace';
import { sig } from './tool';

export const RESULT_EXTENSIONS = ['.xlsx', '.xls', '.s2k', '.txt'] as const;

const UNIT: Record<Family, string> = { base: 'kN, kN·m', reactions: 'kN, kN·m', displacements: 'm, rad', forces: 'kN, kN·m', periods: 's', drifts: 'ratio' };

export async function compareWithResults(name: string, bytes: Uint8Array, limit: number): Promise<Record<string, unknown>> {
  const linked = linkedProgram();
  if (!linked) throw new ToolRefusal('This model did not come from a SAP2000 or ETABS file, so its nodes and members have no names to compare by.', 'Import the .s2k or .e2k with import_model, then compare that model.');
  let theirs: ReturnType<typeof csiResults>;
  try { theirs = csiResults(await readResultTables(name, bytes), linked.program, SI_UNITS); } catch (e) { throw new ToolRefusal(`"${name}" could not be read as exported tables: ${e instanceof Error ? e.message : String(e)}`); }
  const counts = resultCounts(theirs);
  if (!Object.values(counts).some((n) => n > 0) && ![...theirs.cases.values()].some((c) => c.base)) {
    throw new ToolRefusal(`"${name}" has no result table this server reads.`, 'Export from the program: Joint Reactions, Joint Displacements, Element Forces - Frames, Base Reactions, Modal Periods or Story Drifts.');
  }
  const out = runSecondOpinion(theirs, linked.program, linked.document);
  if (!out.ok) throw new ToolRefusal(out.reason === 'noLink' ? 'The model has lost the names of the file it came from.' : `Stabileo could not solve the model${out.detail ? `: ${out.detail}` : '.'}`);
  const o = out.opinion;
  const line = (d: Difference) => ({ case: d.case, item: d.item, component: d.component, theirs: sig(d.theirs), stabileo: sig(d.ours), difference_pct: sig(d.rel * 100) });
  return {
    program: linked.program === 'etabs' ? 'ETABS' : 'SAP2000', document: linked.document, read: counts,
    verdict: o.families.some((f) => f.verdict === 'differ') ? 'differ' : o.families.some((f) => f.verdict === 'close') ? 'close' : o.families.some((f) => f.verdict) ? 'agree' : 'nothing_compared',
    families: o.families.filter((f) => f.compared > 0).map((f) => ({
      family: f.family, compared: f.compared, verdict: f.verdict, unit: UNIT[f.family],
      largest: o.differences.filter((d) => d.family === f.family).slice(0, limit).map(line),
    })),
    ...(o.modes.length ? { modes: o.modes.map((x) => ({ mode: x.mode, theirs_s: sig(x.theirs), stabileo_s: x.ours === null ? null : sig(x.ours), difference_pct: x.rel === null ? null : sig(x.rel * 100) })) } : {}),
    ...(o.drifts.length ? { drifts: o.drifts.slice(0, 40).map((d) => ({ story: d.story, case: d.case, direction: d.dir, theirs: sig(d.theirs), stabileo: d.ours === null ? null : sig(d.ours), difference_pct: d.rel === null ? null : sig(d.rel * 100) })) } : {}),
    not_compared: { ...o.unmatched, skipped: theirs.skipped },
    reading: `difference_pct is over the largest value of that kind in the case, so a value near zero does not read as a large error. Agree: within ${AGREE * 100} %; close: within ${CLOSE * 100} %. Forces in the program's own axes and signs (P, V2, V3, T, M2, M3). A difference is not an error of either program by itself: look first at what import_model skipped or approximated, at shear deformation, end offsets and the self-weight each one takes.`,
  };
}
