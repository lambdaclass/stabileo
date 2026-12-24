import type { Fragment } from './fragment';
import type { Vec3 } from './affine';
import { planarCells, SURFACE_DEFAULTS, SURFACE_KINDS, surfaceMesh, surfacePatch, weldSurface, type SurfaceKind, type SurfaceMesh } from './surfaces';
import { emitModel } from '../../engine/generators/emit';
import { tallyRoles, type MemberRole } from '../../engine/generators/member-roles';
import type { GenMember, GenNode, GenSupport, Topology } from '../../engine/generators/truss-topology';
import { defaultProfileSpec } from '../../section/profile-spec';
import { getMaterialPresets } from '../../data/material-presets';
import type { Element, Load, LoadCase, Material, Plate, Quad, Section, Support } from '../../store/model.svelte';

export const VESSEL_KINDS = ['groundTank', 'elevatedTank', 'sphereTank', 'silo', 'barrelShell', 'umbrella'] as const;
export type VesselKind = (typeof VESSEL_KINDS)[number];
export type VesselParams = Record<string, number | string>;

export const LEG_PROFILES = ['CHS 219.1x7.95', 'CHS 273x7.95', 'CHS 323.8x7.95', 'CHS 406.4x11.1', 'CHS 508x9.53'] as const;

export const VESSEL_OPTIONS: Readonly<Record<string, readonly string[]>> = {
  roof: ['dome', 'cone', 'none'],
  base: ['fixed', 'pinned'],
  contents: ['on', 'off'],
  legProfile: LEG_PROFILES,
  material: ['concrete', 'steel'],
  support: ['legs', 'skirt'],
};

export const VESSEL_DEFAULTS: Record<VesselKind, VesselParams> = {
  groundTank: { material: 'concrete', radius: 6, height: 5, wall: 0.25, roof: 'dome', roofRise: 1.2, roofThickness: 0.12, base: 'fixed', contents: 'on', fill: 4.5, gamma: 10, around: 32, along: 10 },
  elevatedTank: {
    shaftRadius: 2.5, shaftHeight: 16, shaftThickness: 0.25, radius: 5.5, coneHeight: 2.5, coneThickness: 0.3, height: 4, wall: 0.2,
    bottomRise: 1, bottomThickness: 0.2, roofRise: 1.2, roofThickness: 0.1, contents: 'on', fill: 6, gamma: 10, around: 32,
  },
  sphereTank: { radius: 6, legHeight: 8, legs: 8, legProfile: 'CHS 406.4x11.1', thickness: 0.025, contents: 'on', fill: 9, gamma: 10, around: 32, along: 16 },
  silo: {
    material: 'steel', radius: 3.5, height: 14, wall: 0.008, hopperHeight: 3.5, outletRadius: 0.4, hopperThickness: 0.01, roofRise: 0.8, roofThickness: 0.005,
    legHeight: 6, support: 'legs', legs: 6, legProfile: 'CHS 323.8x7.95', contents: 'on', gamma: 8, frictionAngle: 30, wallFriction: 0.4, around: 30, along: 14,
  },
  barrelShell: { radius: 7.62, length: 15.24, angle: 80, thickness: 0.0762, around: 12, along: 16 },
  umbrella: { side: 10, rise: 1, columnHeight: 4, thickness: 0.05, column: 0.45, divisions: 6 },
};

export const VESSEL_LENGTH_KEYS: ReadonlySet<string> = new Set([
  'radius', 'height', 'wall', 'roofRise', 'roofThickness', 'fill', 'shaftRadius', 'shaftHeight', 'shaftThickness', 'coneHeight',
  'coneThickness', 'bottomRise', 'bottomThickness', 'legHeight', 'thickness', 'hopperHeight', 'outletRadius', 'hopperThickness',
  'length', 'side', 'rise', 'columnHeight', 'column',
]);

export type VesselMaterial = 'concrete' | 'steel';
export const VESSEL_MATERIAL: Record<VesselKind, VesselMaterial> = {
  groundTank: 'concrete', elevatedTank: 'concrete', sphereTank: 'steel', silo: 'steel', barrelShell: 'concrete', umbrella: 'concrete',
};

