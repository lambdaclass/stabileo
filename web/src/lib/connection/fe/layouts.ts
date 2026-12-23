/**
 * Each connection of a joint placed in space for the engine: its plates and bolts with the
 * dimensions the typologies give them (`endPlateLayout`, `shearTabLayout`, `spliceLayout`,
 * `basePlateLayout`) or the ones stated, and each seam welded or bolted as the connection says. A
 * layout fills the draft and answers null, or the key of why the connection cannot be laid out.
 */
import { basePlateLayout } from '../typology/base';
import { endPlateLayout } from '../typology/end-plate';
import { shearTabLayout } from '../typology/shear-tab';
import { spliceLayout } from '../typology/splice';
import { profileSection } from '../../joint-study/sections';
import { BASE_FRICTION, DEFAULT_PEDESTAL, sizingBolts, type CleatConnection, type BasePlateConnection, type EndPlateConnection, type FinPlateConnection, type SpliceConnection, type WeldedConnection } from '../../joint-study/connections';
import { ANCHOR_EMBEDMENT, MM, MPA, add, anchor, bolt, connectedWall, cross, depthOf, dot, lapSeam, neg, outOf, outlineCentre, rectangle, sameSection, scale, seam, sized, sub, supportFace, unit, sameRun, type Draft, type FeJointMember, type SupportFace } from './layout-kit';
import type { Vec3 } from './types';

const BEAM_GAP = 0.01;
/** How far a flush end plate reaches past the flanges, mm. */
const FLUSH = 10;
/** The height of a rib at the edge of a base plate, over its height at the column. */
const RIB_TIP = 0.35;
const CLEAT_CLEARANCE = 0.01;
const WELD_MARGIN = 5;

/** `support` and what goes on through the joint as the same member. */
export const alongWith = (d: Draft, main: FeJointMember, support: FeJointMember) =>
  d.spec.members.filter((m) => m !== main && (m === support || sameRun(m, support)));

interface Seat {
  /** The normal of the plane the member ends on, out of what carries it. */
  n: Vec3;
  /** From the joint to that plane, along the normal. */
  distance: number;
  up: Vec3;
  lat: Vec3;
  cos: number;
  stretch: number;
  skew: number;
  face: SupportFace | null;
}

/**
 * Where a member ends: on the face of what carries it, or, when that has no face towards it, on
 * the plane that halves the angle between the two (an apex, a splice of members that meet).
 */
function seatOf(main: FeJointMember, support: FeJointMember): Seat | string {
  const dir = outOf(main);
  const face = supportFace(support, dir);
  const mate = dot(dir, outOf(support)) < -0.3;
  if (!face && !mate) return 'jointFe.unsupported.support';
  const n = face ? face.normal : unit(sub(dir, outOf(support)));
  const cos = dot(dir, n);
  const up = unit(add(main.axes[2], n, -dot(main.axes[2], n))), lat = cross(up, n);
  const stretch = dot(main.axes[2], up), skew = Math.abs(dot(main.axes[1], lat));
  if (cos < 0.5 || stretch < 0.5 || skew < 0.98) return 'jointFe.unsupported.skew';
  return { n, distance: face?.distance ?? 0, up, lat, cos, stretch, skew, face };
}

/** Stiffeners between the flanges of an I that carries a member on its flange, at the level of that member's flanges. */
function stiffen(d: Draft, tag: (part: string) => string, main: FeJointMember, support: FeJointMember, seat: Seat, centre: Vec3) {
  const c = support.section!, along = support.axes[0];
  if (!seat.face || seat.face.web || c.shape !== 'i' || Math.abs(dot(seat.up, along)) <= 0.99) return;
  const { d: depth, tf } = sized(main.section!);
  const mid = dot(sub(centre, d.spec.origin), along), level = ((depth - tf) * MM) / 2 / seat.stretch;
  [level, -level].forEach((z, k) => [1, -1].forEach((side, j) => {
    const start = add(add(add(d.spec.origin, along, mid + dot(seat.up, along) * z), support.axes[1], (side * c.tw) / 2), support.axes[2], -(c.h / 2 - c.tf));
    d.plates.push({ id: tag(`stiffener${k}${j}`), origin: start, u: scale(support.axes[1], side), v: support.axes[2], outline: rectangle((c.b - c.tw) / 2, c.h - 2 * c.tf), thickness: tf * MM, steel: d.plateSteel });
  }));
}

