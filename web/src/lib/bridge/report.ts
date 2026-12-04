/**
 * The bridge's calculation report as a self-contained HTML page, to read on screen or print to
 * PDF: the bridge as described, the model, the load factors, each girder's or deck line's checks
 * with the article they come from, its losses, camber and rating, and the bearings' reactions.
 * Pure: the words come from `tr`.
 */
import type { BridgeResults } from './analysis';
import type { GirderCheck } from './checks';
import { LIVE_LOAD } from './codes';
import { formatChainage } from './alignment';
import { girderProps, roadway, totalLength, type BridgeSpec } from './spec';
import { tendonArea } from './tendons';

type Tr = (key: string, params?: Record<string, string | number>) => string;

const ARTICLE: Record<string, string> = {
  strandJack: '5.9.3', strandService: '5.9.3', transferComp: '5.9.4.1.1', transferTension: '5.9.4.1.2',
  servicePerm: '5.9.4.2.1', serviceTotal: '5.9.4.2.1', deckTotal: '5.9.4.2.1', serviceTension: '5.9.4.2.2',
  flexure: '5.7.3.2', minSteel: '5.7.3.3.2', flexureNeg: '5.7.3.2', shear: '5.8.3.4',
};

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const n = (v: number, d = 2) => (Number.isFinite(v) ? v.toFixed(d) : '∞');
const row = (cells: Array<string | number>, head = false) => `<tr>${cells.map((c) => (head ? `<th>${esc(String(c))}</th>` : `<td>${esc(String(c))}</td>`)).join('')}</tr>`;
const table = (head: Array<string | number>, rows: Array<Array<string | number>>) => `<table>${row(head, true)}${rows.map((r) => row(r)).join('')}</table>`;

/** A girder's Strength I moments against its resistance along the span, as inline SVG. */
function momentChart(c: GirderCheck): string {
  const W = 640, H = 150, L = 50, R = 10, T = 10, B = 20;
  const xs = c.stations.map((s) => s.s);
  const ys = c.stations.flatMap((s) => [s.mu.pos, s.mu.neg, s.mr.pos, -(s.mr.neg ?? 0)]).filter(Number.isFinite);
  const lo = Math.min(0, ...ys), hi = Math.max(0, ...ys), x0 = Math.min(...xs), x1 = Math.max(...xs, x0 + 1e-9);
  const X = (x: number) => L + ((x - x0) / (x1 - x0)) * (W - L - R), Y = (y: number) => T + ((hi - y) / Math.max(hi - lo, 1e-9)) * (H - T - B);
  const path = (f: (s: GirderCheck['stations'][number]) => number | null) => c.stations.map((s, i) => { const v = f(s); return v === null ? '' : `${i ? 'L' : 'M'}${X(s.s).toFixed(1)},${Y(v).toFixed(1)}`; }).join('');
  return `<svg viewBox="0 0 ${W} ${H}" class="chart"><line x1="${L}" x2="${W - R}" y1="${Y(0)}" y2="${Y(0)}" class="zero"/>`
    + `<path d="${path((s) => s.mu.pos)}" class="mu"/><path d="${path((s) => s.mu.neg)}" class="mu neg"/>`
    + `<path d="${path((s) => s.mr.pos)}" class="mr"/><path d="${path((s) => (s.mr.neg === null ? null : -s.mr.neg))}" class="mr"/>`
    + `<text x="${L - 4}" y="${Y(hi) + 8}" class="tick">${n(hi, 0)}</text><text x="${L - 4}" y="${Y(lo)}" class="tick">${n(lo, 0)}</text></svg>`;
}

