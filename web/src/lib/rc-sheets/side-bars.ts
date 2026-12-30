/**
 * The longitudinal steel of torsion and the skin of a deep web, in the bars that carry them. Torsion
 * asks steel all round the stirrup: each bar on a side takes its length of it, and the top and bottom
 * faces hold theirs besides what flexure asks there.
 */
import { barArea, barRows, faceBars, groupsArea } from './bars';
import type { Fmt } from './format';
import { check, ratioOf, type BarGroup, type BeamAdopted, type CheckLine, type PerimeterBars } from './types';

/** The sides of the rectangle through a stirrup's axis, m. */
export interface Web { w: number; h: number }

/** The longitudinal steel torsion asks round the stirrup, cm², the farthest apart its bars may stand, m, and the least diameter it takes, mm. */
export interface TorsionNeed { al: number; gap: number; dia: number }

/** The bars a deep web takes on its side faces: how many on each, their least diameter (mm) and area on both (cm²). */
export interface SkinNeed { perSide: number; dia: number; area: number }

const FACE_LEAST = 2;
/** The thickest bar set on a side where there is room for more of them, mm, and the closest they are then set, m. */
const SLIM = 12, SIDE_PITCH = 0.1;

export const webOf = (d: { b: number; h: number }, cover: number, stirrupDia: number): Web =>
  ({ w: d.b - 2 * cover - stirrupDia / 1000, h: d.h - 2 * cover - stirrupDia / 1000 });

const perSideOf = (g: PerimeterBars | undefined): number => (g ? g.perSide ?? Math.floor(g.count / 2) : 0);

/** The stirrup's length one of `perSide` bars on a side takes, as a share of the whole. */
const barShare = (web: Web, perSide: number): number => web.h / (perSide + 1) / (2 * (web.w + web.h));

/** The torsion steel each of the top and bottom faces holds, cm²: what the side bars do not take. */
const onFaceOf = (al: number, web: Web, perSide: number): number => al * (0.5 - perSide * barShare(web, perSide));

const faceLeastOf = (web: Web, gap: number): number => Math.max(FACE_LEAST, Math.ceil(web.w / gap - 1e-9) + 1);

/** The side bars for torsion and skin together: as few as their spacing allows and more where that keeps them thin. */
export function perimeterBars(web: Web, torsion: TorsionNeed | null, skin: SkinNeed | null, pick: (ok: (dia: number) => boolean) => number): PerimeterBars {
  const first = Math.max(torsion ? Math.ceil(web.h / torsion.gap - 1e-9) - 1 : 0, skin?.perSide ?? 0);
  const least = Math.max(torsion?.dia ?? 0, skin?.dia ?? 0);
  let best = { perSide: first, dia: Infinity };
  for (let perSide = first; perSide === first || web.h / (perSide + 1) >= SIDE_PITCH - 1e-9; perSide++) {
    const each = perSide ? Math.max((torsion?.al ?? 0) * barShare(web, perSide), (skin?.area ?? 0) / (2 * perSide)) : 0;
    const dia = pick((x) => x >= least - 1e-6 && barArea(x) >= each - 1e-9);
    if (dia < best.dia) best = { perSide, dia };
    if (dia <= Math.max(SLIM, least) || !perSide) break;
  }
  return { count: 2 * best.perSide, dia: best.dia, ...facesOf(web, torsion, best.perSide), perSide: best.perSide };
}

const facesOf = (web: Web, torsion: TorsionNeed | null, perSide: number): Pick<PerimeterBars, 'onFace' | 'faceLeast'> =>
  (torsion ? { onFace: onFaceOf(torsion.al, web, perSide), faceLeast: faceLeastOf(web, torsion.gap) } : {});

/** How much of its yield force torsion asks of each side bar. */
export function sideStress(g: PerimeterBars | undefined, web: Web): number {
  const perSide = perSideOf(g);
  return perSide && torsionOnFace(g) > 0 ? torsionOnFace(g) / (0.5 - perSide * barShare(web, perSide)) * barShare(web, perSide) / barArea(g!.dia) : 0;
}