export interface VesselPart { mesh: SurfaceMesh; thickness: number; wetted: boolean }
export type VesselContents =
  | { kind: 'liquid'; level: number; gamma: number }
  | { kind: 'granular'; top: number; transition: number; gamma: number; k: number; z0: number; hopperAngle: number };
export type VesselSupportType = 'fixed3d' | 'pinned3d' | 'diaphragmX';

export interface Vessel {
  parts: VesselPart[];
  members: Array<{ a: Vec3; b: Vec3; role: MemberRole }>;
  memberSupports: Array<{ at: Vec3; type: 'fixed' | 'pinned' }>;
  supports: Array<{ at: Vec3; type: VesselSupportType }>;
  contents: VesselContents | null;
  legProfile: string | null;
  column: number | null;
  material?: VesselMaterial;
}

type Profile = Array<[number, number]>;

const num = (p: VesselParams, k: string) => Number(p[k]);
const clampInt = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, Math.round(v)));
const divisions = (length: number, size: number, min = 2) => clampInt(length / size, min, 200);

function line(r0: number, z0: number, r1: number, z1: number, m: number): Profile {
  return Array.from({ length: m + 1 }, (_, k) => [r0 + ((r1 - r0) * k) / m, z0 + ((z1 - z0) * k) / m] as [number, number]);
}

function capUp(r: number, z: number, rise: number, m: number): Profile {
  const R = (r * r + rise * rise) / (2 * rise), zc = z + rise - R, phi0 = Math.atan2(r, z - zc);
  return Array.from({ length: m + 1 }, (_, k) => { const f = phi0 * (1 - k / m); return [R * Math.sin(f), zc + R * Math.cos(f)] as [number, number]; });
}

function capDown(r: number, z: number, sag: number, m: number): Profile {
  const R = (r * r + sag * sag) / (2 * sag), zc = z - sag + R, phi0 = Math.atan2(r, zc - z);
  return Array.from({ length: m + 1 }, (_, k) => { const f = (phi0 * k) / m; return [R * Math.sin(f), zc - R * Math.cos(f)] as [number, number]; });
}

/*
 * Turned about +Z with i around and j along the profile: a profile that climbs the wall, runs out
 * from the axis along a bottom or in to it over a roof has its normals pointing out of the vessel.
 */
function revolve(profile: Profile, n: number): SurfaceMesh | null {
  return weldSurface(surfacePatch(n, profile.length - 1, true, (i, j) => {
    const a = (2 * Math.PI * i) / n, [r, z] = profile[j]!;
    return [r * Math.cos(a), r * Math.sin(a), z];
  }));
}

export function domeMesh(a: number, f: number, around: number, rings: number): SurfaceMesh | null {
  return revolve(capUp(a, 0, f, clampInt(rings, 1, 200)), clampInt(around, 3, 720));
}

const ring = (r: number, z: number, n: number): Vec3[] =>
  Array.from({ length: n }, (_, i) => { const a = (2 * Math.PI * i) / n; return [r * Math.cos(a), r * Math.sin(a), z] as Vec3; });

function legsWithBracing(r: number, top: number, legs: number, braceTo: number): Pick<Vessel, 'members' | 'memberSupports'> {
  const base = ring(r, 0, legs), head = ring(r, top, legs), mid = ring(r, braceTo, legs);
  const members: Vessel['members'] = [];
  for (let k = 0; k < legs; k++) {
    members.push({ a: base[k]!, b: mid[k]!, role: 'column' }, { a: mid[k]!, b: head[k]!, role: 'column' });
    const next = (k + 1) % legs;
    members.push({ a: base[k]!, b: mid[next]!, role: 'bracing' }, { a: base[next]!, b: mid[k]!, role: 'bracing' });
  }
  return { members, memberSupports: base.map((at) => ({ at, type: 'pinned' as const })) };
}

const positive = (p: VesselParams, keys: string[]) => keys.every((k) => Number.isFinite(num(p, k)) && num(p, k) > 0);

