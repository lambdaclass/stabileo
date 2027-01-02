/**
 * A wall on one level as a member: its bars placed explicitly, its in-plane axial force and moment
 * checked on them by strain compatibility (the general section engine, the length as the depth),
 * its bending out of the plane checked on a metre strip in both directions (the vertical strip with
 * its share of the axial load, §11.5.2.2 reads it as a compression member), and the bars beside its
 * openings (§11.7.5.1: at least two Ø16 per side, or their area). When the distributed steel does
 * not carry the in-plane moment the design concentrates bars at both ends (boundary elements)
 * before closing the spacing.
 */
import { EngineMessageError, msg } from '../codes/message';
import type { WallReinforcement } from '../design-contract/reinforcement';
import { wallCurtainLayout, wallStripDepth } from './wall-curtain-layout';
import type { CutForces } from './piers';
import { wallMoment } from './wall-moment';
import { wallTensileCapacity } from './wall-design';
import { axialRangePrepared } from '../engine/codes/argentina/cirsoc-flex-surface';
import { prepareSection, withSection, type Bar, type PreparedSection } from '../engine/codes/argentina/cirsoc201-section';
import { CIRSOC201_DESIGN_EDITION, type Cirsoc201Edition } from '../engine/codes/argentina/cirsoc201-basis';
import { computeFlexureCapacity } from '../engine/station-design-forces';

const area = (dMm: number) => Math.PI * (dMm / 1000) ** 2 / 4;

function boundaryLayout(length: number, thickness: number, cover: number, r: WallReinforcement) {
  const hd = r.horizontal.diameter / 1000, vd = r.vertical.diameter / 1000;
  const centres = wallCurtainLayout(thickness, cover, r);
  const span = length - 2 * (cover + hd + vd / 2);
  const clear = (bd: number) => Math.max(0.025, vd, bd);
  const edge: Array<Bar & { mark: string; boundary: true }> = [];
  if (r.boundary && (!Number.isSafeInteger(r.boundary.count) || r.boundary.count < 0)) {
    throw new EngineMessageError(msg('wall.boundaryBarCount'));
  }
  if (r.boundary && r.boundary.count > 0) {
    const bd = r.boundary.diameter / 1000, pitch = Math.max(0.05, 2 * bd), curtains = centres.vertical.length;
    for (const end of [-1, 1]) for (const [curtain, y] of centres.verticalAt(r.boundary.diameter).entries()) for (let bar = curtain; bar < r.boundary.count; bar += curtains) {
      const i = Math.floor(bar / curtains);
      edge.push({ x: end * (span / 2 - (i + 1) * pitch), y, area: area(r.boundary.diameter), boundary: true, mark: `b${end < 0 ? 0 : 1}${curtain}-${i}` });
    }
  }
  const bd = r.boundary ? r.boundary.diameter / 1000 : 0;
  const left = edge.filter((b) => b.mark.startsWith('b0')), right = edge.filter((b) => b.mark.startsWith('b1'));
  const overlaps = left.length > 0 && right.length > 0 && Math.min(...right.map((b) => b.x)) - Math.max(...left.map((b) => b.x)) - bd < clear(bd) - 1e-9;
  return { centres, span, vd, edge, clear, overlaps };
}

/** False when the boundary bars of the two ends would come closer than the clear spacing, so the layout cannot be built. */
export const wallBoundaryFits = (length: number, thickness: number, cover: number, r: WallReinforcement): boolean => !boundaryLayout(length, thickness, cover, r).overlaps;

/** The area of the boundary bars at both ends of a wall, m², as its section lays them. */
export const wallBoundaryArea = (length: number, thickness: number, cover: number, r: WallReinforcement): number =>
  boundaryLayout(length, thickness, cover, r).edge.reduce((t, b) => t + b.area, 0);

/** The vertical bars of a wall in its section, x along the length, y across the thickness, m about the centre. */
export function wallVerticalBars(length: number, thickness: number, cover: number, r: WallReinforcement): Array<Bar & { mark: string; boundary?: true }> {
  const out: Array<Bar & { mark: string; boundary?: true }> = [];
  const { centres, span, vd, edge, clear, overlaps } = boundaryLayout(length, thickness, cover, r);
  if (overlaps) throw new EngineMessageError(msg('wall.boundaryOverlap'));
  const ys = centres.vertical;
  const n = Math.max(2, Math.ceil(span / r.vertical.spacing - 1e-9) + 1);
  // A distributed bar closer to an edge bar than the clear spacing §25.2.3 asks is not there to count.
  const bdOf = r.boundary ? r.boundary.diameter / 1000 : 0;
  for (const [curtain, y] of ys.entries()) for (let i = 0; i < n; i++) {
    const x = -span / 2 + (span * i) / (n - 1);
    if (edge.some((b) => Math.hypot(b.x - x, b.y - y) - (vd + bdOf) / 2 < clear(bdOf) - 1e-9)) continue;
    out.push({ x, y, area: area(r.vertical.diameter), mark: `v${curtain}-${i}` });
  }
  return [...out, ...edge];
}

