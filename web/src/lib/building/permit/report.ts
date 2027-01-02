import { i18n, tp } from '../../i18n';
import { sheetsToPdf } from '../../sheets/to-pdf';
import { downloadBlob } from '../../store/file';
import { currentBuilding } from '../project';
import type { Building } from '../building';
import { sayLength } from '../format';
import { LEFT, ReportPaper, ROOM, reportStyle, type Ink, type ReportPage } from '../walk/report-paper';
import { dateSaid, today } from '../works/records';
import { byRule, permitData, sayCheck, VERDICTS, type PermitReview } from './review';
import type { Verdict } from './rules';
import { subjectName } from './say';
import { frameOf } from './shapes';
import type { PermitData } from './types';

type Tr = (key: string, p?: Record<string, string | number>) => string;
const TINT: Record<Verdict, Ink> = { ok: 'green', fail: 'red', missing: 'amber', person: 'blue' };

/** Every answer of the review with its article, its measure and its limit: what complies goes last, the equal ones together. */
export function permitPages(r: PermitReview, d: PermitData, b: Building, o: { project: string; date: string; tr: Tr; say: (iso: string) => string }): ReportPage[] {
  const { tr } = o, title = tr('bim.permit.reportTitle'), p = new ReportPaper([o.project, title].filter(Boolean).join(' · ')), lot = d.lot, f = lot ? frameOf(lot.outline, lot.front) : null, c = r.code;
  const yes = (v: boolean | undefined) => tr(v === undefined ? 'bim.permit.unknown' : v ? 'bim.permit.yes' : 'bim.permit.no'), metres = (v: number | undefined) => (v === undefined ? tr('bim.permit.unknown') : sayLength(v));
  p.text(title, { size: 'title' }); if (o.project) p.text(o.project, { size: 'head', ink: 'soft' });
  p.gap(3); p.rule('ink'); p.gap(3);
  p.facts([[tr('works.date'), o.say(o.date)], ['', ''], ...Object.values(c.docs).map((x) => [x.title, `${x.edition}. ${tr('bim.permit.edition', { d: o.say(x.read) })}`] as const)]);
  p.gap(2); p.text(VERDICTS.map((v) => `${tr(`bim.permit.verdict.${v}`)}: ${r.count[v]}`).join('.  '));
  p.head(tr('bim.permit.declared'));
  p.facts([
    [tr('bim.permit.width'), metres(f?.width)], [tr('bim.permit.depth'), metres(f?.depth)], [tr('bim.permit.ask.unit'), c.units[lot?.unit ?? ''] ?? tr('bim.permit.unknown')], [tr('bim.permit.ask.street'), metres(lot?.street)], [tr('bim.permit.ask.blockDepth'), metres(lot?.blockDepth)],
    [tr('bim.permit.ask.blockSpecial'), yes(lot?.blockSpecial)], [tr('bim.permit.ask.corner'), yes(lot?.corner)], [tr('bim.permit.ask.nearCorner'), yes(lot?.nearCorner)], ...(lot?.inner === undefined ? [] : [[tr('bim.permit.ask.innerAct'), metres(lot.inner)] as const]), ...(lot?.basement === undefined ? [] : [[tr('bim.permit.ask.basementAct'), metres(lot.basement)] as const]),
  ]);
  for (const v of VERDICTS) {
    const list = r.findings.filter((x) => x.verdict === v);
    if (!list.length) continue;
    p.head(`${tr(`bim.permit.verdict.${v}`)} (${list.length})`);
    for (const [id, group] of byRule(list)) {
      const s = group[0]!.rule.source;
      p.keep(16); p.rule(); p.gap(2);
      p.text(c.words.rules[id] ?? id, { ink: TINT[v] }); p.text(tr('bim.permit.article', { d: c.docs[s.doc]!.title, a: s.article, p: s.page }), { size: 'small', ink: 'soft' });
      const same = new Map<string, string[]>();
      for (const x of group) {
        const said = x.checks.filter((k) => v === 'ok' || k.verdict !== 'ok').map((k) => ({ k, s: sayCheck(k) })).filter((k) => k.s.value).map(({ k, s: q }) => `${c.words.measures[k.as]}: ${q.value}${q.limits.length ? ` (${q.limits.map((l) => tr(`bim.permit.${l.kind}`, { v: l.text })).join(', ')})` : ''}`);
        const words = [...(x.why ? [(c.words.person[x.why] ?? x.why).replace(/\.$/, '')] : []), ...(v === 'missing' ? [x.missing.map((m) => tr(`bim.permit.ask.${m}`)).join(', ')] : []), ...said].join('. ');
        const name = subjectName(x.subject, b, tr);
        if (v === 'ok') { same.set(words, [...(same.get(words) ?? []), name]); continue; }
        const high = Math.max(p.height(name, 'small', 58), p.height(words, 'small', ROOM - 64));
        p.keep(high + 1); p.write(LEFT, p.at, name, { size: 'small', width: 58 }); p.write(LEFT + 62, p.at, words, { size: 'small', width: ROOM - 64 }); p.down(high + 1);
      }
      for (const [words, names] of same) { p.keep(10); if (words) p.text(words, { size: 'small' }); p.text(names.join('; '), { size: 'small', ink: 'soft' }); p.gap(1); }
      p.gap(1.5);
    }
  }
  p.gap(4); p.text(tr('bim.permit.about'), { size: 'small', ink: 'soft' });
  return p.done((n, of) => `${n} / ${of}`);
}

export function savePermitReport(r: PermitReview, project: string): void {
  const pages = permitPages(r, permitData(), currentBuilding(), { project, date: today(), tr: tp, say: (iso) => dateSaid(iso, i18n.locale) }), title = [project, tp('bim.permit.reportTitle')].filter(Boolean).join(' - ');
  downloadBlob(new Blob([sheetsToPdf(pages, title, reportStyle) as BlobPart], { type: 'application/pdf' }), `${title.replace(/[^\p{L}\p{N} _-]/gu, '')}.pdf`);
}
