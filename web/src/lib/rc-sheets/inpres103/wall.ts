import { bucklingLeg, clauses103, concreteRange, limitedMost, type Settings103 } from '../../codes/inpres103/basis';
import {
  EDGE_STOREYS, END_SHARE, HELD_103, ONE_CURTAIN_R, TWO_CURTAINS_AXIS, confinedLength, confinedSpacing, criticalAxis, criticalThickness, dualDynamic, edgeArea, edgeSlenderness, holdingOf,
  leastWeb, meshSpacing, momentEnvelope, shearArea, shearEnvelope, sliding, squatUnder, stockyFactor, thickestVertical, twoCurtainsBy, verticalRatios, wallAsh, wallDynamic, wallHinge, wallOverstrength, wallR,
  wallShearDemand, wallShearMost, wallVc, wallVs,
} from '../../codes/inpres103/wall';
import { barArea, roundDown } from '../bars';
import type { Fmt } from '../format';
import { allowedTie, check, ratioOf, tieDiametersOf, tieFloorOf, type CheckLine, type Step, type WallAdopted } from '../types';
import { wallTieRule } from '../wall-detail';
import { wallVerticalBars } from '../wall-member';
import type { WallComboForces, WallContext, WallDemand } from '../wall-row';
import type { WallBoundaryHoops, WallSeismic } from '../wall-seismic';
import { wallStrength } from './section';
import type { WallPlace103 } from './types';

type Bar103 = { x: number; y: number; area: number; dia: number; edge: boolean };

/** What a storey of a wall gives the ones over it and its system. */
export interface WallCapacity103 {
  phi: number; vu: number; omega: number; capped: boolean; hinge: boolean; axis: number; /** Its section's length, m. */ lw: number;
  /** Mn at the largest axial force of the earthquake's combinations, kN·m. */
  mn: number;
  /** The vertical bars, cm². */
  steel: number;
}

export interface WallShort103 { inPlane: boolean; vertical: boolean; horizontal: boolean }
export interface Wall103 { checks: CheckLine[]; steps: Step[]; seismic: WallSeismic; short: WallShort103; twoCurtains: boolean }

/** Alone, a storey of a wall is a wall of one storey whose earthquake its combinations do not tell apart. */
const placeOf = (d: WallDemand, c: WallContext): WallPlace103 | undefined => c.wall103 ?? (d.combos.some((k) => k.seismic) ? undefined : { building: 1, storeys: 1, storey: 1, height: c.wallHeight ?? d.height, above: 0, quake: { m: 0, v: 0 }, gravity: 0, share: 1, head: 0 });

export const verticalBars103 = (d: Pick<WallDemand, 'length' | 'thickness'>, cover: number, a: WallAdopted): Bar103[] =>
  wallVerticalBars(d.length, d.thickness, cover, a).map((b) => ({ x: b.x, y: b.y, area: b.area * 1e4, dia: b.boundary ? a.boundary!.diameter : a.vertical.diameter, edge: !!b.boundary }));

const pitchOf = (edge: NonNullable<WallAdopted['boundary']>): number => edge.pitch ?? Math.max(0.05, (2 * edge.diameter) / 1000);
/** The steel of a wall's edge over the concrete it stands in, where its bars are densest. */
export function edgeDensity103(a: WallAdopted, thickness: number): number {
  const edge = a.boundary && a.boundary.count > 0 ? a.boundary : null, bar = edge?.diameter ?? a.vertical.diameter, apart = edge && edge.count > a.curtains ? pitchOf(edge) : a.vertical.spacing;
  return (a.curtains * barArea(bar) * 1e-4) / (thickness * apart);
}

const EDGE_PITCH = 0.1;
/** The pitch of a wall's concentrated bars, m: no denser than 3.5.4 lets the steel be. */
export const edgePitch103 = (fy: number, thickness: number, curtains: number) => (dia: number): number =>
  Math.max(EDGE_PITCH, Math.ceil((curtains * barArea(dia)) / (thickness * verticalRatios('2021', 25, fy).most * 1e4) * 100 - 1e-9) / 100);

/** Of the project's bars, those 3.5.4 (d) lets stand in a wall of this thickness; the thinnest where none does. */
export function wallBars103(list: readonly number[], s: Settings103, thickness: number): number[] {
  const kept = list.filter((x) => x <= thickestVertical(s.ductility, thickness) + 1e-9);
  return kept.length ? kept : [Math.min(...list)];
}

