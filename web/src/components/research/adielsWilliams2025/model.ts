import metadata from 'virtual:result-change-metadata?research-page';

export type Kind = 'principal' | 'asymptotic' | 'rhombi' | 'cable-net' | 'hanging-shell';
export const KINDS: Kind[] = ['principal', 'asymptotic', 'rhombi', 'cable-net', 'hanging-shell'];

export type Params = {
  kind: Kind;
  a: number;
  b: number;
  topHeight: number;
  sideHeight: number;
  edgeTension: number;
  stepSize: number;
  seed: number;
  randomStart: boolean;
  rhombusCos: number;
  masts: number;
  mastHeight: number;
  ringRadius: number;
  weight: number;
  compression: number;
  openings: number;
};

export type Topology = {
  kind: Kind;
  nodes: number;
  springs: number[];
  cables: number[];
  cells: number[];
  gridLine: boolean[];
  fixed: boolean[];
  supports: number[];
  inverted: boolean;
  cableTension: number;
};

export type Stat = { count: number; max_abs: number; rms: number; mean: number; std: number; min: number; max: number };

export type Fields = {
  eMinusG: number[];
  fRatio: number[];
  minStress: number[];
  interiorCell: boolean[];
  meanCurvature: (number | null)[];
  twist: (number | null)[];
  springForce: number[];
  nodeResidual: number[];
  summary: { e_minus_g: Stat; f_ratio: Stat; mean_curvature: Stat; twist: Stat; min_stress: Stat; edge_cosine: Stat };
};

export type FieldId = 'net' | 'tension' | 'emg' | 'fr' | 'h' | 'twist' | 'residual' | 'stress';
export type ViewId = 'oblique' | 'plan' | 'side';

export function topologyKey(p: Params): string {
  return [p.kind, p.stepSize, p.kind === 'cable-net' ? `${p.masts}:${p.ringRadius}` : '', p.kind === 'hanging-shell' ? `${p.openings}:${p.a}:${p.b}` : ''].join('|');
}

export function project(positions: ArrayLike<number>, view: ViewId, azimuthDeg: number, tiltDeg: number): Float64Array {
  const n = positions.length / 3;
  const out = new Float64Array(2 * n);
  const az = (azimuthDeg * Math.PI) / 180;
  const tilt = view === 'side' ? 0 : view === 'plan' ? Math.PI / 2 : (tiltDeg * Math.PI) / 180;
  const turn = view === 'oblique' ? az : 0;
  const [ca, sa, ct, st] = [Math.cos(turn), Math.sin(turn), Math.cos(tilt), Math.sin(tilt)];
  for (let i = 0; i < n; i++) {
    const x = positions[3 * i], y = positions[3 * i + 1], z = positions[3 * i + 2];
    const u = x * ca + y * sa;
    const w = -x * sa + y * ca;
    out[2 * i] = u;
    out[2 * i + 1] = z * ct + w * st;
  }
  return out;
}

export function bounds(xy: ArrayLike<number>, pad = 0.06): [number, number, number, number] {
  let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
  for (let i = 0; i < xy.length; i += 2) {
    x0 = Math.min(x0, xy[i]); x1 = Math.max(x1, xy[i]);
    y0 = Math.min(y0, xy[i + 1]); y1 = Math.max(y1, xy[i + 1]);
  }
  const p = pad * Math.max(x1 - x0, y1 - y0, 1e-9);
  return [x0 - p, y0 - p, x1 + p, y1 + p];
}

export function memberLengths(positions: ArrayLike<number>, pairs: ArrayLike<number>): Float64Array {
  const out = new Float64Array(pairs.length / 2);
  for (let k = 0; k < out.length; k++) {
    const a = 3 * pairs[2 * k], b = 3 * pairs[2 * k + 1];
    out[k] = Math.hypot(positions[b] - positions[a], positions[b + 1] - positions[a + 1], positions[b + 2] - positions[a + 2]);
  }
  return out;
}

// A class, not a literal: the viewer's props are $state, which wraps every plain object it is
// given in a new proxy, so a literal range would recolour all members on every frame.
class Range {
  constructor(readonly min: number, readonly max: number) {}
}

export type ViewerField = {
  cells: Int32Array;
  cellSize: 2 | 4;
  values: Float64Array;
  perCell: boolean;
  range: Range;
  colourMap: 'shell' | 'sequential' | 'diverging';
  hideCell: ((c: number) => boolean) | null;
  geometryOnly?: boolean;
};

function quantile(values: ArrayLike<number>, q: number): number {
  const sorted = Float64Array.from(values).filter(Number.isFinite).sort();
  return sorted.length ? sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))] : 0;
}

const lineCells = new WeakMap<Topology, Int32Array>();
function linesOf(topology: Topology): Int32Array {
  let cells = lineCells.get(topology);
  if (!cells) {
    cells = Int32Array.from([...topology.springs, ...topology.cables]);
    lineCells.set(topology, cells);
  }
  return cells;
}

const quadCells = new WeakMap<Topology, Int32Array>();
function quadsOf(topology: Topology): Int32Array {
  let cells = quadCells.get(topology);
  if (!cells) {
    cells = Int32Array.from(topology.cells);
    quadCells.set(topology, cells);
  }
  return cells;
}

