/**
 * The ground studies a project carries: what the engineer states of a footing on its ground, an
 * excavation or a slope, from which the finite element model is built. Only what was stated is
 * stored; the model, its mesh and its results are worked out again from it.
 *
 * Lengths in metres, pressures and moduli in kPa, unit weights in kN/m³, angles in degrees,
 * forces in kN.
 */

export const GROUND_STUDIES_SCHEMA_VERSION = 1;

/**
 * How a layer is taken to behave. `undrainedClay` is clay loaded faster than it drains, in total
 * stresses: its strength is the undrained one, stated as the cohesion, with no friction.
 */
export type GroundTheory = 'mohrCoulomb' | 'druckerPrager' | 'undrainedClay' | 'elastic';
export const GROUND_THEORIES: readonly GroundTheory[] = ['mohrCoulomb', 'druckerPrager', 'undrainedClay', 'elastic'];

export interface GroundLayer {
  id: number;
  name: string;
  /** The last layer goes down to the bottom of the model whatever it states. */
  thickness: number;
  theory: GroundTheory;
  e: number;
  nu: number;
  cohesion: number;
  friction: number;
  dilation: number;
  unitWeight: number;
  saturatedUnitWeight: number | null;
  /** Horizontal over vertical effective stress at rest; absent, the engine's own (1 − sin φ). */
  k0: number | null;
  /** Its water cannot leave while the load is applied: the load raises its pressure. */
  undrained: boolean;
}

/**
 * How finely the ground is meshed. Triangles of fifteen nodes find a failure load within a
 * couple of percent where those of six stay several percent above it, at several times the
 * cost: the quick mesh uses six nodes, the other two fifteen.
 */
export type GroundMeshQuality = 'coarse' | 'medium' | 'fine';
export const GROUND_MESHES: Record<GroundMeshQuality, { order: 2 | 4; factor: number }> = { coarse: { order: 2, factor: 1 }, medium: { order: 4, factor: 1.5 }, fine: { order: 4, factor: 1 } };

interface GroundCommon {
  id: number;
  name: string;
  layers: GroundLayer[];
  /** Depth of the water level below the ground surface; absent, no water. */
  waterDepth: number | null;
  mesh: GroundMeshQuality;
}

/** The forces a footing brings down in one combination: vertical (downwards), horizontal and moment. */
export interface FootingLoad { name: string; n: number; h: number; m: number }

export interface FootingStudy extends GroundCommon {
  kind: 'footing';
  /** A strip, analysed per metre of its length, or a round footing analysed about its axis. */
  shape: 'strip' | 'circular';
  /** Width of the strip, or diameter. */
  width: number;
  /** Length of the footing the strip stands for: its forces are spread over it. */
  length: number;
  /** Depth of its underside below the ground surface. */
  depth: number;
  thickness: number;
  /** Width over which the column or wall bears on it. */
  columnWidth: number;
  loads: FootingLoad[];
  /** Go on loading beyond each combination to find the multiple at which the ground fails. */
  findLimit: boolean;
  /** The footing of the model this study was made from. */
  footingId: number | null;
  /** The soil profile of the project the study reads and writes its subgrade modulus to. */
  profileId: number | null;
}

export interface ExcavationProp {
  kind: 'prop' | 'anchor';
  depth: number;
  /** EA of one, kN. */
  stiffness: number;
  spacing: number;
  /** Force it is installed with: a push for a prop, a pull for an anchor. */
  prestress: number;
  /** Of an anchor: degrees below the horizontal, and its length to where it holds. */
  angle: number;
  length: number;
}

export interface ExcavationStudy extends GroundCommon {
  kind: 'excavation';
  /** From the wall to the axis of the pit. */
  halfWidth: number;
  /** The depths it is dug to, one stage each. */
  levels: number[];
  wallLength: number;
  wallThickness: number;
  wallModulus: number;
  props: ExcavationProp[];
  /** Load on the ground behind the wall, its distance from the wall and its width. */
  surcharge: number;
  surchargeFrom: number;
  surchargeWidth: number;
  /** The water in the pit is lowered to its bottom as it is dug. */
  dewater: boolean;
}

export interface SlopeStudy extends GroundCommon {
  kind: 'slope';
  height: number;
  /** Horizontal length of the face. */
  run: number;
  /** Ground modelled behind the crest, in front of the toe and below it. */
  crest: number;
  toe: number;
  below: number;
  /** Load on the crest, its distance from the edge and its width. */
  surcharge: number;
  surchargeFrom: number;
  surchargeWidth: number;
  /** Depth of the water below the ground in front of the toe; the level joins it to that behind the crest. */
  toeWaterDepth: number;
}

export type GroundStudy = FootingStudy | ExcavationStudy | SlopeStudy;
export type GroundStudyKind = GroundStudy['kind'];
export const GROUND_STUDY_KINDS: readonly GroundStudyKind[] = ['footing', 'excavation', 'slope'];

export interface StoredGroundStudies { version: number; studies: GroundStudy[] }

/** A layer of medium dense sand: typical values to be replaced by those of the soil study. */
export function newLayer(id: number, name: string): GroundLayer {
  return { id, name, thickness: 10, theory: 'mohrCoulomb', e: 30000, nu: 0.3, cohesion: 2, friction: 32, dilation: 2, unitWeight: 18, saturatedUnitWeight: 20, k0: null, undrained: false };
}

