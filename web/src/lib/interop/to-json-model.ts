import { downPressure, levelShells } from './shell-pressure';
import type { JSONModel } from '../templates/load-fixture';
import { DOFS, type ExchangeModel, type XLoad, type XMaterial, type XSection, type XSupport } from './exchange';

export const SHAPE: Partial<Record<NonNullable<XSection['shape']>, string>> = {
  I: 'I', H: 'H', U: 'U', L: 'L', T: 'T', RHS: 'RHS', CHS: 'CHS', rect: 'rect', circle: 'CHS',
};

/** Integer ids for the exchange's text ids: the number itself when every id is one, else 1, 2, 3 in order. */
function numbering(ids: readonly string[]): Map<string, number> {
  const asNumbers = ids.every((id) => /^\d+$/.test(id) && Number(id) > 0) && new Set(ids).size === ids.length;
  return new Map(ids.map((id, k) => [id, asNumbers ? Number(id) : k + 1]));
}

export function supportRow(id: number, node: number, s: XSupport): JSONModel['supports'][number] {
  const all = DOFS.every((d) => s.fixed[d]);
  const pinned = s.fixed.tx && s.fixed.ty && s.fixed.tz && !s.fixed.rx && !s.fixed.ry && !s.fixed.rz;
  const springs = s.springs ?? {};
  const hasSprings = DOFS.some((d) => springs[d]);
  if (all && !hasSprings) return { id, nodeId: node, type: 'fixed3d' };
  if (pinned && !hasSprings) return { id, nodeId: node, type: 'pinned3d' };
  const k = { kx: springs.tx, ky: springs.ty, kz: springs.tz, krx: springs.rx, kry: springs.ry, krz: springs.rz };
  return {
    id, nodeId: node, type: hasSprings ? 'spring3d' : 'custom3d',
    dofRestraints: { ...s.fixed }, dofFrame: 'global',
    ...Object.fromEntries(Object.entries(k).filter(([, v]) => v !== undefined && v !== 0)),
  };
}

export interface JsonIdMaps {
  nodes: ReadonlyMap<string, number>;
  members: ReadonlyMap<string, number>;
  shells: ReadonlyMap<string, number>;
  triangles: ReadonlySet<string>;
  /** Each member's length by its exchange id: spans are fitted to it, so float noise never puts a load past an end. */
  lengths?: ReadonlyMap<string, number>;
  /** The horizontal shells by exchange id (`levelShells`), whose local pressures are vertical. */
  level?: ReadonlyMap<string, 1 | -1>;
}

/** The lengths of an exchange model's members, from its node coordinates. */
export function memberLengths(x: Pick<ExchangeModel, 'nodes' | 'members'>): Map<string, number> {
  const at = new Map(x.nodes.map((n) => [n.id, n]));
  return new Map(x.members.map((m) => {
    const a = at.get(m.i), b = at.get(m.j);
    return [m.id, a && b ? Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z) : 0];
  }));
}


export function jsonMaterial(m: XMaterial, id: number): JSONModel['materials'][number] {
  return {
    id, name: m.name, e: m.e, nu: m.nu, rho: m.rho,
    ...(m.fy ? { fy: m.fy } : {}), ...(m.fu ? { fu: m.fu } : {}), ...(m.fc ? { fc: m.fc } : {}), ...(m.alpha ? { alpha: m.alpha } : {}),
    userDefined: true,
  };
}

export function jsonSection(s: XSection, id: number): JSONModel['sections'][number] {
  return {
    id, name: s.name, a: s.a, iy: s.iy, iz: s.iz,
    ...(s.j ? { j: s.j } : {}), ...(s.b ? { b: s.b } : {}), ...(s.h ? { h: s.h } : {}),
    ...(s.tw ? { tw: s.tw } : {}), ...(s.tf ? { tf: s.tf } : {}), ...(s.t ? { t: s.t } : {}),
    ...(s.shape && SHAPE[s.shape] ? { shape: SHAPE[s.shape] } : {}),
    ...(s.catalogue ? {} : { declared: true }),
    ...(s.asy && s.asz ? { shearAreas: { basis: 'declared', asY: s.asy, asZ: s.asz } } : {}),
    ...(s.composition ? { composition: { profileName: s.composition.profile, arrangement: s.composition.arrangement, gapMm: s.composition.gap * 1000 } } : {}),
  };
}

