/**
 * A joint's typology laid out as the engine's finite element analysis takes it: the members as
 * stubs that begin where the connection does, the connection's plates and bolts placed in space,
 * and the capacities the clause modules give. The dimensions are the typology's own
 * (`endPlateLayout`, `shearTabLayout`, `basePlateLayout`); only their placement is decided here.
 * What joins what is found by the engine from the geometry.
 */
import { boltAreaCm2, type BoltGrade } from '../bolted-joint';
import { basePlateLayout } from '../typology/base';
import { endPlateLayout } from '../typology/end-plate';
import { boltStrength, holeOf } from '../typology/shared';
import { shearTabLayout } from '../typology/shear-tab';
import type { Typology, TypologyParams } from '../typology/types';
import type { Axes, FeBoltInput, FeJointInput, FeMemberInput, FePlateInput, FeSection, FeSteel, Vec3 } from './types';

export interface FeJointMember {
  id: number;
  kind: 'column' | 'beam' | 'brace';
  section: FeSection | null;
  /** Yield and ultimate stress, MPa. */
  fy: number;
  fu: number;
  axes: Axes;
  end: 'start' | 'end';
}

export interface FeJointSpec {
  origin: Vec3;
  members: FeJointMember[];
  typology: Typology;
  params: TypologyParams;
  mainId?: number;
  /** One entry per combination: each member's N, Vy, Vz, Mx, My, Mz at the node, kN and kN·m. */
  cases: { id: string; forces: Map<number, [number, number, number, number, number, number]> }[];
  /** Concrete under a base, MPa. */
  concreteFc?: number;
  /** Factor on the engine's own mesh size: above one for a coarser, quicker model. */
  meshFactor?: number;
}

export type FeLayout = { input: FeJointInput } | { unsupportedKey: string };

const PLATE_STEEL = { fy: 240, fu: 370 };
const E_STEEL = 210e6;
const FEXX = 480;
const WELD_PHI = 0.6;
const ANCHOR_FU = 370;
const ANCHOR_EMBEDMENT = 0.3;
const END_COVER = 0.02;
const MM = 1e-3;
const MPA = 1e3;

const add = (a: Vec3, b: Vec3, s = 1): Vec3 => [a[0] + s * b[0], a[1] + s * b[1], a[2] + s * b[2]];
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const neg = (a: Vec3): Vec3 => [-a[0], -a[1], -a[2]];
const rectangle = (w: number, h: number): [number, number][] => [[0, 0], [w, 0], [w, h], [0, h]];

/** The direction of a member out of the joint. */
export const outOf = (m: Pick<FeJointMember, 'axes' | 'end'>): Vec3 => (m.end === 'start' ? m.axes[0] : neg(m.axes[0]));

const depthOf = (s: FeSection) => (s.shape === 'flat' ? s.b : Math.max(s.h, s.b));

function steelId(fy: number, fu: number) { return `S${Math.round(fy)}-${Math.round(fu)}`; }

function yieldOf(grade: BoltGrade) { return grade === 'A490' ? 895 : grade === 'A325' ? 635 : 250; }

function bolt(id: string, position: Vec3, direction: Vec3, d: number, grade: BoltGrade): FeBoltInput {
  const b = boltStrength(d, grade);
  return {
    id, position, direction,
    diameter: d * MM, holeDiameter: holeOf(d) * MM, tensileArea: 0.78 * boltAreaCm2(d) * 1e-4, headDiameter: 1.7 * d * MM,
    yieldStress: yieldOf(grade) * MPA, tensionCapacity: b.tension, shearCapacity: b.shear, interaction: 'linear', bearingFactor: 0.75 * 2.4,
  };
}

function anchor(id: string, position: Vec3, direction: Vec3, d: number): FeBoltInput {
  const area = Math.PI * d * d / 4 * 1e-6;
  return {
    id, position, direction,
    diameter: d * MM, holeDiameter: (d + 6) * MM, tensileArea: 0.78 * area, headDiameter: 2.2 * d * MM,
    yieldStress: 0.6 * ANCHOR_FU * MPA, tensionCapacity: 0.75 * 0.75 * ANCHOR_FU * MPA * area, shearCapacity: 0.75 * 0.4 * ANCHOR_FU * MPA * area, interaction: 'linear', bearingFactor: 0.75 * 2.4,
    anchored: ANCHOR_EMBEDMENT,
  };
}