/**
 * `a` with what torsion asks of its faces written beside its side bars. A group that does not say how
 * many stand on each side was adopted when the sheets counted torsion's bars all round the stirrup,
 * two of each half on a face.
 */
export function settled(a: BeamAdopted, web: Web, torsion: TorsionNeed | null): BeamAdopted {
  const g = a.torsionLong;
  if (!g && !torsion) return a;
  const perSide = !g ? 0 : g.perSide ?? Math.max(0, Math.floor(g.count / 2) - (torsion ? FACE_LEAST : 0));
  const next: PerimeterBars = { count: 2 * perSide, dia: g?.dia ?? 10, ...facesOf(web, torsion, perSide), perSide };
  return g && g.count === next.count && g.perSide === perSide && g.onFace === next.onFace && g.faceLeast === next.faceLeast ? a : { ...a, torsionLong: next };
}

export const sideBarsPlaced = (a: Pick<BeamAdopted, 'torsionLong'>): { perSide: number; dia: number; area: number } => {
  const g = a.torsionLong, perSide = perSideOf(g);
  return { perSide, dia: perSide > 0 ? g!.dia : 0, area: perSide > 0 ? 2 * perSide * barArea(g!.dia) : 0 };
};

/** What torsion takes of each of the top and bottom faces' steel, cm². */
export const torsionOnFace = (g: PerimeterBars | undefined): number => g?.onFace ?? 0;

/** The longitudinal steel torsion has, cm², its widest gap round the stirrup, m, and whether each holds. */
export function torsionSteelHeld(a: BeamAdopted, b: number, cover: number, web: Web, need: TorsionNeed | null): { provided: number; gap: number; area: boolean; spacing: boolean; dia: boolean } {
  const s = sideBarsPlaced(a), provided = s.area + 2 * torsionOnFace(a.torsionLong);
  if (!need) return { provided, gap: 0, area: true, spacing: true, dia: true };
  const outer = (groups: BarGroup[]) => barRows(faceBars(groups, b, cover, a.stirrups.dia))[0]?.length ?? 0;
  const least = Math.min(...sectionsOf(a).flatMap((x) => [outer(x.top), outer(x.bottom)]));
  const gap = Math.max(web.h / (s.perSide + 1), least > 1 ? web.w / (least - 1) : Infinity);
  return {
    provided, gap, spacing: gap <= need.gap + 1e-6, dia: !s.perSide || s.dia >= need.dia - 1e-6,
    area: !s.perSide || barArea(s.dia) >= need.al * barShare(web, s.perSide) - 1e-6,
  };
}

const sectionsOf = (a: BeamAdopted): Array<{ top: BarGroup[]; bottom: BarGroup[] }> => (a.at && Object.keys(a.at).length === 3 ? Object.values(a.at) : [a]);

/** Each face with as many bars as torsion's spacing asks of it, laid out again by `remake` where it has fewer. */
export function facesAtLeast(a: BeamAdopted, remake: (groups: BarGroup[], count: number) => BarGroup[]): BeamAdopted {
  const least = a.torsionLong?.faceLeast ?? 0, short = (g: BarGroup[]) => g.reduce((n, x) => n + x.count, 0) < least;
  return { ...a, top: short(a.top) ? remake(a.top, least) : a.top, bottom: short(a.bottom) ? remake(a.bottom, least) : a.bottom };
}

export const holdsSkin = (a: Pick<BeamAdopted, 'torsionLong'>, skin: SkinNeed): boolean => {
  const s = sideBarsPlaced(a);
  return s.perSide >= skin.perSide && s.dia >= skin.dia - 1e-9 && s.area >= skin.area - 1e-6;
};

export const skinCheck = (label: string, clause: string, a: Pick<BeamAdopted, 'torsionLong'>, need: SkinNeed, fmt: Fmt): CheckLine => {
  const s = sideBarsPlaced(a), asked = sidesText(need.perSide, need.dia);
  return check(label, holdsSkin(a, need), {
    clause, demand: need.area > 0 ? `${asked}; ${fmt(need.area)} cm²` : asked, capacity: s.perSide > 0 ? `${sidesText(s.perSide, s.dia)}; ${fmt(s.area)} cm²` : '—', ratio: need.area > 0 ? ratioOf(need.area, s.area) : undefined,
  });
};

