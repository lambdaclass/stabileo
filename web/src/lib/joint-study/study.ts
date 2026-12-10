/**
 * A steel joint set apart to be analysed by finite elements: its members as they meet, how each
 * is joined to what carries it, and the forces it is analysed for. A study is taken from a node
 * of the model, whose members and forces it reads, or is made from scratch with the forces typed.
 * Only what is stated is kept on the project: the mesh and the answers are computed again.
 */
import { readPreferences, type JointPreferences } from './design/preferences';
import { readOperation, type Operation } from './operations';
import { madeSection } from './sections';
import { computeLocalAxes3D } from '../engine/local-axes-3d';
import type { FeJointMember } from '../connection/fe/layout-kit';
import type { Axes, Vec3 } from '../connection/fe/types';
import { CONNECTION_KINDS, heldBy, type Connection } from './connections';

export const JOINT_STUDIES_SCHEMA_VERSION = 1;

export const JOINT_QUALITIES = { fast: 1.6, normal: 1, fine: 0.7 } as const;
export type JointQuality = keyof typeof JOINT_QUALITIES;

/** N, Vy, Vz, Mx, My, Mz of a member at the joint, kN and kN·m, as the frame analysis reports them at that end. */
export type Forces6 = [number, number, number, number, number, number];

export interface StudyMember extends FeJointMember {
  name: string;
  /** The catalogue profile the section was read from. */
  profile: string | null;
  /** Where a member placed by hand points, out of the joint: degrees round the vertical, above the horizontal, and about its own axis. */
  placed?: { azimuth: number; elevation: number; roll: number };
  /** One profile of a member of two set apart: the element it is part of, its share of the element's forces and the element's axes they are given in. */
  part?: { element: number; share: number; axes: Axes };
}

export interface JointCase {
  id: string;
  name: string;
  /** By member id; a member left out carries nothing in this combination. */
  forces: Record<number, Forces6>;
  /** Read from the model's results: replaced when they are read again. */
  fromModel?: boolean;
}

export interface JointStudy {
  id: number;
  name: string;
  /** The node of the model the joint was taken from; null for a joint made from scratch. */
  source: { nodeId: number; elementIds: number[] } | null;
  origin: Vec3;
  members: StudyMember[];
  connections: Connection[];
  cases: JointCase[];
  /** Yield and ultimate stress of the connection's plates, MPa. */
  plate: { fy: number; fu: number };
  /** The strength of the weld metal, MPa. */
  weldFexx: number;
  quality: JointQuality;
  /** Look for the multiple of each combination's forces at which the joint reaches a limit. */
  findLimit: boolean;
  /** Fillets take their directional strength, 1 + 0.5 sin^1.5 θ (CIRSOC 301 / AISC 360, J2-5). */
  directionalWelds?: boolean;
  /** The length plastic strain is averaged over before it is checked, mm; each plate's thickness when absent. */
  strainLength?: number;
  /** Welds checked by the stress at a point of the seam instead of over its segments. */
  weldStress?: 'peak';
  /** The coefficient of friction between plates pressed on each other; they slide freely without it. */
  friction?: number;
  /** Stiffeners, doublers and openings beyond the connections. */
  operations?: Operation[];
  /** The analyses besides strength: the plates followed in their deflection (GMNA), the modes of buckling, and the stiffness of one member's connection. */
  analyses?: JointAnalyses;
  /** Views of the joint the engineer kept for the report, each with what it showed. */
  gallery?: JointShot[];
}

export interface JointAnalyses {
  geometric?: boolean;
  /** With `geometric`: the plates start out of true in the shape of a mode of buckling (GMNIA), from 0 for the first; the amplitude in mm, or EN 1993-1-5 C.5's min(a, b)/200 when null. */
  imperfection?: { mode: number; amplitude: number | null; reversed: boolean } | null;
  /** With `geometric`: each plate element followed in its own frame (corotational). */
  corotational?: boolean;
  buckling?: boolean;
  /** The moment–rotation of the connection of `member` about its axis `axis`, for a member `span` long (m), in a frame braced or not. */
  stiffness?: { member: number; axis: 'y' | 'z'; span: number; braced: boolean } | null;
}

