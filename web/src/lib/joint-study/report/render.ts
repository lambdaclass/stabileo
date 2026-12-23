/**
 * The report of one or more joints as a printable HTML document, in the language chosen for it.
 *
 * Three kinds: the summary (each joint's verdict, the worst of each kind of check and a view of
 * it, with a table of every joint when there are several), the detailed report (the joint as it
 * is built and loaded, every check with its working, the result figures, the welds' stresses along
 * their seams, the bill of materials with the drawings of its pieces and the cost) and the bill of
 * materials alone. What enters is chosen piece by piece (`JointReportOptions`); the document reads
 * the analyses as they are and computes nothing again but the figures and the working.
 */
import { renderFicha, type RenderContext } from '../../report/memoria/render';
import type { CheckRow } from '../../design-contract/check-row';
import { checkShown, partLabel, rankedChecks } from '../../connection/fe/labels';
import { isDetailing } from '../../connection/fe/types';
import type { FeCaseResult, FeCheck, FeJointGeometry, FeJointInput, Vec3 } from '../../connection/fe/types';
import type { JointCase, JointShot, JointStudy } from '../study';
import { connectionSummary, describeMember, sectionSvg } from './describe';
import { bomOf, costOf, type Bom, type CostRates } from './bom';
import { pieceDrawing, pieceSvg } from './drawing';
import { VIEW_FROM, modelFigure, resultFigure, weldDiagram, type FigureView } from './figures';
import { rowOf, rowsAt, SYMBOLS } from './working';
import { governingCase, verdictOf } from '../run';
import { BUCKLING_GOVERNS, bucklingVerdictKey, stabilityChapter, type StabilityData } from './stability';
import { isWhole } from '../verification';
import { evidenceSection, type MeshStudyData } from './evidence';

export type JointReportKind = 'summary' | 'detailed' | 'bom';

export interface JointReportOptions {
  kind: JointReportKind;
  /** Chapters of the document. */
  project: boolean;
  paragraph: string;
  materials: boolean;
  code: boolean;
  theory: boolean;
  program: boolean;
  /** Figures of the joint as it is built: each view, the members' sections and the views kept in its gallery. */
  views: FigureView[];
  sections: boolean;
  gallery: boolean;
  /** Figures of the results: whether each part holds, the equivalent stress, the plastic strain, drawn deformed or not, and the welds' stresses along their seams. */
  status: boolean;
  stress: boolean;
  strain: boolean;
  deformed: boolean;
  welds: boolean;
  /** The modes of buckling and the stiffness of the connection, when they were found for the joint as it stands. */
  stability: boolean;
  /** The evidence of each combination: balance, convergence, imperfection and mesh study. */
  evidence: boolean;
  /** Which combinations: the one that governs, or each of them. */
  cases: 'governing' | 'all';
  formulas: 'none' | 'extremes' | 'all';
  glossary: 'none' | 'perTable' | 'single';
  bom: 'none' | 'tables' | 'drawings';
  cost: boolean;
  mono: boolean;
}

export const DEFAULT_REPORT: JointReportOptions = {
  kind: 'detailed', project: true, paragraph: '', materials: true, code: true, theory: false, program: true,
  views: ['iso', 'x', 'y', 'z'], sections: true, gallery: true,
  status: true, stress: true, strain: true, deformed: false, welds: true, stability: true, evidence: true, cases: 'governing',
  formulas: 'extremes', glossary: 'perTable', bom: 'drawings', cost: true, mono: false,
};

/** What a report reads of one joint. */
export interface StudyReportData {
  study: JointStudy;
  /** The joint as the engine takes it; null when it cannot be built, `blocked` says why. */
  input: FeJointInput | null;
  blocked?: string;
  geometry: FeJointGeometry | null;
  /** The members the analysis leaves out, joined to nothing. */
  left?: number[];
  /** One result per combination of the study, in its order, when its analysis is of the joint as it stands. */
  cases: (FeCaseResult | null)[];
  seconds?: number;
  /** What the analyses besides strength found, when it is of the joint as it stands. */
  stability?: StabilityData;
  /** The mesh study of one combination, when one was run on the joint as it stands. */
  mesh?: MeshStudyData;
}

