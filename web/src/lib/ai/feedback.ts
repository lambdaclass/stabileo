import { byteLength } from './capabilities/limits';

/** Ids listed per finding before the rest is counted; the model edits by id, so a few are enough to point at the group. */
export const IDS_PER_FINDING = 12;
/** The most the numeric digest of a model may take of a request. */
export const DIGEST_BYTES = 3 * 1024;

export interface Pointed {
  text: string;
  count?: number;
  elementIds?: readonly number[];
  nodeIds?: readonly number[] | undefined;
  shellIds?: readonly number[] | undefined;
}

function idList(label: string, ids: readonly number[] | undefined): string | null {
  if (!ids?.length) return null;
  const shown = [...new Set(ids)].sort((a, b) => a - b);
  const head = shown.slice(0, IDS_PER_FINDING).join(', ');
  return shown.length > IDS_PER_FINDING ? `${label} ${head} and ${shown.length - IDS_PER_FINDING} more` : `${label} ${head}`;
}

/** A finding as a line for the AI, with the ids of the members and nodes it is about. */
export function findingLine(f: Pointed): string {
  const where = [idList('members', f.elementIds), idList('nodes', f.nodeIds), idList('shells', f.shellIds)].filter(Boolean).join('; ');
  return `${f.text}${f.count && f.count > 1 ? ` (×${f.count})` : ''}${where ? ` [${where}]` : ''}`;
}

export interface DisplacementRow { nodeId: number; ux: number; uy?: number; uz: number }
export interface ReactionRow { nodeId: number; fx: number; fy?: number; fz: number }

export interface DigestInput {
  /** Which results the figures are of, said before any of them. */
  view?: string;
  /** The vertical reaction of each load case, when the figures add several. */
  byCase?: ReadonlyArray<{ name: string; fz: number; fh?: number }>;
  displacements?: readonly DisplacementRow[];
  reactions?: readonly ReactionRow[];
  /** The worst code check: its ratio, the section group and its members. */
  utilization?: { ratio: number; name: string; elementIds: readonly number[] } | null;
  /** The steel sheet the ratio was read by: its code and how many steel members it checked. */
  steelSheet?: { code: string; checked: number; total: number } | null;
  /** The worst service deflection as L/n against its limit. */
  deflection?: { n: number | null; limit: number; elementId: number; failing: number } | null;
  /** Items of the review and of the building's incidences that call for a change. */
  failing?: readonly Pointed[];
  steelKg?: number | null;
  planAreaM2?: number | null;
}

const r1 = (v: number) => Math.round(v * 10) / 10;

/** A compact numeric summary of a solved model for the AI, within `maxBytes`, the lines that do not fit counted. */
export function resultsDigest(d: DigestInput, maxBytes = DIGEST_BYTES): string {
  const lines: string[] = [];
  if (d.view && (d.displacements?.length || d.reactions?.length || d.byCase?.length)) lines.push(d.view);
  if (d.displacements?.length) {
    let worst = d.displacements[0]!, worstU = -1;
    for (const r of d.displacements) {
      const u = Math.hypot(r.ux, r.uy ?? 0, r.uz);
      if (u > worstU) { worstU = u; worst = r; }
    }
    lines.push(`Largest displacement: ${r1(worstU * 1000)} mm at node ${worst.nodeId}.`);
  }
  if (d.reactions?.length) {
    const sum = d.reactions.reduce((s, r) => ({ fx: s.fx + r.fx, fy: s.fy + (r.fy ?? 0), fz: s.fz + r.fz }), { fx: 0, fy: 0, fz: 0 });
    const top = d.reactions.reduce((a, b) => (Math.abs(b.fz) > Math.abs(a.fz) ? b : a));
    const up = d.reactions.filter((r) => r.fz < -0.5).map((r) => r.nodeId);
    lines.push(`Reactions: ${d.reactions.length} supports, total vertical ${r1(sum.fz)} kN, horizontal (${r1(sum.fx)}, ${r1(sum.fy)}) kN; largest vertical ${r1(top.fz)} kN at node ${top.nodeId}${up.length ? `; uplift at nodes ${up.slice(0, IDS_PER_FINDING).join(', ')}` : ''}.`);
  }
  if (d.byCase && d.byCase.length > 1) lines.push(`Vertical reaction of each load case: ${d.byCase.map((c) => `${JSON.stringify(c.name)} ${r1(c.fz)} kN${c.fh && c.fh > 0.05 ? ` (and ${r1(c.fh)} kN horizontal)` : ''}`).join(', ')}.`);
  if (d.utilization) {
    const by = d.steelSheet ? ` on the steel sheet (${d.steelSheet.code}, ${d.steelSheet.checked} of ${d.steelSheet.total} steel members checked)` : '';
    lines.push(`Highest code-check ratio${by}: ${d.utilization.ratio.toFixed(2)} in ${findingLine({ text: d.utilization.name, elementIds: d.utilization.elementIds })}.`);
  }
  if (d.deflection) {
    const n = d.deflection.n === null ? 'L/∞' : `L/${d.deflection.n}`;
    lines.push(`Worst deflection: ${n} against L/${d.deflection.limit} at member ${d.deflection.elementId}${d.deflection.failing ? `; ${d.deflection.failing} members over the limit` : ''}.`);
  }
  if (d.steelKg) lines.push(`Steel: ${r1(d.steelKg / 1000)} t${d.planAreaM2 ? `, ${r1(d.steelKg / d.planAreaM2)} kg/m² over ${Math.round(d.planAreaM2)} m²` : ''}.`);
  if (d.failing?.length) {
    lines.push('Not passing or to review:');
    for (const f of d.failing) lines.push(`- ${findingLine(f)}`);
  }
  return capLines(lines, maxBytes);
}

/** As many whole lines as fit in `maxBytes`, the rest counted on a last line. */
export function capLines(lines: readonly string[], maxBytes: number): string {
  const out: string[] = [];
  let bytes = 0;
  for (let i = 0; i < lines.length; i++) {
    const next = byteLength(lines[i]!) + 1;
    if (bytes + next > maxBytes - 40) {
      out.push(`(${lines.length - i} more lines left out)`);
      break;
    }
    out.push(lines[i]!);
    bytes += next;
  }
  return out.join('\n');
}