export interface WallCheck { category: string; utilization: number; description: string; ok: boolean; /** The metre strip's axial force and moment where the vertical bars govern, kN/m and kN·m/m. */ strip?: { n: number; m: number } }

interface WallSection { length: number; thickness: number; cover: number; fc: number; fy: number; edition?: Cirsoc201Edition; r: WallReinforcement }
interface InPlaneLoad { pu: number; mu: number }
interface InPlaneCheck extends WallCheck { phiMn: number; phiPn?: number; c?: number }

/** In-plane P–M on the wall's own bars, at its axial load in its own direction. */
export function wallInPlane(o: WallSection & InPlaneLoad): InPlaneCheck {
  return wallInPlaneCombinations(o, [o])[0]!;
}

export function wallInPlaneCombinations(o: WallSection, loads: readonly InPlaneLoad[]): InPlaneCheck[] {
  if (!loads.length) return [];
  const bars = wallVerticalBars(o.length, o.thickness, o.cover, o.r);
  const outline = { kind: 'rect' as const, b: o.length, h: o.thickness };
  const mat = { fc: o.fc, fy: o.fy, edition: o.edition ?? CIRSOC201_DESIGN_EDITION };
  return withSection(outline, bars, mat, (section) => {
    const range = axialRangePrepared(section);
    let tension: number | undefined;
    return loads.map(({ pu, mu }) => {
      let u: number, phiMn = 0, c: number | undefined;
      const phiPn = pu < 0 ? (tension ??= wallTensileCapacity(bars.reduce((sum, bar) => sum + bar.area, 0), o.fy)) : range.max;
      if (mu === 0) {
        u = phiPn > 0 ? Math.abs(pu) / phiPn : Infinity;
        if (pu > 0) c = Number.POSITIVE_INFINITY;
      }
      else if (pu > range.max || pu < range.min) u = Infinity;
      else {
        // In-plane bending: the strain varies along the length, the section's x.
        const cap = section.momentCapacityAtAxial(pu, 1e-9, mu);
        phiMn = cap?.phiMn ?? 0;
        c = cap?.state.c;
        u = phiMn > 1e-9 ? Math.abs(mu) / phiMn : Number.POSITIVE_INFINITY;
      }
      return {
        category: 'In-plane P-M', utilization: u, ok: mu === 0 ? u <= 1 : u <= 1 + 1e-9, phiMn, ...(mu === 0 ? { phiPn } : {}), ...(c !== undefined && !Number.isNaN(c) ? { c } : {}),
        description: `Pu = ${pu.toFixed(0)} kN, Mu = ${mu.toFixed(0)} kN·m, ${mu === 0 ? `φPn = ${phiPn.toFixed(0)} kN` : `φMn = ${phiMn.toFixed(0)} kN·m`} on ${bars.length} bars (strain compatibility)`,
      };
    });
  });
}

/** The axial force per metre, kN/m, of the strips at the two ends of a wall under Pu and the in-plane Mu, distributed linearly over its length. */
export const wallEndStrips = (pu: number, mu: number, length: number): [number, number] => {
  const L = Math.max(length, 1e-6), spread = 6 * Math.abs(mu) / L ** 2;
  return [pu / L - spread, pu / L + spread];
};

/** The vertical bars of a metre of wall, y across its thickness from its middle, m. */
export const wallStripBars = (thickness: number, cover: number, r: WallReinforcement): Bar[] =>
  wallCurtainLayout(thickness, cover, r).vertical.map((y) => ({ x: 0, y, area: area(r.vertical.diameter) / r.vertical.spacing }));

interface StripLoad extends InPlaneLoad { muV: number; muH: number; global?: CutForces }

/** Out of the plane, the vertical bars carry the axial force of the more critical end, the horizontals bend alone. */
export function wallOutOfPlane(o: WallSection & Omit<StripLoad, 'global'>, forces?: CutForces): WallCheck[] {
  return wallOutOfPlaneCombinations(o, [{ ...o, global: forces }])[0]!;
}