const NO_MEMBERS: Pick<Vessel, 'members' | 'memberSupports' | 'legProfile' | 'column'> = { members: [], memberSupports: [], legProfile: null, column: null };

export function vesselGeometry(kind: VesselKind, p: VesselParams): Vessel | null {
  const v = buildVessel(kind, p);
  return v && { ...v, material: p.material === 'steel' || p.material === 'concrete' ? p.material : VESSEL_MATERIAL[kind] };
}

function buildVessel(kind: VesselKind, p: VesselParams): Vessel | null {
  const contentsOn = p.contents !== 'off';
  switch (kind) {
    case 'groundTank': {
      if (!positive(p, ['radius', 'height', 'wall', 'around', 'along', 'gamma']) || (p.roof !== 'none' && !positive(p, ['roofRise', 'roofThickness']))) return null;
      const R = num(p, 'radius'), H = num(p, 'height'), n = clampInt(num(p, 'around'), 8, 360), size = (2 * Math.PI * R) / n;
      const parts: VesselPart[] = [{ mesh: revolve(line(R, 0, R, H, clampInt(num(p, 'along'), 1, 200)), n)!, thickness: num(p, 'wall'), wetted: true }];
      const rise = num(p, 'roofRise');
      if (p.roof === 'dome') parts.push({ mesh: revolve(capUp(R, H, Math.min(rise, R), divisions(R, size, 3)), n)!, thickness: num(p, 'roofThickness'), wetted: false });
      if (p.roof === 'cone') parts.push({ mesh: revolve(line(R, H, 0, H + rise, divisions(R, size, 3)), n)!, thickness: num(p, 'roofThickness'), wetted: false });
      const fill = num(p, 'fill');
      return {
        ...NO_MEMBERS, parts,
        supports: ring(R, 0, n).map((at) => ({ at, type: p.base === 'pinned' ? 'pinned3d' : 'fixed3d' })),
        contents: contentsOn && fill > 0 ? { kind: 'liquid', level: Math.min(fill, H), gamma: num(p, 'gamma') } : null,
      };
    }
    case 'elevatedTank': {
      const keys = ['shaftRadius', 'shaftHeight', 'shaftThickness', 'radius', 'coneHeight', 'coneThickness', 'height', 'wall', 'bottomRise', 'bottomThickness', 'roofRise', 'roofThickness', 'around', 'gamma'];
      if (!positive(p, keys) || num(p, 'radius') <= num(p, 'shaftRadius') || num(p, 'bottomRise') > num(p, 'shaftRadius')) return null;
      const rs = num(p, 'shaftRadius'), Hs = num(p, 'shaftHeight'), R = num(p, 'radius'), hc = num(p, 'coneHeight'), Hw = num(p, 'height');
      const n = clampInt(num(p, 'around'), 8, 360), size = (2 * Math.PI * R) / n, top = Hs + hc + Hw;
      const parts: VesselPart[] = [
        { mesh: revolve(line(rs, 0, rs, Hs, divisions(Hs, size * 1.5)), n)!, thickness: num(p, 'shaftThickness'), wetted: false },
        { mesh: revolve(capDown(rs, Hs, num(p, 'bottomRise'), divisions(rs, size, 3)), n)!, thickness: num(p, 'bottomThickness'), wetted: true },
        { mesh: revolve(line(rs, Hs, R, Hs + hc, divisions(Math.hypot(R - rs, hc), size)), n)!, thickness: num(p, 'coneThickness'), wetted: true },
        { mesh: revolve(line(R, Hs + hc, R, top, divisions(Hw, size)), n)!, thickness: num(p, 'wall'), wetted: true },
        { mesh: revolve(capUp(R, top, Math.min(num(p, 'roofRise'), R), divisions(R, size, 3)), n)!, thickness: num(p, 'roofThickness'), wetted: false },
      ];
      const fill = num(p, 'fill');
      return {
        ...NO_MEMBERS, parts, supports: ring(rs, 0, n).map((at) => ({ at, type: 'fixed3d' as const })),
        contents: contentsOn && fill > 0 ? { kind: 'liquid', level: Hs + Math.min(fill, hc + Hw), gamma: num(p, 'gamma') } : null,
      };
    }
    case 'sphereTank': {
      if (!positive(p, ['radius', 'legHeight', 'legs', 'thickness', 'around', 'along', 'gamma']) || num(p, 'legHeight') <= num(p, 'radius')) return null;
      const R = num(p, 'radius'), zc = num(p, 'legHeight'), legs = clampInt(num(p, 'legs'), 3, 36);
      const n = legs * Math.max(1, Math.ceil(clampInt(num(p, 'around'), 8, 360) / legs)), m = 2 * Math.max(2, Math.ceil(clampInt(num(p, 'along'), 4, 200) / 2));
      const meridian: Profile = Array.from({ length: m + 1 }, (_, k) => { const f = -Math.PI / 2 + (Math.PI * k) / m; return [R * Math.cos(f), zc + R * Math.sin(f)] as [number, number]; });
      meridian[0] = [0, zc - R]; meridian[m] = [0, zc + R]; meridian[m / 2] = [R, zc];
      const fill = num(p, 'fill');
      return {
        parts: [{ mesh: revolve(meridian, n)!, thickness: num(p, 'thickness'), wetted: true }],
        ...legsWithBracing(R, zc, legs, zc * 0.55), supports: [], legProfile: String(p.legProfile), column: null,
        contents: contentsOn && fill > 0 ? { kind: 'liquid', level: zc - R + Math.min(fill, 2 * R), gamma: num(p, 'gamma') } : null,
      };
    }
    case 'silo': {
      const keys = ['radius', 'height', 'wall', 'hopperHeight', 'outletRadius', 'hopperThickness', 'roofRise', 'roofThickness', 'legHeight', 'legs', 'around', 'along', 'gamma', 'frictionAngle', 'wallFriction'];
      if (!positive(p, keys) || num(p, 'outletRadius') >= num(p, 'radius') || num(p, 'legHeight') <= num(p, 'hopperHeight')) return null;
      const R = num(p, 'radius'), H = num(p, 'height'), hh = num(p, 'hopperHeight'), r0 = num(p, 'outletRadius'), zt = num(p, 'legHeight');
      const legs = clampInt(num(p, 'legs'), 3, 36), n = legs * Math.max(1, Math.ceil(clampInt(num(p, 'around'), 8, 360) / legs)), size = (2 * Math.PI * R) / n;
      const parts: VesselPart[] = [
        { mesh: revolve(line(r0, zt - hh, R, zt, divisions(Math.hypot(R - r0, hh), size)), n)!, thickness: num(p, 'hopperThickness'), wetted: true },
        { mesh: revolve(line(R, zt, R, zt + H, clampInt(num(p, 'along'), 1, 200)), n)!, thickness: num(p, 'wall'), wetted: true },
        { mesh: revolve(line(R, zt + H, 0, zt + H + num(p, 'roofRise'), divisions(R, size, 3)), n)!, thickness: num(p, 'roofThickness'), wetted: false },
      ];
      const phi = (num(p, 'frictionAngle') * Math.PI) / 180, k = 1.1 * (1 - Math.sin(phi)), mu = num(p, 'wallFriction');
      const skirt = p.support === 'skirt';
      if (skirt) parts.push({ mesh: revolve(line(R, 0, R, zt, divisions(zt, size)), n)!, thickness: num(p, 'wall'), wetted: false });
      return {
        parts, ...(skirt ? { members: [], memberSupports: [] } : legsWithBracing(R, zt, legs, (zt - hh) * 0.9)),
        supports: skirt ? ring(R, 0, n).map((at) => ({ at, type: 'fixed3d' as const })) : [], legProfile: skirt ? null : String(p.legProfile), column: null,
        contents: contentsOn ? { kind: 'granular', top: zt + H, transition: zt, gamma: num(p, 'gamma'), k, z0: R / (2 * k * mu), hopperAngle: Math.atan2(hh, R - r0) } : null,
      };
    }
    case 'barrelShell': {
      if (!positive(p, ['radius', 'length', 'angle', 'thickness', 'around', 'along']) || num(p, 'angle') >= 180) return null;
      const R = num(p, 'radius'), L = num(p, 'length'), half = (num(p, 'angle') * Math.PI) / 360;
      const nx = clampInt(num(p, 'along'), 1, 200), nt = clampInt(num(p, 'around'), 2, 200);
      const at = (i: number, j: number): Vec3 => { const a = -half + (2 * half * j) / nt; return [(L * i) / nx, R * Math.sin(a), R * Math.cos(a) - R * Math.cos(half)]; };
      const mesh = surfacePatch(nx, nt, false, at)!;
      const supports: Vessel['supports'] = [{ at: at(0, Math.floor(nt / 2)), type: 'pinned3d' }];
      for (const i of [0, nx]) for (let j = 0; j <= nt; j++) supports.push({ at: at(i, j), type: 'diaphragmX' });
      return { ...NO_MEMBERS, parts: [{ mesh, thickness: num(p, 'thickness'), wetted: false }], supports, contents: null };
    }
    case 'umbrella': {
      if (!positive(p, ['side', 'rise', 'columnHeight', 'thickness', 'column', 'divisions'])) return null;
      const s = num(p, 'side') / 2, h = num(p, 'rise'), Hc = num(p, 'columnHeight'), d = clampInt(num(p, 'divisions'), 1, 100);
      const parts: VesselPart[] = [];
      for (const [sx, sy] of [[1, 1], [-1, 1], [-1, -1], [1, -1]] as const) {
        const flip = sx * sy < 0;
        const mesh = surfacePatch(d, d, false, (i, j) => { const u = (flip ? j : i) / d, v = (flip ? i : j) / d; return [sx * s * u, sy * s * v, Hc + h * (u + v - u * v)]; })!;
        parts.push({ mesh, thickness: num(p, 'thickness'), wetted: false });
      }
      return { parts, members: [{ a: [0, 0, 0], b: [0, 0, Hc], role: 'column' }], memberSupports: [{ at: [0, 0, 0], type: 'fixed' }], supports: [], contents: null, legProfile: null, column: num(p, 'column') };
    }
  }
}