/**
 * An end plate on the face of what carries the member, or between two members that meet. The
 * plate lies on the face (on the plane between the two), so a member that arrives inclined is cut
 * by it and the plate and its rows stretch with the cut.
 */
export function layEndPlate(d: Draft, c: EndPlateConnection): string | null {
  const main = d.of(c.member), support = d.of(c.to), { spec } = d;
  if (!main?.section || !support?.section || main === support) return 'jointFe.unsupported.support';
  const section = main.section, t = c.plateT * MM;
  if (section.shape === 'angle' || section.shape === 'flat') return 'jointFe.unsupported.mainShape';
  const seat = seatOf(main, support);
  if (typeof seat === 'string') return seat;
  const { n, distance, up, lat, cos, stretch, skew, face } = seat;
  if (!face && (section.shape !== 'i' || support.section.shape !== 'i')) return 'jointFe.unsupported.mainShape';
  if (!face && c.join.by === 'weld') return 'jointFe.unsupported.platesWelded';
  const dir = outOf(main), fastened = sizingBolts(c.join), s = sized(section);
  const auto = endPlateLayout(s, { boltD: fastened.d, rows: fastened.rows });
  const g = c.gauge ?? auto.g, bp = c.width ?? auto.bp, hp = c.height ?? auto.hp;
  if (hp < s.d || bp < g + 2 * fastened.d || g < s.tw + 2 * fastened.d) return 'jointFe.unsupported.plateSize';
  const extension = c.extension ?? 'both', haunch = c.haunch ?? null;
  const ext = (hp - s.d) / 2;
  const extTop = extension === 'both' || extension === 'top' ? ext : FLUSH, extBottom = extension === 'both' || extension === 'bottom' ? ext : FLUSH;
  const below = haunch ? haunch.depth * stretch : 0;
  if (haunch && (!face || haunch.depth <= 0 || haunch.length <= 0)) return 'jointFe.unsupported.haunch';
  const top = s.d / 2 + extTop, bottom = -(s.d / 2 + below + extBottom);
  const rowsZ = [
    ...auto.rowsZ.filter((z) => Math.abs(z) < s.d / 2),
    ...(extTop >= 2 * fastened.d ? [s.d / 2 + extTop / 2] : []),
    ...(extBottom >= 2 * fastened.d ? [-(s.d / 2 + below + extBottom / 2)] : []),
    ...(haunch && below >= 4 * fastened.d ? [-(s.d / 2 + below / 2)] : []),
  ].sort((a, b) => b - a);
  const lift = (top + bottom) / 2;
  const width = (bp * MM) / skew, height = ((top - bottom) * MM) / stretch;
  if (face?.web && Math.max(width, section.b / skew) > face.clear) return 'jointFe.unsupported.webClearance';

  const tag = (part: string) => d.name(c, part);
  const [offY, offZ] = outlineCentre(section);
  const centre = add(add(add(spec.origin, main.axes[1], offY), main.axes[2], offZ), dir, (distance + t / 2) / cos);
  const corner = (p: Vec3) => add(add(p, lat, -width / 2), up, (lift * MM) / stretch - height / 2);
  d.plate(tag('endPlate'), corner(centre), lat, up, width, height, t);
  if (c.join.by === 'bolts') {
    const { d: boltD, grade } = c.join;
    rowsZ.forEach((z, r) => [-g / 2, g / 2].forEach((x, k) => d.bolts.push(bolt(tag(`b${r}${k}`), add(add(centre, lat, x * MM), up, (z * MM) / stretch), n, boltD, grade))));
  }
  const start = (distance + t) / cos;
  d.members.push(d.member(main, start, Math.max(1.5 * depthOf(section), (haunch?.length ?? 0) * MM + depthOf(section)), cos > 1 - 1e-9 ? undefined : [add(centre, n, t / 2), n]));
  if (haunch && section.shape === 'i') {
    const hh = haunch.depth * MM, lh = haunch.length * MM, z = main.axes[2];
    const under = add(spec.origin, z, -section.h / 2);
    const reach = (distance + t - dot(sub(under, spec.origin), n)) / dot(dir, n);
    const foot = add(under, dir, reach), low = add(foot, up, -hh), far = add(foot, dir, lh);
    const uv = (p: Vec3): [number, number] => [dot(sub(p, foot), dir), dot(sub(p, foot), z)];
    d.plates.push({ id: tag('haunchWeb'), origin: foot, u: dir, v: z, outline: [[0, 0], uv(low), uv(far)], thickness: section.tw, steel: d.plateSteel });
    const slope = unit(sub(far, low));
    d.plates.push({ id: tag('haunchFlange'), origin: add(low, lat, -section.b / 2), u: slope, v: lat, outline: rectangle(Math.hypot(...sub(far, low)), section.b), thickness: section.tf, steel: d.plateSteel });
  }
  d.weldEnd(main, tag('endPlate'), c.flangeWeld, c.webWeld);

  if (!face) {
    const mdir = outOf(support), mcos = -dot(mdir, n);
    if (mcos < 0.5) return 'jointFe.unsupported.skew';
    const mcentre = add(spec.origin, mdir, t / 2 / mcos);
    d.plate(tag('endPlate2'), corner(mcentre), lat, up, width, height, t);
    d.members.push(d.member(support, t / mcos, 1.5 * depthOf(support.section), [add(mcentre, n, -t / 2), neg(n)]));
    d.weldEnd(support, tag('endPlate2'), c.flangeWeld, c.webWeld);
    d.carry(support);
    return null;
  }
  const carriers = alongWith(d, main, support);
  if (c.join.by === 'weld') for (const o of carriers) d.seams.push(lapSeam(tag('endPlate'), `m${o.id}`, c.join));
  if (c.stiffeners) stiffen(d, tag, main, support, seat, centre);
  d.carry(...carriers);
  return null;
}

