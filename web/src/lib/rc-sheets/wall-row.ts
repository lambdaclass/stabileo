import type { WallOpeningBox } from './wall-openings';
import type { CouplingDiagonal, OpeningBars } from './wall-openings-row';
import type { BeamRow } from './beam-row';
import { checkWallInPlaneShear, wallConcreteShear, maxWallSpacing, minimumWallRatios, minimumWallThickness, PHI_WALL_SHEAR } from './wall-design';
import { wallBoundaryFits, wallEndStrips, wallInPlane, wallOutOfPlane } from './wall-member';
import { grownWallMesh } from './wall-curtain-layout';
import { boundaryBars, nextWallBar, settleWall } from './wall-proposal';
import { shearFy } from '../engine/codes/argentina/cirsoc201-basis';
import { compressionLap, tensionLap, type CompressionLapCode } from './column-row';
import { wallTieListCheck, wallTieRule } from './wall-detail';
import { wallAspect, wallSeismic, type WallSeismic } from './wall-seismic';
import { HELD_103, verticalRatios } from '../codes/inpres103/wall';
import type { WallLaps103 } from './inpres103/laps';
import { edgeDensity103 } from './inpres103/edge';
import { edgePitch103, wallBars103, wallInpres103, wallStart103 } from './inpres103/wall';
import { barArea, roundDown } from './bars';
import type { Fmt } from './format';
import { allowedTie, check, ratioOf, type TransverseList, type CheckLine, type ComboTable, type Materials, type RowStatus, type Step, type StepGroup, type WallAdopted, type ForceState, isGenerous } from './types';
import { critOf, type Criteria } from './criteria';
import { WALL_MESH_CHECK } from './wall-mesh-notice';

const EDITION = '2025' as const;

/**
 * At the base of a storey: in-plane axial force (+ compression), moment and shear; out-of-plane
 * moments per metre on the vertical and the horizontal bars; and the base's signed resultant in
 * global axes about the plan origin (`CutForces`), which a pier sums.
 */
export interface WallComboForces { combo: string; seismic?: boolean; pu: number; mu: number; vu: number; muV: number; muH: number; global?: import('./piers').CutForces }

export interface WallDemand {
  memberKeys?: readonly string[];
  key: string; name: string; level?: string;
  /** Combinations with no results for some of its shells: their forces were not read. */
  missing?: string[];
  /** m. */
  length: number; height: number; thickness: number;
  /** Elements along the base cut: one cannot resolve an in-plane moment from its centre stress. */
  baseElements?: number;
  /** Nodes along the base cut, and how many rest on something: a support, a bar, a slab or a shell below. */
  base?: { nodes: number; held: number; unheld?: number[] };
  /** Its base in plan, end to end along its length, m. */
  plan?: { x1: number; y1: number; x2: number; y2: number };
  /** Its base's elevation, m. */
  z?: number;
  /** The nodes along its base cut. */
  baseNodes?: number[];
  combos: WallComboForces[];
  /** Its storey's doors and windows, along it from its start and up from its base, m. */
  openings?: WallOpeningBox[];
  /** The storey those openings are measured on, whole, m: a pier is a stretch of it. */
  storey?: { length: number; height: number };
  /** The storey's clear height a pier stands in, m: its unsupported height, whatever openings bound it. */
  unsupported?: number;
  /** The lintels over them, each read at the openings' edges. */
  lintels?: LintelDemand[];
  /** A pier the openings leave: of which storey, at which cut up from its base (m), and its place along it. */
  segment?: { of: string; cut: number; index: number };
}

/** A lintel's forces at its two ends for one combination: shear (kN), moment about its mid-depth (kN·m) and axial force (kN, + compression). */
export interface LintelCombo { combo: string; seismic?: boolean; vStart: number; mStart: number; nStart: number; vEnd: number; mEnd: number; nEnd: number; /** At the lintel's inner mesh line nearest mid-span, `xSpan` from its start (m); absent with none. */ mSpan?: number; nSpan?: number; xSpan?: number }

/** The wall over an opening, between its head and the storey's top, as the beam it spans as, m. */
export interface LintelDemand { key: string; name: string; box: WallOpeningBox; span: number; depth: number; thickness: number; memberKeys: string[]; /** Shells over its depth at the edge with fewest: one gives no moment. */ depthElements?: number; combos: LintelCombo[] }

