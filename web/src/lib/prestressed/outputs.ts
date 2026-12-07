/**
 * What the prestressed girders and the bridge add to the project's exports: a part of the PRO
 * calculation report, with each checked member's data, losses, camber, rating, checks with the
 * article they come from and its diagrams along the span; and sheets of the results workbook. The
 * same for a girder drawn by hand, one bridge mode wrote, or a slab or box deck line of a bridge.
 * Pure: the words come from `tr`.
 */
import type { BridgeResults } from '../bridge/analysis';
import type { GirderCheck } from '../bridge/checks';
import { LIVE_LOAD, bridgeTemperature, checkCitation, ecKey, symbolsOf } from '../bridge/codes';
import { formatChainage } from '../bridge/alignment';
import { roadway, totalLength, type BridgeCode, type BridgeSpec } from '../bridge/spec';
import { tendonArea } from '../bridge/tendons';
import { totalStrandArea } from '../bridge/prestress';
import type { WorkbookSheet } from '../export/workbook-cells';
import { beamDims, beamProps, type PrestressedBeam } from './beam';
import { lineChartSvg, svgDataUrl, type SvgLimit, type SvgSeries } from './chart-svg';

export type Tr = (key: string, params?: Record<string, string | number>) => string;

/** A checked member: a prestressed girder of the model, or a line of a bridge's slab or box deck. */
export interface CheckedMember {
  name: string;
  /** Where it was described: by hand, a bridge girder, or a bridge deck line. */
  from: 'model' | 'bridge';
  code: BridgeCode;
  check: GirderCheck;
  beam?: PrestressedBeam;
}

export interface PrestressOutputs {
  members: CheckedMember[];
  /** The bridge, when its analysis answers the model on screen. */
  bridge: { spec: BridgeSpec; results: BridgeResults } | null;
  /** The bridge's reinforcement as the report prints it, already in words. */
  rebar?: Array<{ title: string; head: Array<string | number>; rows: Array<Array<string | number>> }>;
}

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const n = (v: number, d = 2) => (Number.isFinite(v) ? v.toFixed(d) : '∞');
const row = (cells: Array<string | number>, head = false) => `<tr>${cells.map((c) => (head ? `<th>${esc(String(c))}</th>` : `<td>${esc(String(c))}</td>`)).join('')}</tr>`;
const table = (head: Array<string | number>, rows: Array<Array<string | number>>) => `<table class="data-table">${row(head, true)}${rows.map((r) => row(r)).join('')}</table>`;
const unitOf = (u: string) => (u === 'kNm' ? 'kN·m' : u);

/** Per station: the effective prestress, the stresses, the factored moments and shears and their resistances. */
export const STATION_HEAD = ['s (m)', 'Pe (kN)', 'e (m)', 'σ transfer top (MPa)', 'σ transfer bottom (MPa)', 'σ permanent top (MPa)', 'σ permanent bottom (MPa)', 'σ min top (MPa)', 'σ min bottom (MPa)', 'σ max bottom (MPa)', 'σ deck min (MPa)', 'σ Service III bottom (MPa)', 'Mu+ (kN·m)', 'φMn+ (kN·m)', 'Mu− (kN·m)', 'φMn− (kN·m)', 'Vu (kN)', 'φVn (kN)'];

export function stationRows(c: GirderCheck): Array<Array<string | number>> {
  const r3 = (v: number | null) => (v === null || !Number.isFinite(v) ? '' : Number(v.toFixed(3)));
  return c.stations.map((s) => [
    r3(s.s), r3(s.pe), r3(s.e), r3(s.transfer.top), r3(s.transfer.bot), r3(s.perm.top), r3(s.perm.bot),
    r3(s.total.topMin), r3(s.total.botMin), r3(s.total.botMax), r3(s.total.deckMin), r3(s.serviceIII),
    r3(s.mu.pos), r3(s.mr.pos), r3(s.mu.neg), r3(s.mr.neg), r3(s.vu), r3(s.vr),
  ]);
}

