import { emptyExchange, type Dof, type ExchangeModel, type MaterialKind, type Vec3, type XCaseType, type XLoad, type XRelease, type XSection } from '../exchange';
import { Findings, countsOf, type ExchangeReport } from '../report';
import { catalogueProfile, catalogueSection, circleSection, iSection, pipeSection, propertySection, rectangleSection, tubeSection } from '../sections';
import { rollFor, sub, unit, dot, cross } from '../axes';
import { meshPanels, meshPoints, panelShells, areaLoadOnPanels, type XPanel } from '../panels';
import { buildFrame, pieceAt, splitAlong, type FramePiece } from '../frame-builder';
import { isHorizontal } from '../area-loads';
import { sanitizeRevit } from './validate';
import { REVIT_SCHEMA, type RevitCaseCategory, type RevitLoad, type RevitMaterial, type RevitRelease, type RevitSection, type RevitSnapshot } from './snapshot';

const CASE_TYPE: Record<RevitCaseCategory, XCaseType> = {
  dead: 'D', live: 'L', roofLive: 'Lr', snow: 'S', wind: 'W', seismic: 'E', temperature: 'T', accidental: 'other', other: 'other',
};

const DEFAULTS: Record<MaterialKind, { e: number; nu: number; rho: number }> = {
  steel: { e: 200000, nu: 0.3, rho: 77 },
  concrete: { e: 25000, nu: 0.2, rho: 24 },
  timber: { e: 11000, nu: 0.3, rho: 5 },
  aluminium: { e: 70000, nu: 0.33, rho: 27 },
  masonry: { e: 5000, nu: 0.2, rho: 18 },
  other: { e: 200000, nu: 0.3, rho: 77 },
};

const KIND: Record<string, MaterialKind> = { steel: 'steel', concrete: 'concrete', wood: 'timber', aluminum: 'aluminium', aluminium: 'aluminium', masonry: 'masonry' };

export const SELF_WEIGHT_CASE = 'revit:selfweight';

export function isRevitSnapshot(data: unknown): data is RevitSnapshot {
  return !!data && typeof data === 'object' && (data as { schema?: unknown }).schema === REVIT_SCHEMA && (data as { version?: unknown }).version === 1;
}

function section(s: RevitSection, f: Findings): XSection | null {
  for (const name of [s.key, s.type, `${s.family} ${s.type}`]) {
    const p = name ? catalogueProfile(name) : null;
    if (p) return catalogueSection(s.id, p);
  }
  const name = s.type || s.key || s.id;
  const shape = (s.shape ?? '').toLowerCase();
  let out: XSection | null = null;
  if (shape.startsWith('rectangle') && !shape.includes('hss') && !shape.includes('tube') && s.b && s.h) out = rectangleSection(s.id, s.b, s.h, name);
  else if ((shape.includes('round') || shape === 'circleparameterized' || shape.startsWith('circle')) && !shape.includes('pipe') && !shape.includes('hss') && (s.d || s.b)) out = circleSection(s.id, (s.d ?? s.b)!, name);
  else if ((shape.includes('pipe') || shape.includes('roundhss')) && s.d && s.t) out = pipeSection(s.id, s.d, s.t, name);
  else if ((shape.includes('rectanglehss') || shape.includes('tube')) && s.h && s.b && s.t) out = tubeSection(s.id, s.h, s.b, s.t, name);
  else if ((shape.includes('widef') || shape.startsWith('i')) && s.h && s.b && s.tf && s.tw) out = iSection(s.id, s.h, s.b, s.tf, s.tw, name);
  if (out) {
    if (s.a && s.iy && s.iz) out = { ...out, a: s.a, iy: s.iy, iz: s.iz, ...(s.j ? { j: s.j } : {}) };
    return out;
  }
  if (s.a && s.iy && s.iz) {
    f.on('approximated', 'revit.sectionProperties', 'member', name, { name });
    return propertySection(s.id, name, { a: s.a, iy: s.iy, iz: s.iz, ...(s.j ? { j: s.j } : {}), ...(s.b ? { b: s.b } : {}), ...(s.h ? { h: s.h } : {}) });
  }
  return null;
}

function material(m: RevitMaterial) {
  const kind = KIND[m.class.toLowerCase()] ?? 'other';
  const d = DEFAULTS[kind];
  return {
    id: m.id, name: m.name, kind,
    e: m.e && m.e > 0 ? m.e : d.e, nu: m.nu !== undefined && m.nu > 0 && m.nu < 0.5 ? m.nu : d.nu, rho: m.density && m.density > 0 ? m.density : d.rho,
    ...(m.fy ? { fy: m.fy } : {}), ...(m.fu ? { fu: m.fu } : {}), ...(m.fc ? { fc: m.fc } : {}), ...(m.alpha ? { alpha: m.alpha } : {}),
    defaulted: !(m.e && m.e > 0 && m.density && m.density > 0),
  };
}