/**
 * A member welded by its end straight to the face of what carries it, its flanges with one weld
 * and its web with another; or two members that meet cut on the plane between them and welded
 * edge to edge.
 */
export function layWelded(d: Draft, c: WeldedConnection): string | null {
  const main = d.of(c.member), support = d.of(c.to), { spec } = d;
  if (!main?.section || !support?.section || main === support) return 'jointFe.unsupported.support';
  const section = main.section;
  if (section.shape === 'flat') return 'jointFe.unsupported.mainShape';
  if (support.section.shape === 'pipe') return layOnTube(d, c, main, support);
  const seat = seatOf(main, support);
  if (typeof seat === 'string') return seat;
  const { n, distance, cos, skew, face } = seat;
  const dir = outOf(main);
  if (!face) {
    if (!sameSection(section, support.section)) return 'jointFe.unsupported.spliceSections';
    d.members.push(d.member(main, 0, 1.5 * depthOf(section), [spec.origin, n]));
    d.members.push(d.member(support, 0, 1.5 * depthOf(support.section), [spec.origin, neg(n)]));
    d.seams.push({ part: `m${main.id}`, to: `m${support.id}`, kind: 'butt' });
    d.carry(support);
    return null;
  }
  if (face.web && section.b / skew > face.clear) return 'jointFe.unsupported.webClearance';
  const [offY, offZ] = outlineCentre(section);
  const centre = add(add(add(spec.origin, main.axes[1], offY), main.axes[2], offZ), dir, distance / cos);
  d.members.push(d.member(main, distance / cos, 1.5 * depthOf(section), cos > 1 - 1e-9 ? undefined : [add(spec.origin, n, distance), n]));
  const carriers = alongWith(d, main, support);
  for (const o of carriers) d.weldEnd(main, `m${o.id}`, c.flangeWeld, c.webWeld);
  if (c.stiffeners) stiffen(d, (part) => d.name(c, part), main, support, seat, centre);
  d.carry(...carriers);
  return null;
}