export interface WallContext extends TransverseList {
  mat: Materials; cover: number; barDia: number; diameters: readonly number[]; seismic?: import('./seismic').Seismic;
  /** The diameters the meshes choose among, the thinnest whose bars stand no closer than the criterion's spacing; absent, `barDia` and the longitudinal list. */
  meshDiameters?: readonly number[];
  criteria?: Criteria;
  /** The storey below has special boundary elements (chapter 18). */
  belowSpecial?: boolean;
  /** The height of the whole wall this storey belongs to, m; absent, the storey's own. */
  wallHeight?: number;
  /** Where this storey stands in the whole wall (E.060 21.9.5.3). */
  place?: import('./e060-seismic/wall').WallPlace;
  /** Where this storey stands in its system under INPRES-CIRSOC 103, and its critical section as designed. */
  wall103?: import('./inpres103/types').WallPlace103;
  /** A wall of a pier: its in-plane axial force and bending are the pier's, and `boundary` the least end bars the pier asks of it. */
  pier?: { boundary?: NonNullable<WallAdopted['boundary']> };
}

export interface WallRow {
  family: 'wall';
  /** What its capacity was read with. */
  mat?: Materials;
  key: string; name: string; level?: string;
  length: number; height: number; thickness: number;
  demand: WallDemand;
  req: { rhoL: number; rhoT: number; sMaxV: number; sMaxH: number; curtains: 1 | 2; boundary: string };
  proposed: WallAdopted;
  adopted: WallAdopted;
  isAdopted: boolean;
  iterations: number;
  verifications: CheckLine[];
  /** The largest demand over capacity of the strength checks. */
  utilization: number;
  combos: ComboTable;
  status: RowStatus;
  generous: boolean;
  steps: StepGroup[];
  /** Clear cover to the horizontal bars, m, and the tension lap of a horizontal bar, m: what the end U-bars overlap it by. */
  cover: number;
  hLap: number;
  /** The lap of each vertical bar diameter, m, and whether it is a tension lap: what the bars of the storey above, or the footing's dowels, overlap them by. */
  vLaps?: Array<{ dia: number; lap: number; tension?: boolean }>;
  /** How the verticals of a hinge zone are spliced over its floor, where the code spreads them. */
  laps?: WallLaps103;
  /** The bottom storey, on a footing whose dowels its verticals lap with. */
  onFooting?: true;
  /** Chapter 18, where the sheets apply it. */
  seismic?: WallSeismic;
  /** The lintels over its openings, each designed as the beam it spans as (`lintel-demand.ts`). */
  lintels?: Array<BeamRow & { diagonal?: CouplingDiagonal }>;
  /** The bars round its openings (`wall-openings-row.ts`). */
  openingBars?: OpeningBars;
  /** The storeys of the same wall below and above it, by key (`wallStacks`): its verticals lap into the one above. */
  stack?: { below?: string; above?: string };
  /** The stirrups and ties the project allows, mm, which its boundary and cross ties are drawn with. */
  tieDiameters?: readonly number[];
  /** The closest spacing they are placed at, m. */
  minTieSpacing?: number;
  /** A wall of a pier: the section's check and the columns inside it (`pier-row.ts`). */
  pier?: import('./pier-row').WallPier;
}

const rhoOf = (m: { diameter: number; spacing: number }, curtains: number, t: number) => (m.spacing > 0 ? curtains * barArea(m.diameter) * 1e-4 / (m.spacing * t) : 0);

export const wallLabel = (a: WallAdopted): string =>
  `${a.curtains}× V Ø${a.vertical.diameter} c/${Math.round(a.vertical.spacing * 1000) / 10} · H Ø${a.horizontal.diameter} c/${Math.round(a.horizontal.spacing * 1000) / 10}${a.boundary && a.boundary.count > 0 ? ` · ${a.boundary.count} Ø${a.boundary.diameter}` : ''}`;

interface Eval {
  pm: number[]; out: number[]; shear: number[];
  pmOk: boolean[]; outVOk: boolean[]; outHOk: boolean[]; shearOk: boolean[];
  rhoL: number; rhoT: number; rhoLMin: number; rhoTMin: number;
  sMaxV: number; sMaxH: number; shearSteel: boolean;
  phiVn: number[];
  strips: Array<ForceState | undefined>;
}