function release(r: RevitRelease): XRelease | undefined {
  const out: XRelease = { ...(r[3] ? { t: true } : {}), ...(r[4] ? { my: true } : {}), ...(r[5] ? { mz: true } : {}) };
  return Object.keys(out).length ? out : undefined;
}

const zero = (v: Vec3) => v.every((c) => Math.abs(c) < 1e-12);

/** A vector given in a work plane's axes, in the project's. */
function inPlane(v: Vec3, plane: { ex: Vec3; ey: Vec3; ez: Vec3 }): Vec3 {
  return [0, 1, 2].map((k) => v[0] * plane.ex[k] + v[1] * plane.ey[k] + v[2] * plane.ez[k]) as Vec3;
}

/** Revit's analytical model, read by the add-in, as Stabileo's exchange model. */
export function readRevit(raw: RevitSnapshot): { model: ExchangeModel; report: ExchangeReport } {
  const f = new Findings();
  const { snap, dropped } = sanitizeRevit(raw as unknown as Record<string, unknown>);
  if (dropped) f.skipped('revit.invalidItems', { count: dropped });
  const x = emptyExchange(snap.document.title || 'Revit');
  x.source = { format: 'revit', file: snap.document.path || snap.document.title, upAxis: 'Z' };

  const sections = new Map<string, XSection>();
  for (const s of snap.sections) {
    const out = section(s, f);
    if (out) sections.set(s.id, out);
  }
  const materials = new Map(snap.materials.map((m) => [m.id, material(m)]));
  for (const m of materials.values()) if (m.defaulted) f.on('approximated', 'revit.materialDefaults', 'member', m.name, { name: m.name });

  const usable = snap.members.filter((m) => {
    if (!sections.has(m.section)) { f.on('skipped', 'revit.noSection', 'member', m.id); return false; }
    if (!materials.has(m.material)) { f.on('skipped', 'revit.noMaterial', 'member', m.id); return false; }
    if (Math.hypot(...sub(m.end, m.start)) < 1e-3) { f.on('skipped', 'revit.zeroLength', 'member', m.id); return false; }
    if (m.curved) f.on('approximated', 'revit.curved', 'member', m.id);
    return true;
  });
  const lines = usable.map((m) => ({ id: m.id, start: m.start, end: m.end }));
  const panels: XPanel[] = snap.panels.flatMap((p) => {
    if (!materials.has(p.material) || !(p.thickness > 0) || p.outline.length < 3) { f.on('approximated', 'revit.panel', 'shell', p.id); return []; }
    return [{ id: p.id, outline: p.outline, openings: p.openings, thickness: p.thickness, material: p.material }];
  });
  const meshed = meshPanels(panels, lines, [...snap.nodes.map((n) => n.at), ...snap.supports.flatMap((s) => (s.kind === 'point' && s.at ? [s.at] : []))]);
  for (const id of meshed.refused) f.on('approximated', 'revit.panelRefused', 'shell', id);
  for (const id of meshed.loose) f.on('approximated', 'revit.panelLoose', 'shell', id);
  const frame = buildFrame(lines, [...snap.nodes.map((n) => ({ id: n.id, at: n.at })), ...meshPoints(meshed.meshes)]);
  const shells = panelShells(meshed.meshes, frame.nodeAt);
  const nodeAt = new Map(frame.nodes.map((n) => [n.id, [n.x, n.y, n.z] as Vec3]));
  const usedNodes = new Set<string>();
  const usedSections = new Set<string>(), usedMaterials = new Set<string>();
  for (const m of usable) {
    const ex = unit(sub(m.end, m.start));
    const ey0 = sub(m.ey, ex.map((c) => c * dot(m.ey, ex)) as Vec3);
    const ey = Math.hypot(...ey0) > 1e-9 ? unit(ey0) : cross(m.ez, ex);
    const roll = rollFor(ex, ey);
    const pieces = frame.pieces.get(m.id)!;
    const forces = [...m.releaseStart.slice(0, 3), ...m.releaseEnd.slice(0, 3)].some(Boolean);
    if (forces) f.on('skipped', 'revit.forceRelease', 'member', m.id);
    pieces.forEach((p, k) => {
      usedNodes.add(p.i); usedNodes.add(p.j);
      const ri = k === 0 ? release(m.releaseStart) : undefined;
      const rj = k === pieces.length - 1 ? release(m.releaseEnd) : undefined;
      x.members.push({
        id: p.id, ...(m.physical ? { name: m.physical.type } : {}), i: p.i, j: p.j, section: m.section, material: m.material, kind: 'frame',
        ...(roll ? { roll } : {}), ...(ri ? { releaseI: ri } : {}), ...(rj ? { releaseJ: rj } : {}),
      });
    });
    usedSections.add(m.section); usedMaterials.add(m.material);
  }
  for (const list of shells.values()) for (const sh of list) {
    x.shells.push(sh);
    for (const n of sh.nodes) usedNodes.add(n);
    usedMaterials.add(sh.material);
  }
  if (shells.size) f.approximated('interop.panelsMeshed', { count: shells.size, elements: [...shells.values()].reduce((s, l) => s + l.length, 0) });
  for (const id of usedSections) x.sections.push(sections.get(id)!);
  for (const id of usedMaterials) { const { defaulted: _d, ...m } = materials.get(id)!; x.materials.push(m); }

  for (const s of snap.supports) {
    if (s.kind !== 'point' || !s.at) { f.on('skipped', 'revit.supportKind', 'node', s.id, { kind: s.kind }); continue; }
    const node = frame.nodeAt(s.at);
    if (!node) { f.on('skipped', 'revit.supportOff', 'node', s.id); continue; }
    if (s.orient === 'host') f.on('approximated', 'revit.supportLocal', 'node', s.id);
    const dofs: Dof[] = ['tx', 'ty', 'tz', 'rx', 'ry', 'rz'];
    const fixed = Object.fromEntries(dofs.map((d, k) => [d, s.dofs[k] === 'fixed'])) as Record<Dof, boolean>;
    const springs: Partial<Record<Dof, number>> = {};
    dofs.forEach((d, k) => { if (s.dofs[k] === 'spring' && s.springs[k] > 0) springs[d] = s.springs[k]; });
    usedNodes.add(node);
    const prev = x.supports.findIndex((q) => q.node === node);
    const row = { node, fixed, ...(Object.keys(springs).length ? { springs } : {}) };
    if (prev >= 0) x.supports[prev] = row; else x.supports.push(row);
  }

  for (const c of snap.loadCases) x.loadCases.push({ id: c.id, name: c.name, type: CASE_TYPE[c.category] ?? 'other' });
  const dead = x.loadCases.find((c) => c.type === 'D');
  if (dead) { dead.selfWeight = { axis: 'Z', factor: -1 }; f.approximated('revit.selfWeight', { name: dead.name }); }
  else if (x.members.length) {
    x.loadCases.unshift({ id: SELF_WEIGHT_CASE, name: 'Self weight', type: 'D', selfWeight: { axis: 'Z', factor: -1 } });
    f.approximated('revit.selfWeightCase');
  }

  const caseIds = new Set(snap.loadCases.map((c) => c.id));
  for (const l of snap.loads) {
    if (!caseIds.has(l.case)) { f.on('skipped', 'revit.loadNoCase', 'load', l.id); continue; }
    const onPanel = l.kind === 'area' && l.orient !== 'host' ? areaOnPanel(l) : null;
    for (const out of onPanel ?? revitLoad(l, frame, f)) {
      x.loads.push(out);
      if (out.kind === 'nodal') usedNodes.add(out.node);
    }
  }

  function areaOnPanel(l: RevitLoad): XLoad[] | null {
    const toGlobal = (v: Vec3) => (l.orient === 'workplane' && l.plane ? inPlane(v, l.plane) : v);
    const forces = l.forces.map(toGlobal);
    const mean: Vec3 = [0, 1, 2].map((k) => forces.reduce((s, v) => s + v[k]!, 0) / Math.max(1, forces.length)) as Vec3;
    const out = areaLoadOnPanels(l.case, l.outline ?? l.points, mean, meshed.meshes, shells, (n) => nodeAt.get(n)!);
    if (out && forces.some((v) => v.some((c, k) => Math.abs(c - mean[k]!) > 1e-9))) f.on('approximated', 'revit.areaVarying', 'load', l.id);
    return out;
  }

  const combos = new Map(snap.combinations.map((c) => [c.id, c]));
  const expand = (id: string, factor: number, seen: Set<string>, into: Map<string, number>) => {
    if (caseIds.has(id)) { into.set(id, (into.get(id) ?? 0) + factor); return; }
    const c = combos.get(id);
    if (!c || seen.has(id)) return;
    for (const q of c.factors) expand(q.of, factor * q.factor, new Set([...seen, id]), into);
  };
  for (const c of snap.combinations) {
    const into = new Map<string, number>();
    for (const q of c.factors) expand(q.of, q.factor, new Set([c.id]), into);
    if (c.factors.some((q) => combos.has(q.of))) f.approximated('revit.nestedCombination', { name: c.name });
    if (into.size) x.combinations.push({ id: c.id, name: c.name, factors: [...into].map(([k, v]) => ({ case: k, factor: Number(v.toPrecision(12)) })) });
  }

  for (const n of frame.nodes) if (usedNodes.has(n.id)) x.nodes.push(n);
  return { model: x, report: { format: 'revit', findings: f.list, counts: countsOf(x) } };
}

