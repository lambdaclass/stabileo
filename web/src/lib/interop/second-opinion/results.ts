/**
 * Another program's results, as the second opinion compares them: SI units (m, kN, kN·m, rad, s),
 * global axes for nodes, the program's own member axes for internal forces, and every node,
 * member and case named as the program names it (the ids its model came in with).
 */

export type Six = [number, number, number, number, number, number];

/** Internal forces at a station: P, V2, V3, T, M2, M3 in the CSI sense (`compare.ts` maps them to Stabileo's). */
export interface XStation {
  member: string;
  /** Distance from the member's I end, m. */
  x: number;
  /** Second of two rows at one station: the value just past it (a point load's jump). */
  right?: boolean;
  f: Six;
}

export interface XCaseResults {
  name: string;
  displacements: Map<string, Six>;
  reactions: Map<string, Six>;
  stations: XStation[];
  /** Total base reaction: forces, then moments about `baseAt`. */
  base?: Six;
  baseAt?: [number, number, number];
}

export interface XMode {
  mode: number;
  period: number;
  ux?: number;
  uy?: number;
  uz?: number;
  rz?: number;
}

export interface XDrift {
  story: string;
  case: string;
  dir: 'X' | 'Y';
  drift: number;
  label?: string;
}

export interface XResults {
  program: string;
  cases: Map<string, XCaseResults>;
  modes: XMode[];
  drifts: XDrift[];
  /** What the export had that is not compared: envelopes, response spectra, time histories, unknown units. */
  skipped: Array<{ what: string; count: number }>;
  /** Some table said no units and the file gave none for the whole: kN and m were assumed. */
  unitsAssumed?: true;
}

export function emptyResults(program: string): XResults {
  return { program, cases: new Map(), modes: [], drifts: [], skipped: [] };
}

export function caseOf(r: XResults, name: string): XCaseResults {
  let c = r.cases.get(name);
  if (!c) { c = { name, displacements: new Map(), reactions: new Map(), stations: [] }; r.cases.set(name, c); }
  return c;
}

/** How much the export carries, for the screen that lists what came in. */
export function resultCounts(r: XResults): { cases: number; displacements: number; reactions: number; stations: number; modes: number; drifts: number } {
  let displacements = 0, reactions = 0, stations = 0;
  for (const c of r.cases.values()) { displacements += c.displacements.size; reactions += c.reactions.size; stations += c.stations.length; }
  return { cases: r.cases.size, displacements, reactions, stations, modes: r.modes.length, drifts: r.drifts.length };
}
