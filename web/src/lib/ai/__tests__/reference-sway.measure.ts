/**
 * Where the 10 m reference shed's 322.6 mm sway comes from. Only the combinations of the governing
 * family are solved (1.0 W, a crane at the end frame y = 0), then the governing one again under
 * independent variants, each solved as its own combination: a nonlinear result is never superposed.
 * Run on demand: npx vitest run --config vitest.measure.config.ts reference-sway.
 */
import { it, expect } from 'vitest';
import { writeFileSync } from 'node:fs';
import { parseShed } from '../capabilities/parametric';
import { placeGenerated } from '../generated-place';
import { modelStore } from '../../store/model.svelte';
import { uiStore } from '../../store';
import '../../store/index';
import { initSolver } from '../../engine/wasm-solver';
import { solveCombinations3DParallel } from '../../engine/solver-service';
import type { AnalysisResults3D } from '../../engine/types-3d';

import { REFERENCE_SHED } from './reference-shed-input';

type Case = { id: number; type: string; name: string; nameKey?: string; nameParams?: Record<string, string | number> };
type Combo = { id: number; name: string; factors: Array<{ caseId: number; factor: number }> };
const Z = (n: { z?: number }) => n.z ?? 0;
const OUT = process.env.SWAY_OUT ?? '.';

const K = (x: number, y: number, z: number) => `${x.toFixed(3)}:${y.toFixed(3)}:${z.toFixed(3)}`;

/**
 * Each analysed member's role, matched to the generator's member by where its ends are, not by count
 * or order: a brace the detailing adds (the other diagonal of a braced panel) has no generator member
 * of its own and takes the role of the one that crosses it at the same midpoint.
 */
function place(input: object) {
  modelStore.clear();
  const { spec, topology } = parseShed(input);
  placeGenerated(spec, '2026-12-17T00:00:00Z');
  const m = modelStore.model;
  const ends = (a: { x: number; y: number; z?: number }, b: { x: number; y: number; z?: number }) => [K(a.x, a.y, a.z ?? 0), K(b.x, b.y, b.z ?? 0)].sort().join('|');
  const mid = (a: { x: number; y: number; z?: number }, b: { x: number; y: number; z?: number }) => K((a.x + b.x) / 2, (a.y + b.y) / 2, ((a.z ?? 0) + (b.z ?? 0)) / 2);
  const byEnds = new Map<string, string>(), byMid = new Map<string, string>();
  for (const g of topology.members) {
    const a = topology.nodes[g.a]!, b = topology.nodes[g.b]!;
    byEnds.set(ends(a, b), g.role ?? '?');
    if (g.role === 'bracing') byMid.set(mid(a, b), 'bracing');
  }
  const roles = new Map<number, string>(), unmatched: number[] = [];
  for (const e of m.elements.values()) {
    const a = m.nodes.get(e.nodeI)!, b = m.nodes.get(e.nodeJ)!;
    const role = byEnds.get(ends(a, b)) ?? (byMid.has(mid(a, b)) ? 'bracing (added diagonal)' : undefined);
    // The detailing's own additions (chord ties, eave braces moved to the bearing) have no generator member: named by what they are.
    if (role) roles.set(e.id, role);
    else { unmatched.push(e.id); roles.set(e.id, `added by the detailing: ${m.sections.get(e.sectionId)?.name}${(e as { behaviour?: string }).behaviour === 'tensionOnly' ? ', tension only' : ''}`); }
  }
  return { m, roles, unmatched };
}

function analysisOf(m: typeof modelStore.model, extra: { loads?: unknown[]; cases?: Case[] } = {}) {
  return {
    analysis: { nodes: m.nodes, elements: m.elements, supports: m.supports, loads: [...m.loads, ...(extra.loads ?? [])], loadCases: [...m.loadCases, ...(extra.cases ?? [])], materials: m.materials, sections: m.sections, analysis: m.analysis, groups: m.groups, plates: m.plates, quads: m.quads, constraints: m.constraints, connectors: m.connectors },
    cases: [...m.loadCases, ...(extra.cases ?? [])] as Case[],
  };
}