function evaluate(d: WallDemand, c: WallContext, a: WallAdopted): Eval {
  const acv = d.length * d.thickness;
  const vuMax = Math.max(0, ...d.combos.map((k) => k.vu));
  const rhoL = rhoOf(a.vertical, a.curtains, d.thickness), rhoT = rhoOf(a.horizontal, a.curtains, d.thickness);
  const min = minimumWallRatios(a.vertical.diameter, c.mat.fy, EDITION, { horizontalDiameterMm: a.horizontal.diameter, shear: { vu: vuMax, fc: c.mat.fc, acv, hw: c.seismic?.inpres ? c.wallHeight ?? d.height : d.height, lw: d.length, rhoTProvided: rhoT } });
  const shearSteel = d.combos.some(k => k.vu > PHI_WALL_SHEAR * wallConcreteShear(k.pu, acv, c.mat.fc));
  const s0 = maxWallSpacing(d.thickness, EDITION).spacing;
  const sMaxV = shearSteel ? Math.min(s0, d.length / 3) : s0, sMaxH = shearSteel ? Math.min(s0, d.length / 5) : s0;
  const r = a;
  const base = { length: d.length, thickness: d.thickness, cover: c.cover, fc: c.mat.fc, fy: c.mat.fy };
  const inPlane = d.combos.map((k) => (c.pier ? null : wallInPlane({ ...base, pu: k.pu, mu: k.mu, r })));
  const outOf = d.combos.map((k) => wallOutOfPlane({ ...base, pu: k.pu, mu: k.mu, muV: k.muV, muH: k.muH, r }, k.global));
  const horizontal = (x: { category: string }) => x.category === 'Out-of-plane (horizontal bars)';
  const sh = d.combos.map((k) => checkWallInPlaneShear({ length: d.length, thickness: d.thickness, fc: c.mat.fc, pu: k.pu, vu: k.vu, rhoT, fy: c.mat.fy, edition: EDITION }));
  return {
    pm: inPlane.map((x) => x?.utilization ?? 0), out: outOf.map((xs) => Math.max(0, ...xs.map((x) => x.utilization))), shear: sh.map((x) => x.utilization),
    pmOk: inPlane.map((x) => x?.ok ?? true), outVOk: outOf.map((xs) => xs.every((x) => horizontal(x) || x.ok)), outHOk: outOf.map((xs) => xs.every((x) => !horizontal(x) || x.ok)), shearOk: sh.map((x) => x.ok),
    rhoL, rhoT, rhoLMin: min.rhoL, rhoTMin: min.rhoT, sMaxV, sMaxH, shearSteel,
    phiVn: sh.map((x) => x.phiVn),
    strips: outOf.map((xs) => { const v = xs.find((x) => x.strip); return v ? { n: v.strip!.n, mx: v.strip!.m, my: 0, ratio: v.utilization } : undefined; }),
  };
}

const all = (xs: readonly boolean[]) => xs.every(Boolean);

export const WALL_BASE_FORMULA = 'N = −Σσvv·t·w; M = Σ(N·e) + Σ(V·dz); V = Στ·t·w';

/** The combination with the largest shear ratio, with its own Vu, capacity and ratio. */
export function wallShearGoverning(combos: ReadonlyArray<{ combo: string; vu: number }>, ratios: readonly number[], capacities: readonly number[]): { combo: string; vu: number; capacity: number; ratio: number } {
  const i = ratios.reduce((w, x, j) => (x > ratios[w]! ? j : w), 0);
  return { combo: combos[i]?.combo ?? '', vu: combos[i]?.vu ?? 0, capacity: capacities[i] ?? 0, ratio: ratios[i] ?? 0 };
}

/** The same steel in bars of `diameter`, no farther apart than a held bar lets its neighbours be. */
const thicker = (m: WallAdopted['vertical'], diameter: number): WallAdopted['vertical'] => ({ diameter, spacing: roundDown(Math.min(HELD_103.apart, (m.spacing * barArea(diameter)) / barArea(m.diameter))) });