/** The diagrams the workbench draws, as series. */
export function memberCharts(c: GirderCheck, tr: Tr): Array<{ key: string; title: string; unit: string; series: SvgSeries[]; limits?: SvgLimit[] }> {
  const st = c.stations, lim = c.limits, k = (key: string) => tr(ecKey(key, c.code)), sym = symbolsOf(c.code);
  const out: Array<{ key: string; title: string; unit: string; series: SvgSeries[]; limits?: SvgLimit[] }> = [];
  if (c.prestressed) {
    out.push({ key: 'transfer', title: tr('bridge.wb.transfer'), unit: 'MPa',
      series: [{ label: tr('bridge.wb.top'), ys: st.map((s) => s.transfer.top), tone: 'a' }, { label: tr('bridge.wb.bottom'), ys: st.map((s) => s.transfer.bot), tone: 'b' }],
      limits: [{ label: k('bridge.wb.limComp'), y: lim.transferComp, tone: 'bad' }, { label: tr('bridge.wb.limTension'), y: lim.transferTension, tone: 'note' }] });
    out.push({ key: 'service', title: tr('bridge.wb.service'), unit: 'MPa',
      series: [
        { label: tr('bridge.wb.topPerm'), ys: st.map((s) => s.perm.top), tone: 'a' },
        { label: tr('bridge.wb.botPerm'), ys: st.map((s) => s.perm.bot), tone: 'b' },
        { label: tr('bridge.wb.topTotal'), ys: st.map((s) => s.total.topMin), tone: 'a', dashed: true },
        { label: tr('bridge.wb.botTotal'), ys: st.map((s) => s.total.botMin), tone: 'b', dashed: true },
        { label: k('bridge.wb.serviceIII'), ys: st.map((s) => s.serviceIII), tone: 'c' },
      ],
      limits: [{ label: k('bridge.wb.limPerm'), y: lim.perm, tone: 'warn' }, { label: k('bridge.wb.limTotal'), y: lim.total, tone: 'bad' }, { label: k('bridge.wb.limServiceTension'), y: lim.tension, tone: 'note' }] });
  }
  out.push({ key: 'flexure', title: k('bridge.wb.flexure'), unit: 'kN·m', series: [
    { label: `${sym.mu}+`, ys: st.map((s) => s.mu.pos), tone: 'a' }, { label: `${sym.mr}+`, ys: st.map((s) => s.mr.pos), tone: 'd' },
    { label: `${sym.mu}−`, ys: st.map((s) => s.mu.neg), tone: 'b' }, { label: `${sym.mr}−`, ys: st.map((s) => (s.mr.neg === null ? null : -s.mr.neg)), tone: 'd', dashed: true },
  ] });
  out.push({ key: 'shear', title: k('bridge.wb.shear'), unit: 'kN', series: [{ label: sym.vu, ys: st.map((s) => s.vu), tone: 'b' }, { label: sym.vr, ys: st.map((s) => s.vr), tone: 'd' }] });
  if (c.prestressed) out.push({ key: 'prestress', title: tr('bridge.wb.prestress'), unit: 'kN', series: [{ label: 'Pe', ys: st.map((s) => s.pe), tone: 'c' }] });
  return out;
}

function beamRows(b: PrestressedBeam, tr: Tr): Array<Array<string | number>> {
  const g = beamProps(b), d = beamDims(b), p = b.prestress;
  const strands = p.rows.reduce((k, r) => k + r.count, 0) + p.harped.count;
  const debonded = p.rows.reduce((k, r) => k + r.debondCount, 0);
  return [
    [tr('bridge.deck.girderType'), `${b.girderType === 'custom' ? tr('bridge.deck.custom') : b.girderType} (h ${n(d.h * 1000, 0)} mm)`],
    [tr('bridge.deck.props', { a: n(g.a, 4), i: n(g.ix, 4), yb: n(g.yb, 3) }), ''],
    [tr('bridge.deck.fcGirder'), `${b.fc} MPa (f'ci ${b.fci} MPa)`],
    [tr('prestressed.slabWidth'), `${n(b.slabWidth)} m × ${n(b.slab)} m, ${tr('bridge.deck.haunch')} ${n(b.haunch)} m, f'c ${b.fcDeck} MPa`],
    [tr('bridge.strands.layout'), `${strands} × ${p.strand} mm (${p.harped.count} ${tr('bridge.strands.harped').toLowerCase()}, ${debonded} ${tr('bridge.strands.debond').toLowerCase()}), Aps ${n(totalStrandArea(p) * 1e4, 2)} cm², ${p.jack} fpu`],
    [tr('bridge.loads.stirrupSpacing'), `${b.design.stirrupLegs} Ø${b.design.stirrupBar} @ ${n(b.design.stirrupSpacing * 1000, 0)} mm, fy ${b.design.fy} MPa`],
  ];
}

