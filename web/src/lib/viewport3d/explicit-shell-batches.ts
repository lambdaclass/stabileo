import * as THREE from 'three';
import { makeFaceMaterial, SHELL_EDGE_COLOR, shellColorForMaterial } from '../three/create-shell-mesh';
import { COLORS, disposeObject } from '../three/selection-helpers';

type Point = { x: number; y: number; z: number };
type Mode = 'wireframe' | 'solid';
export interface DisplayCell {
  key: string;
  nodes: readonly number[];
  points: Point[];
  materialId: number;
  faceColor?: number;
}

/** A uniform face needs only corner triangles on a convex, flat cell.
 * Keep each principal plane separate so transparent floors can be depth sorted. */
export function cellPlane(points: Point[]): string | null {
  if (points.length !== 3 && points.length !== 4) return null;
  if (!points.every(p => Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.z))) return null;
  const axis = (['z', 'y', 'x'] as const).find(k => points.every(p => p[k] === points[0]![k]));
  if (!axis) return null;
  const u = axis === 'x' ? 'y' : 'x';
  const v = axis === 'z' ? 'y' : 'z';
  let sign = 0;
  for (let i = 0; i < points.length; i++) {
    const a = points[i]!, b = points[(i + 1) % points.length]!, c = points[(i + 2) % points.length]!;
    const turn = (b[u] - a[u]) * (c[v] - b[v]) - (b[v] - a[v]) * (c[u] - b[u]);
    if (!Number.isFinite(turn) || turn === 0 || (sign && Math.sign(turn) !== sign)) return null;
    sign = Math.sign(turn);
  }
  return axis + points[0]![axis];
}

function coloredGeometry(positions: number[], hex: number) {
  const geometry = new THREE.BufferGeometry();
  const position = new THREE.Float32BufferAttribute(positions, 3).setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('position', position);
  const colors = new THREE.BufferAttribute(new Float32Array(positions.length), 3);
  const color = new THREE.Color(hex);
  for (let i = 0; i < colors.count; i++) colors.setXYZ(i, color.r, color.g, color.b);
  colors.setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('color', colors);
  return { geometry, position, colors };
}

/** The face mesh has independent triangles. Views into the packed attributes let Three.js
 * compute exactly the same normals for a contiguous run without copying any vertices. */
function updateNormalRange(geometry: THREE.BufferGeometry, first: number, end: number) {
  const positions = geometry.getAttribute('position') as THREE.BufferAttribute;
  const normals = geometry.getAttribute('normal') as THREE.BufferAttribute;
  const start = first * 3, stop = end * 3;
  if (first === 0 && end === positions.count) {
    geometry.computeVertexNormals();
  } else {
    const span = new THREE.BufferGeometry();
    span.setAttribute('position', new THREE.BufferAttribute(positions.array.subarray(start, stop), 3));
    span.setAttribute('normal', new THREE.BufferAttribute(normals.array.subarray(start, stop), 3));
    span.computeVertexNormals();
    normals.needsUpdate = true;
  }
  normals.addUpdateRange(start, stop - start);
}

const quadCorners = [0, 1, 2, 0, 2, 3];
const triCorners = [0, 1, 2];

