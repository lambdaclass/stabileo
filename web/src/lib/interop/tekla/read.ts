import { emptyExchange, type Dof, type ExchangeModel, type MaterialKind, type Vec3, type XCaseType, type XLoad, type XMaterial, type XRelease, type XSection } from '../exchange';
import { Findings, countsOf, type ExchangeReport } from '../report';
import { catalogueProfile, catalogueSection, circleSection, iSection, pipeSection, propertySection, rectangleSection, tubeSection } from '../sections';
import { cross, dot, rollFor, sub, unit } from '../axes';
import { buildFrame, pieceAt, splitAlong, type Frame, type FramePiece } from '../frame-builder';
import { areaLoadOnPanels, meshPanels, meshPoints, panelShells, polygonArea, type MeshedPanels, type XPanel } from '../panels';
import { areaLoad } from '../revit/read';
import { sanitizeTekla } from './validate';
import { TEKLA_SCHEMA, type TeklaEnd, type TeklaLoad, type TeklaPart, type TeklaSnapshot } from './snapshot';

export const TEKLA_SELF_WEIGHT_CASE = 'tekla:selfweight';

/** Centre lines of a detailing model meet within this (m): a beam stopped at a column's face still frames into it. */
export const TEKLA_SNAP = 0.01;

const DEFAULTS: Record<MaterialKind, { e: number; nu: number; rho: number }> = {
  steel: { e: 210000, nu: 0.3, rho: 78.5 },
  concrete: { e: 30000, nu: 0.2, rho: 25 },
  timber: { e: 11000, nu: 0.3, rho: 5 },
  aluminium: { e: 70000, nu: 0.33, rho: 27 },
  masonry: { e: 5000, nu: 0.2, rho: 18 },
  other: { e: 210000, nu: 0.3, rho: 78.5 },
};

const KIND: Record<string, MaterialKind> = { STEEL: 'steel', CONCRETE: 'concrete', TIMBER: 'timber', ALUMINIUM: 'aluminium', ALUMINUM: 'aluminium' };

export function isTeklaSnapshot(data: unknown): data is TeklaSnapshot {
  return !!data && typeof data === 'object' && (data as { schema?: unknown }).schema === TEKLA_SCHEMA && (data as { version?: unknown }).version === 1;
}

/** A load group's type (`LoadGroup.LoadGroupType`, e.g. AISC_ROOF_LIVE_LOAD, EUROCODE_SNOW_LOAD) as a case type. */
export function caseType(type: string): XCaseType {
  const t = type.toUpperCase();
  if (/SELF_WEIGHT|DEAD|PERMANENT/.test(t)) return 'D';
  if (/ROOF_LIVE|TRAFFIC_LOAD_ROOFS/.test(t)) return 'Lr';
  if (/LIVE|IMPOSED|EXPLOITATION|TRAFFIC/.test(t)) return 'L';
  if (/SNOW/.test(t)) return 'S';
  if (/WIND/.test(t)) return 'W';
  if (/SEISMIC|EARTHQUAKE/.test(t)) return 'E';
  if (/TEMPERATURE/.test(t)) return 'T';
  if (/RAIN|PONDING/.test(t)) return 'R';
  return 'other';
}

/** A Tekla profile string as a catalogue name tries it: `*` and `x` between numbers read as Stabileo's `X`. */
export function teklaCatalogueName(profile: string): string {
  return profile.trim().toUpperCase().replace(/\*/g, 'X');
}

export function teklaSection(p: TeklaPart, f: Findings): XSection | null {
  const name = p.profile.trim();
  const id = name;
  const hit = catalogueProfile(teklaCatalogueName(name)) ?? catalogueProfile(name);
  if (hit) return catalogueSection(id, hit);
  const q = p.props ?? {};
  let out: XSection | null = null;
  switch (p.profileType) {
    case 'B': if (q.b && q.h) out = rectangleSection(id, q.b, q.h, name); break;
    case 'RO': if (q.d ?? q.h) out = circleSection(id, (q.d ?? q.h)!, name); break;
    case 'RU': if ((q.d ?? q.h) && q.t) out = pipeSection(id, (q.d ?? q.h)!, q.t, name); break;
    case 'M': if (q.h && q.b && q.t) out = tubeSection(id, q.h, q.b, q.t, name); break;
    case 'I': if (q.h && q.b && q.tf && q.tw) out = iSection(id, q.h, q.b, q.tf, q.tw, name); break;
  }
  if (out) return q.a && q.iy && q.iz ? { ...out, a: q.a, iy: q.iy, iz: q.iz, ...(q.j ? { j: q.j } : {}) } : out;
  if (q.a && q.iy && q.iz) {
    f.on('approximated', 'tekla.sectionProperties', 'member', name, { name });
    return propertySection(id, name, { a: q.a, iy: q.iy, iz: q.iz, ...(q.j ? { j: q.j } : {}), ...(q.b ? { b: q.b } : {}), ...(q.h ? { h: q.h } : {}) });
  }
  return null;
}