/** Half the depth of `column` along `dir`, when `dir` runs into one of its flanges. */
function flangeFace(column: FeJointMember, dir: Vec3): number | null {
  const s = column.section;
  if (!s || s.shape === 'flat') return null;
  if (Math.abs(dot(dir, column.axes[2])) > 0.95) return s.h / 2;
  if (s.shape === 'box' && Math.abs(dot(dir, column.axes[1])) > 0.95) return s.b / 2;
  return null;
}

export function jointFeLayout(spec: FeJointSpec): FeLayout {
  const steels = new Map<string, FeSteel>();
  const steel = (fy: number, fu: number) => {
    const id = steelId(fy, fu);
    if (!steels.has(id)) steels.set(id, { id, e: E_STEEL, nu: 0.3, yieldStress: fy * MPA, ultimate: Math.max(fu, fy) * MPA });
    return id;
  };
  const plateSteel = steel(PLATE_STEEL.fy, PLATE_STEEL.fu);
  if (spec.members.some((m) => !m.section)) return { unsupportedKey: 'jointFe.unsupported.section' };
  const base = spec.typology === 'basePinned' || spec.typology === 'baseFixed';
  const main = spec.members.find((m) => m.id === spec.mainId) ?? spec.members.find((m) => (m.kind === 'column') === base) ?? spec.members[0];
  if (!main?.section) return { unsupportedKey: 'jointFe.unsupported.section' };
  const p = spec.params, t = p.plateT * MM;
  const member = (m: FeJointMember, offset: number, length: number): FeMemberInput =>
    ({ id: `m${m.id}`, section: m.section!, steel: steel(m.fy, m.fu), node: spec.origin, axes: m.axes, end: m.end, offset, length });
  const members: FeMemberInput[] = [];
  const plates: FePlateInput[] = [];
  const bolts: FeBoltInput[] = [];
  let foundation: FeJointInput['foundation'] = null;
  let bearing: string | null = null;

  const dir = outOf(main), lat = main.axes[1], up = main.axes[2];
  const section = main.section;
  const sized = (s: FeSection) => (s.shape === 'i' || s.shape === 'channel' || s.shape === 'tee'
    ? { d: s.h / MM, bf: s.b / MM, tf: s.tf / MM, tw: s.tw / MM }
    : s.shape === 'flat' ? { d: s.b / MM, bf: s.t / MM, tf: s.t / MM, tw: s.t / MM } : { d: s.h / MM, bf: s.b / MM, tf: s.t / MM, tw: s.t / MM });
  const columns = spec.members.filter((m) => m !== main && m.kind === 'column');
  const through = (m: FeJointMember) => spec.members.some((o) => o !== m && dot(outOf(o), outOf(m)) < -0.95);
  const stubOf = (m: FeJointMember) => {
    const axis = outOf(m);
    let behind = 0, ahead = 0;
    for (const plate of plates) for (const [x, y] of plate.outline) {
      const along = dot(add(add(add(plate.origin, plate.u, x), plate.v, y), spec.origin, -1), axis);
      behind = Math.min(behind, along);
      ahead = Math.max(ahead, along);
    }
    const back = through(m) || behind === 0 ? 0 : END_COVER - behind;
    return member(m, -back, back + ahead + depthOf(m.section!));
  };
  const lowest = (list: FeJointMember[]) => [...list].sort((a, b) => outOf(a)[2] - outOf(b)[2])[0];

  switch (spec.typology) {
    case 'endPlate': case 'knee': {
      if (section.shape !== 'i') return { unsupportedKey: 'jointFe.unsupported.mainShape' };
      const column = columns[0];
      const face = column ? flangeFace(column, dir) : null;
      if (!column || face === null) return { unsupportedKey: 'jointFe.unsupported.support' };
      const { g, bp, hp, rowsZ } = endPlateLayout(sized(section), p);
      const at = add(spec.origin, dir, face + t / 2);
      plates.push({ id: 'endPlate', origin: add(add(at, lat, -bp * MM / 2), up, -hp * MM / 2), u: lat, v: up, outline: rectangle(bp * MM, hp * MM), thickness: t, steel: plateSteel });
      rowsZ.forEach((z, r) => [-g / 2, g / 2].forEach((x, c) => bolts.push(bolt(`b${r}${c}`, add(add(add(spec.origin, dir, face), lat, x * MM), up, z * MM), dir, p.boltD, p.boltGrade))));
      members.push(member(main, face + t, 1.5 * section.h));
      for (const c of columns) members.push(stubOf(c));
      if (p.stiffeners && column.section?.shape === 'i') {
        const c = column.section, along = column.axes[0];
        const level = (section.h - section.tf) / 2;
        [level, -level].forEach((z, k) => [1, -1].forEach((side, j) => {
          const start = add(add(add(spec.origin, along, dot(up, along) * z), column.axes[1], side * c.tw / 2), column.axes[2], -(c.h / 2 - c.tf));
          plates.push({ id: `stiffener${k}${j}`, origin: start, u: column.axes[1].map((v) => side * v) as Vec3, v: column.axes[2], outline: rectangle((c.b - c.tw) / 2, c.h - 2 * c.tf), thickness: section.tf, steel: plateSteel });
        }));
      }
      bearing = `m${lowest(columns).id}`;
      break;
    }
    case 'shearTab': {
      if (section.shape !== 'i' && section.shape !== 'channel') return { unsupportedKey: 'jointFe.unsupported.mainShape' };
      const support = spec.members.find((m) => m !== main && m.section && flangeFace(m, dir) !== null);
      const face = support ? flangeFace(support, dir) : null;
      if (!support || face === null) return { unsupportedKey: 'jointFe.unsupported.support' };
      const { pitch, le, h, w } = shearTabLayout(p);
      const web = section.shape === 'i' ? 0 : 0;
      const side = section.tw / 2 + t / 2;
      plates.push({ id: 'tab', origin: add(add(add(spec.origin, dir, face), lat, web + side), up, -h * MM / 2), u: dir, v: up, outline: rectangle(w * MM, h * MM), thickness: t, steel: plateSteel });
      for (let k = 0; k < p.rows; k++) bolts.push(bolt(`b${k}`, add(add(spec.origin, dir, face + (w - le) * MM), up, (k - (p.rows - 1) / 2) * pitch * MM), lat, p.boltD, p.boltGrade));
      members.push(member(main, face + 0.01, 1.5 * section.h));
      const others = spec.members.filter((m) => m !== main);
      for (const o of others) members.push(stubOf(o));
      bearing = `m${lowest(others).id}`;
      break;
    }
    case 'basePinned': case 'baseFixed': {
      if (section.shape !== 'i' && section.shape !== 'box') return { unsupportedKey: 'jointFe.unsupported.mainShape' };
      const { N, B, anchors } = basePlateLayout(sized(section), p);
      const corner = add(add(add(spec.origin, dir, -t / 2), up, -N * MM / 2), lat, -B * MM / 2);
      plates.push({ id: 'basePlate', origin: corner, u: up, v: lat, outline: rectangle(N * MM, B * MM), thickness: t, steel: plateSteel });
      anchors.forEach(([x, y], k) => bolts.push(anchor(`a${k}`, add(add(spec.origin, up, x * MM), lat, y * MM), neg(dir), p.anchorD ?? 20)));
      const ec = 4700 * Math.sqrt(spec.concreteFc ?? 25) * MPA;
      foundation = { plate: 'basePlate', normal: dir, modulus: ec / (1.275 * Math.sqrt(N * MM * B * MM)) };
      members.push(member(main, 0, 1.5 * depthOf(section)));
      break;
    }
    default:
      return { unsupportedKey: 'jointFe.unsupported.typology' };
  }

  const ids = new Map(spec.members.map((m) => [m.id, `m${m.id}`]));
  const used = new Set(members.map((m) => m.id));
  const cases = spec.cases.map((c) => ({ id: c.id, forces: [...c.forces].filter(([id]) => used.has(ids.get(id) ?? '')).map(([id, forces]) => ({ member: ids.get(id)!, forces })) }));
  const input: FeJointInput = {
    steels: [...steels.values()], members, plates, bolts,
    welds: { throat: Math.SQRT1_2 * p.weldLeg * MM, strength: WELD_PHI * 0.6 * FEXX * MPA, criterion: { elliptical: { transverse: 1 } } },
    foundation, bearing, cases, plateFactor: 0.9,
    ...(spec.meshFactor !== undefined && spec.meshFactor !== 1 ? { options: { meshFactor: spec.meshFactor } } : {}),
  };
  return { input };
}