export function contentsPressure(c: VesselContents, z: number): number {
  if (c.kind === 'liquid') return z < c.level ? c.gamma * (c.level - z) : 0;
  const pv = (depth: number) => c.gamma * c.z0 * (1 - Math.exp(-depth / c.z0));
  if (z >= c.top) return 0;
  if (z >= c.transition) return c.k * pv(c.top - z);
  const pvt = pv(c.top - c.transition) + c.gamma * (c.transition - z), a = c.hopperAngle;
  return pvt * (Math.cos(a) ** 2 + c.k * Math.sin(a) ** 2);
}

function preset(kind: VesselMaterial): Omit<Material, 'id'> {
  const name = kind === 'concrete' ? 'H-30' : 'F-24';
  const found = getMaterialPresets().find((m) => m.name === name && m.category === (kind === 'concrete' ? 'hormigon' : 'acero'));
  const base = found ?? (kind === 'concrete' ? { name, e: 25743, nu: 0.2, rho: 25, fy: 30 } : { name, e: 200000, nu: 0.3, rho: 78.5, fy: 240, fu: 370 });
  const { category: _c, region: _r, verification: _v, standard: _s, ...rest } = base as typeof base & Record<string, unknown>;
  return rest as Omit<Material, 'id'>;
}

const LEG_STEEL = { name: 'F-24', e: 200000, nu: 0.3, rho: 78.5, fy: 240, fu: 370, gradeId: 'iram-f24' };