function buildBatch(cells: DisplayCell[], mode: Mode) {
  const facePositions: number[] = [], linePositions: number[] = [], faceKeys: string[] = [];
  const edgeIndices = new Map<string, number>();
  const edgeOwners: string[][] = [];
  const ranges = new Map<string, { start: number; count: number; edges: number[] }>();
  for (const cell of cells) {
    const start = facePositions.length / 3;
    const corners = cell.nodes.length === 4 ? quadCorners : triCorners;
    for (const index of corners) {
      const p = cell.points[index]!;
      facePositions.push(p.x, p.y, p.z);
    }
    for (let i = 0; i < corners.length; i += 3) faceKeys.push(cell.key);

    const edges: number[] = [];
    for (let i = 0; i < cell.nodes.length; i++) {
      const j = (i + 1) % cell.nodes.length;
      const a = cell.nodes[i]!, b = cell.nodes[j]!;
      const key = a < b ? a + ',' + b : b + ',' + a;
      let edge = edgeIndices.get(key);
      if (edge === undefined) {
        edge = edgeOwners.length;
        edgeIndices.set(key, edge);
        edgeOwners.push([]);
        const p = cell.points[i]!, q = cell.points[j]!;
        linePositions.push(p.x, p.y, p.z, q.x, q.y, q.z);
      }
      edgeOwners[edge]!.push(cell.key);
      edges.push(edge);
    }
    ranges.set(cell.key, { start, count: corners.length, edges });
  }

  const base = cells[0]!.faceColor ?? shellColorForMaterial(cells[0]!.materialId);
  const faces = coloredGeometry(facePositions, base);
  faces.geometry.computeVertexNormals();
  // The theme is already in each vertex. Keep the material multiplier neutral.
  const material = makeFaceMaterial(base, mode);
  material.color.setRGB(1, 1, 1);
  material.vertexColors = true;
  const face = new THREE.Mesh(faces.geometry, material);
  face.userData = { type: 'shellMember', faceKeys, noBatch: true };
  const edges = coloredGeometry(linePositions, SHELL_EDGE_COLOR);
  const lines = new THREE.LineSegments(edges.geometry, new THREE.LineBasicMaterial({ vertexColors: true }));
  // The general ShellBatch must not copy these buffers again after edits.
  lines.userData.noBatch = true;
  lines.raycast = () => {};
  const group = new THREE.Group();
  group.add(face, lines);

  const tints = new Map<string, number>();
  const color = new THREE.Color();
  function paint(attribute: THREE.BufferAttribute, start: number, count: number, hex: number) {
    color.setHex(hex);
    for (let i = start; i < start + count; i++) attribute.setXYZ(i, color.r, color.g, color.b);
    attribute.addUpdateRange(start * attribute.itemSize, count * attribute.itemSize);
    attribute.needsUpdate = true;
  }
  function tint(key: string, value?: number) {
    if (tints.get(key) === value) return;
    if (value === undefined) tints.delete(key);
    else tints.set(key, value);
    const range = ranges.get(key)!;
    paint(faces.colors, range.start, range.count, value ?? base);
    for (const edge of range.edges) {
      let edgeColor = SHELL_EDGE_COLOR;
      for (const owner of edgeOwners[edge]!) {
        edgeColor = tints.get(owner) ?? edgeColor;
        if (edgeColor === COLORS.elementHovered) break;
      }
      paint(edges.colors, edge * 2, 2, edgeColor);
    }
  }
  const previous = snapshot(cells);
  function updateGeometry(next: DisplayCell[]): boolean {
    const changes = changedCells(previous, next);
    if (!changes) return false;
    if (!changes.length) return true;

    for (const { cell, offset } of changes) {
      const range = ranges.get(cell.key)!;
      const corners = cell.nodes.length === 4 ? quadCorners : triCorners;
      for (let i = 0; i < corners.length; i++) {
        const p = cell.points[corners[i]!]!;
        faces.position.setXYZ(range.start + i, p.x, p.y, p.z);
      }
      faces.position.addUpdateRange(range.start * 3, corners.length * 3);
      for (let i = 0; i < cell.nodes.length; i++) {
        const p = cell.points[i]!;
        const at = offset + 4 * i;
        previous.corners[at + 1] = p.x;
        previous.corners[at + 2] = p.y;
        previous.corners[at + 3] = p.z;
        // The first cell wrote this segment in its own corner order at construction.
        const edge = range.edges[i]!;
        if (edgeOwners[edge]![0] !== cell.key) continue;
        const q = cell.points[(i + 1) % cell.nodes.length]!;
        edges.position.setXYZ(edge * 2, p.x, p.y, p.z);
        edges.position.setXYZ(edge * 2 + 1, q.x, q.y, q.z);
        edges.position.addUpdateRange(edge * 6, 6);
      }
    }
    faces.position.needsUpdate = true;
    edges.position.needsUpdate = true;
    // Changes follow buffer order. A single span also bounds upload calls for scattered edits.
    const first = ranges.get(changes[0]!.cell.key)!;
    const last = ranges.get(changes[changes.length - 1]!.cell.key)!;
    updateNormalRange(faces.geometry, first.start, last.start + last.count);
    for (const geometry of [faces.geometry, edges.geometry]) {
      geometry.boundingBox = null;
      geometry.boundingSphere = null;
    }
    return true;
  }
  return { group, tint, updateGeometry, cellKeys: previous.keys };
}

