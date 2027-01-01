import type { Building } from '../building';
import { inForce, isPour, recordState, type RecordItem } from './state';
import { limitsFor, lotOf, testResult } from './strength';
import { pourWatch } from './watch';
import type { Pour, WorksData } from './types';

type Tr = (key: string, params?: Record<string, string | number>) => string;
const esc = (s: unknown) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));

/** The concreting record as a page to print or file: each pour, its deliveries, its samples with their results, and the series against the criterion. */
export function concretingReport(d: WorksData, b: Building, o: { project: string; tr: Tr; locale: string; volume: (m3: number) => string; length: (m: number) => string; stress: (mpa: number) => string; date: (iso: string) => string }): string {
  const { tr } = o, pours = inForce(d.records, d.withdrawn).filter(isPour).sort((a, c) => a.date.localeCompare(c.date) || a.number - c.number), tests = inForce(d.tests, []);
  const table = (head: string[], rows: string[][]) => (rows.length ? `<table><thead><tr>${head.map((h) => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table>` : `<p>—</p>`);
  const level = (id: string) => b.levels.find((l) => l.id === id)?.name ?? '';
  const one = (p: Pour) => {
    const limits = limitsFor(p.fc, d.criterion), rec = recordState(p, d), missing = (Object.keys(rec) as RecordItem[]).filter((k) => !rec[k]);
    const w = pourWatch(p, d), notes = [...(w.volume ? [tr(`works.watch.${w.volume.sense}`, { p: Math.round(w.volume.ratio * 100), a: o.volume(p.deliveries.reduce((s, x) => s + x.volume, 0)), b: o.volume(p.elements.reduce((s, e) => s + e.volume, 0)) })] : []), ...(w.noSteel.length ? [tr('works.watch.noSteel', { list: w.noSteel.join(', ') })] : []), ...(w.lateSteel.length ? [tr('works.watch.lateSteel', { list: w.lateSteel.join(', ') })] : [])];
    const samples = p.samples.flatMap((s) => {
      const ts = tests.filter((t) => t.sampleId === s.id).map((t) => testResult(t, p.date)).sort((x, y) => x.ageDays - y.ageDays);
      const rep = s.elements?.length ? s.elements.map((u) => p.elements.find((e) => e.uid === u)?.mark ?? '').join(', ') : tr('works.allOfIt');
      const ticket = p.deliveries.find((x) => x.id === s.deliveryId)?.ticket ?? '';
      return ts.length ? ts.map((r) => [esc(s.mark), esc(ticket), esc(rep), esc(o.date(r.test.date)), String(r.ageDays), r.test.specimens.map((q) => esc(`${q.mark}: ${o.stress(q.strength)}`)).join('<br>'), esc(o.stress(r.mean)), esc(r.state !== 'valid' ? tr(`works.test.${r.state}`) : r.ageDays < p.age ? tr('works.test.early') : r.mean < limits.each ? tr('works.test.low') : tr('works.test.ok'))]) : [[esc(s.mark), esc(ticket), esc(rep), '—', '—', '—', '—', esc(tr('works.test.none'))]];
    });
    return `<section><h2>${esc(tr('works.pourN', { n: p.number }))} · ${esc(o.date(p.date))}</h2>
<p><b>${esc(tr('works.elements'))}:</b> ${p.elements.map((e) => esc(`${e.mark} (${level(e.levelId)})`)).join(', ')}${p.sector ? ` · ${esc(p.sector)}` : ''}</p>
<p><b>${esc(tr('works.strength'))}:</b> ${esc(o.stress(p.fc))}, ${esc(tr('works.atDays', { n: p.age }))}${p.supplier ? ` · <b>${esc(tr('works.supplier'))}:</b> ${esc(p.supplier)}` : ''}${p.weather ? ` · ${esc(p.weather)}` : ''}</p>
${table([tr('works.ticket'), tr('works.volume'), tr('works.time'), tr('works.slump'), tr('works.temperature'), tr('works.water')], p.deliveries.map((x) => [esc(x.ticket), esc(o.volume(x.volume)), esc(x.time ?? '—'), x.slump !== undefined ? esc(o.length(x.slump)) : '—', x.temperature !== undefined ? `${x.temperature} °C` : '—', x.waterAdded ? `${x.waterAdded} l` : '—']))}
${table([tr('works.sample'), tr('works.ticket'), tr('works.represents'), tr('works.brokenOn'), tr('works.days'), tr('works.specimens'), tr('works.result'), tr('works.state')], samples)}
${notes.map((n) => `<p class="miss">${esc(n)}</p>`).join('')}${p.note ? `<p>${esc(p.note)}</p>` : ''}${missing.length ? `<p class="miss">${esc(tr('works.missing'))}: ${missing.map((k) => esc(tr(`works.item.${k}`))).join(', ')}</p>` : ''}
<p class="by">${esc(tr('works.recordedBy', { who: `${p.by}${p.role ? `, ${p.role}` : ''}` }))} · ${esc(o.date(p.at))}</p></section>`;
  };
  const lots = lotOf(pours, tests, d.criterion).map((l) => `<h3>${esc(o.stress(l.fc))} · ${esc(tr('works.atDays', { n: l.age }))} · ${esc(tr(`works.lot.${l.state}`))}</h3><p>${esc(tr('works.limits', { mean: o.stress(l.limits.mean), each: o.stress(l.limits.each) }))}</p>${table([tr('works.sample'), tr('works.date'), tr('works.result'), tr('works.runningMean')], l.points.map((x) => [esc(x.mark), esc(o.date(x.date)), `${esc(o.stress(x.value))}${x.lowEach ? ' ✗' : ''}`, x.runningMean === null ? '—' : `${esc(o.stress(x.runningMean))}${x.lowMean ? ' ✗' : ''}`]))}`).join('');
  return `<!doctype html><html lang="${esc(o.locale)}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${esc(tr('works.reportTitle'))} · ${esc(o.project)}</title><style>body{font:13px/1.45 system-ui,sans-serif;color:#15202b;margin:28px;max-width:980px}h1{font-size:20px;margin:0 0 4px}h2{font-size:15px;margin:22px 0 6px;border-top:1px solid #c2cdd7;padding-top:14px}h3{font-size:13px;margin:14px 0 4px}table{border-collapse:collapse;width:100%;margin:8px 0}th,td{border:1px solid #c2cdd7;padding:4px 7px;text-align:left;vertical-align:top}th{background:#f0f4f7}section{break-inside:avoid}.miss{color:#9a5b00}.by{color:#5b6b78}.sign{display:flex;gap:40px;margin-top:50px}.sign div{flex:1;border-top:1px solid #15202b;padding-top:5px}@media print{body{margin:0}}</style></head><body>
<h1>${esc(tr('works.reportTitle'))}</h1><p>${esc(o.project)} · ${esc(o.date(new Date().toISOString()))}</p>
${lots ? `<h2>${esc(tr('works.series'))}</h2><p>${esc(tr(`works.mode.${d.criterion.mode}`))}</p>${lots}` : ''}
${pours.map(one).join('\n') || `<p>${esc(tr('works.noPours'))}</p>`}
<div class="sign"><div>${esc(tr('works.signDirector'))}</div><div>${esc(tr('works.signBuilder'))}</div></div></body></html>`;
}