/** One checked member: its data, its checks, losses, camber and rating, and its diagrams as figures. */
function memberPart(m: CheckedMember, tr: Tr, figure: (dataUrl: string, caption: string) => string): string[] {
  const c = m.check, out: string[] = [];
  out.push(`<h3>${esc(m.name)}</h3>`);
  if (m.beam) out.push(table([tr('bridge.report.item'), tr('bridge.report.value')], beamRows(m.beam, tr)));
  out.push(table([tr('bridge.wb.check'), tr('bridge.report.article'), tr('bridge.wb.demand'), tr('bridge.wb.capacity'), 'η', 's (m)', ''], c.rows.map((r) => [
    tr(`bridge.check.${r.key}`), checkCitation(m.code, r.key, c.kind), `${n(r.demand, r.unit === 'MPa' ? 2 : 0)} ${unitOf(r.unit)}`, n(r.capacity, r.unit === 'MPa' ? 2 : 0), n(r.ratio), n(r.s, 1),
    r.ratio > 1 + 1e-9 ? tr('bridge.report.fails') : tr('bridge.report.passes'),
  ])));
  const notes: string[] = [];
  if (c.losses) notes.push(tr('bridge.results.losses', { fpbt: n(c.losses.fpbt, 0), es: n(c.losses.es, 0), lt: n(c.losses.lt, 0), fpe: n(c.losses.fpe, 0), pct: n((100 * (c.losses.es + c.losses.lt)) / c.losses.fpbt, 1) }));
  if (c.camber) notes.push(tr('bridge.results.camber', { tr: n(c.camber.transfer * 1000, 0), er: n(c.camber.erection * 1000, 0) }));
  if (c.camber?.final !== undefined) notes.push(tr('bridge.results.camberFinal', { fin: n(c.camber.final * 1000, 0) }));
  if (c.rating) notes.push(tr('bridge.results.rating', { inv: n(c.rating.inventory), op: n(c.rating.operating), by: tr(`bridge.rating.${c.rating.governs}`), s: n(c.rating.s, 1) }));
  for (const t of notes) out.push(`<p>${esc(t)}</p>`);
  const xs = c.stations.map((s) => s.s);
  for (const ch of memberCharts(c, tr)) {
    out.push(figure(svgDataUrl(lineChartSvg({ title: ch.title, unit: ch.unit, xs, series: ch.series, ...(ch.limits ? { limits: ch.limits } : {}) })), `${m.name}: ${ch.title}`));
  }
  return out;
}

/** The bridge as described, its live load and load factors, and its bearings' reactions, horizontal forces and movements. */
function bridgePart(spec: BridgeSpec, res: BridgeResults, tr: Tr): string[] {
  const d = spec.deck, code = LIVE_LOAD[spec.code], f = code.factors, road = roadway(d);
  const out: string[] = [];
  out.push(`<h3>${esc(tr('bridge.report.data'))}</h3>`);
  out.push(table([tr('bridge.report.item'), tr('bridge.report.value')], [
    [tr('bridge.loads.code'), tr(`bridge.code.${spec.code}`)],
    [tr('bridge.axis.chainage'), `${formatChainage(spec.alignment.chainage)} → ${formatChainage(spec.alignment.chainage + totalLength(spec))}`],
    [tr('bridge.spans.title'), spec.spans.map((l) => `${n(l)} m`).join(' + ')],
    [tr('bridge.deck.type'), tr(`bridge.deck.kind.${d.type}`)],
    [tr('bridge.deck.width'), `${n(d.width)} m`],
    [tr('bridge.deck.roadway', { w: n(road.width), n: res.lanes }), ''],
    ...(d.type === 'girders' ? [[tr('bridge.deck.girders'), `${d.girderCount} × ${d.girderType === 'custom' ? tr('bridge.deck.custom') : d.girderType} @ ${n(d.girderSpacing)} m`]] : []),
    ...(d.type !== 'girders' && spec.tendons.count > 0 ? [[tr('bridge.tendons.title'), `${spec.tendons.count} × ${spec.tendons.strands} × ${spec.tendons.strand} mm, Aps ${n(tendonArea(spec.tendons) * 1e4, 1)} cm²`]] : []),
    [tr('bridge.deck.fcDeck'), `${d.fcDeck} MPa`],
    [tr('bridge.deck.slab'), `${n(d.slab)} m`],
    [tr('bridge.loads.wearing'), `${n(spec.loads.wearing * 1000, 0)} mm`],
    [tr('bridge.loads.barrier'), `${n(spec.loads.barrier)} kN/m`],
    [tr('bridge.loads.adtt'), spec.loads.adtt],
  ]));
  out.push(table([tr('bridge.results.support'), tr('bridge.spans.skew'), tr('bridge.spans.bearing')], spec.supports.map((s, i) => [
    `${i + 1} · ${tr(i === 0 || i === spec.supports.length - 1 ? 'bridge.spans.abutment' : 'bridge.spans.pier')}`, `${n(s.skew, 1)}°`, tr(`bridge.bearing.${s.bearing}`),
  ])));
  out.push(`<h3>${esc(tr('bridge.report.loads'))}</h3>`);
  const ec = spec.code === 'eurocode';
  out.push(`<p>${esc(ec ? tr('bridge.loads.vehicle.ec') : tr('bridge.loads.vehicle', { name: code.designation, axles: code.truck.map((a) => a.weight).join(' + '), tandem: code.tandem.map((a) => a.weight).join(' + '), lane: code.lane }))}</p>`);
  out.push(`<p>${esc(tr(ecKey('bridge.loads.codeHint', spec.code)))}</p>`);
  out.push(table([tr('bridge.report.limitState'), ec ? 'G' : 'DC', ec ? 'G (DW)' : 'DW', ec ? 'LM1' : 'LL+IM'], ec ? [
    [tr('bridge.report.strengthI.ec'), `${f.strengthI.dcMax} / ${f.strengthI.dcMin}`, `${f.strengthI.dwMax} / ${f.strengthI.dwMin}`, f.strengthI.ll],
    [tr('bridge.report.serviceI.ec'), 1, 1, 1], [tr('bridge.report.serviceIII.ec'), 1, 1, '0.75 TS / 0.40 UDL'], [tr('bridge.report.quasi.ec'), 1, 1, 0],
  ] : [
    [tr('bridge.report.strengthI'), `${f.strengthI.dcMax} / ${f.strengthI.dcMin}`, `${f.strengthI.dwMax} / ${f.strengthI.dwMin}`, f.strengthI.ll],
    [tr('bridge.report.serviceI'), 1, 1, f.serviceI], [tr('bridge.report.serviceIII'), 1, 1, f.serviceIII],
  ]));
  out.push(`<h3>${esc(tr('bridge.results.bearings'))}</h3>`);
  out.push(table(BEARING_HEAD, bearingRows(spec, res)));
  return out;
}