export function newStudy(kind: GroundStudyKind, id: number, name: string, layerName: string): GroundStudy {
  const common = { id, name, layers: [newLayer(1, layerName)], waterDepth: null, mesh: 'medium' as const };
  if (kind === 'footing') return { ...common, kind, shape: 'strip', width: 2, length: 1, depth: 1, thickness: 0.5, columnWidth: 0.4, loads: [{ name: 'D + L', n: 300, h: 0, m: 0 }], findLimit: true, footingId: null, profileId: null };
  if (kind === 'excavation') return { ...common, kind, halfWidth: 6, levels: [2, 5], wallLength: 9, wallThickness: 0.5, wallModulus: 3e7, props: [{ kind: 'prop', depth: 1, stiffness: 2e6, spacing: 3, prestress: 0, angle: 0, length: 0 }], surcharge: 10, surchargeFrom: 1, surchargeWidth: 5, dewater: true };
  return { ...common, kind, height: 8, run: 16, crest: 12, toe: 10, below: 6, surcharge: 0, surchargeFrom: 1, surchargeWidth: 4, toeWaterDepth: 0 };
}

const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const optional = (v: unknown): number | null => (num(v) ? v : null);
const text = (v: unknown, fallback: string): string => (typeof v === 'string' ? v : fallback);

function readLayer(raw: unknown): GroundLayer | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (!num(r.id) || !GROUND_THEORIES.includes(r.theory as GroundTheory)) return null;
  for (const key of ['thickness', 'e', 'nu', 'cohesion', 'friction', 'dilation', 'unitWeight'] as const) if (!num(r[key])) return null;
  return {
    id: r.id, name: text(r.name, ''), thickness: r.thickness as number, theory: r.theory as GroundTheory, e: r.e as number, nu: r.nu as number,
    cohesion: r.cohesion as number, friction: r.friction as number, dilation: r.dilation as number, unitWeight: r.unitWeight as number,
    saturatedUnitWeight: optional(r.saturatedUnitWeight), k0: optional(r.k0), undrained: r.undrained === true,
  };
}

function readStudy(raw: unknown): GroundStudy | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (!num(r.id) || !GROUND_STUDY_KINDS.includes(r.kind as GroundStudyKind) || !Array.isArray(r.layers)) return null;
  const layers = r.layers.map(readLayer);
  if (layers.length === 0 || layers.some((l) => l === null)) return null;
  const fresh = newStudy(r.kind as GroundStudyKind, r.id, text(r.name, ''), '') as unknown as Record<string, unknown>;
  const out: Record<string, unknown> = { ...fresh, layers, waterDepth: optional(r.waterDepth) };
  if (r.mesh === 'coarse' || r.mesh === 'medium' || r.mesh === 'fine') out.mesh = r.mesh;
  for (const [key, initial] of Object.entries(fresh)) {
    if (key in { id: 1, name: 1, kind: 1, layers: 1, waterDepth: 1, mesh: 1 }) continue;
    const stored = r[key];
    if (typeof initial === 'number') { if (num(stored)) out[key] = stored; }
    else if (typeof initial === 'boolean') { if (typeof stored === 'boolean') out[key] = stored; }
    else if (typeof initial === 'string') { if (key === 'shape' && (stored === 'strip' || stored === 'circular')) out[key] = stored; }
    else if (initial === null) out[key] = optional(stored);
  }
  if (r.kind === 'footing') {
    if (!Array.isArray(r.loads)) return null;
    out.loads = r.loads.filter((l): l is FootingLoad => !!l && typeof l === 'object' && num((l as FootingLoad).n) && num((l as FootingLoad).h) && num((l as FootingLoad).m)).map((l) => ({ name: text(l.name, ''), n: l.n, h: l.h, m: l.m }));
  }
  if (r.kind === 'excavation') {
    if (!Array.isArray(r.levels) || !Array.isArray(r.props)) return null;
    out.levels = r.levels.filter(num);
    out.props = r.props.filter((p): p is ExcavationProp => !!p && typeof p === 'object' && ['depth', 'stiffness', 'spacing', 'prestress', 'angle', 'length'].every((k) => num((p as unknown as Record<string, unknown>)[k])))
      .map((p) => ({ kind: p.kind === 'anchor' ? 'anchor' as const : 'prop' as const, depth: p.depth, stiffness: p.stiffness, spacing: p.spacing, prestress: p.prestress, angle: p.angle, length: p.length }));
  }
  return out as unknown as GroundStudy;
}

/** What a stored value holds of ground studies; a study that cannot be read is left out. Nothing when there are none. */
export function migrateGroundStudies(raw: unknown): StoredGroundStudies | undefined {
  if (!raw || typeof raw !== 'object' || !Array.isArray((raw as { studies?: unknown }).studies)) return undefined;
  const seen = new Set<number>();
  const studies = (raw as { studies: unknown[] }).studies.map(readStudy).filter((s): s is GroundStudy => s !== null && !seen.has(s.id) && !!seen.add(s.id));
  return studies.length ? { version: GROUND_STUDIES_SCHEMA_VERSION, studies } : undefined;
}

export function cloneGroundStudies(stored: StoredGroundStudies): StoredGroundStudies {
  return JSON.parse(JSON.stringify(stored)) as StoredGroundStudies;
}