export function wallRow(d: WallDemand, c: WallContext, adopted: WallAdopted | undefined, fmt: Fmt, code: 'aci318-19' | 'cirsoc201-2025' = 'cirsoc201-2025'): WallRow {
  const acv = d.length * d.thickness;
  const concrete = d.combos.map(k => wallConcreteShear(k.pu, acv, c.mat.fc));
  const shearOverConcrete = d.combos.some((k, i) => k.vu > concrete[i]!);
  const inpres = c.seismic?.inpres, start103 = inpres ? wallStart103(d, c) : null, of103 = (list: readonly number[]) => (inpres ? wallBars103(list, inpres, d.thickness) : list);
  // §18.10.2.2 under chapter 18, §11.7.2.3 always.
  let curtains: 1 | 2 = d.thickness > 0.25 || (start103 ? start103.curtains === 2 : c.seismic && (shearOverConcrete || wallAspect(d, c) >= 2)) ? 2 : 1;
  const rhoTShear = Math.max(0, ...d.combos.map((k, i) => k.vu / PHI_WALL_SHEAR - concrete[i]!)) / (shearFy(c.mat.fy) * 1000 * acv);

  const meshFor = (dia: number, rho: number, sMax: number) => ({ diameter: dia, spacing: roundDown(Math.max(0.075, Math.min(sMax, curtains * barArea(dia) * 1e-4 / Math.max(rho * d.thickness, 1e-9)))) });
  const meshes = c.meshDiameters?.length ? [...of103(c.meshDiameters)].sort((p, q) => p - q) : null;
  const bars = meshes ?? of103(c.diameters);
  const meshesOf = (dia: number) => {
    const e0 = evaluate(d, c, { vertical: { diameter: dia, spacing: 0.2 }, horizontal: { diameter: dia, spacing: 0.2 }, curtains });
    return { vertical: meshFor(dia, Math.max(e0.rhoLMin, start103?.rhoL ?? 0), Math.min(e0.sMaxV, start103?.sMaxV ?? Infinity)), horizontal: meshFor(dia, Math.max(e0.rhoTMin, rhoTShear, start103?.rhoT ?? 0), Math.min(e0.sMaxH, start103?.sMaxH ?? Infinity)) };
  };
  const roomy = (m: ReturnType<typeof meshesOf>) => Math.min(m.vertical.spacing, m.horizontal.spacing) >= critOf(c).wallMeshSpacing - 1e-9;
  const firstRoomy = (list: readonly number[]) => {
    let m = meshesOf(list[0]!);
    for (const dia of list.slice(1)) { if (roomy(m)) break; m = meshesOf(dia); }
    return m;
  };
  const ends = boundaryBars(of103(c.diameters));
  const shortOf = (x: Eval, now: WallAdopted) => {
    const own = inpres && wallInpres103(d, c, now, fmt).short;
    return {
      inPlane: !all(x.pmOk) || !!own?.inPlane, vertical: !all(x.outVOk) || x.rhoL < x.rhoLMin - 1e-9 || !!own?.vertical,
      horizontal: !all(x.shearOk) || !all(x.outHOk) || x.rhoT < x.rhoTMin - 1e-9 || !!own?.horizontal,
    };
  };
  const first: WallAdopted = { ...firstRoomy(meshes ?? of103([c.barDia])), curtains, ...(c.pier?.boundary ? { boundary: c.pier.boundary } : {}) };
  let thinnestEnd = 0;
  const settle = () => settleWall(d, c, { ...first, curtains }, (x) => evaluate(d, c, x), shortOf, {
    boundary: ends.filter((x) => x >= thinnestEnd), mesh: bars,
    ...(inpres ? { pitch: edgePitch103(c.mat.fy, d.thickness, curtains), corner: true as const, allows: (b: NonNullable<WallAdopted['boundary']>, now: WallAdopted) => edgeDensity103({ ...now, boundary: b }, d.thickness) <= verticalRatios(inpres.edition, c.mat.fc, c.mat.fy).most + 1e-9 } : {}),
  });
  let { a, e, iterations } = settle();
  if (inpres && curtains === 1 && wallInpres103(d, c, a, fmt).twoCurtains) { curtains = 2; ({ a, e, iterations } = settle()); }
  const seisOf = (x: WallAdopted) => inpres ? wallInpres103(d, c, x, fmt).seismic : wallSeismic(d, c, x, d.combos.map((k) => wallInPlane({ length: d.length, thickness: d.thickness, cover: c.cover, fc: c.mat.fc, fy: c.mat.fy, pu: k.pu, mu: k.mu, r: x }).c), fmt, wallTieRule(code));
  // Hoops the code spaces closer than the project allows: the thinnest of the bars they hold grows, so 6·db (8·db) lifts the spacing.
  for (let guard = 0; c.seismic && !adopted && guard < 8; guard++) {
    const under = seisOf(a).underFloor;
    if (!under?.byBars) break;
    const ext = a.boundary && a.boundary.count > 0 ? a.boundary : null;
    const thinner = under.bar ?? (ext && ext.diameter < a.vertical.diameter ? 'boundary' : 'vertical');
    // Thicker bars at the same steel, designed anew: added to the wall they would raise the shear it is designed for.
    if (inpres) {
      const was = JSON.stringify(a);
      if (thinner === 'boundary') thinnestEnd = ends.find((x) => x > ext!.diameter) ?? Infinity;
      else first.vertical = thicker(first.vertical, nextWallBar(bars, a.vertical.diameter));
      if (thinnestEnd === Infinity) break;
      const again = settle();
      if (JSON.stringify(again.a) === was) break;
      ({ a, e } = again); iterations += again.iterations;
      continue;
    }
    const grown = thinner === 'boundary'
      ? { ...a, boundary: { ...ext!, diameter: [...ends].sort((p, q) => p - q).find((x) => x > ext!.diameter) ?? ext!.diameter } }
      : grownWallMesh(d.thickness, c.cover, a, 'vertical', nextWallBar(bars, a.vertical.diameter));
    if (JSON.stringify(grown) === JSON.stringify(a) || !wallBoundaryFits(d.length, d.thickness, c.cover, grown)) break;
    a = grown; iterations++;
    e = evaluate(d, c, a);
  }
  const proposed = a;
  const ad = adopted ?? proposed;
  const ev = adopted ? evaluate(d, c, ad) : e;
  const tMin = minimumWallThickness(d.unsupported ?? d.height, d.length, EDITION).thickness;
  const worst = (xs: number[]) => xs.reduce((w, x, i) => (x > xs[w]! ? i : w), 0);
  const ipm = worst(ev.pm), iout = worst(ev.out), ish = worst(ev.shear);
  const gov = wallShearGoverning(d.combos, ev.shear, ev.phiVn);

  const seis = c.seismic ? seisOf(ad) : null;
  const verifications: CheckLine[] = [
    ...((d.baseElements ?? 2) < 2 ? [check(WALL_MESH_CHECK, false, { clause: '', demand: String(d.baseElements ?? 0), capacity: '≥ 2' })] : []),
    ...(d.base && d.base.held < d.base.nodes ? [check('rcSheets.v.wallBase', false, { clause: '', demand: `${d.base.held} / ${d.base.nodes}`, capacity: `${d.base.nodes} / ${d.base.nodes}` })] : []),
    ...(c.pier ? [] : [check('rcSheets.v.wallPM', all(ev.pmOk), { clause: '§11.5.2, §22.4', demand: d.combos[ipm]?.combo ?? '', ratio: Math.max(0, ...ev.pm) })]),
    check('rcSheets.v.wallShear', all(ev.shearOk), { clause: '§11.5.4', demand: `${fmt(gov.vu)} kN`, capacity: `${fmt(gov.capacity)} kN`, ratio: gov.ratio }),
    check('rcSheets.v.wallOut', all(ev.outVOk) && all(ev.outHOk), { clause: '§11.5.1, §22.2', demand: d.combos[iout]?.combo ?? '', ratio: Math.max(0, ...ev.out) }),
    check('rcSheets.v.wallRhoL', ev.rhoL >= ev.rhoLMin - 1e-9, { clause: '§11.6', demand: `${fmt(ev.rhoLMin * 100, 3)} %`, capacity: `${fmt(ev.rhoL * 100, 3)} %`, ratio: ratioOf(ev.rhoLMin, ev.rhoL) }),
    check('rcSheets.v.wallRhoT', ev.rhoT >= ev.rhoTMin - 1e-9, { clause: '§11.6', demand: `${fmt(ev.rhoTMin * 100, 3)} %`, capacity: `${fmt(ev.rhoT * 100, 3)} %`, ratio: ratioOf(ev.rhoTMin, ev.rhoT) }),
    check('rcSheets.v.wallSpacing', ad.vertical.spacing <= ev.sMaxV + 1e-6 && ad.horizontal.spacing <= ev.sMaxH + 1e-6, { clause: '§11.7.2, §11.7.3', capacity: `V ≤ ${fmt(ev.sMaxV * 100, 0)} · H ≤ ${fmt(ev.sMaxH * 100, 0)} cm` }),
    check('rcSheets.v.wallCurtains', ad.curtains >= curtains, { clause: '§11.7.2.3', demand: `t = ${fmt(d.thickness * 100, 0)} cm`, capacity: String(ad.curtains) }),
    check('rcSheets.v.wallThickness', d.thickness >= tMin - 1e-6, { clause: '§11.3.1.1', demand: `${fmt(d.thickness * 100, 0)} cm`, capacity: `≥ ${fmt(tMin * 100, 0)} cm` }),
    ...(seis?.checks ?? []),
  ];
  const allOk = verifications.every((v) => v.ok);
  const generous = isGenerous(verifications);

  const combos: ComboTable = {
    headers: ['Pu', 'Mu', 'Vu', 'Mv', 'Mh'],
    rows: d.combos.map((k, i) => {
      const ratio = Math.max(ev.pm[i] ?? 0, ev.shear[i] ?? 0, ev.out[i] ?? 0);
      return { combo: k.combo, values: [fmt(k.pu, 1), fmt(k.mu, 1), fmt(k.vu, 1), fmt(k.muV, 1), fmt(k.muH, 1)], ratio, ok: ev.pmOk[i]! && ev.shearOk[i]! && ev.outVOk[i]! && ev.outHOk[i]!, ...(ev.strips[i] ? { strip: ev.strips[i] } : {}), ...(c.pier ? {} : { state: { n: k.pu, mx: 0, my: Math.abs(k.mu), ratio: ev.pm[i] ?? 0 } }) };
    }),
  };
  const boundaryLabel = ad.boundary && ad.boundary.count > 0 ? `${ad.boundary.count} Ø${ad.boundary.diameter}` : '—';
  const steps: StepGroup[] = [
    {
      title: 'rcSheets.g.data',
      steps: [
        { label: 'rcSheets.s.wallGeometry', formula: 'lw × hw × t', value: `${fmt(d.length)} × ${fmt(d.height)} m × ${fmt(d.thickness * 100, 0)} cm` },
        { label: 'rcSheets.s.materials', formula: "f'c · fy", value: `${fmt(c.mat.fc, 0)} · ${fmt(c.mat.fy, 0)} MPa` },
        { label: 'rcSheets.s.wallBase', formula: WALL_BASE_FORMULA, value: '' },
        { label: 'rcSheets.s.vu', formula: 'Vu', value: `${fmt(gov.vu)} kN (${gov.combo})` },
      ],
    },
    {
      title: 'rcSheets.g.wallShear',
      steps: [
        { label: 'rcSheets.s.vc', formula: "Vc = αc·√f'c·Acv", value: `${fmt(concrete[ish] ?? 0)} kN (${d.combos[ish]?.combo ?? ''})` },
        { label: 'rcSheets.s.wallRhoTReq', formula: 'ρt ≥ (Vu/φ − Vc)/(fy·Acv)', value: `${fmt(rhoTShear * 100, 3)} %` },
        { label: 'rcSheets.s.wallMin', formula: 'ρl,min · ρt,min (§11.6)', value: `${fmt(ev.rhoLMin * 100, 3)} · ${fmt(ev.rhoTMin * 100, 3)} %` },
        { label: 'rcSheets.s.wallVn', formula: "φVn = φ·min(Vc + ρt·fy·Acv; 0.66·√f'c·Acv)", value: `${fmt(gov.capacity)} kN`, ok: all(ev.shearOk) },
      ],
    },
    {
      title: 'rcSheets.g.wallFlexure',
      steps: [
        { label: 'rcSheets.s.wallBoundary', formula: 'As,ext (Pu, Mu)', value: boundaryLabel },
        ...(c.pier ? [] : [{ label: 'rcSheets.s.wallPM', formula: 'φMn(Pu) ≥ Mu', value: `${fmt(Math.max(0, ...ev.pm), 3)} (${d.combos[ipm]?.combo ?? ''})`, ok: all(ev.pmOk) }]),
        { label: 'rcSheets.s.wallOut', formula: 'Mv, Mh ≤ φMn (b = 1 m)', value: `${fmt(Math.max(0, ...ev.out), 3)}`, ok: all(ev.outVOk) && all(ev.outHOk) },
      ],
    },
    ...(seis ? [{ title: inpres ? 'rcSheets.g.seismic103' : 'rcSheets.g.seismic', steps: seis.steps }] : []),
    {
      title: 'rcSheets.g.proposal',
      steps: [
        { label: 'rcSheets.s.adopted', formula: wallLabel(ad), value: '' } as Step,
        adopted ? { label: 'rcSheets.s.adoptedByUser', value: '' } : { label: 'rcSheets.s.iterations', formula: 'ρ,min → As,ext → (Pu, Mu), Vu, (Mv, Mh)', value: String(iterations) },
        { label: 'rcSheets.s.wallScope', value: '' },
      ],
    },
  ];

  const row: WallRow = {
    family: 'wall', key: d.key, mat: c.mat, name: d.name, level: d.level, length: d.length, height: d.height, thickness: d.thickness, demand: d,
    req: { rhoL: ev.rhoLMin, rhoT: Math.max(ev.rhoTMin, rhoTShear), sMaxV: ev.sMaxV, sMaxH: ev.sMaxH, curtains, boundary: proposed.boundary ? `${proposed.boundary.count} Ø${proposed.boundary.diameter}` : '—' },
    proposed, adopted: ad, isAdopted: !!adopted, iterations: adopted ? 0 : iterations, verifications, combos,
    utilization: Math.max(0, ...ev.pm, ...ev.shear, ...ev.out),
    status: allOk ? (generous ? 'warn' : 'ok') : 'fail', generous, steps,
    cover: c.cover,
    hLap: tensionLap(c.mat, ad.horizontal.diameter),
    vLaps: verticalLaps(c, ad, !!c.seismic || wallInTension(d), code),
    ...(seis ? { seismic: seis } : {}),
    ...(c.tieDiameters ? { tieDiameters: c.tieDiameters } : {}),
    ...(c.minTieSpacing !== undefined ? { minTieSpacing: c.minTieSpacing } : {}),
  };
  if (allowedTie(c, wallTieRule(code)(Math.max(ad.vertical.diameter, ad.boundary?.diameter ?? 0))) === null) {
    const unlisted = wallTieListCheck(row, code);
    if (unlisted) { row.verifications.push(unlisted); row.status = 'fail'; }
  }
  return row;
}