/** So many bars on each side of a web: 2×3 Ø10. */
export const sidesText = (perSide: number, dia: number): string => `2×${perSide} Ø${dia}`;

/** The side bars, and what torsion takes of each of the other two faces: 2×3 Ø10 · ↑↓ 1.25 cm². */
export const sidesLabel = (g: PerimeterBars | undefined, fmt: Fmt): string => {
  const { perSide, dia } = sideBarsPlaced({ torsionLong: g }), share = torsionOnFace(g);
  return [perSide > 0 ? sidesText(perSide, dia) : '', share > 5e-3 ? `↑↓ ${fmt(share)} cm²` : ''].filter(Boolean).join(' · ') || '—';
};

/** The groups with `area` cm² taken from the innermost ones first. */
export function lessArea(groups: readonly BarGroup[], area: number): BarGroup[] {
  if (!(area > 0)) return groups as BarGroup[];
  let left = area;
  const out = groups.map((g) => ({ ...g }));
  for (let i = out.length - 1; i >= 0 && left > 1e-12; i--) {
    const g = out[i]!, taken = Math.min(g.count, left / barArea(g.dia));
    g.count -= taken; left -= taken * barArea(g.dia);
  }
  return out;
}

const cages = new WeakMap<BeamAdopted, BeamAdopted>();

/** The cage flexure counts on: what torsion takes of the faces left out. */
export function flexuralCage(a: BeamAdopted): BeamAdopted {
  const area = torsionOnFace(a.torsionLong);
  if (!(area > 0)) return a;
  const hit = cages.get(a);
  if (hit) return hit;
  const less = <T extends { top: BarGroup[]; bottom: BarGroup[] }>(x: T): T => ({ ...x, top: lessArea(x.top, area), bottom: lessArea(x.bottom, area) });
  const out: BeamAdopted = {
    ...less(a),
    ...(a.at ? { at: Object.fromEntries(Object.entries(a.at).map(([k, v]) => [k, less(v)])) as BeamAdopted['at'] } : {}),
    ...(a.stations ? { stations: a.stations.map(less) } : {}),
  };
  cages.set(a, out);
  return out;
}

/** Whether a face holds torsion's share at each of its sections, those without moment too. */
export function faceHoldsTorsion(a: BeamAdopted, face: 'top' | 'bottom'): boolean {
  const area = torsionOnFace(a.torsionLong);
  return !(area > 0) || sectionsOf(a).every((s) => groupsArea(s[face]) >= area - 1e-6);
}

/** Where the bars of one side stand, m from the soffit: evenly between the stirrup's bottom and top legs. */
export const sideLevels = (h: number, cover: number, stirrupDia: number, perSide: number): number[] => {
  const y0 = cover + stirrupDia / 1000, step = (h - 2 * y0) / (perSide + 1);
  return Array.from({ length: perSide }, (_, i) => y0 + (i + 1) * step);
};

/** Where the bars of one side stand across the beam, m from its axis; `lane`, how many bars inwards of the stirrup, for those of neighbouring spans that run beside each other. */
export const sideOffset = (b: number, cover: number, stirrupDia: number, dia: number, lane = 0): number =>
  webOf({ b, h: 0 }, cover, stirrupDia).w / 2 - stirrupDia / 2000 - (0.5 + lane) * dia / 1000;

type SteelNeed = { bottom: number; top: number; bySection: Array<{ section: 'start' | 'span' | 'end'; sign: 'pos' | 'neg'; req: number }> };

/** What the faces are asked, torsion's share with flexure's. */
export function withTorsionShare<T extends SteelNeed>(req: T, a: Pick<BeamAdopted, 'torsionLong'>): T {
  const area = torsionOnFace(a.torsionLong);
  if (!(area > 0)) return req;
  return { ...req, bottom: req.bottom + area, top: req.top + area, bySection: req.bySection.map((x) => ({ ...x, req: x.req + area })) };
}