const BEARING_HEAD = ['Support', 'Line', 'DC (kN)', 'DW (kN)', 'LL+IM max (kN)', 'LL+IM min (kN)', 'BR H (kN)', 'BR along (kN)', 'BR movement (mm)', 'TU rise H (kN)', 'TU rise movement (mm)', 'TU fall H (kN)', 'TU fall movement (mm)'];

function bearingRows(spec: BridgeSpec, res: BridgeResults): Array<Array<string | number>> {
  const range = bridgeTemperature(spec);
  const r1 = (v: number) => Number(v.toFixed(1));
  const lines = [...new Set(res.bearings.map((b) => b.line))].sort((a, b) => a - b);
  return res.bearings.map((b) => [
    b.support + 1, lines.indexOf(b.line) + 1, r1(b.dead), r1(b.dw), r1(b.ll.max), r1(b.ll.min),
    r1(b.br.h), r1(b.br.along), r1(b.br.move * 1000),
    r1(b.tu.h * range.rise), r1(b.tu.move * range.bearingRise * 1000), r1(-b.tu.h * range.fall), r1(-b.tu.move * range.bearingFall * 1000),
  ]);
}

/** The report's part: the bridge first when there is one, then every checked member. */
export function prestressReportHtml(o: PrestressOutputs, tr: Tr, heading: string, figure: (dataUrl: string, caption: string) => string): string[] {
  const out: string[] = [`<div class="page-break"></div>`, `<h1 id="sec-prestress">${esc(heading)}</h1>`];
  if (o.bridge) out.push(...bridgePart(o.bridge.spec, o.bridge.results, tr));
  if (o.members.length) out.push(`<h2>${esc(tr('bridge.report.checks'))}</h2>`);
  for (const m of o.members) out.push(...memberPart(m, tr, figure));
  for (const tb of o.rebar ?? []) out.push(`<h2>${esc(tb.title)}</h2>`, table(tb.head, tb.rows));
  return out;
}