async function solve(m: typeof modelStore.model, combos: Combo[], extra: { loads?: unknown[]; cases?: Case[] } = {}) {
  const { analysis, cases } = analysisOf(m, extra);
  const named = new Set(combos.flatMap((c) => c.factors.map((f) => f.caseId)));
  const r = await solveCombinations3DParallel(analysis as never, cases.filter((c) => named.has(c.id)) as never, combos as never, false, false);
  if (!r || typeof r === 'string') throw new Error(String(r));
  return r.perCombo as Map<number, AnalysisResults3D>;
}

const swayOf = (res: AnalysisResults3D) => res.displacements.reduce((w, d) => (Math.hypot(d.ux, d.uy) > w.m ? { m: Math.hypot(d.ux, d.uy), d } : w), { m: 0, d: res.displacements[0]! });
const nearest = (m: typeof modelStore.model, x: number, y: number, z: number) => [...m.nodes.values()].reduce((b, n) => (Math.hypot(n.x - x, n.y - y, Z(n) - z) < Math.hypot(b.x - x, b.y - y, Z(b) - z) ? n : b));

/** An elevation of the frame at y = y0 (x across, z up) or of a line at x = x0 (y along, z up), drawn and deformed. */
function elevation(m: typeof modelStore.model, res: AnalysisResults3D, plane: 'xz' | 'yz', at: number, scale: number, mark: number, title: string): string {
  const on = (n: { x: number; y: number }) => Math.abs((plane === 'xz' ? n.y : n.x) - at) < 0.05;
  const d = new Map(res.displacements.map((x) => [x.nodeId, x]));
  const H = (n: { x: number; y: number }) => (plane === 'xz' ? n.x : n.y);
  const U = (id: number) => (plane === 'xz' ? d.get(id)?.ux ?? 0 : d.get(id)?.uy ?? 0);
  const nodes = [...m.nodes.values()].filter(on);
  const minH = Math.min(...nodes.map(H)), maxH = Math.max(...nodes.map(H)), maxZ = Math.max(...nodes.map(Z));
  const k = 1100 / Math.max(1, maxH - minH + 4), W = 1200, Ht = Math.round((maxZ + 4) * k) + 60;
  const px = (h: number) => 50 + (h - minH + 2) * k, pz = (z: number) => Ht - 40 - z * k;
  let lines = '', moved = '';
  for (const e of m.elements.values()) {
    const a = m.nodes.get(e.nodeI)!, b = m.nodes.get(e.nodeJ)!;
    if (!on(a) || !on(b)) continue;
    lines += `<line x1="${px(H(a)).toFixed(1)}" y1="${pz(Z(a)).toFixed(1)}" x2="${px(H(b)).toFixed(1)}" y2="${pz(Z(b)).toFixed(1)}" stroke="#9aa3ad" stroke-width="1"/>`;
    moved += `<line x1="${px(H(a) + scale * U(a.id)).toFixed(1)}" y1="${pz(Z(a) + scale * (d.get(a.id)?.uz ?? 0)).toFixed(1)}" x2="${px(H(b) + scale * U(b.id)).toFixed(1)}" y2="${pz(Z(b) + scale * (d.get(b.id)?.uz ?? 0)).toFixed(1)}" stroke="#d9480f" stroke-width="1.4"/>`;
  }
  const n = m.nodes.get(mark);
  const dot = n && on(n) ? `<circle cx="${px(H(n) + scale * U(n.id)).toFixed(1)}" cy="${pz(Z(n) + scale * (d.get(n.id)?.uz ?? 0)).toFixed(1)}" r="5" fill="none" stroke="#1971c2" stroke-width="2"/>` : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${Ht}" font-family="sans-serif" font-size="14"><rect width="100%" height="100%" fill="#fff"/><text x="20" y="24">${title} (deformed ×${scale})</text>${lines}${moved}${dot}</svg>`;
}

