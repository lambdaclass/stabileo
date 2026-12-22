import type rhino3dm from 'rhino3dm';
import { vec3 } from '../sanitize';
import type { Vec3 } from '../exchange';
import { Findings, type Finding } from '../report';

type Rhino = Awaited<ReturnType<typeof rhino3dm>>;
type Tags = Partial<Record<'profile' | 'material' | 'kind' | 'roll' | 'support' | 'case' | 'kn', string>>;
export interface Item {
  id: string;
  layer: string;
  points: Vec3[];
  tags: Tags;
}
export interface Drawing { units: string; items: Item[]; findings: Finding[] }

const BAR = ['profile', 'material', 'kind', 'roll'];
const POINT = ['support', 'case', 'kn'];

/** RhinoCommon stores User Text either on the attributes or on the geometry. */
function tagsOf(pairs: unknown[], point: boolean): Tags | null {
  const tags: Tags = {};
  for (const pair of pairs) {
    if (!Array.isArray(pair) || !/^stabileo\./i.test(pair[0])) continue;
    const key = pair[0].slice(9).toLowerCase() as keyof Tags;
    const value = pair[1].trim();
    if (!(point ? POINT : BAR).includes(key) || !value || (tags[key] && tags[key] !== value)) return null;
    tags[key] = value;
  }
  return tags;
}

// Bound work before enumerating vertices or searching for nodes along the members.
const MAX_ITEMS = 20000;
export function decode3dm(r: Rhino, bytes: Uint8Array): Drawing {
  const f = new Findings();
  const items: Item[] = [];
  const doc = r.File3dm.fromByteArray(bytes);
  if (!doc) throw new Error('Invalid 3DM');
  const u = r.UnitSystem;
  const scale = new Map([
    [u.Millimeters, ['mm', 0.001] as const], [u.Centimeters, ['cm', 0.01] as const],
    [u.Meters, ['m', 1] as const], [u.Inches, ['in', 0.0254] as const], [u.Feet, ['ft', 0.3048] as const],
  ]).get(doc.settings().modelUnitSystem);
  if (!scale) {
    f.blocking('rhino.units');
    return { units: '', items, findings: f.list };
  }
  const [units, factor] = scale;
  const point = (p: number[]) => p.map(v => v * factor) as Vec3;
  const objects = doc.objects(), layers = doc.layers();
  // A sublayer can be visible on its own while an ancestor hides it.
  function visible(layer: ReturnType<typeof layers.findIndex>): boolean {
    const seen = new Set<string>();
    while (layer) {
      if (!layer.visible || seen.has(layer.id)) return false;
      seen.add(layer.id);
      layer = layers.findId(layer.parentLayerId);
    }
    return true;
  }
  let remaining = MAX_ITEMS;
  if (objects.count > MAX_ITEMS) throw new Error('3DM > ' + MAX_ITEMS);
  for (let i = 0; i < objects.count; i++) {
    const o = objects.get(i), a = o.attributes(), g = o.geometry();
    // Definition geometry is in block coordinates. Never install it at the origin.
    if (a.isInstanceDefinitionObject || a.activeSpace !== r.ActiveSpace.ModelSpace) continue;
    const layer = layers.findIndex(a.layerIndex);
    const name = layer?.fullPath || layer?.name || String(a.layerIndex);
    const tags = tagsOf([...a.getUserStrings(), ...g.getUserStrings()], g instanceof r.Point);
    const where = name + ' / ' + (a.name || a.id);
    if (!tags) {
      f.on('blocking', 'rhino.metadata', 'row', where);
      continue;
    }
    if (!a.visible || !visible(layer) || !(g instanceof r.LineCurve || g instanceof r.PolylineCurve || g instanceof r.Point)) {
      f.on(Object.keys(tags).length ? 'blocking' : 'skipped', 'rhino.unsupported', 'row', where);
      continue;
    }
    const count = g instanceof r.Point ? 1 : g instanceof r.LineCurve ? 2 : g.pointCount;
    remaining -= Math.max(1, count - 1);
    if (remaining < 0) throw new Error('3DM > ' + MAX_ITEMS);
    const points = g instanceof r.Point ? [point(g.location)] : g instanceof r.LineCurve
      ? [point(g.pointAtStart), point(g.pointAtEnd)]
      : Array.from({ length: count }, (_, k) => point(g.point(k)));
    if (!g.isValid || points.some(p => !vec3(p))) {
      f.on('blocking', 'interop.malformed', 'row', where, { what: '3DM · XYZ' });
      continue;
    }
    items.push({ id: a.id, layer: name, points, tags });
  }
  return { units, items, findings: f.list };
}