/**
 * A member welded round onto a circular tube: its walls are cut to the saddle where they meet the
 * tube and welded along it. The stub starts at the node, inside the tube, for the cut to trim it.
 */
function layOnTube(d: Draft, c: WeldedConnection, main: FeJointMember, support: FeJointMember): string | null {
  if (Math.abs(dot(outOf(main), support.axes[0])) > 0.95) return 'jointFe.unsupported.skew';
  const carriers = alongWith(d, main, support);
  const reach = depthOf(support.section!) / 2 + 1.5 * depthOf(main.section!);
  d.members.push({ ...d.member(main, 0, reach), fit: carriers.map((o) => `m${o.id}`) });
  for (const o of carriers) d.weldEnd(main, `m${o.id}`, c.flangeWeld, c.webWeld);
  d.carry(...carriers);
  return null;
}

/**
 * A fin plate welded to the face of what carries the member and bolted, or welded along its
 * edges, to the member's web. On the web of an I the plate is long enough for the member to begin
 * clear of the flanges.
 */
export function layFinPlate(d: Draft, c: FinPlateConnection): string | null {
  const main = d.of(c.member), support = d.of(c.to), { spec } = d;
  if (!main?.section || !support?.section || main === support) return 'jointFe.unsupported.support';
  const section = main.section, t = c.plateT * MM;
  const web = section.shape === 'i' || section.shape === 'channel' ? connectedWall(section) : null;
  if (!web) return 'jointFe.unsupported.mainShape';
  const dir = outOf(main), lat = main.axes[1], up = main.axes[2];
  const face = supportFace(support, dir);
  if (!face) return 'jointFe.unsupported.support';
  if (dot(dir, face.normal) < 0.999) return 'jointFe.unsupported.skew';
  const fastened = sizingBolts(c.join);
  const { pitch, le, h: autoH, w } = shearTabLayout({ boltD: fastened.d, rows: fastened.rows });
  const h = c.height ?? autoH;
  if (c.join.by === 'bolts' && h < autoH) return 'jointFe.unsupported.plateSize';
  if (h * MM > web.clear + 1e-9) return 'jointFe.unsupported.finTooTall';
  const s = support.section;
  const start = face.web && s.shape === 'i' ? Math.max(face.distance, s.b / 2) + BEAM_GAP : face.distance + BEAM_GAP;
  const width = start - BEAM_GAP - face.distance + w * MM;
  if (face.web && Math.abs(dot(up, support.axes[2])) > 0.9 && h * MM > face.clear) return 'jointFe.unsupported.webClearance';
  const side = web.y + web.freeSide * (web.thickness / 2 + t / 2);
  const tab = d.name(c, 'tab');
  d.plate(tab, add(add(add(spec.origin, dir, face.distance), lat, side), up, (-h * MM) / 2), dir, up, width, h * MM, t);
  if (c.join.by === 'bolts') {
    const { d: boltD, grade, rows } = c.join;
    for (let k = 0; k < rows; k++) d.bolts.push(bolt(d.name(c, `b${k}`), add(add(add(spec.origin, dir, face.distance + width - le * MM), lat, web.y), up, (k - (rows - 1) / 2) * pitch * MM), lat, boltD, grade));
  } else {
    d.seams.push(lapSeam(tab, `m${main.id}/${web.name}`, c.join));
  }
  d.members.push({ ...d.member(main, start, 1.5 * depthOf(section)), rotationsHeld: true });
  const carriers = alongWith(d, main, support);
  for (const o of carriers) d.seams.push(seam(tab, `m${o.id}`, c.supportWeld));
  d.carry(...carriers);
  return null;
}