/** One exchange load as the fixture's row in case `caseId`; null when its target is not in `ids`. */
export function jsonLoad(l: XLoad, caseId: number, ids: JsonIdMaps): JSONModel['loads'][number] | null {
  switch (l.kind) {
    case 'nodal': {
      const nodeId = ids.nodes.get(l.node);
      return nodeId === undefined ? null : { type: 'nodal3d', data: { nodeId, fx: l.f[0], fy: l.f[1], fz: l.f[2], mx: l.m[0], my: l.m[1], mz: l.m[2], caseId } };
    }
    case 'memberLine': {
      const elementId = ids.members.get(l.member);
      if (elementId === undefined) return null;
      const len = ids.lengths?.get(l.member);
      let a = l.a, b = l.b;
      if (len !== undefined && (a !== undefined || b !== undefined)) {
        a = Math.min(len, Math.max(0, a ?? 0));
        b = Math.min(len, Math.max(a, b ?? len));
      }
      return { type: 'distributed3d', data: {
        elementId, frame: l.frame,
        qXI: l.q1[0], qXJ: l.q2[0], qYI: l.q1[1], qYJ: l.q2[1], qZI: l.q1[2], qZJ: l.q2[2],
        ...(a !== undefined ? { a } : {}), ...(b !== undefined ? { b } : {}), caseId,
      } };
    }
    case 'memberPoint': {
      const elementId = ids.members.get(l.member);
      const len = ids.lengths?.get(l.member);
      return elementId === undefined ? null : { type: 'pointOnElement3d', data: {
        elementId, a: len === undefined ? l.a : Math.min(len, Math.max(0, l.a)), frame: l.frame, px: l.p[0], py: l.p[1], pz: l.p[2],
        ...(l.m ? { mx: l.m[0], my: l.m[1], mz: l.m[2] } : {}), caseId,
      } };
    }
    case 'memberTemperature': {
      const elementId = ids.members.get(l.member);
      return elementId === undefined ? null : { type: 'thermal', data: {
        elementId, dtUniform: l.dt, dtGradient: l.dtz ?? 0, ...(l.dty ? { dtGradientY: l.dty } : {}), caseId,
      } };
    }
    case 'area':
      return null;
    case 'shellPressure': {
      const quadId = ids.shells.get(l.shell);
      const down = downPressure(l, ids.level);
      return quadId === undefined ? null : { type: 'surface3d', data: {
        quadId, ...(ids.triangles.has(l.shell) ? { on: 'plate' } : {}),
        ...(down !== null ? { q: down } : { q: l.q, frame: l.frame, ...(l.dir ? { dir: l.dir } : {}) }), caseId,
      } };
    }
  }
}

/**
 * The source's combinations, plus one at 1.0 for each loaded case none of them takes. The app
 * keeps every loaded case inside a combination and would otherwise write CIRSOC's, which are
 * not the source program's.
 */
export function combinationsWithEveryCase(x: ExchangeModel, cases: ReadonlyMap<string, number>): JSONModel['combinations'] {
  const out = x.combinations.map((c, k) => ({
    id: k + 1, name: c.name,
    factors: c.factors.filter((f) => cases.has(f.case)).map((f) => ({ caseId: cases.get(f.case)!, factor: f.factor })),
  })).filter((c) => c.factors.length);
  const taken = new Set(out.flatMap((c) => c.factors.map((f) => f.caseId)));
  for (const c of x.loadCases) {
    const id = cases.get(c.id)!;
    if (!taken.has(id)) out.push({ id: out.length + 1, name: c.name, factors: [{ caseId: id, factor: 1 }] });
  }
  return out;
}

