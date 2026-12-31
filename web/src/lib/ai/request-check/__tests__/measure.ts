import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { readRequest, type StatedRequest } from '../stated';

export interface ReferenceLoad { k: 'line' | 'point'; v: number; dir: 'down' | 'up'; dirSaid: boolean; at: 'span' | 'tip' | 'mid' }
export interface ReferenceExpect { s: 'beam' | 'cantilever'; L: number; sup: 'stated' | 'assumed'; sw: boolean | null; loads: ReferenceLoad[] }
export interface ReferenceCase { id: string; lang: string; kind: 'valid' | 'contradictory' | 'ambiguous' | 'out-of-scope'; pair?: string; set?: string; text: string; expect: ReferenceExpect | null; why?: string; /** What the set expected as it was written, where a correction changed it. */ first?: Pick<ReferenceCase, 'kind' | 'expect'> }
export interface Correction { file: string; id: string; on: string; kind: ReferenceCase['kind']; expect: ReferenceExpect | null; why: string }

const read = <T>(file: string): T => JSON.parse(readFileSync(fileURLToPath(new URL(`../__reference__/${file}`, import.meta.url)), 'utf8')) as T;

export const corrections = (): Correction[] => read<{ corrections: Correction[] }>('corrections.json').corrections;

/** A set as it was written, untouched. */
export const written = (file: string): ReferenceCase[] => read<{ cases: ReferenceCase[] }>(file).cases;

/** A set with its corrections applied: what is measured. */
export function reference(file: string): ReferenceCase[] {
  const fixed = new Map(corrections().filter((c) => c.file === file).map((c) => [c.id, c]));
  return written(file).map((c) => { const f = fixed.get(c.id); return f ? { ...c, kind: f.kind, expect: f.expect, why: f.why, first: { kind: c.kind, expect: c.expect } } : c; });
}

const near = (a: number, b: number) => Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(b));

/** A reading in the reference's own terms, so that the two are compared as data. */
export function inReferenceTerms(r: StatedRequest): ReferenceExpect {
  return {
    s: r.structure.value, L: r.length.value, sup: r.structure.value === 'cantilever' || r.supports ? 'stated' : 'assumed', sw: r.selfWeight ? r.selfWeight.value : null,
    loads: r.loads.map((l) => ({ k: l.kind, v: l.value, dir: l.direction, dirSaid: l.directionFrom !== null, at: l.place })),
  };
}

export function sameReading(a: ReferenceExpect, b: ReferenceExpect): boolean {
  const key = (l: ReferenceLoad) => `${l.k} ${l.dir} ${l.dirSaid} ${l.at}`;
  const sorted = (x: ReferenceExpect) => [...x.loads].sort((p, q) => key(p).localeCompare(key(q)) || p.v - q.v);
  const la = sorted(a), lb = sorted(b);
  return a.s === b.s && near(a.L, b.L) && a.sup === b.sup && a.sw === b.sw && la.length === lb.length && la.every((l, k) => key(l) === key(lb[k]!) && near(l.v, lb[k]!.v));
}

export type Verdict = 'read' | 'abstained' | 'misread' | 'wrongly-read';

/** `misread`: a valid request read as something else. `wrongly-read`: a request that states no single thing, read as one. */
export function verdict(c: ReferenceCase): Verdict {
  const got = readRequest(c.text);
  if (!got) return 'abstained';
  if (!c.expect) return 'wrongly-read';
  return sameReading(inReferenceTerms(got), c.expect) ? 'read' : 'misread';
}

export function tally(cases: ReferenceCase[]): Record<string, Record<Verdict, number>> {
  const out: Record<string, Record<Verdict, number>> = {};
  for (const c of cases) {
    for (const group of [`${c.lang} ${c.kind}`, `all ${c.kind}`]) {
      out[group] ??= { read: 0, abstained: 0, misread: 0, 'wrongly-read': 0 };
      out[group]![verdict(c)]++;
    }
  }
  return out;
}
