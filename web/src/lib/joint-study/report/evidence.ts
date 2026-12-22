/**
 * The verification of a combination in a joint's report: the balance of the joint as a whole,
 * the convergence of the steps, the load carried, the imperfection it started with, and the mesh
 * study when one was run, each quantity with its value, extrapolation, index and verdict, and
 * whether the result is verified or a diagnostic, with why.
 */
import type { RenderContext } from '../../report/memoria/render';
import type { FeCaseResult } from '../../connection/fe/types';
import { evidenceOf, type QuantityKey, type QuantityStudy } from '../verification';

export interface MeshStudyData {
  caseId: string;
  meshes: { size: number; elements: number }[];
  quantities: QuantityStudy[];
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const sci = (x: number) => (x === 0 ? '0' : x.toExponential(1));

function value(key: QuantityKey, v: number, c: RenderContext): string {
  return key === 'turn' ? `${c.fmt(1000 * v, 2)} mrad` : c.fmt(v, key === 'limit' ? 2 : 3);
}

export function evidenceSection(result: FeCaseResult, tolerance: number, geometric: boolean, mesh: MeshStudyData | null, whole: boolean, c: RenderContext): string {
  const own = mesh && mesh.caseId === result.id ? mesh : null;
  const utilization = own?.quantities.find((q) => q.key === 'utilization') ?? null;
  const e = evidenceOf(result, tolerance, geometric, utilization, whole);
  const rows: string[][] = [];
  if (e.balance) rows.push([esc(c.tr('jointStudy.evidence.balance')), esc(c.tr('jointStudy.evidence.balanceValue', { force: sci(e.balance.force), moment: sci(e.balance.moment) })) + (geometric ? ` · ${c.fmt(1000 * e.balance.turn, 1)} mrad` : '')]);
  if (e.residual) rows.push([esc(c.tr('jointStudy.evidence.residual')), esc(c.tr('jointStudy.evidence.residualValue', { largest: sci(e.residual.largest), tolerance: sci(e.residual.tolerance), steps: result.analysis.steps.length }))]);
  rows.push([esc(c.tr('jointStudy.evidence.carried')), `${Math.round(100 * result.analysis.loadFactor)} %`]);
  const im = result.analysis.imperfection;
  if (im) rows.push([esc(c.tr('jointStudy.evidence.imperfection')), esc(c.tr('jointStudy.evidence.imperfectionValue', { mode: im.mode + 1, factor: c.fmt(im.factor, 2), amplitude: c.fmt(1000 * im.amplitude, 2), plate: im.plate }))]);
  rows.push([esc(c.tr('jointStudy.evidence.mesh')), esc(utilization?.study ? c.tr(`jointStudy.evidence.verdict.${utilization.study.verdict}`) : c.tr('jointStudy.evidence.meshNotStudied'))]);
  const out = [`<h4>${esc(c.tr('jointReport.evidence'))}</h4>`, `<p class="verdict ${e.state === 'verified' ? 's-ok' : 's-near'}">${esc(c.tr(`jointStudy.evidence.state.${e.state}`))}: ${esc(c.tr(`jointStudy.evidence.stateHint.${e.state}`))}</p>`];
  out.push(`<table><tbody>${rows.map((r) => `<tr><td>${r[0]}</td><td>${r[1]}</td></tr>`).join('')}</tbody></table>`);
  if (own) {
    const head = [c.tr('jointStudy.evidence.quantity'), c.tr('jointStudy.evidence.value'), c.tr('jointStudy.evidence.extrapolated'), c.tr('jointStudy.evidence.inUseError'), 'GCI', 'p', c.tr('jointStudy.evidence.verdictCol')].map((h) => `<th>${esc(h)}</th>`).join('');
    const body = own.quantities.map((q) => {
      const s = q.study;
      const gci = s?.verdict === 'bounded' ? `± ${c.fmt(50 * (s.spread ?? 0), 1)} %` : s?.gciFine != null ? `${c.fmt(100 * s.gciFine, 2)} %` : '—';
      const error = q.inUseError !== null ? `${c.fmt(100 * q.inUseError, 2)} %` : '—';
      return `<tr><td>${esc(c.tr(`jointStudy.evidence.q.${q.key}`))}</td><td>${q.grids[0] ? value(q.key, q.grids[0].value, c) : '—'}</td><td>${s?.extrapolated != null ? value(q.key, s.extrapolated, c) : '—'}</td><td>${error}</td><td>${gci}</td><td>${s?.order != null ? c.fmt(s.order, 2) : '—'}</td><td>${esc(s ? c.tr(`jointStudy.evidence.verdict.${s.verdict}`) : c.tr('jointStudy.evidence.verdict.missing'))}</td></tr>`;
    }).join('');
    out.push(`<table class="num"><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table>`);
    out.push(`<p class="muted">${esc(c.tr('jointStudy.evidence.meshes', { list: own.meshes.map((m) => `${m.elements} (h ${c.fmt(1000 * m.size, 1)} mm)`).join(' · ') }))} ${esc(c.tr('jointReport.evidence.method'))}</p>`);
    if (own.quantities.some((q) => q.key === 'platePeak' && q.study && !['verified', 'insensitive', 'bounded'].includes(q.study.verdict))) out.push(`<p>${esc(c.tr('jointStudy.evidence.singular'))}</p>`);
  }
  if (e.state === 'diagnostic') out.push(`<ul>${e.concerns.map((r) => `<li>${esc(c.tr(`jointStudy.evidence.reason.${r}`))}</li>`).join('')}</ul>`);
  return out.join('\n');
}