function material(name: string, type: string, snap: TeklaSnapshot): XMaterial & { defaulted: boolean } {
  const m = snap.materials.find((x) => x.name === name);
  const kind = KIND[(m?.type ?? type).toUpperCase()] ?? 'other';
  const d = DEFAULTS[kind];
  return {
    id: name, name, kind,
    e: m?.e && m.e > 0 ? m.e : d.e, nu: m?.nu && m.nu > 0 && m.nu < 0.5 ? m.nu : d.nu, rho: m?.density && m.density > 0 ? m.density : d.rho,
    ...(m?.alpha ? { alpha: m.alpha } : {}),
    defaulted: !(m?.e && m.density),
  };
}

const ROT: Array<[number, keyof XRelease]> = [[3, 't'], [4, 'my'], [5, 'mz']];

function endRelease(e: TeklaEnd, f: Findings, part: string): XRelease | undefined {
  if (e.support) return undefined;
  const out: XRelease = {};
  for (const [k, key] of ROT) if (e.dofs[k] === 'free') out[key] = true;
  if (e.dofs.slice(0, 3).some((d) => d !== 'fixed')) f.on('skipped', 'tekla.translationRelease', 'member', part);
  if (e.dofs.some((d) => d === 'spring' || d === 'partial')) f.on('approximated', 'tekla.partialRelease', 'member', part);
  return Object.keys(out).length ? out : undefined;
}

const FRAMED = new Set(['beam', 'column', 'polybeam']);

/** Plates smaller than this (m²) are details, gussets and end plates, never meshed as shells. */
const TEKLA_PANEL_AREA = 2;