/** Strength reduction factor and Poisson's ratio of the concrete under a base plate. */
const CONCRETE_PHI = 0.65, CONCRETE_NU = 0.2;

/** A column on its base plate, the concrete under it and the anchors through it. */
export function layBasePlate(d: Draft, c: BasePlateConnection): string | null {
  const main = d.of(c.member), { spec } = d;
  if (!main?.section) return 'jointFe.unsupported.section';
  const section = main.section, t = c.plateT * MM;
  if (section.shape === 'flat') return 'jointFe.unsupported.mainShape';
  if (d.foundation) return 'jointFe.unsupported.twoBases';
  const dir = outOf(main), lat = main.axes[1], up = main.axes[2];
  const s = sized(section);
  const { N, B, anchors } = basePlateLayout(s, { ...(c.length !== null ? { plateN: c.length } : {}), ...(c.width !== null ? { plateB: c.width } : {}), anchors: c.anchors });
  if (N < s.d || B < s.bf) return 'jointFe.unsupported.plateSize';
  const [offY, offZ] = outlineCentre(section);
  const middle = add(add(spec.origin, lat, offY), up, offZ);
  const plate = d.name(c, 'basePlate');
  d.plate(plate, add(add(add(middle, dir, -t / 2), up, (-N * MM) / 2), lat, (-B * MM) / 2), up, lat, N * MM, B * MM, t);
  anchors.forEach(([x, y], k) => d.bolts.push(anchor(d.name(c, `a${k}`), add(add(middle, up, x * MM), lat, y * MM), neg(dir), c.anchorD)));
  const ec = 4700 * Math.sqrt(c.concreteFc) * MPA;
  d.foundation = { plate, normal: dir, modulus: ec / (1.275 * Math.sqrt(N * MM * B * MM)) };
  if (c.block && (c.block.margin < 0 || c.block.depth * MM <= ANCHOR_EMBEDMENT)) return 'jointFe.unsupported.block';
  const stated = c.pedestal === undefined ? DEFAULT_PEDESTAL : c.pedestal;
  const pedestal = c.block ? { ...c.block, cracked: stated?.cracked ?? DEFAULT_PEDESTAL.cracked, shear: stated?.shear ?? DEFAULT_PEDESTAL.shear } : stated;
  if (pedestal) {
    if (pedestal.margin < 0 || pedestal.depth * MM <= ANCHOR_EMBEDMENT) return 'jointFe.unsupported.pedestal';
    d.foundation.pedestal = {
      length: (N + 2 * pedestal.margin) * MM, width: (B + 2 * pedestal.margin) * MM, depth: pedestal.depth * MM, compressiveStrength: c.concreteFc * MPA, cracked: pedestal.cracked, ...(c.postInstalled ? { postInstalled: true } : {}), ...(c.interaction === 'linear' ? { interaction: 'linear' as const } : {}),
      ...((pedestal.shear ?? DEFAULT_PEDESTAL.shear) === 'friction' ? { friction: BASE_FRICTION } : {}),
    };
  }
  if (c.block) {
    d.foundation.block = {
      length: (N + 2 * c.block.margin) * MM, width: (B + 2 * c.block.margin) * MM, depth: c.block.depth * MM, e: ec, nu: CONCRETE_NU,
      compressiveStrength: CONCRETE_PHI * 0.85 * c.concreteFc * MPA, tensileStrength: CONCRETE_PHI * 0.33 * Math.sqrt(c.concreteFc) * MPA,
    };
  }
  d.members.push(d.member(main, 0, Math.max(1.5 * depthOf(section), (c.ribs?.height ?? 0) * MM + depthOf(section))));
  d.weldEnd(main, plate, c.flangeWeld, c.webWeld);
  if (c.ribs && section.shape === 'i') {
    const tr = c.ribs.t * MM, hr = c.ribs.height * MM, zf = section.h / 2 - section.tf / 2;
    const rib = (id: string, at: Vec3, out: Vec3, reach: number) => {
      if (reach <= 0.01) return;
      d.plates.push({ id: d.name(c, id), origin: at, u: out, v: dir, outline: [[0, 0], [reach, 0], [reach, RIB_TIP * hr], [0, hr]], thickness: tr, steel: d.plateSteel });
    };
    const clash = (x: number, y: number, line: 'x' | 'y', at: number, from: number) => (line === 'y' ? Math.abs(y - at) : Math.abs(x - at)) < tr / 2 + (c.anchorD * MM) / 2 + 0.005 && (line === 'y' ? Math.abs(x) : Math.abs(y)) >= from;
    for (const [x, y] of anchors) {
      const ax = x * MM, ay = y * MM;
      if (clash(ax, ay, 'y', offY, section.h / 2)) return 'jointFe.unsupported.ribAnchor';
      if (c.ribs.layout === 'cross' && [zf, -zf].some((z) => clash(ax, ay, 'x', z + offZ, section.b / 2))) return 'jointFe.unsupported.ribAnchor';
    }
    for (const sgn of [1, -1]) rib(`rib${sgn > 0 ? 'A' : 'B'}`, add(middle, up, sgn * section.h / 2), scale(up, sgn), (N * MM) / 2 - section.h / 2);
    if (c.ribs.layout === 'cross') {
      for (const [k, zs] of [zf, -zf].entries()) for (const sgn of [1, -1]) rib(`rib${k}${sgn > 0 ? 'A' : 'B'}`, add(add(middle, up, zs), lat, (sgn * section.b) / 2), scale(lat, sgn), (B * MM) / 2 - section.b / 2);
    }
  }
  return null;
}