export interface JointReportInput {
  project: { name: string; client?: string; site?: string; jobNumber?: string; designer?: string; checker?: string; date: string; revision?: string };
  studies: StudyReportData[];
  rates: CostRates;
  program: { version: string };
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function table(head: string[], rows: string[][], cls = ''): string {
  if (rows.length === 0) return '';
  return `<table class="${cls}"><thead><tr>${head.map((h) => `<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
}

const STATE_CLASS = (ratio: number) => (ratio > 1 + 1e-9 ? 's-fail' : ratio >= 0.95 ? 's-near' : 's-ok');

/** One line each for the buckling and the stiffness, for a summary. */
function stabilitySummary(st: StabilityData, c: RenderContext): string {
  const out: string[] = [];
  const all = st.buckling?.cases.flatMap((x) => x.modes.map((m) => m.factor)) ?? [];
  if (all.length) {
    const lowest = Math.min(...all);
    out.push(`<p class="${lowest >= BUCKLING_GOVERNS ? 's-ok' : lowest >= 1 ? 's-near' : 's-fail'}">${esc(c.tr(bucklingVerdictKey(lowest), { factor: Number.isFinite(lowest) ? c.fmt(lowest, 2) : '∞' }))}</p>`);
  }
  if (st.stiffness) out.push(`<p>${esc(c.tr('jointReport.stiffness.summary', { initial: Number.isFinite(st.stiffness.initial) ? c.fmt(st.stiffness.initial, 0) : '∞', ec3: c.tr(`jointStudy.class.${st.stiffness.ec3}`), aisc: c.tr(`jointStudy.class.${st.stiffness.aisc}`) }))}</p>`);
  return out.join('');
}

/** Groups of checks, in the order the report prints them. */
const GROUPS: { key: string; kinds: FeCheck['kind'][] }[] = [
  { key: 'plates', kinds: ['plateStrain'] },
  { key: 'bolts', kinds: ['boltTension', 'boltShear', 'boltTensionWithShear', 'slip'] },
  { key: 'bearing', kinds: ['bearing', 'boltTearOut'] },
  { key: 'welds', kinds: ['weldStrain', 'weldStress', 'weldNormal'] },
  { key: 'concrete', kinds: ['concreteCrushing'] },
  { key: 'anchors', kinds: ['anchorFriction', 'anchorBreakout', 'anchorPullout', 'anchorSideBlowout', 'anchorShearBreakout', 'anchorPryout', 'anchorInteraction'] },
  { key: 'detailing', kinds: ['boltSpacing', 'boltEdge', 'boltEdgeMax', 'boltSpacingMax', 'weldSizeMin', 'weldSizeMax', 'boltRoot'] },
];

function figure(svg: string, caption: string): string {
  return `<figure>${svg}<figcaption>${esc(caption)}</figcaption></figure>`;
}

function steelName(input: FeJointInput, c: RenderContext) {
  return (id: string) => {
    const s = input.steels.find((x) => x.id === id);
    return s ? c.tr('jointReport.steelName', { fy: Math.round(s.yieldStress / 1e3), fu: Math.round(s.ultimate / 1e3) }) : id;
  };
}

/** The forces of a combination, member by member, in the members' axes. */
function loadsTable(study: JointStudy, cs: JointCase, c: RenderContext): string {
  const f = (v: number) => c.fmt(v, 2);
  return table(['', 'N [kN]', 'Vy [kN]', 'Vz [kN]', 'Mx [kN·m]', 'My [kN·m]', 'Mz [kN·m]'],
    study.members.map((m) => { const r = cs.forces[m.id] ?? [0, 0, 0, 0, 0, 0]; return [`<b>${esc(m.name)}</b>`, ...r.map(f)]; }), 'num');
}

function unbalanced(r: FeCaseResult, c: RenderContext): string {
  const F = Math.hypot(...r.unbalancedForce), M = Math.hypot(...r.unbalancedMoment);
  if (F < 0.05 && M < 0.005) return `<p class="muted">${esc(c.tr('jointReport.balanced'))}</p>`;
  const v = (a: Vec3) => a.map((x) => c.fmt(x, 2)).join('; ');
  return `<p>${esc(c.tr('jointReport.unbalanced', { force: v(r.unbalancedForce), moment: v(r.unbalancedMoment) }))}</p>`;
}

/** The worst check of each group, as one line per group with its state. */
function checksSummary(r: FeCaseResult, label: (p: string) => string, c: RenderContext): string {
  const rows = GROUPS.flatMap((g) => {
    const list = r.checks.filter((x) => g.kinds.includes(x.kind) && (x.decides || isDetailing(x.kind)));
    if (list.length === 0) return [];
    const worst = rankedChecks(list, 1)[0]!;
    return [[esc(c.tr(`jointReport.group.${g.key}`)), esc(c.tr(`jointFe.check.${worst.kind}`)), esc(label(worst.part)), `<span class="${STATE_CLASS(worst.ratio)}">${c.fmt(worst.ratio, 3)}</span>`]];
  });
  return table([c.tr('jointReport.col.group'), c.tr('jointReport.col.check'), c.tr('jointReport.col.part'), 'η'], rows);
}

/** Every check of one group, one row per part, with demand, capacity and ratio. */
function checksTable(r: FeCaseResult, kinds: FeCheck['kind'][], label: (p: string) => string, c: RenderContext): string {
  const list = rankedChecks(r.checks.filter((x) => kinds.includes(x.kind)));
  const fmt = (x: FeCheck) => {
    const s = checkShown(x), detail = isDetailing(x.kind);
    const capacity = `${detail ? (x.kind.endsWith('Max') ? '≤ ' : '≥ ') : ''}${c.fmt(s.capacity, 2)} ${s.unit}`;
    return [esc(label(x.part)), esc(c.tr(`jointFe.check.${x.kind}`)), `${c.fmt(s.demand, 2)} ${s.unit}`, capacity, x.decides || detail ? `<span class="${STATE_CLASS(x.ratio)}">${c.fmt(x.ratio, 3)}</span>` : `<span class="muted">${c.fmt(x.ratio, 3)}</span>`];
  };
  return table([c.tr('jointReport.col.part'), c.tr('jointReport.col.check'), c.tr('jointReport.col.demand'), c.tr('jointReport.col.capacity'), 'η'], list.map(fmt), 'checks');
}

/** Each bolt in one row: its tension and shear, the ratio of each and of both, and its worst bearing. */
function boltsTable(r: FeCaseResult, label: (p: string) => string, c: RenderContext): string {
  const by = new Map<string, Partial<Record<FeCheck['kind'], FeCheck>>>();
  for (const x of r.checks) {
    if (!['boltTension', 'boltShear', 'boltTensionWithShear', 'bearing', 'boltTearOut', 'slip'].includes(x.kind)) continue;
    const bolt = x.part.split('@')[0]!;
    const at = by.get(bolt) ?? {};
    const slot = x.kind === 'boltTearOut' ? 'bearing' : x.kind;
    if (slot !== 'bearing' || !at.bearing || x.ratio > at.bearing.ratio) at[slot] = x;
    by.set(bolt, at);
  }
  const worst = (row: Partial<Record<FeCheck['kind'], FeCheck>>) => Math.max(...Object.values(row).map((x) => x!.ratio));
  const slipping = r.checks.some((x) => x.kind === 'slip');
  const eta = (x?: FeCheck) => (x ? `<span class="${STATE_CLASS(x.ratio)}">${c.fmt(x.ratio, 3)}</span>` : '—');
  const rows = [...by].sort((a, b) => worst(b[1]) - worst(a[1])).map(([bolt, row]) => [
    esc(label(bolt)), row.boltTension ? c.fmt(row.boltTension.demand, 2) : '—', row.boltShear ? c.fmt(row.boltShear.demand, 2) : '—',
    eta(row.boltTension), eta(row.boltShear), eta(row.boltTensionWithShear), eta(row.bearing), ...(slipping ? [eta(row.slip)] : []),
  ]);
  return table([c.tr('jointReport.col.part'), 'Tu [kN]', 'Vu [kN]', c.tr('jointReport.col.etaTension'), c.tr('jointReport.col.etaShear'), c.tr('jointReport.col.etaBoth'), c.tr('jointReport.col.etaBearing'), ...(slipping ? [c.tr('jointReport.col.etaSlip')] : [])], rows, 'num');
}

function glossary(symbols: readonly string[], c: RenderContext): string {
  return table([c.tr('memo.ficha.symbol'), c.tr('jointReport.col.meaning')], symbols.map((s) => [`<b>${esc(s)}</b>`, esc(c.tr(`jointReport.symbol.${symbolKey(s)}`))]), 'glossary');
}
const symbolKey = (s: string) => ({ 'φ': 'phi', 'φRn': 'phiRn', 'F′nt': 'Fnt1', 'εPl': 'epl', 'εlim': 'elim', 'σ⊥': 'sperp', 'τ⊥': 'tperp', 'τ∥': 'tpar', 'εc': 'ec', 'εcu': 'ecu', 'μ': 'mu', 'f′c': 'fc' } as Record<string, string>)[s] ?? s;
const symbolsOf = (rows: readonly CheckRow[]) => SYMBOLS.filter((s) => rows.some((r) => (r.formula ?? '').includes(s) || r.inputs.some((i) => i.symbol === s) || (r.derivation ?? []).some((l) => l.includes(s))));

function bomTables(bom: Bom, c: RenderContext, drawings: boolean, label: (p: string) => string): string {
  const f = (v: number, d = 1) => c.fmt(v, d);
  const plates = table([c.tr('jointReport.bom.piece'), 't [mm]', c.tr('jointReport.bom.size'), c.tr('jointReport.bom.holes'), c.tr('jointReport.bom.steel'), c.tr('jointReport.bom.mass')],
    bom.plates.map((p) => [esc(label(p.id)), f(p.thickness), `${f(p.width, 0)} × ${f(p.height, 0)}`, String(p.holes), esc(p.steel), f(p.mass, 2)]), 'num');
  const angles = table([c.tr('jointReport.bom.piece'), c.tr('jointReport.bom.profile'), c.tr('jointReport.bom.length'), c.tr('jointReport.bom.steel'), c.tr('jointReport.bom.mass')],
    bom.angles.map((a) => [esc(label(a.id)), esc(a.profile), String(a.length), esc(a.steel), f(a.mass, 2)]), 'num');
  const bolts = table([c.tr('jointReport.bom.bolt'), c.tr('jointReport.bom.grade'), c.tr('jointReport.bom.length'), c.tr('jointReport.bom.grip'), c.tr('jointReport.bom.count')],
    bom.bolts.map((b) => [`M${b.diameter}${b.preloaded ? ` · ${esc(c.tr('jointReport.bom.preloaded'))}` : ''}`, b.grade, String(b.length), String(b.grip), String(b.count)]), 'num');
  const anchors = table([c.tr('jointReport.bom.anchor'), c.tr('jointReport.bom.embedment'), c.tr('jointReport.bom.length'), c.tr('jointReport.bom.count')],
    bom.anchors.map((a) => [`Ø${a.diameter}`, String(a.embedment), String(a.length), String(a.count)]), 'num');
  const welds = table([c.tr('jointReport.bom.weld'), c.tr('jointReport.bom.kind'), 'a [mm]', c.tr('jointReport.bom.leg'), c.tr('jointReport.bom.sides'), c.tr('jointReport.bom.length'), c.tr('jointReport.bom.deposit')],
    bom.welds.map((w) => [esc(`${label(w.part)} → ${label(w.to)}`), esc(c.tr(`jointReport.weld.${w.kind}`)), f(w.throat), w.kind === 'fillet' ? f(w.leg) : '—', esc(c.tr(w.sides === 'one' ? 'jointReport.weldSides.single' : 'jointReport.weldSides.double')), String(w.length), f(w.deposit, 3)]), 'num');
  const drilling = table([c.tr('jointReport.bom.member'), c.tr('jointReport.bom.holes'), 'Ø [mm]'], bom.drilling.map((d) => [esc(label(d.member)), String(d.holes), d.diameters.map((x) => f(x)).join(', ')]), 'num');
  const totals = `<p class="totals">${esc(c.tr('jointReport.bom.totals', { steel: f(bom.totals.steel, 2), weld: f(bom.totals.weld, 3), bolts: bom.totals.bolts, anchors: bom.totals.anchors, holes: bom.totals.holes }))}</p>`;
  const parts = [
    bom.plates.length ? `<h4>${esc(c.tr('jointReport.bom.plates'))}</h4>${plates}` : '',
    bom.angles.length ? `<h4>${esc(c.tr('jointReport.bom.angles'))}</h4>${angles}` : '',
    bom.bolts.length ? `<h4>${esc(c.tr('jointReport.bom.bolts'))}</h4>${bolts}` : '',
    bom.anchors.length ? `<h4>${esc(c.tr('jointReport.bom.anchors'))}</h4>${anchors}` : '',
    bom.welds.length ? `<h4>${esc(c.tr('jointReport.bom.welds'))}</h4>${welds}` : '',
    bom.drilling.length ? `<h4>${esc(c.tr('jointReport.bom.drilling'))}</h4>${drilling}` : '',
    totals,
  ];
  if (drawings) {
    const pieces = bom.plates.map((p) => p.piece);
    parts.push(`<h4>${esc(c.tr('jointReport.bom.drawings'))}</h4><div class="drawings">${pieces.map((p) => figure(pieceSvg(pieceDrawing(p, pieceLabels(p, label, c)), 85), label(p.id))).join('')}</div>`);
  }
  return parts.join('');
}

export function pieceLabels(p: { id: string; thickness: number; width: number; height: number; steel: string; mass: number }, label: (p: string) => string, c: RenderContext) {
  return {
    title: c.tr('jointReport.piece.title', { name: label(p.id), t: c.fmt(p.thickness, 0), w: c.fmt(p.width, 0), h: c.fmt(p.height, 0), steel: p.steel, mass: c.fmt(p.mass, 2) }),
    holes: (count: number, d: number) => c.tr('jointReport.piece.holes', { count, d: c.fmt(d, 1) }),
    corners: c.tr('jointReport.piece.corners'),
    node: c.tr('jointReport.piece.node'),
  };
}

function costTable(bom: Bom, rates: CostRates, c: RenderContext): string {
  const cost = costOf(bom, rates);
  const rows = cost.lines.map((l) => [esc(c.tr(`jointReport.cost.${l.item}`)), `${c.fmt(l.quantity, l.unit === 'pc' ? 0 : 2)} ${l.unit === 'pc' ? esc(c.tr('jointReport.cost.pieces')) : l.unit}`, `${c.fmt(l.rate, 2)} ${esc(cost.currency)}/${l.unit === 'pc' ? esc(c.tr('jointReport.cost.piece')) : l.unit}`, `${c.fmt(l.amount, 2)} ${esc(cost.currency)}`]);
  rows.push([`<b>${esc(c.tr('jointReport.cost.total'))}</b>`, '', '', `<b>${c.fmt(cost.total, 2)} ${esc(cost.currency)}</b>`]);
  return table([c.tr('jointReport.cost.item'), c.tr('jointReport.cost.quantity'), c.tr('jointReport.cost.rate'), c.tr('jointReport.cost.amount')], rows, 'num');
}

/** The combinations a report prints: the governing one, or each analysed. */
function casesToPrint(d: StudyReportData, o: JointReportOptions): { result: FeCaseResult; cs: JointCase }[] {
  const pairs = d.cases.map((r, i) => (r ? { result: r, cs: d.study.cases[i]! } : null)).filter((x): x is { result: FeCaseResult; cs: JointCase } => !!x && !!x.cs);
  if (o.cases === 'all') return pairs;
  const worst = governingCase(d.cases);
  return pairs.filter((p) => p.result === worst);
}

const VIEW_KEY: Record<FigureView, string> = { iso: 'iso', front: 'front', top: 'top', right: 'right', x: 'x', y: 'y', z: 'z' };

function studyBody(d: StudyReportData, o: JointReportOptions, input: JointReportInput, c: RenderContext, glossaryAt: Set<string>): string {
  const { study } = d;
  const name = (id: number) => study.members.find((m) => m.id === id)?.name;
  const label = boltAware((p: string) => partLabel(p, (k) => c.tr(k), name), c);
  const labels = new Map(study.members.map((m) => [`m${m.id}`, m.name]));
  const style = (w = 520, h = 380) => ({ width: w, height: h, mono: o.mono, labels });
  const out: string[] = [];
  const printed = casesToPrint(d, o);
  const worst = governingCase(d.cases);
  const verdict = !d.input ? c.tr('jointReport.verdict.blocked', { why: d.blocked ?? '' })
    : !worst ? c.tr('jointReport.verdict.notAnalysed')
    : verdictOf(worst) === 'short' ? c.tr('jointReport.verdict.short', { share: Math.round(100 * worst.analysis.loadFactor) })
    : c.tr(worst.passes ? 'jointReport.verdict.ok' : 'jointReport.verdict.fails', { eta: c.fmt(worst.utilization, 2), name: study.cases[d.cases.indexOf(worst)]?.name ?? '' });
  out.push(`<p class="verdict ${!worst ? '' : worst.passes && verdictOf(worst) === 'ok' ? 's-ok' : 's-fail'}">${esc(verdict)}</p>`);
  if (worst && !isWhole(study, d.left ?? [])) out.push(`<p class="s-fail">${esc(c.tr('jointStudy.evidence.reason.leftOut'))}</p>`);
  if (worst?.limit) out.push(`<p>${esc(c.tr(worst.limit.lost ? 'jointFe.limit.lost' : worst.limit.reached ? 'jointReport.limit.reached' : 'jointReport.limit.notReached', { factor: c.fmt(worst.limit.factor, 2) }))}</p>`);

  if (o.kind === 'summary') {
    if (worst) out.push(checksSummary(worst, label, c));
    if (worst && worst.checks.some((x) => isDetailing(x.kind))) out.push(`<p class="${worst.detailingPasses ? 's-ok' : 's-fail'}">${esc(c.tr(worst.detailingPasses ? 'jointReport.detailing.ok' : 'jointReport.detailing.broken', { n: worst.checks.filter((x) => isDetailing(x.kind) && x.ratio > 1 + 1e-9).length }))}</p>`);
    if (o.stability && d.stability) out.push(stabilitySummary(d.stability, c));
    if (d.geometry) out.push(figure(modelFigure(d.geometry, VIEW_FROM.iso, style(420, 300)), c.tr('jointReport.view.iso')));
    return out.join('\n');
  }

  if (o.kind === 'detailed' && d.input && d.geometry) {
    out.push(`<h3>${esc(c.tr('jointReport.design'))}</h3>`);
    out.push(table([c.tr('jointReport.col.member'), c.tr('jointReport.col.profile'), c.tr('jointReport.col.role'), c.tr('jointReport.col.direction'), c.tr('jointReport.col.notes')], study.members.map((m) => describeMember(m, c).map(esc))));
    out.push(table([c.tr('jointReport.col.member'), c.tr('jointReport.col.joinedTo'), c.tr('jointReport.col.connection'), c.tr('jointReport.col.fastening')], study.connections.map((x) => connectionSummary(x, study, c).map(esc))));
    if (o.views.length) out.push(`<div class="views">${o.views.map((v) => figure(modelFigure(d.geometry!, VIEW_FROM[v], style(360, 270)), c.tr(`jointReport.view.${VIEW_KEY[v]}`))).join('')}</div>`);
    if (o.sections) {
      const seen = new Map<string, string>();
      for (const m of study.members) if (m.section && m.profile && !seen.has(m.profile)) seen.set(m.profile, sectionSvg(m.section, o.mono));
      if (seen.size) out.push(`<h4>${esc(c.tr('jointReport.sections'))}</h4><div class="sections">${[...seen].map(([p, svg]) => figure(svg, p)).join('')}</div>`);
    }
    if (o.gallery && study.gallery?.length) out.push(`<div class="views">${study.gallery.filter((g) => !g.field).map((g) => figure(modelFigure(d.geometry!, g.from, style(360, 270), shotView(g)), g.caption)).join('')}</div>`);
  }

  if (o.kind === 'detailed') {
    for (const { result, cs } of printed) {
      out.push(`<h3>${esc(c.tr('jointReport.case', { name: cs.name || c.tr('jointFe.allLoads') }))}</h3>`);
      out.push(loadsTable(study, cs, c));
      out.push(unbalanced(result, c));
      const a = result.analysis;
      out.push(`<p class="muted">${esc(c.tr('jointReport.analysis', { factor: c.fmt(a.loadFactor, 2), steps: a.steps.length, elements: a.size.elements, equations: a.size.equations }))}${d.input?.options?.geometric ? ` ${esc(c.tr('jointReport.gmna'))}` : ''}${a.failure ? ` ${esc(a.failure)}` : ''}</p>`);
      if (o.evidence) out.push(evidenceSection(result, d.input?.options?.control?.tolerance ?? 1e-4, !!d.input?.options?.geometric, d.mesh ?? null, isWhole(study, d.left ?? []), c));
      out.push(`<h4>${esc(c.tr('jointReport.summaryOfChecks'))}</h4>${checksSummary(result, label, c)}`);
      if (result.checks.some((x) => isDetailing(x.kind))) out.push(`<p class="${result.detailingPasses ? 's-ok' : 's-fail'}">${esc(c.tr(result.detailingPasses ? 'jointReport.detailing.ok' : 'jointReport.detailing.broken', { n: result.checks.filter((x) => isDetailing(x.kind) && x.ratio > 1 + 1e-9).length }))}</p>`);
      if (d.geometry) {
        const figs: string[] = [];
        if (o.status) figs.push(figure(resultFigure(d.geometry, result, VIEW_FROM.iso, style(), { field: 'status', deformed: o.deformed }), c.tr('jointReport.fig.status')));
        if (o.stress) figs.push(figure(resultFigure(d.geometry, result, VIEW_FROM.iso, style(), { field: 'stress', deformed: o.deformed, title: c.tr('jointReport.fig.stressShort') }), c.tr('jointReport.fig.stress')));
        if (o.strain) figs.push(figure(resultFigure(d.geometry, result, VIEW_FROM.iso, style(), { field: 'averagedStrain', deformed: o.deformed, title: 'εPl,m' }), c.tr('jointReport.fig.strain')));
        if (o.gallery) for (const g of study.gallery ?? []) if (g.field && (!g.caseId || g.caseId === cs.id)) figs.push(figure(resultFigure(d.geometry, result, g.from, style(), { field: g.field as never, deformed: o.deformed }, shotView(g)), g.caption));
        if (figs.length) out.push(`<div class="results">${figs.join('')}</div>`);
      }
      for (const g of GROUPS) {
        const t = g.key === 'bolts' ? boltsTable(result, label, c) : g.key === 'bearing' ? '' : checksTable(result, g.kinds, label, c);
        const kinds = g.key === 'bolts' ? [...g.kinds, 'bearing' as const, 'boltTearOut' as const] : g.kinds;
        if (!t) continue;
        out.push(`<h4>${esc(c.tr(`jointReport.group.${g.key}`))}</h4>${t}`);
        if (o.formulas !== 'none' && d.input && d.geometry) {
          const rows = result.checks.filter((x) => kinds.includes(x.kind)).map((x) => rowOf(x, { input: d.input!, geometry: d.geometry!, label, tr: c.tr, fmt: c.fmt, combination: cs.name, result }));
          const kept = rowsAt(rows, o.formulas);
          out.push(kept.map((r) => renderFicha(r, c)).join(''));
          const symbols = symbolsOf(kept);
          if (o.glossary === 'perTable' && symbols.length) out.push(glossary(symbols, c));
          for (const s of symbols) glossaryAt.add(s);
        }
        if (g.key === 'welds' && o.welds && d.input) {
          const welds = [...result.analysis.welds].sort((x, y) => y.utilization - x.utilization).slice(0, o.formulas === 'all' ? Infinity : 3);
          const names = { perpendicular: 'σ⊥', shearAcross: 'τ⊥', shearAlong: 'τ∥', equivalent: c.tr('jointReport.fig.equivalent'), strength: c.tr('jointReport.fig.strength'), along: c.tr('jointReport.fig.along') };
          out.push(`<div class="welds">${welds.map((w) => figure(weldDiagram(w, d.input!.welds.strength, { width: 340, height: 190, mono: o.mono }, names), label(w.id))).join('')}</div>`);
        }
      }
    }
  }

  if (o.kind === 'detailed' && o.stability && d.stability) out.push(stabilityChapter(study, d.stability, d.geometry, style, c, (id) => study.members.find((m) => m.id === id)?.name ?? `#${id}`));

  if ((o.kind === 'bom' || (o.kind === 'detailed' && o.bom !== 'none')) && d.input && d.geometry) {
    const bom = bomOf(d.geometry, d.input, steelName(d.input, c), study.origin);
    out.push(`<h3>${esc(c.tr('jointReport.bom'))}</h3>`);
    out.push(bomTables(bom, c, o.kind === 'bom' || o.bom === 'drawings', label));
    if (o.cost) out.push(`<h3>${esc(c.tr('jointReport.cost'))}</h3>${costTable(bom, input.rates, c)}`);
  }
  return out.join('\n');
}

/** Bolts and anchors named as such: «b30» reads «Bolt b30», «a2» «Anchor a2», on their own and inside a bearing. */
export function boltAware(label: (p: string) => string, c: Pick<RenderContext, 'tr'>): (p: string) => string {
  const one = (id: string) => (/^b\d+(~\d+)?$/.test(id) ? `${c.tr('jointReport.bom.bolt')} ${id.split('~')[0]}` : /^a\d+(~\d+)?$/.test(id) ? `${c.tr('jointReport.bom.anchor')} ${id.split('~')[0]}` : null);
  return (p) => {
    const [bolt, plate] = p.split('@') as [string, string?];
    const named = one(bolt);
    if (!named) return label(p);
    return plate ? `${named} · ${label(plate)}` : named;
  };
}

const shotView = (g: JointShot) => ({ from: g.from, target: g.target, span: g.span });

const STYLE = `
@page { size: A4; margin: 16mm 14mm; }
body { font-family: Helvetica, Arial, sans-serif; font-size: 9.5pt; color: #111; background: #fff; }
h1 { font-size: 18pt; margin: 20mm 0 4mm; } h2 { font-size: 13pt; border-bottom: 1.4px solid #333; margin-top: 8mm; page-break-after: avoid; }
h3 { font-size: 11pt; margin: 5mm 0 2mm; page-break-after: avoid; } h4 { font-size: 10pt; margin: 4mm 0 1.5mm; page-break-after: avoid; }
h5 { font-size: 9.5pt; margin: 3mm 0 1mm; text-decoration: underline; } .clause { font-weight: normal; text-decoration: none; color: #444; }
table { border-collapse: collapse; width: 100%; margin: 1.5mm 0 3mm; font-size: 8.5pt; page-break-inside: auto; } th, td { border: 0.5px solid #999; padding: 1mm 1.5mm; text-align: left; vertical-align: top; }
th { background: #eee; } table.num td:not(:first-child), table.checks td:nth-child(n+3) { text-align: right; font-variant-numeric: tabular-nums; } tr { page-break-inside: avoid; }
.muted { color: #555; } .verdict { font-size: 11pt; font-weight: bold; padding: 2mm 3mm; border-radius: 1mm; } .s-ok { color: #1f6b2a; } .s-near { color: #8a6d00; } .s-fail { color: #a01e1e; }
.verdict.s-ok { background: #d9efd5; } .verdict.s-fail { background: #f5d0cc; }
figure { margin: 2mm 0; page-break-inside: avoid; display: inline-block; vertical-align: top; } figcaption { font-size: 8pt; color: #444; text-align: center; }
figure svg { max-width: 100%; height: auto; } .views figure { width: 49%; } .results figure { width: 100%; } .welds figure { width: 49%; } .sections figure { width: 24%; } .drawings figure { width: 49%; }
.ficha { margin: 2mm 0 3mm; page-break-inside: avoid; } .hold { display: flex; justify-content: space-between; align-items: center; padding: 1.5mm 3mm; border-radius: 1mm; margin: 1mm 0; }
.hold.ok { background: #d9efd5; } .hold.nearLimit { background: #f5ecc8; } .hold.fail { background: #f5d0cc; } .formula { font-family: 'Times New Roman', serif; font-size: 10.5pt; }
pre { white-space: pre-wrap; font-size: 8.5pt; background: #f6f6f6; padding: 1.5mm 2mm; margin: 1mm 0; } details summary { font-size: 8.5pt; color: #444; }
.cover dl { display: grid; grid-template-columns: 45mm 1fr; gap: 1mm 4mm; } .cover dt { color: #555; } .page { page-break-before: always; } .totals { font-weight: bold; }
@media screen { body { padding: 8mm; max-width: 200mm; margin: auto; } }
`;
const MONO = `.s-ok, .s-near, .s-fail { color: #000 !important; } .verdict, .hold { background: #eee !important; border: 0.6px solid #000; } th { background: #ddd; }`;

/** The report as one HTML document. */
export function renderJointReport(input: JointReportInput, o: JointReportOptions, c: RenderContext, lang = 'es'): string {
  const p = input.project;
  const title = c.tr(`jointReport.title.${o.kind}`);
  const parts: string[] = [];
  if (o.project) {
    parts.push(`<section class="cover"><h1>${esc(title)}</h1><dl>
<dt>${esc(c.tr('jointReport.project'))}</dt><dd>${esc(p.name)}</dd>${p.client ? `<dt>${esc(c.tr('memo.cover.client'))}</dt><dd>${esc(p.client)}</dd>` : ''}${p.site ? `<dt>${esc(c.tr('memo.cover.site'))}</dt><dd>${esc(p.site)}</dd>` : ''}
${p.jobNumber ? `<dt>${esc(c.tr('jointReport.jobNumber'))}</dt><dd>${esc(p.jobNumber)}</dd>` : ''}${p.designer ? `<dt>${esc(c.tr('jointReport.designer'))}</dt><dd>${esc(p.designer)}</dd>` : ''}${p.checker ? `<dt>${esc(c.tr('jointReport.checker'))}</dt><dd>${esc(p.checker)}</dd>` : ''}
<dt>${esc(c.tr('memo.cover.date'))}</dt><dd>${esc(p.date)}</dd>${p.revision ? `<dt>${esc(c.tr('sheet.tb.revision'))}</dt><dd>${esc(p.revision)}</dd>` : ''}
<dt>${esc(c.tr('jointReport.method'))}</dt><dd>${esc(c.tr('jointReport.methodName'))}</dd></dl></section>`);
  } else parts.push(`<h1>${esc(title)}</h1>`);
  if (o.paragraph.trim()) parts.push(`<section class="paragraph">${o.paragraph.trim().split(/\n{2,}/).map((x) => `<p>${esc(x)}</p>`).join('')}</section>`);

  if (input.studies.length > 1 || o.kind === 'summary') {
    const rows = input.studies.map((d) => {
      const worst = governingCase(d.cases);
      const state = !d.input ? c.tr('jointReport.state.blocked') : !worst ? c.tr('jointReport.state.notAnalysed') : verdictOf(worst) === 'short' ? c.tr('jointReport.state.short') : c.tr(worst.passes ? 'jointReport.state.ok' : 'jointReport.state.fails');
      return [esc(d.study.name), String(d.study.members.length), String(d.study.connections.length), worst ? `<span class="${STATE_CLASS(worst.utilization)}">${c.fmt(worst.utilization, 3)}</span>` : '—', esc(state)];
    });
    parts.push(`<h2>${esc(c.tr('jointReport.overview'))}</h2>${table([c.tr('jointReport.col.joint'), c.tr('jointReport.col.members'), c.tr('jointReport.col.connections'), 'η', c.tr('jointReport.col.state')], rows)}`);
  }

  if (o.materials && o.kind !== 'bom') {
    const steels = new Map<string, string[]>();
    for (const d of input.studies) for (const s of d.input?.steels ?? []) steels.set(s.id, [s.id, c.fmt(s.e / 1e6, 0), c.fmt(s.yieldStress / 1e3, 0), c.fmt(s.ultimate / 1e3, 0)]);
    const fexx = [...new Set(input.studies.map((d) => d.study.weldFexx))];
    const blocks = input.studies.flatMap((d) => (d.input?.foundation?.block ? [d.input.foundation.block] : []));
    parts.push(`<h2>${esc(c.tr('jointReport.materials'))}</h2>${table([c.tr('jointReport.col.steel'), 'E [GPa]', c.tr('jointReport.col.fyPlate'), 'fu [MPa]'], [...steels.values()], 'num')}
<p>${esc(c.tr('jointReport.weldMetal', { fexx: fexx.join(', ') }))}</p>${blocks.length ? `<p>${esc(c.tr('jointReport.concrete', { fc: [...new Set(blocks.map((b) => c.fmt(b.compressiveStrength / 1e3, 0)))].join(', ') }))}</p>` : ''}`);
  }

  const glossaryAt = new Set<string>();
  for (const d of input.studies) parts.push(`<section class="chapter page"><h2>${esc(d.study.name)}</h2>${studyBody(d, o, input, c, glossaryAt)}</section>`);

  if (o.formulas !== 'none' && o.glossary === 'single' && glossaryAt.size) parts.push(`<h2>${esc(c.tr('jointReport.glossary'))}</h2>${glossary([...glossaryAt], c)}`);
  if (o.code && o.kind !== 'bom') parts.push(`<h2>${esc(c.tr('jointReport.code'))}</h2>${codeSettings(input, c)}`);
  if (o.theory && o.kind !== 'bom') parts.push(`<h2>${esc(c.tr('jointReport.theory'))}</h2>${['plates', 'members', 'bolts', 'welds', 'contact', 'concrete', 'loads', 'checks', 'limit', 'buckling', 'stiffness'].map((k) => `<h4>${esc(c.tr(`jointReport.theory.${k}.title`))}</h4><p>${esc(c.tr(`jointReport.theory.${k}`))}</p>`).join('')}`);
  if (o.program) parts.push(`<h2>${esc(c.tr('jointReport.program'))}</h2><p>${esc(c.tr('jointReport.programText', { version: input.program.version, date: p.date }))}</p>`);

  return `<!doctype html><html lang="${esc(lang)}"><head><meta charset="utf-8"><title>${esc(title)} — ${esc(p.name)}</title><style>${STYLE}${o.mono ? MONO : ''}</style></head><body>${parts.join('\n')}</body></html>`;
}

function codeSettings(input: JointReportInput, c: RenderContext): string {
  const first = input.studies.find((d) => d.input)?.input;
  const limit = first?.options?.strainLimit ?? 0.05;
  const rows = [
    [c.tr('jointReport.set.code'), 'CIRSOC 301-2018 · AISC 360'],
    [c.tr('jointReport.set.phiBolt'), '0,75 (J.3.6, J.3.10)'],
    [c.tr('jointReport.set.phiWeld'), '0,75 (J.2.4)'],
    [c.tr('jointReport.set.plateFactor'), c.fmt(first?.plateFactor ?? 0.9, 2)],
    [c.tr('jointReport.set.strainLimit'), `${c.fmt(limit * 100, 1)} %`],
    [c.tr('jointReport.set.crushing'), '3,5 ‰'],
    [c.tr('jointReport.set.mesh'), c.fmt(first?.options?.meshFactor ?? 1, 2)],
  ];
  return table([c.tr('jointReport.col.setting'), c.tr('jointReport.col.value')], rows.map(([a, b]) => [esc(a!), esc(b!)]));
}
