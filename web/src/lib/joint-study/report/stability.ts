/**
 * The chapter of a joint's report on what the analyses besides strength found: the modes of
 * buckling of each combination with the first drawn, and the moment–rotation of the connection
 * asked for, drawn, with its stiffness and classification.
 */
import type { RenderContext } from '../../report/memoria/render';
import type { FeBuckling, FeCaseResult, FeJointGeometry } from '../../connection/fe/types';
import type { StiffnessResult } from '../stiffness';
import type { JointStudy } from '../study';
import { VIEW_FROM, resultFigure, type FigureStyle } from './figures';

export interface StabilityData {
  buckling: FeBuckling | null;
  stiffness: StiffnessResult | null;
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const figure = (svg: string, caption: string) => `<figure>${svg}<figcaption>${esc(caption)}</figcaption></figure>`;

/** The multiple below which a joint's buckling asks for an analysis that follows its deflection, and the one below which it buckles first. */
export const BUCKLING_GOVERNS = 15;

export function bucklingVerdictKey(lowest: number): string {
  return lowest >= BUCKLING_GOVERNS ? 'jointStudy.buckling.none' : lowest >= 1 ? 'jointStudy.buckling.gmna' : 'jointStudy.buckling.below';
}

/** A mode drawn on the joint: its shape as the plates' motion, a thousandth of it so the field, in millimetres, reads up to one. */
export function modeResult(buckling: FeBuckling, caseIndex: number, mode: number, scale = 1e-3): FeCaseResult | null {
  const c = buckling.cases[caseIndex], m = c?.modes[mode];
  if (!c || !m) return null;
  const plates = c.analysis.plates.map((p, i) => ({ ...p, displacement: (m.plates[i] ?? p.nodes.map(() => [0, 0, 0])).map((d) => [d[0] * scale, d[1] * scale, d[2] * scale] as [number, number, number]) }));
  return { id: c.id, analysis: { ...c.analysis, plates }, checks: [], utilization: 0, passes: true, detailingPasses: true, unbalancedForce: [0, 0, 0], unbalancedMoment: [0, 0, 0] };
}

/** The moment–rotation curve as a vector figure, with the initial stiffness and the moment of the limit. */
export function curveSvg(s: StiffnessResult, c: RenderContext, mono = false, W = 460, H = 280): string {
  const x0 = 60, y0 = 16, x1 = W - 16, y1 = H - 40;
  const maxR = Math.max(...s.curve.map((p) => p.rotation), 1e-9) * 1000, maxM = Math.max(...s.curve.map((p) => p.moment), s.limit ?? 0, 1e-9);
  const X = (r: number) => x0 + ((r * 1000) / maxR) * (x1 - x0), Y = (m: number) => y1 - (m / maxM) * (y1 - y0);
  const ink = mono ? '#222' : '#1d2731', curve = mono ? '#000' : '#c0392b', limit = mono ? '#555' : '#d9534f', grid = '#d0d4d9';
  const ticks = [0, 0.25, 0.5, 0.75, 1];
  const out: string[] = [`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" font-family="Helvetica, Arial, sans-serif" font-size="10">`];
  for (const k of ticks) {
    out.push(`<line x1="${x0}" x2="${x1}" y1="${Y(k * maxM).toFixed(1)}" y2="${Y(k * maxM).toFixed(1)}" stroke="${grid}" stroke-width="0.5"/>`);
    out.push(`<text x="${x0 - 6}" y="${(Y(k * maxM) + 3).toFixed(1)}" text-anchor="end" fill="${ink}">${esc(c.fmt(k * maxM, 1))}</text>`);
    out.push(`<line y1="${y0}" y2="${y1}" x1="${(x0 + k * (x1 - x0)).toFixed(1)}" x2="${(x0 + k * (x1 - x0)).toFixed(1)}" stroke="${grid}" stroke-width="0.5"/>`);
    out.push(`<text x="${(x0 + k * (x1 - x0)).toFixed(1)}" y="${y1 + 14}" text-anchor="middle" fill="${ink}">${esc(c.fmt(k * maxR, 2))}</text>`);
  }
  out.push(`<line x1="${x0}" y1="${y1}" x2="${x1}" y2="${y1}" stroke="${ink}"/><line x1="${x0}" y1="${y0}" x2="${x0}" y2="${y1}" stroke="${ink}"/>`);
  if (Number.isFinite(s.initial) && s.initial > 0) {
    const r = Math.min(maxR / 1000, maxM / s.initial);
    out.push(`<line x1="${X(0)}" y1="${Y(0)}" x2="${X(r).toFixed(1)}" y2="${Y(r * s.initial).toFixed(1)}" stroke="${ink}" stroke-width="0.8" stroke-dasharray="5 3"/>`);
    out.push(`<text x="${(X(r) - 4).toFixed(1)}" y="${(Y(r * s.initial) + 12).toFixed(1)}" text-anchor="end" fill="${ink}">Sj,ini</text>`);
  }
  if (s.limit !== null) {
    out.push(`<line x1="${x0}" x2="${x1}" y1="${Y(s.limit).toFixed(1)}" y2="${Y(s.limit).toFixed(1)}" stroke="${limit}" stroke-width="0.8" stroke-dasharray="7 3"/>`);
    out.push(`<text x="${x1}" y="${(Y(s.limit) - 4).toFixed(1)}" text-anchor="end" fill="${limit}">Mj,Rd = ${esc(c.fmt(s.limit, 1))}</text>`);
  }
  out.push(`<polyline points="${s.curve.map((p) => `${X(p.rotation).toFixed(1)},${Y(p.moment).toFixed(1)}`).join(' ')}" fill="none" stroke="${curve}" stroke-width="1.6"/>`);
  out.push(`<text x="${(x0 + x1) / 2}" y="${H - 6}" text-anchor="middle" fill="${ink}">φ [mrad]</text>`);
  out.push(`<text x="14" y="${(y0 + y1) / 2}" text-anchor="middle" fill="${ink}" transform="rotate(-90 14 ${(y0 + y1) / 2})">M [kN·m]</text>`);
  out.push('</svg>');
  return out.join('');
}

function table(head: string[], rows: string[][]): string {
  return `<table class="num"><thead><tr>${head.map((h) => `<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((x) => `<td>${x}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
}

/** The chapter: nothing when neither analysis was run on the joint as it stands. */
export function stabilityChapter(study: JointStudy, data: StabilityData, geometry: FeJointGeometry | null, style: (w?: number, h?: number) => FigureStyle, c: RenderContext, memberName: (id: number) => string): string {
  const out: string[] = [];
  const caseName = (id: string) => study.cases.find((x) => x.id === id)?.name || c.tr('jointFe.allLoads');
  const fmtFactor = (x: number) => (Number.isFinite(x) ? c.fmt(x, 2) : '∞');
  if (data.buckling) {
    out.push(`<h4>${esc(c.tr('jointReport.buckling.title'))}</h4><p>${esc(c.tr('jointStudy.analyses.buckling.hint'))}</p>`);
    const all = data.buckling.cases.flatMap((x) => x.modes.map((m) => m.factor));
    if (all.length) {
      const lowest = Math.min(...all);
      out.push(`<p class="verdict ${lowest >= BUCKLING_GOVERNS ? 's-ok' : lowest >= 1 ? 's-near' : 's-fail'}">${esc(c.tr(bucklingVerdictKey(lowest), { factor: fmtFactor(lowest) }))}</p>`);
    }
    out.push(table([esc(c.tr('jointFe.combination')), esc(c.tr('jointStudy.buckling.mode')), 'αcr'], data.buckling.cases.flatMap((x) => x.modes.map((m, k) => [esc(caseName(x.id)), String(k + 1), fmtFactor(m.factor)]))));
    const first = data.buckling.cases.map((x, i) => ({ i, f: x.modes[0]?.factor ?? Infinity })).sort((a, b) => a.f - b.f)[0];
    const shape = first && Number.isFinite(first.f) ? modeResult(data.buckling, first.i, 0) : null;
    if (shape) out.push(`<div class="results">${figure(resultFigure(data.buckling.geometry ?? geometry!, shape, VIEW_FROM.iso, style(), { field: 'displacement', deformed: true, title: 'φ', unit: '' }), c.tr('jointReport.buckling.fig', { name: caseName(data.buckling.cases[first!.i]!.id), factor: fmtFactor(first!.f) }))}</div>`);
  }
  const s = data.stiffness;
  if (s) {
    out.push(`<h4>${esc(c.tr('jointReport.stiffness.title', { member: memberName(s.member), axis: s.axis }))}</h4><p>${esc(c.tr('jointReport.stiffness.text'))}</p>`);
    out.push(figure(curveSvg(s, c, !!style().mono), c.tr('jointReport.stiffness.fig')));
    const v = (x: number, d = 0) => (Number.isFinite(x) ? c.fmt(x, d) : '∞');
    out.push(table([esc(c.tr('jointReport.col.quantity')), esc(c.tr('jointReport.col.value'))], [
      ['Sj,ini', `${v(s.initial)} kN·m/rad`],
      [esc(c.tr('jointStudy.stiffness.secant')), `${v(s.secant)} kN·m/rad`],
      ['Mj,Rd', s.limit !== null ? `${c.fmt(s.limit, 1)} kN·m` : `&gt; ${c.fmt(s.peak, 1)} kN·m`],
      ['Lb', `${c.fmt(s.span, 2)} m`],
      ['E·Ib/Lb', `${v(s.flexural)} kN·m`],
      ['Sj,ini·Lb/(E·Ib)', `${v(s.ratio, 2)} (${esc(c.tr(s.base ? 'jointStudy.stiffness.rigidBase' : 'jointStudy.stiffness.rigidFrom', { k: c.fmt(s.rigid, 1) }))})`],
      ['EN 1993-1-8 5.2.2.5', esc(c.tr(`jointStudy.class.${s.ec3}`))],
      ['AISC 360 B3.4', `${esc(c.tr(`jointStudy.class.${s.aisc}`))} (Ks·L/(E·I) = ${v(s.secantRatio, 2)})`],
    ]));
  }
  return out.length ? `<h3>${esc(c.tr('jointReport.stability'))}</h3>${out.join('\n')}` : '';
}