/** Whether any combination pulls an end of the wall's section: its in-plane force less its moment over the section modulus. */
export const wallInTension = (d: Pick<WallDemand, 'length' | 'thickness' | 'combos'>): boolean =>
  d.combos.some((k) => Math.min(...wallEndStrips(k.pu, k.mu, d.length)) / d.thickness - (6 * Math.abs(k.muV)) / d.thickness ** 2 < -1e-9);

/**
 * The lap of each vertical bar diameter with the storey above or the footing's dowels, m: §25.5.5.1
 * of `code` in compression (a third longer under the f'c the clause covers), a class B tension lap
 * no shorter where an end is pulled or chapter 18 applies (§18.10.2.3).
 */
export function verticalLaps(c: Pick<WallContext, 'mat'>, ad: WallAdopted, tension: boolean, code?: CompressionLapCode): Array<{ dia: number; lap: number; tension: boolean }> {
  return [...new Set([ad.vertical.diameter, ...(ad.boundary ? [ad.boundary.diameter] : [])])].map((dia) => ({ dia, lap: verticalLap(c.mat, dia, tension, code), tension }));
}

export const verticalLap = (mat: Materials, dia: number, tension: boolean, code?: CompressionLapCode): number => {
  const compression = compressionLap(mat, dia, code);
  return tension ? Math.max(tensionLap(mat, dia), compression) : compression;
};