export function bridgeReportHtml(spec: BridgeSpec, res: BridgeResults, checks: GirderCheck[], tr: Tr, title: string): string {
  const d = spec.deck, code = LIVE_LOAD[spec.code], f = code.factors;
  const road = roadway(d);
  const parts: string[] = [];
  parts.push(`<h1>${esc(title)}</h1>`);
  parts.push(`<h2>1. ${esc(tr('bridge.report.data'))}</h2>`);
  parts.push(table([tr('bridge.report.item'), tr('bridge.report.value')], [
    [tr('bridge.loads.code'), tr(`bridge.code.${spec.code}`)],
    [tr('bridge.axis.chainage'), `${formatChainage(spec.alignment.chainage)} → ${formatChainage(spec.alignment.chainage + totalLength(spec))}`],
    [tr('bridge.spans.title'), spec.spans.map((l) => `${n(l)} m`).join(' + ')],
    [tr('bridge.deck.type'), tr(`bridge.deck.kind.${d.type}`)],
    [tr('bridge.deck.width'), `${n(d.width)} m`],
    [tr('bridge.deck.roadway', { w: n(road.width), n: res.lanes }), ''],
    ...(d.type === 'girders' ? [
      [tr('bridge.deck.girders'), `${d.girderCount} × ${d.girderType === 'custom' ? tr('bridge.deck.custom') : d.girderType} @ ${n(d.girderSpacing)} m`],
      [tr('bridge.deck.props', { a: n(girderProps(d).a, 4), i: n(girderProps(d).ix, 4), yb: n(girderProps(d).yb, 3) }), ''],
      [tr('bridge.deck.fcGirder'), `${d.fcGirder} MPa (f'ci ${d.fciGirder} MPa)`],
      [tr('bridge.strands.layout'), `${spec.prestress.rows.reduce((k, r) => k + r.count, 0) + spec.prestress.harped.count} × ${spec.prestress.strand} mm, ${spec.prestress.jack} fpu`],
    ] : []),
    ...(d.type !== 'girders' && spec.tendons.count > 0 ? [[tr('bridge.tendons.title'), `${spec.tendons.count} × ${spec.tendons.strands} × ${spec.tendons.strand} mm, Aps ${n(tendonArea(spec.tendons) * 1e4, 1)} cm²`]] : []),
    [tr('bridge.deck.fcDeck'), `${d.fcDeck} MPa`],
    [tr('bridge.deck.slab'), `${n(d.slab)} m`],
    [tr('bridge.loads.wearing'), `${n(spec.loads.wearing * 1000, 0)} mm`],
    [tr('bridge.loads.barrier'), `${n(spec.loads.barrier)} kN/m`],
    [tr('bridge.loads.adtt'), spec.loads.adtt],
  ]));
  parts.push(table([tr('bridge.results.support'), tr('bridge.spans.skew'), tr('bridge.spans.bearing')], spec.supports.map((s, i) => [
    `${i + 1} · ${tr(i === 0 || i === spec.supports.length - 1 ? 'bridge.spans.abutment' : 'bridge.spans.pier')}`, `${n(s.skew, 1)}°`, tr(`bridge.bearing.${s.bearing}`),
  ])));

  parts.push(`<h2>2. ${esc(tr('bridge.report.loads'))}</h2>`);
  parts.push(`<p>${esc(tr('bridge.loads.vehicle', { name: code.designation, axles: code.truck.map((a) => a.weight).join(' + '), tandem: code.tandem.map((a) => a.weight).join(' + '), lane: code.lane }))}</p>`);
  parts.push(`<p>${esc(tr('bridge.loads.codeHint'))}</p>`);
  parts.push(table([tr('bridge.report.limitState'), 'DC', 'DW', 'LL+IM'], [
    [tr('bridge.report.strengthI'), `${f.strengthI.dcMax} / ${f.strengthI.dcMin}`, `${f.strengthI.dwMax} / ${f.strengthI.dwMin}`, f.strengthI.ll],
    [tr('bridge.report.serviceI'), 1, 1, f.serviceI], [tr('bridge.report.serviceIII'), 1, 1, f.serviceIII],
  ]));

  parts.push(`<h2>3. ${esc(tr('bridge.report.checks'))}</h2>`);
  for (const c of checks) {
    const name = c.kind === 'girder' ? `${tr('bridge.wb.girderSpan', { g: c.line + 1, s: c.span + 1 })}` : `${tr(`bridge.line.${c.kind}`)} ${n(c.t)}`;
    parts.push(`<h3>${esc(name)}</h3>`);
    parts.push(table([tr('bridge.wb.check'), tr('bridge.report.article'), tr('bridge.wb.demand'), tr('bridge.wb.capacity'), 'η', 's (m)', ''], c.rows.map((r) => [
      tr(`bridge.check.${r.key}`), `CIRSOC 802 ${ARTICLE[r.key]}`, `${n(r.demand, r.unit === 'MPa' ? 2 : 0)} ${r.unit === 'kNm' ? 'kN·m' : r.unit}`, n(r.capacity, r.unit === 'MPa' ? 2 : 0), n(r.ratio), n(r.s, 1),
      r.ratio > 1 + 1e-9 ? tr('bridge.report.fails') : tr('bridge.report.passes'),
    ])));
    if (c.losses) parts.push(`<p>${esc(tr('bridge.results.losses', { fpbt: n(c.losses.fpbt, 0), es: n(c.losses.es, 0), lt: n(c.losses.lt, 0), fpe: n(c.losses.fpe, 0), pct: n((100 * (c.losses.es + c.losses.lt)) / c.losses.fpbt, 1) }))}</p>`);
    if (c.camber) parts.push(`<p>${esc(tr('bridge.results.camber', { tr: n(c.camber.transfer * 1000, 0), er: n(c.camber.erection * 1000, 0) }))}</p>`);
    if (c.rating) parts.push(`<p>${esc(tr('bridge.results.rating', { inv: n(c.rating.inventory), op: n(c.rating.operating), by: tr(`bridge.rating.${c.rating.governs}`), s: n(c.rating.s, 1) }))}</p>`);
    parts.push(`<p class="caption">${esc(tr('bridge.wb.flexure'))} (kN·m)</p>${momentChart(c)}`);
  }

  parts.push(`<h2>4. ${esc(tr('bridge.results.bearings'))}</h2>`);
  parts.push(table([tr('bridge.results.support'), tr('bridge.report.line'), 'DC (kN)', 'DW (kN)', 'LL+IM max (kN)', 'LL+IM min (kN)'], res.bearings.map((b) => [
    b.support + 1, b.line + 1, n(b.dead, 0), n(b.dw, 0), n(b.ll.max, 0), n(b.ll.min, 0),
  ])));
  parts.push(`<p class="caption">${esc(tr('bridge.report.footer'))}</p>`);

  const css = `body{font:12px/1.45 system-ui,sans-serif;color:#1d1d1f;max-width:900px;margin:24px auto;padding:0 16px}h1{font-size:20px}h2{font-size:15px;margin-top:22px;border-bottom:1px solid #ccc}h3{font-size:13px;margin:16px 0 4px}`
    + `table{border-collapse:collapse;width:100%;margin:6px 0}th,td{border:1px solid #ddd;padding:3px 6px;text-align:left}th{background:#f4f4f5}`
    + `.chart{width:100%;height:auto}.chart path{fill:none;stroke-width:1.5}.chart .mu{stroke:#c2410c}.chart .mu.neg{stroke:#7c3aed}.chart .mr{stroke:#15803d;stroke-dasharray:5 3}.chart .zero{stroke:#999}.chart .tick{font-size:9px;text-anchor:end;fill:#555}.caption{color:#555}`
    + `@media print{body{margin:0}h2{break-after:avoid}table{break-inside:avoid}}`;
  return `<!doctype html><html><head><meta charset="utf-8"><title>${esc(title)}</title><style>${css}</style></head><body>${parts.join('\n')}</body></html>`;
}