/** An area load over a horizontal outline: its mean pressure, the vertical part. */
export function areaLoad(c: string, id: string, outline: Vec3[], forces: Vec3[], local: boolean, f: Findings, program: 'revit' | 'tekla'): XLoad[] {
  if (local) { f.on('skipped', `${program}.areaLocal`, 'load', id); return []; }
  if (!isHorizontal(outline) || outline.length < 3) { f.on('skipped', `${program}.areaPlane`, 'load', id); return []; }
  const mean: Vec3 = [0, 1, 2].map((k) => forces.reduce((s, v) => s + v[k]!, 0) / Math.max(1, forces.length)) as Vec3;
  if (forces.some((v) => v.some((c, k) => Math.abs(c - mean[k]!) > 1e-9))) f.on('approximated', `${program}.areaVarying`, 'load', id);
  if (Math.abs(mean[0]) > 1e-9 || Math.abs(mean[1]) > 1e-9) f.on('approximated', `${program}.areaHorizontal`, 'load', id);
  return [{ kind: 'area', case: c, outline, f: [0, 0, mean[2]] }];
}

function revitLoad(l: RevitLoad, frame: ReturnType<typeof buildFrame>, f: Findings): XLoad[] {
  const toGlobal = (v: Vec3) => (l.orient === 'workplane' && l.plane ? inPlane(v, l.plane) : v);
  const local = l.orient === 'host';
  if (l.kind === 'area') return areaLoad(l.case, l.id, l.outline ?? l.points, l.forces.map(toGlobal), local, f, 'revit');
  if (l.kind === 'point') {
    const p = l.points[0];
    const fv = toGlobal(l.forces[0] ?? [0, 0, 0]), mv = toGlobal(l.moments[0] ?? [0, 0, 0]);
    const node = frame.nodeAt(p);
    if (node && !local) return [{ kind: 'nodal', case: l.case, node, f: fv, m: mv }];
    const on = frame.onLine(p, l.host && frame.pieces.has(l.host) ? l.host : undefined) ?? frame.onLine(p);
    if (!on) { f.on('skipped', 'revit.loadOff', 'load', l.id); return []; }
    if (node && local) f.on('approximated', 'revit.localOnNode', 'load', l.id);
    const hit = pieceAt(frame.pieces.get(on.line)!, on.at)!;
    return [{ kind: 'memberPoint', case: l.case, member: hit.piece.id, frame: local ? 'local' : 'global', p: fv, ...(zero(mv) ? {} : { m: mv }), a: hit.a }];
  }
  const [p1, p2] = l.points;
  const hostLine = l.host && frame.pieces.has(l.host) ? l.host : undefined;
  const a = frame.onLine(p1, hostLine), b = frame.onLine(p2, a?.line ?? hostLine);
  if (!a || !b || a.line !== b.line) { f.on('skipped', 'revit.loadOff', 'load', l.id); return []; }
  if (l.moments.some((m) => !zero(m))) f.on('skipped', 'revit.lineMoment', 'load', l.id);
  let q1 = toGlobal(l.forces[0] ?? [0, 0, 0]), q2 = toGlobal(l.forces[1] ?? l.forces[0] ?? [0, 0, 0]);
  let s0 = a.at, s1 = b.at;
  if (s1 < s0) { [s0, s1] = [s1, s0]; [q1, q2] = [q2, q1]; }
  const frameKind = local ? 'local' as const : l.projected ? 'projected' as const : 'global' as const;
  const pieces: FramePiece[] = frame.pieces.get(a.line)!;
  return splitAlong(pieces, s0, s1, q1, q2).map((s) => {
    const full = s.a <= 1e-9 && Math.abs(s.b - (s.piece.to - s.piece.from)) <= 1e-9;
    return { kind: 'memberLine' as const, case: l.case, member: s.piece.id, frame: frameKind, q1: s.q1, q2: s.q2, ...(full ? {} : { a: s.a, b: s.b }) };
  });
}