it('the 10 m reference shed: the governing sway, where and why', async () => {
  await initSolver();
  uiStore.analysisMode = 'pro';
  const t0 = performance.now();
  const { m, roles, unmatched } = place({ ...REFERENCE_SHED, clear_height_m: 10 });
  const unmatchedBy: Record<string, number> = {};
  for (const id of unmatched) { const e = m.elements.get(id)!; const k = `${m.sections.get(e.sectionId)?.name} ${(e as { behaviour?: string }).behaviour ?? 'frame'}`; unmatchedBy[k] = (unmatchedBy[k] ?? 0) + 1; }
  console.log(`[sway] members with no generator member at their ends: ${unmatched.length} ${JSON.stringify(unmatchedBy)} e.g. ${JSON.stringify(unmatched.slice(0, 3).map((id) => { const e = m.elements.get(id)!; const a = m.nodes.get(e.nodeI)!, b = m.nodes.get(e.nodeJ)!; return [[a.x, a.y, Z(a)], [b.x, b.y, Z(b)]]; }))}`);
  const cases = m.loadCases as unknown as Case[], combos = m.combinations as unknown as Combo[];
  const type = new Map(cases.map((c) => [c.id, c.type]));
  const caseName = (id: number) => cases.find((x) => x.id === id)!.name;
  // The crane's cases keep their names, not their keys: a wheel over the end frame at y = 0.
  const atEnd = new Set(cases.filter((c) => (c as { alternatives?: string }).alternatives === 'crane' && /frame at y = 0 m/.test(c.name)).map((c) => c.id));
  const known = process.env.SWAY_COMBO;
  const family = combos.filter((c) => (known ? c.name === known : c.factors.some((f) => atEnd.has(f.caseId) && f.factor === 1) && c.factors.some((f) => type.get(f.caseId) === 'W' && f.factor === 1)));
  console.log(`[sway] ${family.length} combinations of the family, ${atEnd.size} crane cases at y = 0`);
  const solved = await solve(m, family);
  let gov: { combo: Combo; res: AnalysisResults3D; m: number; nodeId: number } | null = null;
  for (const c of family) {
    const res = solved.get(c.id)!;
    const s = swayOf(res);
    if (!gov || s.m > gov.m) gov = { combo: c, res, m: s.m, nodeId: s.d.nodeId };
  }
  const g = gov!;
  writeFileSync(`${OUT}/sway-governing.txt`, `${g.combo.name}\n${g.m * 1000} mm at node ${g.nodeId}\n`);
  const node = m.nodes.get(g.nodeId)!;
  const disp = new Map(g.res.displacements.map((d) => [d.nodeId, d]));
  const members = [...m.elements.values()].filter((e) => e.nodeI === g.nodeId || e.nodeJ === g.nodeId);
  const force = new Map(g.res.elementForces.map((f) => [f.elementId, f]));
  const neighbours = members.map((e) => {
    const other = e.nodeI === g.nodeId ? e.nodeJ : e.nodeI, o = m.nodes.get(other)!, d = disp.get(other)!;
    const f = force.get(e.id)!;
    return {
      element: e.id, role: roles.get(e.id), section: m.sections.get(e.sectionId)?.name, behaviour: (e as { behaviour?: string }).behaviour ?? 'frame',
      releases: { i: (e as { releaseI?: unknown }).releaseI ?? null, j: (e as { releaseJ?: unknown }).releaseJ ?? null },
      other: { node: other, at: [o.x, o.y, Z(o)], uxMm: d.ux * 1000, uyMm: d.uy * 1000, uzMm: d.uz * 1000 },
      n: [f.nStart, f.nEnd], my: [f.myStart, f.myEnd], mz: [f.mzStart, f.mzEnd],
      slack: g.res.nonlinear?.slack.includes(e.id) ?? false,
    };
  });
  // The column's chords at this frame, every node from the base up, with its rotations: where the movement happens.
  const chordXs = [...new Set([...m.nodes.values()].filter((n) => n.y === node.y && Math.abs(n.x - node.x) < 1.5 && Z(n) <= 10.01).map((n) => +n.x.toFixed(3)))].sort((a, b) => a - b);
  const chain = chordXs.map((x) => ({ x, nodes: [...m.nodes.values()].filter((n) => Math.abs(n.x - x) < 1e-3 && n.y === node.y).sort((a, b) => Z(a) - Z(b)).map((n) => { const d = disp.get(n.id)!; return { id: n.id, z: Z(n), uxMm: d.ux * 1000, uyMm: d.uy * 1000, rx: d.rx, ry: d.ry, rz: d.rz }; }) }));
  // The member just below the node along its chord: its secant slope against its ends' rotations and its moments against its curvature.
  const below = [...m.elements.values()].find((e) => { const o = e.nodeI === g.nodeId ? e.nodeJ : e.nodeJ === g.nodeId ? e.nodeI : -1; const n = o > 0 ? m.nodes.get(o)! : null; return !!n && Math.abs(n.x - node.x) < 1e-3 && Math.abs(n.y - node.y) < 1e-3 && Z(n) < Z(node); })!;
  const bi = m.nodes.get(below.nodeI)!, bj = m.nodes.get(below.nodeJ)!, L = Math.hypot(bj.x - bi.x, bj.y - bi.y, Z(bj) - Z(bi));
  const di = disp.get(below.nodeI)!, dj = disp.get(below.nodeJ)!;
  const sec = m.sections.get(below.sectionId)!, mat = m.materials.get(below.materialId)!;
  const fb = force.get(below.id)!;
  const segment = {
    element: below.id, role: roles.get(below.id), section: sec.name, lengthM: L, rollAngle: (below as { rollAngle?: number }).rollAngle ?? 0,
    offset: (below as { offset?: unknown }).offset ?? null, releases: { i: (below as { releaseI?: unknown }).releaseI ?? null, j: (below as { releaseJ?: unknown }).releaseJ ?? null },
    iy: (sec as { iy?: number }).iy, iz: (sec as { iz?: number }).iz, eKNm2: mat.e * 1000,
    relativeUyMm: (dj.uy - di.uy) * 1000, relativeUxMm: (dj.ux - di.ux) * 1000, secantSlope: (dj.uy - di.uy) / L,
    rotationsAboutX: { i: di.rx, j: dj.rx }, rotationsAboutY: { i: di.ry, j: dj.ry },
    // A member bent only by its end moments: M = EI·Δθ/L at most; what the reported moments imply of the rotations.
    endForces: { n: [fb.nStart, fb.nEnd], vy: [fb.vyStart, fb.vyEnd], vz: [fb.vzStart, fb.vzEnd], my: [fb.myStart, fb.myEnd], mz: [fb.mzStart, fb.mzEnd], t: [fb.mxStart, fb.mxEnd] },
    // Equilibrium of the member itself, no loads along it: V·L against the change of moment, each plane.
    equilibrium: { vyL: fb.vyStart * L, dMz: fb.mzEnd - fb.mzStart, vzL: fb.vzStart * L, dMy: fb.myEnd - fb.myStart },
  };
  // The hypotheses of the analysis: a first-order solve with small rotations; a slope of a tenth or more is outside them.
  const maxRotation = Math.max(...g.res.displacements.map((d) => Math.max(Math.abs(d.rx), Math.abs(d.ry), Math.abs(d.rz))));
  const hypotheses = { perCombination: m.analysis?.perCombination ?? 'linear (none set)', maxRotationRad: maxRotation, secantSlopeOfSegment: segment.secantSlope, smallRotations: maxRotation < 0.05 && Math.abs(segment.secantSlope) < 0.05 };
  // Members meeting at the node below: is the chord continuous through it?
  const atBelow = [...m.elements.values()].filter((e) => e.nodeI === (below.nodeI === g.nodeId ? below.nodeJ : below.nodeI) || e.nodeJ === (below.nodeI === g.nodeId ? below.nodeJ : below.nodeI)).map((e) => ({ element: e.id, role: roles.get(e.id), section: m.sections.get(e.sectionId)?.name, behaviour: (e as { behaviour?: string }).behaviour ?? 'frame', releases: { i: (e as { releaseI?: unknown }).releaseI ?? null, j: (e as { releaseJ?: unknown }).releaseJ ?? null } }));
  // Every tension-only member slack in this combination, by role.
  const slackByRole: Record<string, number> = {};
  for (const id of g.res.nonlinear?.slack ?? []) slackByRole[roles.get(id) ?? '?'] = (slackByRole[roles.get(id) ?? '?'] ?? 0) + 1;
  const tensionOnly: Record<string, number> = {};
  for (const e of m.elements.values()) if ((e as { behaviour?: string }).behaviour === 'tensionOnly') tensionOnly[roles.get(e.id) ?? '?'] = (tensionOnly[roles.get(e.id) ?? '?'] ?? 0) + 1;
  // The longitudinal line through the node: every node at its x and z, along y.
  const line = [...m.nodes.values()].filter((n) => Math.abs(n.x - node.x) < 0.01 && Math.abs(Z(n) - Z(node)) < 0.01).sort((a, b) => a.y - b.y).map((n) => ({ y: n.y, uyMm: disp.get(n.id)!.uy * 1000, uxMm: disp.get(n.id)!.ux * 1000 }));

  const report: Record<string, unknown> = {
    combination: { name: g.combo.name, factors: g.combo.factors.map((f) => ({ factor: f.factor, type: type.get(f.caseId), case: caseName(f.caseId) })) },
    swayMm: g.m * 1000,
    node: { id: g.nodeId, at: [node.x, node.y, Z(node)], uxMm: disp.get(g.nodeId)!.ux * 1000, uyMm: disp.get(g.nodeId)!.uy * 1000, uzMm: disp.get(g.nodeId)!.uz * 1000 },
    chain, segment, atNodeBelow: atBelow, hypotheses,
    // The end frame across the building at the rail and at the eaves: whether the walls' bracing holds the roof and the interior line.
    acrossTheEndFrame: [7.5, 10].map((z) => ({ z, nodes: [...m.nodes.values()].filter((n) => n.y === node.y && Math.abs(Z(n) - z) < 0.01).sort((a, b) => a.x - b.x).map((n) => ({ x: n.x, uyMm: disp.get(n.id)!.uy * 1000 })) })),
    // Second order: the chord's compression against a free chord's weak-axis buckling load as a 7.5 m cantilever, π²EI/(2L)².
    chordBuckling: { nKn: Math.min(fb.nStart, fb.nEnd), pcrFreeCantileverKn: Math.PI ** 2 * mat.e * 1000 * ((sec as { iz?: number }).iz ?? 0) / (2 * Z(node)) ** 2 },
    alongTheLine: line,
    neighbours,
    nonlinear: g.res.nonlinear && { converged: g.res.nonlinear.converged, iterations: g.res.nonlinear.iterations, slack: g.res.nonlinear.slack.length, slackByRole, tensionOnly, lifted: g.res.nonlinear.lifted.length, oscillating: g.res.nonlinear.oscillating?.length ?? 0 },
    diagnostics: (g.res.solverDiagnostics ?? []).filter((d) => d.severity !== 'info').map((d) => d.code),
  };
  console.log(JSON.stringify({ stage: 'governing', ...report }));
  writeFileSync(`${OUT}/sway-frame.svg`, elevation(m, g.res, 'xz', node.y, 20, g.nodeId, `Frame y = ${node.y}, ${g.combo.name}`));
  writeFileSync(`${OUT}/sway-line.svg`, elevation(m, g.res, 'yz', node.x, 20, g.nodeId, `Line x = ${node.x}, ${g.combo.name}`));

  // Variants of the governing combination, each solved on its own.
  const without = (pred: (f: { caseId: number; factor: number }) => boolean) => g.combo.factors.filter((f) => !pred(f));
  const crane = g.combo.factors.find((f) => type.get(f.caseId) === 'L' && atEnd.has(f.caseId))!;
  const flat = (k: number) => ({ id: 900000 + k, name: `variant ${k}`, factors: [] as Combo['factors'] });
  // The crane case without its horizontal forces and rail-top couples: a copy with only the vertical wheel loads.
  const verticalId = 990001;
  const HORIZONTAL = ['fx', 'fy', 'mx', 'my', 'mz', 'qXI', 'qXJ', 'qYI', 'qYJ'];
  const vertical = (m.loads as unknown as Array<{ type: string; data: Record<string, number> & { caseId: number } }>).filter((l) => l.data.caseId === crane.caseId).map((l, k) => ({
    type: l.type, data: { ...l.data, ...Object.fromEntries(HORIZONTAL.filter((f) => f in l.data).map((f) => [f, 0])), id: 9_000_000 + k, caseId: verticalId },
  }));
  const verticalCase = { ...cases.find((c) => c.id === crane.caseId)!, id: verticalId, name: 'crane, vertical only' } as Case;
  const variants: Array<{ label: string; factors: Combo['factors']; extra?: { loads: unknown[]; cases: Case[] } }> = [
    { label: 'as governing', factors: g.combo.factors },
    { label: 'no wind', factors: without((f) => type.get(f.caseId) === 'W') },
    { label: 'no crane horizontals', factors: g.combo.factors.map((f) => (f.caseId === crane.caseId ? { ...f, caseId: verticalId } : f)), extra: { loads: vertical, cases: [verticalCase] } },
    { label: 'no crane', factors: without((f) => f.caseId === crane.caseId) },
    { label: 'wind alone, 1.0 W', factors: g.combo.factors.filter((f) => type.get(f.caseId) === 'W') },
    { label: 'crane alone, 1.0 L', factors: [crane] },
    { label: 'gravity only, 1.2 D + 1.6 Lr', factors: [...g.combo.factors.filter((f) => type.get(f.caseId) === 'D'), ...cases.filter((c) => c.type === 'Lr').slice(0, 1).map((c) => ({ caseId: c.id, factor: 1.6 }))] },
    { label: 'sensitivity: every factor 1.0 (not a service combination)', factors: g.combo.factors.map((f) => ({ ...f, factor: 1 })) },
  ];
  const out: Array<Record<string, unknown>> = [];
  for (const [k, v] of variants.entries()) {
    const c = { ...flat(k), factors: v.factors };
    let res: AnalysisResults3D;
    try { res = (await solve(m, [c], v.extra)).get(c.id)!; } catch (e) { out.push({ variant: v.label, error: String(e) }); continue; }
    const s = swayOf(res), d = res.displacements.find((x) => x.nodeId === g.nodeId)!;
    out.push({ variant: v.label, atNodeMm: { ux: d.ux * 1000, uy: d.uy * 1000, uz: d.uz * 1000 }, maxSwayMm: s.m * 1000, maxAt: s.d.nodeId, converged: res.nonlinear?.converged, slack: res.nonlinear?.slack.length });
  }
  report.variants = out;

  // The same combination on other sheds: solid columns, and wall bracing in every bay.
  const others: Array<Record<string, unknown>> = [];
  for (const [label, input] of [['solid columns', { ...REFERENCE_SHED, clear_height_m: 10, columns: { kind: 'solid' } }]] as const) {
    const { m: o } = place(input);
    const same = (o.combinations as unknown as Combo[]).find((c) => c.name === g.combo.name);
    if (!same) { others.push({ shed: label, error: 'no combination of the same name' }); continue; }
    let res: AnalysisResults3D;
    try { res = (await solve(o, [same])).get(same.id)!; } catch (e) { others.push({ shed: label, error: String(e) }); continue; }
    const s = swayOf(res), n = nearest(o, node.x, node.y, Z(node)), d = res.displacements.find((x) => x.nodeId === n.id)!;
    others.push({ shed: label, nearNode: { id: n.id, at: [n.x, n.y, Z(n)], uxMm: d.ux * 1000, uyMm: d.uy * 1000 }, maxSwayMm: s.m * 1000, maxAt: (() => { const q = o.nodes.get(s.d.nodeId)!; return [q.x, q.y, Z(q)]; })(), converged: res.nonlinear?.converged });
  }
  report.otherSheds = others;
  report.seconds = Math.round((performance.now() - t0) / 1000);
  report.peakRssMb = Math.round(process.memoryUsage().rss / 2 ** 20);
  console.log(JSON.stringify(report));
  expect(g.m).toBeGreaterThan(0);
}, 6 * 3_600_000);