/** A Tekla model, physical or with its analysis model, as Stabileo's exchange model. */
export function readTekla(raw: TeklaSnapshot): { model: ExchangeModel; report: ExchangeReport } {
  const f = new Findings();
  const { snap, dropped } = sanitizeTekla(raw as unknown as Record<string, unknown>);
  if (dropped) f.skipped('tekla.invalidItems', { count: dropped });
  const x = emptyExchange(snap.model.name || 'Tekla');
  x.source = { format: 'tekla', file: snap.model.path || snap.model.name, upAxis: 'Z', ...(snap.analysis ? {} : { supports: 'absent' as const }) };

  const sections = new Map<string, XSection>(), materials = new Map<string, XMaterial & { defaulted: boolean }>();
  const parts = new Map<string, TeklaPart>();
  for (const p of snap.parts) {
    if (!FRAMED.has(p.kind)) { f.on('skipped', 'tekla.partKind', 'member', p.id, { kind: p.kind }); continue; }
    if (Math.hypot(...sub(p.end, p.start)) < 1e-3) { f.on('skipped', 'tekla.zeroLength', 'member', p.id); continue; }
    const s = sections.get(p.profile.trim()) ?? teklaSection(p, f);
    if (!s) { f.on('skipped', 'tekla.noSection', 'member', p.id, { profile: p.profile }); continue; }
    sections.set(s.id, s);
    p.material = p.material.trim() || 'UNNAMED';
    if (!materials.has(p.material)) materials.set(p.material, material(p.material, p.materialType, snap));
    if (p.kind === 'polybeam') f.on('approximated', 'tekla.polybeam', 'member', p.id);
    parts.set(p.id, p);
  }
  const panels: XPanel[] = snap.plates.flatMap((p) => {
    if (!(p.thickness > 0) || p.outline.length < 3 || polygonArea(p.outline) < TEKLA_PANEL_AREA) { f.on('approximated', 'tekla.plate', 'shell', p.id); return []; }
    const name = p.material.trim() || 'UNNAMED';
    if (!materials.has(name)) materials.set(name, material(name, '', snap));
    return [{ id: p.id, outline: p.outline, thickness: p.thickness, material: name }];
  });
  for (const m of materials.values()) if (m.defaulted) f.on('approximated', 'tekla.materialDefaults', 'member', m.name, { name: m.name });

  const usedNodes = new Set<string>(), usedSections = new Set<string>(), usedMaterials = new Set<string>();
  const rollOf = (p: TeklaPart, ex: Vec3) => {
    const ez0 = sub(p.axisY, ex.map((c) => c * dot(p.axisY, ex)) as Vec3);
    if (Math.hypot(...ez0) < 1e-9) return 0;
    return rollFor(ex, cross(unit(ez0), ex));
  };
  const push = (p: TeklaPart, piece: FramePiece, ex: Vec3, ri?: XRelease, rj?: XRelease) => {
    const roll = rollOf(p, ex);
    usedNodes.add(piece.i); usedNodes.add(piece.j);
    usedSections.add(p.profile.trim()); usedMaterials.add(p.material);
    x.members.push({
      id: piece.id, ...(p.name ? { name: p.name } : {}), i: piece.i, j: piece.j, section: p.profile.trim(), material: p.material, kind: 'frame',
      ...(roll ? { roll } : {}), ...(ri ? { releaseI: ri } : {}), ...(rj ? { releaseJ: rj } : {}),
    });
  };

  let frame: Frame;
  let meshed: MeshedPanels = { meshes: [], refused: [], loose: [] };
  if (snap.analysis) {
    const a = snap.analysis;
    const at = new Map(a.nodes.map((n) => [n.id, n.at]));
    const seenBars = new Set<string>();
    const bars = a.members.filter((m) => {
      if (!parts.has(m.part) || m.nodes.length < 2 || !m.nodes.every((n) => at.has(n)) || seenBars.has(m.part)) return false;
      seenBars.add(m.part);
      return true;
    });
    const lines = bars.map((m) => ({ id: m.part, start: at.get(m.nodes[0])!, end: at.get(m.nodes[m.nodes.length - 1])! }));
    meshed = meshPanels(panels, lines, a.nodes.map((n) => n.at));
    frame = buildFrame(lines, [...a.nodes.map((n) => ({ id: n.id, at: n.at })), ...meshPoints(meshed.meshes)]);
    for (const m of bars) {
      const p = parts.get(m.part)!;
      const pieces = frame.pieces.get(m.part)!;
      const ex = unit(sub(at.get(m.nodes[m.nodes.length - 1])!, at.get(m.nodes[0])!));
      pieces.forEach((piece, k) => push(p, piece, ex, k === 0 ? endRelease(m.start, f, p.id) : undefined, k === pieces.length - 1 ? endRelease(m.end, f, p.id) : undefined));
      for (const [end, given] of [[m.start, m.nodes[0]!], [m.end, m.nodes[m.nodes.length - 1]!]] as const) {
        const node = frame.nodeAt(at.get(given)!);
        if (!end.support || !node || x.supports.some((s) => s.node === node)) continue;
        usedNodes.add(node);
        const dofs: Dof[] = ['tx', 'ty', 'tz', 'rx', 'ry', 'rz'];
        const fixed = Object.fromEntries(dofs.map((d, k) => [d, end.dofs[k] === 'fixed'])) as Record<Dof, boolean>;
        const springs: Partial<Record<Dof, number>> = {};
        dofs.forEach((d, k) => { if (end.dofs[k] === 'spring' && end.springs[k] > 0) springs[d] = end.springs[k]; });
        x.supports.push({ node, fixed, ...(Object.keys(springs).length ? { springs } : {}) });
      }
    }
    for (const p of parts.values()) if (!bars.some((b) => b.part === p.id)) f.on('skipped', 'tekla.notInAnalysis', 'member', p.id);
  } else {
    const list = [...parts.values()];
    const lines = list.map((p) => ({ id: p.id, start: p.start, end: p.end }));
    meshed = meshPanels(panels, lines, []);
    frame = buildFrame(lines, meshPoints(meshed.meshes), TEKLA_SNAP);
    for (const p of list) {
      const ex = unit(sub(p.end, p.start));
      for (const piece of frame.pieces.get(p.id)!) push(p, piece, ex);
    }
    if (list.length) f.approximated('tekla.noSupports');
  }
  for (const id of meshed.refused) f.on('approximated', 'tekla.panelRefused', 'shell', id);
  for (const id of meshed.loose) f.on('approximated', 'tekla.panelLoose', 'shell', id);
  const shells = panelShells(meshed.meshes, frame.nodeAt);
  for (const list of shells.values()) for (const sh of list) {
    x.shells.push(sh);
    for (const n of sh.nodes) usedNodes.add(n);
    usedMaterials.add(sh.material);
  }
  if (shells.size) f.approximated('interop.panelsMeshed', { count: shells.size, elements: [...shells.values()].reduce((s, l) => s + l.length, 0) });
  const nodeAt = new Map(frame.nodes.map((n) => [n.id, [n.x, n.y, n.z] as Vec3]));
  for (const id of usedSections) x.sections.push(sections.get(id)!);
  for (const id of usedMaterials) { const { defaulted: _d, ...m } = materials.get(id)!; x.materials.push(m); }

  for (const g of snap.loadGroups) x.loadCases.push({ id: g.id, name: g.name, type: caseType(g.type) });
  const own = snap.loadGroups.find((g) => /SELF_WEIGHT/i.test(g.type));
  const dead = own ? x.loadCases.find((c) => c.id === own.id) : x.loadCases.find((c) => c.type === 'D');
  if (dead) { dead.selfWeight = { axis: 'Z', factor: -1 }; f.approximated('tekla.selfWeight', { name: dead.name }); }
  else if (x.members.length) {
    x.loadCases.unshift({ id: TEKLA_SELF_WEIGHT_CASE, name: 'Self weight', type: 'D', selfWeight: { axis: 'Z', factor: -1 } });
    f.approximated('tekla.selfWeightCase');
  }
  const groups = new Set(snap.loadGroups.map((g) => g.id));
  for (const l of snap.loads) {
    if (!groups.has(l.group)) { f.on('skipped', 'tekla.loadNoGroup', 'load', l.id); continue; }
    const onPanel = l.kind === 'area' || l.kind === 'uniform' ? areaOnPanel(l) : null;
    for (const out of onPanel ?? teklaLoad(l, frame, f)) {
      x.loads.push(out);
      if (out.kind === 'nodal') usedNodes.add(out.node);
    }
  }
  function areaOnPanel(l: TeklaLoad): XLoad[] | null {
    const mean: Vec3 = [0, 1, 2].map((k) => l.forces.reduce((s, v) => s + v[k]!, 0) / Math.max(1, l.forces.length)) as Vec3;
    const out = areaLoadOnPanels(l.group, l.points, mean, meshed.meshes, shells, (n) => nodeAt.get(n)!);
    if (out && l.forces.some((v) => v.some((c, k) => Math.abs(c - mean[k]!) > 1e-9))) f.on('approximated', 'tekla.areaVarying', 'load', l.id);
    return out;
  }
  for (const c of snap.analysis?.combinations ?? []) {
    const factors = c.factors.filter((q) => groups.has(q.group)).map((q) => ({ case: q.group, factor: q.factor }));
    if (factors.length) x.combinations.push({ id: c.id, name: c.name, factors });
  }

  const degree = new Map<string, number>();
  for (const m of x.members) for (const n of [m.i, m.j]) degree.set(n, (degree.get(n) ?? 0) + 1);
  for (const n of frame.nodes) if (usedNodes.has(n.id)) x.nodes.push(n);
  if (!snap.analysis) for (const [n, k] of degree) if (k === 1) f.on('approximated', 'tekla.freeEnd', 'node', n);
  return { model: x, report: { format: 'tekla', findings: f.list, counts: countsOf(x) } };
}