/** What a wall starts from, before its axis is known: the curtains and the meshes. */
export function wallStart103(d: WallDemand, c: WallContext): { curtains: 1 | 2; rhoL: number; rhoT: number; sMaxV: number; sMaxH: number } {
  const s = c.seismic!.inpres!, { fc, fy } = c.mat, most = meshSpacing(d.length, d.thickness);
  const slim = (placeOf(d, c)?.storeys ?? 1) >= EDGE_STOREYS && wallR(s) > ONE_CURTAIN_R + 1e-9;
  return { curtains: twoCurtainsBy(s.edition, d.thickness) || slim ? 2 : 1, rhoL: Math.max(leastWeb(fy), verticalRatios(s.edition, fc, fy).web), rhoT: leastWeb(Math.min(fy, 500)), sMaxV: most.vertical, sMaxH: most.horizontal };
}

const quakeOf = (d: WallDemand): WallComboForces[] => d.combos.filter((k) => k.seismic);

export function wallInpres103(d: WallDemand, c: WallContext, a: WallAdopted, fmt: Fmt): Wall103 {
  const s = c.seismic!.inpres!, e = s.edition, cl = clauses103(s).wall, place = placeOf(d, c), { fc, fy } = c.mat, fyt = Math.min(fy, 500);
  const t = d.thickness, L = d.length, lw = place?.coupled?.whole ?? place?.whole?.lw ?? L, hw = place?.height ?? d.height, aspect = hw / lw, ag = L * t;
  const quake = quakeOf(d), pus = (quake.length ? quake : d.combos).map((k) => k.pu), puMax = Math.max(...pus, 0), puMin = Math.min(...pus, puMax);
  const bars = verticalBars103(d, c.cover, a), own103 = bars.reduce((x, b) => x + b.area, 0), steel = place?.section?.steel ?? own103, rhoOf = (m: { diameter: number; spacing: number }) => (a.curtains * barArea(m.diameter) * 1e-4) / (m.spacing * t);
  const hinge = !place || place.above < wallHinge(e, lw, hw) - 1e-6, critical = !!place && !place.critical;

  const own = place?.section ? { mn: place.section.mn, c: place.axis ?? 0 } : wallStrength(L, t, bars, { fc, fy }, puMax);
  const asked = place?.quake.m ?? 0, phi = place?.coupled?.phi ?? place?.critical?.phi ?? (asked > 1e-6 ? wallOverstrength(own.mn, asked) : 1);
  const omega = place ? dualDynamic(wallDynamic(place.building), place.share) : 1, stocky = aspect <= 1 + 1e-9, factor = stocky ? stockyFactor(aspect, phi, omega) : phi * omega;
  const ve = place?.coupled ? place.coupled.part * place.coupled.v : place?.quake.v ?? 0, vg = place?.gravity ?? 0, dual = !!place && place.share < 1 - 1e-9;
  const demand = wallShearDemand(s, { ve, vg, factor, ...(dual && !critical && place.critical ? { base: { v: place.critical.vu, share: shearEnvelope(place.above, hw) } } : {}) });
  const usual = Math.max(0, ...quake.map((k) => Math.abs(k.vu))), vu = Math.max(demand.vu, usual);
  const most = wallShearMost(s, fc, { hinge, phi }), elsewhere = wallShearMost(s, fc, { hinge: false, phi }), top = Math.min(most.value, elsewhere.value);
  const sheared = place?.whole?.web ?? L, acv = shearArea(t, sheared), voe = wallShearDemand(s, { ve, vg, factor: phi }).vu, whole = stocky ? voe : vu;
  const flat = quake.reduce((w, k) => (Math.abs(k.vu) > 1e-6 && Math.abs(k.mu / k.vu) > w.mu / w.vu ? { mu: Math.abs(k.mu), vu: Math.abs(k.vu) } : w), { mu: 0, vu: 1 });
  const vc = stocky ? 0 : wallVc(s, { fc, pu: puMin, ag, lw: sheared, ...flat }, hinge) * acv * 1000, vs = wallVs(a.curtains * barArea(a.horizontal.diameter), fyt, sheared, a.horizontal.spacing), vn = vc + vs;

  const zone = END_SHARE * L, inEnd = (b: Bar103) => L / 2 - Math.abs(b.x) <= zone + 1e-9, ends = bars.filter(inEnd).reduce((x, b) => x + b.area, 0) / 2, web = own103 - 2 * ends;
  const rho = { end: (ends * 1e-4) / (zone * t), web: (web * 1e-4) / ((L - 2 * zone) * t), across: rhoOf(a.horizontal) }, limits = verticalRatios(e, fc, fy);
  const edge = a.boundary && a.boundary.count > 0 ? a.boundary : null, pitch = edge ? pitchOf(edge) : a.vertical.spacing, rows = edge ? Math.ceil(edge.count / a.curtains) : 0, dense = edgeDensity103(a, t);
  const least = { end: hinge ? limits.end : limits.above, web: hinge ? Math.max(limits.web, limits.webOfEnd * rho.end) : limits.above }, stiffened = !!place?.whole?.edge;
  const thickest = Math.max(a.vertical.diameter, edge?.diameter ?? 0), dbMost = thickestVertical(s.ductility, t);
  const mesh = meshSpacing(L, t);

  const axis = hinge && quake.length ? place?.axis ?? own.c : 0, cc = criticalAxis(s, phi, lw), limitedCore = s.ductility === 'limited', confined = axis > (limitedCore ? TWO_CURTAINS_AXIS : 1) * cc + 1e-9;
  const slim = hinge && (place?.storeys ?? 1) >= EDGE_STOREYS;
  const two = twoCurtainsBy(e, t) || axis > TWO_CURTAINS_AXIS * cc + 1e-9 || (slim && wallR(s) > ONE_CURTAIN_R + 1e-9);

  const holding = holdingOf(s.ductility, fy), held = a.curtains === 2 && dense > holding.from + 1e-9, webHeld = a.curtains === 2 && rhoOf(a.vertical) > holding.from + 1e-9;
  const reach = edge ? Math.min(L / 2, c.cover + (a.horizontal.diameter + edge.diameter / 2) / 1000 + (rows - (edge.corner ? 1 : 0)) * pitch + pitch / 2) : zone;
  const core = confined ? Math.min(L / 2, confinedLength(e, axis, cc)) : 0, length = Math.max(core, held ? reach : 0);
  const bar = edge && ((edge.corner && core <= reach + 1e-9) || edge.diameter < a.vertical.diameter) ? 'boundary' as const : 'vertical' as const, thinnest = bar === 'boundary' ? edge!.diameter : a.vertical.diameter;
  const tieLeast = Math.max(wallTieRule('cirsoc201-2025')(thickest), thickest / 4), pool = tieDiametersOf(c).filter((x) => x >= tieLeast - 1e-9), floor = tieFloorOf(c);
  const terms = [
    ...(confined ? confinedSpacing(s.ductility, thinnest, t) : []),
    ...(held ? [{ name: `${hinge ? holding.hinge : holding.above}·db`, value: ((hinge ? holding.hinge : holding.above) * thinnest) / 1000 }] : []),
  ];
  const widest = terms.length ? terms.reduce((p, q) => (q.value < p.value ? q : p)) : null, spacing = widest ? Math.max(floor, roundDown(widest.value, 0.005)) : 0;
  const across = Math.max(0.05, t - 2 * c.cover), along = Math.max(0.05, length - c.cover), legsAcross = Math.max(2, Math.ceil(along / HELD_103.apart - 1e-9) + 1);
  const ash = confined ? wallAsh(s, { c: axis, lw, ratio: (core * t) / (Math.max(0.05, core - c.cover) * across), fc, fyt }) * spacing * 1e4 : 0, ate = held && hinge ? bucklingLeg(barArea(edge?.diameter ?? a.vertical.diameter), fy, fyt, spacing, edge?.diameter ?? a.vertical.diameter) : 0;
  const holds = (dia: number) => legsAcross * barArea(dia) >= ash * along - 1e-9 && 2 * barArea(dia) >= ash * across - 1e-9 && barArea(dia) >= ate - 1e-9;
  const tie = pool.find(holds), hoops: WallBoundaryHoops | null = widest ? { dia: tie ?? pool.at(-1) ?? tieDiametersOf(c).at(-1)!, spacing, legsAcross, legsAlong: 2, clause: confined ? cl.confinement : cl.holding } : null;
  const webTie = allowedTie(c, Math.max(wallTieRule('cirsoc201-2025')(a.vertical.diameter), a.vertical.diameter / 4));

  const cm = (x: number, n = 0) => `${fmt(x * 100, n)} cm`, pct = (x: number) => `${fmt(x * 100, 2)} %`, kn = (x: number) => `${fmt(x)} kN`, range = concreteRange(e), name = e === '2021' ? 'R' : 'μ';
  const bcr = criticalThickness(s, { lw, hw, ln: d.unsupported ?? d.height, rhoEnd: rho.end, fc, fy, oneCurtain: a.curtains === 1 }), edgeB = Math.max(t, place?.whole?.edge?.b ?? 0), slenderness = edgeSlenderness(s), clear = d.unsupported ?? d.height;
  const edgeOk = t >= bcr.value - 1e-9 || (edgeB >= bcr.value - 1e-9 && (place!.whole!.edge!.area >= edgeArea(bcr.value, lw) - 1e-9));
  const squat = aspect < squatUnder(e) - 1e-9 && critical && quake.length > 0, slide = squat ? sliding(e, { voe, asw: web, af: Math.max(axis, own.c) * t, fc, fy, phi, r: wallR(s) }) : null;
  const base = !d.segment?.cut && place?.critical, kept = base ? momentEnvelope(place.above, lw, hw, dual ? place.head : 0) * base.mn : 0;

  const ok = {
    rhoEnd: stiffened || rho.end >= least.end - 1e-6, rhoWeb: rho.web >= least.web - 1e-6 && rho.web >= leastWeb(fy) - 1e-6, dense: Math.max(dense, rho.web) <= limits.most + 1e-6, bar: thickest <= dbMost + 1e-9,
    across: rho.across >= leastWeb(fyt) - 1e-6, spacing: a.vertical.spacing <= mesh.vertical + 1e-6 && a.horizontal.spacing <= mesh.horizontal + 1e-6, shear: vu <= vn * (1 + 1e-6), most: whole <= top * acv * 1000 * (1 + 1e-6),
    hoops: !hoops || (tie !== undefined && widest!.value >= floor - 1e-9), slide: !slide || slide.diagonal <= 1e-6, frame: !!place && Number.isFinite(phi) && Number.isFinite(vu),
    curtail: !base || steel >= base.steel - 1e-6 || own.mn >= kept - 1e-6,
  };
  const basis103 = { ends: cl.ends, laps: cl.laps, confinement: cl.confinement };
  if (!ok.frame) {
    const line = check('rcSheets.inpres.v.frame', false);
    return { checks: [line], steps: [], short: { inPlane: false, vertical: false, horizontal: false }, twoCurtains: two, seismic: { twoCurtains: two, sigma: 0, special: false, c: 0, boundaryLength: 0, hoops: null, anchorEnds: true, checks: [line], steps: [], basis103 } };
  }
  const checks: CheckLine[] = [
    check('rcSheets.inpres.v.wallMost', ok.most, { clause: cl.most, demand: `Vu = ${kn(whole)}`, capacity: `${top < most.value - 1e-9 ? elsewhere.text : most.text}·0.8·bw·Lw = ${kn(top * acv * 1000)}`, ratio: ratioOf(whole, top * acv * 1000) }),
    check('rcSheets.inpres.v.wallShear', ok.shear, { clause: `${cl.shear}, ${hinge ? cl.vc : cl.vcAbove}`, demand: `Vu = ${kn(vu)}`, capacity: `Vc + Vs = ${fmt(vc)} + ${kn(vs)}`, ratio: ratioOf(vu, vn) }),
    ...(slide ? [check('rcSheets.inpres.v.wallSliding', ok.slide, { clause: '3.9.1', demand: slide.diagonal > 0 ? `VoE = ${kn(voe)} → Rd·(VoE − Vd − Vf) = ${kn(slide.diagonal)}` : `VoE = ${kn(voe)}`, capacity: `Vd + Vf = ${fmt(slide.dowel)} + ${kn(slide.friction)}${slide.rd <= 0 ? ' · Rd ≤ 0' : ''}`, ...(slide.rd > 0 ? { ratio: ratioOf(voe, slide.dowel + slide.friction) } : {}) })] : []),
    check('rcSheets.inpres.v.wallEnds', ok.rhoEnd && ok.rhoWeb, { clause: cl.steel, demand: `${stiffened ? '' : `ρle ≥ ${pct(least.end)} · `}ρl ≥ ${pct(Math.max(least.web, leastWeb(fy)))}`, capacity: `${stiffened ? '' : `${pct(rho.end)} · `}${pct(rho.web)}`, ratio: Math.max(stiffened ? 0 : ratioOf(least.end, rho.end), ratioOf(Math.max(least.web, leastWeb(fy)), rho.web)) }),
    check('rcSheets.v.rhoMax', ok.dense, { clause: cl.steelMost, demand: pct(Math.max(dense, rho.web)), capacity: `≤ 16/fy = ${pct(limits.most)}` }),
    check('rcSheets.inpres.v.wallBar', ok.bar, { clause: cl.bar, demand: `Ø${thickest}`, capacity: `≤ b/${s.ductility === 'full' ? 10 : 8} = ${fmt(dbMost, 0)} mm` }),
    ...(base ? [check('rcSheets.inpres.v.wallCurtail', ok.curtail, { clause: dual ? '4.3.1' : cl.curtail, demand: steel >= base.steel - 1e-6 ? `As ≥ ${fmt(base.steel)} cm²` : `Mn ≥ ${fmt(kept)} kN·m`, capacity: steel >= base.steel - 1e-6 ? `${fmt(steel)} cm²` : `${fmt(own.mn)} kN·m`, ratio: steel >= base.steel - 1e-6 ? ratioOf(base.steel, steel) : ratioOf(kept, own.mn) })] : []),
    check('rcSheets.inpres.v.wallMesh', ok.across && ok.spacing, { clause: cl.web, demand: `ρh ≥ 0.70/fy = ${pct(leastWeb(fyt))} · V ≤ ${cm(mesh.vertical)} · H ≤ ${cm(mesh.horizontal)}`, capacity: `${pct(rho.across)} · V ${cm(a.vertical.spacing, 1)} · H ${cm(a.horizontal.spacing, 1)}`, ratio: ratioOf(leastWeb(fyt), rho.across) }),
    check('rcSheets.inpres.v.wallCurtains', !two || a.curtains === 2, { clause: cl.curtains, demand: two ? (twoCurtainsBy(e, t) ? `b = ${cm(t)}` : axis > TWO_CURTAINS_AXIS * cc ? `c = ${cm(axis)} > 0.8·cc = ${cm(0.8 * cc)}` : `${name} > ${ONE_CURTAIN_R}`) : '—', capacity: String(a.curtains) }),
    ...(slim ? [
      check('rcSheets.inpres.v.wallEdge', edgeOk, { clause: cl.edge, demand: `bcr = ${cm(bcr.value, 1)}`, capacity: edgeB > t ? `b = ${cm(edgeB, 1)} · Awb = ${fmt(place!.whole!.edge!.area * 1e4, 0)} ≥ ${fmt(edgeArea(bcr.value, lw) * 1e4, 0)} cm²` : `b = ${cm(t, 1)}`, ratio: ratioOf(bcr.value, edgeB) }),
      check('rcSheets.inpres.v.wallSlender', edgeB >= slenderness * clear - 1e-9, { clause: cl.slender, demand: `b/Ln = ${fmt(edgeB / clear, 3)}`, capacity: `≥ ${fmt(slenderness, 3)}`, ratio: ratioOf(slenderness * clear, edgeB) }),
    ] : []),
    ...(hoops ? [check(confined ? 'rcSheets.v.wallBoundaryAsh' : 'rcSheets.inpres.v.wallHeld', ok.hoops, {
      clause: hoops.clause, demand: confined ? `c = ${cm(axis)} > cc = ${cm(cc)} → Ash ≥ ${fmt(ash * along)} · ${fmt(ash * across)} cm²` : `ρl = ${pct(dense)} > ${s.ductility === 'full' ? 2 : 3}/fy${ate > 0 ? ` → Ate ≥ ${fmt(ate)} cm²` : ''}`,
      capacity: tie === undefined ? `> ${tieDiametersOf(c).map((x) => `Ø${x}`).join(' ')}` : `Ø${hoops.dia} c/${fmt(spacing * 100, 1)}`,
    })] : []),
    check('rcSheets.e060.v.concrete', fc >= range.min - 1e-9 && fc <= range.max + 1e-9 && fy <= 420 + 1e-9, { clause: '1.2', demand: `f'c = ${fmt(fc, 0)} · fy = ${fmt(fy, 0)} MPa`, capacity: `${range.min} … ${range.max} · ≤ 420` }),
    ...(s.ductility === 'limited' && s.r !== undefined ? [check('rcSheets.inpres.v.reduction', s.r <= limitedMost(e) + 1e-9, { clause: cl.reduction, demand: `${name} = ${fmt(s.r, 1)}`, capacity: `≤ ${fmt(limitedMost(e), 1)}` })] : []),
  ];
  const steps: Step[] = [
    ...(quake.length ? [
      { label: 'rcSheets.inpres.s.wallFactor', formula: `${place!.coupled ? 'φow = (ΣMow + PoE·LT)/ΣME' : 'φow = 1.40·Mn/ME'} (${place!.coupled ? '3.8.2.2' : cl.overstrength})`, value: critical && !place!.coupled ? `1.40·${fmt(own.mn)}/${fmt(asked)} = ${fmt(phi)}` : fmt(phi) },
      { label: 'rcSheets.inpres.s.wallDynamic', formula: dual ? `ωv* = 1 + (ωv − 1)·ηv, ηv = ${fmt(place!.share)} (4.3.2.1)` : `ωv, n = ${place!.building} (${cl.shear})`, value: fmt(omega) },
      { label: 'rcSheets.e060.s.capacityShear', formula: demand.byEnvelope ? 'Vu ≥ Vu,w · Fig. 4.3 (4.3.2.2)' : demand.capped ? `Vu = ${e === '2021' ? '(R/1.5·VE + VG)' : 'μ·VE'}/0.85 (${cl.shear})` : `Vu = ${stocky ? 'φow·hw/Lw' : 'φow·ωv'}·VE${e === '2021' ? ' + VG' : ''} (${stocky ? '3.9.2' : cl.shear})`, value: kn(vu) },
    ] : []),
    { label: 'rcSheets.inpres.s.wallHinge', formula: e === '2021' ? `max(Lw; hw/6) ≤ 2·Lw (${cl.hinge})` : `max(Lw; hw/6) (${cl.hinge})`, value: `${cm(wallHinge(e, lw, hw))}${hinge ? '' : ` < ${cm(place!.above)}`}` },
    { label: 'rcSheets.s.vc', formula: `Vc = vc·0.8·bw·Lw (${stocky ? '3.9.2' : hinge ? cl.vc : cl.vcAbove})`, value: kn(vc) },
    ...(hinge && quake.length ? [{ label: 'rcSheets.inpres.s.wallAxis', formula: `cc = ${e === '2021' ? (limitedCore ? '0.10' : '0.05') : '0.30/μ'}·φow·Lw (${cl.confinement})`, value: `c = ${cm(axis)} ${axis > cc ? '>' : '≤'} ${cm(cc)}` }] : []),
    ...(place?.coupled ? [{ label: 'rcSheets.inpres.s.coupling', formula: `A = PoE·LT/(PoE·LT + ΣMow) (3.1.2)`, value: fmt(place.coupled.degree) }] : []),
    ...(slim ? [{ label: 'rcSheets.inpres.s.wallThickness', formula: `bcr, kcr = ${fmt(bcr.kcr)}, ξ = ${fmt(bcr.xi, 3)} (${cl.edge})`, value: cm(bcr.value, 1) }] : []),
  ];
  const seismic: WallSeismic = {
    twoCurtains: two, sigma: 0, special: confined, c: axis, boundaryLength: hoops ? length : 0, hoops, anchorEnds: true, checks, steps, basis103,
    ...(widest && widest.value < floor - 1e-9 ? { underFloor: { byBars: widest.name.endsWith('db'), bar } } : {}),
    ...(webHeld && webTie !== null ? { web: { along: 2 * a.vertical.spacing <= HELD_103.apart + 1e-9 ? 2 * a.vertical.spacing : a.vertical.spacing, up: (hinge ? holding.hinge : holding.above) * a.vertical.diameter / 1000, dia: webTie, clause: cl.holding } } : {}),
    capacity: { phi, vu, omega, capped: demand.capped, hinge, axis, lw, mn: own.mn, steel },
  };
  return {
    checks, steps, seismic, twoCurtains: two,
    short: { inPlane: !ok.rhoEnd || !ok.curtail, vertical: !ok.rhoWeb || !ok.slide || a.vertical.spacing > mesh.vertical + 1e-6, horizontal: !ok.across || !ok.shear || a.horizontal.spacing > mesh.horizontal + 1e-6 },
  };
}
