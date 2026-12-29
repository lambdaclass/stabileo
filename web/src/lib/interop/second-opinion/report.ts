import type { Family, SecondOpinion } from './compare';

export interface ReportWords {
  family: (f: Family) => string;
  verdict: (v: 'agree' | 'close' | 'differ' | null) => string;
  headers: { family: string; compared: string; worst: string; verdict: string; case: string; item: string; component: string; theirs: string; ours: string; difference: string; mode: string; story: string; direction: string };
  sections: { summary: string; differences: string; modes: string; drifts: string };
}

const cell = (v: string | number | null) => {
  if (v === null) return '';
  const s = typeof v === 'number' ? (Number.isFinite(v) ? String(+v.toPrecision(8)) : '') : v;
  return /[",;\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
const line = (cells: Array<string | number | null>) => cells.map(cell).join(',');
const pct = (rel: number | null) => (rel === null ? null : +(rel * 100).toFixed(3));

/** The comparison as one CSV: the summary per family, then every difference listed, the modes and the drifts. */
export function opinionCsv(o: SecondOpinion, w: ReportWords): string {
  const h = w.headers;
  const out: string[] = [w.sections.summary, line([h.family, h.compared, h.worst, h.verdict])];
  for (const f of o.families) out.push(line([w.family(f.family), f.compared, pct(f.worst?.rel ?? null), w.verdict(f.verdict)]));
  out.push('', w.sections.differences, line([h.family, h.case, h.item, h.component, h.theirs, h.ours, h.difference]));
  for (const d of o.differences) out.push(line([w.family(d.family), d.case, d.item, d.component, d.theirs, d.ours, pct(d.rel)]));
  if (o.modes.length) {
    out.push('', w.sections.modes, line([h.mode, h.theirs, h.ours, h.difference]));
    for (const m of o.modes) out.push(line([m.mode, m.theirs, m.ours, pct(m.rel)]));
  }
  if (o.drifts.length) {
    out.push('', w.sections.drifts, line([h.story, h.case, h.direction, h.theirs, h.ours, h.difference]));
    for (const d of o.drifts) out.push(line([d.story, d.case, d.dir, d.theirs, d.ours, pct(d.rel)]));
  }
  return out.join('\n');
}