/**
 * A splice of two members in line: a cover plate outside each flange and a plate on each side of
 * the web, each bolted through (two lines of bolts each side of the cut on a flange, a pair each
 * side on the web, in double shear) or welded along its edges.
 */
export function laySplice(d: Draft, c: SpliceConnection): string | null {
  const main = d.of(c.member), mate = d.of(c.to), { spec } = d;
  if (!main?.section || !mate?.section || main === mate) return 'jointFe.unsupported.support';
  const section = main.section, t = c.plateT * MM;
  if (section.shape !== 'i') return 'jointFe.unsupported.mainShape';
  const dir = outOf(main), lat = main.axes[1], up = main.axes[2];
  if (dot(outOf(mate), dir) > -0.99 || mate.section.shape !== 'i') return 'jointFe.unsupported.support';
  if (Math.abs(mate.section.h - section.h) > 1e-6 || Math.abs(mate.section.tw - section.tw) > 1e-6 || Math.abs(dot(mate.axes[2], up)) < 0.999) return 'jointFe.unsupported.spliceSections';
  const flangeBolts = sizingBolts(c.flanges), webBolts = sizingBolts(c.web);
  const f = spliceLayout(sized(section), { boltD: flangeBolts.d, rows: flangeBolts.rows });
  const w = spliceLayout(sized(section), { boltD: webBolts.d, rows: webBolts.rows });
  const start = (length: number) => add(spec.origin, dir, -length / 2);
  const narrower = Math.min(section.b, mate.section.b);
  const flange = c.flanges.by === 'weld' ? narrower - 2 * (c.flanges.leg + WELD_MARGIN) * MM : narrower;
  if (flange <= 0) return 'jointFe.unsupported.plateSize';
  const both = [main, mate];
  [1, -1].forEach((sgn, k) => {
    const cover = d.name(c, k === 0 ? 'coverTop' : 'coverBottom');
    d.plate(cover, add(add(start(f.L * MM), up, sgn * (section.h / 2 + t / 2)), lat, -flange / 2), dir, lat, f.L * MM, flange, t);
    if (c.flanges.by === 'bolts') {
      const { d: boltD, grade } = c.flanges;
      f.xs.forEach((x, i) => [-1, 1].forEach((side, j) => d.bolts.push(bolt(d.name(c, `f${k}${i}${j}`), add(add(add(spec.origin, dir, x * MM), up, sgn * (section.h / 2)), lat, (side * f.gauge * MM) / 2), up, boltD, grade))));
    } else {
      for (const m of both) d.seams.push(lapSeam(cover, `m${m.id}/${sgn > 0 ? 'topFlange' : 'bottomFlange'}`, c.flanges));
    }
  });
  [1, -1].forEach((sgn, k) => {
    const plate = d.name(c, `webPlate${k + 1}`);
    d.plate(plate, add(add(start(w.L * MM), lat, sgn * (section.tw / 2 + t / 2)), up, (-w.webH * MM) / 2), dir, up, w.L * MM, w.webH * MM, t);
    if (c.web.by === 'weld') for (const m of both) d.seams.push(lapSeam(plate, `m${m.id}/web`, c.web));
  });
  if (c.web.by === 'bolts') {
    const { d: boltD, grade } = c.web;
    const nearest = Math.min(...w.xs.map(Math.abs));
    const webPitch = Math.min(w.pitch, w.webH - 2 * w.le) * MM;
    w.xs.filter((x) => Math.abs(x) === nearest).forEach((x, i) => [-1, 1].forEach((z, j) => d.bolts.push(bolt(d.name(c, `w${i}${j}`), add(add(spec.origin, dir, x * MM), up, (z * webPitch) / 2), lat, boltD, grade))));
  }
  const reach = Math.max(f.L, w.L) * MM;
  d.members.push(d.member(main, (f.gap * MM) / 2, 1.5 * section.h + reach / 2));
  d.members.push(d.member(mate, (f.gap * MM) / 2, 1.5 * section.h + reach / 2));
  d.carry(mate);
  return null;
}

