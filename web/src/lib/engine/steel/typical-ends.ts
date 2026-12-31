/**
 * The project's typical steel joints, declared once in its design data: the end connection of each
 * role (columns, beams, braces) and how angles are loaded and stitched. A member that describes its
 * own connection or angle data keeps it; one that does not takes the typical one. Nothing is filled
 * here that the project did not state: an undeclared role leaves its members as they were, and the
 * checks they need still say what is missing.
 */
import { isSolidCircle } from '../../section/solid-circle';
import type { HoleKind } from '../../connection/bolt-geometry';
import type { ConnectedElements, EndConnection, MemberEnd, WeldLayout } from './tension-connection';
import type { AngleCompressionInput } from './angle-section';
import { steelRole, type SteelRole } from '../../steel-sheets/groups';

/** A role's typical end. `connected: 'auto'` grips what the section offers to a gusset: an angle's longer leg, a tee's flange, an I's or a channel's flanges. */
export type TypicalConnection =
  | { kind: 'welded'; connected: 'all' | 'auto'; weld: WeldLayout; lengthMm?: number }
  | { kind: 'bolted'; connected: 'all' | 'auto'; diameterMm?: number; holeKind: HoleKind; boltsPerLine?: number; lines?: number; pitchMm?: number };

export type TypicalConnections = Partial<Record<SteelRole, TypicalConnection>>;

/** The numbers a typical connection may state, and their bounds; integers where a count is meant. */
export const TYPICAL_LIMITS = {
  diameterMm: { max: 60, integer: false },
  boltsPerLine: { max: 20, integer: true },
  lines: { max: 8, integer: true },
  pitchMm: { max: 500, integer: false },
  lengthMm: { max: 5000, integer: false },
} as const;
export type TypicalField = keyof typeof TYPICAL_LIMITS;

/** A typed value for `field`, or undefined when no clause could read it: what is stored, and what a stored project keeps. */
export function typicalValue(field: TypicalField, v: unknown): number | undefined {
  const { max, integer } = TYPICAL_LIMITS[field];
  return typeof v === 'number' && Number.isFinite(v) && v > 0 && v <= max && (!integer || Number.isInteger(v)) ? v : undefined;
}

/** How the project's angles are loaded and stitched: a single angle's E.5 condition, and a pair's intermediate connectors. */
export interface TypicalAngles {
  endCondition?: string;
  /** Intermediate connectors along a double angle, evenly spaced: the spacing is the member's length over this plus one. */
  connectors?: number;
  connector?: 'snugBolts' | 'welded';
}

export interface SteelTypicals { connections?: TypicalConnections; angles?: TypicalAngles }

interface SectionLike { shape?: string; h?: number; b?: number; a?: number; t?: number; composition?: { arrangement?: string } }

function grip(section: SectionLike | undefined): ConnectedElements {
  if (section?.composition?.arrangement === 'doubleBack') return 'legH';
  const s = section?.shape;
  if (s === 'L' || s === 'invL') return (section?.h ?? 0) >= (section?.b ?? 0) ? 'legH' : 'legB';
  if (s === 'T') return 'flange';
  if (s === 'I' || s === 'H' || s === 'U' || s === 'C') return 'flanges';
  return 'all';
}

/** The end a typical connection describes on a member of `section`. */
export function typicalEnd(t: TypicalConnection, section: SectionLike | undefined): EndConnection {
  // A round bar is not bolted through holes: it is threaded and nutted against the plate the typical joint bolts.
  if (t.kind !== 'welded' && section && isSolidCircle(section as never)) return { kind: 'threaded' };
  const connected = t.connected === 'auto' ? grip(section) : 'all';
  if (t.kind === 'welded') return { kind: 'welded', connected, weld: t.weld, ...(t.lengthMm ? { lengthMm: t.lengthMm } : {}) };
  return {
    kind: 'bolted', connected, holeKind: t.holeKind,
    ...(t.diameterMm ? { diameterMm: t.diameterMm } : {}),
    ...(t.boltsPerLine ? { boltsPerLine: t.boltsPerLine } : {}),
    ...(t.lines ? { lines: t.lines } : {}),
    ...(t.pitchMm ? { pitchMm: t.pitchMm } : {}),
  };
}

interface TypicalModel {
  elements: ReadonlyMap<number, { type: string; behaviour?: string; nodeI: number; nodeJ: number; sectionId: number; variableSection?: { sectionJ: number } }>;
  nodes: ReadonlyMap<number, { x: number; y: number; z?: number }>;
  sections: ReadonlyMap<number, SectionLike>;
  designData?: { steelSheets?: SteelTypicals };
}

/** The member's ends, each undescribed one with its role's typical connection when the project declares one. */
export function withTypicalEnds(id: number, ends: readonly MemberEnd[], model: TypicalModel): MemberEnd[] {
  const typical = model.designData?.steelSheets?.connections;
  const e = model.elements.get(id);
  if (!typical || !e || ends.every((x) => x.connection)) return [...ends];
  const t = typical[steelRole(e as never, model.nodes as never)];
  if (!t) return [...ends];
  const at = (x: MemberEnd) => model.sections.get(x.elementId === id && x.end === 'j' ? e.variableSection?.sectionJ ?? e.sectionId : e.sectionId);
  return ends.map((x) => (x.connection ? x : { ...x, connection: typicalEnd(t, at(x)) }));
}

const isAngle = (s: SectionLike | undefined) => s?.shape === 'L' || s?.composition?.arrangement === 'doubleBack';

/** The element as the steel check reads it: an angle's own data, else the project's, the connectors spaced over `L`. */
export function withTypicalAngle<E extends { angleCompression?: AngleCompressionInput; sectionId?: number }>(e: E, model: Pick<TypicalModel, 'designData'> & { sections?: TypicalModel['sections'] }, L: number): E {
  const a = model.designData?.steelSheets?.angles;
  if (!a || (e.sectionId !== undefined && model.sections && !isAngle(model.sections.get(e.sectionId)))) return e;
  const own = e.angleCompression ?? {};
  const spacing = a.connectors && L > 0 ? L / (a.connectors + 1) : undefined;
  const next: AngleCompressionInput = {
    ...(a.endCondition ? { endCondition: a.endCondition } : {}),
    ...(spacing ? { connectorSpacing: spacing } : {}),
    ...(a.connector ? { connector: a.connector } : {}),
    ...own,
  };
  return Object.keys(next).length ? { ...e, angleCompression: next } : e;
}