// Keep an exact snapshot: node IDs determine shared edges, and coordinates can
// change independently of IDs. Compare numerically so a cache hit allocates no signature.
function snapshot(cells: DisplayCell[]) {
  // Each cell stores its corner count followed by (node ID, x, y, z) for each corner.
  const corners = new Float64Array(cells.reduce((n, cell) => n + 1 + 4 * cell.nodes.length, 0));
  let offset = 0;
  for (const cell of cells) {
    corners[offset++] = cell.nodes.length;
    for (let i = 0; i < cell.nodes.length; i++) {
      const p = cell.points[i]!;
      corners[offset++] = cell.nodes[i]!;
      corners[offset++] = p.x;
      corners[offset++] = p.y;
      corners[offset++] = p.z;
    }
  }
  return { keys: cells.map(cell => cell.key), corners };
}

/** A topology change needs a new batch. Discover it before touching the live buffers. */
function changedCells(previous: ReturnType<typeof snapshot>, cells: DisplayCell[]) {
  if (previous.keys.length !== cells.length) return null;
  const changes: { cell: DisplayCell; offset: number }[] = [];
  const corners = previous.corners;
  let offset = 0;
  for (let i = 0; i < cells.length; i++) {
    const cell = cells[i]!;
    if (previous.keys[i] !== cell.key || corners[offset++] !== cell.nodes.length) return null;
    const start = offset;
    let moved = false;
    for (let j = 0; j < cell.nodes.length; j++) {
      if (corners[offset] !== cell.nodes[j]) return null;
      const p = cell.points[j]!;
      moved ||= corners[offset + 1] !== p.x || corners[offset + 2] !== p.y || corners[offset + 3] !== p.z;
      offset += 4;
    }
    if (moved) changes.push({ cell, offset: start });
  }
  return changes;
}

export class ExplicitShellBatches {
  private batches = new Map<string, ReturnType<typeof buildBatch> & { mode: Mode }>();
  private byCell = new Map<string, ReturnType<typeof buildBatch>>();
  private selected = new Set<string>();
  private hovered?: string;

  sync(parent: THREE.Group, buckets: Map<string, DisplayCell[]>, mode: Mode) {
    let membershipChanged = false;
    for (const [key, batch] of this.batches) {
      if (buckets.has(key)) continue;
      batch.group.removeFromParent();
      disposeObject(batch.group);
      this.batches.delete(key);
      membershipChanged = true;
    }
    for (const [key, cells] of buckets) {
      let batch = this.batches.get(key);
      if (!batch || batch.group.parent !== parent || batch.mode !== mode || !batch.updateGeometry(cells)) {
        if (batch) {
          batch.group.removeFromParent();
          disposeObject(batch.group);
        }
        batch = { ...buildBatch(cells, mode), mode };
        parent.add(batch.group);
        this.batches.set(key, batch);
        membershipChanged = true;
        for (const cell of cells) batch.tint(cell.key, this.color(cell.key));
      }
    }
    if (membershipChanged) {
      this.byCell.clear();
      for (const batch of this.batches.values()) {
        for (const key of batch.cellKeys) this.byCell.set(key, batch);
      }
    }
    if (this.hovered && !this.byCell.has(this.hovered)) this.hovered = undefined;
  }

  get size() { return this.byCell.size; }

  has(key: string) { return this.byCell.has(key); }

  private color(key: string) {
    if (key === this.hovered) return COLORS.elementHovered;
    return this.selected.has(key) ? COLORS.elementSelected : undefined;
  }

  selection(keys: ReadonlySet<string>) {
    const previous = this.selected;
    this.selected = new Set(keys);
    for (const key of previous) if (!keys.has(key)) this.byCell.get(key)?.tint(key, this.color(key));
    for (const key of keys) if (!previous.has(key)) this.byCell.get(key)?.tint(key, this.color(key));
  }

  hover(key?: string) {
    const previous = this.hovered;
    this.hovered = key && this.byCell.has(key) ? key : undefined;
    if (previous) this.byCell.get(previous)?.tint(previous, this.color(previous));
    if (this.hovered) this.byCell.get(this.hovered)?.tint(this.hovered, COLORS.elementHovered);
  }
}