const netValues = new WeakMap<Topology, ViewerField>();
function netField(topology: Topology): ViewerField {
  const cached = netValues.get(topology);
  if (cached) return cached;
  const springs = topology.springs.length / 2;
  const values = new Float64Array(springs + topology.cables.length / 2).fill(1);
  for (let k = 0; k < springs; k++) values[k] = topology.gridLine[k] ? 0.55 : 0.12;
  const field: ViewerField = { cells: linesOf(topology), cellSize: 2, values, perCell: true, range: new Range(0, 1), colourMap: 'sequential', hideCell: null, geometryOnly: true };
  netValues.set(topology, field);
  return field;
}

function lineField(topology: Topology, springValues: ArrayLike<number>): ViewerField {
  const cables = topology.cables;
  const max = quantile(springValues, 0.98);
  const min = quantile(springValues, 0.02);
  const values = new Float64Array(springValues.length + cables.length / 2).fill(max);
  values.set(springValues);
  return { cells: linesOf(topology), cellSize: 2, values, perCell: true, range: new Range(min, Math.max(max, min + 1e-9)), colourMap: 'sequential', hideCell: null };
}

export function viewerField(field: FieldId, topology: Topology, positions: ArrayLike<number>, fields: Fields | null): ViewerField {
  if (field === 'net' && topology.gridLine.length) return netField(topology);
  if (field === 'tension' || field === 'net' || !fields) return lineField(topology, fields?.springForce ?? memberLengths(positions, topology.springs));
  if (field === 'emg' || field === 'fr' || field === 'stress') {
    const raw = field === 'emg' ? fields.eMinusG : field === 'fr' ? fields.fRatio : fields.minStress;
    const values = Float64Array.from(raw, (v) => (Number.isFinite(v) ? v : 0));
    const interior = fields.interiorCell;
    const scale = field === 'stress' ? Math.max(...values.map(Math.abs), 1e-9) : 0.2;
    const range = field === 'stress' ? new Range(Math.min(0, ...values), scale) : new Range(-scale, scale);
    return { cells: quadsOf(topology), cellSize: 4, values, perCell: true, range, colourMap: field === 'stress' ? 'sequential' : 'diverging', hideCell: field === 'stress' ? null : (c) => !interior[c] };
  }
  const nodal = field === 'h' ? fields.meanCurvature : field === 'twist' ? fields.twist : fields.nodeResidual;
  const values = nodal.map((v) => (v === null || !Number.isFinite(v) ? Number.NaN : v));
  const missing = (c: number) => {
    for (let k = 0; k < 4; k++) if (!Number.isFinite(values[topology.cells[4 * c + k]])) return true;
    return false;
  };
  const clean = Float64Array.from(values, (v) => (Number.isFinite(v) ? v : 0));
  if (field === 'residual') {
    const max = Math.max(...clean, 1e-12);
    return { cells: quadsOf(topology), cellSize: 4, values: clean, perCell: false, range: new Range(0, max), colourMap: 'sequential', hideCell: null };
  }
  const range = field === 'twist' ? new Range(0, 1) : new Range(-0.2, 0.2);
  return { cells: quadsOf(topology), cellSize: 4, values: clean, perCell: false, range, colourMap: field === 'twist' ? 'sequential' : 'diverging', hideCell: missing };
}

type EngineModel = {
  nodes: Record<string, { id: number; x: number; y: number; z: number }>;
  elements: Record<string, { id: number; nodeI: number; nodeJ: number; sectionId: number }>;
  sections: Record<string, { id: number; a: number; iy: number; iz: number; j: number }>;
  supports: Record<string, { nodeId: number }>;
  loads: { type: string; data: Record<string, number> }[];
};

export function editorModel(input: EngineModel, label: string, loadCase = label) {
  const nodes = Object.values(input.nodes);
  const elements = Object.values(input.elements);
  const supports = Object.values(input.supports);
  return {
    m: '3d', nm: label, sv: 6, lx: 'zUpStrongAxis',
    sw: { resultsVersion: metadata.currentResultsVersion, resultsSchemaVersion: 1, analyses: [] },
    n: nodes.map((p) => [p.id, p.x, p.y, p.z]),
    mt: [[1, label, 200000, 0.3, 78.5]],
    sc: Object.values(input.sections).map((s) => [s.id, label, s.a, s.iz, { iy: s.iy, j: s.j }]),
    e: elements.map((e) => [e.id, 0, e.nodeI, e.nodeJ, 1, e.sectionId]),
    s: supports.map((s, i) => [i + 1, s.nodeId, 'pinned']),
    l: input.loads.map((l, i) => ({ type: 'nodal3d', data: { ...l.data, id: i + 1, caseId: 1 } })),
    lc: [{ id: 1, name: loadCase, type: 'dead' }],
    ni: [Math.max(0, ...nodes.map((p) => p.id)) + 1, 2, 2, elements.length + 1, supports.length + 1, input.loads.length + 1, 3, 1],
    _: { autoSolve: true, diagramType: 'axialColor' },
  };
}

export async function editorHash(model: string, label: string, loadCase: string): Promise<string> {
  const bytes = new TextEncoder().encode(JSON.stringify(editorModel(JSON.parse(model) as EngineModel, label, loadCase)));
  const stream = new Blob([bytes]).stream().pipeThrough(new CompressionStream('deflate-raw'));
  const compressed = new Uint8Array(await new Response(stream).arrayBuffer());
  let binary = '';
  for (let i = 0; i < compressed.length; i += 0x8000) binary += String.fromCharCode(...compressed.subarray(i, i + 0x8000));
  return '#data=2.' + btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