/** A view of the joint kept for its report: where the camera looked from and at, how much it framed, and the result it showed, if any. */
export interface JointShot {
  id: string;
  caption: string;
  from: Vec3;
  target: Vec3;
  span: number;
  /** The field painted and the combination, when the view showed a result. */
  field?: string | null;
  caseId?: string | null;
}

/** What making a joint costs, per unit, for the estimate of its report. */
export interface JointRates { currency: string; steel: number; bolt: number; anchor: number; fillet: number; butt: number; hole: number; cut: number }

export interface StoredJointStudies { version: number; studies: JointStudy[]; rates?: JointRates; preferences?: JointPreferences }

const RAD = Math.PI / 180;

/** The axes of a member that leaves the joint as `placed` says, as the frame analysis would give them to a member starting there. */
export function placedAxes(placed: NonNullable<StudyMember['placed']>): Axes {
  const a = placed.azimuth * RAD, e = placed.elevation * RAD;
  const out = { x: Math.cos(e) * Math.cos(a), y: Math.cos(e) * Math.sin(a), z: Math.sin(e) };
  const axes = computeLocalAxes3D({ id: 1, x: 0, y: 0, z: 0 }, { id: 2, ...out }, undefined, placed.roll || undefined, false);
  return [axes.ex, axes.ey, axes.ez] as Axes;
}

/** Where a member points out of the joint, in the degrees `placed` is stated in. */
export function directionOf(m: Pick<FeJointMember, 'axes' | 'end'>): { azimuth: number; elevation: number } {
  const s = m.end === 'start' ? 1 : -1, [x, y, z] = m.axes[0].map((v) => s * v) as Vec3;
  const elevation = Math.asin(Math.max(-1, Math.min(1, z))) / RAD;
  return { azimuth: Math.abs(z) > 0.999 ? 0 : Math.atan2(y, x) / RAD, elevation };
}

const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const vec = (v: unknown): v is Vec3 => Array.isArray(v) && v.length === 3 && v.every(finite);

function readMember(raw: unknown): StudyMember | null {
  const m = raw as Partial<StudyMember> | null;
  if (!m || !finite(m.id) || typeof m.name !== 'string' || !Array.isArray(m.axes) || m.axes.length !== 3 || !m.axes.every(vec)) return null;
  if (m.kind !== 'column' && m.kind !== 'beam' && m.kind !== 'brace') return null;
  if (m.end !== 'start' && m.end !== 'end') return null;
  if (!finite(m.fy) || !finite(m.fu)) return null;
  const copes = Array.isArray(m.copes) ? m.copes.filter((c) => c && (c.side === 'top' || c.side === 'bottom') && finite(c.length) && c.length > 0 && finite(c.depth) && c.depth > 0) : [];
  const { copes: _copes, ...rest } = m as StudyMember;
  const profile = typeof m.profile === 'string' ? m.profile : null;
  return { ...rest, section: madeSection(m.section ?? null, profile), profile, ...(copes.length ? { copes } : {}) };
}