/** The exchange model as the JSON `loadFixture` installs, with the maps back to the source's ids. */
export function toJSONModel(x: ExchangeModel): { json: JSONModel; ids: { nodes: Map<string, number>; members: Map<string, number>; shells: Map<string, number> } } {
  const nodes = numbering(x.nodes.map((n) => n.id));
  const members = numbering(x.members.map((m) => m.id));
  const shells = numbering(x.shells.map((e) => e.id));
  const materials = new Map(x.materials.map((m, k) => [m.id, k + 1]));
  const sections = new Map(x.sections.map((s, k) => [s.id, k + 1]));
  const cases = new Map(x.loadCases.map((c, k) => [c.id, k + 1]));

  const plates: JSONModel['plates'] = [];
  const quads: JSONModel['quads'] = [];
  for (const e of x.shells) {
    const row = { id: shells.get(e.id)!, nodes: e.nodes.map((n) => nodes.get(n)!), materialId: materials.get(e.material)!, thickness: e.thickness };
    (e.nodes.length === 3 ? plates : quads).push(row);
  }
  const triangles = new Set(x.shells.filter((e) => e.nodes.length === 3).map((e) => e.id));

  const loads: JSONModel['loads'] = [];
  const lengths = memberLengths(x);
  const level = levelShells(x);
  for (const l of x.loads) {
    const caseId = cases.get(l.case);
    const row = caseId === undefined ? null : jsonLoad(l, caseId, { nodes, members, shells, triangles, lengths, level });
    if (row) loads.push(row);
  }

  const selfWeight = x.loadCases.flatMap((c) => c.selfWeight ? [{
    caseId: cases.get(c.id)!, direction: c.selfWeight.axis, factor: c.selfWeight.factor,
    ...(c.selfWeight.members ? { elements: c.selfWeight.members.map((m) => members.get(m)!).filter((m) => m !== undefined) } : {}),
  }] : []);

  const json: JSONModel = {
    name: x.name,
    materials: x.materials.map((m) => jsonMaterial(m, materials.get(m.id)!)),
    sections: x.sections.map((sec) => jsonSection(sec, sections.get(sec.id)!)),
    nodes: x.nodes.map((n) => ({ id: nodes.get(n.id)!, x: n.x, y: n.y, z: n.z, ...(n.name ? { name: n.name } : {}) })),
    elements: x.members.map((m) => ({
      id: members.get(m.id)!, ...(m.name ? { name: m.name } : {}), type: m.kind,
      nodeI: nodes.get(m.i)!, nodeJ: nodes.get(m.j)!, materialId: materials.get(m.material)!, sectionId: sections.get(m.section)!,
      ...(m.roll ? { rollAngle: m.roll } : {}),
      ...(m.releaseI ? { releaseI: m.releaseI } : {}), ...(m.releaseJ ? { releaseJ: m.releaseJ } : {}),
      ...(m.behaviour ? { behaviour: m.behaviour === 'tension' ? 'tensionOnly' : 'compressionOnly' } : {}),
      ...(m.offset ? { offset: {
        frame: m.offset.frame,
        ...(m.offset.i ? { i: { x: m.offset.i[0], y: m.offset.i[1], z: m.offset.i[2] } } : {}),
        ...(m.offset.j ? { j: { x: m.offset.j[0], y: m.offset.j[1], z: m.offset.j[2] } } : {}),
      } } : {}),
    })),
    supports: x.supports.map((s, k) => supportRow(k + 1, nodes.get(s.node)!, s)),
    loads,
    plates, quads, constraints: [],
    loadCases: x.loadCases.map((c) => ({ id: cases.get(c.id)!, type: c.type === 'other' ? '' : c.type, name: c.name })),
    combinations: combinationsWithEveryCase(x, cases),
    ...(selfWeight.length || x.analysis ? { analysis: {
      ...(selfWeight.length ? { selfWeight } : {}),
      ...(x.analysis?.pdelta ? { perCombination: 'pdelta' as const } : {}),
      ...(x.analysis?.combinations ? { combinationMethod: x.analysis.combinations } : {}),
    } } : {}),
  };
  return { json, ids: { nodes, members, shells } };
}
