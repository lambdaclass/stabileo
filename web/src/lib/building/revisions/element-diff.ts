import type { Construction, SectionLine } from '../../engine/architecture/architecture';
import type { Building, BuildingElement } from '../building';

/** What of an element a change is told by. */
export const TRAITS = ['mark', 'name', 'level', 'type', 'layers', 'section', 'material', 'place', 'height', 'opening', 'finish', 'area'] as const;
export type Trait = (typeof TRAITS)[number];
/** An element as it was when a revision was issued. */
export interface IssuedElement { uid: string; kind: string; mark: string; levelId: string; look: Partial<Record<Trait, string>> }
export interface ElementChange { uid: string; kind: string; mark: string; levelId: string; what: 'added' | 'removed' | 'changed'; traits: Trait[]; before?: IssuedElement; after?: IssuedElement }

const num = (v: number) => (Math.round(v * 1000) / 1000 || 0).toString();
const spot = (p: { x: number; y: number }) => `${num(p.x)},${num(p.y)}`;
const ring = (r: ReadonlyArray<{ x: number; y: number }>) => r.map(spot).join(' ');

function placeOf(e: BuildingElement): string {
  const p = e.piece;
  if (e.opening) return (e.box ?? []).map(num).join(',');
  if (e.room) return '';
  if (e.line) return `${spot(e.line.a)} ${spot(e.line.b)}`;
  if (p?.outline) return [p.outline.points, ...p.outline.holes].map(ring).join('/');
  if (p?.way) return ring(p.way.path);
  if (p?.nodes) return p.nodes.map((n) => n.map(num).join(',')).join(' ');
  const own = e.floor ?? e.roof;
  if (own) return [own.outline, ...((e.floor?.holes) ?? [])].map(ring).join('/');
  return (e.box ?? []).map(num).join(',');
}

/** What the element is drawn and described by, in the project's own figures (m), whatever units are on screen. */
export function lookOf(e: BuildingElement, constructions: readonly Construction[]): IssuedElement['look'] {
  const p = e.piece, own = e.wall ?? e.floor ?? e.roof, c = own && constructions.find((x) => x.id === own.constructionId);
  const section = e.opening ? '' : p?.section ?? (p?.way ? `${num(p.way.width)}×${num(p.way.waist)}` : e.line ? num(e.line.thickness) : p?.thickness ? num(p.thickness) : '');
  const look: Partial<Record<Trait, string>> = {
    mark: e.mark, level: e.levelId, name: e.room ? [e.room.number, e.room.name].filter(Boolean).join(' ') : '', type: e.room ? '' : e.typeName ?? '', section,
    layers: c ? c.layers.map((l) => `${l.name} ${num(l.thickness)}`).join(' + ') : '',
    material: e.material ?? '', place: placeOf(e), height: !e.opening && !e.room && e.box ? `${num(e.box[2])}…${num(e.box[5])}` : '',
    opening: (e.openings ?? []).map((o) => [o.s0, o.s1, o.z0, o.z1].map(num).join(',')).join(' ') + (e.swing ? `${e.swing.side}${e.swing.hand}` : '') + (e.roof ? e.roof.slopes.map(num).join(',') : ''),
    finish: e.room?.finishes ? [e.room.finishes.floor, e.room.finishes.walls, e.room.finishes.ceiling].map((x) => x ?? '').join('/') : '',
    area: e.room && e.area !== undefined ? num(Math.round(e.area * 100) / 100) : '',
  };
  return Object.fromEntries(Object.entries(look).filter(([, v]) => v)) as IssuedElement['look'];
}

/** The building and its section lines, element by element, as an issue keeps them. */
export function looksOf(b: Building, constructions: readonly Construction[], sections: readonly SectionLine[]): IssuedElement[] {
  return [
    ...b.elements.map((e) => ({ uid: e.uid, kind: e.kind, mark: e.mark, levelId: e.levelId, look: lookOf(e, constructions) })),
    ...sections.map((s) => ({ uid: s.id, kind: 'section', mark: s.name, levelId: '', look: { mark: s.name, place: `${spot(s.a)} ${spot(s.b)}` } })),
  ];
}

export function diffElements(before: readonly IssuedElement[], after: readonly IssuedElement[]): ElementChange[] {
  const was = new Map(before.map((e) => [e.uid, e])), is = new Set(after.map((e) => e.uid));
  const told = (e: IssuedElement) => ({ uid: e.uid, kind: e.kind, mark: e.mark, levelId: e.levelId });
  return [
    ...after.flatMap((e): ElementChange[] => {
      const o = was.get(e.uid);
      if (!o) return [{ ...told(e), what: 'added', traits: [], after: e }];
      const traits = TRAITS.filter((t) => (o.look[t] ?? '') !== (e.look[t] ?? ''));
      return traits.length || o.kind !== e.kind ? [{ ...told(e), what: 'changed', traits, before: o, after: e }] : [];
    }),
    ...before.filter((e) => !is.has(e.uid)).map((e): ElementChange => ({ ...told(e), what: 'removed', traits: [], before: e })),
  ];
}

export interface ChangeGroup { what: ElementChange['what']; kind: string; levelId: string; traits: Trait[]; changes: ElementChange[] }
/** Changes alike told together: of one kind, on one level, in the same things. */
export function groupChanges(changes: readonly ElementChange[]): ChangeGroup[] {
  const by = new Map<string, ChangeGroup>();
  for (const c of changes) {
    const k = [c.what, c.kind, c.levelId, c.traits.join()].join('|'), g = by.get(k);
    if (g) g.changes.push(c); else by.set(k, { what: c.what, kind: c.kind, levelId: c.levelId, traits: c.traits, changes: [c] });
  }
  return [...by.values()];
}