export function readStudy(raw: unknown): JointStudy | null {
  const s = raw as Partial<JointStudy> | null;
  if (!s || !finite(s.id) || typeof s.name !== 'string' || !Array.isArray(s.members) || !Array.isArray(s.connections) || !Array.isArray(s.cases)) return null;
  const members = s.members.map(readMember);
  if (members.some((m) => m === null)) return null;
  const ids = new Set((members as StudyMember[]).map((m) => m.id));
  const connections = (s.connections as Connection[]).filter((c) => c && CONNECTION_KINDS.includes(c.kind) && heldBy(c).every((id) => ids.has(id)) && (c.kind === 'basePlate' || ids.has(c.to)));
  const cases = (s.cases as JointCase[]).filter((c) => c && typeof c.id === 'string' && c.forces && typeof c.forces === 'object');
  const source = s.source && finite(s.source.nodeId) && Array.isArray(s.source.elementIds) ? { nodeId: s.source.nodeId, elementIds: s.source.elementIds.filter(finite) } : null;
  return {
    id: s.id, name: s.name, source, origin: vec(s.origin) ? s.origin : [0, 0, 0], members: members as StudyMember[], connections, cases,
    plate: s.plate && finite(s.plate.fy) && finite(s.plate.fu) ? { fy: s.plate.fy, fu: s.plate.fu } : { fy: 240, fu: 370 },
    weldFexx: finite(s.weldFexx) ? s.weldFexx : 480,
    quality: s.quality && s.quality in JOINT_QUALITIES ? s.quality : 'normal',
    findLimit: s.findLimit !== false,
    ...(s.directionalWelds === true ? { directionalWelds: true } : {}),
    ...(finite(s.strainLength) && s.strainLength > 0 ? { strainLength: s.strainLength } : {}),
    ...(s.weldStress === 'peak' ? { weldStress: 'peak' as const } : {}),
    ...(finite(s.friction) && s.friction > 0 && s.friction <= 1 ? { friction: s.friction } : {}),
    ...(readAnalyses(s.analyses) ? { analyses: readAnalyses(s.analyses)! } : {}),
    ...(Array.isArray(s.operations) && s.operations.length ? { operations: s.operations.map(readOperation).filter((o): o is Operation => !!o) } : {}),
    ...(Array.isArray(s.gallery) ? { gallery: s.gallery.filter(readShot) } : {}),
  };
}

function readAnalyses(raw: unknown): JointAnalyses | null {
  const a = raw as Partial<JointAnalyses> | null;
  if (!a || typeof a !== 'object') return null;
  const st = a.stiffness;
  const stiffness = st && finite(st.member) && (st.axis === 'y' || st.axis === 'z') && finite(st.span) && st.span > 0 ? { member: st.member, axis: st.axis, span: st.span, braced: st.braced !== false } : null;
  const im = a.imperfection;
  const imperfection = im && Number.isInteger(im.mode) && im.mode >= 0 && im.mode < 20 && (im.amplitude === null || (finite(im.amplitude) && im.amplitude > 0)) ? { mode: im.mode, amplitude: im.amplitude, reversed: im.reversed === true } : null;
  return { ...(a.geometric === true ? { geometric: true } : {}), ...(a.geometric === true && a.corotational === true ? { corotational: true } : {}), ...(imperfection ? { imperfection } : {}), ...(a.buckling === true ? { buckling: true } : {}), ...(stiffness ? { stiffness } : {}) };
}

const readShot = (x: unknown): x is JointShot => {
  const s = x as Partial<JointShot> | null;
  return !!s && typeof s.id === 'string' && typeof s.caption === 'string' && vec(s.from) && vec(s.target) && finite(s.span) && s.span > 0;
};

function readRates(raw: unknown): JointRates | undefined {
  const r = raw as Partial<JointRates> | null;
  if (!r || typeof r.currency !== 'string') return undefined;
  const keys = ['steel', 'bolt', 'anchor', 'fillet', 'butt', 'hole', 'cut'] as const;
  return keys.every((k) => finite(r[k]) && r[k]! >= 0) ? (r as JointRates) : undefined;
}

/** The studies of a saved project, read back; one that cannot be read is left out. */
export function migrateJointStudies(raw: unknown): StoredJointStudies | undefined {
  if (!raw || typeof raw !== 'object' || !Array.isArray((raw as { studies?: unknown }).studies)) return undefined;
  const seen = new Set<number>();
  const studies = (raw as { studies: unknown[] }).studies.map(readStudy).filter((s): s is JointStudy => s !== null && !seen.has(s.id) && !!seen.add(s.id));
  const rates = readRates((raw as { rates?: unknown }).rates);
  const preferences = (raw as { preferences?: unknown }).preferences;
  return studies.length ? { version: JOINT_STUDIES_SCHEMA_VERSION, studies, ...(rates ? { rates } : {}), ...(preferences ? { preferences: readPreferences(preferences) } : {}) } : undefined;
}

export function cloneJointStudies(stored: StoredJointStudies): StoredJointStudies {
  return JSON.parse(JSON.stringify(stored)) as StoredJointStudies;
}