/**
 * Clip angles: an angle each side of the member's web, or one, the leg on the web and the other
 * on the face of what carries the member. The angles are short members of their own, standing
 * along the member's depth; each leg is bolted, through the web and both angles at once, or
 * welded round. The member begins clear of the face.
 */
/** Add a bolt unless one already passes there along the same line: back to back angles share their bolts through the web between them. */
function pushShared(d: Draft, b: ReturnType<typeof bolt>) {
  const shared = d.bolts.some((o) => {
    const gap = sub(o.position, b.position), along = dot(gap, unit(b.direction));
    return Math.abs(Math.abs(dot(unit(o.direction), unit(b.direction))) - 1) < 1e-6 && Math.hypot(...sub(gap, scale(unit(b.direction), along))) < b.diameter;
  });
  if (!shared) d.bolts.push(b);
}

export function layCleat(d: Draft, c: CleatConnection): string | null {
  const main = d.of(c.member), support = d.of(c.to), { spec } = d;
  if (!main?.section || !support?.section || main === support) return 'jointFe.unsupported.support';
  const section = main.section;
  const web = section.shape === 'i' || section.shape === 'channel' ? connectedWall(section) : null;
  if (!web) return 'jointFe.unsupported.mainShape';
  const angle = profileSection(c.angle);
  if (!angle || angle.shape !== 'angle') return 'jointFe.unsupported.cleatAngle';
  const dir = outOf(main), lat = main.axes[1], up = main.axes[2];
  const face = supportFace(support, dir);
  if (!face) return 'jointFe.unsupported.support';
  if (dot(dir, face.normal) < 0.999) return 'jointFe.unsupported.skew';
  const n = face.normal, tc = angle.t;
  const length = c.length !== null ? c.length * MM : Math.floor((web.clear - 2 * CLEAT_CLEARANCE) / 0.01) * 0.01;
  if (length > web.clear + 1e-9 || length < 0.04) return 'jointFe.unsupported.cleatLength';
  const upA = angle.h - tc / 2, outA = angle.b - tc / 2, area = (upA + outA) * tc;
  const cy = (outA * outA * tc) / (2 * area), cz = (upA * upA * tc) / (2 * area);
  const sides = c.double ? [1, -1] : [web.freeSide === -1 ? -1 : 1];
  const memberBolts = sizingBolts(c.memberJoin), supportBolts = sizingBolts(c.supportJoin);
  const legBolt = tc + (angle.h - tc) / 2;
  if (c.memberJoin.by === 'bolts' && (upA / 2 < 1.25 * memberBolts.d * MM)) return 'jointFe.unsupported.boltEdge';
  const rowsOf = (count: number, d: number) => Array.from({ length: count }, (_, k) => (count === 1 ? 0 : -((length - 2 * 1.5 * d * MM) / 2) + (k * (length - 2 * 1.5 * d * MM)) / (count - 1)));
  const along = rowsOf(memberBolts.rows, memberBolts.d), downFace = rowsOf(supportBolts.rows, supportBolts.d);
  if (face.web && (c.double ? 2 : 1) * (web.thickness / 2 + angle.b) > face.clear / (c.double ? 1 : 2)) return 'jointFe.unsupported.webClearance';
  if (face.web && section.b > face.clear) return 'jointFe.unsupported.webClearance';
  const start = face.distance + BEAM_GAP;
  const legReach = face.distance + angle.h;
  if (c.memberJoin.by === 'bolts' && face.distance + legBolt > legReach) return 'jointFe.unsupported.cleatLength';
  const names: string[] = [];
  for (const s of sides) {
    const id = d.name(c, s > 0 ? 'cleat' : 'cleatB');
    names.push(id);
    const ex = scale(up, -s), ey = scale(lat, s), ez = n;
    const across = web.y + s * (web.thickness / 2 + tc / 2) + s * cy;
    const node = add(add(add(spec.origin, lat, across), n, face.distance + tc / 2 + cz), up, 0);
    d.members.push({ id, section: angle, steel: d.plateSteel, node, axes: [ex, ey, ez], end: 'start', offset: -length / 2, length });
    if (c.supportJoin.by === 'bolts') {
      const gauge = Math.max(outA / 2 + tc / 2, web.thickness / 2 + tc + 1.25 * supportBolts.d * MM + 0.005);
      for (const [k, z] of downFace.entries()) pushShared(d, bolt(d.name(c, `${s > 0 ? 's' : 't'}${k}`), add(add(add(spec.origin, lat, web.y + s * (web.thickness / 2 + gauge)), n, face.distance + tc / 2), up, z), neg(n), supportBolts.d, supportBolts.grade));
    } else {
      for (const o of alongWith(d, main, support)) d.seams.push(lapSeam(`${id}/foot`, `m${o.id}`, c.supportJoin));
    }
    if (c.memberJoin.by === 'weld') d.seams.push(lapSeam(`${id}/leg`, `m${main.id}/${web.name}`, c.memberJoin));
  }
  if (c.memberJoin.by === 'bolts') {
    const first = sides[0]!;
    for (const [k, z] of along.entries()) d.bolts.push(bolt(d.name(c, `w${k}`), add(add(add(spec.origin, lat, web.y + first * (web.thickness / 2 + tc)), n, face.distance + legBolt), up, z), scale(lat, -first), memberBolts.d, memberBolts.grade));
  }
  if (start > face.distance + legBolt - (c.memberJoin.by === 'bolts' ? 1.5 * memberBolts.d * MM : 0)) return 'jointFe.unsupported.cleatLength';
  d.members.push({ ...d.member(main, start, 1.5 * depthOf(section)), rotationsHeld: true });
  d.carry(...alongWith(d, main, support));
  return null;
}