/** One metre strip per reinforcement trial. Its section is needed only at the first vertical demand. */
export function wallOutOfPlaneCombinations(o: WallSection, loads: readonly StripLoad[]): WallCheck[][] {
  if (!loads.length) return [];
  const t = o.thickness;
  const centres = wallCurtainLayout(t, o.cover, o.r);
  const outline = { kind: 'rect' as const, b: 1, h: t };
  const mat = { fc: o.fc, fy: o.fy, edition: o.edition ?? CIRSOC201_DESIGN_EDITION };
  let stripBars: Bar[] = [];
  let section: PreparedSection | undefined;
  let range: ReturnType<typeof axialRangePrepared> | undefined;

  const check = ({ pu, mu, muV, muH, global }: StripLoad) => {
    const out: WallCheck[] = [];
    if (muV !== 0) {
      if (!section) {
        stripBars = wallStripBars(t, o.cover, o.r);
        section = prepareSection(outline, stripBars, mat);
      }
      const strip = range ??= axialRangePrepared(section);
      const phiMnFor = wallMoment(global, outline, stripBars, mat, section.momentCapacityAtAxial);
      const capacity = (n: number, moment: number) => n > strip.max || n < strip.min ? 0 : (phiMnFor(n, moment, 1e-9) ?? 0);
      const phiMnAt = (n: number) => centres.vertical.length === 1 && centres.vertical[0] !== 0
        ? Math.min(capacity(n, muV), capacity(n, -muV)) : capacity(n, muV);
      const [Pm, phiMn] = wallEndStrips(pu, mu, o.length).map((n) => [n, phiMnAt(n)] as const).reduce((w, x) => (x[1] < w[1] ? x : w));
      const u = phiMn > 1e-9 ? Math.abs(muV) / phiMn : Number.POSITIVE_INFINITY;
      out.push({ category: 'Out-of-plane (vertical bars)', strip: { n: Pm, m: Math.abs(muV) }, utilization: u, ok: u <= 1 + 1e-9, description: `Mu = ${muV.toFixed(1)} kN·m/m at Pu = ${Pm.toFixed(0)} kN/m, φMn = ${phiMn.toFixed(1)} kN·m/m` });
    }
    if (muH !== 0) {
      const As = (area(o.r.horizontal.diameter) / o.r.horizontal.spacing) * 1e4; // one curtain, cm²/m
      const d = wallStripDepth(t, centres.horizontal);
      const phiMn = computeFlexureCapacity(As, 1, d, o.fc, o.fy)?.phiMn ?? 0;
      const u = phiMn > 1e-9 ? Math.abs(muH) / phiMn : Number.POSITIVE_INFINITY;
      out.push({ category: 'Out-of-plane (horizontal bars)', utilization: u, ok: u <= 1 + 1e-9, description: `Mu = ${muH.toFixed(1)} kN·m/m, φMn = ${phiMn.toFixed(1)} kN·m/m` });
    }
    return out;
  };
  try {
    return loads.map(check);
  } finally {
    section?.free();
  }
}

/** §11.7.5.1: beside each side of each opening, at least the area of 2Ø16 with two layers, 1Ø16 with one. */
export function wallOpenings(openingCount: number, r: WallReinforcement): WallCheck | null {
  if (!(openingCount > 0)) return null;
  const bars = r.curtains === 1 ? 1 : 2;
  const need = bars * area(16);
  const have = r.openings ? r.openings.count * area(r.openings.diameter) : 0;
  return {
    category: 'Openings (§11.7.5)', utilization: have > 0 ? need / have : Number.POSITIVE_INFINITY, ok: have >= need - 1e-12,
    description: `${openingCount} opening(s): ${r.openings ? `${r.openings.count}Ø${r.openings.diameter}` : 'no bars'} beside each side, at least ${bars}Ø16 (${(need * 1e4).toFixed(2)} cm²)`,
  };
}

/**
 * The wall's reinforcement as the design proposes it: the distributed minimum at the given bar,
 * then boundary bars at both ends while the in-plane P–M does not hold (2 to 8 bars of Ø12 to
 * Ø25 each end), then the opening bars.
 */
export function proposeWallReinforcement(o: {
  length: number; thickness: number; cover: number; fc: number; fy: number; edition?: Cirsoc201Edition; pu: number; mu: number;
  barDiameterMm: number; verticalSpacing: number; horizontalSpacing: number; curtains: 1 | 2; openingCount: number;
}): WallReinforcement {
  const base: WallReinforcement = {
    vertical: { diameter: o.barDiameterMm, spacing: o.verticalSpacing },
    horizontal: { diameter: o.barDiameterMm, spacing: o.horizontalSpacing },
    curtains: o.curtains,
    ...(o.openingCount > 0 ? { openings: { count: 2, diameter: 16 } } : {}),
  };
  const holds = (r: WallReinforcement) => wallInPlane({ ...o, r }).ok;
  if (holds(base)) return base;
  let largest: WallReinforcement = base;
  for (const diameter of [12, 16, 20, 25]) for (const count of [2, 4, 6, 8]) {
    const r = { ...base, boundary: { count, diameter } };
    if (!wallBoundaryFits(o.length, o.thickness, o.cover, r)) continue;
    if (holds(r)) return r;
    largest = r;
  }
  return largest;
}