const keyOf = (p: Vec3, tol: number) => p.map((c) => Math.round(c / tol)).join(',');

export interface VesselNames { contents: string; columnSection: string }

export function vesselFragment(v: Vessel, names: VesselNames): Fragment {
  let span = 1;
  for (const part of v.parts) for (const q of part.mesh.points) span = Math.max(span, ...q.map(Math.abs));
  const tol = 1e-7 * span;
  const index = new Map<string, number>();
  const nodes: Fragment['nodes'] = [];
  const nodeAt = (q: Vec3) => {
    const k = keyOf(q, tol);
    let id = index.get(k);
    if (id === undefined) { id = nodes.length + 1; nodes.push({ id, x: q[0], y: q[1], z: q[2] }); index.set(k, id); }
    return id;
  };
  const quads: Quad[] = [], plates: Plate[] = [], loads: Load[] = [];
  const contents = v.contents;
  const caseId = 1;
  for (const part of v.parts) {
    const ids = part.mesh.points.map(nodeAt);
    for (const cell of part.mesh.cells.flatMap((c) => planarCells(part.mesh.points, c))) {
      const ns = cell.map((i) => ids[i]!);
      const q = (k: number) => { const nd = nodes[ns[k]! - 1]!; return contents ? contentsPressure(contents, nd.z) : 0; };
      const pressures = ns.map((_, k) => q(k));
      const loaded = part.wetted && contents && pressures.some((x) => x > 0);
      if (ns.length === 4) {
        const id = quads.length + 1;
        quads.push({ id, nodes: ns as [number, number, number, number], materialId: 1, thickness: part.thickness, curved: true } as Quad);
        if (loaded) loads.push({ type: 'surface3d', data: { id: loads.length + 1, quadId: id, q: 0, frame: 'local', qNodes: pressures, caseId } } as Load);
      } else {
        const id = plates.length + 1;
        plates.push({ id, nodes: ns as [number, number, number], materialId: 1, thickness: part.thickness } as Plate);
        if (loaded) loads.push({ type: 'surface3d', data: { id: loads.length + 1, quadId: id, on: 'plate', q: 0, frame: 'local', qNodes: pressures, caseId } } as Load);
      }
    }
  }
  const materials: Material[] = [{ id: 1, ...preset(v.material ?? 'concrete') } as Material];
  const sections: Section[] = [], elements: Element[] = [], supports: Support[] = [];
  const addSupport = (nodeId: number, type: VesselSupportType | 'fixed' | 'pinned') => {
    if (supports.some((s) => s.nodeId === nodeId)) return;
    const id = supports.length + 1;
    if (type === 'diaphragmX') supports.push({ id, nodeId, type: 'custom3d', dofRestraints: { tx: false, ty: true, tz: true, rx: false, ry: false, rz: false }, dofFrame: 'global' } as unknown as Support);
    else supports.push({ id, nodeId, type: type === 'fixed' || type === 'fixed3d' ? 'fixed3d' : 'pinned3d' } as Support);
  };
  for (const s of v.supports) addSupport(nodeAt(s.at), s.type);
  if (v.members.length) {
    if (v.column !== null) {
      const b = v.column;
      const concreteId = materials[0]!.rho < 50 ? 1 : 2;
      if (concreteId === 2) materials.push({ id: 2, ...preset('concrete') } as Material);
      sections.push({ id: 1, name: names.columnSection, a: b * b, iz: b ** 4 / 12, iy: b ** 4 / 12, j: 0.1406 * b ** 4, b, h: b, shape: 'rect' } as Section);
      for (const m of v.members) elements.push({ id: elements.length + 1, type: 'frame', nodeI: nodeAt(m.a), nodeJ: nodeAt(m.b), materialId: concreteId, sectionId: 1 } as Element);
      for (const s of v.memberSupports) addSupport(nodeAt(s.at), s.type);
    } else {
      const genNodes: GenNode[] = [], genIndex = new Map<number, number>();
      const genAt = (q: Vec3) => { const id = nodeAt(q); let i = genIndex.get(id); if (i === undefined) { i = genNodes.length; genNodes.push({ i, x: q[0], y: q[1], z: q[2] }); genIndex.set(id, i); } return i; };
      const members: GenMember[] = v.members.map((m) => ({ a: genAt(m.a), b: genAt(m.b), role: m.role, type: m.role === 'bracing' ? 'truss' : 'frame' }));
      const genSupports: GenSupport[] = v.memberSupports.map((s) => ({ node: genAt(s.at), type: s.type }));
      const topology: Topology = { nodes: genNodes, members, supports: genSupports, counts: tallyRoles(members), totalLengthM: 0, slopePercent: null, assumptions: [] };
      const json = emitModel(topology, { name: 'legs', profiles: { column: defaultProfileSpec(v.legProfile ?? LEG_PROFILES[2]), bracing: defaultProfileSpec('L 70x70x7') }, material: LEG_STEEL }).json;
      const matIds = new Map<number, number>(), secIds = new Map<number, number>();
      for (const m of json.materials) { matIds.set(m.id, materials.length + 1); materials.push({ ...(m as unknown as Material), id: materials.length + 1 }); }
      for (const s of json.sections) { secIds.set(s.id, sections.length + 1); sections.push({ ...(s as unknown as Section), id: sections.length + 1 }); }
      const toNode = new Map(json.nodes.map((nd) => [nd.id, nodeAt([nd.x, nd.y, nd.z])]));
      for (const e of json.elements) elements.push({ ...(e as unknown as Element), id: elements.length + 1, nodeI: toNode.get(e.nodeI)!, nodeJ: toNode.get(e.nodeJ)!, materialId: matIds.get(e.materialId)!, sectionId: secIds.get(e.sectionId)! });
      for (const s of json.supports) addSupport(toNode.get(s.nodeId)!, s.type === 'fixed3d' || s.type === 'fixed' ? 'fixed' : 'pinned');
    }
  }
  const loadCases: LoadCase[] = loads.length ? [{ id: caseId, type: 'F', name: names.contents } as LoadCase] : [];
  return { nodes, elements, quads, plates, supports, loads, groups: [], materials, sections, loadCases, local: false };
}

