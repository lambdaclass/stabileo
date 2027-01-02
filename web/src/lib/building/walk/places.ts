import type { SetSheet } from '../../sheets/sheet-set';
import type { Alignment, DrawingSpot, Mark, PageSpot, PlanVersion, Pt, SitePlan, Spot } from './types';

/** A page to walk the site with. Its points are measured from its upper left, both ways in widths of the page. */
export interface Place {
  /** The page as a mark names it; none for a level drawn as it is now. */
  page?: Omit<PageSpot, 'x' | 'y'>;
  /** Height over width. */
  ratio: number;
  toDrawing(p: Pt): DrawingSpot | null;
  fromDrawing(d: DrawingSpot): Pt | null;
}

/** The turn, growth and shift that take two points of the page to two of the building, whose heights grow the other way. */
function similarity(al: Alignment): { ca: number; sa: number; page: Pt; building: Pt } | null {
  const [p, q] = al.page, [a, b] = al.building, px = q.x - p.x, py = -(q.y - p.y), L = px * px + py * py, bx = b.x - a.x, by = b.y - a.y;
  if (L < 1e-8 || bx * bx + by * by < 1e-4) return null;
  return { ca: (bx * px + by * py) / L, sa: (by * px - bx * py) / L, page: p, building: a };
}
export function pageToBuilding(al: Alignment, p: Pt): Pt | null {
  const s = similarity(al);
  if (!s) return null;
  const x = p.x - s.page.x, y = -(p.y - s.page.y);
  return { x: s.building.x + s.ca * x - s.sa * y, y: s.building.y + s.sa * x + s.ca * y };
}
export function buildingToPage(al: Alignment, p: Pt): Pt | null {
  const s = similarity(al);
  if (!s) return null;
  const k = s.ca * s.ca + s.sa * s.sa, x = p.x - s.building.x, y = p.y - s.building.y;
  return { x: s.page.x + (s.ca * x + s.sa * y) / k, y: s.page.y - (-s.sa * x + s.ca * y) / k };
}
/** Metres across the page, by its two points. */
export const widthInMetres = (al: Alignment): number => Math.hypot(al.building[1].x - al.building[0].x, al.building[1].y - al.building[0].y) / Math.hypot(al.page[1].x - al.page[0].x, al.page[1].y - al.page[0].y);

const planKey = (levelId: string) => `plan:${levelId}`;
export function planPlace(planId: string, v: PlanVersion): Place {
  const al = v.align;
  return {
    page: { on: 'plan', id: planId, version: v.id }, ratio: v.height / v.width,
    toDrawing: (p) => { const q = al && pageToBuilding(al, p); return q ? { key: planKey(al.levelId), ...q } : null; },
    fromDrawing: (d) => (al && d.key === planKey(al.levelId) ? buildingToPage(al, d) : null),
  };
}

const MM = 1000;
/** A sheet of the building's own: what is drawn on it knows which drawing it is and at what scale. */
export function sheetPlace(s: Pick<SetSheet, 'number' | 'width' | 'height' | 'views'>, version?: string): Place {
  const inside = (p: Pt, b: { x: number; y: number; w: number; h: number }) => p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h;
  return {
    ...(version ? { page: { on: 'sheet' as const, id: s.number, version } } : {}), ratio: s.height / s.width,
    toDrawing: (p) => {
      const q = { x: p.x * s.width, y: s.height - p.y * s.width }, v = s.views?.find((x) => inside(q, x.box));
      return v ? { key: v.key, x: (v.from.x + (q.x - v.at.x) * v.scale) / MM, y: (v.from.y + (q.y - v.at.y) * v.scale) / MM } : null;
    },
    fromDrawing: (d) => {
      const v = s.views?.find((x) => x.key === d.key);
      return v ? { x: (v.at.x + (d.x * MM - v.from.x) / v.scale) / s.width, y: (s.height - v.at.y - (d.y * MM - v.from.y) / v.scale) / s.width } : null;
    },
  };
}

export const spotAt = (place: Place, p: Pt): Spot => { const drawing = place.toDrawing(p); return { ...(place.page ? { page: { ...place.page, ...p } } : {}), ...(drawing ? { drawing } : {}) }; };

/** Where the mark is in the building's own drawings. A drawing lined up with the building after it was marked counts from then on. */
export function drawingOf(spot: Spot, plans: readonly SitePlan[]): DrawingSpot | null {
  const g = spot.page;
  if (g?.on === 'plan') { const v = plans.find((x) => x.id === g.id)?.versions.find((x) => x.id === g.version); return v ? planPlace(g.id, v).toDrawing(g) : spot.drawing ?? null; }
  return spot.drawing ?? null;
}

/**
 * Where a mark falls on a page. `held` when it is the same page, or when both are tied to the
 * building; on another version of the same page with neither tied, it is the same spot of the paper.
 */
export function onPlace(spot: Spot, place: Place, plans: readonly SitePlan[]): { at: Pt; held: boolean } | null {
  const g = spot.page, mine = place.page && g && g.on === place.page.on && g.id === place.page.id;
  if (mine && g.version === place.page!.version) return { at: { x: g.x, y: g.y }, held: true };
  const d = drawingOf(spot, plans), at = d && place.fromDrawing(d);
  if (at) return at.x >= 0 && at.x <= 1 && at.y >= 0 && at.y <= place.ratio ? { at, held: true } : null;
  return mine && !d ? { at: { x: g.x, y: g.y }, held: false } : null;
}

/** What is drawn round a mark is kept in the measure its spot holds by: the building's on its own drawings, the page's on any other. */
const byBuilding = (s: Spot) => !!s.drawing && s.page?.on !== 'plan';
export function inkFrom(spot: Spot, place: Place, points: readonly Pt[]): Pt[] {
  return byBuilding(spot) ? points.flatMap((p) => { const d = place.toDrawing(p); return d?.key === spot.drawing!.key ? [{ x: d.x, y: d.y }] : []; }) : points.map(({ x, y }) => ({ x, y }));
}
export function inkOn(m: Pick<Mark, 'spot' | 'ink'>, place: Place, plans: readonly SitePlan[]): Pt[] {
  const { spot, ink } = m;
  if (!ink) return [];
  const at = ink.points.map((p) => (byBuilding(spot) ? place.fromDrawing({ key: spot.drawing!.key, ...p }) : onPlace({ page: { ...spot.page!, ...p } }, place, plans)?.at));
  return at.every((p): p is Pt => !!p) ? at : [];
}

/** A cloud round a shape, as a path: bumps outwards along each of its sides, of about this radius. */
export function cloudPath(q: readonly Pt[], r0: number): string {
  return `M${q[0]!.x} ${q[0]!.y}${q.map((a, i) => { const b = q[(i + 1) % q.length]!, L = Math.hypot(b.x - a.x, b.y - a.y), n = Math.max(1, Math.round(L / (2 * r0))), r = L / n / 2; return Array.from({ length: n }, (_, k) => `A${r} ${r} 0 0 1 ${a.x + ((b.x - a.x) * (k + 1)) / n} ${a.y + ((b.y - a.y) * (k + 1)) / n}`).join(''); }).join('')}Z`;
}