/** The workbook's sheets: the members, their losses, their checks and their stations, and the bridge's bearings and live load. */
export function prestressSheets(o: PrestressOutputs, tr: Tr): WorkbookSheet[] {
  const sheets: WorkbookSheet[] = [];
  if (o.members.length) {
    sheets.push({ name: 'Prestressed members', rows: [
      ['Member', 'From', 'Kind', 'L (m)', 'Section', "f'c (MPa)", "f'ci (MPa)", 'Slab width (m)', 'Slab (m)', 'Strands', 'Aps (cm²)', 'Governing check', 'η', 'RF inventory', 'RF operating', 'Camber at transfer (mm)', 'Camber at erection (mm)', 'Long-term camber (mm)'],
      ...o.members.map((m) => {
        const c = m.check, gov = c.rows.filter((r) => r.key !== 'strandJack' || r.ratio > 1).reduce((a, b) => (b.ratio > a.ratio ? b : a), c.rows[0]!);
        const b = m.beam;
        return [
          m.name, m.from, c.kind, Number(c.length.toFixed(3)), b ? (b.girderType === 'custom' ? 'custom' : b.girderType) : '', b?.fc ?? '', b?.fci ?? '',
          b ? b.slabWidth : '', b ? b.slab : '', b ? b.prestress.rows.reduce((k, r) => k + r.count, 0) + b.prestress.harped.count : '',
          b ? Number((totalStrandArea(b.prestress) * 1e4).toFixed(2)) : '',
          gov ? tr(`bridge.check.${gov.key}`) : '', gov ? Number(gov.ratio.toFixed(3)) : '',
          c.rating ? Number(c.rating.inventory.toFixed(3)) : '', c.rating ? Number(c.rating.operating.toFixed(3)) : '',
          c.camber ? Number((c.camber.transfer * 1000).toFixed(1)) : '', c.camber ? Number((c.camber.erection * 1000).toFixed(1)) : '',
          c.camber?.final !== undefined ? Number((c.camber.final * 1000).toFixed(1)) : '',
        ];
      }),
    ] });
    const lossRows = o.members.filter((m) => m.check.losses).map((m) => {
      const l = m.check.losses!;
      return [m.name, Number(l.fpbt.toFixed(1)), Number(l.es.toFixed(1)), Number(l.lt.toFixed(1)), Number(l.fpt.toFixed(1)), Number(l.fpe.toFixed(1)), Number(((100 * (l.es + l.lt)) / l.fpbt).toFixed(2))];
    });
    if (lossRows.length) sheets.push({ name: 'Prestress losses', rows: [['Member', 'fpbt (MPa)', 'Elastic shortening (MPa)', 'Long-term (MPa)', 'fpt (MPa)', 'fpe (MPa)', 'Lost (%)'], ...lossRows] });
    sheets.push({ name: 'Prestress checks', rows: [
      ['Member', 'Check', 'Article', 'Demand', 'Capacity', 'Unit', 'η', 's (m)', 'Verdict'],
      ...o.members.flatMap((m) => m.check.rows.map((r) => [
        m.name, tr(`bridge.check.${r.key}`), checkCitation(m.code, r.key, m.check.kind), Number(r.demand.toFixed(3)), Number(r.capacity.toFixed(3)), unitOf(r.unit),
        Number.isFinite(r.ratio) ? Number(r.ratio.toFixed(3)) : '∞', Number(r.s.toFixed(2)), r.ratio > 1 + 1e-9 ? 'fails' : 'passes',
      ])),
    ] });
    sheets.push({ name: 'Prestress stations', rows: [['Member', ...STATION_HEAD], ...o.members.flatMap((m) => stationRows(m.check).map((r) => [m.name, ...r]))] });
  }
  if (o.bridge) {
    sheets.push({ name: 'Bridge bearings', rows: [BEARING_HEAD, ...bearingRows(o.bridge.spec, o.bridge.results)] });
    const r2 = (v: number | undefined) => (v === undefined ? '' : Number(v.toFixed(2)));
    sheets.push({ name: 'Bridge live load', rows: [
      ['Line', 'Kind', 'Offset (m)', 's (m)', 'Span', 'M max (kN·m)', 'M min (kN·m)', 'V max (kN)', 'V min (kN)', 'σ bottom max (MPa)', 'σ top min (MPa)'],
      ...o.bridge.results.lines.flatMap((l, i) => l.stations.map((s) => [
        i + 1, l.kind, Number(l.t.toFixed(3)), Number(s.s.toFixed(3)), s.span + 1,
        r2(s.ll.m?.max), r2(s.ll.m?.min), r2(s.ll.v?.max), r2(s.ll.v?.min), r2(s.ll.sb?.max), r2(s.ll.st?.min),
      ])),
    ] });
  }
  return sheets;
}

export const PRESTRESS_SHEETS = ['Prestressed members', 'Prestress losses', 'Prestress checks', 'Prestress stations', 'Bridge bearings', 'Bridge live load'] as const;