export function vesselOutline(v: Vessel): Topology {
  const nodes: GenNode[] = [], index = new Map<string, number>();
  const at = (q: Vec3) => { const k = keyOf(q, 1e-6); let i = index.get(k); if (i === undefined) { i = nodes.length; nodes.push({ i, x: q[0], y: q[1], z: q[2] }); index.set(k, i); } return i; };
  const members: GenMember[] = [], seen = new Set<string>();
  for (const part of v.parts) {
    const ids = part.mesh.points.map(at);
    for (const cell of part.mesh.cells) for (let k = 0; k < cell.length; k++) {
      const a = ids[cell[k]!]!, b = ids[cell[(k + 1) % cell.length]!]!, key = a < b ? `${a}:${b}` : `${b}:${a}`;
      if (a !== b && !seen.has(key)) { seen.add(key); members.push({ a, b, role: 'beam', type: 'frame' }); }
    }
  }
  for (const m of v.members) members.push({ a: at(m.a), b: at(m.b), role: m.role, type: 'frame' });
  const supports: GenSupport[] = [...v.supports, ...v.memberSupports].filter((s) => s.at[2] < 1e-9).map((s) => ({ node: at(s.at), type: 'pinned' }));
  return { nodes, members, supports, counts: tallyRoles(members), totalLengthM: 0, slopePercent: null, assumptions: [] };
}

export const SHELL_KINDS = [...VESSEL_KINDS, ...SURFACE_KINDS] as const;
export type ShellKind = VesselKind | SurfaceKind;
export const isVesselKind = (k: string): k is VesselKind => (VESSEL_KINDS as readonly string[]).includes(k);

const PREVIEW: Record<string, number> = { around: 16, along: 6, nx: 6, ny: 6, size: 1.5, divisions: 3 };

export function shellSample(kind: ShellKind): Topology | null {
  if (isVesselKind(kind)) {
    const p = { ...VESSEL_DEFAULTS[kind] };
    for (const k of Object.keys(p)) if (k in PREVIEW) p[k] = PREVIEW[k]!;
    if (kind === 'barrelShell') p.around = 6;
    const v = vesselGeometry(kind, p);
    return v && vesselOutline(v);
  }
  const p = { ...SURFACE_DEFAULTS[kind] };
  for (const k of Object.keys(p)) if (k in PREVIEW) p[k] = PREVIEW[k]!;
  const mesh = surfaceMesh(kind, p);
  return mesh && vesselOutline({ parts: [{ mesh, thickness: 0, wetted: false }], members: [], memberSupports: [], supports: [], contents: null, legProfile: null, column: null });
}