function teklaLoad(l: TeklaLoad, frame: Frame, f: Findings): XLoad[] {
  if (l.kind === 'area' || l.kind === 'uniform') return areaLoad(l.group, l.id, l.points, l.forces, false, f, 'tekla');
  const attached = l.part && frame.pieces.has(l.part) ? l.part : undefined;
  if (l.kind === 'point') {
    const p = l.points[0], fv = l.forces[0] ?? [0, 0, 0], mv = l.moments[0] ?? [0, 0, 0];
    const node = frame.nodeAt(p);
    if (node) return [{ kind: 'nodal', case: l.group, node, f: fv, m: mv }];
    const on = (attached ? frame.onLine(p, attached) : undefined) ?? frame.onLine(p);
    if (!on) { f.on('skipped', 'tekla.loadOff', 'load', l.id); return []; }
    const hit = pieceAt(frame.pieces.get(on.line)!, on.at)!;
    return [{ kind: 'memberPoint', case: l.group, member: hit.piece.id, frame: 'global', p: fv, ...(mv.some((c) => c !== 0) ? { m: mv } : {}), a: hit.a }];
  }
  const [p1, p2] = l.points;
  const a = (attached ? frame.onLine(p1, attached) : undefined) ?? frame.onLine(p1);
  const b = a ? frame.onLine(p2, a.line) : undefined;
  if (!a || !b) { f.on('skipped', 'tekla.loadOff', 'load', l.id); return []; }
  if (l.moments.some((m) => m.some((c) => c !== 0))) f.on('skipped', 'tekla.lineMoment', 'load', l.id);
  let q1 = l.forces[0] ?? [0, 0, 0], q2 = l.forces[1] ?? q1, s0 = a.at, s1 = b.at;
  if (s1 < s0) { [s0, s1] = [s1, s0]; [q1, q2] = [q2, q1]; }
  return splitAlong(frame.pieces.get(a.line)!, s0, s1, q1, q2).map((s) => {
    const full = s.a <= 1e-9 && Math.abs(s.b - (s.piece.to - s.piece.from)) <= 1e-9;
    return { kind: 'memberLine' as const, case: l.group, member: s.piece.id, frame: 'global' as const, q1: s.q1, q2: s.q2, ...(full ? {} : { a: s.a, b: s.b }) };
  });
}
