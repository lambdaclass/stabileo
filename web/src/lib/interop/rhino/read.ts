import { CONCRETE } from '../../data/non-metal-grades';
import { validCells } from '../../model/edit/mesh-apply';
import { meshRhinoPanels } from './panels';
import { meshPoints, panelShells, type XPanel } from '../panels';
import { mitc4Distorted } from '../../model/physical/plate';
import { HOT_ROLLED } from '../../data/structural-grades';
import type { ReadOutcome } from '../apply';
import { ALL_FIXED, PINNED, emptyExchange, type XCaseType, type XMember } from '../exchange';
import { vec3 } from '../sanitize';
import { checkExchange } from '../exchange-check';
import { buildFrame, type RawLine, type RawPoint } from '../frame-builder';
import { countsOf, Findings } from '../report';
import { catalogueProfile, catalogueSection } from '../sections';
import type { Drawing, Item } from './decode';

export interface LayerChoice {
  layer: string;
  count: number;
  surface: boolean;
  thickness?: string;
  profile?: string;
  material?: string;
  ignore: boolean;
  tagged: boolean;
}

export interface LayerMapping {
  rows: LayerChoice[];
  meshSize?: number;
  resolve: (rows: LayerChoice[], meshSize?: number) => ReadOutcome;
}

// One Rhino layer may hold both beam axes and concrete faces.
const layerKey = (layer: string, surface = false) => (surface ? 'surface:' : 'bar:') + layer;

function missingProperties(items: Item[]): LayerChoice[] {
  const layers = new Map<string, LayerChoice>();
  for (const { layer, points, tags, surface = false } of items) {
    if (points.length === 1) continue;
    const key = layerKey(layer, surface);
    const row: LayerChoice = layers.get(key) ?? { layer, surface, count: 0, ignore: false, tagged: false };
    row.count += surface ? 1 : points.length - 1;
    if (surface && !tags.thicknessm) row.thickness = '';
    if (!surface && !tags.profile) row.profile = '';
    if (!tags.material) row.material = '';
    if (Object.keys(tags).length) row.tagged = true;
    layers.set(key, row);
  }
  return [...layers.values()].filter(r => r.thickness !== undefined || r.profile !== undefined || r.material !== undefined);
}

const CASE_TYPES: XCaseType[] = ['D', 'L', 'Lr', 'S', 'W', 'E', 'T', 'R'];

/** Axes and concrete mid-surfaces in metres. Nodal loads are global kN, roll is in degrees. */
export function readDrawing(drawing: Drawing, file: string, choices?: LayerChoice[], meshSize?: number): ReadOutcome {
  const x = emptyExchange(file.replace(/\.3dm$/i, ''));
  x.source = { format: 'rhino', file, units: drawing.units, upAxis: 'Z' };
  const f = new Findings();
  f.list.push(...drawing.findings);
  const outcome = (): ReadOutcome => ({ model: x, report: { format: 'rhino', findings: f.list, counts: countsOf(x) } });
  if (f.blocked) return outcome();
  if (!choices) {
    const rows = missingProperties(drawing.items);
    const surfaces = drawing.items.some(item => item.surface);
    if (rows.length || surfaces) {
      f.blocking('rhino.layers');
      return { ...outcome(), mapping: {
        rows, meshSize: surfaces ? 0.5 : undefined,
        resolve: (values, size) => readDrawing(drawing, file, values, size),
      } };
    }
  }
  const layers = new Map(choices?.map(row => [layerKey(row.layer, row.surface), row]));
  for (const row of layers.values()) if (row.ignore && !row.tagged) f.skipped('interop.f.notSupported', { what: row.layer });
  const lines: (RawLine & Pick<XMember, 'name' | 'section' | 'material' | 'kind' | 'roll'>)[] = [];
  const points: (RawPoint & Pick<Item, 'tags' | 'layer'>)[] = [];
  const panels: XPanel[] = [];
  const sections = new Set<string>(), materials = new Set<string>();
  for (const { id, layer, points: vertices, tags, surface, holes } of drawing.items) {
    if (vertices.length === 1) {
      points.push({ id, layer, tags, at: vertices[0]! });
      continue;
    }
    const row = layers.get(layerKey(layer, surface));
    if (row?.ignore && !row.tagged && !Object.keys(tags).length) continue;
    const material = (tags.material ?? row?.material ?? '').trim().toUpperCase();
    const where = layer + ' / ' + id;
    if (surface) {
      const grades = CONCRETE.filter(g => g.designation.toUpperCase() === material || g.id.toUpperCase() === material);
      const grade = grades.length === 1 ? grades[0] : undefined;
      const value = (tags.thicknessm ?? row?.thickness ?? '').trim();
      const thickness = /^(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(value) ? Number(value) : NaN;
      if (!grade) f.on('blocking', 'rhino.material', 'shell', where, { name: material });
      if (!Number.isFinite(thickness) || thickness <= 0 || thickness > 1e7) {
        f.on('blocking', 'interop.malformed', 'shell', where, { what: 'stabileo.thicknessM' });
        continue;
      }
      if (!grade) continue;
      if (!materials.has(grade.id)) {
        materials.add(grade.id);
        const { id, designation: name, e, nu, rho, fck } = grade;
        x.materials.push({ id, gradeId: id, name, kind: 'concrete', e, nu, rho, fy: fck, fc: fck });
      }
      panels.push({ id, outline: vertices, openings: holes, thickness, material: grade.id });
      continue;
    }
    const profile = tags.profile ?? row?.profile ?? '';
    const p = catalogueProfile(profile);
    const grades = HOT_ROLLED.filter(g => g.designation.toUpperCase() === material || g.id.toUpperCase() === material);
    const grade = grades.length === 1 ? grades[0] : undefined;
    if (!p) f.on('blocking', 'rhino.profile', 'member', where, { name: profile });
    if (!grade) f.on('blocking', 'rhino.material', 'member', where, { name: material });
    if (!p || !grade) continue;
    const kind = tags.kind ?? 'frame';
    const roll = Number(tags.roll ?? 0);
    if ((kind !== 'frame' && kind !== 'truss') || !Number.isFinite(roll) || Math.abs(roll) > 360) {
      f.on('blocking', 'rhino.metadata', 'member', where);
      continue;
    }
    if (!sections.has(p.name)) {
      sections.add(p.name);
      x.sections.push(catalogueSection(p.name, p));
    }
    if (!materials.has(grade.id)) {
      materials.add(grade.id);
      const { id, designation: name, e, nu, rho, fy, fu } = grade;
      x.materials.push({ id, gradeId: id, name, kind: 'steel', e, nu, rho, fy, fu });
    }
    for (let k = 1; k < vertices.length; k++) {
      lines.push({ id: vertices.length === 2 ? id : id + '@' + k, name: layer, section: p.name, material: grade.id,
        kind, roll, start: vertices[k - 1]!, end: vertices[k]! });
    }
  }
  if (!lines.length && !panels.length) f.blocking('rhino.noMembers');
  if (f.blocked) return outcome();

  // A point on a span is an explicit joint. Do not join two lines just because they cross.
  const meshes = panels.length ? meshRhinoPanels(panels, lines, points, meshSize ?? NaN) : [];
  if (!meshes || meshes.some(m => m.points.some(p => !vec3(p)))) {
    f.blocking('rhino.mesh');
    return outcome();
  }
  // Keep the original micron-based node ids and zero-based cell ids for linked 3DM files.
  const meshNodes = meshPoints(meshes, p => 'mesh:' + p.map(x => Math.round(x * 1e6)).join(','));
  const frame = buildFrame(lines, [...points, ...meshNodes], 1e-6, 40000);
  const byId = new Map(frame.nodes.map(n => [n.id, n]));
  const used = new Set<string>(), edges = new Set<string>(), faces = new Set<string>();
  const shells = panelShells(meshes, frame.nodeAt);
  for (const { panel, cells } of meshes) {
    const list = shells.get(panel.id);
    // A dropped or collapsed cell would change the area and shift subsequent linked ids.
    if (!list || list.length !== cells.length) {
      f.on('blocking', 'rhino.mesh', 'shell', panel.id);
      return outcome();
    }
    for (const [k, shell] of list.entries()) {
      const id = panel.id + '/' + k;
      const corners = shell.nodes.map(node => byId.get(node)!);
      const valid = validCells(corners.map((_, i) => i), i => corners[i]!);
      if (valid.length !== 1 || mitc4Distorted(corners.map(n => [n.x, n.y, n.z]))) {
        f.on('blocking', 'rhino.mesh', 'shell', id);
        return outcome();
      }
      const key = [...shell.nodes].sort().join('|');
      if (faces.has(key)) f.on('blocking', 'rhino.overlap', 'shell', id);
      faces.add(key);
      for (const node of shell.nodes) used.add(node);
      x.shells.push({ ...shell, id });
    }
  }
  for (const line of lines) {
    const pieces = frame.pieces.get(line.id)!;
    if (!pieces.length) f.on('blocking', 'rhino.geometry', 'member', line.id);
    for (const { id, i, j } of pieces) {
      const edge = i < j ? i + '/' + j : j + '/' + i;
      if (edges.has(edge)) f.on('blocking', 'rhino.duplicate', 'member', line.id);
      edges.add(edge);
      used.add(i); used.add(j);
      x.members.push({ id, i, j, section: line.section, material: line.material, kind: line.kind, name: line.name, roll: line.roll });
    }
  }
  x.nodes = frame.nodes.filter(n => used.has(n.id));
  const supports = new Set<string>(), cases = new Set<string>();
  for (const p of points) {
    const node = frame.nodeAt(p.at)!;
    const { support, case: lc, kn } = p.tags;
    if (!used.has(node)) {
      f.on(Object.keys(p.tags).length ? 'blocking' : 'skipped', 'rhino.disconnected', 'node', p.layer + ' / ' + p.id);
      continue;
    }
    if (support) {
      if (supports.has(node) || (support !== 'fixed' && support !== 'pinned')) {
        f.on('blocking', 'rhino.metadata', 'node', p.id);
      } else {
        supports.add(node);
        x.supports.push({ node, fixed: { ...(support === 'fixed' ? ALL_FIXED : PINNED) } });
      }
    }
    if (!lc && !kn) continue;
    let force;
    try { force = vec3(JSON.parse(kn ?? '')); } catch { /* reported below */ }
    if (!lc || !force) {
      f.on('blocking', 'rhino.metadata', 'load', p.id);
      continue;
    }
    const id = 'case:' + lc;
    if (!cases.has(id)) {
      cases.add(id);
      x.loadCases.push({ id, name: lc, type: CASE_TYPES.find(t => t === lc) ?? 'other' });
    }
    x.loads.push({ kind: 'nodal', case: id, node, f: force, m: [0, 0, 0] });
  }
  if (!x.supports.length) {
    x.source.supports = 'absent';
    f.skipped('rhino.noSupports');
  }
  // Never let the general repair pass silently change a structural assignment.
  for (const problem of checkExchange(x)) f.on('blocking', 'interop.malformed', 'row', problem.at, { what: problem.code });
  return outcome();
}

export async function readRhino(bytes: Uint8Array, name: string): Promise<ReadOutcome> {
  const worker = new Worker(new URL('./reader.worker.ts', import.meta.url), { type: 'module' });
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const drawing = await new Promise<Drawing | null>((resolve) => {
      timer = setTimeout(() => resolve(null), 30000);
      worker.onmessage = e => resolve(e.data);
      worker.onerror = worker.onmessageerror = () => resolve(null);
      worker.postMessage(bytes, [bytes.buffer]);
    });
    if (!drawing) throw new Error('3DM');
    return readDrawing(drawing, name);
  } finally {
    clearTimeout(timer);
    worker.terminate();
  }
}
